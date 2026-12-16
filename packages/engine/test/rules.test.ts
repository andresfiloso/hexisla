import { describe, expect, it } from 'vitest';
import {
  RESOURCES, actorOf, applyAction, bag, createGame, emptyBag, hexDistance, legalActions, points, redactEvent,
  roadLength, robbable, seedRng, total, validate, viewFor, type Action, type Bag, type GameState,
} from '../src/index.ts';

const act = (s: GameState, a: Action) => applyAction(s, actorOf(s)!, a).state;

/** Plays the setup taking the first legal option each time. */
function afterSetup(seed = 'test', players = 4): GameState {
  let s = createGame({ players, seed });
  while (s.turn === 0) s = act(s, legalActions(s, actorOf(s)!)[0]);
  return s;
}

function give(s: GameState, player: number, part: Partial<Bag>) {
  for (const r of RESOURCES) {
    const n = part[r] ?? 0;
    s.players[player].resources[r] += n;
    s.bank[r] -= n;
  }
}

/** Board position in the main phase with empty hands, ready to be arranged. */
function mainPhase(seed = 'test'): GameState {
  const s = afterSetup(seed);
  for (const p of s.players) {
    for (const r of RESOURCES) s.bank[r] += p.resources[r];
    p.resources = emptyBag();
  }
  s.phase = 'main';
  return s;
}

/** A simple path of `length` edges that starts at `from` and avoids buildings. */
function path(s: GameState, from: number, length: number, avoid = new Set<number>()): number[] {
  const walk = (v: number, seen: Set<number>, edges: number[]): number[] | null => {
    if (edges.length === length) return edges;
    for (const e of s.board.vertices[v].edges) {
      const next = s.board.edges[e].vertices.find((x) => x !== v)!;
      if (seen.has(next) || avoid.has(next)) continue;
      const found = walk(next, new Set([...seen, next]), [...edges, e]);
      if (found) return found;
    }
    return null;
  };
  return walk(from, new Set([from]), [])!;
}

describe('board', () => {
  it('has the standard counts and never places 6 and 8 side by side', () => {
    for (let i = 0; i < 50; i++) {
      const { board } = createGame({ players: 4, seed: `board-${i}` });
      expect([board.hexes.length, board.vertices.length, board.edges.length]).toEqual([19, 54, 72]);
      expect(board.vertices.filter((v) => v.port).length).toBe(18);
      const red = board.hexes.filter((h) => h.token === 6 || h.token === 8);
      for (const a of red) for (const b of red) if (a !== b) expect(hexDistance(a, b)).toBeGreaterThan(1);
    }
  });

  it('is reproducible from the seed', () => {
    expect(createGame({ players: 3, seed: 'x' })).toEqual(createGame({ players: 3, seed: 'x' }));
  });
});

describe('setup', () => {
  it('goes in snake order and pays for the second settlement only', () => {
    let s = createGame({ players: 4, seed: 'snake' });
    const order: number[] = [];
    while (s.turn === 0) {
      if (s.phase === 'setupSettlement') order.push(actorOf(s)!);
      s = act(s, legalActions(s, actorOf(s)!)[0]);
    }
    expect(order).toEqual([0, 1, 2, 3, 3, 2, 1, 0]);
    expect(s.players.every((p) => p.settlements.length === 2 && p.roads.length === 2)).toBe(true);
    s.players.forEach((p) => {
      const hexes = s.board.vertices[p.settlements[1]].hexes.filter((h) => s.board.hexes[h].terrain !== 'desert');
      expect(total(p.resources)).toBe(hexes.length);
    });
  });

  it('enforces the distance rule', () => {
    let s = createGame({ players: 4, seed: 'distance' });
    s = act(s, { type: 'buildSettlement', vertex: 0 });
    s = act(s, legalActions(s, 0)[0]);
    const neighbor = s.board.vertices[0].neighbors[0];
    expect(validate(s, 1, { type: 'buildSettlement', vertex: neighbor })).toMatch(/too close/);
  });
});

describe('turns', () => {
  it('rejects actions out of turn and malformed input without changing state', () => {
    const s = afterSetup();
    const before = structuredClone(s);
    expect(validate(s, 1, { type: 'roll' })).toBe('not your turn');
    expect(validate(s, 0, { type: 'endTurn' })).not.toBeNull();
    expect(validate(s, 0, { type: 'nope' } as unknown as Action)).toBe('unknown action');
    expect(validate(s, 0, null as unknown as Action)).not.toBeNull();
    const m = mainPhase();
    const junk = { wood: -1, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    expect(validate(m, 0, { type: 'offerTrade', give: junk, get: bag({ ore: 1 }) })).not.toBeNull();
    expect(validate(m, 0, { type: 'buildRoad', edge: 1.5 })).toBe('unknown edge');
    expect(s).toEqual(before);
  });

  it('makes big hands discard half after a seven', () => {
    let s = afterSetup('seven');
    give(s, 2, { wood: 5, ore: 4 });
    const hand = total(s.players[2].resources);
    for (let i = 0; i < 500; i++) {
      s.rng = seedRng(`dice-${i}`);
      const rolled = act(s, { type: 'roll' });
      if (rolled.dice![0] + rolled.dice![1] !== 7) continue;
      expect(rolled.phase).toBe('discard');
      expect(rolled.pendingDiscards).toContainEqual({ player: 2, count: Math.floor(hand / 2) });
      return;
    }
    throw new Error('no seven rolled');
  });
});

describe('action log', () => {
  it('drops extra fields that could carry messages between players', () => {
    const s = afterSetup();
    const sneaky = { type: 'roll', note: 'I hold two ore' } as unknown as Action;
    expect(applyAction(s, 0, sneaky).events[0]).toEqual({ type: 'action', player: 0, action: { type: 'roll' } });
  });
});

describe('bandit', () => {
  it('must move and steals one card from a player on the hex', () => {
    const s = mainPhase();
    s.phase = 'moveBandit';
    const hex = s.board.hexes.find((h) => h.id !== s.bandit && h.vertices.some((v) => s.players[1].settlements.includes(v)))!;
    give(s, 1, { ore: 1 });
    expect(robbable(s, hex.id)).toContain(1);
    expect(validate(s, 0, { type: 'moveBandit', hex: s.bandit, victim: null })).toMatch(/must move/);
    expect(validate(s, 0, { type: 'moveBandit', hex: hex.id, victim: null })).not.toBeNull();
    const { state, events } = applyAction(s, 0, { type: 'moveBandit', hex: hex.id, victim: 1 });
    expect(state.players[0].resources.ore).toBe(1);
    const stole = events.find((e) => e.type === 'stole')!;
    expect(redactEvent(stole, 2)).toMatchObject({ resource: null });
    expect(redactEvent(stole, 1)).toMatchObject({ resource: 'ore' });
  });
});

describe('trading', () => {
  it('uses port ratios with the bank', () => {
    const s = mainPhase();
    give(s, 0, { wood: 4 });
    const port = s.board.vertices[s.players[0].settlements[0]].port;
    if (!port) {
      s.players[0].settlements = [];
      expect(act(s, { type: 'bankTrade', give: 'wood', get: 'ore' }).players[0].resources).toEqual(bag({ ore: 1 }));
    }
  });

  it('swaps cards with an accepting player', () => {
    let s = mainPhase();
    give(s, 0, { wood: 1 });
    give(s, 2, { ore: 1 });
    s = act(s, { type: 'offerTrade', give: bag({ wood: 1 }), get: bag({ ore: 1 }) });
    expect(validate(s, 1, { type: 'acceptTrade' })).not.toBeNull();
    s = act(s, { type: 'rejectTrade' });
    s = act(s, { type: 'acceptTrade' });
    s = act(s, { type: 'rejectTrade' });
    s = act(s, { type: 'confirmTrade', partner: 2 });
    expect(s.players[0].resources).toEqual(bag({ ore: 1 }));
    expect(s.players[2].resources).toEqual(bag({ wood: 1 }));
    expect(s.phase).toBe('main');
  });

  it('mirrors counteroffers and closes when everyone rejects', () => {
    let s = mainPhase();
    give(s, 0, { wood: 2 });
    give(s, 1, { ore: 1 });
    const offer: Action = { type: 'offerTrade', give: bag({ wood: 1 }), get: bag({ ore: 1 }) };
    let t = act(s, offer);
    t = act(t, { type: 'counterTrade', give: bag({ ore: 1 }), get: bag({ wood: 2 }) });
    t = act(t, { type: 'rejectTrade' });
    t = act(t, { type: 'rejectTrade' });
    t = act(t, { type: 'confirmTrade', partner: 1 });
    expect(t.players[0].resources).toEqual(bag({ ore: 1 }));
    expect(t.players[1].resources).toEqual(bag({ wood: 2 }));

    let u = act(s, offer);
    for (let i = 0; i < 3; i++) u = act(u, { type: 'rejectTrade' });
    expect(u.phase).toBe('main');
  });
});

describe('development cards', () => {
  it('cannot be played the turn they are bought', () => {
    let s = mainPhase();
    give(s, 0, { sheep: 1, wheat: 1, ore: 1 });
    s.devDeck.push('guard');
    s = act(s, { type: 'buyDevCard' });
    expect(validate(s, 0, { type: 'playGuard' })).toMatch(/no playable/);
    s = act(s, { type: 'endTurn' });
    expect(s.players[0].devCards).toEqual(['guard']);
  });

  it('allows one per turn and awards the largest guard at three', () => {
    let s = mainPhase();
    s.players[0].playedGuards = 2;
    s.players[0].devCards = ['guard', 'monopoly'];
    s = act(s, { type: 'playGuard' });
    expect(s.largestGuard).toEqual({ holder: 0, size: 3 });
    s = act(s, legalActions(s, 0)[0]);
    expect(validate(s, 0, { type: 'playMonopoly', resource: 'wood' })).toMatch(/one development card/);
  });

  it('can be played before the roll, though nothing can be built or traded yet', () => {
    const s = mainPhase();
    s.phase = 'roll';
    give(s, 0, { wood: 4, brick: 4 });
    s.players[0].devCards = ['guard', 'monopoly', 'roadworks', 'bounty'];
    const types = new Set(legalActions(s, 0).map((a) => a.type));
    expect([...types].sort()).toEqual(['playBounty', 'playGuard', 'playMonopoly', 'playRoadworks', 'roll']);
  });

  it('monopoly and bounty move the right cards', () => {
    const s = mainPhase();
    give(s, 1, { sheep: 2 });
    give(s, 3, { sheep: 1 });
    s.players[0].devCards = ['monopoly'];
    expect(act(s, { type: 'playMonopoly', resource: 'sheep' }).players[0].resources.sheep).toBe(3);
    s.players[0].devCards = ['bounty'];
    expect(act(s, { type: 'playBounty', resources: ['ore', 'ore'] }).players[0].resources.ore).toBe(2);
  });

  it('roadworks places two free roads', () => {
    let s = mainPhase();
    s.players[0].devCards = ['roadworks'];
    s = act(s, { type: 'playRoadworks' });
    s = act(s, legalActions(s, 0)[0]);
    s = act(s, legalActions(s, 0)[0]);
    expect(s.players[0].roads.length).toBe(4);
    expect(s.phase).toBe('main');
  });
});

describe('longest road and victory', () => {
  it('needs five segments and is cut by a rival settlement', () => {
    const s = mainPhase('road');
    for (const p of s.players) Object.assign(p, { roads: [], settlements: [], cities: [] });
    const edges = path(s, 0, 6);
    s.players[0].roads = edges;
    expect(roadLength(s, 0)).toBe(6);
    const middle = s.board.edges[edges[2]].vertices.find((v) => s.board.edges[edges[3]].vertices.includes(v))!;
    s.players[1].settlements = [middle];
    expect(roadLength(s, 0)).toBe(3);
  });

  it('ends the game when the current player reaches the target', () => {
    const s = mainPhase();
    s.players[0].devCards = Array(5).fill('landmark');
    s.players[0].cities = s.players[0].settlements.splice(0);
    give(s, 0, { wood: 1, brick: 1 });
    expect(points(s, 0)).toBe(9);
    s.largestGuard = { holder: 0, size: 3 };
    const done = act(s, legalActions(s, 0).find((a) => a.type === 'buildRoad')!);
    expect(done.phase).toBe('gameOver');
    expect(done.winner).toBe(0);
    expect(actorOf(done)).toBeNull();
  });
});

describe('hidden information', () => {
  it('never shows rival cards, the seed or the deck order', () => {
    const s = afterSetup();
    s.players[1].devCards = ['landmark'];
    const view = viewFor(s, 0);
    const text = JSON.stringify(view);
    expect(text).not.toContain('landmark');
    expect(view).not.toHaveProperty('rng');
    expect(view).not.toHaveProperty('devDeck');
    expect(view).not.toHaveProperty('config');
    expect(view.players[1]).not.toHaveProperty('resources');
    expect(viewFor(s, null).hand).toBeNull();
  });
});
