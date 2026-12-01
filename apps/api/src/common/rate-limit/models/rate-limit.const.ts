import type { RateLimitPreset } from './rate-limit-preset.interface';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/**
 * Named limits per client IP (PROJECT.md 5.8, 6). `Default` applies to every route; the others are
 * stricter overrides applied with `@RateLimit(RATE_LIMIT.X)` on the route that needs them. `Auth`
 * is applied to the sign-in, callback and sign-out routes by `authRateLimitMiddleware`, because
 * Better Auth is mounted outside Nest's router. The limits of routes that do not exist yet
 * (`AddLink`, `Preview` #72, `Demo` #67, `Export` #107) are ready here so those issues only
 * decorate their handler. `DeleteAccount` guards `DELETE /api/me` (irreversible, so strict).
 * `Share` limits the owner's enable / reset of a public link (#276). `PublicCollection` is the
 * anonymous collection page (strict: it is a capability lookup anyone can try);
 * `PublicCollectionImage` its images (a page shows up to 50 cards with two images each; they are
 * `private, no-cache`, so every page view revalidates each image with its ETag, a 304 that still
 * counts against the limit).
 * `AddLinksBatch` (`POST /api/links/batch`, up to 100 links each) is stricter than `AddLink`;
 * `DeleteLinksBatch` guards `POST /api/links/batch/delete` (bulk move to Trash, #267, and the
 * Undo of a paste, #265).
 */
export const RATE_LIMIT = {
  Default: { limit: 120, ttl: MINUTE_MS },
  Auth: { limit: 20, ttl: MINUTE_MS },
  AddLink: { limit: 30, ttl: MINUTE_MS },
  AddLinksBatch: { limit: 5, ttl: MINUTE_MS },
  DeleteLinksBatch: { limit: 10, ttl: MINUTE_MS },
  // Bulk move / tags / favorite (#267): up to 100 links per call, one transaction each.
  UpdateLinksBatch: { limit: 30, ttl: MINUTE_MS },
  Preview: { limit: 20, ttl: MINUTE_MS },
  // Link preview frame check (#553): one header-only request per host and week, but one call each
  // time a preview opens, so generous for people and tight against scripts.
  LinkFrameCheck: { limit: 60, ttl: MINUTE_MS },
  Demo: { limit: 5, ttl: HOUR_MS },
  Export: { limit: 5, ttl: MINUTE_MS },
  Feedback: { limit: 10, ttl: MINUTE_MS },
  // Rating prompt view counter: one call per display of the prompt, so a small preset.
  RatingPromptView: { limit: 10, ttl: MINUTE_MS },
  Admin: { limit: 60, ttl: MINUTE_MS },
  DeleteAccount: { limit: 5, ttl: MINUTE_MS },
  Share: { limit: 20, ttl: MINUTE_MS },
  PublicCollection: { limit: 30, ttl: MINUTE_MS },
  PublicCollectionImage: { limit: 240, ttl: MINUTE_MS },
  // Irreversible Trash writes: delete forever and empty.
  TrashDelete: { limit: 10, ttl: MINUTE_MS },
  // Saved view writes (create, rename, delete, reorder): generous for menus, tight against scripts.
  ViewWrite: { limit: 30, ttl: MINUTE_MS },
  // Reminder writes (#275: set, change, clear, snooze, bulk): generous for menus and snoozes.
  ReminderWrite: { limit: 60, ttl: MINUTE_MS },
  // Settings › Notifications writes (Shelf 12-notify): settings, add and remove a device.
  NotificationWrite: { limit: 30, ttl: MINUTE_MS },
  // "Send a test": one push per device of the account, each an outbound request.
  NotificationTest: { limit: 5, ttl: MINUTE_MS },
  // Domain rule writes (#398, create, edit, delete): like the saved views.
  RuleWrite: { limit: 30, ttl: MINUTE_MS },
  // AI (#389–#391, docs/ai/IMPLEMENTATION-AI-1.md 4): settings and suggestion writes, draft jobs from
  // Add link, summary rewrites (each one a model call), backfill start / stop, the catch-up tick
  // (every 15 s while jobs are pending) and the irreversible "Delete AI data".
  AiWrite: { limit: 60, ttl: MINUTE_MS },
  AiDraft: { limit: 30, ttl: MINUTE_MS },
  AiRewrite: { limit: 10, ttl: MINUTE_MS },
  AiBackfill: { limit: 20, ttl: MINUTE_MS },
  AiTick: { limit: 10, ttl: MINUTE_MS },
  AiDeleteData: { limit: 5, ttl: MINUTE_MS },
  // AI-2 (#390): Tidy apply and its Undo, up to 100 links per call in one transaction.
  AiTidy: { limit: 20, ttl: MINUTE_MS },
  // AI-3 search by meaning: one call per settled query in the search dialog (debounced by the web).
  AiSearch: { limit: 60, ttl: MINUTE_MS },
  // AI-3 related links: one stored-vector lookup per opened link (Show related, the link page).
  AiRelated: { limit: 60, ttl: MINUTE_MS },
  // Tidy list and count (each a bounded scan of Unsorted): the page, the Unsorted button and its
  // refresh after jobs finish.
  AiTidyRead: { limit: 60, ttl: MINUTE_MS },
  // AI-4 Ask your shelf: each one a streamed model answer (the question limits apply on top).
  AiAsk: { limit: 10, ttl: MINUTE_MS },
  // A saved view from a phrase (#535): one short model call each (the Ask question limits apply on top).
  AiViewDraft: { limit: 10, ttl: MINUTE_MS },
  // Ask history (ADR 0055 amendment): the conversation list and one conversation (cheap reads), and
  // Delete / Clear all.
  AskHistoryRead: { limit: 60, ttl: MINUTE_MS },
  AskHistoryWrite: { limit: 20, ttl: MINUTE_MS },
  // Reader text of a link: a stored result is a cheap read, a cold one fetches the page through the
  // SSRF-safe fetcher, so tighter than the default.
  ReaderArticle: { limit: 30, ttl: MINUTE_MS },
  // Reading progress writes: one per 5 % of scrolling in Reader.
  ReaderProgressWrite: { limit: 60, ttl: MINUTE_MS },
  // Rediscover dismiss and "Not interested".
  RediscoverWrite: { limit: 30, ttl: MINUTE_MS },
  // Rule offer check (AI-2): read-only, asked after each filing by the user.
  RuleOffer: { limit: 60, ttl: MINUTE_MS },
  // The MCP server (#395, ADR 0054), per client IP before the token guard; each token also has a
  // daily cap in Postgres (MCP_LIMIT.CallsPerTokenPerDay).
  Mcp: { limit: 120, ttl: MINUTE_MS },
  // Personal MCP token create and revoke (#395, ADR 0054): a person creates a handful, ever.
  McpTokenWrite: { limit: 10, ttl: MINUTE_MS },
  // AI-5 library clean-up: a run (rule checks in the request, AI checks deferred) and the card
  // dismissal; apply and its Undo (up to 100 groups and 20 merges in one transaction).
  CleanupRun: { limit: 6, ttl: MINUTE_MS },
  CleanupApply: { limit: 10, ttl: MINUTE_MS },
  // Import of a bookmark file (#387, ADR 0056): start (folders in one transaction) and Undo are rare
  // and heavy; the duplicate check is read-only, one call per 500 URLs; batches come one after
  // another from the browser (100 links each, 10,000 links = 100 calls, so 120 a minute is enough).
  ImportStart: { limit: 10, ttl: MINUTE_MS },
  ImportCheck: { limit: 60, ttl: MINUTE_MS },
  ImportBatch: { limit: 120, ttl: MINUTE_MS },
  ImportUndo: { limit: 10, ttl: MINUTE_MS },
  // AI groups by topic (ADR 0056 decision 10): an embedding pass and a model call each; once per file.
  // Also the limit of the `DELETE` that releases the units again.
  ImportGroups: { limit: 10, ttl: HOUR_MS },
  // Highlights and shares (ADR 0063): writes (create, note, remove) are one per selection, reads
  // (lists, search, summary, revisit) one per page or settled query; the owner's share write, the
  // anonymous page (strict, a capability lookup) and its favicon, the recipient's "Save to my shelf".
  HighlightWrite: { limit: 60, ttl: MINUTE_MS },
  HighlightRead: { limit: 60, ttl: MINUTE_MS },
  LinkShareWrite: { limit: 20, ttl: MINUTE_MS },
  PublicHighlights: { limit: 30, ttl: MINUTE_MS },
  PublicHighlightsFavicon: { limit: 120, ttl: MINUTE_MS },
  SharedSave: { limit: 10, ttl: MINUTE_MS },
  // Digest save and delete (cheap writes), the AI draft (one model call each), Ask about an article
  // (a streamed model answer).
  DigestWrite: { limit: 30, ttl: MINUTE_MS },
  DigestDraft: { limit: 10, ttl: MINUTE_MS },
  ArticleAsk: { limit: 10, ttl: MINUTE_MS },
} as const satisfies Record<string, RateLimitPreset>;
