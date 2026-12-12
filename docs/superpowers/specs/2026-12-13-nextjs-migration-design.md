# Next.js Migration Design — Flyers Vocab Master

Date: 2026-12-13
Status: Approved by user (in-chat), pending spec review

## Goal

Migrate the existing Vite SPA (React 19 + TypeScript + Tailwind 4 + Firebase + Three.js) to Next.js (App Router) so the project uses a standard framework and deploys to Vercel. Keep application code and behavior identical — no route splitting, no SSR of app screens.

Non-goals:
- Splitting `App.tsx` into real routes (possible later; out of scope)
- Server-side rendering of app screens (app requires Google popup auth; client-only is correct)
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
  page.tsx                       # server component; renders <AppShell />
  app-shell.tsx                  # 'use client'; dynamic(() => import('../src/App'), { ssr: false }) + ErrorBoundary (same tree as main.tsx today)
  globals.css                    # moved from src/index.css, unchanged content
  api/
    health/route.ts              # GET → { ok: true, hasGeminiKey }
    assistant/chat/route.ts      # POST — full port of server.ts chat logic
next.config.ts                    # minimal config
src/                              # unchanged except firebase.ts env vars
public/                           # unchanged
```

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

### 7. Layout / global styles

`app/layout.tsx` carries over from `index.html` verbatim: `lang="vi"`, `<meta viewport>`, title, description, OG/Twitter tags, Google Fonts preconnect + stylesheet links, body classes `bg-[#FBF8F1] text-[#182945] antialiased selection:bg-[#1769AA]/15 selection:text-[#1769AA]`. `globals.css` imported in layout. Keep Google Fonts `<link>` approach (not `next/font`) — smallest change; `next/font` is a later optimization.

Tailwind 4: PostCSS setup (`postcss.config.mjs` with `@tailwindcss/postcss`), `globals.css` content unchanged (`@import "tailwindcss"` + `@theme` tokens).

## Error Handling

- Unchanged everywhere. Client: `ErrorBoundary` still wraps the app tree. API: same validation and error mapping as `server.ts`.
- Vercel env config: `GEMINI_API_KEY` set as server (encrypted) env var; `NEXT_PUBLIC_FIREBASE_*` as plain env vars.

## Testing / Verification

1. `npm run build` passes (includes Next type check).
2. `npm run lint` (`tsc --noEmit`) passes.
3. `npm run dev`: home screen renders, Google sign-in popup flow opens (account picker), flashcards/grammar/games screens render from the existing state routing.
4. `curl` the API routes:
   - `/api/health` → `{ ok: true, hasGeminiKey: true }` (with key set)
   - `/api/assistant/chat` happy path → 200 with all 7 fields; empty message → 400 `EMPTY_MESSAGE`; without `GEMINI_API_KEY` → 503 `MISSING_API_KEY`
5. Three.js assistant renders and animates (client-only check — no SSR crash, no hydration mismatch warnings in console).
6. Compare `git diff src/` — expected: only `src/firebase.ts` env lines changed, `src/main.tsx` deleted, `src/assets` moved. Anything else in src/ is scope creep.

## Risks

- App.tsx relies on browser-only globals — mitigated by `ssr: false` mounting.
- Vercel function limits for `/api/assistant/chat` (Gemini latency) — same as current Express; no streaming today, unchanged scope.
- If hidden runtime references to `/src/assets/...` appear at runtime, images 404 — verified absent by grep; build + smoke test catches it.
