/** One JSONL file per match: a header, a row per move and the outcome. */
import { randomUUID } from 'node:crypto';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createGame, type GameConfig } from '@hexisla/engine';
import type { Decision, MatchResult } from './match.ts';

export function createRecorder({ config, seats, dir = 'data' }: { config: GameConfig; seats: string[]; dir?: string }) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}.jsonl`);
  const write = (row: object) => appendFileSync(file, `${JSON.stringify(row)}\n`);
  // The board never changes, so it is stored once instead of in every view.
  write({ type: 'match', version: 1, config, seats, board: createGame(config).board });
  return {
    file,
    decision({ view: { board: _board, ...view }, ...decision }: Decision): void {
      write({ type: 'decision', ...decision, view });
    },
    /** Marks a match that stopped before the end, so it is not taken for a live one. */
    abort(reason: string): void {
      write({ type: 'abort', reason });
    },
    result({ state, points }: MatchResult): void {
      write({ type: 'result', winner: state.winner, turns: state.turn, points });
    },
  };
}
