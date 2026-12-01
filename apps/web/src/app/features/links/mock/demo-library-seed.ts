import type { FolderResponse, LinkResponse, LinkSuggestion, PinRef } from '@shelfmark/contracts';
import {
  AI_JOB_STATUS,
  PIN_KIND,
  SUGGESTION_KIND,
  SUGGESTION_STATE,
  SUMMARY_SOURCE,
} from '@shelfmark/contracts';
import { MOCK_SESSION_STORAGE_KEY } from '../../../core/auth/models/mock-session-storage-key.const';
import { MS_PER_DAY } from '../../../core/models/ms-per-day.const';
import { MS_PER_HOUR } from '../../../core/models/ms-per-hour.const';
import { MOCK_LINKS_SCENARIO } from '../models/mock-links-scenario.const';
import { MOCK_LINKS_SCENARIO_KEY } from '../models/mock-links-scenario-key.const';
import type { MockRule } from '../../rules/mock/models/mock-rule.interface';
import { DEMO_FOLDER_KEY } from './models/demo-folder-key.const';
import type { DemoFolderKey } from './models/demo-folder-key.type';
import { DEMO_SEED_FOLDERS } from './models/demo-seed-folders.const';
import { DEMO_SEED_LINKS } from './models/demo-seed-links.const';

/** What the demo sandbox starts with: the folders, links and sidebar pins of the Main mockup. */
export interface DemoLibrarySeed {
  folders: FolderResponse[];
  links: LinkResponse[];
  pins: PinRef[];
  /** Domain rules (#398): one example, like the API's demo seed. */
  rules: MockRule[];
  /** Pending AI suggestions per link id (some Unsorted links), like the API's demo seed. */
  suggestions: Map<string, LinkSuggestion[]>;
}

const ID_PREFIX = '00000000-0000-4000-8000-';

/** Whether the mock session is the demo sandbox (`/demo`); specs and e2e sessions are not. */
export function isDemoMockSession(): boolean {
  try {
    const raw = globalThis.localStorage.getItem(MOCK_SESSION_STORAGE_KEY);
    const parsed: unknown = raw === null ? null : JSON.parse(raw);
    return (
      typeof parsed === 'object' &&
      parsed !== null &&
      'isDemo' in parsed &&
      (parsed as { isDemo: unknown }).isDemo === true
    );
  } catch {
    return false;
  }
}

/**
 * Whether this mock session starts from the mockup library: the demo sandbox, or any session
 * (an account or a guest) under the `showcase` scenario (`sm-mock-links-scenario`, #326).
 */
export function usesDemoLibrary(): boolean {
  return isDemoMockSession() || isShowcaseScenario();
}

/** Whether the mock `showcase` scenario is on in this tab (`sm-mock-links-scenario`, #326). */
export function isShowcaseScenario(): boolean {
  try {
    return (
      globalThis.sessionStorage.getItem(MOCK_LINKS_SCENARIO_KEY) === MOCK_LINKS_SCENARIO.Showcase
    );
  } catch {
    return false;
  }
}

/** The demo library, dated relative to `now`; `linkCount` is derived by the mock, so 0 here. */
export function buildDemoLibrarySeed(now: number = Date.now()): DemoLibrarySeed {
  const ids = new Map<DemoFolderKey, string>(
    DEMO_SEED_FOLDERS.map((folder, index) => [folder.key, `${ID_PREFIX}${folderSuffix(index)}`]),
  );
  const stamp = new Date(now - 60 * MS_PER_DAY).toISOString();
  const folders = DEMO_SEED_FOLDERS.map((folder): FolderResponse => {
    return {
      id: ids.get(folder.key) ?? '',
      parentId: folder.parent === null ? null : (ids.get(folder.parent) ?? null),
      name: folder.name,
      colour: folder.colour,
      icon: folder.icon,
      highlighted: folder.highlighted === true,
      description: null,
      coverLinkId: null,
      coverUrl: null,
      // Like the migration of #314: siblings start in name order.
      position: DEMO_SEED_FOLDERS.filter(
        (other) => other.parent === folder.parent && other.name.localeCompare(folder.name) < 0,
      ).length,
      pinned: folder.pinned === true,
      linkCount: 0,
      createdAt: stamp,
      updatedAt: stamp,
    };
  });
  const suggestions = new Map<string, LinkSuggestion[]>();
  const links = DEMO_SEED_LINKS.map((link, index): LinkResponse => {
    const created = new Date(now - link.daysAgo * MS_PER_DAY).toISOString();
    const id = `${ID_PREFIX}${String(2000 + index).padStart(12, '0')}`;
    const suggested = demoSuggestions(link.suggestFolder, link.suggestTags ?? [], ids, index);
    if (suggested.length > 0) {
      suggestions.set(id, suggested);
    }
    return {
      id,
      kind: link.kind,
      folderId: link.folder === null ? null : (ids.get(link.folder) ?? null),
      url: link.url,
      title: link.title,
      note: link.note ?? null,
      faviconUrl: null,
      imageUrl: null,
      isFavorite: link.favorite === true,
      pinnedInFolderAt: link.pinnedToTop === true ? created : null,
      pinned: link.pinned === true,
      lastOpenedAt:
        link.openedDaysAgo === null
          ? null
          : new Date(now - link.openedDaysAgo * MS_PER_DAY).toISOString(),
      remindAt:
        link.remindInHours === undefined
          ? null
          : new Date(now + link.remindInHours * MS_PER_HOUR).toISOString(),
      tags: [...link.tags],
      summary: link.summary ?? null,
      summarySource: link.summary === undefined ? null : SUMMARY_SOURCE.Ai,
      aiStatus: link.summary === undefined && suggested.length === 0 ? null : AI_JOB_STATUS.Done,
      savedVia: link.savedVia ?? null,
      highlights: null,
      createdAt: created,
      updatedAt: created,
    };
  });
  links.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // Pinned folders first, then pinned links, as in the mockup's sidebar.
  const pins = [
    ...folders
      .filter((folder) => folder.pinned)
      .map((folder): PinRef => ({ kind: PIN_KIND.Folder, id: folder.id })),
    ...links
      .filter((link) => link.pinned)
      .map((link): PinRef => ({ kind: PIN_KIND.Link, id: link.id })),
  ];
  // Like the API's seed.json: links from angular.dev go to Angular with the tag "angular".
  const rules: MockRule[] = [
    {
      id: `${ID_PREFIX}r00000000001`,
      domain: 'angular.dev',
      folderId: ids.get(DEMO_FOLDER_KEY.Angular) ?? null,
      tags: ['angular'],
      createdAt: stamp,
    },
  ];
  return { folders, links, pins, rules, suggestions };
}

/** The seeded suggestions of one link: its folder first, then its tags (a name not in the library is new). */
function demoSuggestions(
  folder: DemoFolderKey | undefined,
  tags: readonly string[],
  ids: ReadonlyMap<DemoFolderKey, string>,
  index: number,
): LinkSuggestion[] {
  const known = new Set(DEMO_SEED_LINKS.flatMap((link) => link.tags));
  const id = (n: number) => `${ID_PREFIX}s${String(index * 10 + n).padStart(11, '0')}`;
  const list: LinkSuggestion[] = [];
  const folderId = folder === undefined ? undefined : ids.get(folder);
  if (folderId !== undefined) {
    list.push({
      id: id(0),
      kind: SUGGESTION_KIND.Folder,
      state: SUGGESTION_STATE.Suggested,
      tagName: null,
      folderId,
    });
  }
  tags.forEach((name, n) =>
    list.push({
      id: id(n + 1),
      kind: known.has(name) ? SUGGESTION_KIND.Tag : SUGGESTION_KIND.NewTag,
      state: SUGGESTION_STATE.Suggested,
      tagName: name,
      folderId: null,
    }),
  );
  return list;
}

function folderSuffix(index: number): string {
  return `f${String(index + 1).padStart(11, '0')}`;
}
