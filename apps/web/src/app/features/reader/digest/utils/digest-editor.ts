import {
  DIGEST_KIND,
  DIGEST_LIMIT,
  type DigestKind,
  type DigestSource,
  type LinkDigest,
  type PutLinkDigestRequest,
} from '@shelfmark/contracts';

/** The editor's fields, as `DigestState` holds them. */
export interface DigestEdit {
  kind: DigestKind;
  goal: string;
  points: readonly string[];
  quoteIds: readonly string[];
  source: DigestSource;
}

/** The goal as the API stores it: white space collapsed, trimmed, kept only for the `goal` kind. */
export function cleanGoal(kind: DigestKind, goal: string): string {
  return kind === DIGEST_KIND.Goal ? goal.replace(/\s+/gu, ' ').trim() : '';
}

/** The points as the API stores them: trimmed, blank ones dropped. */
export function cleanPoints(points: readonly string[]): string[] {
  return points.map((point) => point.trim()).filter((point) => point !== '');
}

function same(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

/**
 * Whether Save to card would store something new: the editor against what the server has (or, with
 * no stored Digest, any point at all). Blank points and a goal outside the `goal` kind do not count,
 * like the API.
 */
export function digestChanged(saved: LinkDigest | null, edit: DigestEdit): boolean {
  const points = cleanPoints(edit.points);
  if (saved === null) {
    return points.length > 0;
  }
  return (
    saved.kind !== edit.kind ||
    saved.goal !== cleanGoal(edit.kind, edit.goal) ||
    !same(saved.points, points) ||
    !same(saved.quoteIds, edit.quoteIds)
  );
}

/** The `PUT` body of the editor; at most `PointsMax` points of at most `PointMax` characters. */
export function digestRequest(edit: DigestEdit): PutLinkDigestRequest {
  return {
    kind: edit.kind,
    goal: cleanGoal(edit.kind, edit.goal).slice(0, DIGEST_LIMIT.GoalMax),
    points: cleanPoints(edit.points)
      .slice(0, DIGEST_LIMIT.PointsMax)
      .map((point) => point.slice(0, DIGEST_LIMIT.PointMax)),
    quoteIds: [...edit.quoteIds],
    source: edit.source,
  };
}
