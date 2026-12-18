import {
  HttpErrorResponse,
  HttpResponse,
  type HttpInterceptorFn,
  type HttpRequest,
} from '@angular/common/http';
import {
  LINK_KIND,
  type CreateLinkRequest,
  type CreateLinksBatchRequest,
  type CreateLinksBatchResponse,
  type GetSessionResponse,
  type LinkLookupRequest,
  type LinkLookupResponse,
  type LinkResponse,
  type ListFoldersResponse,
  type ListRulesResponse,
  type ListTagsResponse,
} from '@shelfmark/contracts';
import { delay, of, switchMap, throwError, timer } from 'rxjs';
import { SHELFMARK_ORIGIN } from '../../config/shelfmark-origin.const';
import { SHELFMARK_ENDPOINT } from '../models/shelfmark-endpoint.const';
import { MOCK_DELAY_MS } from './models/mock-delay-ms.const';
import { MOCK_FOLDERS } from './models/mock-folders.const';

const DAY_MS = 86_400_000;

const SESSION: GetSessionResponse = {
  user: {
    id: 'mock-user',
    name: 'Mock User',
    email: 'mock@example.com',
    image: null,
    isDemo: false,
    demoExpiresAt: null,
    onboardingCompletedAt: '2026-11-01T09:00:00.000Z',
  },
  session: { expiresAt: new Date(Date.now() + DAY_MS).toISOString() },
};

const TAGS: ListTagsResponse = {
  items: ['design', 'reading', 'later'].map((name, i) => ({
    id: `mock-tag-${i}`,
    name,
    linkCount: 3 - i,
    createdAt: '2026-11-02T09:00:00.000Z',
    updatedAt: '2026-11-02T09:00:00.000Z',
  })),
};

/** The link a save or a lookup answers with: the page's own address, saved three days ago. */
function link(url: string, overrides: Partial<LinkResponse> = {}): LinkResponse {
  const stamp = new Date(Date.now() - 3 * DAY_MS).toISOString();
  return {
    id: 'mock-link',
    kind: LINK_KIND.Article,
    folderId: MOCK_FOLDERS[0]?.id ?? null,
    url,
    title: 'Designing calm interfaces',
    note: null,
    faviconUrl: null,
    imageUrl: null,
    isFavorite: false,
    pinnedInFolderAt: null,
    pinned: false,
    lastOpenedAt: null,
    remindAt: null,
    tags: ['reading'],
    summary: null,
    summarySource: null,
    aiStatus: null,
    savedVia: null,
    highlights: null,
    createdAt: stamp,
    updatedAt: stamp,
    ...overrides,
  };
}

function answer(req: HttpRequest<unknown>, path: string): unknown {
  switch (path) {
    case SHELFMARK_ENDPOINT.Session:
      return SESSION;
    case SHELFMARK_ENDPOINT.Folders:
      if (req.method === 'GET') {
        const folders: ListFoldersResponse = {
          items: MOCK_FOLDERS,
          counts: { all: 9, unsorted: 0, favorites: 0 },
        };
        return folders;
      }
      return undefined;
    case SHELFMARK_ENDPOINT.Tags:
      return TAGS;
    case SHELFMARK_ENDPOINT.Rules: {
      const rules: ListRulesResponse = { items: [] };
      return rules;
    }
    // Every page is "already saved", so the popup opens on the duplicate screen.
    case SHELFMARK_ENDPOINT.LinkLookup: {
      const found: LinkLookupResponse = { link: link((req.body as LinkLookupRequest).url) };
      return found;
    }
    case SHELFMARK_ENDPOINT.Links: {
      const body = req.body as CreateLinkRequest;
      return link(body.url, {
        id: 'mock-copy',
        folderId: body.folderId ?? null,
        title: body.title ?? new URL(body.url).hostname,
        tags: body.tags ?? [],
        createdAt: new Date().toISOString(),
      });
    }
    case SHELFMARK_ENDPOINT.LinksBatch: {
      const batch = req.body as CreateLinksBatchRequest;
      const saved: CreateLinksBatchResponse = {
        links: batch.items.map((item, i) =>
          link(item.url, {
            id: `mock-batch-${i}`,
            folderId: item.folderId ?? batch.folderId ?? null,
            title: item.title ?? item.url,
            tags: batch.tags ?? [],
          }),
        ),
        errors: [],
      };
      return saved;
    }
    default:
      return undefined;
  }
}

/**
 * The `mock` build only (no API, no sign-in): answers the popup's API calls from fixtures. Calls it
 * does not know (AI) answer 404, which the popup treats as "not available".
 */
export const mockApiInterceptor: HttpInterceptorFn = (req) => {
  const path = req.url.startsWith(SHELFMARK_ORIGIN)
    ? req.url.slice(SHELFMARK_ORIGIN.length)
    : req.url;
  const body = answer(req, path);
  if (body === undefined) {
    return timer(MOCK_DELAY_MS).pipe(
      switchMap(() => throwError(() => new HttpErrorResponse({ status: 404, url: req.url }))),
    );
  }
  return of(new HttpResponse({ status: 200, body, url: req.url })).pipe(delay(MOCK_DELAY_MS));
};
