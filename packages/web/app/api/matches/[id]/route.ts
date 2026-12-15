import { framesOf, readMatch } from '../../../../lib/matches.ts';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const from = Number(new URL(request.url).searchParams.get('from') ?? 0);
  const match = await readMatch(id);
  if (!match || !Number.isInteger(from) || from < 0) return Response.json({ error: 'not found' }, { status: 404 });
  try {
    return Response.json(framesOf(match, from));
  } catch {
    return Response.json({ error: 'this match was recorded with different rules' }, { status: 409 });
  }
}
