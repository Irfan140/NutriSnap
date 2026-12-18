# AGENTS.md — NutriSnap

> Instructions for AI coding agents working in this repository. Prefer repository evidence over assumptions. Keep changes scoped, typed, and verified.

## 1. Repository Overview

NutriSnap is a full-stack AI meal analyzer. Users authenticate with Better Auth (native Google sign-in only, no email/password), take a meal photo or pick one from the gallery, and receive an AI-generated nutrition breakdown (calories/macros/fiber/vitamins, health score 0-100, Markdown advice/alternatives/summary).

**Major services:**

| Service | Path | Runtime | Entry |
|---------|------|---------|-------|
| Mobile app | `mobile/` | Expo SDK 55 + React Native 0.83 + React 19 | `mobile/src/app/_layout.tsx` (expo-router) |
| Backend API | `server/` | Bun + Express 4 | `server/src/index.ts` → `server/src/app.ts` (+ `server/src/workers/meal-analysis.workers.ts` for jobs) |
| Marketing site + legal | `web/` | React 19 + TS + Vite 8 + Tailwind v4 | `web/src/main.tsx` → `web/src/App.tsx` (hash-routed: home / privacy / delete-account) |
| Shared assets | `.github/assets/` | PNG | `banner.png`, `architecture.png` (README) |

High-level flow: `mobile` (Better Auth session token → `Authorization: Bearer`) → `POST /api/uploads/presign` (gets short-lived R2 PUT URL) → mobile uploads JPEG straight to private R2 → `POST /api/aifood` (`{imageKey}`, returns `202 {analysisId}`) → BullMQ worker downloads from R2 → LangChain `ChatOpenAI` → Zod validates model JSON → persists `MealAnalysis` row → mobile polls `GET /api/aifood/:id` until `SUCCEEDED` and renders the formatted `message` (` ```json ` block + Markdown).

## 2. Repository Structure

```
NutriSnap/
├── mobile/                 # Expo app (expo-router)
│   ├── src/
│   │   ├── app/            # File-based routing — MUST respect expo-router groups
│   │   │   ├── _layout.tsx # Root: ThemeProvider + OTA prompt + QueryClientProvider (auth gating lives in (auth)/(app) layouts)
│   │   │   ├── (auth)/     # Unauthenticated: Google-only sign-in (native SDK)
│   │   │   └── (app)/      # Authenticated gate (redirect via authClient.useSession)
│   │   │       └── (tabs)/ # Tabs: index (Home/analysis), history, profile
│   │   │       └── meal/[id].tsx # History detail (stack screen, reuses MealResultCard)
│   │   │       └── settings.tsx # Stack screen opened from the Home avatar (theme, app info)
│   │   ├── components/     # PrimaryButton, FormInput, Typography, OTAUpdatePrompt, GoogleSignInButton, MealResultCard
│   │   ├── hooks/          # useOTAUpdate + data hooks (useAnalyzeMeal/History/Detail/Stats/DeleteMeal)
│   │   ├── lib/            # auth.ts (Better Auth client + getSessionToken), nutrition.ts (response parsing), meals-api.ts (API schemas + fetchers), meal-image.ts (normalize), query-client.ts, server-url.ts
│   │   ├── theme/index.tsx # Light/dark tokens, ThemeProvider, healthScore helpers
│   │   └── config/env.ts  # Zod-validated EXPO_PUBLIC_* env
│   ├── assets/images/      # App icons, splash
│   ├── app.config.ts       # Dynamic config (variant-aware name/package), EAS projectId
│   ├── eas.json            # Build profiles: development / preview / production
│   ├── tsconfig.json       # Extends expo/tsconfig.base, alias @/* -> ./*
│   └── eslint.config.js    # eslint-config-expo/flat, ignores dist/*
├── server/                 # Bun + Express API
│   ├── src/
│   │   ├── app.ts          # Express app: cors, /api/auth (Better Auth raw handler), json(10mb), requestLogger, /health, /api
│   │   ├── index.ts        # Entry: app.listen(env.PORT)
│   │   ├── config/env.config.ts  # Zod-validated env (dotenv)
│   │   ├── routes/         # meal-analysis.routes.ts (POST /aifood 202 + GET /aifood list + GET /aifood/:id + DELETE /aifood/:id), uploads.routes.ts (POST /uploads/presign), account.routes.ts (DELETE /account)
│   │   ├── controllers/    # meal-analysis.controllers.ts + account.controllers.ts (thin handlers)
│   │   ├── middlewares/    # auth, rate-limit (aifood + presign + list + account-delete), async, error, request-logger
│   │   ├── types/          # meal-analysis, nutrition, r2 (.types.ts) + express.types.d.ts (req.auth)
│   │   ├── services/       # meal-analysis.services.ts (prompt + parser + service)
│   │   ├── lib/            # openai.lib.ts (ChatOpenAI factory), auth.lib.ts (Better Auth singleton), prisma.lib.ts (singleton), r2.lib.ts (presigned URLs + delete/list)
│   │   ├── schemas/        # meal.schemas.ts, nutrition.schemas.ts
│   │   ├── queues/         # meal-analysis.queues.ts (BullMQ enqueue + job removal)
│   │   ├── processors/     # meal-analysis.processors.ts (job handler, P2025 race guard), maintenance.processors.ts (stalled/orphan sweeps)
│   │   ├── workers/        # meal-analysis.workers.ts (entry + sweep scheduling: dev:worker/start:worker)
│   │   ├── repositories/   # users.repositories.ts, meal-analyses.repositories.ts (Prisma data access)
│   │   └── utils/          # logger.utils.ts (pino), image.utils.ts (mime/base64 helpers)
│   ├── prisma/             # schema.prisma (Better Auth user/session/account/verification, MealAnalysis) + migrations/
│   ├── prisma7.config.ts   # Prisma 7 config (DATABASE_URL) — pass --config to CLI
│   ├── Dockerfile          # Prod image (oven/bun:1-slim, prisma generate at build; CMD overridden per compose role)
│   ├── .dockerignore       # Excludes node_modules/generated/.env*
│   └── tsconfig.json       # Bundler, strict, noEmit, allowImportingTsExtensions
├── web/                    # Marketing site + legal pages (Vite SPA, hash-routed)
│   ├── src/
│   │   ├── main.tsx        # Entry → App.tsx shell
│   │   ├── App.tsx         # useSiteRoute shell: SiteHeader + page + SiteFooter
│   │   ├── lib/            # site.ts (SITE constants), router.ts (hash router), utils.ts (cn)
│   │   ├── components/     # SiteHeader, SiteFooter, LogoMark, GithubIcon, ui/ (shadcn-style Button/Card/Badge)
│   │   ├── pages/          # home.tsx, privacy.tsx, delete-account.tsx
│   │   └── index.css       # Tailwind v4 import + @theme font
│   ├── index.html          # Title/meta/fonts entry
│   ├── public/             # favicon.svg and salmon.jpg (homepage meal preview)
│   └── vite.config.ts      # react + tailwindcss plugins
├── .github/assets/         # Repo-level images for README/architecture
├── docker-compose.yml      # Dev: self-contained Postgres + Redis
├── docker-compose.prod.yml # Prod (VPS): api + worker + one-shot migrate + Postgres/Redis, all in Docker (named volumes)
├── skills-lock.json        # Committed — pins agent skills versions
└── .agents/                # Locally installed skills — ignored by Git (see .gitignore:1)
```

Path alias: `@/*` maps to repo root of `mobile/` per `mobile/tsconfig.json:5` (e.g., `@/src/components/...`). Server uses relative imports with `.js` extensions (ESM + `allowImportingTsExtensions`).

## 3. Technology Stack

**Mobile (`mobile/package.json:32-69`)**
- Expo SDK 55, Expo Router 55, React 19.2.8, React Native 0.83.10, TypeScript 5.9.2
- Auth: `better-auth` + `@better-auth/expo` 1.7.11 (expoClient plugin persists the session cookie in `expo-secure-store`; client created in `mobile/src/lib/auth.ts`), `@react-native-google-signin/google-signin` 16.1.5 (native Google ID token), `expo-network` (online manager used by the Expo client)
- Media/UI: `expo-image-picker` 55, `expo-image-manipulator` 55, `expo-file-system` 55 (legacy `uploadAsync` for R2 PUT), `expo-image`, `react-native-markdown-display` 7.0.2, `react-native-circular-progress`, `@expo/vector-icons`, `expo-haptics`, `expo-font`, `expo-system-ui`, `expo-splash-screen`
- OTA/Observability: `expo-updates` 55, `expo-observe` 0.2.5 (`AppMetricsRoot`), `expo-insights` 55, `expo-constants`, `expo-linking`
- Validation: `zod` 4.4.3
- Data: `@tanstack/react-query` 5 (`QueryClientProvider` in root `_layout`, retries off — `AUTH_EXPIRED` must surface, polling owns its retries)
- Lint: `eslint` 9 + `eslint-config-expo` flat config; React Compiler enabled (`app.config.ts:69`)

**Server (`server/package.json`)**
- Runtime: Bun (`server/package.json:3` `module: src/index.ts`)
- Framework: `express` 4.21, `cors` 2.8, `express-rate-limit` 8.6
- Auth: `better-auth` 1.7.11 + `@better-auth/expo` (server `expo()` plugin) + `@better-auth/prisma-adapter` (Prisma adapter); Google social provider only (`bearer()` plugin for token-authenticated API calls)
- AI: `@langchain/core` 1.2 + `@langchain/openai` 1.5 (`ChatOpenAI`), model `gpt-4o-mini` (configurable)
- Jobs: `bullmq` 6 (Redis via `REDIS_URL`); separate worker entry `src/workers/meal-analysis.workers.ts`
- Storage: `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` against Cloudflare R2 (private bucket, short-lived presigned PUT/GET)
- DB: `prisma` 7 + `@prisma/client` + `@prisma/adapter-pg` (`pg`), schema in `prisma/schema.prisma`, config `prisma7.config.ts` (pass `--config` to CLI)
- Validation: `zod` 4.4.3 (request + AI output)
- Logging: `pino` 10 + `pino-http` 11, `pino-pretty` (dev only) — redacts `authorization`/`cookie`
- Env: `dotenv` 17
- Lint: `eslint` 10 (`eslint.config.mjs`, flat) + `prettier` 3 (`.prettierrc`); scripts `lint`, `format`

**Web (`web/package.json`)**
- React 19.2.8 + TypeScript + Vite 8 (`vite.config.ts`: `@vitejs/plugin-react` + `@tailwindcss/vite`)
- Styling: `tailwindcss` 4 (`src/index.css` is just `@import "tailwindcss"` + `@theme` font token; no tailwind.config)
- shadcn-style UI: `class-variance-authority` (Button/Badge variants), `clsx` + `tailwind-merge` (`cn()` in `src/lib/utils.ts`), hand-rolled `ui/button.tsx`, `ui/card.tsx`, `ui/badge.tsx` — no `@/*` alias, use relative imports
- Icons: `lucide-react` — has NO brand icons, use local `GithubIcon` component instead
- Routing: tiny hash router in `src/lib/router.ts` (`useSiteRoute`/`routeHref`/`navigateToSection`; `#/`, `#/privacy`, `#/delete-account`, plus pathname fallback) — no react-router, works on any static host with zero rewrites
- Lint: `oxlint` (`bun run lint`); typecheck via `tsc -b` (runs as part of `bun run build`)
- Package manager: Bun (`bun.lock` committed)

## 4. Architecture

### Request flow
1. Mobile sign-in (`(auth)/sign-in.tsx`) uses the native Google SDK (`GoogleSignin.configure({ webClientId })`, `signIn()`) to mint a Google ID token, then `authClient.signIn.social({ provider: "google", idToken: { token } })` creates the Better Auth session; the session token persists in SecureStore (expoClient plugin, `storagePrefix: "nutrisnap"`).
2. `mobile/src/app/(app)/(tabs)/index.tsx` normalizes the pick (`prepareMealImage`: ≤1024px JPEG) → `POST /api/uploads/presign` → PUTs the JPEG straight to private R2 via the presigned URL → `POST /api/aifood` (`{imageKey}`).
3. Server `server/src/app.ts` — middleware order matters: `cors()` → `app.all("/api/auth/*", toNodeHandler(auth))` (Better Auth must read the raw stream, so it mounts BEFORE `express.json`) → `express.json({limit:"10mb"})` → `requestLogger` → `/health` → `/api` → `notFoundHandler` → `errorHandler`.
4. `POST /api/aifood` chain: `requireAuth` (401 if missing) → `analyzeMealRateLimiter` (20 req/hour, key = `userId` or `ipKeyGenerator(ip)`) → HEAD-checks the R2 object (422 if missing/too large) → creates `QUEUED` `MealAnalysis` row → BullMQ enqueue → `202 {analysisId, status}`. If enqueue fails, mark the row failed only while still queued and return 503 when that update succeeds.
5. Worker (`src/workers/meal-analysis.workers.ts`, concurrency 3) downloads from R2 → `aiService.analyzeMeal` (same retry/parse/validate pipeline, now returns structured `analysis` + `message`) → persists `SUCCEEDED` row (nutrition columns + formatted `message`) or `FAILED` with user-facing error; provider failures throw so BullMQ retries (4 attempts, exponential backoff; the final attempt also records `FAILED` + user-facing error on the row).
6. Mobile polls `GET /api/aifood/:id` (2.5s interval, four-minute deadline including stalled requests, retries transport failures and HTTP 502/503/504 in `meals-api.ts`) → on `SUCCEEDED` renders `message` via the existing `extractJsonBlock`/`parseNutritionData`/`extractMarkdown` path (score circle + macro rows + Markdown). `GET` also returns a fresh short-lived `imageUrl` (presigned R2 GET).
7. History tab (`(tabs)/history.tsx`) loads newest-first pages via `GET /api/aifood?page=&limit=` (offset, max 50; `listUserAnalyses` uses the existing `(userId, createdAt)` index — no migration) → rows show thumbnail (`imageUrl`, hidden on error), score chip, summary, date; tap pushes `meal/[id].tsx` which re-fetches `GET /api/aifood/:id` and renders the shared `MealResultCard`. Profile shows aggregate stats via `GET /api/aifood/stats` (`getUserMealStats`: single `$transaction`, UTC-day streaks) in a stats card (mount + focus refetch via `authRef`). Meal detail has a delete button (`DELETE /api/aifood/:id` → `router.back()`, list refreshes on focus). Profile shows stats + support rows + Sign Out only — account deletion is not offered in-app; the web site's delete-account page (email flow) covers it and the server `DELETE /api/account` endpoint remains for erasure requests.
8. Worker also runs repeatable sweeps (scheduled at boot): stalled `QUEUED/PROCESSING` rows older than 30 min → `FAILED`; unreferenced R2 objects older than 24 h → deleted (daily, through the final page). Worker status writes match only queued or processing rows so a late worker cannot overwrite a terminal result.
9. Sign-up is implicit: the first Google sign-in creates the Better Auth `user` row; `requireAuth` reads the session's user id into `req.auth` for every API call, so FK constraints always hold. There are no webhooks.

### Boundaries
- Mobile never calls the AI provider or R2 directly except via server-issued short-lived presigned URLs; all AI goes through the job pipeline.
- Postgres persists Better Auth `user`/`session`/`account`/`verification` + `meal-analyses`; Redis holds BullMQ jobs; R2 holds private images (never public). Auth state lives in Better Auth (Postgres-backed session; the token is stored client-side). `GET /health` is unauthenticated, excluded from request logs (`request-logger.middlewares.ts:15`).
- Validation is duplicated: client (`mobile/src/lib/nutrition.ts`, `meals-api.ts`, `config/env.ts`) and server (Zod schemas) — keep in sync.

## 5. Development Workflow

### Install

```bash
# mobile (Expo) — from mobile/
npm install

# server (Bun) — from server/
bun install
# alternative if Bun unavailable: npm install

# web (Vite site) — from web/
bun install
```

### Run

```bash
# mobile — from mobile/
npm start              # expo start (then press a/i/w)
npm run android        # expo start --android
npm run ios            # expo start --ios
npm run web            # expo start --web

# server — from server/
bun --watch src/index.ts   # npm run dev
bun src/index.ts           # npm run start (prod)
bun --watch src/workers/meal-analysis.workers.ts  # npm run dev:worker (BullMQ, needs Redis up)
# If Bun task runner not available, use npx bun or node with tsx equivalent

# web — from web/
bun run dev        # vite dev server with HMR
bun run build      # tsc -b && vite build → dist/
bun run preview    # serve dist/ locally
# Deploy: upload dist/ to any static host. Routes are hash-based
# (#/, #/privacy, #/delete-account) so no server rewrites are needed.
```

Prisma (from `server/`, DB must be up — see root `docker-compose.yml`):

```bash
$env:DATABASE_URL="postgresql://myuser:mypassword@localhost:5432/nutrisnap"
bunx --bun prisma migrate dev --name <name> --config prisma7.config.ts
bunx --bun prisma generate --config prisma7.config.ts  # or: npm run prisma:generate
```

Mobile requires env before start (see §10). Server reads `.env.development` (or `.env.production` when `NODE_ENV=production`) via `dotenv` in `server/src/config/env.config.ts:1`.

### Deploy (Docker — server to VPS)

CI/CD mirrors studybuddy: push to `main` (server paths) → `.github/workflows/docker-publish.yml` builds `server/Dockerfile`, pushes `irfan140/nutrisnap-server:latest` + `:sha-<short>` to Docker Hub → SSH deploy runs `pull` + `up -d` in `/opt/apps/nutrisnap` (no `--build`; `migrate` applies pending Prisma migrations before `api`/`worker` start). Required Actions secrets: `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`.

VPS one-time setup (`/opt/apps/nutrisnap`, project `nutrisnap-prod`):

```bash
cp server/.env.example server/.env.production  # fill secrets, NODE_ENV=production
# Point at the compose services (see .env.example "Production" block):
# DATABASE_URL=postgresql://myuser:mypassword@postgres:5432/nutrisnap
# REDIS_URL=redis://redis:6379 (or redis://:password@redis:6379 with REDIS_PASSWORD)
# Optional REDIS_PASSWORD is consumed by the redis service (maxmemory 256mb, allkeys-lru).
# Caddyfile: nutrisnap-server.irfan.bond { reverse_proxy nutrisnap-server:3000 }
# (api joins external `caddy_network`; reload Caddy after editing)
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d  # migrate → api + worker
curl https://nutrisnap-server.irfan.bond/health  # expect {"status":"ok"}
docker compose -f docker-compose.prod.yml logs -f api worker
```

`server/Dockerfile` (`oven/bun:1-slim`, frozen install, `prisma generate` at build with a placeholder `DATABASE_URL`) is shared by all three roles. Data lives in `postgres_data`/`redis_data` volumes. Rollback: `up -d` pinned to the previous `:sha-*` tag.

### Build / Deploy (EAS)

```bash
# from mobile/
npm run build:dev          # eas build --profile development --platform android
npm run build:preview      # eas build --profile preview --platform android
npm run build:prod         # eas build --profile production --platform android
npm run build:prod:ios     # eas build --profile production --platform ios
npm run build:prod:all     # eas build --profile production --platform all
npm run update:preview     # eas update --channel preview --environment preview
npm run update:prod        # eas update --channel production --environment production
npm run submit:prod        # eas submit --profile production --platform android
```

EAS projectId `d985a44e-3da0-457d-a618-aaaf8a077bf8`, runtimeVersion policy `appVersion` (`mobile/app.config.ts:79-84`). Build profiles defined in `mobile/eas.json:6-21`.

### Lint / Typecheck / Doctor

```bash
# mobile — from mobile/
npm run lint        # expo lint (eslint-config-expo flat)
npm run typecheck   # tsc --noEmit
npm run doctor      # npx expo-doctor
npm run check       # typecheck && lint && doctor (compound)

# server — from server/
npm run typecheck   # tsc --noEmit
npm run lint        # eslint src --max-warnings 0
npm run format:check  # prettier --check
# or: bun tsc --noEmit

# web — from web/
bun run build   # tsc -b && vite build (typecheck + bundle)
bun run lint    # oxlint, must pass with zero warnings
```

No test script exists in this repo (verified `mobile/package.json`, `server/package.json` — no jest/vitest). Do not assume tests.

## 6. Coding Conventions

- **TypeScript strict** — both `tsconfig.json` set `strict:true`, `noUncheckedIndexedAccess:true`. Fix type errors rather than suppressing. Server uses `verbatimModuleSyntax` + `.js` extension imports.
- **Absolute imports (mobile)** — use `@/src/...` alias (`mobile/tsconfig.json:5` `@/* -> ./*`). Prefer `@/src/...` over deep relative paths for cross-directory imports. Server uses relative `./...js` ESM imports.
- **Validation with Zod** — MUST validate all external input with Zod. Client: `mobile/src/lib/nutrition.ts` (apiErrorSchema/analyzeResponseSchema), `mobile/src/lib/meals-api.ts` (presign/enqueue/poll/history/stats schemas), `mobile/src/config/env.ts` (EXPO_PUBLIC_* env; invalid config throws on startup). Server: `server/src/schemas/meal.schemas.ts`, `server/src/schemas/nutrition.schemas.ts`, `server/src/config/env.config.ts` (BETTER_AUTH_*/GOOGLE_* + all env). Use `safeParse`, return first issue message on 400.
- **Error handling** — Mobile: `index.tsx` orchestrates presign → PUT → enqueue → poll, handles 401 (signOut), non-ok JSON via `apiErrorSchema`, `AUTH_EXPIRED`/timeout via user-facing error modal + haptics; stale attempts ignored via `attemptRef`. Server: `202` on enqueue; `GET /:id` returns `QUEUED|PROCESSING` (200), `SUCCEEDED` (200 + `message`), `FAILED` (422 + `error`), `404` on foreign id; `503` when R2 is unconfigured; `error.middlewares.ts` handles `entity.too.large` → 413 and logs via `req.log ?? logger`.
- **API conventions** — JSON over HTTPS; `POST /api/uploads/presign` (no body) → `{key, uploadUrl, expiresInSec}`; `POST /api/aifood` body `{imageKey: string}` (must be under caller's `meals/<userId>/` prefix) → `202 {analysisId, status}`; `GET /api/aifood/:id` → status/result; `GET /api/aifood?page=&limit=` → `{items, page, limit, total}` history page (light rows, no `message`); `GET /api/aifood/stats` → `{total, succeeded, failed, averageHealthScore, currentStreak, bestStreak, lastAnalyzedAt}` (declared before `/:id` so `stats` never matches the param); `DELETE /api/aifood/:id` → `204` (removes the job best-effort, deletes the row, then checks for other references before deleting the R2 object); `DELETE /api/account` → `204` (full erasure: jobs + objects + rows + Better Auth user, data-first). Health check `GET /health → {status:"ok"}`.
- **Logging** — Use `server/src/utils/logger.utils.ts` (pino). Request logger adds `userId` prop, auto-ignores `/health`, maps 5xx→error/4xx→warn. Never log `Authorization`/`Cookie` (redacted). Client uses `console.error`/`console.warn` only in `__DEV__` / catch blocks — and never for a `UserFacingError` (expected outcome already shown in UI).
- **Naming** — Components `PascalCase` (`PrimaryButton.tsx`), hooks `useXxx`, route groups `(auth)`/`(app)`/`(tabs)`, Zod schemas `xxxSchema`, logger `logger`, env `env`.
- **Styling** — Inline `StyleSheet.create` with theme tokens; never hardcode colors — use `useTheme().colors` + `radius`/`spacing` from `mobile/src/theme/index.tsx`. Dark/light variants required if adding UI.
- **Web UI** — shadcn-style primitives only (`components/ui/button.tsx`, `ui/card.tsx`, `ui/badge.tsx` + `cn()`); emerald/slate Tailwind palette matching mobile theme (`primary #10B981`); icons from `lucide-react`, brand/store marks via local `GithubIcon`/`PlayStoreIcon`. Shared constants (URLs incl. `playStoreUrl`, email, dates) live in `web/src/lib/site.ts`. Navigate via `routeHref`/`navigateToSection` from `web/src/lib/router.ts` — never hardcode `#/...` hashes. Relative imports (no alias).
- **Exports** — Prefer factory functions (`createAiController`, `createMealAnalysisModel`, `createAiService`) for testability/DI over singletons, except exported singleton `aiService` in `services/meal-analysis.services.ts:319` for wiring.

## 7. AI/Agent Development Rules

- **MUST inspect existing code before adding abstractions** — read target file + neighbours (e.g., existing `utils/image.utils.ts`, `theme/index.tsx`) and reuse.
- **MUST reuse existing utilities/components** — `PrimaryButton`, `FormInput`, `Typography`, `useTheme`, `healthScoreColor`, `parseNutritionData`, `prepareMealImage`, `pollAnalysisUntilDone`, `fetchMealsPage`, `fetchMealsStats`, `deleteMealAnalysis`, `parseResultMessage`, `UserFacingError`, `MealResultCard`, `GoogleSignInButton`, `useAnalyzeMeal`, `useMealHistory`, `useMealDetail`, `useMealStats`, `useDeleteMeal`, `toImageDataUri`/`detectImageMimeType`, `logger`, `asyncHandler`, `enqueueMealAnalysis`, `authClient`/`getSessionToken` (`mobile/src/lib/auth.ts`), repositories (`users`, `meal-analyses`).
- **MUST preserve architecture** — schema changes via Prisma migrate (never hand-edit migrations); do not add another auth provider or call the AI provider from mobile. Keep middleware order in `server/src/app.ts` (`/api/auth` handler before `express.json`) and rate-limit keying (`userId ?? ip`).
- **MUST keep changes scoped** — modify only files required by the task. Do not reformat unrelated files, bump deps, or regenerate `expo-env.d.ts`/`dist/`.
- **SHOULD avoid new dependencies** — prefer existing libs (Zod, LangChain, Pino). If a dep is required, justify and use the lightest ESM-compatible option.
- **MUST never expose secrets** — do not log `OPENAI_API_KEY`/`BETTER_AUTH_SECRET`/`GOOGLE_CLIENT_SECRET`, never commit `.env.local`/`.env.production`/any `.env` containing values, never inline secrets in code or docs.
- **MUST validate env** — add new env vars to `mobile/src/config/env.ts` or `server/src/config/env.config.ts` with Zod; update `.env.example` accordingly (values empty).
- **MUST follow existing patterns** — factory `createX`, `safeParse` + early return, haptics + a11y props on mobile touchables.
- **Types live in `src/types/`** — hand-written shared types go in dedicated `*.types.ts` files (`meal-analysis`, `nutrition`, `r2`) plus `express.types.d.ts` for the `req.auth` augmentation (`server/src/types/express.types.d.ts`). Zod-inferred types (`z.infer`) stay co-located with their schemas; never import runtime values into `types/` (use `import type` only).

## 8. Mobile Development

- **Expo Router** — File-based; groups `(auth)` and `(app)` are route groups (parentheses stripped). `_layout.tsx` per group handles auth gating (`authClient.useSession()` → `isPending` spinner, `data: session` presence + `Redirect`). Tabs defined in `(tabs)/_layout.tsx` with `Tabs`, `screenListeners.tabPress → Haptics.selectionAsync()`, absolute floating tabBar style. Enable `typedRoutes:true` + `reactCompiler:true` (`app.config.ts`) — typed `Link` hrefs required.
- **Better Auth (Google-only)** — `authClient` singleton in `mobile/src/lib/auth.ts` (`createAuthClient` + `expoClient({ scheme: "nutrisnap", storagePrefix: "nutrisnap", storage: SecureStore })`, `baseURL` = `AUTH_URL`). Sign-in uses the native Google SDK (`GoogleSignin.configure({ webClientId })` at module scope → `hasPlayServices` → `signIn()` → `isSuccessResponse`/`isCancelledResponse`) and posts `authClient.signIn.social({ provider: "google", idToken: { token } })`; no email/password exists. Refresh the shared session after social sign-in so the route guards observe it. Send `Authorization: Bearer ${await getSessionToken()}` for API calls (prefers `__Secure-better-auth.session_token` and falls back to `better-auth.session_token`). On 401/missing token, `authClient.signOut()` and show a user-facing message. Native Google sign-in needs a dev/preview build — Expo Go is unsupported (RNGS native module); the RNGS config plugin only applies in `app.config.ts` when `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME` is set (iOS).
- **Image flow** — `expo-image-picker` with `quality:1`, `allowsEditing:true`. A source chooser offers camera (`launchCameraAsync` + `requestCameraPermissionsAsync`) or gallery (`launchImageLibraryAsync` + `requestMediaLibraryPermissionsAsync`). Normalize via `prepareMealImage` (`meal-image.ts`: ≤1024px JPEG via `expo-image-manipulator`, also converts HEIC) → `POST /api/uploads/presign` → PUT via `expo-file-system/legacy` `uploadAsync` (`BINARY_CONTENT`, `Content-Type: image/jpeg`) → `POST /api/aifood` → poll with `pollAnalysisUntilDone` (`meals-api.ts`). Native camera/photo permissions come from the `expo-image-picker` plugin entry in `app.config.ts` (`microphonePermission: false`) — changing it requires a new dev-client build, OTA cannot deliver it. Server caps uploads at 5 MiB (`lib/r2.lib.ts`); presigned PUT URLs expire in 5 min.
- **Data fetching** — TanStack Query throughout (`src/hooks/`: `useAnalyzeMeal` mutation for presign→PUT→enqueue→poll, `useMealHistory` infinite query, `useMealDetail`/`useMealStats` queries, `useDeleteMeal` mutation). Cache keys scoped per Better Auth `session.user.id` (`["meals",…]`, `["meal",…]`, `["meal-stats",…]`); analyze/delete mutations invalidate `["meals"]` + `["meal-stats"]`. 401 surfaces as `AUTH_EXPIRED` (see `isAuthExpired`) for screens to sign out on (`authClient.signOut()`). Focus refetch via `useFocusEffect`; depend on destructured stable query methods, never the whole result object (loop risk). Result `message` still renders via the `nutrition.ts` path. If adding hooks, co-locate in `src/hooks/`.
- **UI / Theme** — `ThemeProvider` (`src/theme/index.tsx:148`) reads `SecureStore` key `nutrisnap_theme_mode`, syncs with `useColorScheme`, exposes `colors`, `isDark`, `cardShadow`/`buttonShadow`, `setThemeMode`. Use `lightColors`/`darkColors` tokens; helpers `healthScoreColor(score, colors)` / `scoreLabel(score)`. All screens use `SafeAreaView` + `useSafeAreaInsets`. Apply `buttonShadow`/`cardShadow` from theme (light vs dark variants at `theme/index.tsx:96-114`).
- **OTA** — `useOTAUpdate` (`src/hooks/useOTAUpdate.ts`) wraps `expo-updates` with cooldown 30 min, auto-download, AppState foreground check. Displayed via `OTAUpdatePrompt` component. Do not break the `isUpdatePending`/`isUpdateAvailable` flow.
- **Observability** — `AppMetricsRoot.wrap(Layout)` + `AppMetrics.markInteractive()` (`_layout.tsx:26`). Keep for cold-start metrics.
- **Accessibility** — Provide `accessibilityRole`, `accessibilityLabel`, `accessibilityHint`, `accessibilityState`, `hitSlop ≥ 4-8`, `textContentType`, `returnKeyType`. Follow `GoogleSignInButton.tsx` pattern.
- **Config** — Dynamic `app.config.ts` variant switching via `EAS_BUILD_PROFILE` env (`development|preview|production`) controls `name`/`android.package`/`slug`. `extra.eas.projectId` + `updates.url` required for OTA. Do not hardcode variant values elsewhere.

## 9. Backend Development

- **Structure** — Thin routes → controllers → services → AI/model. Routes wire deps (`routes/meal-analysis.routes.ts:8` `createAiController()` with injectable `MealAnalysisDeps`). Controllers are pure request/response + Zod parse; services own retry/business logic.
- **Auth** — Better Auth serves itself on `app.all("/api/auth/*", toNodeHandler(auth))` (`app.ts:16`); that mount must stay before `express.json`. `requireAuth` (`middlewares/auth.middlewares.ts:15`) resolves the session via `auth.api.getSession({ headers: fromNodeHeaders(req.headers) })` — valid with `Authorization: Bearer <session token>` thanks to the `bearer()` plugin — and sets `req.auth` (typed via `types/express.types.d.ts`), 401 if absent, `next(err)` on lookup failures.
- **Rate limiting** — `analyzeMealRateLimiter` (`middlewares/rate-limit.middlewares.ts:11`): 20 req / 1 h, `keyGenerator: req.auth?.userId ?? ipKeyGenerator(ip)`, `standardHeaders draft-8`. Order after `requireAuth` so userId is available. Cheap reads use `listMealsRateLimiter` (120/hr) and presign uses `uploadPresignRateLimiter` (60/hr), same file/keying. Account erasure uses strict `accountDeleteRateLimiter` (10/hr).
- **Validation** — `enqueueMealAnalysisSchema` (`schemas/meal.schemas.ts:4`) enforces non-empty `imageKey`; controller additionally checks the key prefix (`isUserImageKey`), R2 HEAD existence and `MAX_UPLOAD_BYTES` (5 MiB). Image helpers in `utils/image.utils.ts` sniff magic bytes (JPEG/PNG/WebP/GIF), handle `data:image/...;base64,` prefixes. Controller maps outcomes to status codes (422 for invalid-image/not-food/invalid-ai-response, 502 for provider-failure).
- **AI** — `ChatOpenAI` (`lib/openai.lib.ts:4`) configured from env (`OPENAI_API_KEY`, `OPENAI_VISION_MODEL`, `AI_TEMPERATURE`, timeout 30s). Prompt section in `services/meal-analysis.services.ts:21` forces raw JSON only. Parser section (`parseNutritionText`, `:88`) tries 3 strategies (`tryExtractJson`, ` ```json ``` `, ` ``` ``` `) and validates via `nutritionAnalysisSchema`. Helpers `isFoodAnalysis`/`formatNutritionMessage` produce the wire format consumed by mobile.
- **Retry** — `services/meal-analysis.services.ts:220` `invokeWithRetry` retries 3× with exponential backoff (`BASE_DELAY_MS 1s`), special-cases 429/`rate_limit` and `retry-after` header. Logs each retry via `logger.warn`.
- **Error & logging** — `error.middlewares.ts:17` maps `entity.too.large` → 413, logs unhandled via `req.log ?? logger` with method/url/err, returns 500 generic. `request-logger.middlewares.ts` uses `pino-http`, ignores `/health`, adds `userId`. `logger.utils.ts:17` uses `pino` with `LOG_LEVEL`, `isoTime`, redacts auth/cookie, pretty-prints only when `NODE_ENV=development`.
- **CORS/Body** — `cors()` default allow; `app.all("/api/auth/*", toNodeHandler(auth))` must precede `express.json({limit:"10mb"})` (Better Auth reads the raw request stream; body parsers would consume it). JSON errors handled by `errorHandler`.
- **Do not** bypass Zod, lower `MAX_UPLOAD_BYTES` (`lib/r2.lib.ts`) without updating mobile prep size, or increase `json limit` beyond rate-limit intent.
- **Jobs** — BullMQ queue `meal-analysis` (`queues/meal-analysis.queues.ts`): job id = `MealAnalysis` row id (idempotent), 4 attempts with exponential backoff, `removeAnalysisJob` for deletions. Processor (`processors/meal-analysis.processors.ts`) downloads from R2 → `aiService.analyzeMeal` → persists row; terminal failures via `UnrecoverableError`, transient provider failures rethrown for retry (final attempt marks the row `FAILED`), missing-row P2025 treated as done (user deleted mid-flight). Maintenance (`processors/maintenance.processors.ts`, repeatable via `upsertJobScheduler` at worker boot): stalled → `FAILED` (15m cadence, 30m threshold), orphans older than 24h deleted (daily, through the final page). Worker entry `workers/meal-analysis.workers.ts` (concurrency 3, graceful SIGTERM/SIGINT).
- **Storage** — Private R2 bucket, never public. `lib/r2.lib.ts`: `buildMealImageKey` (`meals/<userId>/<uuid>.jpg`), `isUserImageKey` prefix guard, short-lived presigned PUT (`R2_PRESIGN_PUT_TTL_SEC`) / GET (`R2_PRESIGN_GET_TTL_SEC`), `deleteObject(s)` + paged `listObjects` for erasure/sweeps. `isR2Configured()` gates routes with `503` when creds are absent — never log `R2_SECRET_ACCESS_KEY`.
- **DB** — Prisma 7 via `lib/prisma.lib.ts` singleton (`PrismaPg` adapter; reuse across `--watch` reloads). Data access only through `repositories/`; schema changes via `migrate dev`, never hand-edit `prisma/migrations/`. Better Auth tables (`user`/`session`/`account`/`verification`) come from `better-auth/adapters/prisma` (regenerate with the Better Auth CLI if the auth instance changes). `MealAnalysis.user` has `onDelete: Cascade` (deleting the user row wipes history).
- **Auth instance** — `auth.lib.ts` is a singleton like `prisma`/`aiService`: `betterAuth({ secret, baseURL, trustedOrigins, database, socialProviders, plugins: [bearer(), expo()] })`, `emailAndPassword disabled`, Google-only. It backs both the HTTP handler in `app.ts` and `auth.api.getSession` in `requireAuth`. Missing `GOOGLE_CLIENT_ID/SECRET` keeps the server bootable; the social endpoints then return `PROVIDER_NOT_FOUND`.

## 10. Environment Variables and Secrets

- **Files** — `mobile/.env.example` and `server/.env.example` are templates (commit). Actual values live in `mobile/.env.local` and `server/.env.development` (+ `server/.env.production`) — these are **ignored** (`mobile/.gitignore:34-45`, `server/.gitignore:18-24`) and MUST NOT be committed. Server loads via `dotenv` (`server/src/config/env.config.ts:1`); mobile vars are injected at build via Expo (`EXPO_PUBLIC_*`).

- **Mobile (`mobile/src/config/env.ts`)**
  - `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` — optional in the Zod schema, but Google sign-in shows a user-facing "Setup required" alert without it (native ID-token audience; verified server-side against `GOOGLE_CLIENT_ID`).
  - `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` — optional; Android resolves the OAuth client itself (package + SHA-1 registered in Google Cloud).
  - `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME` — **build-time only** (not read by `env.ts`): when set, `app.config.ts` applies the `@react-native-google-signin/google-signin` config plugin with it.
  - `EXPO_PUBLIC_SERVER_URL` — optional, valid URL. Example: `http://192.168.x.x:3000` (LAN IP for device). Validation throws `Invalid environment configuration` on startup if invalid.

- **Server (`server/src/config/env.config.ts:11-40`)**
  - `PORT` — int positive, default `3000`.
  - `NODE_ENV` — `development|test|production`, default `production` (logger uses raw `process.env.NODE_ENV` for pretty vs JSON).
  - `LOG_LEVEL` — `fatal|error|warn|info|debug|trace`, default `info`.
  - `OPENAI_API_KEY` — **required**.
  - `OPENAI_VISION_MODEL` — default `gpt-4o-mini`.
  - `AI_TEMPERATURE` — 0–2, default `0.3`.
  - `AI_MODEL_PROVIDER` — default `openai` (logged in analysis completion).
  - `BETTER_AUTH_SECRET` — **required**, min 32 chars (Better Auth signing/encryption key material).
  - `BETTER_AUTH_URL` — optional public origin (e.g. `https://nutrisnap-server.irfan.bond`); falls back to `http://localhost:<PORT>`.
  - `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` — optional (server still boots without them; the social endpoints return `PROVIDER_NOT_FOUND` until set). Google only.
  - `DATABASE_URL` — **required** (e.g. `postgresql://myuser:mypassword@localhost:5432/nutrisnap` from root `docker-compose.yml`).
  - `REDIS_URL` — default `redis://localhost:6379`.
  - `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET` — optional; upload/analysis routes return `503` until set. Never log the secret.
  - `R2_PRESIGN_PUT_TTL_SEC` — default `300`. `R2_PRESIGN_GET_TTL_SEC` — default `900`.

- **Rules**
  - MUST add new vars to the appropriate `config/env.ts` Zod schema and `.env.example` (leave value empty).
  - MUST use `EXPO_PUBLIC_` prefix for any mobile-exposed var (Expo requirement).
  - NEVER echo, log, or commit actual secret values.

## 11. Agent Skills

- `skills-lock.json` (`version:1`) is **committed** — it pins exact skill versions + hashes. `AGENTS.md` MUST NOT duplicate individual skill docs.
- `.agents/` is **ignored** (`/.agents/` in root `.gitignore:1`) — contains locally installed skill content (` .agents/skills/<name>/SKILL.md`). Agents should not commit it.
- To restore skills after clone, use the skills installer that owns `skills-lock.json` (e.g., the project's `skills` / `opencode` CLI — check `README` or `skills --help`). Do not hand-edit `skills-lock.json` hashes; let the installer sync it.
- Reference skill `SKILL.md` files under `.agents/skills/<name>/` for detailed workflows (Clerk, Expo Router, EAS, etc.) when needed.

## 12. Git and Change Management

- **Branching** — `main` and `dev` exist (`git branch -a` shows `remotes/origin/main`, `remotes/origin/dev`, `HEAD -> origin/main`; active local is `dev`). No branch convention documented beyond `dev` as integration branch (merges like `Merge pull request #24 from Irfan140/dev`). Prefer feature branches off `dev` unless instructed otherwise.
- **Commit style** — Conventional-ish prefixes observed: `feat:`, `refactor:`, `chore:` with descriptive body (e.g., `chore: ignore installed agent skills`). Keep commits scoped.
- **Status before commit** — Verify `git status` / `git diff --stat` — only stage intended files; never stage `.env.local`, `node_modules/`, `dist/`, `.expo/`.
- **Ignored** — Root `.agents/`; mobile `node_modules/`, `.expo/`, `dist/`, `web-build/`, `expo-env.d.ts`, native keys (`*.jks`, `*.p8`, `*.mobileprovision`), `*.tsbuildinfo`, auto-generated `ios/`/`android/`; server `node_modules/`, `out/`, `dist/`, `coverage/`, `logs/`, dotenv locals, `.cache/`; web `node_modules/`, `dist/` (see `web/.gitignore`).
- **Generated** — Do not hand-edit `expo-env.d.ts`, `dist/`, `node_modules/` or commit them. `app.config.ts` is source of truth for `app.json`.

## 13. Verification Checklist

Run **only** checks that exist; skip absent ones (no tests).

- [ ] **Typecheck**
  ```bash
  # mobile
  cd mobile && npm run typecheck
  # server
  cd server && npm run typecheck
  # or bun tsc --noEmit
  ```
- [ ] **Lint**
  ```bash
  cd mobile && npm run lint
  cd server && npm run lint       # eslint --max-warnings 0
  cd server && npm run format:check  # prettier
  ```
- [ ] **Expo doctor** (mobile)
  ```bash
  cd mobile && npm run doctor
  # or: cd mobile && npm run check   # runs all three
  ```
- [ ] **Build dry-run / EAS validation** (if modifying `app.config.ts`/`eas.json`)
  ```bash
  cd mobile && npx expo-doctor && npx eas build --help >/dev/null
  ```
- [ ] **Server smoke**
  ```bash
  cd server && bun src/index.ts   # verify /health
  curl http://localhost:3000/health  # expect {"status":"ok"}
  cd server && bun src/workers/meal-analysis.workers.ts  # worker connects to Redis, no crash
  ```
  Without R2 creds, `POST /api/uploads/presign` must return `503` (not crash). `curl http://localhost:3000/api/auth/ok` must return `{"ok":true}`; protected endpoints (`GET /api/aifood`, `POST /api/aifood`) return `401` without a session token and with a bogus Bearer token; without Google creds, `POST /api/auth/sign-in/social` returns a `PROVIDER_NOT_FOUND` error (graceful).
- [ ] **Migration check** (if touching `prisma/schema.prisma`)
  ```bash
  cd server && bunx --bun prisma migrate dev --name <name> --config prisma7.config.ts
  ```
- [ ] **Docker prod** (if touching `server/Dockerfile` / `docker-compose.prod.yml`)
  ```bash
  docker build -t nutrisnap-server:verify -f server/Dockerfile server/
  docker compose -f docker-compose.prod.yml config  # needs server/.env.production present
  ```
- [ ] **Mobile manual**  - Expo start loads without `Invalid environment configuration` error. Native Google sign-in requires a dev/preview build — Expo Go crashes on the RNGS native module.
  - Tap "Sign in with Google" → native Google account chooser → app lands on Home with a session; `GET /api/aifood` returns 200 with the session token, 401 without.
  - History tab lists past analyses (thumbnail, score, date) → tap opens detail with full breakdown; pull-to-refresh + paging work.
  - Profile stats card shows totals, average score, streaks (zeros + hint when empty).
  - Meal detail delete removes the row (list refreshes on return).
  - Sign-out clears the session (restart the app → still signed out); session survives app restart while signed in (SecureStore).
  - Tab press triggers haptics; the Home top-right avatar opens Settings (stack screen) and the theme picked there (System/Light/Dark) persists via SecureStore. No Settings tab in the tab bar.
- [ ] **Web manual** — `bun run dev` loads without errors; home sections, `#/privacy`, and `#/delete-account` all render; header/footer nav works on mobile (hamburger) and desktop; `bun run build` + `bun run lint` pass clean.
- [ ] **No secrets/ignored files staged** — `git status --ignored` shows `.env.local`/`.agents/` not staged.
- [ ] **No `AGENTS.md` invented conventions** — every rule references an existing file/pattern.

