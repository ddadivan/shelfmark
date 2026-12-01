import type { MockLinkShareSnapshot } from './mock-link-share-snapshot.interface';

/** One article share of the mock API, as stored in `localStorage`. */
export interface MockLinkShareRecord {
  token: string;
  linkId: string;
  ownerId: string;
  /** The owner's first name (empty when none), shown while `showName` is on. */
  ownerName: string;
  highlightIds: string[];
  showNotes: boolean;
  showName: boolean;
  showDigest: boolean;
  updatedAt: string;
  snapshot: MockLinkShareSnapshot;
}
