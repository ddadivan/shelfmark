# 0063. Highlights: text-quote anchors on the saved copy, notes, shared highlights and received copies

- Status: Proposed
- Date: 2026-12-01
- Source: issue #539 (Reader); author decisions of Dec 1, 2026 (Reader next boards, stickies in the design canvas); `docs/PROJECT.md` 5.8, 6.1, 6.2; builds on [0029](0029-global-session-guard-and-isolation-harness.md), [0031](0031-rate-limiting-and-request-interceptors.md), [0040](0040-public-collections-capability-token.md), [0047](0047-ai-provider-models-and-cost.md), [0049](0049-ai-job-runner-on-vercel.md), [0052](0052-ask-your-shelf-streaming.md), [0054](0054-mcp-server-personal-tokens.md), [0055](0055-ask-chat-with-tools.md), [0056](0056-import-pipeline.md). Plan: `docs/design-next/shelf/implementation-plan.md`, section "Reader next (plan, ADR 0063)".

## Context

Reader shows a stored copy of a page as typed blocks (`link_reader_articles.article`, jsonb `ReaderArticle`, `READER_ARTICLE_VERSION` 2; text only, never HTML). The approved "Reader next" design adds: select text → Highlight / Note / Ask / Copy; one sage highlight colour; a note per highlight; a Notebook panel (Highlights · Digest · Ask); highlights on cards, in search ("In your highlights", "Has highlights"), on a Highlights page, in Revisit, in Ask your shelf and in MCP; a public share link per article with picked passages; a recipient who saves gets the link and the sender's highlights read-only, labelled "from <name>".

Constraints from the code as it is:

- Blocks carry **no ids**. The copy can be **extracted again**: a stored version 1 article is re-extracted when the page can be fetched, a URL change (`PATCH /api/links/:id` with a new page) deletes the copy, and later extractor changes will raise `READER_ARTICLE_VERSION` again. Block indexes and character offsets therefore change; a highlight must survive that or fail honestly.
- Highlights are the person's own data: they go into the account JSON export, cascade with the link and the account, and are never shown to anyone else except through an explicit share.
- PROJECT.md 5.8: user data filtered by the session `userId`, foreign = 404, DTO validation, no `innerHTML`, rate limits, public routes only through `PUBLIC_ROUTES` with a justification, `noindex` on public pages.

## Decision

### 1. Anchor: a text-quote selector with a position hint over a canonical article text

- **Canonical text.** A pure function in contracts, `readerArticleText(article)`, turns an article into a list of text segments in reading order, one per text leaf: heading, paragraph, quote, note, each list item (nested items after their parent), each table cell, code, image caption. Each segment knows its `blockIndex` (top-level block, 0-based) and its offset in the joined text; segments are joined with `"\n"`. The web renders from the same function, so a selection maps to offsets in exactly this text. It never includes URLs, `imageUrl` or `alt`.
- **Stored selector** (W3C Web Annotation model, TextQuoteSelector + TextPositionSelector): `text` (the exact passage, 1 to `HIGHLIGHT_LIMIT.TextMax` = 2,000 characters), `prefix` and `suffix` (up to 32 characters each before and after, computed **by the server** from its own copy), `startOffset` / `endOffset` (position hint), `textHash` (SHA-256 of the canonical text the hint refers to) and `anchored` (boolean). A highlight may cross blocks (a selection over two paragraphs is one highlight).
- **Create.** The client sends `{ startOffset, endOffset, text, note? }`. The server loads the user's stored copy, rebuilds the canonical text and accepts only when `canonical.slice(start, end) === text` (else 409 `HighlightStale`: the copy changed under the reader; the web reloads the article). It refuses a range that overlaps an existing own highlight of the link (409 `HighlightOverlap`; the toolbar offers Edit note / Remove on an existing mark instead). No copy stored = 409 `HighlightNoCopy`.
- **Resolve** (`resolveHighlightAnchor(text, selector)`, contracts, pure, shared by web and api):
  1. `textHash` equals the current hash → the stored offsets are used as they are.
  2. Else every exact occurrence of `text` in the canonical text is a candidate; the best one has the longest matching prefix + suffix, ties broken by the distance to the old `startOffset`.
  3. Else the same search on a normalised form (Unicode NFC, whitespace runs collapsed, typographic quotes and dashes folded, case kept) mapped back to original offsets.
  4. Else **orphaned**. No fuzzy (edit-distance) matching: on a page that changed meaning ("content drift") a fuzzy hit would mark the wrong words; an honest "not in this copy" is better.
- **Who re-anchors.** The server, whenever it writes a new copy: `ReaderArticleService` re-anchors the link's highlights in the same transaction that stores the article (lock the highlight rows of the link `FOR UPDATE`, write new offsets, hash and `anchored`). The read path never re-anchors; the web trusts the stored offsets and only verifies `slice === text` before painting (a mismatch, e.g. in the mock, falls back to the client-side resolver for display only).
- **Protecting the copy.** A *version upgrade* re-extraction (same URL) of a link that has highlights replaces the stored copy only if every highlight that is anchored now still anchors in the new copy; otherwise the older copy stays (read upgraded, as today when a fetch fails) and the highlights stay anchored. This also keeps a dead page's "domain for sale" text from replacing a good copy under the person's highlights (DeadLink board, #397). A *URL change* is the person's own act: the copy is deleted as today, the highlights stay and are re-anchored against the next copy, orphaned if they do not match.
- **Orphaned highlights** are kept, never deleted by the system: listed at the end of the Notebook under "Not in the current copy" with their text and note, Copy and Remove work, no mark in the text. Cards, search, the Highlights page, Revisit, Ask, MCP and shares use the stored `text`, so they keep working. "Paragraph N" / "¶N" labels are `blockIndex + 1` of the start segment, derived on read; an orphaned highlight has none.

### 2. Notes

A note is plain text on the highlight (`note`, up to `HIGHLIGHT_LIMIT.NoteMax` = 2,000, trimmed, blank = `null`, control characters refused). "Note" in the selection toolbar creates the highlight with a note. No separate note entity, no Markdown.

### 3. Tables

- `highlights`: `id` (uuid 7), `user_id`, `link_id`, `text`, `prefix`, `suffix`, `start_offset`, `end_offset`, `text_hash` (`char(64)`), `anchored`, `note`, `origin` (`own` | `received`, `HIGHLIGHT_ORIGIN`), `from_name` (`varchar(50)`, only for `received`; `NULL` = the sender hid their name), `created_at`, `updated_at`. Composite FK `(link_id, user_id) → links(id, user_id)` with cascade; `UNIQUE (id, user_id, link_id, origin)` (the target of share picks); a partial unique index on `(user_id, link_id, md5(text)) WHERE origin = 'received'` (a share saved twice adds nothing, also under concurrency); indexes `(user_id, link_id, start_offset)`, `(user_id, created_at desc, id)`; trigram GIN on `text` and `note`; CHECKs on lengths, offsets (`0 <= start < end`), `origin` and "`from_name` only when received". Caps: `HIGHLIGHT_LIMIT.PerLinkMax` 300 and `PerUserMax` 20,000, counted under a per-user advisory lock `highlights:<userId>` (never taken with another lock).
- `link_shares`: `id`, `user_id`, `link_id` (unique: **one share per article**), `token` (`varchar(22)`, unique, CHECK `^[A-Za-z0-9_-]{22}$`), `show_notes` (default `true`), `show_name` (default `true`), `show_digest` (default `false`), `created_at`, `updated_at`; composite FK to the link with cascade; `UNIQUE (id, user_id, link_id)`.
- `link_share_highlights`: `(share_id, highlight_id)` primary key, `user_id`, `link_id`, `origin` (CHECK `= 'own'`); composite FKs `(share_id, user_id, link_id) → link_shares` and `(highlight_id, user_id, link_id, origin) → highlights` with cascade, so the database itself only lets a share pick the owner's **own** highlights **of the same link**, and a removed highlight leaves the share at once.
- `link_digests` (Digest tab): `link_id` (PK), `user_id`, `kind` (`DIGEST_KIND`), `goal`, `points` (jsonb string array; CHECKs: an array of at most 12 items, each a string of at most 500 characters), `quote_ids` (uuid array, filtered on read against the user's live highlights of the link, no FK), `source` (`ai` | `user`), `updated_at`; composite FK to the link with cascade.

### 4. Share links

- **Owner routes** (session, `CsrfGuard`, `userId` from the session, foreign or missing link 404): `GET /api/links/:id/share` (state; `enabled: false` when none), `PUT /api/links/:id/share` `{ highlightIds, showNotes, showName, showDigest }` (creates the row with a new token or updates the same row: the token never changes while the share lives; every id must be an **own** highlight (`origin = own`) of that link, else 404; at least one id), `DELETE /api/links/:id/share` (204, idempotent: the row goes, the token can never come back). 403 for demo users; at most `LINK_SHARE_LIMIT.PerUserMax` (100) shares; `RATE_LIMIT.LinkShareWrite`. Token: `generateShareToken` (ADR 0040: 128 bits, stored as is so the owner can copy it again, never logged).
- **Public route** `GET /api/public/highlights/:token` (`@AllowAnonymous()`, a `PUBLIC_ROUTES` entry, `RATE_LIMIT.PublicHighlights` per IP; shape check before any query; one indexed lookup; `X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store` set before the service runs). It answers only: `sharedBy` (the owner's `firstName()` read live, only while `show_name`; else `null`), `updatedAt`, the link's `title`, `url` (the original, as saved), `host`, reading minutes when a copy exists, `faviconPath` (`/api/public/highlights/:token/favicon`, the captured copy, ADR 0027 headers plus noindex), the picked passages in reading order (`text`, and `note` only while `show_notes`), and `digest` (`kind`, `goal`, `points`; the ticked quotes are already among the passages) only while `show_digest` and the link has a digest, else `null`. **Never** the article copy, block text around a passage, ids of the link, user or highlights, tags, folder, the email or other highlights. A missing, malformed or revoked token, a trashed link and a share with no live picked highlight are the same 404. The web page `/s/:token` sits outside the shell, sets `<meta name="robots" content="noindex">`; `vercel.json` adds `X-Robots-Tag` for `/s/*` like `/c/*`.
- **Save to my shelf** `POST /api/shared-highlights/:token/save` (session route, not public; `RATE_LIMIT.SharedSave`): runs the normal save path (section 6 of the plan, source `shared`: Unsorted, rules' tags, AI per the recipient's settings, link cap, duplicate check). When the recipient already has the URL, nothing new is created and the copies attach to the existing link. Copies are **snapshots**: new `highlights` rows of the recipient with `origin = received`, `from_name` = the sender's first name at save time (or `NULL` when `show_name` is off), the sender's note only when `show_notes`, the selector fields as sent (the recipient's own copy anchors them later through the same resolver). Received rows are read-only (`PATCH` and note edits 404 on them; Remove works); they never appear in the recipient's share dialog. Saving the same share again adds nothing (dedupe on link + `text`). Revoking the share later does not reach into the recipient's library: what was saved is theirs, as with any copied text. A guest is sent through sign-in with the token kept in `sessionStorage` and the save runs once after sign-in.

### 5. Search, Ask and MCP

- **Full text:** word search over `highlights.text` and `note` with escaped `ILIKE` on the trigram indexes (the same rules as `buildLinkWhere`), always on the session user's highlights of live links. `GET /api/highlights?q=` feeds "In your highlights" and the Highlights page; `GET /api/links?hasHighlights=true` and the saved view query `hasHighlights` feed the filter.
- **No highlight embeddings now.** Search by meaning stays on links (ADR 0052); highlight text is not added to the link vector (that would make every highlight write re-embed and spend `embeds`). Revisit when "what did I mark about…" misses by meaning in practice.
- **Ask your shelf** gets a read-only tool `search_highlights` (words, optional link ref, `limit`), described as the first tool for "what did I mark / note about"; results go through refs (never ids) with `<` escaped; highlight notes are sent only with "Include my notes", like link notes. A new activity step "Looked through your highlights".
- **Ask about this article** (`POST /api/links/:id/ask`, SSE, the second `@LongRunning` route): the session user's stored copy only (409 without one; no fetch in the request), blocks numbered `¶N` in a delimited untrusted block (capped at `ARTICLE_ASK_LIMIT.ContextCharsMax`), an optional selected quote, client-held turns (at most 10, each answer at most `ARTICLE_ASK_LIMIT.AnswerMax`, all turns at most `HistoryCharsMax`; untrusted data inside the delimited block), citations validated against the block count, counted with the Ask allowance (`AskUsageService.reserve`), refunded like Ask, nothing stored, logs counts only.
- **MCP:** a read-only `get_highlights` tool (by link or words); `toMcpHighlight` is the only output path (text, link title and URL, created date; notes only for tokens with `includeNotes`).

### 6. Security (PROJECT.md 5.8)

- **XSS:** passages, notes, names and AI answers are plain text rendered by interpolation everywhere (Reader marks are `<mark>` elements created by the template around text runs, never HTML strings); no `innerHTML`, no `bypassSecurityTrust*`, also on the public page.
- **Isolation:** every highlight, share and digest query filters by the session `userId`; composite FKs keep shares and picks on the owner's own rows; data-isolation tests (`expectIsolated`) for highlights, shares, digests, the save of a foreign share token and the export.
- **Rate limits:** `HighlightWrite`, `HighlightRead` (lists and search), `LinkShareWrite`, `PublicHighlights`, `PublicHighlightsFavicon`, `SharedSave`, `ArticleAsk`, `DigestDraft`, `DigestWrite` (digest save and delete), plus the caps above.
- **Privacy of the sender:** only the first word of the display name, never an email-looking name (`firstName()`), only while "Show my name" is on; read live, so turning it off hides it at once on the public page. A recipient's received copies keep the name they were saved with (or none).
- **Logs:** ids and counts only; never passages, notes, tokens or questions.

### 7. Author decisions of Dec 1, 2026 (closing the plan's open questions)

- **One public link per article.** The Digest has no link of its own (no `/d/` token kind): the article's share carries a "Show my digest" switch (`link_shares.show_digest`, off by default). The Digest tab shows the switch and opens the Share dialog.
- **Save as note** (Ask answer) appends the answer to the end of the link note after a confirm; it never overwrites the note. It counts against `LINK_LIMIT` note length like any edit; when the note would exceed it the confirm says so and nothing is written.
- **AI on by default** for every account that never turned AI off (new accounts, and existing rows with `enabled = false AND enabled_at IS NULL`); anyone who turned it off keeps it off. Migration `20270102120000_ai_default_on` (branch `ai-default-on`); PROJECT.md 5.8 and the privacy page change with it.
- **Ask quotas stay as they are** (`AI_QUOTA`); Ask about the article and Draft with AI count against the existing Ask allowance and the boards show the real allowance ("4 of 5 questions left this month").
- **Imports get rule tags only** (the file keeps deciding folders, no AI job): amends ADR 0056 decision 4 (see its amendment).
- **Mark as read** at the end of an article sets reading progress to done until read / unread (#396) exists.
- **`links.saved_via`** (nullable `varchar(40)`): a link saved through MCP `save_link` stores the name of the token at save time (the name the person gave it, for example "Claude Desktop"); every other way of saving leaves it `NULL`. A snapshot, so revoking or renaming the token later does not change it; plain text, rendered by interpolation; never taken from client headers or the MCP `initialize` `clientInfo` (the server is stateless and those are client-chosen). `LinkResponse.savedVia: string | null`; the Link page Details show "Saved via Claude Desktop"; included in the JSON export. Migration `20270103120000_link_saved_via` (expand-only), built by the auto-tag branch.

### 8. Design audit of Dec 1, 2026

The approved boards were checked against the Shelf design system, ADR 0062 and PROJECT.md 7 (findings and fixes in `docs/design-next/shelf/designs/reader-next/README.md`). Rules that bind the implementation: a highlight in the article carries a 1px `ai` underline besides the sage fill (2px dotted when it has a note), because the fill alone is 1.12:1 against the page; Sepia and Black Reader themes get their own highlight tokens (`reader-*-highlight-bg` / `-line`); the Notebook panel is 400px; under reduced motion a cited block shows a static sage background for about 2 s instead of the flash; switches are the 28x16 Switch; text sizes are on the type scale.

## Consequences

- Highlights survive re-extraction and small page edits; a page that really changed leaves orphaned highlights the person still owns and can read, copy and remove.
- The canonical text function is a contract between web, api and every future extractor: changing which leaves it includes changes offsets, so it is versioned with `READER_ARTICLE_VERSION` and covered by specs on the real-page fixtures.
- Re-extraction becomes slightly heavier for links with highlights (one resolver pass per highlight in the write transaction, at most 300).
- A third anonymous surface (two routes) behind a 128-bit capability, noindex and per-IP limits.
- Received copies duplicate passages across users by design; they are the recipient's data from then on.
- Revisit: fuzzy anchoring if orphans prove common; highlight embeddings if Ask misses; direct sending to another Shelfmark user (out of scope now).

## Alternatives considered

- **Block index + character offsets only** — breaks on every re-extraction that adds, drops or merges a block.
- **Stable block ids written by the extractor** — still change when the extractor's splitting changes, and do not cover passages across blocks; the quote is needed anyway.
- **DOM ranges / XPath** — there is no stored DOM; the client renders blocks.
- **Fuzzy matching (edit distance) as a fourth step** — wrong marks on drifted pages are worse than an orphan.
- **Freezing the copy forever once a link has highlights** — blocks extractor improvements for exactly the articles people care about; the "replace only if nothing orphans" rule keeps both.
- **Live received highlights (a reference to the sender's rows)** — a cross-user read path in the private API and surprises when the sender edits or revokes; snapshots are simpler and private.
- **A new token per selection change** — breaks links already sent; the author asked for one link per article that updates.
- **Highlights inside the link note** — loses anchoring, counts and search.
