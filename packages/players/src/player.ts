import type { Action, PlayerView } from '@hexisla/engine';

export type PlayerKind = 'human' | 'agent' | 'bot';

/** How a decision was reached. Training data must tell these apart. */
export interface DecisionMeta {
  /** `model`: a model call. `plan`: queued by an earlier call. `auto`: rule applied without asking. */
  origin: 'model' | 'plan' | 'auto' | 'code' | 'human';
  model?: string;
  why?: string;
}

export interface DecisionRequest {
  view: PlayerView;
  legal: Action[];
  /** Why the previous answer was rejected, on a retry. */
  error?: string;
  signal?: AbortSignal;
  report?: (meta: DecisionMeta) => void;
}

/** Humans, agents and bots all sit at the table through this interface. */
export interface Player {
  name: string;
  kind: PlayerKind;
  decide(request: DecisionRequest): Action | Promise<Action>;
}

/** An error that must stop the match, such as a model that would cost money. */
export class FatalPlayerError extends Error {}
