/** One JSONL file per match: a header, a row per move and the outcome. */
import { randomUUID } from 'node:crypto';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createGame, type GameConfig, type GameState } from '@hexisla/engine';
import type { Decision, MatchResult } from './match.ts';

/** The rows of a match file. Shared by every place that stores a match. */
export const rows = {
  header: (config: GameConfig, seats: string[]) => ({ type: 'match', version: 1, config, seats, board: createGame(config).board }),
  // The board never changes, so it is stored once instead of in every view.
  decision: ({ view: { board: _board, ...view }, ...decision }: Decision) => ({ type: 'decision', ...decision, view }),
  abort: (reason: string) => ({ type: 'abort', reason }),
  result: (state: GameState, points: number[]) => ({ type: 'result', winner: state.winner, turns: state.turn, points }),
};

export function createRecorder({ config, seats, dir = 'data' }: { config: GameConfig; seats: string[]; dir?: string }) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}.jsonl`);
  const write = (row: object) => appendFileSync(file, `${JSON.stringify(row)}\n`);
  write(rows.header(config, seats));
  return {
    file,
    decision(decision: Decision): void {
      write(rows.decision(decision));
    },
    /** Marks a match that stopped before the end, so it is not taken for a live one. */
    abort(reason: string): void {
      write(rows.abort(reason));
    },
    result({ state, points }: MatchResult): void {
      write(rows.result(state, points));
    },
  };
}
