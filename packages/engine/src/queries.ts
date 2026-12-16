import { RESOURCES, type Award, type Board, type GameState, type PlayerState, type Resource } from './types.ts';

/** The pieces on the board: public, so a full state and a player's view both fit. */
export interface Layout {
  board: Board;
  players: Pick<PlayerState, 'roads' | 'settlements' | 'cities'>[];
}

export const PIECES = { roads: 15, settlements: 5, cities: 4 } as const;

export function buildingOwner(state: Layout, vertex: number): number | null {
  const i = state.players.findIndex((p) => p.settlements.includes(vertex) || p.cities.includes(vertex));
  return i === -1 ? null : i;
}

export const roadOwner = (state: Layout, edge: number): number | null => {
  const i = state.players.findIndex((p) => p.roads.includes(edge));
  return i === -1 ? null : i;
};

/** Empty vertex with no building one step away. */
export const isOpenVertex = (state: Layout, vertex: number): boolean =>
  buildingOwner(state, vertex) === null &&
  state.board.vertices[vertex].neighbors.every((n) => buildingOwner(state, n) === null);

export const touchesOwnRoad = (state: Layout, player: number, vertex: number): boolean =>
  state.board.vertices[vertex].edges.some((e) => state.players[player].roads.includes(e));

export function canPlaceRoad(state: Layout, player: number, edge: number): boolean {
  if (roadOwner(state, edge) !== null) return false;
  return state.board.edges[edge].vertices.some((v) => {
    const owner = buildingOwner(state, v);
    if (owner === player) return true;
    // A rival building blocks the connection through that vertex.
    return owner === null && touchesOwnRoad(state, player, v);
  });
}

export const hasRoadSpot = (state: GameState, player: number): boolean =>
  state.players[player].roads.length < PIECES.roads &&
  state.board.edges.some((e) => canPlaceRoad(state, player, e.id));

export function tradeRatio(state: GameState, player: number, resource: Resource): number {
  const p = state.players[player];
  const ports = [...p.settlements, ...p.cities].map((v) => state.board.vertices[v].port);
  if (ports.includes(resource)) return 2;
  return ports.includes('any') ? 3 : 4;
}

/** Opponents the current player may steal from if the bandit sits on `hex`. */
export function robbable(state: GameState, hex: number): number[] {
  const owners = state.board.hexes[hex].vertices.map((v) => buildingOwner(state, v));
  return state.players
    .map((_, i) => i)
    .filter(
      (i) => i !== state.current && owners.includes(i) && RESOURCES.some((r) => state.players[i].resources[r] > 0),
    );
}

/** Longest trail of the player's roads; rival buildings cut it. */
export function roadLength(state: Layout, player: number): number {
  const roads = new Set(state.players[player].roads);
  const used = new Set<number>();
  const walk = (vertex: number): number => {
    const owner = buildingOwner(state, vertex);
    if (used.size > 0 && owner !== null && owner !== player) return 0;
    let best = 0;
    for (const e of state.board.vertices[vertex].edges) {
      if (!roads.has(e) || used.has(e)) continue;
      const [a, b] = state.board.edges[e].vertices;
      used.add(e);
      best = Math.max(best, 1 + walk(a === vertex ? b : a));
      used.delete(e);
    }
    return best;
  };
  const starts = new Set([...roads].flatMap((e) => state.board.edges[e].vertices));
  return Math.max(0, ...[...starts].map(walk));
}

/** Who holds longest road on this layout, given who held it before. */
export function longestRoadAward(state: Layout, holder: number | null): Award {
  const lengths = state.players.map((_, i) => roadLength(state, i));
  const max = Math.max(...lengths);
  let next: number | null = null;
  if (max >= 5) {
    const leaders = lengths.flatMap((n, i) => (n === max ? [i] : []));
    if (holder !== null && leaders.includes(holder)) next = holder;
    else if (leaders.length === 1) next = leaders[0];
  }
  return { holder: next, size: next === null ? 0 : max };
}

export function publicPoints(state: GameState, player: number): number {
  const p = state.players[player];
  return (
    p.settlements.length +
    2 * p.cities.length +
    (state.longestRoad.holder === player ? 2 : 0) +
    (state.largestGuard.holder === player ? 2 : 0)
  );
}

export const points = (state: GameState, player: number): number => {
  const p = state.players[player];
  return publicPoints(state, player) + [...p.devCards, ...p.newDevCards].filter((c) => c === 'landmark').length;
};

/** The player who must decide next, or null once the game is over. */
export function actorOf(state: GameState): number | null {
  if (state.phase === 'gameOver') return null;
  if (state.phase === 'discard') return state.pendingDiscards[0].player;
  if (state.phase === 'tradeResponse') {
    const n = state.players.length;
    for (let step = 1; step < n; step++) {
      const i = (state.current + step) % n;
      if (state.trade!.responses[i] === null) return i;
    }
  }
  return state.current;
}
