import type { PublicDigest } from '@shelfmark/contracts';
import type { MockLinkShareItem } from './mock-link-share-item.interface';

/**
 * What the public page needs, copied at the last change of the share. The mock library is in
 * memory, so a guest in a fresh browser context cannot read the owner's highlights; this copy
 * stands in for the server's database. Live data wins where the same context still has it.
 */
export interface MockLinkShareSnapshot {
  title: string;
  url: string;
  host: string;
  minutes: number | null;
  items: MockLinkShareItem[];
  digest: PublicDigest | null;
}
