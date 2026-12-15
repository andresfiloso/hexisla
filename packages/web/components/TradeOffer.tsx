import type { Bag } from '@hexisla/engine';
import type { TradeView } from '../lib/trade.ts';
import { shortName } from '../lib/types.ts';
import { ResourceCard } from './Cards.tsx';
import { RESOURCE_ORDER, SEAT_COLORS } from './theme.ts';

const MARK = { accept: '✓', reject: '✗', counter: '⇄' } as const;
const WORD = { accept: 'accepts', reject: 'rejects', counter: 'counteroffers' } as const;

const cards = (bag: Bag) =>
  RESOURCE_ORDER.flatMap((r) => Array.from({ length: bag[r] }, (_, i) => <ResourceCard key={`${r}-${i}`} resource={r} />));

/** The offer on the table: what is given, what is asked and who says what. */
export function TradeOffer({ trade, seats }: { trade: TradeView; seats: string[] }) {
  const { seat, give, get, answers, partner, outcome } = trade;
  return (
    <aside className={`trade ${outcome}`} style={{ '--seat': SEAT_COLORS[seat] } as React.CSSProperties}>
      <strong>
        {shortName(seats[seat])}{' '}
        <small>
          {outcome === 'open' ? 'offers' : outcome === 'closed' ? `trades with ${shortName(seats[partner!])}` : 'gets no deal'}
        </small>
      </strong>
      <div className="terms">
        <span>{cards(give)}</span>
        <b>for</b>
        <span>{cards(get)}</span>
      </div>
      <ul>
        {seats.map((model, i) =>
          i === seat ? null : (
            <li
              key={i}
              className={`${answers[i] ?? 'waiting'}${partner === i ? ' chosen' : ''}`}
              style={{ borderColor: SEAT_COLORS[i] }}
              title={`${shortName(model)} ${answers[i] ? WORD[answers[i]] : 'has not answered'}`}
            >
              <i className="dot" style={{ background: SEAT_COLORS[i] }} />
              <b>{answers[i] ? MARK[answers[i]] : '…'}</b>
            </li>
          ),
        )}
      </ul>
    </aside>
  );
}
