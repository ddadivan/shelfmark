import type { DigestKind, DigestSource, LinkDigest } from '@shelfmark/contracts';
import type { DigestLoadState } from './digest-load-state.type';
import type { DigestNotice } from './digest-notice.type';

/** The Digest tab: the stored Digest of the link and the editor over it. */
export interface DigestState {
  /** The link the Digest belongs to; `null` when no article is open. */
  linkId: string | null;
  load: DigestLoadState;
  /** What the server has, `null` for none. */
  saved: LinkDigest | null;
  /** The editor: what Save to card would store. */
  kind: DigestKind;
  goal: string;
  /** One entry per point, blank ones included while they are being typed. */
  points: string[];
  /** Ids of the highlights quoted (ticked), in the order they were ticked. */
  quoteIds: string[];
  source: DigestSource;
  drafting: boolean;
  saving: boolean;
  /** What the last draft said when it did not produce points. */
  notice: DigestNotice | null;
}
