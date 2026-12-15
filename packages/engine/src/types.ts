export const RESOURCES = ['wood', 'brick', 'sheep', 'wheat', 'ore'] as const;
export type Resource = (typeof RESOURCES)[number];
export type Bag = Record<Resource, number>;
export type Terrain = Resource | 'desert';
export type PortType = Resource | 'any';
export type DevCard = 'guard' | 'roadworks' | 'bounty' | 'monopoly' | 'landmark';

export interface Hex {
  id: number;
  q: number;
  r: number;
  terrain: Terrain;
  token: number | null;
  vertices: number[];
}
export interface Vertex {
  id: number;
  x: number;
  y: number;
  hexes: number[];
  edges: number[];
  neighbors: number[];
  port: PortType | null;
}
export interface Edge {
  id: number;
  vertices: [number, number];
}
export interface Board {
  hexes: Hex[];
  vertices: Vertex[];
  edges: Edge[];
}

export interface PlayerState {
  resources: Bag;
  devCards: DevCard[];
  newDevCards: DevCard[];
  playedGuards: number;
  roads: number[];
  settlements: number[];
  cities: number[];
}

export interface GameConfig {
  players: number;
  /** Keep secret in online games: it determines the dice and the deck. */
  seed: string;
  victoryPoints?: number;
  maxOffersPerTurn?: number;
  maxTurns?: number;
}

export type Phase =
  | 'setupSettlement'
  | 'setupRoad'
  | 'roll'
  | 'discard'
  | 'moveBandit'
  | 'roadworks'
  | 'main'
  | 'tradeResponse'
  | 'gameOver';

export type TradeResponse =
  | { kind: 'accept' }
  | { kind: 'reject' }
  /** Terms from the responder's side: the responder gives `give` and receives `get`. */
  | { kind: 'counter'; give: Bag; get: Bag };

export interface TradeState {
  /** Terms from the current player's side. */
  give: Bag;
  get: Bag;
  responses: (TradeResponse | null)[];
}

export interface Award {
  holder: number | null;
  size: number;
}

export interface GameState {
  config: Required<GameConfig>;
  rng: [number, number, number, number];
  board: Board;
  players: PlayerState[];
  bank: Bag;
  devDeck: DevCard[];
  bandit: number;
  phase: Phase;
  /** Phase to resume after the bandit moves or the free roads are placed. */
  resume: 'roll' | 'main';
  current: number;
  turn: number;
  setupStep: number;
  setupVertex: number | null;
  dice: [number, number] | null;
  devPlayed: boolean;
  pendingDiscards: { player: number; count: number }[];
  freeRoads: number;
  trade: TradeState | null;
  offersThisTurn: number;
  longestRoad: Award;
  largestGuard: Award;
  winner: number | null;
}

export type Action =
  | { type: 'buildSettlement'; vertex: number }
  | { type: 'buildCity'; vertex: number }
  | { type: 'buildRoad'; edge: number }
  | { type: 'roll' }
  | { type: 'discard'; resources: Bag }
  | { type: 'moveBandit'; hex: number; victim: number | null }
  | { type: 'buyDevCard' }
  | { type: 'playGuard' }
  | { type: 'playRoadworks' }
  | { type: 'playBounty'; resources: [Resource, Resource] }
  | { type: 'playMonopoly'; resource: Resource }
  | { type: 'bankTrade'; give: Resource; get: Resource }
  | { type: 'offerTrade'; give: Bag; get: Bag }
  | { type: 'acceptTrade' }
  | { type: 'rejectTrade' }
  | { type: 'counterTrade'; give: Bag; get: Bag }
  | { type: 'confirmTrade'; partner: number }
  | { type: 'cancelTrade' }
  | { type: 'endTurn' };

export type GameEvent =
  | { type: 'action'; player: number; action: Action }
  | { type: 'rolled'; player: number; dice: [number, number] }
  | { type: 'produced'; gains: Bag[] }
  /** `resource` is null for viewers not involved. */
  | { type: 'stole'; player: number; victim: number; resource: Resource | null }
  /** `card` is null for viewers other than the buyer. */
  | { type: 'drewCard'; player: number; card: DevCard | null }
  | { type: 'monopolized'; player: number; resource: Resource; amount: number }
  | { type: 'award'; award: 'longestRoad' | 'largestGuard'; holder: number | null }
  | { type: 'gameOver'; winner: number | null; points: number[] };
