/** A match between LLM agents on free models, optionally mixed with code bots. */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { assertFree, createAgent, listFreeModels, type Agent, type AgentLog } from '@hexisla/agents';
import { greedyBot, randomBot, type Player } from '@hexisla/players';
import { createRecorder } from './dataset.ts';
import { describe } from './describe.ts';
import { runMatch, type Move } from './match.ts';

const BOTS: Record<string, (name: string) => Player> = { greedy: greedyBot, random: randomBot };
const DEFAULT_SEATS = [
  'meta/muse-ember-1.1',
  'nvidia/nemotron-3.5-lightning-free',
  'reflection/beam-contributor',
  'subquadratic/subq-savant-1.4',
];
/** Fastest first. A backup may be a model already playing in another seat. */
const BACKUPS = ['nvidia/nemotron-3.5-lightning-free', 'meta/muse-ember-1.1', 'reflection/beam-contributor'];

const { values } = parseArgs({
  options: {
    players: { type: 'string', default: DEFAULT_SEATS.join(',') },
    turns: { type: 'string', default: '12' },
    games: { type: 'string', default: '1' },
    seed: { type: 'string' },
    list: { type: 'boolean', default: false },
    'no-auto-reject': { type: 'boolean', default: false },
  },
});

if (values.list) {
  console.log((await listFreeModels()).join('\n'));
  process.exit(0);
}
if (existsSync('.env')) process.loadEnvFile('.env');
if (!process.env.AI_GATEWAY_API_KEY) {
  console.error('Falta AI_GATEWAY_API_KEY en .env');
  process.exit(1);
}

const seats = values.players.split(',');
const maxTurns = Number(values.turns);
const games = Number(values.games);
if (seats.length < 3 || seats.length > 4 || !Number.isInteger(maxTurns) || maxTurns < 1 || !Number.isInteger(games) || games < 1) {
  console.error('--players: 3 o 4 (modelo gratis, greedy o random). --turns y --games: enteros mayores que 0');
  process.exit(1);
}

// Fail before the first call if any model, backups included, is not free.
const isModel = (s: string) => !Object.hasOwn(BOTS, s);
await Promise.all(seats.filter(isModel).map(assertFree));
const backups: string[] = [];
for (const model of BACKUPS) {
  await assertFree(model).then(
    () => backups.push(model),
    (error: Error) => console.warn(error.message),
  );
}

/** Plays one match. Returns false if it had to stop. */
async function playMatch(seed: string): Promise<boolean> {
  const names = seats.map((s, i) => `P${i} ${s.split('/').pop()}`);
  const logs: (AgentLog & { seat: number })[] = [];
  const moves: Move[] = [];
  mkdirSync('matches', { recursive: true });
  const file = `matches/${new Date().toISOString().replace(/[:.]/g, '-')}.json`;

  const players = seats.map((s, i) =>
    isModel(s)
      ? createAgent({
          name: names[i],
          model: s,
          backups: backups.filter((b) => b !== s),
          autoReject: !values['no-auto-reject'],
          onLog: (log) => {
            logs.push({ seat: i, ...log });
            const detail = log.error ? `ERROR ${log.error}` : (log.why ?? '');
            console.log(`   · ${names[i]} (${(log.ms / 1000).toFixed(1)}s) ${detail}`);
          },
        })
      : BOTS[s](names[i]),
  );

  const config = { seed, maxTurns, maxOffersPerTurn: 1 };
  const save = (extra: object = {}) =>
    writeFileSync(file, JSON.stringify({ config: { ...config, players: seats.length }, seats, moves, logs, ...extra }));

  const recorder = createRecorder({ config: { ...config, players: seats.length }, seats });
  const started = Date.now();
  let outcome: object = {};
  let ok = true;
  try {
    const result = await runMatch({
      config,
      players,
      timeoutMs: 120_000,
      onDecision: recorder.decision,
      onMove: (move) => {
        moves.push(move);
        save();
      },
      onEvent: (event) => {
        const line = describe(event, names);
        if (line) console.log(line);
      },
    });
    outcome = { winner: result.state.winner, points: result.points, fallbacks: result.fallbacks, decisions: result.decisions };
    recorder.result(result);
    console.log('\nPuntos:', names.map((n, i) => `${n}: ${result.points[i]}`).join(' | '));
    console.log('Jugadas por defecto:', result.fallbacks.join(', '), '| decisiones:', result.decisions.join(', '));
  } catch (error) {
    console.error(`\nPartida detenida: ${(error as Error).message}`);
    recorder.abort((error as Error).message);
    ok = false;
  } finally {
    const substitutions = players.flatMap((p) => (p.kind === 'agent' && (p as Agent).models.length > 1 ? [(p as Agent).models] : []));
    save({ ...outcome, substitutions });
    const sum = (key: 'inputTokens' | 'outputTokens') => logs.reduce((n, l) => n + l[key], 0);
    console.log(
      `Llamadas: ${logs.length} (con error: ${logs.filter((l) => l.error).length}) | jugadas: ${moves.length} | tokens entrada/salida: ${sum('inputTokens')}/${sum('outputTokens')} | ${Math.round((Date.now() - started) / 1000)}s`,
    );
    if (substitutions.length) console.log('Sustituciones:', substitutions.map((m) => m.join(' > ')).join('; '));
    console.log(`Registro: ${file} | datos: ${recorder.file} | semilla: ${seed}`);
  }
  return ok;
}

// A failed match ends the loop: the next one would most likely hit the same wall.
for (let game = 0; game < games; game++) {
  const seed = values.seed ? (games === 1 ? values.seed : `${values.seed}-${game}`) : randomUUID();
  if (!(await playMatch(seed))) {
    process.exitCode = 1;
    break;
  }
}
