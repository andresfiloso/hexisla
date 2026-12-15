/** Which resource cards changed hands between two consecutive frames, and along which route. */
import { RESOURCES, type Board, type Resource } from '@hexisla/engine';
import type { Frame } from './types.ts';

export type Place = 'bank' | { seat: number } | { hex: number };

export interface Flight {
  resource: Resource;
  count: number;
  from: Place;
  to: Place;
}

export function flights(board: Board, prev: Frame, next: Frame): Flight[] {
  const rolled = !prev.dice && next.dice ? next.dice[0] + next.dice[1] : null;
  const found: Flight[] = [];

  for (const resource of RESOURCES) {
    const change = next.players.map((p, i) => p.resources[resource] - prev.players[i].resources[resource]);
    const givers = change.map((n, seat) => ({ seat, left: Math.max(0, -n) }));

    change.forEach((n, seat) => {
      let wanted = Math.max(0, n);
      if (wanted === 0) return;

      // Production leaves from the hex that paid it, next to one of this player's buildings.
      if (rolled !== null) {
        const mine = new Set([...next.players[seat].settlements, ...next.players[seat].cities]);
        const hex = board.hexes.find(
          (h) => h.terrain === resource && h.token === rolled && h.id !== next.bandit && h.vertices.some((v) => mine.has(v)),
        );
        if (hex) {
          found.push({ resource, count: wanted, from: { hex: hex.id }, to: { seat } });
          return;
        }
      }

      for (const giver of givers) {
        const count = Math.min(wanted, giver.left);
        if (count === 0) continue;
        giver.left -= count;
        wanted -= count;
        found.push({ resource, count, from: { seat: giver.seat }, to: { seat } });
      }
      if (wanted > 0) found.push({ resource, count: wanted, from: 'bank', to: { seat } });
    });

    // Whatever nobody received was paid or discarded.
    for (const { seat, left } of givers) {
      if (left > 0) found.push({ resource, count: left, from: { seat }, to: 'bank' });
    }
  }
  return found;
}
