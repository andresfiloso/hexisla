import { describe, expect, it } from 'vitest';
import { cues, lastRoll, rollCounts } from '../lib/cues.ts';
import type { Frame } from '../lib/types.ts';

const seat = () => ({
  resources: { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 },
  devCards: [], playedGuards: 0, longestPath: 0, roads: [] as number[], settlements: [], cities: [], points: 0, publicPoints: 0,
});
const frame = (patch: Partial<Frame> = {}): Frame => ({
  turn: 1, seat: 0, origin: null, model: null, why: null, ms: null, lines: [], phase: 'main', actor: 0,
  dice: null, bandit: 0, players: [seat(), seat()], trade: null, longestRoad: null, largestGuard: null, winner: null,
  ...patch,
});

describe('cues', () => {
  it('hears the roll and the production it brings', () => {
    const next = frame({ dice: [3, 4] });
    next.players[1].resources.wood = 1;
    expect(cues(frame(), next)).toEqual(['dice', 'gain']);
  });

  it('hears a road, and a turn change only when nothing else happens', () => {
    const next = frame({ turn: 2 });
    next.players[0].roads = [3];
    expect(cues(frame(), next)).toEqual(['road']);
    expect(cues(frame(), frame({ turn: 2 }))).toEqual(['turn']);
  });

  it('keeps the last roll on the table after the turn ends', () => {
    const frames = [frame(), frame({ dice: [6, 2] }), frame({ dice: [6, 2] }), frame()];
    expect(lastRoll(frames, 3)).toEqual({ dice: [6, 2], at: 1 });
    expect(lastRoll(frames, 0)).toBeNull();
    // Seen on two frames, rolled once.
    expect(rollCounts(frames, 3)[8 - 2]).toBe(1);
    expect(rollCounts(frames, 3).reduce((a, b) => a + b)).toBe(1);
  });
});
