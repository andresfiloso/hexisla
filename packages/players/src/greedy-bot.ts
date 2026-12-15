import { COSTS, RESOURCES, covers, total, type Action, type Bag, type PlayerView, type Resource } from '@hexisla/engine';
import type { Player } from './player.ts';

type Of<T extends Action['type']> = Extract<Action, { type: T }>;

const pips = (token: number | null) => (token === null ? 0 : 6 - Math.abs(7 - token));

function vertexValue(view: PlayerView, vertex: number): number {
  const hexes = view.board.vertices[vertex].hexes.map((h) => view.board.hexes[h]);
  const variety = new Set(hexes.map((h) => h.terrain).filter((t) => t !== 'desert')).size;
  return hexes.reduce((n, h) => n + pips(h.token), 0) + variety + (view.board.vertices[vertex].port ? 1 : 0);
}

const isOpen = (view: PlayerView, vertex: number) => {
  const taken = new Set(view.players.flatMap((p) => [...p.settlements, ...p.cities]));
  return !taken.has(vertex) && view.board.vertices[vertex].neighbors.every((n) => !taken.has(n));
};

/** How promising a road is: the best free spot at its ends or one step beyond. */
function roadValue(view: PlayerView, edge: number): number {
  const ends = view.board.edges[edge].vertices;
  const reach = ends.flatMap((v) => [v, ...view.board.vertices[v].neighbors]);
  return Math.max(0, ...reach.filter((v) => isOpen(view, v)).map((v) => vertexValue(view, v)));
}

const best = <T>(items: T[], score: (item: T) => number): T | undefined =>
  items.reduce<T | undefined>((top, x) => (top === undefined || score(x) > score(top) ? x : top), undefined);

const missing = (hand: Bag, cost: Bag) => RESOURCES.reduce((n, r) => n + Math.max(0, cost[r] - hand[r]), 0);

function goals(view: PlayerView): Bag[] {
  const me = view.players[view.viewer!];
  const list: Bag[] = [];
  if (me.settlements.length > 0 && me.cities.length < 4) list.push(COSTS.city);
  if (me.settlements.length < 5) list.push(COSTS.settlement);
  list.push(COSTS.devCard);
  return list;
}

/** Cards needed for the closest goal. */
const distance = (view: PlayerView, hand: Bag) => Math.min(...goals(view).map((g) => missing(hand, g)));

const swap = (hand: Bag, out: Bag, into: Bag): Bag =>
  Object.fromEntries(RESOURCES.map((r) => [r, hand[r] - out[r] + into[r]])) as Bag;

export function greedyBot(name: string): Player {
  return { name, kind: 'bot', decide: ({ view, legal }) => choose(view, legal) };
}

function choose(view: PlayerView, legal: Action[]): Action {
  const me = view.viewer!;
  const hand = view.hand!.resources;
  const mine = view.players[me];
  const of = <T extends Action['type']>(type: T) => legal.filter((a): a is Of<T> => a.type === type);
  const settle = () => best(of('buildSettlement'), (a) => vertexValue(view, a.vertex));

  switch (view.phase) {
    case 'setupSettlement':
      return settle()!;
    case 'setupRoad':
    case 'roadworks':
      return best(of('buildRoad'), (a) => roadValue(view, a.edge))!;
    case 'discard':
      return best(of('discard'), (a) => {
        const kept = swap(hand, a.resources, { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 });
        return -distance(view, kept) * 100 - Math.max(...RESOURCES.map((r) => kept[r]));
      })!;
    case 'moveBandit':
      return best(of('moveBandit'), (a) => {
        const hex = view.board.hexes[a.hex];
        const harm = hex.vertices.reduce((n, v) => {
          const owner = view.players.findIndex((p) => p.settlements.includes(v) || p.cities.includes(v));
          if (owner === -1) return n;
          const weight = view.players[owner].cities.includes(v) ? 2 : 1;
          return n + (owner === me ? -3 : 1 + view.players[owner].publicPoints / 10) * weight;
        }, 0);
        return harm * pips(hex.token) + (a.victim === null ? 0 : view.players[a.victim].resourceCount / 10);
      })!;
    case 'tradeResponse': {
      const trade = view.trade!;
      if (view.current === me) {
        const good = of('confirmTrade').find((a) => {
          const r = trade.responses[a.partner]!;
          const out = r.kind === 'counter' ? r.get : trade.give;
          const into = r.kind === 'counter' ? r.give : trade.get;
          return r.kind === 'accept' || distance(view, swap(hand, out, into)) < distance(view, hand);
        });
        return good ?? of('cancelTrade')[0];
      }
      const accept = of('acceptTrade')[0];
      const helps = accept && distance(view, swap(hand, trade.get, trade.give)) < distance(view, hand);
      const leader = view.players[view.current].publicPoints >= view.victoryPoints - 2;
      return helps && !leader ? accept : of('rejectTrade')[0];
    }
    case 'roll': {
      const blocked = view.board.hexes[view.bandit].vertices.some(
        (v) => mine.settlements.includes(v) || mine.cities.includes(v),
      );
      return (blocked && of('playGuard')[0]) || of('roll')[0];
    }
    default:
      return chooseMain(view, legal);
  }
}

function chooseMain(view: PlayerView, legal: Action[]): Action {
  const hand = view.hand!.resources;
  const mine = view.players[view.viewer!];
  const of = <T extends Action['type']>(type: T) => legal.filter((a): a is Of<T> => a.type === type);

  const city = best(of('buildCity'), (a) => vertexValue(view, a.vertex));
  if (city) return city;
  const settlement = best(of('buildSettlement'), (a) => vertexValue(view, a.vertex));
  if (settlement) return settlement;

  const guard = of('playGuard')[0];
  if (guard) return guard;
  const roadworks = of('playRoadworks')[0];
  if (roadworks) return roadworks;
  const monopoly = best(of('playMonopoly'), (a) => -hand[a.resource]);
  if (monopoly && view.players.reduce((n, p) => n + p.resourceCount, 0) - total(hand) >= 6) return monopoly;
  const bounty = best(of('playBounty'), (a) => {
    const got = { ...hand };
    for (const r of a.resources) got[r]++;
    return -distance(view, got);
  });
  if (bounty) return bounty;

  // Expand only while there is no spot ready for the next settlement.
  const hasSpot = view.board.vertices.some(
    (v) => isOpen(view, v.id) && v.edges.some((e) => mine.roads.includes(e)),
  );
  if ((!hasSpot || total(hand) > 7) && mine.roads.length < 13) {
    const road = best(of('buildRoad'), (a) => roadValue(view, a.edge));
    if (road && (!hasSpot || covers(hand, COSTS.road))) return road;
  }

  const buy = of('buyDevCard')[0];
  if (buy && (!hasSpot || total(hand) > 6)) return buy;

  const current = distance(view, hand);
  const spare = (r: Resource) => !goals(view).slice(0, 1).some((g) => g[r] >= hand[r]);
  const bank = of('bankTrade').find((a) => {
    const after = { ...hand };
    after[a.give] -= view.hand!.ratios[a.give];
    after[a.get]++;
    return distance(view, after) < current;
  });
  if (bank) return bank;

  if (view.offersThisTurn === 0) {
    const offer = of('offerTrade').find(
      (a) =>
        total(a.give) === 1 &&
        total(a.get) === 1 &&
        RESOURCES.every((r) => a.give[r] === 0 || spare(r)) &&
        distance(view, swap(hand, a.give, a.get)) < current,
    );
    if (offer) return offer;
  }
  return buy ?? of('endTurn')[0];
}
