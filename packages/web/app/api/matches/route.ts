import { listMatches } from '../../../lib/matches.ts';

export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(await listMatches());
}
