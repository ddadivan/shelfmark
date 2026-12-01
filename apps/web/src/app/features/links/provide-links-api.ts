import { inject, type Provider } from '@angular/core';
import {
  tabSyncedFoldersApi,
  tabSyncedLinksApi,
  tabSyncedTagsApi,
  tabSyncedPinsApi,
  tabSyncedRemindersApi,
  tabSyncedTrashApi,
} from '../../core/sync/tab-synced-apis';
import { TabSyncService } from '../../core/sync/tab-sync.service';
import { HttpExportApi } from '../export/http/http-export.api';
import { EXPORT_API } from '../export/models/export-api.const';
import { HttpUserSettingsApi } from '../settings/http/http-user-settings.api';
import { USER_SETTINGS_API } from '../settings/models/user-settings-api.const';
import { HttpMeStatsApi } from '../settings/http/http-me-stats.api';
import { ME_STATS_API } from '../settings/models/me-stats-api.const';
import { HttpPinsApi } from '../pins/http/http-pins.api';
import { PINS_API } from '../pins/models/pins-api.const';
import { HttpRemindersApi } from '../reminders/http/http-reminders.api';
import { REMINDERS_API } from '../reminders/models/reminders-api.const';
import { HttpTrashApi } from '../trash/http/http-trash.api';
import { TRASH_API } from '../trash/models/trash-api.const';
import { HttpSavedViewsApi } from '../views/http/http-saved-views.api';
import { SAVED_VIEWS_API } from '../views/models/saved-views-api.const';
import { HttpRulesApi } from '../rules/http/http-rules.api';
import { RULES_API } from '../rules/models/rules-api.const';
import { HttpFoldersApi } from './http/http-folders.api';
import { HttpLinksApi } from './http/http-links.api';
import { HttpTagsApi } from './http/http-tags.api';
import { FOLDERS_API } from './models/folders-api.const';
import { LINKS_API } from './models/links-api.const';
import { TAGS_API } from './models/tags-api.const';
import { HttpAiApi } from '../ai/http/http-ai.api';
import { AI_API } from '../ai/models/ai-api.const';
import { HttpMcpApi } from '../ai/connect/http/http-mcp.api';
import { MCP_API } from '../ai/connect/models/mcp-api.const';
import { HttpAskHistoryApi } from '../ai/http/http-ask-history.api';
import { ASK_HISTORY_API } from '../ai/models/ask-history-api.const';
import { HttpRediscoverApi } from '../rediscover/http/http-rediscover.api';
import { REDISCOVER_API } from '../rediscover/models/rediscover-api.const';
import { HttpCleanupApi } from '../cleanup/http/http-cleanup.api';
import { CLEANUP_API } from '../cleanup/models/cleanup-api.const';
import { HttpImportApi } from '../import/http/http-import.api';
import { IMPORT_API } from '../import/models/import-api.const';
import { HttpSharesApi } from '../sharing/http/http-shares.api';
import { SHARES_API } from '../sharing/models/shares-api.const';
import { HttpHighlightsLibraryApi } from '../highlights/http/http-highlights-library.api';
import { HIGHLIGHTS_LIBRARY_API } from '../highlights/models/highlights-library-api.const';
import { HttpHighlightsApi } from '../reader/highlights/http/http-highlights.api';
import { HIGHLIGHTS_API } from '../reader/highlights/models/highlights-api.const';
import { HttpArticleAskApi } from '../reader/ask/http/http-article-ask.api';
import { ARTICLE_ASK_API } from '../reader/ask/models/article-ask-api.const';
import { HttpDigestApi } from '../reader/digest/http/http-digest.api';
import { DIGEST_API } from '../reader/digest/models/digest-api.const';
import { HttpReaderApi } from '../reader/http/http-reader.api';
import { READER_API } from '../reader/models/reader-api.const';
import { HttpLinkShareApi } from '../reader/share/http/http-link-share.api';
import { LINK_SHARE_API } from '../reader/share/models/link-share-api.const';
import { HttpSharedHighlightsApi } from '../sharing/http/http-shared-highlights.api';
import { SHARED_HIGHLIGHTS_API } from '../sharing/models/shared-highlights-api.const';
import { HttpNotificationsApi } from '../notifications/http/http-notifications.api';
import { NOTIFICATIONS_API } from '../notifications/models/notifications-api.const';

/**
 * Registers the data seams of the links feature (`LINKS_API`, `FOLDERS_API`, `TAGS_API`) and
 * `EXPORT_API`, `TRASH_API`, `USER_SETTINGS_API`, `SAVED_VIEWS_API`, `RULES_API`, `SHARES_API`, `AI_API`, `ASK_HISTORY_API`, `MCP_API`, `REDISCOVER_API`, `CLEANUP_API`, `IMPORT_API`, `HIGHLIGHTS_API`, `HIGHLIGHTS_LIBRARY_API`, `LINK_SHARE_API` and `SHARED_HIGHLIGHTS_API` over the REST API. `EXPORT_API` is registered here, not in `app.config.ts`,
 * because this file is the single seam `fileReplacements` swaps: the `development` and `e2e`
 * builds replace it with `mock/provide-links-api.e2e.ts`, which provides `MockExportApi`
 * instead, so no export code needs its own build switch.
 */
export function provideLinksApi(): Provider[] {
  return [
    // Writes are also posted to the other tabs (tab sync, #268).
    {
      provide: LINKS_API,
      useFactory: () => tabSyncedLinksApi(inject(HttpLinksApi), inject(TabSyncService)),
    },
    {
      provide: FOLDERS_API,
      useFactory: () => tabSyncedFoldersApi(inject(HttpFoldersApi), inject(TabSyncService)),
    },
    {
      provide: TAGS_API,
      useFactory: () => tabSyncedTagsApi(inject(HttpTagsApi), inject(TabSyncService)),
    },
    { provide: EXPORT_API, useExisting: HttpExportApi },
    { provide: SHARES_API, useExisting: HttpSharesApi },
    {
      provide: PINS_API,
      useFactory: () => tabSyncedPinsApi(inject(HttpPinsApi), inject(TabSyncService)),
    },
    {
      provide: TRASH_API,
      useFactory: () => tabSyncedTrashApi(inject(HttpTrashApi), inject(TabSyncService)),
    },
    {
      provide: REMINDERS_API,
      useFactory: () => tabSyncedRemindersApi(inject(HttpRemindersApi), inject(TabSyncService)),
    },
    { provide: USER_SETTINGS_API, useExisting: HttpUserSettingsApi },
    { provide: ME_STATS_API, useExisting: HttpMeStatsApi },
    { provide: SAVED_VIEWS_API, useExisting: HttpSavedViewsApi },
    { provide: RULES_API, useExisting: HttpRulesApi },
    { provide: AI_API, useExisting: HttpAiApi },
    { provide: MCP_API, useExisting: HttpMcpApi },
    { provide: ASK_HISTORY_API, useExisting: HttpAskHistoryApi },
    { provide: REDISCOVER_API, useExisting: HttpRediscoverApi },
    { provide: CLEANUP_API, useExisting: HttpCleanupApi },
    { provide: IMPORT_API, useExisting: HttpImportApi },
    { provide: READER_API, useExisting: HttpReaderApi },
    { provide: HIGHLIGHTS_API, useExisting: HttpHighlightsApi },
    { provide: HIGHLIGHTS_LIBRARY_API, useExisting: HttpHighlightsLibraryApi },
    { provide: ARTICLE_ASK_API, useExisting: HttpArticleAskApi },
    { provide: DIGEST_API, useExisting: HttpDigestApi },
    { provide: LINK_SHARE_API, useExisting: HttpLinkShareApi },
    { provide: SHARED_HIGHLIGHTS_API, useExisting: HttpSharedHighlightsApi },
    { provide: NOTIFICATIONS_API, useExisting: HttpNotificationsApi },
  ];
}
