/** The steps of an arena match. Each one is retried by itself, so it must be safe to run twice. */
import { randomUUID } from 'node:crypto';
import { FatalError } from 'workflow';
import { PaidModelError, assertFree, createAgent, type Agent, type AgentState } from '@hexisla/agents';
import { actorOf, points } from '@hexisla/engine';
import { greedyBot, randomBot, FatalPlayerError, type Player } from '@hexisla/players';
import { BACKUPS, DEFAULT_SEATS, playTurn, replay, rows } from '@hexisla/runner';
import { parseMatch } from '../lib/matches.ts';
import { getStore } from '../lib/store.ts';

export interface ArenaInput {
  /** Free models, `greedy` or `random`. */
  seats?: string[];
  maxTurns?: number;
  seed?: string;
}

/** A step must end well before the function does, even if its last decision is slow. */
const CHUNK_MS = 60_000;
const DECISION_TIMEOUT_MS = 90_000;

const BOTS: Record<string, (name: string) => Player> = { greedy: greedyBot, random: randomBot };
const isModel = (seat: string) => !Object.hasOwn(BOTS, seat);

interface Meta extends Record<string, unknown> {
  seats: string[];
  backups: string[];
  agents: (AgentState | null)[];
}

export async function createMatch({ seats = DEFAULT_SEATS, maxTurns = 400, seed }: ArenaInput): Promise<{ id: string }> {
  'use step';
  if (seats.length < 3 || seats.length > 4 || !Number.isInteger(maxTurns) || maxTurns < 1 || maxTurns > 400) {
    throw new FatalError('seats: 3 or 4; maxTurns: an integer from 1 to 400');
  }
  // Fail before the first call if any model, backups included, is not free.
  try {
    await Promise.all(seats.filter(isModel).map(assertFree));
  } catch (error) {
    throw new FatalError((error as Error).message);
  }
  const backups: string[] = [];
  // Backups only matter when a model plays.
  for (const model of seats.some(isModel) ? BACKUPS : []) {
    await assertFree(model).then(
      () => backups.push(model),
      (error: Error) => console.warn(error.message),
    );
  }

  const config = { seed: seed ?? randomUUID(), maxTurns, maxOffersPerTurn: 1, players: seats.length };
  const id = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`;
  const store = getStore();
  const meta: Meta = { seats, backups, agents: seats.map(() => null) };
  await store.setMeta(id, meta);
  await store.append(id, [rows.header(config, seats)]);
  return { id };
}
createMatch.maxRetries = 1;

export interface ChunkResult {
  done: boolean;
  moves: number;
  aborted?: string;
}

/** Plays decisions for about a minute, writing each one as it happens. Resumes from what is stored. */
export async function playChunk(id: string): Promise<ChunkResult> {
  'use step';
  const store = getStore();
  const [raw, meta] = await Promise.all([store.read(id), store.meta(id) as Promise<Meta | null>]);
  const match = raw && parseMatch(id, raw.text, 0);
  if (!match || !meta) throw new FatalError(`match ${id} not found`);
  if (match.summary.status !== 'live') return { done: true, moves: match.decisions.length };

  const { seats, backups } = meta;
  const names = seats.map((s, i) => `P${i} ${s.split('/').pop()}`);
  const players = seats.map((s, i) =>
    isModel(s)
      ? createAgent({
          name: names[i],
          model: s,
          backups: backups.filter((b) => b !== s),
          restore: meta.agents[i] ?? undefined,
          onLog: (log) => log.error && console.warn(`${names[i]} ${log.error}`),
        })
      : BOTS[s](names[i]),
  );
  const saveAgents = () => store.setMeta(id, { ...meta, agents: players.map((p) => (p.kind === 'agent' ? (p as Agent).state() : null)) });

  let state = replay(match.config, match.decisions.map((d) => ({ player: d.seat, action: d.action })));
  const started = Date.now();
  let moves = match.decisions.length;
  try {
    while (actorOf(state) !== null && Date.now() - started < CHUNK_MS) {
      const turn = await playTurn({ state, players, timeoutMs: DECISION_TIMEOUT_MS });
      await store.append(id, [rows.decision(turn.decision)]);
      state = turn.state;
      moves++;
    }
    if (actorOf(state) !== null) {
      await saveAgents();
      return { done: false, moves };
    }
    await store.append(id, [rows.result(state, seats.map((_, i) => points(state, i)))]);
    return { done: true, moves };
  } catch (error) {
    // A fatal player error ends the match for good: a retry would hit the same wall.
    if (error instanceof FatalPlayerError || error instanceof PaidModelError) {
      await store.append(id, [rows.abort(error.message)]);
      return { done: true, moves, aborted: error.message };
    }
    await saveAgents();
    throw error;
  }
}
playChunk.maxRetries = 2;

export async function abortMatch(id: string, reason: string): Promise<void> {
  'use step';
  await getStore().append(id, [rows.abort(reason)]);
}
