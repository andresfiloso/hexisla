/** The offer to lay on the table at one frame, including the move that settles it. */
import { RESOURCES, type Bag } from '@hexisla/engine';
import type { Frame } from './types.ts';

export type Answer = 'accept' | 'reject' | 'counter' | null;

export interface TradeView {
  /** Who made the offer; `give` and `get` are from their side. */
  seat: number;
  give: Bag;
  get: Bag;
  answers: Answer[];
  /** With whom it closed, or null when it did not. */
  partner: number | null;
  outcome: 'open' | 'closed' | 'off';
}

export function tradeView(frames: Frame[], index: number): TradeView | null {
  const now = frames[index];
  const before = frames[index - 1];
  const trade = now.trade ?? before?.trade;
  if (!trade) return null;
  const { seat, give, get } = trade;
  const answers: Answer[] = trade.responses.map((r) => r?.kind ?? null);
  if (now.trade) return { seat, give, get, answers, partner: null, outcome: 'open' };

  const changed = (i: number) => RESOURCES.some((r) => now.players[i].resources[r] !== before.players[i].resources[r]);
  const partner = changed(seat) ? now.players.findIndex((_, i) => i !== seat && changed(i)) : -1;
  // The last refusal ends the offer in the same move, so the engine no longer lists it.
  if (partner < 0 && now.seat !== null && now.seat !== seat) answers[now.seat] = 'reject';
  return partner < 0
    ? { seat, give, get, answers, partner: null, outcome: 'off' }
    : { seat, give, get, answers, partner, outcome: 'closed' };
}
