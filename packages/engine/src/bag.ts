import { RESOURCES, type Bag } from './types.ts';

export const emptyBag = (): Bag => ({ wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 });
export const bag = (part: Partial<Bag>): Bag => ({ ...emptyBag(), ...part });
export const total = (b: Bag): number => RESOURCES.reduce((n, r) => n + b[r], 0);
export const covers = (have: Bag, need: Bag): boolean => RESOURCES.every((r) => have[r] >= need[r]);

export function move(from: Bag, to: Bag, amount: Bag): void {
  for (const r of RESOURCES) {
    from[r] -= amount[r];
    to[r] += amount[r];
  }
}

/** Guards against malformed input coming from players. */
export function isBag(value: unknown): value is Bag {
  if (typeof value !== 'object' || value === null) return false;
  const keys = Object.keys(value);
  return (
    keys.length === RESOURCES.length &&
    RESOURCES.every((r) => {
      const n = (value as Record<string, unknown>)[r];
      return Number.isInteger(n) && (n as number) >= 0;
    })
  );
}

export const COSTS = {
  road: bag({ wood: 1, brick: 1 }),
  settlement: bag({ wood: 1, brick: 1, sheep: 1, wheat: 1 }),
  city: bag({ wheat: 2, ore: 3 }),
  devCard: bag({ sheep: 1, wheat: 1, ore: 1 }),
} as const;
