/** How long each seat has spent deciding, up to one frame. */
import type { Frame } from './types.ts';

export interface SeatTime {
  total: number;
  /** Decisions that needed a model call: planned and automatic moves cost none. */
  calls: number;
  average: number;
}

export function seatTimes(frames: Frame[], index: number, seats: number): SeatTime[] {
  const times = Array.from({ length: seats }, () => ({ total: 0, calls: 0, spent: 0 }));
  for (let i = 0; i <= index; i++) {
    const { seat, ms, origin } = frames[i];
    if (seat === null || ms === null) continue;
    times[seat].total += ms;
    if (origin === 'model' || origin === 'fallback') {
      times[seat].calls++;
      times[seat].spent += ms;
    }
  }
  return times.map(({ total, calls, spent }) => ({ total, calls, average: calls ? spent / calls : 0 }));
}
