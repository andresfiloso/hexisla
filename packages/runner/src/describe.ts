import { RESOURCES, type Action, type Bag, type GameEvent, type Resource } from '@hexisla/engine';

const RESOURCE: Record<Resource, string> = { wood: 'madera', brick: 'ladrillo', sheep: 'oveja', wheat: 'trigo', ore: 'mineral' };
const CARD = { guard: 'guardia', roadworks: 'obras viales', bounty: 'cosecha', monopoly: 'acaparamiento', landmark: 'monumento' };

const cards = (b: Bag) => RESOURCES.filter((r) => b[r] > 0).map((r) => `${b[r]} ${RESOURCE[r]}`).join(' + ');

function action(a: Action, name: (i: number) => string): string | null {
  switch (a.type) {
    case 'buildSettlement': return `construye poblado en ${a.vertex}`;
    case 'buildCity': return `mejora a ciudad en ${a.vertex}`;
    case 'buildRoad': return `construye camino en ${a.edge}`;
    case 'discard': return `descarta ${cards(a.resources)}`;
    case 'moveBandit': return `mueve al ladrón a la casilla ${a.hex}`;
    case 'buyDevCard': return 'compra carta';
    case 'playGuard': return 'juega guardia';
    case 'playRoadworks': return 'juega obras viales';
    case 'playBounty': return `juega cosecha: ${a.resources.map((r) => RESOURCE[r]).join(' y ')}`;
    case 'playMonopoly': return `juega acaparamiento de ${RESOURCE[a.resource]}`;
    case 'bankTrade': return `cambia ${RESOURCE[a.give]} por ${RESOURCE[a.get]} con el banco`;
    case 'offerTrade': return `ofrece ${cards(a.give)} por ${cards(a.get)}`;
    case 'acceptTrade': return 'acepta';
    case 'rejectTrade': return 'rechaza';
    case 'counterTrade': return `contraoferta: da ${cards(a.give)} por ${cards(a.get)}`;
    case 'confirmTrade': return `cierra trato con ${name(a.partner)}`;
    case 'cancelTrade': return 'cancela la oferta';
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
    case 'rolled': return `${name(event.player)} tira ${event.dice[0] + event.dice[1]}`;
    case 'stole': return `${name(event.player)} roba a ${name(event.victim)}`;
    case 'monopolized': return `${name(event.player)} junta ${event.amount} ${RESOURCE[event.resource]}`;
    case 'award': {
      const title = event.award === 'longestRoad' ? 'ruta más larga' : 'mayor guardia';
      return event.holder === null ? `Nadie tiene la ${title}` : `${name(event.holder)} obtiene la ${title}`;
    }
    case 'gameOver':
      return event.winner === null ? 'Partida sin ganador (límite de turnos)' : `Gana ${name(event.winner)}`;
    case 'drewCard': return event.card && `carta: ${CARD[event.card]}`;
    default: return null;
  }
}
