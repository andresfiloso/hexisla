import { describe, expect, it } from 'vitest';
import { hold } from '../lib/pace.ts';
import { tradeView } from '../lib/trade.ts';
import type { Frame } from '../lib/types.ts';

const bag = (wood = 0, ore = 0) => ({ wood, brick: 0, sheep: 0, wheat: 0, ore });
const seat = (resources = bag()) => ({
  resources, devCards: [], playedGuards: 0, longestPath: 0, roads: [], settlements: [], cities: [], points: 0, publicPoints: 0,
});
const frame = (patch: Partial<Frame> = {}): Frame => ({
  turn: 1, seat: 0, origin: null, model: null, why: null, ms: null, lines: [], phase: 'main', actor: 0,
  dice: null, bandit: 0, players: [seat(bag(1)), seat(bag(0, 1)), seat()], trade: null,
  longestRoad: null, largestGuard: null, winner: null,
  ...patch,
});
const offer = { seat: 0, give: bag(1), get: bag(0, 1), responses: [null, { kind: 'accept' as const }, null] };

describe('tradeView', () => {
  it('shows an open offer, then with whom it closed', () => {
    const frames = [frame({ trade: offer }), frame({ players: [seat(bag(0, 1)), seat(bag(1)), seat()] })];
    expect(tradeView(frames, 0)).toMatchObject({ outcome: 'open', answers: [null, 'accept', null] });
    expect(tradeView(frames, 1)).toMatchObject({ outcome: 'closed', partner: 1 });
  });

  it('records the last refusal of an offer that fell through', () => {
    const open = { ...offer, responses: [null, { kind: 'reject' as const }, null] };
    const frames = [frame({ trade: open }), frame({ seat: 2 }), frame()];
    expect(tradeView(frames, 1)).toMatchObject({ outcome: 'off', answers: [null, 'reject', 'reject'] });
    expect(tradeView(frames, 2)).toBeNull();
  });
});

describe('hold', () => {
  it('lingers on a roll and hurries past a quiet move', () => {
    const frames = [frame(), frame({ dice: [2, 3] }), frame({ dice: [2, 3] })];
    expect(hold(frames, 1)).toBeGreaterThan(hold(frames, 2));
  });
});
