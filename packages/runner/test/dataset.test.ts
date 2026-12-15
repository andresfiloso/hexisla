import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { greedyBot } from '@hexisla/players';
import { createRecorder } from '../src/dataset.ts';
import { runMatch } from '../src/match.ts';

describe('dataset', () => {
  it('records every move with what the player saw, and the outcome', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hexisla-'));
    const config = { seed: 'data', players: 3 };
    const recorder = createRecorder({ config, seats: ['greedy', 'greedy', 'greedy'], dir });
    const players = [0, 1, 2].map((i) => greedyBot(`g${i}`));
    const result = await runMatch({ config, players, onDecision: recorder.decision });
    recorder.result(result);
    const rows = readFileSync(recorder.file, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
    rmSync(dir, { recursive: true });

    const decisions = rows.slice(1, -1);
    expect(rows[0].type).toBe('match');
    expect(decisions.map((d) => d.action)).toEqual(result.moves.map((m) => m.action));
    expect(rows.at(-1)).toMatchObject({ type: 'result', winner: result.state.winner, points: result.points });
    for (const d of decisions) {
      expect(d.view.viewer).toBe(d.seat);
      expect(d.view).not.toHaveProperty('board');
      expect(d.view.players.every((p: object) => !('resources' in p))).toBe(true);
      expect(['code', 'forced']).toContain(d.origin);
    }
  });
});
