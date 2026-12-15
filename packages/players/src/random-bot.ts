import type { Player } from './player.ts';

export function randomBot(name: string, random: () => number = Math.random): Player {
  return { name, kind: 'bot', decide: ({ legal }) => legal[Math.floor(random() * legal.length)] };
}
