import { abortMatch, createMatch, playChunk, type ArenaInput } from './arena-steps.ts';

/** Safety net: at about a minute a chunk, this is many hours of play. */
const MAX_CHUNKS = 600;

export async function arenaWorkflow(input: ArenaInput = {}) {
  'use workflow';
  const { id } = await createMatch(input);
  for (let chunk = 0; chunk < MAX_CHUNKS; chunk++) {
    const result = await playChunk(id);
    if (result.done) return { id, ...result };
  }
  await abortMatch(id, 'chunk limit reached');
  return { id, done: true, aborted: 'chunk limit reached' };
}
