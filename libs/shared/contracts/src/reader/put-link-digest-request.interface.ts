import type { DigestKind } from './digest-kind.type';
import type { DigestSource } from './digest-source.type';

/** `PUT /api/links/:id/digest` body (stores or replaces the Digest). */
export interface PutLinkDigestRequest {
  kind: DigestKind;
  goal: string;
  points: string[];
  quoteIds: string[];
  source: DigestSource;
}
