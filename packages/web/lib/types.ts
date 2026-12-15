import type { Bag, Board, DevCard, Phase, TradeState } from '@hexisla/engine';

export interface SeatState {
  resources: Bag;
  devCards: DevCard[];
  playedGuards: number;
  roads: number[];
  settlements: number[];
  cities: number[];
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
