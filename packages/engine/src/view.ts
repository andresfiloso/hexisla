import { total } from './bag.ts';
import { actorOf, points, publicPoints, tradeRatio } from './queries.ts';
import { RESOURCES, type GameEvent, type GameState } from './types.ts';

/** What one player (or a spectator, with null) is allowed to know. */
export function viewFor(state: GameState, viewer: number | null) {
  const me = viewer === null ? null : state.players[viewer];
  return structuredClone({
    viewer,
    board: state.board,
    phase: state.phase,
    actor: actorOf(state),
    current: state.current,
    turn: state.turn,
    dice: state.dice,
    bandit: state.bandit,
    bank: state.bank,
    devDeckSize: state.devDeck.length,
    trade: state.trade,
    pendingDiscards: state.pendingDiscards,
    offersThisTurn: state.offersThisTurn,
    longestRoad: state.longestRoad,
    largestGuard: state.largestGuard,
    winner: state.winner,
    victoryPoints: state.config.victoryPoints,
    players: state.players.map((p, i) => ({
      resourceCount: total(p.resources),
      devCardCount: p.devCards.length + p.newDevCards.length,
      playedGuards: p.playedGuards,
      roads: p.roads,
      settlements: p.settlements,
      cities: p.cities,
      publicPoints: publicPoints(state, i),
    })),
    hand:
      me === null
        ? null
        : {
            resources: me.resources,
            devCards: me.devCards,
            newDevCards: me.newDevCards,
            points: points(state, viewer!),
            ratios: Object.fromEntries(RESOURCES.map((r) => [r, tradeRatio(state, viewer!, r)])),
          },
  });
}

export type PlayerView = ReturnType<typeof viewFor>;

export function redactEvent(event: GameEvent, viewer: number | null): GameEvent {
  if (event.type === 'stole' && viewer !== event.player && viewer !== event.victim) return { ...event, resource: null };
  if (event.type === 'drewCard' && viewer !== event.player) return { ...event, card: null };
  return event;
}
