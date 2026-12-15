import type { Board as BoardData } from '@hexisla/engine';
import type { Frame } from '../lib/types.ts';
import { TerrainArt } from './Icon.tsx';
import { SEAT_COLORS, TERRAIN } from './theme.ts';

/** Hex radius in the drawing's own units. */
export const HEX = 56;
const px = (x: number) => (x * Math.sqrt(3) * HEX) / 2;
const py = (y: number) => (y * HEX) / 2;

export function Board({ board, frame, rolled }: { board: BoardData; frame: Frame; rolled: number | null }) {
  const at = (v: number) => ({ x: px(board.vertices[v].x), y: py(board.vertices[v].y) });
  const ports = board.edges.filter((e) => {
    const [a, b] = e.vertices.map((v) => board.vertices[v]);
    return a.port && a.port === b.port && a.hexes.filter((h) => b.hexes.includes(h)).length === 1;
  });

  const robbed = board.hexes[frame.bandit];

  return (
    <svg className="board" viewBox="-310 -290 620 590" role="img" aria-label="Board">
      {ports.map((e) => {
        const [a, b] = e.vertices.map(at);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const out = { x: mid.x * 1.2, y: mid.y * 1.2 };
        const port = board.vertices[e.vertices[0]].port!;
        return (
          <g key={e.id}>
            <path d={`M${a.x} ${a.y} L${out.x} ${out.y} L${b.x} ${b.y}`} className="pier" />
            <g transform={`translate(${out.x} ${out.y})`}>
              <title>{port === 'any' ? 'Any resource, 3:1' : `${TERRAIN[port].label}, 2:1`}</title>
              <circle r="21" fill={port === 'any' ? '#1c3550' : TERRAIN[port].fill} className="port" />
              {port !== 'any' && (
                <g transform="translate(0 -5) scale(0.82)"><TerrainArt terrain={port} /></g>
              )}
              <text y={port === 'any' ? 4 : 16} className="port-label">{port === 'any' ? '3:1' : '2:1'}</text>
            </g>
          </g>
        );
      })}

      {/* A darker copy of each hex, shifted down, gives the tiles some thickness. */}
      {board.hexes.map((h) => (
        <polygon key={h.id} points={h.vertices.map((v) => `${at(v).x},${at(v).y + 9}`).join(' ')} className="hex-side" />
      ))}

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
          </g>
        );
      })}

      {/* The tiles that just paid out, drawn above their neighbours so the outline is whole. */}
      {board.hexes
        .filter((h) => rolled !== null && h.token === rolled && h.id !== frame.bandit)
        .map((h) => (
          <polygon key={h.id} points={h.vertices.map((v) => `${at(v).x},${at(v).y}`).join(' ')} className="hex-lit" />
        ))}

      {/* One element that keeps existing, so it slides from hex to hex. */}
      <g className="bandit" style={{ transform: `translate(${px(2 * robbed.q + robbed.r) + 26}px, ${py(3 * robbed.r) + 6}px)` }}>
        <path d="M-9 14 Q-9 -2 0 -4 Q9 -2 9 14 Z" />
        <circle cx="0" cy="-9" r="7" />
        <rect x="-7" y="-11" width="14" height="3" fill="#e8e2d0" />
      </g>

      {frame.players.map((p, seat) =>
        p.roads.map((e) => {
          const [a, b] = board.edges[e].vertices.map(at);
          // Shortened so roads do not run under the buildings.
          const line = { x1: a.x + (b.x - a.x) * 0.14, y1: a.y + (b.y - a.y) * 0.14, x2: b.x - (b.x - a.x) * 0.14, y2: b.y - (b.y - a.y) * 0.14 };
          return (
            <g key={`${seat}-${e}`} strokeLinecap="round" className="road">
              <line {...line} stroke="#0b1622" strokeWidth="11" />
              <line {...line} stroke={SEAT_COLORS[seat]} strokeWidth="6.5" />
            </g>
          );
        }),
      )}

      {frame.players.map((p, seat) => (
        <g key={seat} className="buildings">
          {p.settlements.map((v) => (
            <g key={v} transform={`translate(${at(v).x} ${at(v).y})`}>
              <g className="drop">
                <path d="M-11 11 V-2 L0 -13 L11 -2 V11 Z" fill={SEAT_COLORS[seat]} />
                <path d="M-11 -2 L0 -13 L11 -2 Z" className="roof" />
              </g>
            </g>
          ))}
          {p.cities.map((v) => (
            <g key={v} transform={`translate(${at(v).x} ${at(v).y})`}>
              <g className="drop">
                <path d="M-17 13 V-3 L-8 -12 L1 -3 V-16 H16 V13 Z" fill={SEAT_COLORS[seat]} />
                <path d="M-17 -3 L-8 -12 L1 -3 Z M1 -16 H16 V-9 H1 Z" className="roof" />
              </g>
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}
