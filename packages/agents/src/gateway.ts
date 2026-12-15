import { generateText } from 'ai';
import { PaidModelError, assertFree } from './free-models.ts';

export interface Completion {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

export interface CompletionRequest {
  model: string;
  system: string;
  prompt: string;
  signal?: AbortSignal;
}

export type Complete = (request: CompletionRequest) => Promise<Completion>;

/**
 * Free models reason at length by default and can run out of time or room before
 * answering, so effort is kept low, and off where 'low' is still too slow.
 */
const REASONING: Record<string, 'none' | 'low'> = { 'nvidia/nemotron-3.5-lightning-free': 'none' };

const verified = new Map<string, Promise<string[]>>();

export const complete: Complete = async ({ model, system, prompt, signal }) => {
  let providers = verified.get(model);
  if (!providers) {
    providers = assertFree(model);
    verified.set(model, providers);
    providers.catch(() => verified.delete(model));
  }
  const result = await generateText({
    model,
    system,
    prompt,
    abortSignal: signal,
    reasoning: REASONING[model] ?? 'low',
    maxOutputTokens: 16_000,
    // Retries are decided by the caller: each one counts against the free quota.
    maxRetries: 0,
    providerOptions: { gateway: { only: await providers } },
  });
  // Second line of defense: stop everything if the gateway reports any charge.
  const cost = Number((result.providerMetadata?.gateway as { cost?: string } | undefined)?.cost ?? 0);
  if (cost > 0) throw new PaidModelError(`${model}: the gateway charged ${cost}, stopping`);
  return {
    text: result.text,
    inputTokens: result.usage.inputTokens ?? 0,
    outputTokens: result.usage.outputTokens ?? 0,
  };
};
