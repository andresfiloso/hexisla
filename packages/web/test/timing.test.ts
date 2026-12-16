import { describe, expect, it } from 'vitest';
import { seatTimes } from '../lib/timing.ts';
import { duration, type Frame } from '../lib/types.ts';

const move = (seat: number, ms: number | null, origin = 'model') => ({ seat, ms, origin }) as Frame;

describe('seatTimes', () => {
  it('adds up each seat and averages only the moves that called a model', () => {
    const frames = [move(0, null), move(0, 4000), move(1, 9000), move(0, 0, 'plan'), move(0, 8000)];
    expect(seatTimes(frames, 3, 2)).toEqual([
      { total: 4000, calls: 1, average: 4000 },
      { total: 9000, calls: 1, average: 9000 },
    ]);
    expect(seatTimes(frames, 4, 2)[0]).toEqual({ total: 12000, calls: 2, average: 6000 });
    expect(duration(185_000)).toBe('3m 05s');
  });
});
