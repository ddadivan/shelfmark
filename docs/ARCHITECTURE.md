# Shelfmark — architecture overview

A one-page map of how Shelfmark is put together and where each part lives. It is an entry point, not a source of truth: the details and the reasons are in [`PROJECT.md`](PROJECT.md) (sections 5, 6 and 9), the [ADR log](adr/README.md) and the `CLAUDE.md` file of each project. When this page and those disagree, they win; fix this page.

## Runtime

```mermaid
flowchart LR
  browser["Browser: Angular app / PWA"]
  ext["Chrome extension popup"]
  mcp["User's MCP client"]
  subgraph vercel["Vercel, one origin (fra1)"]
    mw["Routing Middleware (edge): CSP nonce for the app shell"]
    static["Static web build: dist/apps/web/browser"]
    fn["Vercel Function api/index.mjs: NestJS app under /api"]
    cron["Vercel Cron and Vercel Schedules"]
  end
  neon[("Neon PostgreSQL + pg_trgm + pgvector")]
  oauth["Google / GitHub OAuth"]
  sites["External sites: link previews"]
  ai["Anthropic (language model) and Voyage AI (embeddings)"]
  push["Web Push services"]
  sentry["Sentry"]

  browser --> mw --> static
  browser -- "/api/*" --> fn
  ext -- "/api/* with the session cookie" --> fn
  mcp -- "/api/mcp with a personal token" --> fn
  cron -- "/api/cron/*" --> fn
  fn --> neon
  fn --> oauth
  fn -- "SSRF-safe fetcher" --> sites
  fn --> ai
  fn -- "due reminders" --> push
  fn -- "own errors and the browser tunnel" --> sentry
```

- **One origin.** The web app and the API are served from the same Vercel domain, so the session cookie is first-party, there is no CORS, and the CSRF guard only has to accept our own `Origin` (and the allow-listed extension origins).
- **Routing** (`vercel.json`): `/api/*` goes to the single function; a path with a file extension that is not a built file also goes to the function, which answers 404 (no HTML fallback for missing assets); every other path is the SPA shell (`index.html`). Security headers and the long cache for hashed bundles are set there too. Details: [ADR 0019](adr/0019-vercel-deployment-architecture.md).
- **CSP nonce.** `middleware.ts` (root) runs on the edge for HTML requests and injects a per-request nonce into the shell. The logic lives in the tested library `libs/web/csp`; `nx run web:middleware-shell` writes the shell it serves after the web build. Details: [ADR 0022](adr/0022-csp-nonce-routing-middleware.md).
- **API entry.** `api/index.mjs` (root) is the Vercel Function. It re-exports the webpack bundle `dist/apps/api/vercel-handler.mjs` and imports every runtime package statically so that Vercel's file tracer ships them. `apps/api/src/main.ts` is the local entry (`listen` on port 3000).
- **Background work.** There is no queue. Short AI jobs run after the response with `waitUntil` inside the same function (`maxDuration` 30 s, [ADR 0049](adr/0049-ai-job-runner-on-vercel.md)). Scheduled jobs call `GET /api/cron/*` with `CRON_SECRET` (Production only). Three are daily Vercel Cron jobs (`crons` in `vercel.json`): `demo-cleanup` (expired demo sandboxes), `trash-cleanup` (Trash older than its retention) and `ai-sweep` (AI catch-up). Three more are Vercel Schedules (`schedules` in `vercel.json`, added by the Shelf redesign; SETUP.md 5.12): `notifications` every 15 minutes (Web Push for due reminders), `account-purge` daily (accounts after the 7-day grace period) and `ask-history` daily (Ask conversations older than 30 days).
- **Without keys** everything still runs: no `ANTHROPIC_API_KEY` / `VOYAGE_API_KEY` means the mock AI providers, no `SENTRY_*` means monitoring is a no-op, no `VAPID_*` means notifications report "not configured", a provider without OAuth variables is just hidden. Demo sandboxes always use the AI mock.

## Repository layout

```
apps/
  web/                 Angular 22 app (zoneless, signals, SignalStore, Transloco)
    src/app/core/      app-wide services: api, auth, i18n, theme, pwa, monitoring, toast, undo, sync
    src/app/features/  one folder per feature (library, today, reader, links, folders, tags, search, ai, import, ...)
    src/app/shell/     app shell: layout, sidebar, demo and offline banners, boot skeleton
    src/app/contract/  runner of the shared contract scenarios against the web mock API
  web-e2e/             Playwright: e2e (desktop, tablet, phone), visual/, promo/, whats-new-media/, Lighthouse
  api/                 NestJS 12 API, one module per domain under src/ (see below); prisma/ holds the schema and migrations
  extension/           Chrome MV3 popup that saves the current tab or all open tabs
libs/
  ui/                  own component library: tokens, themes, components, directives, Storybook
  shared/contracts/    DTOs, routes and constants shared by web, api and extension (contract first)
  shared/contract-tests/  scenarios both the web mock API and the real API must pass
  web/csp/             CSP nonce middleware logic, used by the root middleware.ts
api/index.mjs          Vercel Function entry of the API
middleware.ts          Vercel Routing Middleware (CSP nonce)
vercel.json            build, routing, headers, crons, function settings
scripts/               build helpers: icon sprite, folder emoji, PWA icons, bundle check, Vercel ignore-build
tools/ci/              CI helpers: affected unit tests, PR browser test selection, audit gate, version bump check
tools/lighthouse/      Lighthouse run on the e2e build (own package.json)
tools/ai/              Ask chat evaluation against the real provider (manual, not CI)
tools/e2e/             serves the production e2e build for Playwright (port 4210)
tools/stylelint/       the Shelf design-token stylelint rules (ADR 0062)
tools/sign-in-previews/  generator of the sign-in card pictures
.claude/               agents, skills, hooks of the Claude Code team (PROJECT.md 8)
.github/               CI workflows, the shared setup-workspace action, issue and PR templates, Dependabot
```

Nx module boundaries are enforced by tags (`scope:*`, `type:*`): features import `libs/ui` and `@shelfmark/contracts`, never another app; `libs/shared/*` never imports from an app.

### API modules (`apps/api/src`)

Every route is under `/api`, needs a session unless it is listed in `PUBLIC_ROUTES` (`src/common/auth/models/public-route.const.ts`), and filters user data by the session's user id. OpenAPI: `/api/docs` in development, tests and previews (not on the production site).

| Module | Routes | What it does |
| --- | --- | --- |
| `auth` | `/auth/*` | Better Auth (Google, GitHub), allow-listed endpoints only, session guard |
| `users` | `/me`, cron | settings, stats, onboarding, account deletion with a 7-day grace period and the daily purge |
| `notifications` | `/me/notifications`, cron | Web Push subscriptions and delivery of due reminders |
| `reader` | `/links/:id/reader`, `/reader/progress`, `/highlights`, `/links/:id/highlights`, `/links/:id/ask`, `/links/:id/digest` | readable copy of an article, reading progress, highlights (ADR 0063), questions and digest about one link |
| `links` | `/links` | links CRUD, batch save, lookup, search, bulk actions |
| `folders`, `tags`, `pins`, `views` | `/folders`, `/tags`, `/pins`, `/views` | nested folders, tags, pinned items, saved views |
| `trash` | `/trash`, cron | soft delete, restore, daily purge |
| `shares` | `/folders/:id/share`, `/public/collections/:token` | public read-only collections by capability token (ADR 0040) |
| `rules` | `/rules` | rules by domain and their offers (ADR 0050) |
| `reminders`, `rediscover` | `/reminders`, `/rediscover` | in-app reminders, "rediscover" picks |
| `imports`, `export` | `/imports`, `/export` | browser bookmarks import with AI groups (ADR 0056), export |
| `ai`, `cleanup` | `/ai`, `/ai/tidy`, `/links/:id/ai`, `/links/:id/related`, `/cleanup`, crons | suggestions, summaries, tidy, search by meaning, Ask and its history, library clean-up (ADR 0047–0055) |
| `mcp` | `/mcp`, `/mcp/tokens` | MCP server for the user's own assistant, personal tokens (ADR 0054) |
| `demo` | `/demo`, cron | "Try demo" sandboxes (ADR 0034) |
| `feedback`, `admin` | `/feedback`, `/admin` | in-app feedback, admin usage stats for `ADMIN_EMAILS` (ADR 0045) |
| `health`, `monitoring` | `/health`, `/monitoring` | health probe, public Sentry config and the browser error tunnel (ADR 0032) |
| `fetcher`, `preview` | (internal) | SSRF-safe outbound fetch and link metadata extraction |
| `prisma`, `config`, `common` | (internal) | database client, typed environment readers, guards, interceptors, error filter, rate limits |

The full list of endpoints and the data model are in PROJECT.md section 6.

## Data

- **Production:** Neon PostgreSQL (`eu-central-1`), pooled `DATABASE_URL` for the API, unpooled `DATABASE_URL_UNPOOLED` for migrations. Extensions: `pg_trgm` (search), `pgvector` (search by meaning).
- **Local and tests:** PGlite, embedded PostgreSQL, no Docker ([ADR 0025](adr/0025-database-tooling-prisma-7-pglite.md)). `nx serve api` starts it with data in `tmp/pglite/api`; unit and integration tests get an in-memory database per test file. A new checkout or worktree starts with an empty database, and the API answers 500 until the migrations are applied once with `npx nx run api:db-migrate`. To start over, stop the API, delete `tmp/pglite/api` and run `db-migrate` again.
- **Migrations:** Prisma Migrate, checked in under `apps/api/prisma/migrations`. Create one with `npx nx run api:db-migrate -- --name <name>` (`prisma migrate dev` against the local PGlite with a shadow database); check them with `npx nx run api:db-check`. The Vercel build applies them to production with `nx run api:migrate-deploy`.

## Environments

| Environment | Web | API data | Deploys from |
| --- | --- | --- | --- |
| Local, mocks | `npm start` (in-browser mock API, `localStorage`) | none | — |
| Local, real API | `npx nx run api:db-migrate` once, then `npm run start:all` + `localStorage.setItem('sm-real-auth-api', '1')` | PGlite | — |
| Production | [shelfmark-app.vercel.app](https://shelfmark-app.vercel.app) | Neon `production` branch | `main` only |
| Storybook | [shelfmark-ui.vercel.app](https://shelfmark-ui.vercel.app) | — | separate Vercel project |

There is no staging environment: `stage` and feature branches are not deployed (`git.deploymentEnabled` in `vercel.json`, [ADR 0035](adr/0035-stage-integration-branch-release-flow.md)). Environment variables are listed, names only, in [`.env.example`](../.env.example); where each value comes from is in [`SETUP.md`](SETUP.md). The API never reads `.env` files: locally the variables are exported in the shell.

## CI and release

| Workflow | When | What |
| --- | --- | --- |
| `ci.yml` | every PR and push to `stage` / `main` | required checks `lint-test-build`, `e2e`, `npm-audit`, `gitleaks`; Lighthouse; affected projects only on PRs, the full browser suites on `stage` and `main` (PROJECT.md 9.5) |
| `visual.yml` | PRs and pushes to `stage` / `main` | visual regression screenshots; the `visual:update` label refreshes the baselines |
| `post-deploy-smoke.yml` | after a successful production deployment | smoke check of [shelfmark-app.vercel.app](https://shelfmark-app.vercel.app) |
| CodeQL | GitHub default setup | JS/TS and Actions |

Flow: feature branch from `stage` → PR into `stage` (squash) → release PR `stage → main` (merge commit) → Vercel builds `main`, applies migrations and deploys. The version is the root `package.json` `version`; each release adds an entry to the in-app changelog. Details: PROJECT.md 9.3.

## Documentation map

| Where | What |
| --- | --- |
| [`PROJECT.md`](PROJECT.md) | scope, user stories, stack, security (5.8), data model and API (6), design (7), agent team (8), process (9), status and roadmap |
| [`SETUP.md`](SETUP.md) | the author's one-time manual setup: local machine, GitHub, Neon, OAuth, Vercel, secrets |
| [`adr/`](adr/README.md) | one file per significant decision |
| [`design-next/shelf/`](design-next/shelf/README.md) | the Shelf redesign (ADR 0061): design system, tokens, components, prototypes, and the [implementation plan](design-next/shelf/implementation-plan.md); the design source of truth on this branch |
| [`design/`](design/README.md), [`design-v1/`](design-v1/README.md) | the 2027 Refresh and the stage 1 design, reference only |
| [`ai/`](ai/FEATURES.md) | AI features (F0–F8) and the implementation plans AI-1 … AI-6, Ask chat |
| [`security/release-check.md`](security/release-check.md) | the security check before a release |
| [`store/extension/`](store/extension/) | Chrome Web Store listing texts and images |
| `CLAUDE.md` files | rules for agents: root, `apps/web`, `apps/api`, `apps/extension`, `libs/ui` |
| `README.md` files | `libs/shared/contracts`, `libs/shared/contract-tests`, `apps/web-e2e/visual`, `apps/web-e2e/promo` |
