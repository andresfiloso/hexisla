/** Turns a player's view into text. States facts only: it never ranks the options. */
import {
  PIECES,
  RESOURCES,
  canPlaceRoad,
  longestRoadAward,
  roadLength,
  type Action,
  type Bag,
  type Layout,
  type PlayerView,
} from '@hexisla/engine';
import { encode } from './codes.ts';

export const SYSTEM = `You play a resource trading and building game on an island of hexagons, against other players. First to reach the target points wins.
Resources: wood, brick, sheep, wheat, ore.
Costs: road = wood+brick. settlement = wood+brick+sheep+wheat (1 point). city = 2 wheat + 3 ore (upgrades a settlement, 2 points). development card = sheep+wheat+ore.
Each turn two dice are rolled; buildings on hexes with that number collect (settlement 1, city 2). A 7 moves the bandit: hands over 7 cards discard half, the bandit blocks a hex and steals a card.
Longest road (5+) and most guards played (3+) give 2 points each. Longest road counts the longest continuous path of your roads, not how many roads you have; a rival building cuts a path.
"wheat(8)" means a wheat hex with number 8, not 8 cards. Numbers near 7 are rolled more often.

Answer with ONE JSON object and nothing else:
{"why": "<one short sentence>", "moves": ["<move>", ...]}
The first move is your decision now and must follow the listed options exactly. Text after # only describes an option: never include it in a move.
During your main phase you may add the next moves of the same turn (ending with "end"); they run only while still legal, which saves time. Do not plan moves after "roll" or after an offer.`;

const cards = (b: Bag) => RESOURCES.filter((r) => b[r] > 0).map((r) => `${r}=${b[r]}`).join(' ') || 'nothing';

function hexLabel(view: PlayerView, id: number): string {
  const h = view.board.hexes[id];
  return `${h.terrain}${h.token === null ? '' : `(${h.token})`}${view.bandit === id ? '(bandit)' : ''}`;
}

function spot(view: PlayerView, vertex: number): string {
  const v = view.board.vertices[vertex];
  const port = v.port ? ` port:${v.port}` : '';
  return `[${v.hexes.map((h) => hexLabel(view, h)).join(' ')}${port}]`;
}

const ownerOf = (view: PlayerView, vertex: number) =>
  view.players.findIndex((p) => p.settlements.includes(vertex) || p.cities.includes(vertex));

function vertexNote(view: PlayerView, vertex: number): string {
  const owner = ownerOf(view, vertex);
  if (owner !== -1) return `v${vertex} taken by P${owner}`;
  const blocked = view.board.vertices[vertex].neighbors.some((n) => ownerOf(view, n) !== -1);
  return `v${vertex} ${spot(view, vertex)}${blocked ? ' cannot settle' : ' free'}`;
}

type Piece = { road: number } | { settlement: number };

/** The layout once the viewer adds one piece. */
function withPiece(view: PlayerView, piece: Piece): Layout {
  const players = view.players.map((p, i) => {
    if (i !== view.viewer) return p;
    return 'road' in piece
      ? { ...p, roads: [...p.roads, piece.road] }
      : { ...p, settlements: [...p.settlements, piece.settlement] };
  });
  return { board: view.board, players };
}

/** Changes to longest road caused by a new piece, and the points the viewer gets from it. */
function roadAward(view: PlayerView, after: Layout): { text: string[]; points: number } {
  const me = view.viewer!;
  const before = view.longestRoad.holder;
  const next = longestRoadAward(after, before).holder;
  if (next === before) return { text: [], points: 0 };
  if (next === me) return { text: ['takes longest road (+2)'], points: 2 };
  if (before === me) return { text: ['loses longest road (-2)'], points: -2 };
  return { text: [`P${before} loses longest road`], points: 0 };
}

const wins = (view: PlayerView, gain: number) =>
  gain > 0 && view.hand!.points + gain >= view.victoryPoints ? ['you win'] : [];

/** What an action does to awards and victory. Empty when it changes neither. */
function effects(view: PlayerView, action: Action): string[] {
  const me = view.viewer!;
  switch (action.type) {
    case 'buildRoad': {
      const after = withPiece(view, { road: action.edge });
      const length = roadLength(after, me);
      const award = roadAward(view, after);
      const longer = length > roadLength(view, me) ? [`your longest path becomes ${length}`] : [];
      return [...longer, ...award.text, ...wins(view, award.points)];
    }
    case 'buildSettlement': {
      const award = roadAward(view, withPiece(view, { settlement: action.vertex }));
      return [...award.text, ...wins(view, 1 + award.points)];
    }
    case 'buildCity':
      return wins(view, 1);
    case 'playGuard': {
      const played = view.players[me].playedGuards + 1;
      const takes = view.largestGuard.holder !== me && played >= 3 && played > view.largestGuard.size;
      return takes ? ['takes most guards (+2)', ...wins(view, 2)] : [];
    }
    default:
      return [];
  }
}

/** Pairs of roads that take longest road when no single road does. */
function roadPairs(view: PlayerView): string {
  const me = view.viewer!;
  if (view.phase !== 'main' && view.phase !== 'roadworks') return '';
  if (view.longestRoad.holder === me || view.players[me].roads.length > PIECES.roads - 2) return '';
  const takes = (layout: Layout) => longestRoadAward(layout, view.longestRoad.holder).holder === me;
  const open = (layout: Layout) => view.board.edges.filter((e) => canPlaceRoad(layout, me, e.id)).map((e) => e.id);
  if (open(view).some((id) => takes(withPiece(view, { road: id })))) return '';
  const pairs = new Map<string, string>();
  for (const first of open(view)) {
    const after = { ...view, players: withPiece(view, { road: first }).players } as PlayerView;
    for (const second of open(after)) {
      const key = [first, second].sort((a, b) => a - b).join();
      if (!pairs.has(key) && takes(withPiece(after, { road: second }))) pairs.set(key, `road ${first} then road ${second}`);
    }
  }
  if (pairs.size === 0) return '';
  const result = ['takes longest road (+2)', ...wins(view, 2)].join(', ');
  return `Two roads that together would give you longest road (${result}), each costs wood+brick unless free: ${[...pairs.values()].slice(0, 4).join('; ')}.`;
}

/** Edges that lengthen the viewer's path, listed while a road cannot be paid for yet. */
function roadTargets(view: PlayerView, legal: Action[]): string {
  const me = view.viewer!;
  if (view.phase !== 'main' || legal.some((a) => a.type === 'buildRoad')) return '';
  if (view.players[me].roads.length >= PIECES.roads) return '';
  const length = roadLength(view, me);
  const targets = view.board.edges.flatMap(({ id }) => {
    if (!canPlaceRoad(view, me, id) || roadLength(withPiece(view, { road: id }), me) <= length) return [];
    return [`road ${id} (${effects(view, { type: 'buildRoad', edge: id }).join(', ')})`];
  });
  return targets.length ? `Roads that would lengthen your path once you can pay wood+brick: ${targets.join('; ')}.` : '';
}

/** A build that scores is available: a settlement, a city or the winning road. */
export const canScore = (view: PlayerView, legal: Action[]): boolean =>
  legal.some(
    (a) =>
      a.type === 'buildSettlement' ||
      a.type === 'buildCity' ||
      (a.type === 'buildRoad' && effects(view, a).includes('you win')),
  );

function note(view: PlayerView, action: Action): string {
  switch (action.type) {
    case 'buildSettlement':
    case 'buildCity':
      return `  ${spot(view, action.vertex)}`;
    case 'buildRoad':
      return `  joins ${view.board.edges[action.edge].vertices.map((v) => vertexNote(view, v)).join(' and ')}`;
    case 'moveBandit': {
      const owners = view.board.hexes[action.hex].vertices.map((v) => ownerOf(view, v)).filter((o) => o !== -1);
      const h = view.board.hexes[action.hex];
      const names = owners.map((o) => (o === view.viewer ? `P${o}(you)` : `P${o}`));
      return `  ${hexLabel(view, action.hex)}, buildings: ${names.join(' ') || 'none'}`;
    }
    default:
      return '';
  }
}

function options(view: PlayerView, legal: Action[]): string {
  const lines = legal
    .filter((a) => a.type !== 'offerTrade' && a.type !== 'counterTrade' && a.type !== 'discard')
    .map((a) => {
      const after = view.phase === 'setupSettlement' || view.phase === 'setupRoad' ? [] : effects(view, a);
      const text = [note(view, a).trim(), after.join(', ')].filter(Boolean).join(' | ');
      return text ? `${encode(a)}  # ${text}` : encode(a);
    });
  if (legal.some((a) => a.type === 'offerTrade')) {
    lines.push('offer <resource>=<n> for <resource>=<n>   (propose a trade to the others, give cards you hold)');
  }
  if (legal.some((a) => a.type === 'counterTrade')) {
    lines.push('counter <resource you give>=<n> for <resource you get>=<n>');
  }
  if (view.phase === 'discard') {
    lines.push(`discard <resource>=<n> ...   (exactly ${view.pendingDiscards[0].count} cards from your hand)`);
  }
  return lines.join('\n');
}

function tradeText(view: PlayerView): string {
  const trade = view.trade;
  if (!trade) return '';
  if (view.viewer !== view.current) {
    return `P${view.current} offers: you would give ${cards(trade.get)} and receive ${cards(trade.give)}.`;
  }
  const answers = trade.responses.flatMap((r, i) => {
    if (!r) return [];
    if (r.kind === 'counter') return [`P${i} counters: P${i} gives ${cards(r.give)} for your ${cards(r.get)}`];
    return [`P${i} ${r.kind}s`];
  });
  return `You offered ${cards(trade.give)} for ${cards(trade.get)}. ${answers.join('. ')}.`;
}

export function buildPrompt(view: PlayerView, legal: Action[], error?: string): string {
  const me = view.viewer!;
  const hand = view.hand!;
  const players = view.players.map((p, i) => {
    const buildings = [
      ...p.settlements.map((v) => `settlement${v}${spot(view, v)}`),
      ...p.cities.map((v) => `city${v}${spot(view, v)}`),
    ];
    return `P${i}${i === me ? ' (you)' : ''}: ${p.publicPoints} points, ${p.resourceCount} cards, ${p.devCardCount} dev cards, ${p.playedGuards} guards, ${p.roads.length} roads (longest path ${roadLength(view, i)}). ${buildings.join(' ')}`;
  });
  return [
    `You are P${me}. Turn ${view.turn}, phase ${view.phase}. Target: ${view.victoryPoints} points.`,
    ...players,
    `Your hand: ${cards(hand.resources)}. Your dev cards: ${[...hand.devCards, ...hand.newDevCards.map((c) => `${c}(new)`)].join(', ') || 'none'}. Your points: ${hand.points}.`,
    `Bank trade rates: ${RESOURCES.map((r) => `${r} ${hand.ratios[r]}:1`).join(', ')}.`,
    `Longest road: ${view.longestRoad.holder === null ? 'nobody' : `P${view.longestRoad.holder}`}. Most guards: ${view.largestGuard.holder === null ? 'nobody' : `P${view.largestGuard.holder}`}. Cards left in deck: ${view.devDeckSize}.`,
    roadTargets(view, legal),
    roadPairs(view),
    tradeText(view),
    error ? `Your previous answer was rejected: ${error}` : '',
    'OPTIONS:',
    options(view, legal),
  ]
    .filter(Boolean)
    .join('\n');
}
