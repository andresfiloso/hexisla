import { start } from 'workflow/api';
import { listMatches } from '../../../../lib/matches.ts';
import { arenaWorkflow } from '../../../../workflows/arena.ts';

export const dynamic = 'force-dynamic';

/**
 * Starts one arena match. Vercel Cron calls it with `Authorization: Bearer $CRON_SECRET`.
 * `?seats=greedy,greedy,random&turns=12` tries it without spending model quota.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret ? request.headers.get('authorization') !== `Bearer ${secret}` : process.env.NODE_ENV === 'production') {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }

  const live = (await listMatches()).matches.find((m) => m.status === 'live');
  if (live) return Response.json({ skipped: 'a match is still live', id: live.id });

  const params = new URL(request.url).searchParams;
  const seats = params.get('seats')?.split(',');
  const turns = params.get('turns');
  const run = await start(arenaWorkflow, [{ seats, maxTurns: turns ? Number(turns) : undefined }]);
  return Response.json({ started: run.runId });
}
