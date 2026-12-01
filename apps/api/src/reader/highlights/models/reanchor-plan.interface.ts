import type { ReanchorUpdate } from './reanchor-update.interface';

/**
 * What re-anchoring the highlights of a link against a new copy would do (nothing is written yet):
 * the rows that change, the hash of the new canonical text, and whether a highlight that is
 * anchored now would lose its place (ADR 0063: then a version upgrade keeps the older copy).
 */
export interface ReanchorPlan {
  hash: string;
  updates: ReanchorUpdate[];
  wouldOrphan: boolean;
  anchored: number;
  orphaned: number;
}
