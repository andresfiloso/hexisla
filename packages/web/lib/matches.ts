/** Reads the JSONL match files. The seed stays here: browsers only get frames. */
import { readdirSync } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { actorOf, applyAction, createGame, points, type Action, type GameConfig, type GameEvent, type GameState } from '@hexisla/engine';
import { describe } from '@hexisla/runner/describe';
import { shortName, type Frame, type MatchData, type MatchList, type MatchSummary, type Ranking, type Status } from './types.ts';

const LOCAL_DIR = path.resolve(/*turbopackIgnore: true*/ process.cwd(), '../../data');
const DEMO_DIR = path.resolve(/*turbopackIgnore: true*/ process.cwd(), 'demo');

function hasMatches(dir: string): boolean {
  try {
    return readdirSync(/*turbopackIgnore: true*/ dir).some((f) => f.endsWith('.jsonl'));
  } catch {
    return false;
  }
}

/** HEXISLA_DATA wins; else the repo's `data/`; else the bundled demo match (deployments have no `data/`). */
export const DATA_DIR = process.env.HEXISLA_DATA ?? (hasMatches(LOCAL_DIR) ? LOCAL_DIR : DEMO_DIR);

/** A match with no new moves for this long is no longer considered live. */
const STALE_MS = 5 * 60_000;

interface DecisionRow {
  type: 'decision';
  turn: number;
  seat: number;
  action: Action;
  origin: string;
  model?: string;
  why?: string;
}
type Row =
  | { type: 'match'; version: number; config: GameConfig; seats: string[] }
  | DecisionRow
  | { type: 'result'; winner: number | null; turns: number; points: number[] }
  | { type: 'abort'; reason: string };

export interface MatchFile {
  summary: MatchSummary;
  config: GameConfig;
  decisions: DecisionRow[];
}

export function parseMatch(id: string, text: string, ageMs: number): MatchFile | null {
  const rows: Row[] = [];
  for (const line of text.split('\n')) {
    try {
      if (line) rows.push(JSON.parse(line) as Row);
    } catch {
      break; // A line still being written.
    }
  }
  const [header] = rows;
  if (header?.type !== 'match') return null;
  const decisions = rows.filter((r): r is DecisionRow => r.type === 'decision');
  const last = rows.at(-1)!;
  const result = last.type === 'result' ? last : null;
  const status: Status = result ? 'finished' : last.type === 'abort' || ageMs > STALE_MS ? 'stopped' : 'live';
  return {
    config: header.config,
    decisions,
    summary: {
      id,
      seats: header.seats,
      startedAt: id.replace(/^(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d)-(\d{3})Z.*$/, '$1T$2:$3:$4.$5Z'),
      status,
      winner: result?.winner ?? null,
      points: result?.points ?? null,
      turns: result?.turns ?? decisions.at(-1)?.turn ?? 0,
      substituted: decisions.some((d) => d.model !== undefined && d.model !== header.seats[d.seat]),
    },
  };
}

const ID = /^[\w-]+$/;

export async function readMatch(id: string): Promise<MatchFile | null> {
  if (!ID.test(id)) return null; // The id becomes a file name.
  const file = path.join(/*turbopackIgnore: true*/ DATA_DIR, `${id}.jsonl`);
  try {
    const [text, info] = await Promise.all([readFile(file, 'utf8'), stat(file)]);
    return parseMatch(id, text, Date.now() - info.mtimeMs);
  } catch {
    return null;
  }
}

export function ranking(matches: MatchSummary[]): Ranking[] {
  const table = new Map<string, { games: number; wins: number; points: number }>();
  for (const m of matches) {
    if (m.status !== 'finished' || m.substituted) continue;
    m.seats.forEach((player, seat) => {
      const row = table.get(player) ?? { games: 0, wins: 0, points: 0 };
      row.games++;
      if (m.winner === seat) row.wins++;
      row.points += m.points![seat];
      table.set(player, row);
    });
  }
  return [...table]
    .map(([player, r]) => ({ player, games: r.games, wins: r.wins, points: r.points / r.games }))
    .sort((a, b) => b.wins / b.games - a.wins / a.games || b.points - a.points);
}

export async function listMatches(): Promise<MatchList> {
  const files = await readdir(/*turbopackIgnore: true*/ DATA_DIR).catch(() => [] as string[]);
  const read = await Promise.all(files.filter((f) => f.endsWith('.jsonl')).map((f) => readMatch(f.slice(0, -6))));
  const matches = read.flatMap((m) => (m ? [m.summary] : [])).sort((a, b) => b.id.localeCompare(a.id));
  return { matches, ranking: ranking(matches) };
}

function snapshot(state: GameState, move: Partial<Frame>): Frame {
  return {
    turn: state.turn,
    seat: null,
    origin: null,
    model: null,
    why: null,
    lines: [],
    ...move,
    phase: state.phase,
    actor: actorOf(state),
    dice: state.dice,
    bandit: state.bandit,
    players: state.players.map((p, i) => ({
      resources: p.resources,
      devCards: [...p.devCards, ...p.newDevCards],
      playedGuards: p.playedGuards,
      roads: p.roads,
      settlements: p.settlements,
      cities: p.cities,
      points: points(state, i),
    })),
    longestRoad: state.longestRoad.holder,
    largestGuard: state.largestGuard.holder,
    winner: state.winner,
  };
}

/** Rebuilds the game from its moves, returning the frames from index `from` on. */
export function framesOf({ config, decisions, summary }: MatchFile, from = 0): MatchData {
  let state = createGame(config);
  const { board } = state;
  const names = summary.seats.map(shortName);
  const frames: Frame[] = from === 0 ? [snapshot(state, {})] : [];
  decisions.forEach((d, i) => {
    const result = applyAction(state, d.seat, d.action);
    state = result.state;
    if (i + 1 < from) return;
    const lines = result.events.flatMap((e: GameEvent) => describe(e, names) ?? []);
    frames.push(
      snapshot(state, { turn: d.turn, seat: d.seat, origin: d.origin, model: d.model ?? null, why: d.why ?? null, lines }),
    );
  });
  return { summary, board, frames, total: decisions.length + 1 };
}
