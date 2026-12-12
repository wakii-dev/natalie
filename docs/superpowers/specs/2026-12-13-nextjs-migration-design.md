# Next.js Migration Design — Flyers Vocab Master

Date: 2026-12-13
Status: Approved by user (in-chat); scope extended same day: real routes per screen (user decision, supersedes the original single-page scope)

## Goal

Migrate the existing Vite SPA (React 19 + TypeScript + Tailwind 4 + Firebase + Three.js) to Next.js (App Router) so the project uses a standard framework and deploys to Vercel, AND give each screen a real URL path (route normalization). App screens render client-only (no SSR of app UI) — the app requires Google popup auth and is state-heavy.

Non-goals:
- Splitting `App.tsx` into separate page components (views stay one React tree mounted under multiple Next.js routes — see §Route normalization)
- Server-side rendering of app screens
- Changing Firebase security rules, data model, or UI behavior
- AI Studio applet compatibility (`server.ts` Express workflow is replaced; `metadata.json` / `firebase-blueprint.json` are left in place, unused)

## Current State (verified 2026-12-13)

- Vite 8 SPA, entry `index.html` → `src/main.tsx` → `src/App.tsx` (~3090 lines, state-based view switching, no router)
- `server.ts` (Express, 338 lines): dev middleware + static prod serving + two endpoints:
  - `GET /api/health` → `{ ok, hasGeminiKey }`
  - `POST /api/assistant/chat` → Gemini proxy: input sanitization, companion system prompt (Vietnamese persona), JSON response schema (replyVi, englishPhrase, emotion, action, moodDelta, suggestedAction, suggestedActionLabel), 1 retry on transient errors (429/503/500/fetch), error mapping (API_KEY_INVALID/PERMISSION_DENIED/RESOURCE_EXHAUSTED/UPSTREAM_ERROR)
- `src/firebase.ts`: only file reading `import.meta.env.VITE_*`, falls back to committed `firebase-applet-config.json`
- Tailwind 4 via `@tailwindcss/vite`; `src/index.css` has `@import "tailwindcss"` + `@theme` font tokens
- Fonts loaded via Google Fonts `<link>` in `index.html` (Bricolage Grotesque, Plus Jakarta Sans, JetBrains Mono)
- `src/assets/images/` exists on disk; no code references `src/assets` (grep verified). `public/assets/aistudio/` holds referenced images.
- No `@/` alias usage in src (alias configured but unused)
- Auth: Firebase client SDK, `signInWithPopup`, Google Classroom OAuth scopes (`src/firebase.ts`)

## Target Architecture

```
app/
  layout.tsx                     # <html lang="vi">, metadata (title/desc/OG/Twitter), Google Fonts <link>, body classes from index.html
  page.tsx                       # home — renders <AppShell />
  app-shell.tsx                  # 'use client'; dynamic(() => import('../src/App'), { ssr: false }) + ErrorBoundary (same tree as main.tsx today)
  globals.css                    # moved from src/index.css, unchanged content
  deck/[...deckPath]/page.tsx    # study (deck) — catch-all: deck ids may contain slashes
  assignment/[assignmentId]/page.tsx  # study (assignment)
  class/[classId]/lesson/[lessonId]/page.tsx    # lesson view
  class/[classId]/worksheet/[worksheetId]/page.tsx  # worksheet view
  review/page.tsx                # review (tab param)
  grammar/page.tsx               # grammar (topic param)
  admin/page.tsx                 # admin
  join/[code]/page.tsx           # join class by code
  api/
    health/route.ts              # GET → { ok: true, hasGeminiKey }
    assistant/chat/route.ts      # POST — full port of server.ts chat logic (executed via cc-driver)
next.config.ts                    # minimal config
src/                              # unchanged except firebase.ts env vars + deckCodec.ts route functions
public/                           # unchanged
```

All page routes render the same `<AppShell />` (one client-side React tree). Next.js supplies the URL; `App` continues to own view switching via its existing `AppRoute` state machine.

## Route Normalization

Today the app routes via query params parsed by `readAppRoute()` (`src/utils/deckCodec.ts:280`) and every URL is produced by the `build*Url()` functions in the same file (85 call sites across `src/App.tsx`, `TeacherGrammarPanel.tsx`, `TeacherCurriculumFlowPanel.tsx`, `GoogleClassroomHub.tsx`). Navigation is `history.pushState` in `navigateTo` (`src/App.tsx:1148`).

Route map (canonical path URLs, query params kept where already param-based):

| AppRoute.view | Old URL | New URL |
|---|---|---|
| home | `/` | `/` |
| home + join | `/?join=CODE` | `/join/CODE` |
| study (deck) | `/?deck=ID&d=...&mode=...` | `/deck/ID?d=...&mode=...` |
| study (assignment) | `/?assignment=ID&class=...` | `/assignment/ID?class=...` |
| lesson | `/?class=C&lesson=L&mode=...` | `/class/C/lesson/L?mode=...` |
| worksheet | `/?class=C&worksheet=W` | `/class/C/worksheet/W` |
| review | `/?page=review&tab=...` | `/review?tab=...&level=...&class=...&unit=...&lesson=...&view=...` |
| grammar | `/?page=grammar&topic=...` | `/grammar?topic=...&class=...` |
| admin | `/?page=admin` or `/admin` | `/admin` |

Constraints:
- **Backward compatible**: `readAppRoute()` keeps parsing the old query-param URLs (bookmarks, shared links in classroom posts must keep working). Old URL → same view as new URL. Canonical builders emit only new paths.
- **One-file change**: routing state machine (`readAppRoute`, `getBasePath`, all `build*Url`) lives entirely in `src/utils/deckCodec.ts`. `navigateTo` in App.tsx is builder-agnostic (passes url string to pushState) — unchanged.
- Practice modes (`typing`, `dictation`, `choice`, `flashcards`, `wordbank`, `video`, `game`) remain `mode=` query params on study/lesson URLs — they are modes of one screen, not separate screens.
- Review tabs (`full`, `part1`, `part2`, `boards`) remain `tab=` query param on `/review`.
- Deck ids may contain slashes → `/deck/[...deckPath]` catch-all.
- `getShareOrigin()` (AI preview host logic) unchanged.
- `getBasePath()` simplifies to `/` (clean paths make the current path-stripping logic obsolete).


## Changes

### 1. Dependencies

Add: `next` (App Router), `@tailwindcss/postcss`, `postcss`.
Remove: `vite`, `@vitejs/plugin-react`, `@tailwindcss/vite`, `express`, `tsx`, `esbuild`, `dotenv`, `@types/express`.
Keep: `firebase`, `@google/genai`, `three`, `@types/three`, `motion`, `lucide-react`, `react`/`react-dom`, `tailwindcss`, `typescript`, `@types/node`, `@types/react*`, `autoprefixer`, `eslint`.

Scripts:
```json
"dev": "next dev",
"build": "next build",
"start": "next start",
"lint": "tsc --noEmit",
"clean": "rm -rf .next dist"
```
(Note: Next runs its own TypeScript check during build; `lint` script kept as-is.)

### 2. Files deleted

- `vite.config.ts` (incl. the `copy-unbundled-src-assets` plugin — see §5)
- `server.ts`
- `index.html`
- `src/main.tsx`
- `tsconfig.json` is replaced by Next-generated `tsconfig.json` (moduleResolution bundler, next plugin; no `@/` alias needed since none is used — if added later, map `@/*` appropriately)

### 3. Env vars

`.env.example`:
- `VITE_FIREBASE_API_KEY` → `NEXT_PUBLIC_FIREBASE_API_KEY` (and same rename for `AUTH_DOMAIN`, `PROJECT_ID`, `STORAGE_BUCKET`, `MESSAGING_SENDER_ID`, `APP_ID`, `FIRESTORE_DATABASE_ID`)
- `GEMINI_API_KEY` unchanged (server-only, read in Route Handler via `process.env`)

`src/firebase.ts` lines 10–25: replace `import.meta.env.VITE_X` with `process.env.NEXT_PUBLIC_X`. Fallback to `firebase-applet-config.json` unchanged.

Firebase API keys are public by design; security stays in `firestore.rules`. No change to auth flow.

### 4. API routes (port of server.ts)

**Execution note (user decision 2026-12-13): the API-route port task is executed via `cc-driver`** (headless agent CLI: `cc-driver "<prompt>" --provider claude --workdir <repo>`). The implementation plan carries the exact prompt and verification steps for that task.

`app/api/assistant/chat/route.ts`:
- Copy all logic from `server.ts` as-is: `VALID_EMOTIONS`, `VALID_ACTIONS`, `VALID_NAV_TARGETS`, `sanitizeText`, `extractGeminiErrorInfo`, context assembly, system instruction, response schema, retry loop, response shaping (clamps: emotion fallback 'talk', action fallback = emotion, moodDelta ±25, suggestedAction whitelist, label ≤40 chars)
- Express `req/res` → Next `Request`/`Response` (`export async function POST(req: Request)`); body limit: reject `Content-Length`/parsed body > 64kb equivalent (keep `JSON.stringify(body).length > 64 * 1024` check to preserve the 64kb guard)
- `app/api/health/route.ts`: `GET` → `{ ok: true, hasGeminiKey }`
- Model string `'gemini-4-hydrogen'` unchanged
- Behavior contract: same status codes, same error codes (`MISSING_API_KEY`, `EMPTY_MESSAGE`, `API_KEY_INVALID`, `PERMISSION_DENIED`, `RESOURCE_EXHAUSTED`, `UPSTREAM_ERROR`), same response shape

### 5. Assets

- `src/assets/images/` → move to `public/assets/images/` (git mv). No code references found today; moving keeps any future root-relative `/assets/images/...` URL working and removes the need for the Vite copy plugin.
- `public/` otherwise untouched (`public/assets/aistudio/` stays at the same URLs).

### 6. Client-only mounting

`app/app-shell.tsx`:
```tsx
'use client';
import dynamic from 'next/dynamic';
import { ErrorBoundary } from '../src/components/ErrorBoundary';

const App = dynamic(() => import('../src/App'), { ssr: false });

export function AppShell() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}
```
Rationale: App.tsx + components touch `window`, `localStorage`, Three.js, and `signInWithPopup` at module/effect level; `ssr: false` avoids all hydration hazards with zero code changes inside src/.

Every page route (`app/page.tsx` and the route segments from §Route Normalization) renders `<AppShell />` — the whole app is one client tree regardless of URL.

### 7. Layout / global styles

`app/layout.tsx` carries over from `index.html` verbatim: `lang="vi"`, `<meta viewport>`, title, description, OG/Twitter tags, Google Fonts preconnect + stylesheet links, body classes `bg-[#FBF8F1] text-[#182945] antialiased selection:bg-[#1769AA]/15 selection:text-[#1769AA]`. `globals.css` imported in layout. Keep Google Fonts `<link>` approach (not `next/font`) — smallest change; `next/font` is a later optimization.

Tailwind 4: PostCSS setup (`postcss.config.mjs` with `@tailwindcss/postcss`), `globals.css` content unchanged (`@import "tailwindcss"` + `@theme` tokens).

## Error Handling

- Unchanged everywhere. Client: `ErrorBoundary` still wraps the app tree. API: same validation and error mapping as `server.ts`.
- Vercel env config: `GEMINI_API_KEY` set as server (encrypted) env var; `NEXT_PUBLIC_FIREBASE_*` as plain env vars.

## Testing / Verification

1. `npm run build` passes (includes Next type check).
2. `npm run lint` (`tsc --noEmit`) passes.
3. Route parser unit tests (vitest, the only new dev dependency): `readAppRoute()` parses every new path URL AND every legacy query URL to the same `AppRoute` (table-driven: the §Route Normalization map + practice modes + review tabs + join codes + slash-containing deck ids).
4. `npm run dev`: home renders, Google sign-in popup opens, navigate through home → deck study (each practice mode) → review tabs → grammar → admin; deep-link an old query URL (`/?page=review&tab=part1`) and a new URL (`/review?tab=part1`) — same screen.
5. `curl` the API routes:
   - `/api/health` → `{ ok: true, hasGeminiKey: true }` (with key set)
   - `/api/assistant/chat` happy path → 200 with all 7 fields; empty message → 400 `EMPTY_MESSAGE`; without `GEMINI_API_KEY` → 503 `MISSING_API_KEY`
6. Three.js assistant renders and animates (client-only check — no SSR crash, no hydration mismatch warnings in console).
7. Compare `git diff src/` — expected changes: `src/firebase.ts` env lines, `src/utils/deckCodec.ts` route functions, `src/main.tsx` deleted, `src/assets` moved. Anything else in src/ is scope creep.

## Risks

- App.tsx relies on browser-only globals — mitigated by `ssr: false` mounting.
- Route rewrite is the highest-risk change (URLs shared with students via Classroom). Mitigated by keeping legacy query parsing + table-driven tests for both URL forms.
- Vercel function limits for `/api/assistant/chat` (Gemini latency) — same as current Express; no streaming today, unchanged scope.
- If hidden runtime references to `/src/assets/...` appear at runtime, images 404 — verified absent by grep; build + smoke test catches it.
