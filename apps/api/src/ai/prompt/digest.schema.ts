/**
 * JSON schema of a Digest draft (structured output): the points only. `parseDigestOutput` narrows
 * the answer (count, length, text); the schema shapes it, the validator decides what is trusted.
 */
export const DIGEST_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    points: { type: 'array', items: { type: 'string' } },
  },
  required: ['points'],
  additionalProperties: false,
} as const;
