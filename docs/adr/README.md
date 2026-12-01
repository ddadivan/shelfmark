# Architecture decision records

An ADR is a short file that records one significant decision: the context that forced it, what we decided, what follows from it and which options we rejected. `docs/PROJECT.md` says *what* Shelfmark is; ADRs say *why* the code is built the way it is (PROJECT.md 8.3).

## When to write one

Write an ADR when a change:

- picks or replaces a framework, library, runtime or build tool;
- changes project boundaries, the build, deployment or the API contract style;
- sets a cross-cutting rule (security, typing, testing, styling);
- deviates from the default route of a tool (e.g. a hand-written Nx target instead of a plugin).

Routine features, bug fixes and choices already fully covered by an existing ADR do not need one. The `architect` writes the ADR while planning the task; it is merged in the same PR as the change.

## How

- Copy [`0000-template.md`](0000-template.md) to `NNNN-kebab-title.md`, the next free four-digit number. Numbers are never reused.
- Keep it under one page: Context, Decision, Consequences, Alternatives considered. Facts and sources (issue, PR, PROJECT.md section) only.
- Status: `Proposed` while in review, `Accepted` when merged. An accepted ADR is not rewritten; a changed decision gets a new ADR, and the old one is marked `Superseded by NNNN`.
- Add a row to the index below.

## Index

| # | Decision | Status | Date |
| --- | --- | --- | --- |
| [0001](0001-nx-monorepo-and-dependency-pinning.md) | Nx monorepo, single package.json, npm, path aliases, exact pins | Accepted | 2026-11-04 |
| [0002](0002-node-26-lts-runtime.md) | Node 26 LTS runtime, engine-strict | Accepted | 2026-11-04 |
| [0003](0003-tooling-guardrails.md) | Tooling guardrails: ESLint boundaries, Prettier, stylelint, lefthook + gitleaks | Accepted | 2026-11-04 |
| [0004](0004-strict-typescript.md) | Strict TypeScript and one type per file | Accepted | 2026-11-04 |
| [0005](0005-web-csr-zoneless-angular.md) | Web: CSR-only zoneless Angular 22, Transloco static loader, strict-CSP build | Accepted | 2026-11-04 |
| [0006](0006-api-nestjs-build-and-tests.md) | API: NestJS 12 ESM, webpack build, SWC in tests | Accepted | 2026-11-04 |
| [0007](0007-api-security-baseline.md) | API security baseline: no CORS, helmet, ApiError, request id, env config | Accepted | 2026-11-04 |
| [0008](0008-e2e-playwright-chromium.md) | E2E: Playwright, Chromium only in stage 0 | Accepted | 2026-11-04 |
| [0009](0009-angular-22-and-ngrx-signalstore.md) | Angular 22 with NgRx SignalStore, no classic NgRx Store | Accepted | 2026-11-05 |
| [0010](0010-nestjs-backend.md) | NestJS as the backend framework | Accepted | 2026-11-05 |
| [0011](0011-postgresql-neon-prisma.md) | PostgreSQL on Neon with Prisma | Accepted | 2026-11-05 |
| [0012](0012-better-auth-oauth.md) | Better Auth with Google and GitHub OAuth, cookie sessions | Accepted | 2026-11-05 |
| [0013](0013-vercel-hobby-hosting.md) | Vercel Hobby hosting: static web, API as one function, preview deploys | Accepted | 2026-11-05 |
| [0014](0014-own-ui-library-angular-aria-cdk.md) | Own UI library on Angular Aria / CDK, tokens, Storybook | Accepted | 2026-11-05 |
| [0015](0015-rem-units-and-em-breakpoints.md) | rem units and em breakpoints, px exceptions | Accepted | 2026-11-05 |
| [0016](0016-claude-code-subagents-and-human-reviewed-prs.md) | Claude Code subagents with human-reviewed PRs | Accepted | 2026-11-05 |
| [0017](0017-libs-ui-foundation.md) | libs/ui foundation: Storybook on Vite, tokens, self-hosted fonts, SVG sprite | Accepted | 2026-11-05 |
| [0018](0018-ci-pipeline-and-main-ruleset.md) | CI pipeline, required checks and the `main` ruleset | Accepted | 2026-11-05 |
| [0019](0019-vercel-deployment-architecture.md) | Vercel deployment: static web, API function, headers/CSP, CLI secret policy | Proposed | 2026-11-05 |
| [0020](0020-npm-install-scripts-policy.md) | npm install-scripts policy: deny by default, per-package review | Accepted | 2026-11-05 |
| [0021](0021-ui-button-wrapper-and-trigger-api.md) | ui-button stays a wrapper; trigger API (ARIA, focus target, href) and uiRipple | Accepted | 2026-11-05 |
| [0022](0022-csp-nonce-routing-middleware.md) | CSP nonce through Vercel Routing Middleware | Accepted | 2026-11-05 |
| [0023](0023-storybook-showcase-hosting.md) | Storybook showcase on its own Vercel project, relaxed CSP for a data-free static site | Accepted | 2026-11-06 |
| [0024](0024-named-constants-as-const.md) | Named constants: as const objects + derived unions, no TS enum | Accepted | 2026-11-06 |
| [0025](0025-database-tooling-prisma-7-pglite.md) | Database tooling: Prisma 7, PGlite instead of Docker, migrations checked in CI and applied in the Vercel build | Accepted | 2026-11-07 |
| [0026](0026-oauth-on-preview-deployments.md) | OAuth on preview deployments: demo sign-in only on previews, OAuth on localhost and production | Accepted | 2026-11-07 |
| [0027](0027-link-preview-images-under-csp.md) | Link preview images and favicons: captured at save time through the SSRF-safe fetcher, stored in Postgres, served same-origin; CSP unchanged | Accepted | 2026-11-07 |
| [0028](0028-lighthouse-ci-isolated-lockfile.md) | Lighthouse CI in an isolated lockfile outside the root audit scope | Proposed | 2026-11-07 |
| [0029](0029-global-session-guard-and-isolation-harness.md) | Global session guard on AuthService, public-route allow-list and scanner, data-isolation harness | Proposed | 2026-11-07 |
| [0030](0030-better-auth-integration.md) | Better Auth integration: environment rules, allowed surface, token stripping, session filtering, test harness | Proposed | 2026-11-07 |
| [0031](0031-rate-limiting-and-request-interceptors.md) | Rate limiting (throttler, in-memory), Logging and Timeout interceptors, CSRF origin guard | Proposed | 2026-11-07 |
| [0032](0032-sentry-error-monitoring.md) | Sentry error monitoring: same-origin tunnel, runtime config, minimal SDKs | Accepted | 2026-11-07 |
| [0033](0033-links-search-cursor-idempotency.md) | Links API: escaped multi-word search, keyset cursor, idempotent create, global lock order (folders before tags) | Proposed | 2026-11-07 |
| [0034](0034-demo-session-and-cleanup-cron.md) | Demo sign-in: server-only session plugin, 24h expiry in four places, Postgres quota and cap, cron GET exception | Proposed | 2026-11-08 |
| [0035](0035-stage-integration-branch-release-flow.md) | `stage` integration branch, release PR `stage → main` (merge commit), hotfix flow, no staging environment, To release column | Accepted | 2026-11-10 |
| [0036](0036-trash-soft-delete.md) | Trash: soft delete with a shared timestamp per delete, per-account retention (7 / 30 / 90 days), daily purge cron, `/api/me/settings` | Accepted | 2026-11-10 |
| [0037](0037-folder-style-and-pins.md) | Folder colours and icons, sidebar pins as columns (max 7, per user), pinned links in a folder as a separate `pinned` array | Accepted | 2026-11-10 |
| [0038](0038-link-kind-and-saved-views.md) | Link kind derived at save time (og:type, then known hosts), saved views as validated JSON queries, counts in one grouped query, starter views from a database trigger | Accepted | 2026-11-11 |
| [0039](0039-paste-many-batch-create.md) | Paste many: one batch create (lock order, cap for the whole batch, per-item keys) without page fetches, previews loaded by the client, batch delete for Undo | Proposed | 2026-11-11 |
| [0040](0040-public-collections-capability-token.md) | Public collections: `folder_shares` row per shared folder, 128-bit base64url token stored as is, anonymous read routes in `PUBLIC_ROUTES`, constant 404, noindex | Proposed | 2026-11-11 |
| [0041](0041-own-accent-colour.md) | Own accent colour of the Custom theme: lower-case `#rrggbb` in the contract, drawn in its nearest WCAG AA shade through CSSOM custom properties, a warning with the passing shade before anything is applied | Accepted | 2026-11-12 |
| [0042](0042-libs-ui-folder-structure.md) | Folder structure of `libs/ui`: `components/` (sub-components in sub-folders), `directives/`, `services/`, `utils/`, `models/`; one index per folder, the public API unchanged; the same rules for `apps/web` features (`components/`, `pages/`, `directives/`, `services/`, `utils/`) | Accepted | 2026-11-12 |
| [0043](0043-test-pyramid.md) | Test pyramid: e2e for user journeys and browser-only behaviour, tablet and phone run only tagged tests, component tests with CDK harnesses, one CI retry | Accepted | 2026-11-13 |
| [0045](0045-admin-usage-stats.md) | Admin usage stats: live aggregates over real users (demo and admin accounts excluded), minimum group size 3, one activity date per user (`users.last_active_on`), nothing derived stored | Accepted | 2026-11-14 |
| [0046](0046-browser-extension-auth.md) | Browser extension auth: it reuses the session cookie (`credentials: 'include'`), its `chrome-extension://<id>` origins are trusted in `CsrfGuard` only (`EXTENSION_ORIGINS`), no CORS and no token | Accepted | 2026-11-16 |
| [0047](0047-ai-provider-models-and-cost.md) | AI provider, models and cost: Claude via the Anthropic API, Voyage embeddings, a mock everywhere else | Proposed | 2026-11-17 |
| [0048](0048-npm-audit-runtime-gate.md) | npm audit: the required gate blocks on run-time dependencies (`tools/ci/audit-runtime.mjs`), the full tree warns | Accepted | 2026-11-18 |
| [0049](0049-ai-job-runner-on-vercel.md) | AI job runner on Vercel: Postgres job table, waitUntil after the response, per-user tick and daily sweep, Message Batches backfill, maxDuration 30 s, provider SDK host exception, AiProvider stays in apps/api | Proposed | 2026-11-17 |
| [0050](0050-rule-offers-derived-no-correction-log.md) | Rule offers and AI examples derived from the user's own links; no correction-event log, only a rule-offer dismissals table | Proposed | 2026-11-17 |
| [0051](0051-search-by-meaning-embeddings.md) | Search by meaning: Voyage embeddings over plain HTTPS (pinned host, mock elsewhere), `halfvec(1024)` with an HNSW index, a per-user embed pass over a derived set instead of job rows, words first then meaning | Proposed | 2026-11-17 |
| [0052](0052-ask-your-shelf-streaming.md) | Ask your shelf: SSE stream over a POST on the same function, one long-running route, server-side citations, nothing stored, daily and monthly caps | Accepted, partly superseded by 0055 | 2026-11-17 |
| [0053](0053-library-cleanup-report.md) | Library clean-up: stored ids-only report, checks behind a seam, apply validated against the report, one Undo through Trash | Proposed | 2026-11-17 |
| [0054](0054-mcp-server-personal-tokens.md) | MCP server: hand-written stateless Streamable HTTP at /api/mcp, hashed personal read-only tokens, no OAuth in v1 | Proposed | 2026-11-17 |
| [0055](0055-ask-chat-with-tools.md) | Ask your shelf as a chat: read-only tools over the user's library, Haiku 5.5 by default with one Sonnet 5.5 escalation, client-held text history, one question per count; partly supersedes 0052 | Accepted | 2026-11-19 |
| [0056](0056-import-pipeline.md) | Import: the bookmark file is parsed in the browser, normalized rows go to the API in small batches, an `imports` row records what each import created and Undo moves exactly that to Trash; no per-link AI jobs, optional AI groups and AI pass on the backfill allowance | Accepted | 2026-11-19 |
| [0057](0057-view-from-phrase-and-ai-link-kind.md) | New view dialog: a phrase counts one Ask question (Haiku, structured output, names only, validated against the user's folders and tags); AI sets a link's kind only while it is `other` and not chosen by the user | Proposed | 2026-11-19 |
| [0058](0058-ten-link-kinds.md) | Ten link kinds (podcast, document, code, app, post, recipe added), detected at save by deterministic URL rules, the PDF media type, schema.org `Recipe` JSON-LD (parsed as data with caps) and `og:type`; existing links keep their kind | Proposed | 2026-11-19 |
| [0059](0059-link-preview-iframe.md) | Link preview: the saved page in a sandboxed iframe (`allow-scripts allow-same-origin allow-popups allow-forms`, no referrer, https only, address set only by `ui-preview-frame`), YouTube through `youtube-nocookie`, a server frame check through the SSRF-safe fetcher cached per host, CSP `frame-src https:`; Reader deferred | Proposed | 2026-11-21 |
| [0060](0060-design-next-foundations.md) | Shelfmark Next: a new design system from the visual-taste skills (Onest 16/14/12 with Major Second headings, 8pt grid, radii 4/8/12/16 with 8px controls, border-first elevation without glass, Graphite with Ink and Sage as options, bottom sheets for menus on phones, small dialogs for single fields); replaces the 2027 Refresh tokens and components | Proposed | 2026-11-23 |
| [0061](0061-shelf-design.md) | Shelfmark Shelf (design v4) is the design source on `redesign/shelf`: Shelf token values on the existing CSS property names, Hanken Grotesk self-hosted, pill buttons with 10 / 12 / 16 radii, flat cards with full-bleed previews, glass only over previews, sage only for notes and AI | Proposed | 2026-11-23 |
| [0062](0062-ds-guard.md) | DS guard: stylelint keeps raw colours in the token files and radii, font sizes and soft shadows on tokens; a Vitest spec syncs the libs/ui tokens with `tokens.json` (renames and code-only tokens listed with reasons, WCAG AA token pairs); the Storybook runner checks every painted value of every story against the theme's tokens | Proposed | 2026-11-24 |
| [0063](0063-highlights-and-shared-highlights.md) | Highlights anchored by a text-quote selector (exact, 32-character prefix / suffix) with a position hint over a canonical article text, re-anchored by the server when a copy is written, orphaned (kept) when they no longer match, a version upgrade never replaces a copy it would orphan; notes on highlights; one revocable noindex share link per article with picked passages only; received copies as read-only snapshots "from <name>" | Proposed | 2026-12-01 |
