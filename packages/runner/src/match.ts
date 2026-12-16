import {
  actorOf,
  applyAction,
  createGame,
  legalActions,
  points,
  validate,
  viewFor,
  type Action,
  type GameConfig,
  type GameEvent,
  type GameState,
  type PlayerView,
} from '@hexisla/engine';
import { FatalPlayerError, type DecisionMeta, type Player } from '@hexisla/players';

export interface MatchOptions {
  config: Omit<GameConfig, 'players'>;
  players: Player[];
  /** Time a player has per decision. */
  timeoutMs?: number;
  onEvent?: (event: GameEvent) => void;
  /** Called after each move, to persist the match as it goes. */
  onMove?: (move: Move) => void;
  onDecision?: (decision: Decision) => void;
}

export interface Move {
  player: number;
  action: Action;
}

/** Everything about one move: what the player saw, could do and did. */
export interface Decision extends Omit<DecisionMeta, 'origin'> {
  origin: DecisionMeta['origin'] | 'forced' | 'fallback';
  turn: number;
  seat: number;
  /** Time the player took, retry included. Absent on forced moves. */
  ms?: number;
  view: PlayerView;
  legal: Action[];
  action: Action;
}

export interface MatchResult {
  state: GameState;
  moves: Move[];
  points: number[];
  /** Per seat: decisions asked, and decisions replaced by the default move. */
  decisions: number[];
  fallbacks: number[];
}

/** Move used when a player fails to give a legal one: never spends anything by choice. */
export function defaultAction(legal: Action[]): Action {
  const safe = ['endTurn', 'rejectTrade', 'cancelTrade', 'roll'];
  return legal.find((a) => safe.includes(a.type)) ?? legal[0];
}

function withTimeout<T>(work: (signal: AbortSignal) => T | Promise<T>, ms: number): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error('timed out'));
    }, ms);
  });
  return Promise.race([Promise.resolve().then(() => work(controller.signal)), expired]).finally(() => clearTimeout(timer));
}

export interface TurnOptions {
  state: GameState;
  players: Player[];
  timeoutMs?: number;
}

export interface TurnResult {
  state: GameState;
  seat: number;
  decision: Decision;
  events: GameEvent[];
  /** The player was asked (the move was not forced). */
  asked: boolean;
  /** The player gave no legal move and the default one was used. */
  fallback: boolean;
}

/** Asks the player whose turn it is for one move and applies it. The state must not be over. */
export async function playTurn({ state, players, timeoutMs = 60_000 }: TurnOptions): Promise<TurnResult> {
  const seat = actorOf(state)!;
  const legal = legalActions(state, seat);
  let action = legal[0];
  let meta: Omit<Decision, 'turn' | 'seat' | 'view' | 'legal' | 'action'> = { origin: 'forced' };
  const view = viewFor(state, seat);
  const asked = legal.length > 1;
  let fallback = false;

  // A forced move needs no decision, so it costs no model call.
  let ms: number | undefined;
  if (asked) {
    const started = Date.now();
    let chosen: Action | null = null;
    let error: string | undefined;
    // One retry only: every attempt can cost quota.
    for (let attempt = 0; attempt < 2 && !chosen; attempt++) {
      let reported: DecisionMeta = { origin: players[seat].kind === 'human' ? 'human' : 'code' };
      try {
        const answer = await withTimeout(
          (signal) =>
            players[seat].decide({
              view: structuredClone(view),
              legal: structuredClone(legal),
              error,
              signal,
              report: (r) => (reported = r),
            }),
          timeoutMs,
        );
        error = validate(state, seat, answer) ?? undefined;
        if (!error) {
          chosen = answer;
          meta = reported;
        }
      } catch (cause) {
        if (cause instanceof FatalPlayerError) throw cause;
        error = cause instanceof Error ? cause.message : String(cause);
      }
    }
    if (!chosen) {
      fallback = true;
      meta = { origin: 'fallback' };
    }
    action = chosen ?? defaultAction(legal);
    ms = Date.now() - started;
  }

  const turn = state.turn;
  const result = applyAction(state, seat, action);
  // The action as logged by the engine, without any extra field a player sent.
  const logged = result.events[0];
  if (logged.type === 'action') action = logged.action;
  return { state: result.state, seat, decision: { ...meta, turn, seat, ms, view, legal, action }, events: result.events, asked, fallback };
}

export async function runMatch({ config, players, timeoutMs = 60_000, onEvent, onMove, onDecision }: MatchOptions): Promise<MatchResult> {
  let state = createGame({ ...config, players: players.length });
  const moves: Move[] = [];
  const decisions = players.map(() => 0);
  const fallbacks = players.map(() => 0);

  while (actorOf(state) !== null) {
    const turn = await playTurn({ state, players, timeoutMs });
    if (turn.asked) decisions[turn.seat]++;
    if (turn.fallback) fallbacks[turn.seat]++;
    onDecision?.(turn.decision);
    state = turn.state;
    moves.push({ player: turn.seat, action: turn.decision.action });
    onMove?.({ player: turn.seat, action: turn.decision.action });
    for (const event of turn.events) onEvent?.(event);
  }

  return { state, moves, points: players.map((_, i) => points(state, i)), decisions, fallbacks };
}

/** Rebuilds a finished or partial game from its seed and moves. */
export function replay(config: GameConfig, moves: Move[]): GameState {
  return moves.reduce((state, m) => applyAction(state, m.player, m.action).state, createGame(config));
}
