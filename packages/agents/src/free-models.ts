/**
 * The only door to a model: nothing gets called unless every provider serving it
 * charges zero right now. Prices are read live, because free offers end.
 */
import { FatalPlayerError } from '@hexisla/players';

const API = 'https://ai-gateway.vercel.sh/v1/models';

/** Priced per use of a server tool. Agents never send tools, so it cannot be billed. */
const UNUSED_PRICES = new Set(['web_search', 'discount']);

export class PaidModelError extends FatalPlayerError {}

interface Endpoint {
  provider_name: string;
  pricing?: Record<string, unknown>;
}

const isZero = (value: unknown): boolean =>
  typeof value === 'object' && value !== null
    ? Object.values(value).every(isZero)
    : (typeof value === 'string' && value.trim() !== '') || typeof value === 'number'
      ? Number(value) === 0
      : false;

export function isFree(endpoints: Endpoint[]): boolean {
  return (
    endpoints.length > 0 &&
    endpoints.every(({ pricing }) => {
      if (!pricing || !('prompt' in pricing) || !('completion' in pricing)) return false;
      return Object.entries(pricing).every(([key, value]) => UNUSED_PRICES.has(key) || isZero(value));
    })
  );
}

/** Returns the providers to pin the request to, or throws if the model is not free. */
export async function assertFree(model: string): Promise<string[]> {
  const response = await fetch(`${API}/${model}/endpoints`, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new PaidModelError(`${model}: price could not be verified (HTTP ${response.status})`);
  const body = (await response.json()) as { data?: { endpoints?: Endpoint[] } };
  const endpoints = body.data?.endpoints ?? [];
  if (!isFree(endpoints)) throw new PaidModelError(`${model}: not free, refusing to call it`);
  return endpoints.map((e) => e.provider_name);
}

export async function listFreeModels(): Promise<string[]> {
  const response = await fetch(API, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`model list failed (HTTP ${response.status})`);
  const body = (await response.json()) as { data: { id: string; type: string; pricing?: Record<string, unknown> }[] };
  return body.data
    .filter((m) => m.type === 'language' && Number(m.pricing?.input) === 0 && Number(m.pricing?.output) === 0)
    .map((m) => m.id);
}
