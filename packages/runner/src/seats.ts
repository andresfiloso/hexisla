/** The free models that play by default. */
export const DEFAULT_SEATS = [
  'meta/muse-ember-1.1',
  'nvidia/nemotron-3.5-lightning-free',
  'reflection/beam-contributor',
  'subquadratic/subq-savant-1.4',
];

/** Fastest first. A backup may be a model already playing in another seat. */
export const BACKUPS = ['nvidia/nemotron-3.5-lightning-free', 'meta/muse-ember-1.1', 'reflection/beam-contributor'];
