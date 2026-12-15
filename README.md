# Shelfmark

**Paste a link. Find it again. Even in a year.**

Shelfmark keeps every link you save in one place. Paste a URL, get a preview, organise it with nested folders, tags and favorites, and find it again with search. It is a personal, responsive web app and a public portfolio project. It is built as a full-stack product by one engineer working with a team of eight Claude Code agents, and every change goes through a reviewed pull request.

A _shelfmark_ is the mark that shows a book's place on a library shelf: shelf + mark, a nod to bookmark.

|                               |                                                                                                                                                                                               |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App                           | [shelfmark-app.vercel.app](https://shelfmark-app.vercel.app)                                                                                                                                  |
| Component library (Storybook) | [shelfmark-ui.vercel.app](https://shelfmark-ui.vercel.app)                                                                                                                                    |
| Project document              | [`docs/PROJECT.md`](docs/PROJECT.md) — scope, stories, stack, security, data model, process                                                                                                   |
| Design system                 | Shelf redesign in [`docs/design-next/shelf/`](docs/design-next/shelf/README.md); earlier designs in [`docs/design/`](docs/design/README.md) and [`docs/design-v1/`](docs/design-v1/README.md) |
| Decision log                  | [`docs/adr/`](docs/adr/README.md)                                                                                                                                                             |
| Architecture overview         | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — runtime, repository map, API modules, environments, CI                                                                                       |

> Status: in production; the current release is 2.6.0 (what changed is on the in-app `/changelog`). This branch, `redesign/shelf`, holds the Shelf redesign ([ADR 0061](docs/adr/0061-shelf-design.md), design in [`docs/design-next/shelf/`](docs/design-next/shelf/README.md)), not released yet. Work in progress is tracked in the Status section of [`docs/PROJECT.md`](docs/PROJECT.md).

## Why

People save links wherever they can: Telegram "Saved Messages", browser bookmarks, notes, chats. Then they can't find them, rarely come back to them, and forget why they saved them. Shelfmark is one place for all of them, with folders, tags, notes ("why I saved it") and search. It works with any kind of link: videos, articles, products, courses, tools.

## What it does

- **Save:** paste one link or many, share from Android (PWA share target), save the current tab or all open tabs with the Chrome extension, or import browser bookmarks.
- **Organise:** nested folders with colours and emoji, tags, favorites, pins, saved views, rules by domain, Trash with undo.
- **Find:** search by title, note and URL, filters in the URL, a link preview panel with related links.
- **AI (optional, per user):** suggested folders and tags, summaries, tidy-up of Unsorted, search by meaning, "Ask your shelf" chat, library clean-up, and an MCP server so a user's own assistant can search their library. Without API keys the app uses a built-in mock.
- **Read:** a readable copy of an article with reading progress, highlights, and questions about the page.
- **Share and keep:** public read-only collections, export, reminders with Web Push notifications, a "Try demo" sandbox without sign-up.

## Stack

TypeScript 6 everywhere, in an [Nx](https://nx.dev) monorepo.

| Layer      | Technology                                                                                               |
| ---------- | -------------------------------------------------------------------------------------------------------- |
| Web        | Angular 22: standalone, zoneless, signals, Signal Forms, NgRx SignalStore, Angular Aria / CDK, Transloco |
| UI library | Own component library `libs/ui`: design tokens, light and dark themes, `rem` sizing, Storybook           |
| API        | NestJS under `/api`, OpenAPI docs at `/api/docs` outside production                                      |
| Data       | PostgreSQL on Neon, Prisma 7; embedded PGlite for local development and tests (no Docker)                |
| Auth       | Better Auth with Google and GitHub; httpOnly, Secure, SameSite cookies on one origin                     |
| Hosting    | Vercel: static web app and the API as one Vercel Function (`fra1`)                                       |
| Quality    | Vitest, Playwright (desktop and phone), axe, ESLint, Prettier, stylelint, CodeQL, gitleaks               |

```
apps/
  web/              Angular app (features in src/app/features/*)
  web-e2e/          Playwright: e2e on desktop, tablet and phone, visual regression, Lighthouse
  api/              NestJS REST API (Prisma schema and migrations in prisma/)
  extension/        Chrome MV3 extension popup
libs/
  ui/               Component library, tokens, Storybook
  shared/
    contracts/      DTOs and types shared by web, api and extension
    contract-tests/ Scenarios both the web mock API and the real API must pass
  web/csp/          CSP nonce middleware logic
api/index.mjs       Vercel Function entry of the API
middleware.ts       Vercel Routing Middleware (CSP nonce)
vercel.json         Build, routing, headers, crons and schedules
```

How the parts fit together at runtime: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

Contracts come first: a change to the API starts in `libs/shared/contracts`, so the web and the API cannot drift apart.

## Security

Security is part of "done" for every task ([PROJECT.md 5.8](docs/PROJECT.md)):

- **SSRF-safe link previews:** http(s) only. Private and reserved IPs are blocked after DNS resolution. Timeouts, response-size and redirect limits apply, and no cookies are forwarded.
- **Data isolation:** every query is filtered by the user id taken from the session, with dedicated "user A cannot see user B's data" tests.
- **Strict headers:** a strict Content-Security-Policy with a per-request nonce, HSTS and Helmet. No CORS, because web and API share one origin.
- **No `innerHTML` and no raw SQL:** `bypassSecurityTrust*` and `$queryRawUnsafe` are forbidden by lint.
- **Supply chain:** exact dependency pins, install scripts denied by default, `npm audit` and gitleaks in CI, Dependabot and CodeQL.
- **Automated review:** a security-reviewer agent checks every pull request against the 5.8 table.

## Built with an agent team

Development runs through [Claude Code](https://claude.com/claude-code) with eight specialised subagents. Their definitions are in [`.claude/agents/`](.claude/agents/):

| Agent               | Role                                          |
| ------------------- | --------------------------------------------- |
| `project-manager`   | Issues, milestones, the GitHub Projects board |
| `architect`         | Plans for larger tasks, contracts, ADRs       |
| `frontend-dev`      | Angular features in `apps/web`                |
| `ui-dev`            | The `libs/ui` component library and Storybook |
| `backend-dev`       | NestJS API, Prisma schema and migrations      |
| `test-engineer`     | Unit, e2e and data-isolation tests            |
| `code-reviewer`     | Correctness, project rules, design compliance |
| `security-reviewer` | Every diff against the security table         |

A task moves from issue to plan to implementation, then tests, then code and security review, then a pull request. The author reviews and merges every pull request; agents never merge. Skills in [`.claude/skills/`](.claude/skills/) hold the project's rules (Angular 22 rules, UI component and API module templates, security checklist, GitHub workflow). Hooks in [`.claude/hooks/`](.claude/hooks/) block secrets and destructive commands, format on edit, and run type checks and tests before an agent stops. The reasoning behind each significant decision is in the [ADR log](docs/adr/README.md).

## Run it locally

Requirements: Node 26 LTS (`nvm use` reads `.nvmrc`) and [gitleaks](https://github.com/gitleaks/gitleaks) 8.25 or newer for the pre-commit hook.

```bash
npm ci
npm start               # web on http://localhost:4200 with in-browser mock APIs, no keys needed
```

To run the web app against the real API on a local embedded PostgreSQL (PGlite, no Docker):

```bash
export BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
npx nx run api:db-migrate   # once per checkout: applies the migrations to the local database
npm run start:all           # web on :4200 + API on http://localhost:3000/api (Swagger at /api/docs)
```

Then run `localStorage.setItem('sm-real-auth-api', '1')` in the browser console, reload and sign in with **Try demo**. Google and GitHub sign-in, AI keys and the rest are optional locally; the full guide is in [`docs/SETUP.md`](docs/SETUP.md) section 1.

The browser extension: `npm run extension:dev`, then load `dist/apps/extension-dev` unpacked (SETUP.md 5.9).

Tests and checks:

```bash
npx nx affected -t lint typecheck test build   # what CI runs
npx nx test <project> --coverage               # unit tests (Vitest)
npx nx e2e web-e2e                             # Playwright, desktop + tablet + phone
npm run e2e:visual                             # visual regression screenshots
npx nx storybook ui                            # component showcase
npm run lint:styles && npm run format:check
```

Production services (Neon, the OAuth apps, Vercel, secrets) are set up once by the author. The steps are in [`docs/SETUP.md`](docs/SETUP.md).

## Contributing

This is a personal portfolio project, so outside pull requests are not expected. Issues and comments are welcome. Repository conventions are in [`CLAUDE.md`](CLAUDE.md): Conventional Commits, one branch per issue, strict TypeScript with no `any`, and UI text only through translation keys.
