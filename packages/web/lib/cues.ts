/** What just happened between two consecutive frames, for sounds. */
import type { Frame, SeatState } from './types.ts';

export type Cue = 'dice' | 'road' | 'build' | 'card' | 'gain' | 'bandit' | 'trade' | 'turn' | 'win';

export function cues(prev: Frame, next: Frame): Cue[] {
  const sum = (frame: Frame, of: (p: SeatState) => number) => frame.players.reduce((n, p) => n + of(p), 0);
  const grew = (of: (p: SeatState) => number) => sum(next, of) > sum(prev, of);
  const found: Cue[] = [];
  if (prev.winner === null && next.winner !== null) found.push('win');
  if (!prev.dice && next.dice) found.push('dice');
  if (next.bandit !== prev.bandit) found.push('bandit');
  if (grew((p) => p.roads.length)) found.push('road');
  if (grew((p) => p.settlements.length) || grew((p) => p.cities.length)) found.push('build');
  if (grew((p) => p.devCards.length)) found.push('card');
  if (prev.phase !== 'tradeResponse' && next.phase === 'tradeResponse') found.push('trade');
  const gained = next.players.some((p, i) =>
    Object.entries(p.resources).some(([r, n]) => n > prev.players[i].resources[r as keyof typeof p.resources]),
  );
  if (gained) found.push('gain');
  if (next.turn !== prev.turn && found.length === 0) found.push('turn');
  return found;
}

/** The roll to leave on the table: the latest one up to `index`, and the frame where it happened. */
export function lastRoll(frames: Frame[], index: number): { dice: [number, number]; at: number } | null {
  for (let i = index; i >= 0; i--) {
    const { dice } = frames[i];
    if (dice && !frames[i - 1]?.dice) return { dice, at: i };
  }
  return null;
}

/** Times each sum from 2 to 12 was rolled, up to `index`. */
export function rollCounts(frames: Frame[], index: number): number[] {
  const counts = Array<number>(11).fill(0);
  for (let i = 1; i <= index; i++) {
    const { dice } = frames[i];
    if (dice && !frames[i - 1].dice) counts[dice[0] + dice[1] - 2]++;
  }
  return counts;
}
