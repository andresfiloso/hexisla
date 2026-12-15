import { shortName, type Frame } from '../lib/types.ts';
import { DevelopmentCard, ResourceCard } from './Cards.tsx';
import { RESOURCE_ORDER, SEAT_COLORS } from './theme.ts';

/** The hand of whoever is playing, held up to the spectator. */
export function Hand({ seats, frame }: { seats: string[]; frame: Frame }) {
  const seat = frame.winner ?? frame.actor ?? frame.seat;
  if (seat === null) return <div className="hand-dock" />;
  const p = frame.players[seat];
  const cards = [
    ...RESOURCE_ORDER.flatMap((r) => Array.from({ length: p.resources[r] }, (_, i) => <ResourceCard key={`${r}-${i}`} resource={r} />)),
    ...p.devCards.map((c, i) => <DevelopmentCard key={`${c}-${i}`} card={c} />),
  ];
  const middle = (cards.length - 1) / 2;
  const spread = Math.min(4, 36 / Math.max(cards.length, 1));

  return (
    <div className="hand-dock" style={{ '--seat': SEAT_COLORS[seat] } as React.CSSProperties}>
      <span className="hand-owner">
        {shortName(seats[seat])}
        <small>{frame.winner !== null ? 'wins' : 'is playing'}</small>
      </span>
      {/* Keyed by seat so the hand is dealt again when the turn passes. */}
      <div key={seat} className="fan">
        {cards.map((card, i) => (
          <span key={card.key} style={{ transform: `rotate(${(i - middle) * spread}deg) translateY(${Math.abs(i - middle) ** 2 * spread * 0.22}px)` }}>
            {card}
          </span>
        ))}
        {cards.length === 0 && <em className="no-cards">empty hand</em>}
      </div>
    </div>
  );
}
