import { PIECES } from '@hexisla/engine';
import type { SeatTime } from '../lib/timing.ts';
import { duration, shortName, type Frame } from '../lib/types.ts';
import { DevelopmentCard, ResourceCard } from './Cards.tsx';
import { RESOURCE_ORDER, SEAT_COLORS } from './theme.ts';

export type Side = 'bottom' | 'left' | 'top' | 'right';

/** Cards drawn in a pile before the number alone carries the count. */
const PILE = 4;

const SHAPE = {
  road: 'M2 9 L16 3 L18 7 L4 13 Z',
  settlement: 'M3 14 V7 L10 2 L17 7 V14 Z',
  city: 'M2 14 V6 L6 3 L10 6 V1 H18 V14 Z',
};

function Supply({ kind, left, color }: { kind: keyof typeof SHAPE; left: number; color: string }) {
  return (
    <span className="supply" title={`${left} ${kind === 'city' ? 'cities' : `${kind}s`} left`}>
      <svg viewBox="0 0 20 16"><path d={SHAPE[kind]} fill={color} stroke="#0008" /></svg>
      {left}
    </span>
  );
}

interface Props {
  seat: number;
  side: Side;
  model: string;
  frame: Frame;
  time: SeatTime;
}

export function Seat({ seat, side, model, frame, time }: Props) {
  const p = frame.players[seat];
  const color = SEAT_COLORS[seat];
  const active = frame.actor === seat;
  const speaking = frame.seat === seat && frame.lines.length > 0;
  const name = shortName(model);
  const total = RESOURCE_ORDER.reduce((n, r) => n + p.resources[r], 0);

  return (
    <article className={`seat seat-${side}${active ? ' active' : ''}`} style={{ '--seat': color } as React.CSSProperties}>
      {speaking && (
        <div className="bubble">
          {/* Spot numbers mean nothing to someone looking at the table. */}
          {frame.lines.map((line, i) => <p key={i}>{line.replace(`${name} `, '').replace(/ (at|to hex) \d+$/, '')}</p>)}
          {frame.why && <q>{frame.why}</q>}
        </div>
      )}
      <div className="nameplate">
        <header>
          <svg className="avatar" viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r="19" fill="#14202c" stroke={color} strokeWidth="2" />
            <path d="M8 35 Q9 23 20 23 Q31 23 32 35 Q26 39 20 39 Q14 39 8 35 Z" fill={color} />
            <circle cx="20" cy="15" r="7.5" fill={color} />
          </svg>
          <span className="who">
            <strong title={model}>{name}</strong>
            <small>
              {total} cards{p.playedGuards > 0 && ` · ${p.playedGuards} ${p.playedGuards === 1 ? 'guard' : 'guards'}`}
              {p.longestPath > 0 && <span title="Longest continuous road"> · road {p.longestPath}</span>}
            </small>
          </span>
          <span className="points" title={p.points > p.publicPoints ? `${p.publicPoints} visible to the table, ${p.points} with hidden cards` : 'Points'}>
            {p.publicPoints}
            {p.points > p.publicPoints && <small> ({p.points})</small>}
          </span>
        </header>
        {time.total > 0 && (
          <small className="time" title="Time spent deciding: total and average per model call">
            ⏱ {duration(time.total)}{time.calls > 0 && ` · ${duration(time.average)} avg`}
          </small>
        )}
        <div className="awards">
          {frame.longestRoad === seat && <em>Longest road ({p.longestPath})</em>}
          {frame.largestGuard === seat && <em>Largest guard ({p.playedGuards})</em>}
        </div>
      </div>
      <div className="piles">
        {RESOURCE_ORDER.filter((r) => p.resources[r] > 0).map((r) => (
          <span key={r} className="pile">
            {Array.from({ length: Math.min(p.resources[r], PILE) }, (_, i) => <ResourceCard key={i} resource={r} />)}
            <b>{p.resources[r]}</b>
          </span>
        ))}
        {total === 0 && <span className="no-cards">no cards</span>}
      </div>
      {p.devCards.length > 0 && (
        <div className="dev-cards">
          {p.devCards.map((c, i) => <DevelopmentCard key={`${c}-${i}`} card={c} />)}
        </div>
      )}
      <footer>
        <Supply kind="road" left={PIECES.roads - p.roads.length} color={color} />
        <Supply kind="settlement" left={PIECES.settlements - p.settlements.length} color={color} />
        <Supply kind="city" left={PIECES.cities - p.cities.length} color={color} />
      </footer>
    </article>
  );
}
