import { randomInt, shuffle, type RngState } from './rng.ts';
import type { Board, Edge, Hex, PortType, Terrain, Vertex } from './types.ts';

const TERRAINS: Terrain[] = [
  ...Array<Terrain>(4).fill('wood'),
  ...Array<Terrain>(4).fill('sheep'),
  ...Array<Terrain>(4).fill('wheat'),
  ...Array<Terrain>(3).fill('brick'),
  ...Array<Terrain>(3).fill('ore'),
  'desert',
];
const TOKENS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
const PORTS: PortType[] = ['any', 'any', 'any', 'any', 'wood', 'brick', 'sheep', 'wheat', 'ore'];
/** Positions along the 30 coastal edges; no two ports share a vertex. */
const PORT_SLOTS = [0, 3, 7, 10, 13, 17, 20, 23, 27];
/** Corner offsets in a doubled coordinate system that keeps every vertex on integers. */
const CORNERS = [[0, -2], [1, -1], [1, 1], [0, 2], [-1, 1], [-1, -1]];

const isRed = (token: number | null) => token === 6 || token === 8;
export const hexDistance = (a: Hex, b: Hex) =>
  (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;

export function createBoard(rng: RngState): Board {
  const hexes: Hex[] = [];
  const vertices: Vertex[] = [];
  const edges: Edge[] = [];
  const vertexIds = new Map<string, number>();
  const edgeIds = new Map<string, number>();
  const edgeHexCount: number[] = [];

  for (let r = -2; r <= 2; r++) {
    for (let q = -2; q <= 2; q++) {
      if (Math.abs(q + r) > 2) continue;
      const hex: Hex = { id: hexes.length, q, r, terrain: 'desert', token: null, vertices: [] };
      hexes.push(hex);
      for (const [dx, dy] of CORNERS) {
        const x = 2 * q + r + dx;
        const y = 3 * r + dy;
        const key = `${x},${y}`;
        let id = vertexIds.get(key);
        if (id === undefined) {
          id = vertices.length;
          vertexIds.set(key, id);
          vertices.push({ id, x, y, hexes: [], edges: [], neighbors: [], port: null });
        }
        vertices[id].hexes.push(hex.id);
        hex.vertices.push(id);
      }
      for (let i = 0; i < 6; i++) {
        const a = hex.vertices[i];
        const b = hex.vertices[(i + 1) % 6];
        const key = a < b ? `${a}-${b}` : `${b}-${a}`;
        let id = edgeIds.get(key);
        if (id === undefined) {
          id = edges.length;
          edgeIds.set(key, id);
          edges.push({ id, vertices: [a, b] });
          edgeHexCount.push(0);
          vertices[a].edges.push(id);
          vertices[b].edges.push(id);
          vertices[a].neighbors.push(b);
          vertices[b].neighbors.push(a);
        }
        edgeHexCount[id]++;
      }
    }
  }

  const terrains = shuffle(rng, TERRAINS);
  hexes.forEach((h, i) => (h.terrain = terrains[i]));
  const land = hexes.filter((h) => h.terrain !== 'desert');
  do {
    const tokens = shuffle(rng, TOKENS);
    land.forEach((h, i) => (h.token = tokens[i]));
  } while (
    land.some((a) => land.some((b) => a !== b && isRed(a.token) && isRed(b.token) && hexDistance(a, b) === 1))
  );

  const angle = (e: Edge) => {
    const [a, b] = e.vertices.map((v) => vertices[v]);
    return Math.atan2((a.y + b.y) / 2, ((a.x + b.x) * Math.sqrt(3)) / 2);
  };
  const coast = edges.filter((e) => edgeHexCount[e.id] === 1).sort((a, b) => angle(a) - angle(b));
  const ports = shuffle(rng, PORTS);
  const rotation = randomInt(rng, coast.length);
  PORT_SLOTS.forEach((slot, i) => {
    for (const v of coast[(slot + rotation) % coast.length].vertices) vertices[v].port = ports[i];
  });

  return { hexes, vertices, edges };
}
