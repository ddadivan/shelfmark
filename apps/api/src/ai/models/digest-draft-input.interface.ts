import type { DigestKind } from '@shelfmark/contracts';

/**
 * One Digest draft request (ADR 0063 section 3), provider-neutral: the kind, the reader's goal
 * (untrusted text) and the stored copy as numbered blocks. Never an id, a URL or a note.
 */
export interface DigestDraftInput {
  kind: DigestKind;
  /** `''` unless `kind` is `goal`. */
  goal: string;
  /** The copy as `¶N` lines, capped at `ARTICLE_ASK_LIMIT.ContextCharsMax`. */
  article: string;
}
