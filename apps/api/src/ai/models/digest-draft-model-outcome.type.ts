/**
 * What a provider hands back for a Digest draft. `output` is the model's JSON, not yet trusted:
 * `parseDigestOutput` narrows it.
 */
export type DigestDraftModelOutcome =
  { type: 'output'; output: unknown } | { type: 'refusal' } | { type: 'error'; retryable: boolean };
