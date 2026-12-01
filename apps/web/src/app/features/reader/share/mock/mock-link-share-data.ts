import { DOCUMENT } from '@angular/common';
import { inject, Service } from '@angular/core';
import { MOCK_LINK_SHARES_STORAGE_KEY } from './models/mock-link-shares-storage-key.const';
import type { MockLinkShareRecord } from './models/mock-link-share-record.interface';

function isRecord(value: unknown): value is MockLinkShareRecord {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<Record<keyof MockLinkShareRecord, unknown>>;
  return (
    typeof candidate.token === 'string' &&
    typeof candidate.linkId === 'string' &&
    typeof candidate.ownerId === 'string' &&
    Array.isArray(candidate.highlightIds) &&
    typeof candidate.showNotes === 'boolean' &&
    typeof candidate.showName === 'boolean' &&
    typeof candidate.showDigest === 'boolean' &&
    typeof candidate.snapshot === 'object' &&
    candidate.snapshot !== null
  );
}

/**
 * MOCK (Shelf): the article shares behind `MockLinkShareApi` (owner) and `MockSharedHighlightsApi`
 * (public page), kept in `localStorage` so a reload and a second browser context see them.
 */
@Service()
export class MockLinkShareData {
  private readonly storage = inject(DOCUMENT).defaultView?.localStorage ?? null;

  records(): MockLinkShareRecord[] {
    try {
      const parsed: unknown = JSON.parse(
        this.storage?.getItem(MOCK_LINK_SHARES_STORAGE_KEY) ?? '[]',
      );
      return Array.isArray(parsed) ? parsed.filter(isRecord) : [];
    } catch {
      return [];
    }
  }

  byLink(linkId: string): MockLinkShareRecord | undefined {
    return this.records().find((record) => record.linkId === linkId);
  }

  byToken(token: string): MockLinkShareRecord | undefined {
    return this.records().find((record) => record.token === token);
  }

  save(records: readonly MockLinkShareRecord[]): void {
    this.storage?.setItem(MOCK_LINK_SHARES_STORAGE_KEY, JSON.stringify(records));
  }
}
