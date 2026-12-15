import { COSTS, emptyBag, move, total } from './bag.ts';
import { PIECES, hasRoadSpot, points, roadLength, robbable, tradeRatio } from './queries.ts';
import { randomInt } from './rng.ts';
import { RESOURCES, type Action, type Bag, type DevCard, type GameEvent, type GameState } from './types.ts';
import { normalize, validate } from './validate.ts';

export class IllegalAction extends Error {}

/** Pure: returns a new state and leaves the input untouched. */
export function applyAction(state: GameState, player: number, action: Action): { state: GameState; events: GameEvent[] } {
  const error = validate(state, player, action);
  if (error) throw new IllegalAction(error);
  const clean = normalize(action);
  const { board, ...rest } = state;
  const next: GameState = { ...structuredClone(rest), board };
  const events: GameEvent[] = [{ type: 'action', player, action: clean }];
  run(next, player, clean, events);
  checkWinner(next, events);
  return { state: next, events };
}

function run(s: GameState, player: number, action: Action, events: GameEvent[]): void {
  const me = s.players[player];
  const pay = (cost: Bag) => move(me.resources, s.bank, cost);
  const useCard = (card: DevCard) => {
    me.devCards.splice(me.devCards.indexOf(card), 1);
    s.devPlayed = true;
  };

  switch (action.type) {
    case 'buildSettlement': {
      me.settlements.push(action.vertex);
      if (s.phase === 'setupSettlement') {
        s.setupVertex = action.vertex;
        s.phase = 'setupRoad';
        if (s.setupStep >= s.players.length) grantStartingResources(s, player, action.vertex, events);
      } else {
        pay(COSTS.settlement);
        updateLongestRoad(s, events);
      }
      return;
    }
    case 'buildCity': {
      pay(COSTS.city);
      me.settlements.splice(me.settlements.indexOf(action.vertex), 1);
      me.cities.push(action.vertex);
      return;
    }
    case 'buildRoad': {
      if (s.phase === 'main') pay(COSTS.road);
      me.roads.push(action.edge);
      updateLongestRoad(s, events);
      if (s.phase === 'setupRoad') advanceSetup(s);
      else if (s.phase === 'roadworks') {
        s.freeRoads--;
        if (s.freeRoads === 0 || !hasRoadSpot(s, player)) {
          s.freeRoads = 0;
          s.phase = s.resume;
        }
      }
      return;
    }
    case 'roll': {
      const dice: [number, number] = [randomInt(s.rng, 6) + 1, randomInt(s.rng, 6) + 1];
      s.dice = dice;
      events.push({ type: 'rolled', player, dice });
      const sum = dice[0] + dice[1];
      if (sum !== 7) {
        produce(s, sum, events);
        s.phase = 'main';
        return;
      }
      s.resume = 'main';
      s.pendingDiscards = s.players.flatMap((p, i) => {
        const hand = total(p.resources);
        return hand > 7 ? [{ player: i, count: Math.floor(hand / 2) }] : [];
      });
      s.phase = s.pendingDiscards.length > 0 ? 'discard' : 'moveBandit';
      return;
    }
    case 'discard': {
      move(me.resources, s.bank, action.resources);
      s.pendingDiscards.shift();
      if (s.pendingDiscards.length === 0) s.phase = 'moveBandit';
      return;
    }
    case 'moveBandit': {
      s.bandit = action.hex;
      if (action.victim !== null && robbable(s, action.hex).includes(action.victim)) {
        const victim = s.players[action.victim];
        const cards = RESOURCES.flatMap((r) => Array(victim.resources[r]).fill(r));
        const resource = cards[randomInt(s.rng, cards.length)] as (typeof RESOURCES)[number];
        victim.resources[resource]--;
        me.resources[resource]++;
        events.push({ type: 'stole', player, victim: action.victim, resource });
      }
      s.phase = s.resume;
      return;
    }
    case 'buyDevCard': {
      pay(COSTS.devCard);
      const card = s.devDeck.pop()!;
      me.newDevCards.push(card);
      events.push({ type: 'drewCard', player, card });
      return;
    }
    case 'playGuard': {
      useCard('guard');
      me.playedGuards++;
      if (me.playedGuards >= 3 && me.playedGuards > s.largestGuard.size) {
        const changed = s.largestGuard.holder !== player;
        s.largestGuard = { holder: player, size: me.playedGuards };
        if (changed) events.push({ type: 'award', award: 'largestGuard', holder: player });
      }
      s.resume = s.phase as 'roll' | 'main';
      s.phase = 'moveBandit';
      return;
    }
    case 'playRoadworks': {
      useCard('roadworks');
      s.freeRoads = Math.min(2, PIECES.roads - me.roads.length);
      s.resume = s.phase as 'roll' | 'main';
      s.phase = 'roadworks';
      return;
    }
    case 'playBounty': {
      useCard('bounty');
      for (const r of action.resources) {
        s.bank[r]--;
        me.resources[r]++;
      }
      return;
    }
    case 'playMonopoly': {
      useCard('monopoly');
      let amount = 0;
      for (const other of s.players) {
        if (other === me) continue;
        amount += other.resources[action.resource];
        other.resources[action.resource] = 0;
      }
      me.resources[action.resource] += amount;
      events.push({ type: 'monopolized', player, resource: action.resource, amount });
      return;
    }
    case 'bankTrade': {
      const given = emptyBag();
      given[action.give] = tradeRatio(s, player, action.give);
      pay(given);
      s.bank[action.get]--;
      me.resources[action.get]++;
      return;
    }
    case 'offerTrade': {
      s.offersThisTurn++;
      s.trade = { give: { ...action.give }, get: { ...action.get }, responses: s.players.map(() => null) };
      s.phase = 'tradeResponse';
      return;
    }
    case 'acceptTrade':
    case 'rejectTrade':
    case 'counterTrade': {
      s.trade!.responses[player] =
        action.type === 'counterTrade'
          ? { kind: 'counter', give: { ...action.give }, get: { ...action.get } }
          : { kind: action.type === 'acceptTrade' ? 'accept' : 'reject' };
      const others = s.trade!.responses.filter((_, i) => i !== s.current);
      if (others.every((r) => r?.kind === 'reject')) endTrade(s);
      return;
    }
    case 'confirmTrade': {
      const partner = s.players[action.partner];
      const response = s.trade!.responses[action.partner]!;
      // A counter is written from the partner's side, so it is mirrored here.
      const mine = response.kind === 'counter' ? response.get : s.trade!.give;
      const theirs = response.kind === 'counter' ? response.give : s.trade!.get;
      move(me.resources, partner.resources, mine);
      move(partner.resources, me.resources, theirs);
      endTrade(s);
      return;
    }
    case 'cancelTrade':
      endTrade(s);
      return;
    case 'endTurn': {
      me.devCards.push(...me.newDevCards);
      me.newDevCards = [];
      if (s.turn >= s.config.maxTurns) {
        finish(s, null, events);
        return;
      }
      s.turn++;
      s.current = (s.current + 1) % s.players.length;
      s.phase = 'roll';
      s.dice = null;
      s.devPlayed = false;
      s.offersThisTurn = 0;
      return;
    }
  }
}

function endTrade(s: GameState): void {
  s.trade = null;
  s.phase = 'main';
}

function grantStartingResources(s: GameState, player: number, vertex: number, events: GameEvent[]): void {
  const gains = s.players.map(() => emptyBag());
  for (const h of s.board.vertices[vertex].hexes) {
    const { terrain } = s.board.hexes[h];
    if (terrain !== 'desert') gains[player][terrain]++;
  }
  move(s.bank, s.players[player].resources, gains[player]);
  events.push({ type: 'produced', gains });
}

function advanceSetup(s: GameState): void {
  s.setupStep++;
  s.setupVertex = null;
  const n = s.players.length;
  if (s.setupStep === 2 * n) {
    s.current = 0;
    s.turn = 1;
    s.phase = 'roll';
  } else {
    s.current = s.setupStep < n ? s.setupStep : 2 * n - 1 - s.setupStep;
    s.phase = 'setupSettlement';
  }
}

function produce(s: GameState, sum: number, events: GameEvent[]): void {
  const gains = s.players.map(() => emptyBag());
  for (const hex of s.board.hexes) {
    if (hex.token !== sum || hex.id === s.bandit || hex.terrain === 'desert') continue;
    for (const v of hex.vertices) {
      s.players.forEach((p, i) => {
        if (p.settlements.includes(v)) gains[i][hex.terrain as (typeof RESOURCES)[number]] += 1;
        if (p.cities.includes(v)) gains[i][hex.terrain as (typeof RESOURCES)[number]] += 2;
      });
    }
  }
  // Bank shortage: nobody receives it, unless a single player is owed (they get the remainder).
  for (const r of RESOURCES) {
    const owed = gains.filter((g) => g[r] > 0);
    if (owed.reduce((n, g) => n + g[r], 0) <= s.bank[r]) continue;
    if (owed.length === 1) owed[0][r] = s.bank[r];
    else for (const g of owed) g[r] = 0;
  }
  gains.forEach((g, i) => move(s.bank, s.players[i].resources, g));
  events.push({ type: 'produced', gains });
}

function updateLongestRoad(s: GameState, events: GameEvent[]): void {
  const lengths = s.players.map((_, i) => roadLength(s, i));
  const max = Math.max(...lengths);
  const { holder } = s.longestRoad;
  let next: number | null = null;
  if (max >= 5) {
    const leaders = lengths.flatMap((n, i) => (n === max ? [i] : []));
    if (holder !== null && leaders.includes(holder)) next = holder;
    else if (leaders.length === 1) next = leaders[0];
  }
  s.longestRoad = { holder: next, size: next === null ? 0 : max };
  if (next !== holder) events.push({ type: 'award', award: 'longestRoad', holder: next });
}

function finish(s: GameState, winner: number | null, events: GameEvent[]): void {
  s.phase = 'gameOver';
  s.winner = winner;
  s.trade = null;
  events.push({ type: 'gameOver', winner, points: s.players.map((_, i) => points(s, i)) });
}

/** A player can only win during their own turn. */
function checkWinner(s: GameState, events: GameEvent[]): void {
  if (s.turn === 0 || s.phase === 'gameOver') return;
  if (points(s, s.current) >= s.config.victoryPoints) finish(s, s.current, events);
}
