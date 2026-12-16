import { RESOURCES, covers, total, type Action } from '@hexisla/engine';
import { FatalPlayerError, type DecisionRequest, type Player } from '@hexisla/players';
import { decodeOpen, encode, normalizeCode } from './codes.ts';
import { PaidModelError } from './free-models.ts';
import { complete as gatewayComplete, type Complete } from './gateway.ts';
import { SYSTEM, buildPrompt, canScore } from './prompt.ts';

export interface AgentLog {
  model: string;
  ms: number;
  inputTokens: number;
  outputTokens: number;
  /** The agent's own explanation. It can reveal its hand: do not show it to opponents. */
  why?: string;
  moves?: string[];
  error?: string;
}

/** What an agent remembers between decisions. Plain JSON, so a match can resume in another process. */
export interface AgentState {
  queue: string[];
  models: string[];
  failures: number;
  plan: string[];
  planTurn: number;
}

export interface AgentOptions {
  name: string;
  model: string;
  /** Used in order when the previous model keeps failing. */
  backups?: string[];
  complete?: Complete;
  onLog?: (log: AgentLog) => void;
  maxFailures?: number;
  /** Reject, without a model call, offers asking for cards the agent does not hold. */
  autoReject?: boolean;
  wait?: (ms: number) => Promise<void>;
  /** Picks up where a previous agent left off. */
  restore?: AgentState;
}

export interface Agent extends Player {
  /** Every model this seat has used. More than one means a substitution. */
  models: string[];
  state(): AgentState;
}

export function parseAnswer(text: string): { why?: string; moves: string[] } {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('the answer has no JSON object');
  const data = JSON.parse(text.slice(start, end + 1)) as { why?: unknown; moves?: unknown; move?: unknown };
  const raw = Array.isArray(data.moves) ? data.moves : [data.moves ?? data.move];
  const moves = raw.filter((m): m is string => typeof m === 'string').map(normalizeCode);
  if (moves.length === 0) throw new Error('"moves" must be a list of strings');
  return { why: typeof data.why === 'string' ? data.why.slice(0, 300) : undefined, moves };
}

/** The action a code stands for in this situation, or null. */
export function resolve(code: string, { legal, view }: DecisionRequest): Action | null {
  const listed = legal.find((a) => encode(a) === code);
  if (listed) return listed;
  // A trade written without its verb is unambiguous: the phase allows only one of the two.
  const verb = view.phase === 'tradeResponse' ? 'counter' : 'offer';
  const open = decodeOpen(/^(wood|brick|sheep|wheat|ore)\b.* for /.test(code) ? `${verb} ${code}` : code);
  if (!open || !('type' in open) || !legal.some((a) => a.type === open.type)) return null;
  const mine = view.hand!.resources;
  if (open.type === 'discard') {
    return covers(mine, open.resources) && total(open.resources) === view.pendingDiscards[0].count ? open : null;
  }
  if (open.type !== 'offerTrade' && open.type !== 'counterTrade') return null;
  const fair = total(open.give) > 0 && total(open.get) > 0 && RESOURCES.every((r) => !open.give[r] || !open.get[r]);
  return fair && covers(mine, open.give) ? open : null;
}

/** Why a move was refused, said so the model can fix it on the retry. */
function refusal(code: string, { legal, view }: DecisionRequest): string {
  const not = `"${code}" is not one of the options`;
  const trading = view.phase === 'main' || view.phase === 'tradeResponse';
  if (!trading || !(/^(offer|counter)\b/.test(code) || code.includes(' for '))) return `${not}: copy one exactly`;
  const verb = view.phase === 'main' ? 'offer' : 'counter';
  const open = decodeOpen(/^(offer|counter) /.test(code) ? code : `${verb} ${code}`);
  if (!open || (open.type !== 'offerTrade' && open.type !== 'counterTrade')) {
    return `${not}: write a trade as "${verb} wheat=2 for ore=1", where the number is how many cards`;
  }
  if (!legal.some((a) => a.type === open.type)) return `${not}: you cannot ${verb} a trade now`;
  if (!covers(view.hand!.resources, open.give)) return `${not}: you do not hold the cards you give`;
  return `${not}: both sides need cards, and not the same resource`;
}

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

export function createAgent(options: AgentOptions): Agent {
  const { name, complete = gatewayComplete, onLog, maxFailures = 3, wait = sleep, autoReject = true } = options;
  const { restore } = options;
  const queue = restore ? [...restore.queue] : [options.model, ...(options.backups ?? [])];
  const models = restore ? [...restore.models] : [queue[0]];
  let failures = restore?.failures ?? 0;
  let plan: string[] = restore ? [...restore.plan] : [];
  let planTurn = restore?.planTurn ?? -1;

  function fail(): void {
    if (++failures < maxFailures) return;
    queue.shift();
    failures = 0;
    if (queue.length === 0) throw new FatalPlayerError(`${name}: every model failed`);
    models.push(queue[0]);
  }

  async function decide(request: DecisionRequest): Promise<Action> {
    const { view, legal, signal, report } = request;
    const cannotAccept =
      view.phase === 'tradeResponse' && view.viewer !== view.current && !legal.some((x) => x.type === 'acceptTrade');
    if (autoReject && cannotAccept) {
      report?.({ origin: 'auto' });
      return { type: 'rejectTrade' };
    }
    const planned = view.phase === 'main' || view.phase === 'roadworks';
    if (planned && !request.error && view.turn === planTurn && view.current === view.viewer && plan.length > 0) {
      const next = resolve(plan.shift()!, request);
      // A build that only became possible now could not be in the plan: ask again before ending the turn.
      if (next && !(next.type === 'endTurn' && canScore(view, legal))) {
        report?.({ origin: 'plan', model: queue[0] });
        return next;
      }
    }
    plan = [];
    if (queue.length === 0) throw new FatalPlayerError(`${name}: every model failed`);

    const model = queue[0];
    const started = Date.now();
    const log: AgentLog = { model, ms: 0, inputTokens: 0, outputTokens: 0 };
    try {
      const prompt = buildPrompt(view, legal, request.error);
      let reply;
      for (let attempt = 0; ; attempt++) {
        try {
          reply = await complete({ model, system: SYSTEM, prompt, signal });
          break;
        } catch (error) {
          // Rate limits pass with a pause; anything else is a failure.
          if ((error as { statusCode?: number }).statusCode !== 429 || attempt >= 2 || signal?.aborted) throw error;
          await wait(5_000 * 3 ** attempt);
        }
      }
      log.inputTokens = reply.inputTokens;
      log.outputTokens = reply.outputTokens;
      const answer = parseAnswer(reply.text);
      log.why = answer.why;
      log.moves = answer.moves;
      const action = resolve(answer.moves[0], request);
      if (!action) throw new Error(refusal(answer.moves[0], request));
      plan = answer.moves.slice(1);
      planTurn = view.turn;
      failures = 0;
      report?.({ origin: 'model', model, why: answer.why });
      return action;
    } catch (error) {
      const e = error as Error & { statusCode?: number };
      log.error = e.message.slice(0, 200);
      if (e instanceof PaidModelError) throw e;
      if (e.statusCode === 402) throw new FatalPlayerError(`${model}: payment required, stopping`);
      fail();
      throw e;
    } finally {
      log.ms = Date.now() - started;
      onLog?.(log);
    }
  }

  const state = (): AgentState => ({ queue: [...queue], models: [...models], failures, plan: [...plan], planTurn });
  return { name, kind: 'agent', models, decide, state };
}
