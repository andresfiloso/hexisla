import { emptyBag, total } from './bag.ts';
import { actorOf, robbable } from './queries.ts';
import { RESOURCES, type Action, type Bag, type GameState } from './types.ts';
import { validate } from './validate.ts';

function discardOptions(hand: Bag, count: number): Bag[] {
  const out: Bag[] = [];
  const pick = emptyBag();
  const walk = (i: number, left: number) => {
    if (i === RESOURCES.length) {
      if (left === 0) out.push({ ...pick });
      return;
    }
    const r = RESOURCES[i];
    for (let n = 0; n <= Math.min(hand[r], left); n++) {
      pick[r] = n;
      walk(i + 1, left - n);
    }
    pick[r] = 0;
  };
  if (total(hand) >= count) walk(0, count);
  return out;
}

/** 1:1, 2:1 and 1:2 swaps. Larger offers are valid too, they are just not listed. */
function simpleTerms(): { give: Bag; get: Bag }[] {
  return RESOURCES.flatMap((a) =>
    RESOURCES.filter((b) => b !== a).flatMap((b) =>
      [[1, 1], [2, 1], [1, 2]].map(([x, y]) => ({
        give: { ...emptyBag(), [a]: x },
        get: { ...emptyBag(), [b]: y },
      })),
    ),
  );
}

function candidates(s: GameState, player: number): Action[] {
  const vertices = s.board.vertices.map((v) => v.id);
  const edges = s.board.edges.map((e) => e.id);
  const settlement = vertices.map((vertex): Action => ({ type: 'buildSettlement', vertex }));
  const road = edges.map((edge): Action => ({ type: 'buildRoad', edge }));
  const cards: Action[] = [
    { type: 'playGuard' },
    { type: 'playRoadworks' },
    ...RESOURCES.map((resource): Action => ({ type: 'playMonopoly', resource })),
    ...RESOURCES.flatMap((a, i) => RESOURCES.slice(i).map((b): Action => ({ type: 'playBounty', resources: [a, b] }))),
  ];

  switch (s.phase) {
    case 'setupSettlement':
      return settlement;
    case 'setupRoad':
    case 'roadworks':
      return road;
    case 'roll':
      return [{ type: 'roll' }, ...cards];
    case 'discard':
      return discardOptions(s.players[player].resources, s.pendingDiscards[0].count).map((resources) => ({
        type: 'discard',
        resources,
      }));
    case 'moveBandit':
      return s.board.hexes.flatMap((h) =>
        [null, ...robbable(s, h.id)].map((victim): Action => ({ type: 'moveBandit', hex: h.id, victim })),
      );
    case 'main':
      return [
        { type: 'endTurn' },
        ...settlement,
        ...s.players[player].settlements.map((vertex): Action => ({ type: 'buildCity', vertex })),
        ...road,
        { type: 'buyDevCard' },
        ...cards,
        ...RESOURCES.flatMap((give) => RESOURCES.map((get): Action => ({ type: 'bankTrade', give, get }))),
        ...simpleTerms().map((t): Action => ({ type: 'offerTrade', ...t })),
      ];
    case 'tradeResponse':
      return player === s.current
        ? [{ type: 'cancelTrade' }, ...s.players.map((_, partner): Action => ({ type: 'confirmTrade', partner }))]
        : [
            { type: 'rejectTrade' },
            { type: 'acceptTrade' },
            ...simpleTerms().map((t): Action => ({ type: 'counterTrade', ...t })),
          ];
    default:
      return [];
  }
}

export function legalActions(state: GameState, player: number): Action[] {
  if (actorOf(state) !== player) return [];
  return candidates(state, player).filter((a) => validate(state, player, a) === null);
}
