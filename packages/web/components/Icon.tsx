import type { Terrain } from '@hexisla/engine';
import { TERRAIN } from './theme.ts';

/** Small original drawings, one per terrain, inside a 40x24 box centred on 0,0. */
export function TerrainArt({ terrain }: { terrain: Terrain }) {
  const { ink } = TERRAIN[terrain];
  switch (terrain) {
    case 'wood':
      return (
        <g fill={ink}>
          <path d="M-12 8 L-6 -8 L0 8 Z" />
          <path d="M-2 10 L5 -11 L12 10 Z" />
          <rect x="-7" y="8" width="2" height="4" />
          <rect x="4" y="10" width="2" height="3" />
        </g>
      );
    case 'brick':
      return (
        <g fill={ink}>
          <rect x="-13" y="2" width="12" height="7" rx="1" />
          <rect x="1" y="2" width="12" height="7" rx="1" />
          <rect x="-6" y="-7" width="12" height="7" rx="1" />
        </g>
      );
    case 'sheep':
      return (
        <g>
          <g fill={ink}>
            <circle cx="-5" cy="0" r="6" />
            <circle cx="2" cy="-3" r="6.5" />
            <circle cx="5" cy="2" r="5.5" />
          </g>
          <circle cx="11" cy="-2" r="3.6" fill="#3b4636" />
          <path d="M-5 5 V10 M4 6 V10" stroke="#3b4636" strokeWidth="2" />
        </g>
      );
    case 'wheat':
      return (
        <g stroke={ink} strokeWidth="1.8" fill={ink}>
          {[-9, 0, 9].map((x) => (
            <g key={x} transform={`translate(${x} 0)`}>
              <path d="M0 11 V-6" />
              <ellipse cx="0" cy="-8" rx="2" ry="4" />
              <ellipse cx="-3" cy="-2" rx="1.5" ry="3.4" transform="rotate(-35 -3 -2)" />
              <ellipse cx="3" cy="-2" rx="1.5" ry="3.4" transform="rotate(35 3 -2)" />
            </g>
          ))}
        </g>
      );
    case 'ore':
      return (
        <g>
          <path d="M-14 9 L-7 -5 L-1 9 Z M-3 9 L5 -10 L14 9 Z" fill={ink} />
          <path d="M5 -10 L1.6 -2 L5 0 L8 -2 Z" fill="#dfe6f2" />
        </g>
      );
    default:
      return <path d="M-14 6 Q-7 -4 0 4 Q7 12 14 2" fill="none" stroke={ink} strokeWidth="2.5" />;
  }
}

export function TerrainChip({ terrain }: { terrain: Terrain }) {
  return (
    <svg viewBox="-18 -15 36 30" className="chip-art" style={{ background: TERRAIN[terrain].fill }} aria-label={TERRAIN[terrain].label}>
      <TerrainArt terrain={terrain} />
    </svg>
  );
}
