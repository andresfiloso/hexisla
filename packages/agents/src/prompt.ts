/** Turns a player's view into text. States facts only: it never ranks the options. */
import { RESOURCES, type Action, type Bag, type PlayerView } from '@hexisla/engine';
import { encode } from './codes.ts';

export const SYSTEM = `You play a resource trading and building game on an island of hexagons, against other players. First to reach the target points wins.
Resources: wood, brick, sheep, wheat, ore.
Costs: road = wood+brick. settlement = wood+brick+sheep+wheat (1 point). city = 2 wheat + 3 ore (upgrades a settlement, 2 points). development card = sheep+wheat+ore.
Each turn two dice are rolled; buildings on hexes with that number collect (settlement 1, city 2). A 7 moves the bandit: hands over 7 cards discard half, the bandit blocks a hex and steals a card.
Longest road (5+) and most guards played (3+) give 2 points each.
"wheat8" means a wheat hex with number 8. Numbers near 7 are rolled more often.

Answer with ONE JSON object and nothing else:
{"why": "<one short sentence>", "moves": ["<move>", ...]}
The first move is your decision now and must follow the listed options exactly. Text after # only describes an option: never include it in a move.
During your main phase you may add the next moves of the same turn (ending with "end"); they run only while still legal, which saves time. Do not plan moves after "roll" or after an offer.`;

const cards = (b: Bag) => RESOURCES.filter((r) => b[r] > 0).map((r) => `${r}=${b[r]}`).join(' ') || 'nothing';

function hexLabel(view: PlayerView, id: number): string {
  const h = view.board.hexes[id];
  return `${h.terrain}${h.token ?? ''}${view.bandit === id ? '(bandit)' : ''}`;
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
      return `  ${h.terrain}${h.token ?? ''}, buildings: ${owners.map((o) => `P${o}`).join(' ') || 'none'}`;
    }
    default:
      return '';
  }
}

function options(view: PlayerView, legal: Action[]): string {
  const lines = legal
    .filter((a) => a.type !== 'offerTrade' && a.type !== 'counterTrade' && a.type !== 'discard')
    .map((a) => {
      const text = note(view, a).trim();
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
    return `P${i}${i === me ? ' (you)' : ''}: ${p.publicPoints} points, ${p.resourceCount} cards, ${p.devCardCount} dev cards, ${p.playedGuards} guards, ${p.roads.length} roads. ${buildings.join(' ')}`;
  });
  return [
    `You are P${me}. Turn ${view.turn}, phase ${view.phase}. Target: ${view.victoryPoints} points.`,
    ...players,
    `Your hand: ${cards(hand.resources)}. Your dev cards: ${[...hand.devCards, ...hand.newDevCards.map((c) => `${c}(new)`)].join(', ') || 'none'}. Your points: ${hand.points}.`,
    `Bank trade rates: ${RESOURCES.map((r) => `${r} ${hand.ratios[r]}:1`).join(', ')}.`,
    `Longest road: ${view.longestRoad.holder === null ? 'nobody' : `P${view.longestRoad.holder}`}. Most guards: ${view.largestGuard.holder === null ? 'nobody' : `P${view.largestGuard.holder}`}. Cards left in deck: ${view.devDeckSize}.`,
    tradeText(view),
    error ? `Your previous answer was rejected: ${error}` : '',
    'OPTIONS:',
    options(view, legal),
  ]
    .filter(Boolean)
    .join('\n');
}
