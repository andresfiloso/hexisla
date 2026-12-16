import { createGame } from '@hexisla/engine';
import { describe, expect, it } from 'vitest';
import { flights } from '../lib/flights.ts';
import type { Frame } from '../lib/types.ts';

const { board } = createGame({ players: 3, seed: 'flights' });
const seat = () => ({
  resources: { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 },
  devCards: [], playedGuards: 0, longestPath: 0, roads: [], settlements: [] as number[], cities: [], points: 0, publicPoints: 0,
});
const frame = (patch: Partial<Frame> = {}): Frame => ({
  turn: 1, seat: 0, origin: null, model: null, why: null, ms: null, lines: [], phase: 'main', actor: 0,
  dice: null, bandit: -1, players: [seat(), seat(), seat()], trade: null, longestRoad: null, largestGuard: null, winner: null,
  ...patch,
});

describe('flights', () => {
  it('sends production from the hex that rolled to the owner of the building', () => {
    const hex = board.hexes.find((h) => h.terrain !== 'desert')!;
    const resource = hex.terrain as Exclude<typeof hex.terrain, 'desert'>;
    const next = frame({ dice: [hex.token! - 1, 1] });
    next.players[1].settlements = [hex.vertices[0]];
    next.players[1].resources[resource] = 1;
    expect(flights(board, frame(), next)).toEqual([{ resource, count: 1, from: { hex: hex.id }, to: { seat: 1 } }]);
  });

  it('moves a traded card between seats and a paid card to the bank', () => {
    const prev = frame();
    prev.players[0].resources.wood = 2;
    const next = frame();
    next.players[2].resources.wood = 1;
    expect(flights(board, prev, next)).toEqual([
      { resource: 'wood', count: 1, from: { seat: 0 }, to: { seat: 2 } },
      { resource: 'wood', count: 1, from: { seat: 0 }, to: 'bank' },
    ]);
  });
});
