import { describe, expect, it } from 'vitest';
import { RESOURCES, type GameState } from '@hexisla/engine';
import { greedyBot, randomBot, type Player } from '@hexisla/players';
import { replay, runMatch } from '../src/match.ts';

/** Deterministic stand-in for Math.random. */
const sequence = (seed: number) => () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

function checkInvariants(s: GameState) {
  for (const r of RESOURCES) {
    expect(s.bank[r]).toBeGreaterThanOrEqual(0);
    expect(s.bank[r] + s.players.reduce((n, p) => n + p.resources[r], 0)).toBe(19);
  }
  const held = s.players.reduce((n, p) => n + p.devCards.length + p.newDevCards.length, 0);
  expect(held + s.devDeck.length).toBeLessThanOrEqual(25);
  const buildings = s.players.flatMap((p) => [...p.settlements, ...p.cities]);
  expect(new Set(buildings).size).toBe(buildings.length);
  for (const v of buildings) for (const n of s.board.vertices[v].neighbors) expect(buildings).not.toContain(n);
  const roads = s.players.flatMap((p) => p.roads);
  expect(new Set(roads).size).toBe(roads.length);
  for (const p of s.players) {
    expect(p.roads.length).toBeLessThanOrEqual(15);
    expect(p.settlements.length).toBeLessThanOrEqual(5);
    expect(p.cities.length).toBeLessThanOrEqual(4);
  }
}

const seats = (n: number, make: (i: number) => Player) => Array.from({ length: n }, (_, i) => make(i));

describe('full games', () => {
  it('keeps the rules intact over random play and replays identically', async () => {
    for (let game = 0; game < 30; game++) {
      const n = game % 2 === 0 ? 3 : 4;
      const config = { seed: `fuzz-${game}`, maxTurns: 150 };
      const result = await runMatch({ config, players: seats(n, (i) => randomBot(`r${i}`, sequence(game * 10 + i + 1))) });
      expect(result.state.phase).toBe('gameOver');
      expect(result.fallbacks).toEqual(Array(n).fill(0));
      checkInvariants(result.state);
      expect(replay({ ...config, players: n }, result.moves)).toEqual(result.state);
    }
  }, 120_000);

  it('greedy bots finish games with a winner', async () => {
    let won = 0;
    for (let game = 0; game < 20; game++) {
      const result = await runMatch({ config: { seed: `greedy-${game}` }, players: seats(4, (i) => greedyBot(`g${i}`)) });
      checkInvariants(result.state);
      expect(result.fallbacks).toEqual([0, 0, 0, 0]);
      if (result.state.winner !== null) won++;
    }
    expect(won).toBeGreaterThanOrEqual(19);
  }, 120_000);

  it('survives players that fail, lie or hang', async () => {
    let asked = 0;
    const broken: Player = { name: 'x', kind: 'agent', decide: () => { asked++; throw new Error('boom'); } };
    const illegal: Player = { name: 'y', kind: 'agent', decide: () => ({ type: 'buildCity', vertex: -1 }) };
    const silent: Player = { name: 'z', kind: 'agent', decide: () => new Promise(() => {}) };
    const result = await runMatch({
      config: { seed: 'broken', maxTurns: 2 },
      players: [broken, illegal, silent],
      timeoutMs: 5,
    });
    expect(result.state.phase).toBe('gameOver');
    expect(result.fallbacks).toEqual(result.decisions);
    expect(asked).toBe(2 * result.decisions[0]);
  });
});
