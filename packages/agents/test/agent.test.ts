import { describe, expect, it } from 'vitest';
import { actorOf, applyAction, createGame, legalActions, viewFor, type Action, type GameState } from '@hexisla/engine';
import { FatalPlayerError, randomBot, type DecisionRequest } from '@hexisla/players';
import { runMatch } from '../../runner/src/match.ts';
import { createAgent, parseAnswer, resolve } from '../src/agent.ts';
import { decodeOpen, encode } from '../src/codes.ts';
import { buildPrompt } from '../src/prompt.ts';
import { PaidModelError, isFree } from '../src/free-models.ts';
import type { Complete } from '../src/gateway.ts';

const request = (s: GameState): DecisionRequest => {
  const seat = actorOf(s)!;
  return { view: viewFor(s, seat), legal: legalActions(s, seat) };
};

function mainPhase(): GameState {
  let s = createGame({ players: 4, seed: 'agents' });
  while (s.turn === 0) s = applyAction(s, actorOf(s)!, legalActions(s, actorOf(s)!)[0]).state;
  s.phase = 'main';
  return s;
}

const reply = (text: string) => ({ text, inputTokens: 10, outputTokens: 5 });
const answer = (...moves: string[]) => reply(JSON.stringify({ why: 'x', moves }));
/** A model that picks the first listed option, and composes discards from its hand. */
const obedient: Complete = async ({ prompt }) => {
  const first = prompt.split('OPTIONS:\n')[1].split('\n')[0];
  if (!first.startsWith('discard')) return answer(first.split('  #')[0]);
  let left = Number(/exactly (\d+) cards/.exec(first)![1]);
  const hand = /Your hand: (.*?)\. Your dev cards/.exec(prompt)![1].split(' ');
  const parts = hand.flatMap((entry) => {
    const [resource, held] = entry.split('=');
    const n = Math.min(left, Number(held));
    left -= n;
    return n > 0 ? [`${resource}=${n}`] : [];
  });
  return answer(`discard ${parts.join(' ')}`);
};

describe('free models only', () => {
  const free = { prompt: '0', completion: '0', web_search: '0.0025', discount: 0 };

  it('requires every provider to charge zero', () => {
    expect(isFree([{ provider_name: 'a', pricing: free }])).toBe(true);
    expect(isFree([{ provider_name: 'a', pricing: free }, { provider_name: 'b', pricing: { ...free, completion: '0.0000001' } }])).toBe(false);
    expect(isFree([{ provider_name: 'a', pricing: { ...free, internal_reasoning: '0.1' } }])).toBe(false);
    expect(isFree([{ provider_name: 'a', pricing: { ...free, request: [{ cost: '1' }] } }])).toBe(false);
  });

  it('treats unknown prices as paid', () => {
    expect(isFree([])).toBe(false);
    expect(isFree([{ provider_name: 'a' }])).toBe(false);
    expect(isFree([{ provider_name: 'a', pricing: {} }])).toBe(false);
    expect(isFree([{ provider_name: 'a', pricing: { prompt: '', completion: '0' } }])).toBe(false);
  });
});

describe('codes', () => {
  it('give every legal action a distinct, readable form', () => {
    let s = createGame({ players: 4, seed: 'codes' });
    for (let i = 0; i < 300 && s.phase !== 'gameOver'; i++) {
      const seat = actorOf(s)!;
      const legal = legalActions(s, seat);
      expect(new Set(legal.map(encode)).size).toBe(legal.length);
      for (const a of legal) {
        if (a.type === 'offerTrade' || a.type === 'counterTrade' || a.type === 'discard') {
          expect(decodeOpen(encode(a))).toEqual(a);
        }
      }
      s = applyAction(s, seat, legal[(i * 7) % legal.length]).state;
    }
  });

  it('accept answers wrapped in prose or code fences', () => {
    expect(parseAnswer('Sure!\n```json\n{"why":"a","moves":["  END "]}\n```').moves).toEqual(['end']);
    expect(parseAnswer('{"move":"confirm p2"}').moves).toEqual(['confirm P2']);
    expect(() => parseAnswer('I will roll')).toThrow();
  });

  it('ignore an option description copied along with the move', () => {
    const moves = ['settlement 2 [brick3 wheat5]', 'bandit 4 rob p3 sheep6', 'road 7  # joins v1 and v2', 'road 0 1'];
    expect(parseAnswer(JSON.stringify({ moves })).moves).toEqual(['settlement 2', 'bandit 4 rob P3', 'road 7', 'road 0 1']);
  });

  it('only resolve offers the player can actually make', () => {
    const s = mainPhase();
    s.players[0].resources = { wood: 2, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    expect(resolve('offer wood=2 for ore=1', request(s))).toMatchObject({ type: 'offerTrade' });
    expect(resolve('wood 2 for ore 1', request(s))).toMatchObject({ type: 'offerTrade', give: { wood: 2 } });
    expect(resolve('offer ore=1 for wood=1', request(s))).toBeNull();
    expect(resolve('offer wood=1 for wood=1', request(s))).toBeNull();
    expect(resolve('settlement 999', request(s))).toBeNull();
  });
});

describe('agent', () => {
  it('runs planned moves without a new call, and asks again when the plan breaks', async () => {
    const s = mainPhase();
    s.players[0].resources = { wood: 8, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    let calls = 0;
    const agent = createAgent({
      name: 'a',
      model: 'm',
      complete: async () => (++calls === 1 ? answer('end', 'bank wood ore', 'city 999') : answer('end')),
    });
    await agent.decide(request(s));
    expect(await agent.decide(request(s))).toMatchObject({ type: 'bankTrade' });
    expect(calls).toBe(1);
    expect(await agent.decide(request(s))).toEqual({ type: 'endTurn' });
    expect(calls).toBe(2);
  });

  it('switches to a backup model and stops when none is left', async () => {
    const used: string[] = [];
    const agent = createAgent({
      name: 'a',
      model: 'first',
      backups: ['second'],
      maxFailures: 2,
      complete: async ({ model }) => (used.push(model), reply('nonsense')),
    });
    const s = mainPhase();
    for (let i = 0; i < 3; i++) await expect(agent.decide(request(s))).rejects.toThrow();
    await expect(agent.decide(request(s))).rejects.toThrow(FatalPlayerError);
    expect(used).toEqual(['first', 'first', 'second', 'second']);
    expect(agent.models).toEqual(['first', 'second']);
  });

  it('rejects offers it cannot accept without calling the model', async () => {
    let s = mainPhase();
    s.players[0].resources = { wood: 1, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    s.players[1].resources = { wood: 0, brick: 0, sheep: 1, wheat: 0, ore: 0 };
    s = applyAction(s, 0, resolve('offer wood=1 for ore=1', request(s))!).state;
    let calls = 0;
    const complete: Complete = async () => (calls++, answer('reject'));
    expect(await createAgent({ name: 'a', model: 'm', complete }).decide(request(s))).toEqual({ type: 'rejectTrade' });
    expect(calls).toBe(0);
    await createAgent({ name: 'a', model: 'm', complete, autoReject: false }).decide(request(s));
    expect(calls).toBe(1);
  });

  it('waits out rate limits', async () => {
    let calls = 0;
    const agent = createAgent({
      name: 'a',
      model: 'm',
      wait: async () => {},
      complete: async () => {
        if (++calls < 3) throw Object.assign(new Error('slow down'), { statusCode: 429 });
        return answer('end');
      },
    });
    expect(await agent.decide(request(mainPhase()))).toEqual({ type: 'endTurn' });
  });

  it('stops the whole match instead of paying', async () => {
    const paid = createAgent({ name: 'a', model: 'm', complete: async () => { throw new PaidModelError('charged'); } });
    const players = [paid, randomBot('b'), randomBot('c')];
    await expect(runMatch({ config: { seed: 'paid' }, players })).rejects.toThrow(PaidModelError);
  });

  it('plays whole games through the text interface', async () => {
    const seats = [0, 1, 2, 3].map((i) => createAgent({ name: `a${i}`, model: 'm', complete: obedient }));
    const result = await runMatch({ config: { seed: 'text', maxTurns: 60 }, players: seats });
    expect(result.state.phase).toBe('gameOver');
    expect(result.fallbacks).toEqual([0, 0, 0, 0]);
  });
});

describe('prompt', () => {
  /** Seat 0 is one point short, with a path of four roads that one more would turn into longest road. */
  function oneRoadFromWinning(): GameState {
    const s = mainPhase();
    const path = [0];
    const edges: number[] = [];
    while (edges.length < 4) {
      const edge = s.board.vertices[path.at(-1)!].edges.find((e) => {
        return !s.board.edges[e].vertices.every((v) => path.includes(v));
      })!;
      edges.push(edge);
      path.push(s.board.edges[edge].vertices.find((v) => !path.includes(v))!);
    }
    for (const p of s.players) Object.assign(p, { roads: [], settlements: [], cities: [] });
    Object.assign(s.players[0], { roads: edges, settlements: [path[0]] });
    s.current = 0;
    s.config.victoryPoints = 3;
    return s;
  }

  const prompt = (s: GameState) => {
    const { view, legal } = request(s);
    return buildPrompt(view, legal);
  };

  it('says which road takes longest road and wins', () => {
    const s = oneRoadFromWinning();
    s.players[0].resources = { wood: 1, brick: 1, sheep: 0, wheat: 0, ore: 0 };
    const text = prompt(s);
    expect(text).toContain('4 roads (longest path 4)');
    expect(text).toMatch(/^road \d+ {2}# .*your longest path becomes 5, takes longest road \(\+2\), you win$/m);
    expect(text).not.toContain('once you can pay');
  });

  it('lists that road even before it can be paid for', () => {
    const s = oneRoadFromWinning();
    s.players[0].resources = { wood: 0, brick: 0, sheep: 0, wheat: 4, ore: 0 };
    expect(prompt(s)).toMatch(/once you can pay wood\+brick: road \d+ \(your longest path becomes 5, takes longest road \(\+2\), you win\)/);
  });

  it('lists two roads when one is not enough', () => {
    const s = oneRoadFromWinning();
    s.players[0].roads.pop();
    s.players[0].resources = { wood: 2, brick: 2, sheep: 0, wheat: 0, ore: 0 };
    expect(prompt(s)).toMatch(/Two roads that together .*you win.*road \d+ then road \d+/);
  });

  it('writes hex numbers so they cannot be read as card amounts', () => {
    expect(prompt(mainPhase())).toMatch(/(wood|brick|sheep|wheat|ore)\(\d+\)/);
    expect(prompt(mainPhase())).not.toMatch(/(wood|brick|sheep|wheat|ore)\d/);
  });

  it('does not end the turn on a plan while a build is available', async () => {
    const s = mainPhase();
    s.players[0].resources = { wood: 0, brick: 0, sheep: 0, wheat: 2, ore: 3 };
    s.current = 0;
    let calls = 0;
    const agent = createAgent({
      name: 'a',
      model: 'm',
      complete: async () => answer(++calls === 1 ? 'buy-card' : 'end', 'end'),
    });
    s.players[0].resources = { wood: 0, brick: 0, sheep: 1, wheat: 3, ore: 4 };
    await agent.decide(request(s));
    s.players[0].resources = { wood: 0, brick: 0, sheep: 0, wheat: 2, ore: 3 };
    await agent.decide(request(s));
    expect(calls).toBe(2);
  });
});
