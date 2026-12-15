/** How long playback stays on a move: longer on the ones worth watching. */
import { cues, type Cue } from './cues.ts';
import type { Frame } from './types.ts';

const HOLD: Record<Cue, number> = {
  win: 3000,
  dice: 1900,
  trade: 1900,
  bandit: 1600,
  build: 1600,
  card: 1400,
  road: 1000,
  gain: 1000,
  turn: 350,
};
const QUIET = 350;
const TALK = 900;

/** Milliseconds on `frames[index]` at normal speed. */
export function hold(frames: Frame[], index: number): number {
  const now = frames[index];
  const before = frames[index - 1];
  if (!before) return TALK;
  // Answers to an offer, and the move that settles it, deserve a look.
  const trading = now.trade || before.trade ? HOLD.trade : 0;
  return Math.max(trading, now.lines.length ? TALK : QUIET, ...cues(before, now).map((c) => HOLD[c]));
}
