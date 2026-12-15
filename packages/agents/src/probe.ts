/** One tiny call per free model: which ones answer, how fast, and in what format. */
import { listFreeModels } from './free-models.ts';
import { complete } from './gateway.ts';

process.loadEnvFile('.env');
const models = await listFreeModels();

await Promise.all(
  models.map(async (model) => {
    const started = Date.now();
    try {
      const r = await complete({
        model,
        system: 'Reply with a single JSON object and nothing else.',
        prompt: 'Options: "roll", "end". Answer as {"move": "<option>", "why": "<few words>"}. Choose roll.',
        signal: AbortSignal.timeout(60_000),
      });
      console.log(`OK   ${model} ${Date.now() - started}ms in=${r.inputTokens} out=${r.outputTokens} ${JSON.stringify(r.text.slice(0, 160))}`);
    } catch (error) {
      const e = error as Error & { statusCode?: number };
      console.log(`FAIL ${model} ${Date.now() - started}ms ${e.statusCode ?? ''} ${e.name}: ${e.message.slice(0, 220)}`);
    }
  }),
);
