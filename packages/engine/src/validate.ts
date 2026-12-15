import { COSTS, covers, isBag, total } from './bag.ts';
import { PIECES, actorOf, canPlaceRoad, hasRoadSpot, isOpenVertex, robbable, tradeRatio, touchesOwnRoad } from './queries.ts';
import { RESOURCES, type Action, type Bag, type DevCard, type GameState, type Phase, type Resource } from './types.ts';

const isResource = (v: unknown): v is Resource => RESOURCES.includes(v as Resource);
const isId = (v: unknown, length: number): boolean => Number.isInteger(v) && (v as number) >= 0 && (v as number) < length;

function inPhase(state: GameState, ...phases: Phase[]): string | null {
  return phases.includes(state.phase) ? null : `not allowed during ${state.phase}`;
}

function checkTerms(give: unknown, get: unknown): string | null {
  if (!isBag(give) || !isBag(get)) return 'give and get must list every resource with a non-negative integer';
  if (total(give) === 0 || total(get) === 0) return 'both sides must offer something';
  if (RESOURCES.some((r) => give[r] > 0 && get[r] > 0)) return 'cannot trade a resource for itself';
  return null;
}

function checkDevCard(state: GameState, card: DevCard): string | null {
  return (
    inPhase(state, 'roll', 'main') ??
    (state.devPlayed ? 'only one development card per turn' : null) ??
    (state.players[state.current].devCards.includes(card) ? null : `no playable ${card} card`)
  );
}

const afford = (state: GameState, cost: Bag): string | null =>
  covers(state.players[state.current].resources, cost) ? null : 'not enough resources';

/** Returns why the action is illegal, or null. Treats the action as untrusted input. */
export function validate(state: GameState, player: number, action: Action): string | null {
  if (typeof action !== 'object' || action === null) return 'action must be an object';
  if (state.phase === 'gameOver') return 'the game is over';
  if (player !== actorOf(state)) return 'not your turn';
  const me = state.players[player];

  switch (action.type) {
    case 'buildSettlement': {
      const error = inPhase(state, 'setupSettlement', 'main');
      if (error) return error;
      if (!isId(action.vertex, state.board.vertices.length)) return 'unknown vertex';
      if (!isOpenVertex(state, action.vertex)) return 'vertex is taken or too close to another building';
      if (state.phase === 'setupSettlement') return null;
      if (me.settlements.length >= PIECES.settlements) return 'no settlements left';
      if (!touchesOwnRoad(state, player, action.vertex)) return 'needs one of your roads';
      return afford(state, COSTS.settlement);
    }
    case 'buildCity': {
      const error = inPhase(state, 'main');
      if (error) return error;
      if (me.cities.length >= PIECES.cities) return 'no cities left';
      if (!me.settlements.includes(action.vertex)) return 'you need a settlement there';
      return afford(state, COSTS.city);
    }
    case 'buildRoad': {
      const error = inPhase(state, 'setupRoad', 'roadworks', 'main');
      if (error) return error;
      if (!isId(action.edge, state.board.edges.length)) return 'unknown edge';
      if (state.phase === 'setupRoad') {
        return state.board.vertices[state.setupVertex!].edges.includes(action.edge) && canPlaceRoad(state, player, action.edge)
          ? null
          : 'road must touch the settlement just placed';
      }
      if (me.roads.length >= PIECES.roads) return 'no roads left';
      if (!canPlaceRoad(state, player, action.edge)) return 'edge is taken or not connected';
      return state.phase === 'roadworks' ? null : afford(state, COSTS.road);
    }
    case 'roll':
      return inPhase(state, 'roll');
    case 'discard': {
      const error = inPhase(state, 'discard');
      if (error) return error;
      if (!isBag(action.resources)) return 'invalid resources';
      const { count } = state.pendingDiscards[0];
      if (total(action.resources) !== count) return `must discard exactly ${count}`;
      return covers(me.resources, action.resources) ? null : 'you do not have those cards';
    }
    case 'moveBandit': {
      const error = inPhase(state, 'moveBandit');
      if (error) return error;
      if (!isId(action.hex, state.board.hexes.length)) return 'unknown hex';
      if (action.hex === state.bandit) return 'the bandit must move';
      const victims = robbable(state, action.hex);
      if (victims.length === 0) return action.victim === null ? null : 'nobody to rob there';
      return victims.includes(action.victim as number) ? null : 'choose a player to rob on that hex';
    }
    case 'buyDevCard':
      return (
        inPhase(state, 'main') ?? (state.devDeck.length === 0 ? 'the deck is empty' : null) ?? afford(state, COSTS.devCard)
      );
    case 'playGuard':
      return checkDevCard(state, 'guard');
    case 'playRoadworks':
      return checkDevCard(state, 'roadworks') ?? (hasRoadSpot(state, player) ? null : 'no place for a road');
    case 'playBounty': {
      const error = checkDevCard(state, 'bounty');
      if (error) return error;
      const picks = action.resources;
      if (!Array.isArray(picks) || picks.length !== 2 || !picks.every(isResource)) return 'pick two resources';
      const enough = picks.every((r) => state.bank[r] >= picks.filter((x) => x === r).length);
      return enough ? null : 'the bank is out of that resource';
    }
    case 'playMonopoly':
      return checkDevCard(state, 'monopoly') ?? (isResource(action.resource) ? null : 'unknown resource');
    case 'bankTrade': {
      const error = inPhase(state, 'main');
      if (error) return error;
      if (!isResource(action.give) || !isResource(action.get)) return 'unknown resource';
      if (action.give === action.get) return 'cannot trade a resource for itself';
      if (state.bank[action.get] < 1) return 'the bank is out of that resource';
      return me.resources[action.give] >= tradeRatio(state, player, action.give) ? null : 'not enough resources';
    }
    case 'offerTrade': {
      const error = inPhase(state, 'main') ?? checkTerms(action.give, action.get);
      if (error) return error;
      if (state.offersThisTurn >= state.config.maxOffersPerTurn) return 'no more offers this turn';
      return covers(me.resources, action.give) ? null : 'you do not have what you offer';
    }
    case 'acceptTrade':
      return (
        inPhase(state, 'tradeResponse') ??
        (player === state.current ? 'you made the offer' : null) ??
        (covers(me.resources, state.trade!.get) ? null : 'you do not have what is asked')
      );
    case 'rejectTrade':
      return inPhase(state, 'tradeResponse') ?? (player === state.current ? 'you made the offer' : null);
    case 'counterTrade': {
      const error =
        inPhase(state, 'tradeResponse') ??
        (player === state.current ? 'you made the offer' : null) ??
        checkTerms(action.give, action.get);
      if (error) return error;
      return covers(me.resources, action.give) ? null : 'you do not have what you offer';
    }
    case 'confirmTrade': {
      const error = inPhase(state, 'tradeResponse') ?? (player === state.current ? null : 'only the offerer confirms');
      if (error) return error;
      if (!isId(action.partner, state.players.length)) return 'unknown player';
      const response = state.trade!.responses[action.partner];
      if (!response || response.kind === 'reject') return 'that player did not accept';
      const mine = response.kind === 'counter' ? response.get : state.trade!.give;
      return covers(me.resources, mine) ? null : 'you do not have the cards';
    }
    case 'cancelTrade':
      return inPhase(state, 'tradeResponse') ?? (player === state.current ? null : 'only the offerer cancels');
    case 'endTurn':
      return inPhase(state, 'main');
    default:
      return 'unknown action';
  }
}

/**
 * Copies only the known fields of a valid action. Actions are shown to every player,
 * so extra properties would be a hidden channel between them.
 */
export function normalize(a: Action): Action {
  switch (a.type) {
    case 'buildSettlement':
    case 'buildCity':
      return { type: a.type, vertex: a.vertex };
    case 'buildRoad':
      return { type: a.type, edge: a.edge };
    case 'discard':
      return { type: a.type, resources: { ...a.resources } };
    case 'moveBandit':
      return { type: a.type, hex: a.hex, victim: a.victim };
    case 'playBounty':
      return { type: a.type, resources: [a.resources[0], a.resources[1]] };
    case 'playMonopoly':
      return { type: a.type, resource: a.resource };
    case 'bankTrade':
      return { type: a.type, give: a.give, get: a.get };
    case 'offerTrade':
    case 'counterTrade':
      return { type: a.type, give: { ...a.give }, get: { ...a.get } };
    case 'confirmTrade':
      return { type: a.type, partner: a.partner };
    default:
      return { type: a.type };
  }
}
