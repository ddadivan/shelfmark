import type { LinkShareResponse } from '@shelfmark/contracts';
import type { LinkShareFailure } from './link-share-failure.type';

/** State of `LinkShareStore`: the share of the article the person is looking at. */
export interface LinkShareState {
  linkId: string | null;
  share: LinkShareResponse | null;
  loading: boolean;
  /** A change is on its way to the server. */
  busy: boolean;
  /** Stopping is under way: no change is sent, and a queued one is dropped. */
  stopping: boolean;
  failure: LinkShareFailure | null;
}
