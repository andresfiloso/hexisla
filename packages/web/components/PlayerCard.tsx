import type { Frame } from '../lib/types.ts';
import { shortName } from '../lib/types.ts';
import { TerrainChip } from './Icon.tsx';
import { CARD_LABEL, RESOURCE_ORDER, SEAT_COLORS } from './theme.ts';

export function PlayerCard({ seat, model, frame }: { seat: number; model: string; frame: Frame }) {
  const p = frame.players[seat];
  const active = frame.actor === seat;
  return (
    <article className={active ? 'player active' : 'player'} style={{ borderColor: active ? SEAT_COLORS[seat] : undefined }}>
      <header>
        <span className="dot" style={{ background: SEAT_COLORS[seat] }} />
        <strong title={model}>{shortName(model)}</strong>
        <span className="points">{p.points}</span>
      </header>
      <div className="hand">
        {RESOURCE_ORDER.map((r) => (
          <span key={r} className={p.resources[r] ? 'card' : 'card none'}>
            <TerrainChip terrain={r} />
            {p.resources[r]}
          </span>
        ))}
      </div>
      <footer>
        <span>{p.devCards.length ? p.devCards.map((c) => CARD_LABEL[c]).join(', ') : 'No special cards'}</span>
        <span className="awards">
          {p.playedGuards > 0 && <em>{p.playedGuards} {p.playedGuards === 1 ? 'guard' : 'guards'}</em>}
          {frame.longestRoad === seat && <em className="award">Longest road</em>}
          {frame.largestGuard === seat && <em className="award">Largest guard</em>}
        </span>
      </footer>
    </article>
  );
}
