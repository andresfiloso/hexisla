import { RESOURCES, type Action, type Bag, type GameEvent, type Resource } from '@hexisla/engine';

const RESOURCE: Record<Resource, string> = { wood: 'wood', brick: 'brick', sheep: 'sheep', wheat: 'wheat', ore: 'ore' };
const CARD = { guard: 'guard', roadworks: 'roadworks', bounty: 'bounty', monopoly: 'monopoly', landmark: 'victory point' };

const cards = (b: Bag) => RESOURCES.filter((r) => b[r] > 0).map((r) => `${b[r]} ${RESOURCE[r]}`).join(' + ');

function action(a: Action, name: (i: number) => string): string | null {
  switch (a.type) {
    case 'buildSettlement': return `builds a settlement at ${a.vertex}`;
    case 'buildCity': return `upgrades to a city at ${a.vertex}`;
    case 'buildRoad': return `builds a road at ${a.edge}`;
    case 'discard': return `discards ${cards(a.resources)}`;
    case 'moveBandit': return `moves the bandit to hex ${a.hex}`;
    case 'buyDevCard': return 'buys a card';
    case 'playGuard': return 'plays guard';
    case 'playRoadworks': return 'plays roadworks';
    case 'playBounty': return `plays bounty: ${a.resources.map((r) => RESOURCE[r]).join(' and ')}`;
    case 'playMonopoly': return `plays monopoly on ${RESOURCE[a.resource]}`;
    case 'bankTrade': return `trades ${RESOURCE[a.give]} for ${RESOURCE[a.get]} with the bank`;
    case 'offerTrade': return `offers ${cards(a.give)} for ${cards(a.get)}`;
    case 'acceptTrade': return 'accepts';
    case 'rejectTrade': return 'rejects';
    case 'counterTrade': return `counteroffers: gives ${cards(a.give)} for ${cards(a.get)}`;
    case 'confirmTrade': return `closes the deal with ${name(a.partner)}`;
    case 'cancelTrade': return 'cancels the offer';
    default: return null;
  }
}

/** One log line for an event, or null when it adds nothing. */
export function describe(event: GameEvent, names: string[]): string | null {
  const name = (i: number) => names[i];
  switch (event.type) {
    case 'action': {
      const text = action(event.action, name);
      return text && `${name(event.player)} ${text}`;
    }
    case 'rolled': return `${name(event.player)} rolls ${event.dice[0] + event.dice[1]}`;
    case 'stole': return `${name(event.player)} steals from ${name(event.victim)}`;
    case 'monopolized': return `${name(event.player)} collects ${event.amount} ${RESOURCE[event.resource]}`;
    case 'award': {
      const title = event.award === 'longestRoad' ? 'longest road' : 'largest guard';
      return event.holder === null ? `Nobody holds the ${title}` : `${name(event.holder)} takes the ${title}`;
    }
    case 'gameOver':
      return event.winner === null ? 'Match ended with no winner (turn limit)' : `${name(event.winner)} wins`;
    case 'drewCard': return event.card && `card: ${CARD[event.card]}`;
    default: return null;
  }
}
