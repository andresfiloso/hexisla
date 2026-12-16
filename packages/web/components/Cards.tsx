import type { DevCard, Resource } from '@hexisla/engine';
import { TerrainArt } from './Icon.tsx';
import { CARD_LABEL, TERRAIN } from './theme.ts';

export function ResourceCard({ resource }: { resource: Resource }) {
  return (
    <svg className="playing-card" viewBox="0 0 44 62" aria-label={TERRAIN[resource].label}>
      <rect x="0.5" y="0.5" width="43" height="61" rx="5" fill="#f4efe0" stroke="#0006" />
      <rect x="4" y="4" width="36" height="54" rx="3" fill={TERRAIN[resource].fill} />
      <g transform="translate(22 27) scale(1.1)"><TerrainArt terrain={resource} /></g>
      <text x="22" y="52" className="card-name">{TERRAIN[resource].label}</text>
    </svg>
  );
}

const GLYPH: Record<DevCard, string> = {
  guard: 'M22 12 L33 16 V28 Q32 38 22 43 Q12 38 11 28 V16 Z',
  roadworks: 'M12 40 L19 12 H25 L32 40 H26 L23 18 H21 L18 40 Z',
  bounty: 'M13 22 H31 V41 H13 Z M11 17 H33 V22 H11 Z M20 12 H24 V17 H20 Z',
  monopoly: 'M11 38 L9 18 L17 26 L22 13 L27 26 L35 18 L33 38 Z',
  // A trophy: cup, two handles, stem and base.
  landmark: 'M15 11 H29 V14 H35 Q35 24 28 25 Q26 29 24 30 V36 H29 V41 H15 V36 H20 V30 Q18 29 16 25 Q9 24 9 14 H15 Z M12 17 Q13 21 15.5 22 L15 17 Z M32 17 H29 L28.500 22 Q31 21 32 17 Z',
};

export function DevelopmentCard({ card }: { card: DevCard }) {
  return (
    <svg className="playing-card" viewBox="0 0 44 62" aria-label={CARD_LABEL[card]}>
      <rect x="0.5" y="0.5" width="43" height="61" rx="5" fill="#f4efe0" stroke="#0006" />
      <rect x="4" y="4" width="36" height="54" rx="3" fill="#4a3566" />
      <path d={GLYPH[card]} fill="#f2d98a" />
      <text x="22" y="52" className="card-name">{CARD_LABEL[card]}</text>
    </svg>
  );
}
