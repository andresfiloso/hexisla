import type { Board as BoardData, PortType } from '@hexisla/engine';
import type { Frame } from '../lib/types.ts';
import { TerrainArt } from './Icon.tsx';
import { SEAT_COLORS, TERRAIN } from './theme.ts';

const SIZE = 56;
const px = (x: number) => (x * Math.sqrt(3) * SIZE) / 2;
const py = (y: number) => (y * SIZE) / 2;

const PORT_LABEL: Record<PortType, string> = { any: '3:1', wood: 'Ma', brick: 'La', sheep: 'Ov', wheat: 'Tr', ore: 'Mi' };

export function Board({ board, frame }: { board: BoardData; frame: Frame }) {
  const at = (v: number) => ({ x: px(board.vertices[v].x), y: py(board.vertices[v].y) });
  const ports = board.edges.filter((e) => {
    const [a, b] = e.vertices.map((v) => board.vertices[v]);
    return a.port && a.port === b.port && a.hexes.filter((h) => b.hexes.includes(h)).length === 1;
  });

  return (
    <svg className="board" viewBox="-330 -300 660 600" role="img" aria-label="Tablero">
      {ports.map((e) => {
        const [a, b] = e.vertices.map(at);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const out = { x: mid.x * 1.17, y: mid.y * 1.17 };
        const port = board.vertices[e.vertices[0]].port!;
        return (
          <g key={e.id}>
            <path d={`M${a.x} ${a.y} L${out.x} ${out.y} L${b.x} ${b.y}`} className="pier" />
            <circle cx={out.x} cy={out.y} r="14" fill={port === 'any' ? '#1c3550' : TERRAIN[port].fill} className="port" />
            <text x={out.x} y={out.y + 4} className="port-label">{PORT_LABEL[port]}</text>
          </g>
        );
      })}

      {board.hexes.map((h) => {
        const corners = h.vertices.map(at);
        const x = px(2 * h.q + h.r);
        const y = py(3 * h.r);
        const red = h.token === 6 || h.token === 8;
        return (
          <g key={h.id}>
            <polygon points={corners.map((c) => `${c.x},${c.y}`).join(' ')} fill={TERRAIN[h.terrain].fill} className="hex" />
            <g transform={`translate(${x} ${y - 22})`}>
              <TerrainArt terrain={h.terrain} />
            </g>
            {h.token !== null && (
              <g>
                <circle cx={x} cy={y + 14} r="15" className="token" />
                <text x={x} y={y + 19} className={red ? 'token-number hot' : 'token-number'}>{h.token}</text>
              </g>
            )}
            {frame.bandit === h.id && (
              <g transform={`translate(${x + 26} ${y + 6})`} className="bandit">
                <path d="M-9 14 Q-9 -2 0 -4 Q9 -2 9 14 Z" />
                <circle cx="0" cy="-9" r="7" />
                <rect x="-7" y="-11" width="14" height="3" fill="#e8e2d0" />
              </g>
            )}
          </g>
        );
      })}

      {frame.players.map((p, seat) =>
        p.roads.map((e) => {
          const [a, b] = board.edges[e].vertices.map(at);
          // Shortened so roads do not run under the buildings.
          const line = { x1: a.x + (b.x - a.x) * 0.14, y1: a.y + (b.y - a.y) * 0.14, x2: b.x - (b.x - a.x) * 0.14, y2: b.y - (b.y - a.y) * 0.14 };
          return (
            <g key={`${seat}-${e}`} strokeLinecap="round">
              <line {...line} stroke="#0b1622" strokeWidth="11" />
              <line {...line} stroke={SEAT_COLORS[seat]} strokeWidth="6.5" />
            </g>
          );
        }),
      )}

      {frame.players.map((p, seat) => (
        <g key={seat} fill={SEAT_COLORS[seat]} className="buildings">
          {p.settlements.map((v) => (
            <path key={v} transform={`translate(${at(v).x} ${at(v).y})`} d="M-10 10 V-2 L0 -12 L10 -2 V10 Z" />
          ))}
          {p.cities.map((v) => (
            <path key={v} transform={`translate(${at(v).x} ${at(v).y})`} d="M-15 12 V-3 L-7 -11 L1 -3 V-14 H15 V12 Z" />
          ))}
        </g>
      ))}
    </svg>
  );
}
