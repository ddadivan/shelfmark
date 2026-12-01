import { DIGEST_KIND, type DigestKind } from '@shelfmark/contracts';

/**
 * The translation key of a Digest's title: the kind's name; the goal kind reads "My goal" (its chip
 * "My goal…" ends in an ellipsis because it opens a field).
 */
export function digestTitleKey(kind: DigestKind): string {
  return kind === DIGEST_KIND.Goal ? 'digest.goal.title' : `digest.kind.${kind}`;
}
