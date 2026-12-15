import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { greedyBot } from '@hexisla/players';
import { createRecorder } from '../../runner/src/dataset.ts';
import { runMatch } from '../../runner/src/match.ts';
import { framesOf, parseMatch, ranking, readMatch } from '../lib/matches.ts';

async function recorded(): Promise<{ text: string; points: number[] }> {
  const dir = mkdtempSync(join(tmpdir(), 'hexisla-web-'));
  const config = { seed: 'web', players: 3 };
  const recorder = createRecorder({ config, seats: ['a', 'b', 'c'], dir });
  const players = [0, 1, 2].map((i) => greedyBot(`g${i}`));
  const result = await runMatch({ config, players, onDecision: recorder.decision });
  recorder.result(result);
  const text = readFileSync(recorder.file, 'utf8');
  rmSync(dir, { recursive: true });
  return { text, points: result.points };
}

describe('match files', () => {
  it('rebuild the same game, incrementally and without leaking the seed', async () => {
    const { text, points } = await recorded();
    const match = parseMatch('2026-01-02T03-04-05-006Z-x', text, 0)!;
    expect(match.summary).toMatchObject({ status: 'finished', startedAt: '2026-01-02T03:04:05.006Z' });
    const all = framesOf(match);
    expect(all.frames.length).toBe(all.total);
    expect(all.frames.at(-1)!.players.map((p) => p.points)).toEqual(points);
    expect(framesOf(match, 10).frames).toEqual(all.frames.slice(10));
    expect(JSON.stringify(all)).not.toContain('"seed"');
    expect(ranking([match.summary]).map((r) => r.games)).toEqual([1, 1, 1]);
  });

  it('tell live matches from stopped ones, ignoring a half written line', async () => {
    const lines = (await recorded()).text.trim().split('\n');
    const partial = `${lines.slice(0, 20).join('\n')}\n{"type":"deci`;
    expect(parseMatch('m', partial, 0)!.summary.status).toBe('live');
    expect(parseMatch('m', partial, 3_600_000)!.summary.status).toBe('stopped');
    expect(parseMatch('m', partial, 0)!.decisions.length).toBe(19);
    expect(parseMatch('m', 'garbage', 0)).toBeNull();
  });

  it('refuse ids that would leave the data folder', async () => {
    expect(await readMatch('../../.env')).toBeNull();
    expect(await readMatch('..%2F.env')).toBeNull();
  });
});
