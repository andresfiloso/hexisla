import type { Bag, Board, DevCard, Phase, TradeState } from '@hexisla/engine';

export interface SeatState {
  resources: Bag;
  devCards: DevCard[];
  playedGuards: number;
  /** Length of the longest continuous path of roads. */
  longestPath: number;
  roads: number[];
  settlements: number[];
  cities: number[];
  /** What the other players can see: hidden victory point cards are not in it. */
  publicPoints: number;
  points: number;
}

/** The table after one move, as a spectator sees it. */
export interface Frame {
  turn: number;
  /** Who made the move; null for the opening frame. */
  seat: number | null;
  origin: string | null;
  model: string | null;
  why: string | null;
  /** Time taken to decide; null when nobody was asked or the match did not record it. */
  ms: number | null;
  lines: string[];
  phase: Phase;
  actor: number | null;
  dice: [number, number] | null;
  bandit: number;
  players: SeatState[];
  /** The offer awaiting answers or confirmation, and who made it. */
  trade: (TradeState & { seat: number }) | null;
  longestRoad: number | null;
  largestGuard: number | null;
  winner: number | null;
}

export type Status = 'live' | 'finished' | 'stopped';

export interface MatchSummary {
  id: string;
  seats: string[];
  startedAt: string;
  status: Status;
  winner: number | null;
  points: number[] | null;
  turns: number;
  /** A seat changed model midway, so the match does not count for the ranking. */
  substituted: boolean;
}

export interface Ranking {
  player: string;
  games: number;
  wins: number;
  points: number;
}

export interface MatchList {
  matches: MatchSummary[];
  ranking: Ranking[];
}

export interface MatchData {
  summary: MatchSummary;
  board: Board;
  frames: Frame[];
  total: number;
}

export const shortName = (model: string) => model.split('/').pop()!;

/** `42s`, `3m 05s`. */
export function duration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
}
