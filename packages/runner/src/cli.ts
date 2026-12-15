import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { redactEvent } from '@hexisla/engine';
import { greedyBot, randomBot, type Player } from '@hexisla/players';
import { createRecorder } from './dataset.ts';
import { describe } from './describe.ts';
import { runMatch } from './match.ts';

const BOTS: Record<string, (name: string) => Player> = { greedy: greedyBot, random: randomBot };

const { values } = parseArgs({
  options: {
    players: { type: 'string', default: 'greedy,greedy,greedy,greedy' },
    games: { type: 'string', default: '1' },
    seed: { type: 'string' },
    verbose: { type: 'boolean', default: false },
    record: { type: 'boolean', default: false },
  },
});

const kinds = values.players.split(',');
const games = Number(values.games);
if (kinds.length < 3 || kinds.length > 4 || kinds.some((k) => !Object.hasOwn(BOTS, k))) {
  console.error(`--players: 3 o 4 de ${Object.keys(BOTS).join(', ')}, separados por coma`);
  process.exit(1);
}
if (!Number.isInteger(games) || games < 1) {
  console.error('--games: entero mayor que 0');
  process.exit(1);
}

const seed = values.seed ?? randomUUID();
const names = kinds.map((k, i) => `${k}-${i + 1}`);
const wins = names.map(() => 0);
let unfinished = 0;
let decisions = 0;
let moves = 0;
let turns = 0;

for (let game = 0; game < games; game++) {
  const config = { seed: games === 1 ? seed : `${seed}-${game}` };
  const recorder = values.record ? createRecorder({ config: { ...config, players: kinds.length }, seats: kinds }) : null;
  const result = await runMatch({
    config,
    onDecision: recorder?.decision,
    players: kinds.map((k, i) => BOTS[k](names[i])),
    onEvent: values.verbose
      ? (event) => {
          // Spectator log: hidden cards stay hidden.
          const line = describe(redactEvent(event, null), names);
          if (line) console.log(line);
        }
      : undefined,
  });
  recorder?.result(result);
  if (result.state.winner === null) unfinished++;
  else wins[result.state.winner]++;
  decisions += result.decisions.reduce((a, b) => a + b, 0);
  moves += result.moves.length;
  turns += result.state.turn;
  if (games === 1) console.log('\nPuntos:', names.map((n, i) => `${n} ${result.points[i]}`).join(', '));
}

console.log(`\nSemilla: ${seed}`);
console.log(`Partidas: ${games} (sin ganador: ${unfinished})`);
console.log('Victorias:', names.map((n, i) => `${n} ${wins[i]}`).join(', '));
console.log(
  `Promedio por partida: ${Math.round(turns / games)} turnos, ${Math.round(moves / games)} jugadas, ${Math.round(decisions / games)} decisiones`,
);
