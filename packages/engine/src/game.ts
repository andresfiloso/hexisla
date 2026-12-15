import { emptyBag } from './bag.ts';
import { createBoard } from './board.ts';
import { seedRng, shuffle } from './rng.ts';
import { RESOURCES, type DevCard, type GameConfig, type GameState } from './types.ts';

const DECK: DevCard[] = [
  ...Array<DevCard>(14).fill('guard'),
  ...Array<DevCard>(5).fill('landmark'),
  ...Array<DevCard>(2).fill('roadworks'),
  ...Array<DevCard>(2).fill('bounty'),
  ...Array<DevCard>(2).fill('monopoly'),
];

export function createGame(config: GameConfig): GameState {
  if (config.players !== 3 && config.players !== 4) throw new Error('players must be 3 or 4');
  const rng = seedRng(config.seed);
  const board = createBoard(rng);
  const bank = emptyBag();
  for (const r of RESOURCES) bank[r] = 19;
  return {
    config: { victoryPoints: 10, maxOffersPerTurn: 3, maxTurns: 400, ...config },
    rng,
    board,
    players: Array.from({ length: config.players }, () => ({
      resources: emptyBag(),
      devCards: [],
      newDevCards: [],
      playedGuards: 0,
      roads: [],
      settlements: [],
      cities: [],
    })),
    bank,
    devDeck: shuffle(rng, DECK),
    bandit: board.hexes.find((h) => h.terrain === 'desert')!.id,
    phase: 'setupSettlement',
    resume: 'main',
    current: 0,
    turn: 0,
    setupStep: 0,
    setupVertex: null,
    dice: null,
    devPlayed: false,
    pendingDiscards: [],
    freeRoads: 0,
    trade: null,
    offersThisTurn: 0,
    longestRoad: { holder: null, size: 0 },
    largestGuard: { holder: null, size: 0 },
    winner: null,
  };
}
