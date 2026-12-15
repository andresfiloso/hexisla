/** Short text form of actions: what agents read and write. */
import { RESOURCES, emptyBag, type Action, type Bag, type Resource } from '@hexisla/engine';

const encodeBag = (b: Bag) => RESOURCES.filter((r) => b[r] > 0).map((r) => `${r}=${b[r]}`).join(' ');

export function encode(a: Action): string {
  switch (a.type) {
    case 'buildSettlement': return `settlement ${a.vertex}`;
    case 'buildCity': return `city ${a.vertex}`;
    case 'buildRoad': return `road ${a.edge}`;
    case 'roll': return 'roll';
    case 'discard': return `discard ${encodeBag(a.resources)}`;
    case 'moveBandit': return a.victim === null ? `bandit ${a.hex}` : `bandit ${a.hex} rob P${a.victim}`;
    case 'buyDevCard': return 'buy-card';
    case 'playGuard': return 'play guard';
    case 'playRoadworks': return 'play roadworks';
    case 'playBounty': return `play bounty ${a.resources.join(' ')}`;
    case 'playMonopoly': return `play monopoly ${a.resource}`;
    case 'bankTrade': return `bank ${a.give} ${a.get}`;
    case 'offerTrade': return `offer ${encodeBag(a.give)} for ${encodeBag(a.get)}`;
    case 'acceptTrade': return 'accept';
    case 'rejectTrade': return 'reject';
    case 'counterTrade': return `counter ${encodeBag(a.give)} for ${encodeBag(a.get)}`;
    case 'confirmTrade': return `confirm P${a.partner}`;
    case 'cancelTrade': return 'cancel';
    case 'endTurn': return 'end';
  }
}

const isResource = (v: string): v is Resource => (RESOURCES as readonly string[]).includes(v);

function decodeBag(text: string): Bag | null {
  const out = emptyBag();
  // Some models write "wood 1" where "wood=1" was asked.
  for (const part of text.replace(/([a-z]) (?=\d)/g, '$1=').split(/[\s,+]+/).filter(Boolean)) {
    const match = /^([a-z]+)=(\d{1,2})$/.exec(part);
    if (!match || !isResource(match[1])) return null;
    out[match[1]] += Number(match[2]);
  }
  return out;
}

export function normalizeCode(code: string): string {
  // Models sometimes copy the description of an option along with it.
  const move = code.split(/[#\[]/)[0].trim().toLowerCase().replace(/\s+/g, ' ').replace(/\bp(\d)/g, 'P$1');
  return move.replace(/^(bandit \d+(?: rob P\d)?) (?:wood|brick|sheep|wheat|ore|desert).*$/, '$1');
}

/** Parses the codes whose arguments are free: trades and discards. */
export function decodeOpen(code: string): Action | null {
  const trade = /^(offer|counter) (.+) for (.+)$/.exec(code);
  if (trade) {
    const give = decodeBag(trade[2]);
    const get = decodeBag(trade[3]);
    return give && get ? { type: trade[1] === 'offer' ? 'offerTrade' : 'counterTrade', give, get } : null;
  }
  const discard = /^discard (.+)$/.exec(code);
  const resources = discard && decodeBag(discard[1]);
  return resources ? { type: 'discard', resources } : null;
}
