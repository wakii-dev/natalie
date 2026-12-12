# Next.js Migration + Route Normalization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate the Vite SPA to Next.js App Router and give each screen a real URL path, with zero behavior change inside `src/` other than `firebase.ts` env vars and `deckCodec.ts` route functions.

**Architecture:** One client-only React tree (`AppShell` → `App`) mounted under multiple Next.js route segments; Next supplies URLs, the existing `AppRoute` state machine keeps view switching. Express `server.ts` becomes two Route Handlers. Routing state machine (`readAppRoute` + `build*Url`) is rewritten in place in `src/utils/deckCodec.ts`, keeping legacy query URLs parseable.

**Tech Stack:** Next.js (App Router), React 19, Tailwind 4 (`@tailwindcss/postcss`), Firebase 13 client SDK, `@google/genai`, Three.js, vitest (route parser tests only).

**Spec:** `docs/superpowers/specs/2026-12-13-nextjs-migration-design.md`

## Global Constraints

- Keep application behavior identical; no UI changes.
- `src/` changes allowed ONLY in: `src/firebase.ts` (env var names), `src/utils/deckCodec.ts` (route functions), delete `src/main.tsx`, move `src/assets/` → `public/assets/`. Anything else = scope creep.
- Legacy query URLs (`/?page=review&tab=part1`, `/?deck=ID`, `/?class=C&lesson=L`, `/?page=admin`, `/?page=grammar`, `/?join=CODE`, `/?assignment=ID`, `/?class=C&worksheet=W`) must keep producing the same `AppRoute` as the new path URLs.
- Model string in the chat endpoint stays `'gemini-4-hydrogen'`; error codes (`MISSING_API_KEY`, `EMPTY_MESSAGE`, `API_KEY_INVALID`, `PERMISSION_DENIED`, `RESOURCE_EXHAUSTED`, `UPSTREAM_ERROR`) and response shape (7 fields) unchanged.
- No `next/font`, no `next/image` adoption in this migration.
- Do not touch `firestore.rules`, `firebase-applet-config.json`, `metadata.json`, `firebase-blueprint.json`.
- Node ≥ 20 (Next 15+ requirement); repo currently runs Node v24.

---

### Task 1: Next.js scaffold (app boots under Next, build passes)

**Files:**
- Modify: `package.json` (deps + scripts)
- Create: `next.config.ts`, `postcss.config.mjs`, `app/layout.tsx`, `app/globals.css`, `app/app-shell.tsx`, `app/page.tsx`
- Modify: `src/firebase.ts:10-25` (env names), `.env.example`, `.gitignore` (add `.next`)
- Move: `src/index.css` → `app/globals.css`
- Delete: `vite.config.ts`, `server.ts`, `index.html`, `src/main.tsx`

**Interfaces:**
- Produces: `AppShell` client component at `app/app-shell.tsx`, used by every route file in Tasks 1 and 4 via `import { AppShell } from '<relative>/app-shell'`.
- Produces: Firebase config sourced from `process.env.NEXT_PUBLIC_*` with existing `firebase-applet-config.json` fallback (same exports as before: `db`, `auth`, `SCOPES`, auth helpers — signatures unchanged).

- [x] **Step 1: Swap dependencies**

```bash
npm uninstall vite @vitejs/plugin-react @tailwindcss/vite express tsx esbuild dotenv @types/express
npm install next@latest
npm install -D @tailwindcss/postcss postcss vitest
```

`package.json` scripts become:
```json
"dev": "next dev",
"build": "next build",
"start": "next start",
"lint": "tsc --noEmit",
"test": "vitest run",
"clean": "rm -rf .next dist"
```

- [x] **Step 2: Config files**

`next.config.ts`:
```ts
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {};

export default nextConfig;
```

`postcss.config.mjs`:
```js
const config = {
  plugins: {
    '@tailwindcss/postcss': {},
  },
};
export default config;
```

`.gitignore`: add `.next` line next to `dist`.

- [x] **Step 3: Delete legacy entry files, move global css**

```bash
git rm vite.config.ts server.ts index.html src/main.tsx
git mv src/index.css app/globals.css
mkdir -p app/api
```

- [x] **Step 4: firebase.ts env rename** — in `src/firebase.ts`, apply the mechanical rename ONLY (6 occurrences in the `firebaseConfig` object, lines 10–25). Every fallback expression (`rawAppletConfig.*`) stays byte-identical:

| Old (`import.meta.env.` prefix) | New (`process.env.` prefix) |
|---|---|
| `VITE_FIREBASE_API_KEY` | `NEXT_PUBLIC_FIREBASE_API_KEY` |
| `VITE_FIREBASE_APP_ID` | `NEXT_PUBLIC_FIREBASE_APP_ID` |
| `VITE_FIREBASE_AUTH_DOMAIN` | `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` |
| `VITE_FIREBASE_FIRESTORE_DATABASE_ID` | `NEXT_PUBLIC_FIREBASE_FIRESTORE_DATABASE_ID` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` |
| `VITE_FIREBASE_PROJECT_ID` | `NEXT_PUBLIC_FIREBASE_PROJECT_ID` |
| `VITE_FIREBASE_STORAGE_BUCKET` | `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` |

Verify with: `grep -n "import.meta" src/firebase.ts` → no matches; `grep -c "NEXT_PUBLIC_FIREBASE" src/firebase.ts` → 7.

`.env.example` — same mechanical rename applied to every `VITE_` line; `GEMINI_API_KEY=` unchanged.

- [x] **Step 5: Layout, shell, home page**

`app/layout.tsx` (metadata + fonts carried over from `index.html` verbatim):
```tsx
import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Học cùng Ms.Như',
  description:
    'Ứng dụng luyện từ vựng và nghe chính tả tiếng Anh Prepare 3 với chế độ gõ từ, nghe viết, trắc nghiệm và thẻ ghi nhớ.',
  openGraph: {
    title: 'Học cùng Ms.Như',
    description:
      'Ứng dụng luyện từ vựng tiếng Anh Cambridge Flyers với chế độ gõ từ, trắc nghiệm, thẻ ghi nhớ và phát âm chuẩn.',
    type: 'website',
  },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#FBF8F1] text-[#182945] antialiased selection:bg-[#1769AA]/15 selection:text-[#1769AA]">
        {children}
      </body>
    </html>
  );
}
```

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

`app/page.tsx`:
```tsx
import { AppShell } from './app-shell';

export default function HomePage() {
  return <AppShell />;
}
```

- [x] **Step 6: Verify build + type check**

Run: `npm run lint && npm run build`
Expected: both pass. First `next build` auto-patches `tsconfig.json` (Next-required settings: `moduleResolution: 'bundler'`, `jsx: 'preserve'`, `.next/types` include, next plugin) — the `git add -A` in Step 8 commits the patch; do not hand-edit. If `import.meta.env` errors appear, grep confirms no remaining Vite-isms: `grep -rn "import.meta.env" src/` → no matches.

- [x] **Step 7: Smoke test dev server**

Run: `npm run dev` → open `http://localhost:3000`
Expected: home screen renders and is interactive (this alone proves App mounts client-only under Next).

- [x] **Step 8: Commit**

```bash
git add -A
git commit -m "feat: migrate build from Vite SPA to Next.js App Router"
```

---

### Task 2: Port API endpoints to Route Handlers (EXECUTED VIA cc-driver)

**Files:**
- Create: `app/api/health/route.ts`
- Create: `app/api/assistant/chat/route.ts`

**Interfaces:**
- Consumes: `process.env.GEMINI_API_KEY`, `@google/genai` (`GoogleGenAI`, `ThinkingLevel`, `Type`).
- Produces: `GET /api/health` → `{ ok: true, hasGeminiKey: boolean }`; `POST /api/assistant/chat` → same JSON contract as `server.ts` (client code in `VirtualAssistant3D.tsx` already calls these paths — no client change).

> **Execution method (user decision):** run this task through `cc-driver`, not inline:
>
> ```bash
> cc-driver "In this repo, port the two Express endpoints from server.ts to Next.js App Router Route Handlers. Create app/api/health/route.ts exporting GET returning { ok: true, hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()) }. Create app/api/assistant/chat/route.ts exporting async function POST(req: Request). Copy ALL logic from server.ts UNCHANGED: the VALID_EMOTIONS / VALID_ACTIONS / VALID_NAV_TARGETS sets, sanitizeText, extractGeminiErrorInfo, the AssistantChatRequestBody/AssistantContextPayload/ChatHistoryTurn interfaces, context assembly, the full Vietnamese systemInstruction, the responseSchema with all 7 required fields, the retry loop (1 retry on 429/503/500/fetch with 450ms delay), the response shaping with every clamp (emotion fallback 'talk', action fallback = emotion, moodDelta clamped to ±25, suggestedAction whitelist, suggestedActionLabel only when not none), and the error mapping. Preserve model string 'gemini-4-hydrogen' and every error code and status. Transform Express to Web APIs: parse body with await req.json(); preserve server.ts's 64kb body-size guard exactly as it exists there (JSON.stringify(body).length > 64 * 1024 → same 413 status and response body server.ts produces — do NOT invent a new error code); use Response.json() for all responses including errors. Do not modify any other file. Verify: npx tsc --noEmit passes, npm run build passes, and with GEMINI_API_KEY unset, curl -s -X POST localhost:3000/api/assistant/chat -H 'Content-Type: application/json' -d '{\"message\":\"hi\"}' returns {\"code\":\"MISSING_API_KEY\"} with status 503, while curl -s localhost:3000/api/health works. Commit as 'feat(api): port assistant chat and health endpoints to Next.js route handlers'." --workdir /Users/hoivu/orca/natalie --provider claude
> ```

- [x] **Step 1: Run the cc-driver command above** — done (commit ea41fe4; server.ts recovered by cc-driver from `b613e43^:server.ts`)
- [x] **Step 2: Independent verification (solver runs this, do not trust the agent's claim)** — lint + build pass; curls: health `{"ok":true,"hasGeminiKey":false}`, chat POST → 503 MISSING_API_KEY; section-by-section diff vs `b613e43^:server.ts` confirmed faithful (sets, sanitize, error map, context, systemInstruction, schema 7 fields, retry 450ms, all clamps, model string)

```bash
npm run lint && npm run build
```
```bash
curl -s localhost:3000/api/health   # (dev server running)
```
Expected: `{"ok":true,"hasGeminiKey":false}` (no key locally) — proves route reachable.
```bash
curl -s -o /dev/null -w '%{http_code}' -X POST localhost:3000/api/assistant/chat -H 'Content-Type: application/json' -d '{"message":"hi"}'
```
Expected: `503` (MISSING_API_KEY path) without a local key. Diff the route file against `git show HEAD~1:server.ts` section by section to confirm the port is faithful (prompt text, schema, clamps, retry).

- [x] **Step 3: Commit (if cc-driver did not already commit)** — cc-driver committed ea41fe4

```bash
git add app/api
git commit -m "feat(api): port assistant chat and health endpoints to Next.js route handlers"
```

---

### Task 3: Move bundled assets out of src

> **SUPERSEDED during execution (2026-12-13):** src/ has 36 static `.jpg` imports
> (`from '../assets/images/...'` in HomePage, GameHub, LessonViewer, WorksheetRunner,
> CompanionHabitatSection, look1Images, flyersDecks, flyersStarterCurriculum). The
> spec-time grep only searched the literal string "src/assets" and missed relative
> imports. Moving the files would break every import; rewriting 36 imports would
> violate the "src/ unchanged except firebase.ts + deckCodec.ts" constraint. Instead:
> Next bundles static imports itself (no copy plugin needed), and Task 1 added
> `images.disableStaticImages: true` + `images.d.ts` to keep string-URL typing
> (Vite parity). Task 3 collapses to: verify build still passes; no move, no commit.

**Files:**
- ~~Move: `src/assets/images/` → `public/assets/images/`~~ (superseded — keep in place)

- [x] **Step 1: Move** — superseded (see note above): no move, imports bundle from src/assets

```bash
git mv src/assets/images public/assets/images
rmdir src/assets 2>/dev/null || true
```

- [x] **Step 2: Verify no broken references** — superseded: references exist and stay valid via bundler

Run: `grep -rn "src/assets" src/ app/ index.html 2>/dev/null`
Expected: no matches (verified absent at spec time; this re-checks after moves).

- [x] **Step 3: Build + commit** — superseded: build verified in Task 1 Step 6; nothing to commit

```bash
npm run build
git add -A
git commit -m "chore: move src/assets to public/assets for Next.js static serving"
```

---

### Task 4: Route normalization (path URLs + legacy query compat + tests)

**Files:**
- Modify: `src/utils/deckCodec.ts` (rewrite `getBasePath`, `readAppRoute`, all `build*Url` — the whole routing state machine lives here)
- Create: `app/deck/[...deckPath]/page.tsx`, `app/assignment/[assignmentId]/page.tsx`, `app/class/[classId]/lesson/[lessonId]/page.tsx`, `app/class/[classId]/worksheet/[worksheetId]/page.tsx`, `app/review/page.tsx`, `app/grammar/page.tsx`, `app/admin/page.tsx`, `app/join/[code]/page.tsx`
- Test: `src/utils/deckCodec.route.test.ts`
- Create: `vitest.config.ts`

**Interfaces:**
- Consumes: `AppShell` from Task 1.
- Produces: unchanged exported signatures in `deckCodec.ts` — `readAppRoute(): AppRoute`, `buildDeckUrl(deck, absolute?)`, `buildAssignmentUrl(assignmentId, absolute?, classId?)`, `buildLessonUrl(classId, lessonId, absolute?, practiceMode?)`, `buildWorksheetUrl(classId, worksheetId, absolute?)`, `buildJoinClassUrl(joinCode, absolute?)`, `buildHomeUrl(absolute?)`, `buildAdminUrl(absolute?)`, `buildReviewUrl(tab?, classLevel?, absolute?, classId?, unitKey?, lessonId?, studentView?)`, `buildGrammarUrl(topicId?, absolute?, classId?)`, `getBasePath()`. `AppRoute` type unchanged. 85 call sites compile untouched.

- [x] **Step 1: vitest config**

`vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
  },
});
```

- [x] **Step 2: Write failing tests**

`src/utils/deckCodec.route.test.ts` — one table driving both URL forms to identical `AppRoute`s. `window` is stubbed per case; `readAppRoute` is the only window consumer under test (builders are called with `absolute = false`, so they never touch `window`):

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  readAppRoute,
  buildDeckUrl,
  buildReviewUrl,
  buildGrammarUrl,
  buildLessonUrl,
  buildWorksheetUrl,
  buildAssignmentUrl,
  buildJoinClassUrl,
  buildAdminUrl,
  type AppRoute,
} from './deckCodec';

function atUrl(url: string) {
  const u = new URL(url, 'https://app.test');
  vi.stubGlobal('window', {
    location: { pathname: u.pathname, search: u.search, origin: u.origin },
  });
}

beforeEach(() => {
  vi.unstubAllGlobals();
});

const base = {
  deckId: null,
  assignmentId: null,
  classId: null,
  lessonId: null,
  worksheetId: null,
  joinCode: null,
  encodedData: null,
};

describe('readAppRoute — new path URLs', () => {
  it('parses home', () => {
    atUrl('/');
    expect(readAppRoute()).toEqual({ ...base, view: 'home' });
  });

  it('parses join code path', () => {
    atUrl('/join/abc12');
    expect(readAppRoute()).toEqual({ ...base, view: 'home', joinCode: 'ABC12' });
  });

  it('parses deck path with slash-containing id', () => {
    atUrl('/deck/a/b?d=PAYLOAD');
    expect(readAppRoute()).toEqual({
      ...base,
      view: 'study',
      deckId: 'a/b',
      encodedData: 'PAYLOAD',
    });
  });

  it('parses assignment path with class', () => {
    atUrl('/assignment/AS1?class=C1');
    expect(readAppRoute()).toEqual({
      ...base,
      view: 'study',
      assignmentId: 'AS1',
      classId: 'C1',
    });
  });

  it('parses lesson path with practice mode', () => {
    atUrl('/class/C1/lesson/L1?mode=flashcards');
    expect(readAppRoute()).toEqual({
      ...base,
      view: 'study',
      deckId: 'lesson-L1',
      classId: 'C1',
      lessonId: 'L1',
      lessonPracticeMode: 'flashcards',
    });
  });

  it('parses lesson path without mode as lesson view', () => {
    atUrl('/class/C1/lesson/L1');
    expect(readAppRoute()).toEqual({ ...base, view: 'lesson', classId: 'C1', lessonId: 'L1' });
  });

  it('parses worksheet path', () => {
    atUrl('/class/C1/worksheet/W1');
    expect(readAppRoute()).toEqual({
      ...base,
      view: 'worksheet',
      classId: 'C1',
      worksheetId: 'W1',
    });
  });

  it('parses review path with tab/level/unit/lesson/student view', () => {
    atUrl('/review?tab=part1&level=A&class=C1&unit=U1&lesson=L1&view=user');
    expect(readAppRoute()).toEqual({
      ...base,
      view: 'review',
      classId: 'C1',
      reviewTab: 'part1',
      reviewLevel: 'A',
      reviewUnit: 'U1',
      reviewLessonId: 'L1',
      reviewStudentView: true,
    });
  });

  it('parses grammar path with topic and class', () => {
    atUrl('/grammar?topic=T1&class=C1');
    expect(readAppRoute()).toEqual({
      ...base,
      view: 'grammar',
      classId: 'C1',
      grammarTopicId: 'T1',
    });
  });

  it('parses admin path', () => {
    atUrl('/admin');
    expect(readAppRoute()).toEqual({ ...base, view: 'admin' });
  });
});

describe('readAppRoute — legacy query URLs parse identically', () => {
  const cases: Array<[string, AppRoute]> = [
    ['/?page=review&tab=part2', { ...base, view: 'review', reviewTab: 'part2' }],
    ['/?page=grammar&topic=T1', { ...base, view: 'grammar', grammarTopicId: 'T1' }],
    ['/?page=admin', { ...base, view: 'admin' }],
    ['/?join=abc12', { ...base, view: 'home', joinCode: 'ABC12' }],
    ['/?deck=D1&d=PAY', { ...base, view: 'study', deckId: 'D1', encodedData: 'PAY' }],
    ['/?assignment=A1', { ...base, view: 'study', assignmentId: 'A1' }],
    [
      '/?class=C1&lesson=L1&mode=dictation',
      {
        ...base,
        view: 'study',
        deckId: 'lesson-L1',
        classId: 'C1',
        lessonId: 'L1',
        lessonPracticeMode: 'dictation',
      },
    ],
    ['/?class=C1&lesson=L1', { ...base, view: 'lesson', classId: 'C1', lessonId: 'L1' }],
    ['/?class=C1&worksheet=W1', { ...base, view: 'worksheet', classId: 'C1', worksheetId: 'W1' }],
  ];
  for (const [url, expected] of cases) {
    it(`parses ${url}`, () => {
      atUrl(url);
      expect(readAppRoute()).toEqual(expected);
    });
  }
});

describe('builders emit canonical path URLs', () => {
  it('deck url', () => {
    expect(
      buildDeckUrl(
        {
          id: 'D1',
          title: 't',
          subtitle: 's',
          isCustom: false,
          items: [],
        },
        false
      )
    ).toBe('/deck/D1');
  });

  it('assignment url drops class=all', () => {
    expect(buildAssignmentUrl('A1', false, 'all')).toBe('/assignment/A1');
    expect(buildAssignmentUrl('A1', false, 'C1')).toBe('/assignment/A1?class=C1');
  });

  it('lesson url with mode', () => {
    expect(buildLessonUrl('C1', 'L1', false, 'game')).toBe('/class/C1/lesson/L1?mode=game');
    expect(buildLessonUrl('C1', 'L1', false)).toBe('/class/C1/lesson/L1');
  });

  it('worksheet url', () => {
    expect(buildWorksheetUrl('C1', 'W1', false)).toBe('/class/C1/worksheet/W1');
  });

  it('review url omits defaults', () => {
    expect(buildReviewUrl('full', undefined, false)).toBe('/review');
    expect(buildReviewUrl('boards', 'B', false, 'C1', 'all', 'L9', true)).toBe(
      '/review?tab=boards&level=B&class=C1&lesson=L9&view=user'
    );
  });

  it('grammar url', () => {
    expect(buildGrammarUrl(undefined, false)).toBe('/grammar');
    expect(buildGrammarUrl('T1', false, 'C1')).toBe('/grammar?topic=T1&class=C1');
  });

  it('join + admin + home urls', () => {
    expect(buildJoinClassUrl('ab1', false)).toBe('/join/AB1');
    expect(buildAdminUrl(false)).toBe('/admin');
    expect(buildHomeUrl(false)).toBe('/');
  });
});
```

Run: `npx vitest run src/utils/deckCodec.route.test.ts`
Expected: FAIL — new path forms don't parse; builders still emit query URLs.

- [x] **Step 3: Implement the route state machine rewrite**

In `src/utils/deckCodec.ts`, replace `getBasePath`, `readAppRoute`, and all `build*Url` bodies. Shared helpers (new, private):

```ts
const PRACTICE_MODES = [
  'typing',
  'dictation',
  'choice',
  'flashcards',
  'wordbank',
  'video',
  'game',
] as const;

function parsePracticeMode(raw: string | null): LessonPracticeModeParam | undefined {
  return (PRACTICE_MODES as readonly string[]).includes(raw || '')
    ? (raw as LessonPracticeModeParam)
    : undefined;
}

function emptyRoute(): AppRoute {
  return {
    view: 'home',
    deckId: null,
    assignmentId: null,
    classId: null,
    lessonId: null,
    worksheetId: null,
    joinCode: null,
    encodedData: null,
  };
}

/** Encode a deck id that may contain slashes as path segments (encode each segment). */
function encodeDeckPath(id: string): string {
  return id.split('/').map(encodeURIComponent).join('/');
}

/** Inverse of encodeDeckPath for the /deck/[...deckPath] catch-all. */
function decodeDeckPath(segments: string[]): string {
  return segments.map(decodeURIComponent).join('/');
}

function prefixOrigin(absolute: boolean, path: string): string {
  if (!absolute || typeof window === 'undefined') return path;
  return `${getShareOrigin()}${path}`;
}
```

`getBasePath` simplifies (external callers: none found — kept for signature compat):
```ts
export function getBasePath(): string {
  return '/';
}
```

`readAppRoute` (new path forms first, legacy query forms as fallback — order matters: path wins):
```ts
export function readAppRoute(): AppRoute {
  if (typeof window === 'undefined') {
    return emptyRoute();
  }
  const params = new URLSearchParams(window.location.search);
  const path = window.location.pathname.replace(/\/+$/, '') || '/';

  // --- path-based routes (canonical) ---
  if (path === '/admin') {
    return { ...emptyRoute(), view: 'admin' };
  }
  if (path === '/review') {
    return { ...reviewRouteFromParams(params) };
  }
  if (path === '/grammar') {
    return { ...grammarRouteFromParams(params) };
  }
  const joinMatch = path.match(/^\/join\/([^/]+)$/);
  if (joinMatch) {
    return {
      ...emptyRoute(),
      joinCode: decodeURIComponent(joinMatch[1]).trim().toUpperCase(),
    };
  }
  const lessonMatch = path.match(/^\/class\/([^/]+)\/lesson\/([^/]+)$/);
  if (lessonMatch) {
    const classId = decodeURIComponent(lessonMatch[1]);
    const lessonId = decodeURIComponent(lessonMatch[2]);
    const mode = parsePracticeMode(params.get('mode'));
    if (mode) {
      return {
        ...emptyRoute(),
        view: 'study',
        deckId: `lesson-${lessonId}`,
        classId,
        lessonId,
        lessonPracticeMode: mode,
      };
    }
    return { ...emptyRoute(), view: 'lesson', classId, lessonId };
  }
  const worksheetMatch = path.match(/^\/class\/([^/]+)\/worksheet\/([^/]+)$/);
  if (worksheetMatch) {
    return {
      ...emptyRoute(),
      view: 'worksheet',
      classId: decodeURIComponent(worksheetMatch[1]),
      worksheetId: decodeURIComponent(worksheetMatch[2]),
    };
  }
  const assignmentMatch = path.match(/^\/assignment\/([^/]+)$/);
  if (assignmentMatch) {
    return {
      ...emptyRoute(),
      view: 'study',
      assignmentId: decodeURIComponent(assignmentMatch[1]),
      classId: params.get('class'),
    };
  }
  if (path.startsWith('/deck/')) {
    const tail = path.slice('/deck/'.length);
    if (tail) {
      return {
        ...emptyRoute(),
        view: 'study',
        deckId: decodeDeckPath(tail.split('/')),
        encodedData: params.get('d'),
      };
    }
  }

  // --- legacy query-param routes (bookmarks / old shared links) ---
  const hasContentQuery = Boolean(
    params.get('deck') ||
      params.get('assignment') ||
      params.get('join') ||
      (params.get('class') && (params.get('lesson') || params.get('worksheet'))) ||
      params.get('page') === 'review' ||
      params.get('page') === 'grammar'
  );
  const isAdmin = params.get('page') === 'admin' || (!hasContentQuery && path.endsWith('/admin'));
  if (isAdmin) {
    return { ...emptyRoute(), view: 'admin' };
  }
  if (params.get('page') === 'grammar') {
    return grammarRouteFromParams(params);
  }
  if (params.get('page') === 'review') {
    return reviewRouteFromParams(params);
  }

  const classId = params.get('class');
  const lessonId = params.get('lesson');
  const worksheetId = params.get('worksheet');
  const assignmentId = params.get('assignment');
  const joinCode = params.get('join');
  const lessonPracticeMode = parsePracticeMode(params.get('mode'));

  if (classId && lessonId) {
    if (lessonPracticeMode) {
      return {
        ...emptyRoute(),
        view: 'study',
        deckId: `lesson-${lessonId}`,
        classId,
        lessonId,
        lessonPracticeMode,
      };
    }
    return { ...emptyRoute(), view: 'lesson', classId, lessonId };
  }
  if (classId && worksheetId) {
    return { ...emptyRoute(), view: 'worksheet', classId, worksheetId };
  }

  let deckId = params.get('deck');
  const deckSegIndex = window.location.pathname.indexOf('/deck/');
  if (!deckId && deckSegIndex !== -1) {
    deckId = decodeDeckPath(window.location.pathname.slice(deckSegIndex + '/deck/'.length).split('/'));
  }

  if (!deckId && !assignmentId) {
    return {
      ...emptyRoute(),
      classId,
      joinCode: joinCode ? joinCode.trim().toUpperCase() : null,
    };
  }
  return {
    ...emptyRoute(),
    view: 'study',
    deckId,
    assignmentId,
    classId,
    encodedData: params.get('d'),
  };
}

function reviewRouteFromParams(params: URLSearchParams): AppRoute {
  const rawTab = params.get('tab');
  const reviewTab =
    rawTab === 'part1' || rawTab === 'part2' || rawTab === 'boards' ? rawTab : 'full';
  const rawLevel = params.get('level');
  const reviewLevel = rawLevel === 'A' || rawLevel === 'B' ? rawLevel : undefined;
  return {
    ...emptyRoute(),
    view: 'review',
    classId: params.get('class'),
    reviewTab,
    reviewLevel,
    reviewUnit: params.get('unit'),
    reviewLessonId: params.get('lesson'),
    reviewStudentView: params.get('view') === 'user',
  };
}

function grammarRouteFromParams(params: URLSearchParams): AppRoute {
  return {
    ...emptyRoute(),
    view: 'grammar',
    classId: params.get('class'),
    grammarTopicId: params.get('topic'),
  };
}
```

Builders (same exported names/signatures; query params preserved exactly as today, only the path part changes):
```ts
export function buildDeckUrl(deck: VocabDeck, absolute = true): string {
  const params = new URLSearchParams();
  if (deck.isCustom) {
    params.set('d', encodeDeckPayload(deck));
  }
  const qs = params.toString();
  return prefixOrigin(absolute, `/deck/${encodeDeckPath(deck.id)}${qs ? `?${qs}` : ''}`);
}

export function buildAssignmentUrl(assignmentId: string, absolute = true, classId?: string): string {
  const params = new URLSearchParams();
  if (classId && classId !== 'all') {
    params.set('class', classId);
  }
  const qs = params.toString();
  return prefixOrigin(absolute, `/assignment/${encodeURIComponent(assignmentId)}${qs ? `?${qs}` : ''}`);
}

export function buildLessonUrl(
  classId: string,
  lessonId: string,
  absolute = true,
  practiceMode?: LessonPracticeModeParam
): string {
  const params = new URLSearchParams();
  if (practiceMode) {
    params.set('mode', practiceMode);
  }
  const qs = params.toString();
  return prefixOrigin(
    absolute,
    `/class/${encodeURIComponent(classId)}/lesson/${encodeURIComponent(lessonId)}${qs ? `?${qs}` : ''}`
  );
}

export function buildWorksheetUrl(classId: string, worksheetId: string, absolute = true): string {
  return prefixOrigin(
    absolute,
    `/class/${encodeURIComponent(classId)}/worksheet/${encodeURIComponent(worksheetId)}`
  );
}

export function buildJoinClassUrl(joinCode: string, absolute = true): string {
  return prefixOrigin(absolute, `/join/${encodeURIComponent(joinCode.toUpperCase())}`);
}

export function buildHomeUrl(absolute = false): string {
  return prefixOrigin(absolute, '/');
}

export function buildAdminUrl(absolute = false): string {
  return prefixOrigin(absolute, '/admin');
}

export function buildReviewUrl(
  tab: 'full' | 'part1' | 'part2' | 'boards' = 'full',
  classLevel?: 'A' | 'B',
  absolute = false,
  classId?: string,
  unitKey?: string,
  lessonId?: string,
  studentView = false
): string {
  const params = new URLSearchParams();
  if (tab && tab !== 'full') {
    params.set('tab', tab);
  }
  if (classLevel) {
    params.set('level', classLevel);
  }
  if (classId) {
    params.set('class', classId);
  }
  if (unitKey && unitKey !== 'all') {
    params.set('unit', unitKey);
  }
  if (lessonId && lessonId !== 'all') {
    params.set('lesson', lessonId);
  }
  if (studentView) {
    params.set('view', 'user');
  }
  const qs = params.toString();
  return prefixOrigin(absolute, `/review${qs ? `?${qs}` : ''}`);
}

export function buildGrammarUrl(topicId?: string, absolute = false, classId?: string): string {
  const params = new URLSearchParams();
  if (topicId) {
    params.set('topic', topicId);
  }
  if (classId) {
    params.set('class', classId);
  }
  const qs = params.toString();
  return prefixOrigin(absolute, `/grammar${qs ? `?${qs}` : ''}`);
}
```

- [x] **Step 4: Route segment pages**

Each file is 3 lines; only the `AppShell` import depth differs:
```tsx
import { AppShell } from '../../../app-shell';

export default function Page() {
  return <AppShell />;
}
```
Relative import depths: `app/review/page.tsx` + `app/grammar/page.tsx` + `app/admin/page.tsx` → `'../app-shell'`; `app/deck/[...deckPath]/page.tsx` + `app/assignment/[assignmentId]/page.tsx` + `app/join/[code]/page.tsx` → `'../../app-shell'`; `app/class/[classId]/lesson/[lessonId]/page.tsx` + `app/class/[classId]/worksheet/[worksheetId]/page.tsx` → `'../../../../app-shell'` (correction during execution: plan originally said `'../../../app-shell'`, but those pages sit 4 dirs under `app/`; build caught the wrong depth).

- [x] **Step 5: Run tests** — done (26/26 pass; note: `reviewRouteFromParams` adjusted to emit `undefined` (not `null`/`false`) for absent unit/lesson/view params so legacy-parse expectations hold, and test file imports `buildHomeUrl`)

Run: `npx vitest run src/utils/deckCodec.route.test.ts`
Expected: PASS (all path + legacy cases).

- [x] **Step 6: Types + build + deep-link smoke**

Run: `npm run lint && npm run build`
Run: `npm run dev`, then visit:
- `/review?tab=part1` → review Part 1 renders
- `/?page=review&tab=part1` → same screen (legacy compat)
- `/grammar` → grammar renders
- `/admin` → admin renders
- navigate home → open a deck → confirm URL becomes `/deck/<id>` and study renders

- [x] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: normalize screen URLs to path routes with legacy query compat"
```

---

### Task 5: Full verification pass

**Files:** none created (verification only)

- [x] **Step 1: Full suite**

```bash
npm run lint && npx vitest run && npm run build
```
Expected: all pass.

- [x] **Step 2: Manual smoke matrix (dev server)**

Screens: home, deck study × each mode (typing, dictation, choice, flashcards, wordbank, video, game — via deck screen mode switcher), review tabs (full/part1/part2/boards), grammar, admin, teacher panel, classroom hub, 3D assistant renders + chat round-trip (needs `GEMINI_API_KEY` in `.env.local`), companion habitat. Deep links: one new URL + one legacy URL per view.

- [x] **Step 3: Diff audit against Global Constraints**

```bash
git diff --stat <pre-migration-sha>..HEAD -- src/
```
Expected: only `src/firebase.ts`, `src/utils/deckCodec.ts`, deleted `src/main.tsx`, moved `src/assets/`. Any other src/ change = scope creep — revert it.

- [x] **Step 4: Vercel deploy note (manual, for the user)**

Env vars to set in Vercel: `GEMINI_API_KEY` (encrypted), `NEXT_PUBLIC_FIREBASE_*` + `NEXT_PUBLIC_FIRESTORE_DATABASE_ID` (plain). Firebase API keys are public by design; protection is `firestore.rules` (unchanged).

---

## Execution Notes

- Task 2 runs via `cc-driver` (user decision); verify its output independently (Step 2 of Task 2) before accepting.
- Tasks 1 → 3 are independent of Task 4 only in principle: run 1 first (build system), then 2/3/4 in any order, 5 last.
- If `npm run dev` shows hydration warnings on any screen: do not add `'use client'` bands inside `src/` — the fix is confirming the page renders `<AppShell />` (ssr:false), never partial SSR of App internals.
