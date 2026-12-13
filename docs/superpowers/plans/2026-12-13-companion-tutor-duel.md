# Bubo Gia Sư + Chủ Động + Ký Ức — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bubo chủ động đồng hành + có ký ức (Spec A), rồi dẫn buổi học 5 bước + đấu trí (Spec B) — client-side, không đụng Firestore.

**Architecture:** 3 util module mới (`companionMemory`, `companionProactivity`, `companionTutor`) chứa toàn bộ logic có thể test node-env; chat route nhận context optional (`memory`/`journey`/`tutor`) + trả field optional `memoryNote`; `VirtualAssistant3D` wire engine + lesson runner UI; `CompanionHabitatSection` thêm lock picker. Không sửa game components, không sửa SRS/SM-2, không sửa fallback GLM→Gemini.

**Tech Stack:** Next.js 16.5.1 App Router, React 19, TypeScript (`npm run lint` = `tsc --noEmit`), vitest 3 node env, Tailwind 4, Web Speech API (TTS sẵn có), localStorage.

**Spec:**
- `docs/superpowers/specs/2026-12-13-companion-proactive-memory-design.md` (Spec A — proactive + memory + TTS + focus gate)
- `docs/superpowers/specs/2026-12-13-companion-tutor-duel-design.md` (Spec B — gia sư 5 bước + đấu trí, xây TRÊN Spec A)

## Global Constraints

- Client-side only. KHÔNG sửa `firestore.rules`, `firebase-applet-config.json`, `metadata.json`, `firebase-blueprint.json`.
- KHÔNG sửa các game component (`MemoryMatchGame`, `GameHub`, …), KHÔNG sửa thuật toán SRS/SM-2 (`src/utils/vocabSrs.ts` chỉ ĐỌC, chỉ thêm pure read helper nếu thiếu — đã đủ, không thêm).
- Cơ chế fallback GLM→Gemini trong `app/api/assistant/chat/route.ts` KHÔNG đổi cơ chế (chỉ thêm context field + prompt section + field `memoryNote`).
- Không thêm npm dependency mới.
- Storage keys chính xác: `flyers_companion_memory_v1`, `flyers_companion_tutor_v1`, `flyers_last_welcome_at`, `flyers_last_streak_save_at`. Đọc key có sẵn: `flyers_mastery_v1` (masteryMap), `flyers_learning_signals_v1_<uid>` (qua `readLearningSignals`).
- Chunk từ mới/buổi: tối đa 6 (`NEW_WORDS_MAX=6`), tối thiểu 4 (`NEW_WORDS_MIN=4`). Tỷ lệ ôn:mới ≈ 70:30.
- Tease cap ≤2/buổi (`TEASE_CAP_PER_SESSION=2`). Proactive cap ~6/giờ + cooldown toàn cục 90s.
- Điểm Bubo ảo: accuracy 60–75% (`BUBO_ACCURACY_MIN=0.6`, `BUBO_ACCURACY_MAX=0.75`), seed theo level 1–5.
- Secret `GEMINI_API_KEY`: chỉ trong gitignored `.env.local`, không commit, không ghi vào file tracked. Secret `CC_DRIVER_GLM_AUTH_TOKEN`: chỉ shell env.
- `.netlify/` KHÔNG BAO GIỜ commit. Không dùng `git add -A` / `git add .` — luôn `git add` với đường dẫn tường minh.
- `next-env.d.ts` và `package-lock.json` churn KHÔNG commit.
- Mọi commit kết thúc dòng: `Co-Authored-By: Claude Code <noreply@anthropic.com>`.
- Chạy 1 test file: `npx vitest run <path>`. Chạy hết: `npx vitest run`. Lint: `npm run lint`.
- Test node env không có `localStorage` — phải stub (mẫu ở Task 1 Step 1).
- AGENTS.md: Next.js này khác training data — trước khi sửa route/App nếu gặp API lạ, đọc guide trong `node_modules/next/dist/docs/`.

## File Structure

**Create:**
- `src/utils/companionMemory.ts` — memory localStorage + parse `memoryNote` + chat turn log (Task 1)
- `src/utils/companionMemory.test.ts` (Task 1)
- `src/utils/companionProactivity.ts` — trigger engine + cooldown + focus gate + canned templates (Task 2)
- `src/utils/companionProactivity.test.ts` (Task 2)
- `src/utils/companionTutor.ts` — state buổi học + `buildSessionPlan` + duel + tease + unlock (Tasks 4–5)
- `src/utils/companionTutor.test.ts` (Tasks 4–5)

**Modify:**
- `app/api/assistant/chat/route.ts` — context `memory?`/`journey?` (Task 3) rồi `tutor?` + prompt sections + `memoryNote` (Tasks 3, 6)
- `app/api/assistant/chat/route.test.ts` — test mới (Tasks 3, 6)
- `src/components/VirtualAssistant3D.tsx` — proactivity wiring + TTS proactive + lesson runner + duel UI (Tasks 7–9)
- `src/components/CompanionHabitatSection.tsx` — lock picker theo mốc (Task 10)

**Không đụng:** game components, `src/utils/vocabSrs.ts`, `src/utils/petBridge.ts` (chỉ import), `src/utils/companion.ts` (chỉ import `readLearningSignals`).

**Task dependency:** Task 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11.

---

### Task 0: Commit fallback GLM→Gemini đang chờ (dọn cây làm việc)

Route có sẵn thay đổi uncommitted (`route.ts` fallback + `route.test.ts` 3 test xanh). Commit RIÊNG trước để các commit sau không quét kèm.

**Files:**
- Commit: `app/api/assistant/chat/route.ts`, `app/api/assistant/chat/route.test.ts`

- [x] **Step 1: Xác nhận trạng thái**

Run: `git status --porcelain`
Expected: ` M app/api/assistant/chat/route.ts`, `?? app/api/assistant/chat/route.test.ts`, cùng churn không liên quan (`next-env.d.ts`, `package-lock.json`, `.netlify/` — bỏ qua, không add).

- [x] **Step 2: Chạy test route trước khi commit**

Run: `npx vitest run app/api/assistant/chat/route.test.ts`
Expected: 3 test PASS.

- [x] **Step 3: Commit đúng 2 file**

```bash
git add app/api/assistant/chat/route.ts app/api/assistant/chat/route.test.ts
git commit -m "feat: add Gemini fallback when cc-driver unavailable

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 1: `companionMemory.ts` — memory + chat turn log

**Files:**
- Create: `src/utils/companionMemory.ts`
- Test: `src/utils/companionMemory.test.ts`

**Interfaces:**
- Consumes: không (module nền).
- Produces (Task 3 + 7 dùng):
  - `interface CompanionMemory { version: 1; nickname: string; preferences: string[]; chatDigest: string[]; lastSession: { endedAt: number; excerpt: string }; updatedAt: number }`
  - `readCompanionMemory(): CompanionMemory`
  - `writeCompanionMemory(partial: Partial<Omit<CompanionMemory, 'version' | 'updatedAt'>>): CompanionMemory`
  - `extractNickname(text: string): string`
  - `applyMemoryNote(memory: CompanionMemory, note: string): CompanionMemory` (ghi storage, trả memory mới)
  - `applyUserMessageMemory(memory: CompanionMemory, userText: string): CompanionMemory` (fallback regex client)
  - `pushChatTurn(userText: string, assistantText: string): void` (log module-level; đầy 24 dòng → nén nửa cũ vào `chatDigest` cap 12)
  - `endChatSession(): void` (lưu `lastSession` 12 dòng cuối nối `' | '`, reset log)
  - `resetChatTurnLog(): void`, `peekChatTurnLog(): string[]` (cho test)
  - `const COMPANION_MEMORY_KEY = 'flyers_companion_memory_v1'`, `MEMORY_NOTE_MAX = 120`

- [x] **Step 1: Viết test fail trước**

Tạo `src/utils/companionMemory.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class MemoryStorage {
  private store = new Map<string, string>();
  getItem(k: string) { return this.store.get(k) ?? null; }
  setItem(k: string, v: string) { this.store.set(k, v); }
  removeItem(k: string) { this.store.delete(k); }
  clear() { this.store.clear(); }
}

describe('companionMemory', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', new MemoryStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('round-trip write/read', () => {
    const { writeCompanionMemory, readCompanionMemory } = await import('./companionMemory');
    writeCompanionMemory({ nickname: 'Nam', preferences: ['thích game Word Rain'] });
    const m = readCompanionMemory();
    expect(m.nickname).toBe('Nam');
    expect(m.preferences).toEqual(['thích game Word Rain']);
    expect(m.version).toBe(1);
  });

  it('cap preferences 5 / digest 12, không trùng', async () => {
    const { writeCompanionMemory, readCompanionMemory } = await import('./companionMemory');
    writeCompanionMemory({
      preferences: ['a', 'b', 'c', 'd', 'e', 'f'],
      chatDigest: Array.from({ length: 15 }, (_, i) => `d${i}`),
    });
    const m = readCompanionMemory();
    expect(m.preferences).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(m.chatDigest).toHaveLength(12);
    expect(m.chatDigest[11]).toBe('d14'); // giữ mới nhất
  });

  it('parse memoryNote: "gọi mình là X" → nickname; khác → preference', async () => {
    const { applyMemoryNote, readCompanionMemory } = await import('./companionMemory');
    applyMemoryNote(readCompanionMemory(), 'Gọi mình là Nam nhé');
    expect(readCompanionMemory().nickname).toBe('Nam');
    applyMemoryNote(readCompanionMemory(), 'Em thích rồng');
    expect(readCompanionMemory().preferences).toContain('Em thích rồng');
  });

  it('memoryNote rỗng/không khớp → không đổi gì', async () => {
    const { applyMemoryNote, readCompanionMemory } = await import('./companionMemory');
    applyMemoryNote(readCompanionMemory(), '');
    applyMemoryNote(readCompanionMemory(), 'học tiếp đi');
    const m = readCompanionMemory();
    expect(m.nickname).toBe('');
    expect(m.preferences).toEqual([]);
  });

  it('fallback regex client: "tên mình là Bảo"', async () => {
    const { applyUserMessageMemory, readCompanionMemory } = await import('./companionMemory');
    applyUserMessageMemory(readCompanionMemory(), 'tên mình là Bảo nha');
    expect(readCompanionMemory().nickname).toBe('Bảo');
  });

  it('storage hỏng → default không crash', async () => {
    const { readCompanionMemory } = await import('./companionMemory');
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('boom'); },
      setItem: () => { throw new Error('boom'); },
      removeItem: () => {},
    });
    const m = readCompanionMemory();
    expect(m.nickname).toBe('');
    expect(m.preferences).toEqual([]);
  });

  it('pushChatTurn: nén nửa cũ khi quá 24 dòng → chatDigest', async () => {
    const { pushChatTurn, readCompanionMemory } = await import('./companionMemory');
    for (let i = 0; i < 13; i += 1) {
      pushChatTurn(`câu hỏi ${i}`, `trả lời ${i}`);
    }
    // 13 lượt = 26 dòng > 24 → nén 12 dòng đầu vào chatDigest (cap 12 → giữ 12, trừ 1 cũ nhất)
    const m = readCompanionMemory();
    expect(m.chatDigest.length).toBeGreaterThan(0);
    expect(m.chatDigest[0]).toContain('câu hỏi 0');
  });

  it('endChatSession: excerpt 12 dòng cuối nối " | " + reset log', async () => {
    const { pushChatTurn, endChatSession, peekChatTurnLog, readCompanionMemory } = await import('./companionMemory');
    for (let i = 0; i < 10; i += 1) {
      pushChatTurn(`q${i}`, `a${i}`);
    }
    endChatSession();
    expect(peekChatTurnLog()).toHaveLength(0);
    const m = readCompanionMemory();
    expect(m.lastSession.endedAt).toBeGreaterThan(0);
    expect(m.lastSession.excerpt).toContain('q9');
    expect(m.lastSession.excerpt.split(' | ').length).toBeLessThanOrEqual(12);
  });

  it('mỗi dòng turn ≤80 ký tự, câu đầu mỗi bên', async () => {
    const { pushChatTurn, peekChatTurnLog } = await import('./companionMemory');
    pushChatTurn('Một. Hai. Ba.', 'First sentence. Second one.');
    const log = peekChatTurnLog();
    expect(log[0]).toBe('Người dùng: Một.');
    expect(log[1]).toBe('Bubo: First sentence.');
    expect(log.every((l) => l.length <= 80 + 'Người dùng: '.length)).toBe(true);
  });
});
```

Lưu ý: các test dùng top-level `await import` trong callback `it` — vitest hỗ trợ `it` với hàm async, đổi khai báo thành `it('...', async () => {...})` khi chép.

- [x] **Step 2: Chạy test verify fail**

Run: `npx vitest run src/utils/companionMemory.test.ts`
Expected: FAIL — `Cannot find module './companionMemory'`.

- [x] **Step 3: Viết implementation**

Tạo `src/utils/companionMemory.ts`:

```ts
export const COMPANION_MEMORY_KEY = 'flyers_companion_memory_v1';
export const MEMORY_NOTE_MAX = 120;

const MEMORY_PREFERENCES_CAP = 5;
const MEMORY_DIGEST_CAP = 12;
const TURN_LOG_CAP = 24;
const TURN_LINE_MAX = 80;
const SESSION_EXCERPT_LINES = 12;

export interface CompanionMemory {
  version: 1;
  nickname: string;
  preferences: string[];
  chatDigest: string[];
  lastSession: { endedAt: number; excerpt: string };
  updatedAt: number;
}

export function defaultCompanionMemory(): CompanionMemory {
  return {
    version: 1,
    nickname: '',
    preferences: [],
    chatDigest: [],
    lastSession: { endedAt: 0, excerpt: '' },
    updatedAt: 0,
  };
}

function isValidMemory(value: unknown): value is CompanionMemory {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<CompanionMemory>;
  return (
    v.version === 1 &&
    typeof v.nickname === 'string' &&
    Array.isArray(v.preferences) &&
    Array.isArray(v.chatDigest) &&
    !!v.lastSession && typeof v.lastSession.endedAt === 'number' && typeof v.lastSession.excerpt === 'string'
  );
}

export function readCompanionMemory(): CompanionMemory {
  try {
    const raw = localStorage.getItem(COMPANION_MEMORY_KEY);
    if (!raw) return defaultCompanionMemory();
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidMemory(parsed)) return defaultCompanionMemory();
    return {
      ...parsed,
      nickname: parsed.nickname.slice(0, 40),
      preferences: parsed.preferences.slice(0, MEMORY_PREFERENCES_CAP),
      chatDigest: parsed.chatDigest.slice(-MEMORY_DIGEST_CAP),
    };
  } catch {
    return defaultCompanionMemory();
  }
}

export function writeCompanionMemory(
  partial: Partial<Omit<CompanionMemory, 'version' | 'updatedAt'>>
): CompanionMemory {
  const next: CompanionMemory = {
    ...readCompanionMemory(),
    ...partial,
    nickname: (partial.nickname ?? readCompanionMemory().nickname).slice(0, 40),
    preferences: (partial.preferences ?? readCompanionMemory().preferences)
      .slice(0, MEMORY_PREFERENCES_CAP),
    chatDigest: (partial.chatDigest ?? readCompanionMemory().chatDigest)
      .slice(-MEMORY_DIGEST_CAP),
    version: 1,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(COMPANION_MEMORY_KEY, JSON.stringify(next));
  } catch {
    // storage đầy/hỏng — bỏ qua, không crash
  }
  return next;
}

const NAME_GROUP = '[\\p{L}\\d][\\p{L}\\d\\s]{0,29}';
const NICKNAME_PATTERNS = [
  new RegExp(`gọi\\s+(?:mình|tôi|ta|em|anh|chị)\\s+là\\s+["“']?(${NAME_GROUP})["”']?`, 'iu'),
  new RegExp(`tên\\s+(?:mình|tôi|ta|em|anh|chị)\\s+là\\s+["“']?(${NAME_GROUP})["”']?`, 'iu'),
];

export function extractNickname(text: string): string {
  const t = text.trim();
  for (const re of NICKNAME_PATTERNS) {
    const m = t.match(re);
    if (m?.[1]) return m[1].trim().replace(/\s+/g, ' ').slice(0, 40);
  }
  return '';
}

export function applyMemoryNote(memory: CompanionMemory, note: string): CompanionMemory {
  const clean = note.trim().slice(0, MEMORY_NOTE_MAX);
  if (!clean) return memory;
  const nick = extractNickname(clean);
  if (nick) return writeCompanionMemory({ nickname: nick });
  const exists = memory.preferences.some((p) => p.toLowerCase() === clean.toLowerCase());
  if (exists) return memory;
  return writeCompanionMemory({ preferences: [...memory.preferences, clean] });
}

export function applyUserMessageMemory(memory: CompanionMemory, userText: string): CompanionMemory {
  const nick = extractNickname(userText);
  if (nick && nick !== memory.nickname) return writeCompanionMemory({ nickname: nick });
  return memory;
}

// Nhật ký hội thoại nén — module-level, không persistent (digest mới persistent)
let chatTurnLog: string[] = [];

function compressLine(text: string): string {
  const firstSentence = text.trim().split(/(?<=[.!?。])\s/)[0] || text.trim();
  return firstSentence.slice(0, TURN_LINE_MAX);
}

export function pushChatTurn(userText: string, assistantText: string): void {
  chatTurnLog.push(`Người dùng: ${compressLine(userText)}`);
  chatTurnLog.push(`Bubo: ${compressLine(assistantText)}`);
  if (chatTurnLog.length > TURN_LOG_CAP) {
    const overflow = chatTurnLog.slice(0, chatTurnLog.length - TURN_LOG_CAP);
    chatTurnLog = chatTurnLog.slice(chatTurnLog.length - TURN_LOG_CAP);
    const memory = readCompanionMemory();
    writeCompanionMemory({ chatDigest: [...memory.chatDigest, ...overflow].slice(-MEMORY_DIGEST_CAP) });
  }
}

export function endChatSession(): void {
  const excerpt = chatTurnLog.slice(-SESSION_EXCERPT_LINES).join(' | ');
  writeCompanionMemory({ lastSession: { endedAt: Date.now(), excerpt } });
  chatTurnLog = [];
}

export function resetChatTurnLog(): void {
  chatTurnLog = [];
}

export function peekChatTurnLog(): string[] {
  return chatTurnLog;
}
```

- [x] **Step 4: Chạy test verify pass**

Run: `npx vitest run src/utils/companionMemory.test.ts`
Expected: 9 test PASS.

- [x] **Step 5: Commit**

```bash
git add src/utils/companionMemory.ts src/utils/companionMemory.test.ts
git commit -m "feat: companion memory module for nickname, preferences, chat digest

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 2: `companionProactivity.ts` — trigger engine + focus gate + cooldown

**Files:**
- Create: `src/utils/companionProactivity.ts`
- Test: `src/utils/companionProactivity.test.ts`

**Interfaces:**
- Consumes: `Assistant3DEmote` (type, `src/three/companionBuilder.ts`), `AssistantNavTarget` (type, `src/utils/petBridge.ts`).
- Produces (Task 7 dùng):
  - `const PROACTIVE_MESSAGE_EVENT = 'flyers-companion-proactive'`
  - `type ProactiveTrigger = 'welcome-back' | 'srs-due' | 'game-comment' | 'care-nudge' | 'check-in' | 'streak-save'`
  - `interface ProactiveMessage { trigger: ProactiveTrigger; kind: 'statement' | 'question'; text: string; englishPhrase?: string; emote: Assistant3DEmote; action: string; suggestedAction?: AssistantNavTarget; chips?: string[]; priority: 1 | 2 | 3 }`
  - `interface ProactivitySnapshot { srsDueCount: number; happiness: number; satiety: number; streak: number; duelDebtOwed: boolean; planInProgress: boolean; remainingSteps: number; minutesIdle: number; minutesAway: number; studiedToday: boolean; chatPanelOpen: boolean }`
  - `createProactivityEngine(options?: { getNow?: () => number })` trả object:
    - `noteActivity(now?: number): void` — cập nhật `lastActivityAt`
    - `setFocus(focused: boolean, now?: number): void`
    - `setChatPanelOpen(open: boolean): void`
    - `setSnapshot(partial: Partial<ProactivitySnapshot>): void`
    - `evaluateScheduled(now?: number): ProactiveMessage | null`
    - `evaluateGameComment(outcome: 'win' | 'combo' | 'miss', now?: number): ProactiveMessage | null`
    - `markFired(trigger: ProactiveTrigger, now?: number): void`
    - `pendingFocusMessage(): ProactiveMessage | null` — welcome-back hoãn khi mất focus
  - Hằng số export: `PROACTIVE_GLOBAL_COOLDOWN_MS = 90_000`, `PROACTIVE_ACTIVITY_WINDOW_MS = 60_000`, `PROACTIVE_HOURLY_CAP = 6`, `PROACTIVE_GAME_COMMENT_COOLDOWN_MS = 20_000`, `PROACTIVE_CARE_NUDGE_COOLDOWN_MS = 30 * 60_000`, `PROACTIVE_CHECKIN_IDLE_MS = 10 * 60_000`, `PROACTIVE_CHECKIN_COOLDOWN_MS = 15 * 60_000`, `PROACTIVE_WELCOME_GAP_MS = 4 * 60 * 60_000`
  - Day gate keys (Task 7 đọc lại nếu cần): `flyers_last_welcome_at`, `flyers_last_streak_save_at` (giá trị lưu = dayKey `Y-M-D`)

- [x] **Step 1: Viết test fail trước**

Tạo `src/utils/companionProactivity.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class MemoryStorage {
  private store = new Map<string, string>();
  getItem(k: string) { return this.store.get(k) ?? null; }
  setItem(k: string, v: string) { this.store.set(k, v); }
  removeItem(k: string) { this.store.delete(k); }
  clear() { this.store.clear(); }
}

const BASE = new Date('2026-12-13T20:00:00').getTime(); // 20:00 → còn 4h tới nửa đêm

function baseSnapshot() {
  return {
    srsDueCount: 0,
    happiness: 80,
    satiety: 80,
    streak: 5,
    duelDebtOwed: false,
    planInProgress: false,
    remainingSteps: 0,
    minutesIdle: 0,
    minutesAway: 0,
    studiedToday: true,
    chatPanelOpen: false,
  };
}

describe('companionProactivity', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', new MemoryStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('check-in bắn khi focus + im lặng ≥10 phút, cooldown 15 phút', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine = createProactivityEngine({ getNow: () => BASE });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE);
    engine.setSnapshot({ minutesIdle: 12 });
    const msg = engine.evaluateScheduled(BASE);
    expect(msg?.trigger).toBe('check-in');
    engine.markFired('check-in', BASE);
    expect(engine.evaluateScheduled(BASE + 14 * 60_000)).toBeNull();
    engine.setSnapshot({ minutesIdle: 30 });
    expect(engine.evaluateScheduled(BASE + 15.5 * 60_000)?.trigger).toBe('check-in');
  });

  it('mất focus chặn mọi trigger scheduled', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine = createProactivityEngine({ getNow: () => BASE });
    engine.setSnapshot({ minutesIdle: 20, srsDueCount: 6, happiness: 10 });
    expect(engine.evaluateScheduled(BASE)).toBeNull();
  });

  it('welcome-back không focus → hoãn vào pendingFocusMessage', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine = createProactivityEngine({ getNow: () => BASE });
    engine.setSnapshot({ minutesAway: 300 });
    expect(engine.evaluateScheduled(BASE)).toBeNull();
    const pending = engine.pendingFocusMessage();
    expect(pending?.trigger).toBe('welcome-back');
    expect(pending?.text).toContain('quay lại');
    expect(engine.pendingFocusMessage()).toBeNull(); // clear sau 1 lần đọc
  });

  it('welcome-back có focus + activity → bắn luôn, kèm biến thể buổi dở', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine = createProactivityEngine({ getNow: () => BASE });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE);
    engine.setSnapshot({ minutesAway: 300, planInProgress: true, remainingSteps: 2 });
    const msg = engine.evaluateScheduled(BASE);
    expect(msg?.trigger).toBe('welcome-back');
    expect(msg?.text).toContain('2 bước chưa xong');
    engine.markFired('welcome-back', BASE);
  });

  it('welcome-back gate 1 lần/ngày qua flyers_last_welcome_at', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine1 = createProactivityEngine({ getNow: () => BASE });
    engine1.setFocus(true, BASE);
    engine1.noteActivity(BASE);
    engine1.setSnapshot({ minutesAway: 300 });
    engine1.evaluateScheduled(BASE);
    engine1.markFired('welcome-back', BASE);

    const engine2 = createProactivityEngine({ getNow: () => BASE + 60_000 });
    engine2.setFocus(true, BASE + 60_000);
    engine2.noteActivity(BASE + 60_000);
    engine2.setSnapshot({ minutesAway: 400 });
    expect(engine2.evaluateScheduled(BASE + 60_000)).toBeNull();
  });

  it('chưa activity 60s gần nhất → chặn (trừ welcome đã focus)', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine = createProactivityEngine({ getNow: () => BASE + 10 * 60_000 });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE); // 10 phút trước — ngoài window 60s
    engine.setSnapshot({ minutesIdle: 12 });
    expect(engine.evaluateScheduled(BASE + 10 * 60_000)).toBeNull();
    engine.noteActivity(BASE + 10 * 60_000);
    expect(engine.evaluateScheduled(BASE + 10 * 60_000)?.trigger).toBe('check-in');
  });

  it('priority: welcome (1) > srs-due/care (2) > check-in (3)', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine = createProactivityEngine({ getNow: () => BASE });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE);
    engine.setSnapshot({ minutesAway: 300, srsDueCount: 6, happiness: 10, minutesIdle: 20 });
    expect(engine.evaluateScheduled(BASE)?.trigger).toBe('welcome-back');
  });

  it('trần khối lượng 6/giờ', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    let now = BASE;
    const engine = createProactivityEngine({ getNow: () => now });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE);
    for (let i = 0; i < 6; i += 1) {
      engine.markFired('check-in', now);
      now += 2 * 60_000;
    }
    engine.setSnapshot({ minutesIdle: 30 });
    expect(engine.evaluateScheduled(now)).toBeNull();
  });

  it('srs-due: due ≥5, 1 lần/session, gợi ý next-quest', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine = createProactivityEngine({ getNow: () => BASE });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE);
    engine.setSnapshot({ srsDueCount: 5 });
    const msg = engine.evaluateScheduled(BASE);
    expect(msg?.trigger).toBe('srs-due');
    expect(msg?.suggestedAction).toBe('next-quest');
    engine.markFired('srs-due', BASE);
    expect(engine.evaluateScheduled(BASE + 5 * 60_000)).toBeNull();
  });

  it('streak-save: chưa học hôm nay + <2h tới nửa đêm, gate ngày', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine = createProactivityEngine({ getNow: () => BASE });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE);
    engine.setSnapshot({ studiedToday: false, streak: 5 });
    const msg = engine.evaluateScheduled(BASE);
    expect(msg?.trigger).toBe('streak-save');
    expect(msg?.text).toContain('5 ngày');
    engine.markFired('streak-save', BASE);
    expect(engine.evaluateScheduled(BASE + 60_000)).toBeNull();
  });

  it('game-comment: cooldown riêng 20s + toàn cục 90s', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    let now = BASE;
    const engine = createProactivityEngine({ getNow: () => now });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE);
    const msg = engine.evaluateGameComment('win');
    expect(msg?.trigger).toBe('game-comment');
    expect(msg?.priority).toBe(3);
    engine.markFired('game-comment', now);
    now += 10_000;
    expect(engine.evaluateGameComment('combo')).toBeNull();
    now += 10_000; // đủ 20s cooldown riêng nhưng mới 20s từ global
    expect(engine.evaluateGameComment('combo')).toBeNull();
    now += 70_000;
    expect(engine.evaluateGameComment('combo')?.text).toContain('Combo');
  });

  it('check-in bị chặn khi chat panel đang mở (pri 3 chờ)', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine = createProactivityEngine({ getNow: () => BASE });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE);
    engine.setChatPanelOpen(true);
    engine.setSnapshot({ minutesIdle: 12 });
    expect(engine.evaluateScheduled(BASE)).toBeNull();
  });
});
```

- [x] **Step 2: Chạy test verify fail**

Run: `npx vitest run src/utils/companionProactivity.test.ts`
Expected: FAIL — `Cannot find module './companionProactivity'`.

- [x] **Step 3: Viết implementation**

Tạo `src/utils/companionProactivity.ts`:

```ts
import type { Assistant3DEmote } from '../three/companionBuilder';
import type { AssistantNavTarget } from './petBridge';

export const PROACTIVE_MESSAGE_EVENT = 'flyers-companion-proactive';
export const PROACTIVE_GLOBAL_COOLDOWN_MS = 90_000;
export const PROACTIVE_ACTIVITY_WINDOW_MS = 60_000;
export const PROACTIVE_HOURLY_CAP = 6;
export const PROACTIVE_GAME_COMMENT_COOLDOWN_MS = 20_000;
export const PROACTIVE_CARE_NUDGE_COOLDOWN_MS = 30 * 60_000;
export const PROACTIVE_CHECKIN_IDLE_MS = 10 * 60_000;
export const PROACTIVE_CHECKIN_COOLDOWN_MS = 15 * 60_000;
export const PROACTIVE_WELCOME_GAP_MS = 4 * 60 * 60_000;

const WELCOME_DAY_KEY = 'flyers_last_welcome_at';
const STREAK_SAVE_DAY_KEY = 'flyers_last_streak_save_at';

export type ProactiveTrigger =
  | 'welcome-back'
  | 'srs-due'
  | 'game-comment'
  | 'care-nudge'
  | 'check-in'
  | 'streak-save';

export interface ProactiveMessage {
  trigger: ProactiveTrigger;
  kind: 'statement' | 'question';
  text: string;
  englishPhrase?: string;
  emote: Assistant3DEmote;
  action: string;
  suggestedAction?: AssistantNavTarget;
  chips?: string[];
  priority: 1 | 2 | 3;
}

export interface ProactivitySnapshot {
  srsDueCount: number;
  happiness: number;
  satiety: number;
  streak: number;
  duelDebtOwed: boolean;
  planInProgress: boolean;
  remainingSteps: number;
  minutesIdle: number;
  minutesAway: number;
  studiedToday: boolean;
  chatPanelOpen: boolean;
}

function defaultSnapshot(): ProactivitySnapshot {
  return {
    srsDueCount: 0,
    happiness: 75,
    satiety: 75,
    streak: 0,
    duelDebtOwed: false,
    planInProgress: false,
    remainingSteps: 0,
    minutesIdle: 0,
    minutesAway: 0,
    studiedToday: true,
    chatPanelOpen: false,
  };
}

function dayKey(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function readDayGate(key: string, now: number): boolean {
  // true = ĐÃ dùng hôm nay (bị chặn)
  try {
    return localStorage.getItem(key) === dayKey(now);
  } catch {
    return false;
  }
}

function writeDayGate(key: string, now: number): void {
  try {
    localStorage.setItem(key, dayKey(now));
  } catch {
    // storage hỏng — bỏ qua
  }
}

function minutesToMidnight(now: number): number {
  const d = new Date(now);
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  return Math.max(0, (next - now) / 60_000);
}

const TRIGGER_ORDER: ProactiveTrigger[] = [
  'welcome-back',
  'streak-save',
  'srs-due',
  'care-nudge',
  'check-in',
];

export function createProactivityEngine(options?: { getNow?: () => number }) {
  const getNow = options?.getNow ?? (() => Date.now());
  const now0 = getNow();

  let lastActivityAt = now0;
  let hasFocus = false;
  let lastGlobalAt = 0;
  let firedTimestamps: number[] = [];
  let welcomePending = false;
  let srsDueFiredThisSession = false;
  const lastFiredAt: Record<ProactiveTrigger, number> = {
    'welcome-back': 0,
    'srs-due': 0,
    'game-comment': 0,
    'care-nudge': 0,
    'check-in': 0,
    'streak-save': 0,
  };
  let snapshot: ProactivitySnapshot = defaultSnapshot();

  function buildWelcomeMessage(): ProactiveMessage {
    let text = 'Chào cậu quay lại nè! Hôm nay học gì ha?';
    if (snapshot.planInProgress && snapshot.remainingSteps > 0) {
      text = `Buổi trước còn ${snapshot.remainingSteps} bước chưa xong đó, làm tiếp không?`;
    } else if (snapshot.duelDebtOwed) {
      text = 'Còn nợ mình 1 trận đó, giờ trả nợ không?';
    }
    return {
      trigger: 'welcome-back',
      kind: 'question',
      text,
      englishPhrase: 'Welcome back!',
      emote: 'wave',
      action: 'wave',
      chips: ['Học thôi', 'Để sau'],
      priority: 1,
    };
  }

  function buildScheduledMessage(trigger: ProactiveTrigger): ProactiveMessage | null {
    switch (trigger) {
      case 'welcome-back':
        return buildWelcomeMessage();
      case 'streak-save':
        return {
          trigger,
          kind: 'question',
          text: `Chuỗi ${snapshot.streak} ngày sứt mẻ rồi đó! Học 1 bài nhỏ giữ chuỗi không?`,
          emote: 'cheer',
          action: 'cheer',
          chips: ['Giữ chuỗi', 'Thôi'],
          priority: 1,
        };
      case 'srs-due':
        return {
          trigger,
          kind: 'question',
          text: `Có ${snapshot.srsDueCount} từ sắp quên đó, ôn lần chót không nè?`,
          emote: 'think',
          action: 'think',
          suggestedAction: 'next-quest',
          chips: ['Ôn ngay', 'Để sau'],
          priority: 2,
        };
      case 'care-nudge':
        return {
          trigger,
          kind: 'statement',
          text: 'Mình đói lả rồi, cho ăn chút nè nha~',
          emote: 'sad',
          action: 'sad',
          suggestedAction: 'pet-play',
          priority: 2,
        };
      case 'check-in':
        return {
          trigger,
          kind: 'question',
          text: 'Cậu đang làm gì vậy? Khó quá thì nói mình nghe nha',
          emote: 'talk',
          action: 'talk',
          chips: ['Dễ mà', 'Khó quá'],
          priority: 3,
        };
      default:
        return null;
    }
  }

  function passesVolumeCap(now: number): boolean {
    firedTimestamps = firedTimestamps.filter((t) => now - t < 60 * 60_000);
    return firedTimestamps.length < PROACTIVE_HOURLY_CAP;
  }

  function passesGlobalCooldown(now: number): boolean {
    return now - lastGlobalAt >= PROACTIVE_GLOBAL_COOLDOWN_MS;
  }

  function hasRecentActivity(now: number): boolean {
    return now - lastActivityAt <= PROACTIVE_ACTIVITY_WINDOW_MS;
  }

  function welcomeDataOk(now: number): boolean {
    return snapshot.minutesAway * 60_000 >= PROACTIVE_WELCOME_GAP_MS && !readDayGate(WELCOME_DAY_KEY, now);
  }

  function markFired(trigger: ProactiveTrigger, now?: number): void {
    const t = now ?? getNow();
    lastFiredAt[trigger] = t;
    lastGlobalAt = t;
    firedTimestamps.push(t);
    if (trigger === 'welcome-back') writeDayGate(WELCOME_DAY_KEY, t);
    if (trigger === 'streak-save') writeDayGate(STREAK_SAVE_DAY_KEY, t);
    if (trigger === 'srs-due') srsDueFiredThisSession = true;
    welcomePending = false;
  }

  function evaluateScheduled(nowArg?: number): ProactiveMessage | null {
    const now = nowArg ?? getNow();
    if (!passesVolumeCap(now) || !passesGlobalCooldown(now)) return null;

    if (welcomeDataOk(now)) {
      if (hasFocus) {
        return buildScheduledMessage('welcome-back');
      }
      welcomePending = true; // mất focus → hoãn chờ focus trở lại
    }
    if (!hasFocus || !hasRecentActivity(now)) return null;

    const candidates: ProactiveTrigger[] = [];
    if (
      snapshot.srsDueCount >= 5 &&
      !srsDueFiredThisSession &&
      !readDayGate(WELCOME_DAY_KEY, now)
    ) {
      candidates.push('srs-due');
    }
    if (
      (snapshot.happiness < 25 || snapshot.satiety < 25) &&
      now - lastFiredAt['care-nudge'] >= PROACTIVE_CARE_NUDGE_COOLDOWN_MS
    ) {
      candidates.push('care-nudge');
    }
    if (
      snapshot.minutesIdle >= PROACTIVE_CHECKIN_IDLE_MS / 60_000 &&
      now - lastFiredAt['check-in'] >= PROACTIVE_CHECKIN_COOLDOWN_MS &&
      !snapshot.chatPanelOpen
    ) {
      candidates.push('check-in');
    }
    if (
      !snapshot.studiedToday &&
      minutesToMidnight(now) < 120 &&
      !readDayGate(STREAK_SAVE_DAY_KEY, now)
    ) {
      candidates.push('streak-save');
    }

    for (const trigger of TRIGGER_ORDER) {
      if (candidates.includes(trigger)) return buildScheduledMessage(trigger);
    }
    return null;
  }

  function evaluateGameComment(
    outcome: 'win' | 'combo' | 'miss',
    nowArg?: number
  ): ProactiveMessage | null {
    const now = nowArg ?? getNow();
    if (!hasFocus || !hasRecentActivity(now)) return null;
    if (!passesVolumeCap(now) || !passesGlobalCooldown(now)) return null;
    if (now - lastFiredAt['game-comment'] < PROACTIVE_GAME_COMMENT_COOLDOWN_MS) return null;

    const lines: Record<typeof outcome, { text: string; emote: Assistant3DEmote }> = {
      win: { text: 'Đỉnh đó! Cậu làm mình nể quá trời', emote: 'cheer' },
      combo: { text: 'Combo xịn quá! Tiếp nào', emote: 'celebrate' },
      miss: { text: 'Ai nha, từ đó khó ghê ha? Mình đọc lại cho nè', emote: 'sad' },
    };
    const line = lines[outcome];
    return {
      trigger: 'game-comment',
      kind: 'statement',
      text: line.text,
      emote: line.emote,
      action: line.emote,
      priority: 3,
    };
  }

  function pendingFocusMessage(): ProactiveMessage | null {
    if (!welcomePending) return null;
    welcomePending = false;
    return buildWelcomeMessage();
  }

  return {
    noteActivity(now?: number) {
      lastActivityAt = now ?? getNow();
    },
    setFocus(focused: boolean, now?: number) {
      hasFocus = focused;
      if (focused) lastActivityAt = now ?? getNow();
    },
    setChatPanelOpen(open: boolean) {
      snapshot = { ...snapshot, chatPanelOpen: open };
    },
    setSnapshot(partial: Partial<ProactivitySnapshot>) {
      snapshot = { ...snapshot, ...partial };
    },
    evaluateScheduled,
    evaluateGameComment,
    markFired,
    pendingFocusMessage,
  };
}

export type ProactivityEngine = ReturnType<typeof createProactivityEngine>;
```

- [x] **Step 4: Chạy test verify pass**

Run: `npx vitest run src/utils/companionProactivity.test.ts`
Expected: 12 test PASS.

- [x] **Step 5: Commit**

```bash
git add src/utils/companionProactivity.ts src/utils/companionProactivity.test.ts
git commit -m "feat: companion proactivity engine with focus gate and cooldowns

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

### Task 3: Chat route — memory + journey context + `memoryNote` (Spec A §6)

**Files:**
- Modify: `app/api/assistant/chat/route.ts`
- Test: `app/api/assistant/chat/route.test.ts`

**Interfaces:**
- Consumes: không phụ thuộc Task trước (task độc lập, route tự chứa).
- Produces: `AssistantContextPayload` có thêm `memory?: { nickname?: string; preferences?: string[]; digest?: string[] }` và `journey?: { srsDueCount?: number; weakWords?: { en: string; vi: string }[]; deckSummary?: string }`; `NormalizedAssistantPayload` có thêm `memoryNote: string` (luôn có mặt trong response, `''` nếu model bỏ trống). Task 7 build context payload dùng đúng 2 field này; Task 7 đọc `data.memoryNote`.

- [x] **Step 1: Viết failing test — thêm 4 test vào `route.test.ts`**

Thêm biến capture ở đầu file (sau dòng `const generateContent = vi.fn();`):

```ts
let capturedSystem = '';
```

Thêm 4 test vào trong `describe` hiện có:

```ts
describe('assistant chat memory + journey context', () => {
  it('nhét memory + journey vào system prompt khi context có', async () => {
    askLLM.mockImplementation((_prompt: string, opts: { system?: string }) => {
      capturedSystem = opts.system || '';
      return { ...GEMINI_REPLY };
    });

    const res = await POST(
      chatRequest({
        message: 'nhớ gì về mình?',
        context: {
          memory: {
            nickname: 'Nam',
            preferences: ['thích rồng'],
            digest: ['Người dùng: hỏi từ đẹp | Bubo: trả lời văng văn'],
          },
          journey: {
            srsDueCount: 7,
            weakWords: [{ en: 'backyard', vi: 'sân sau' }],
            deckSummary: 'Deck My place',
          },
        },
      })
    );

    expect(res.status).toBe(200);
    expect(capturedSystem).toContain('KÝ ỨC VỀ NGƯỜI DÙNG');
    expect(capturedSystem).toContain('Nam');
    expect(capturedSystem).toContain('thích rồng');
    expect(capturedSystem).toContain('LỘ TRÌNH HỌC');
    expect(capturedSystem).toContain('7 từ sắp quên');
    expect(capturedSystem).toContain('backyard');
  });

  it('thiếu memory/journey → prompt bỏ 2 mục đó, vẫn 200', async () => {
    askLLM.mockImplementation((_prompt: string, opts: { system?: string }) => {
      capturedSystem = opts.system || '';
      return { ...GEMINI_REPLY };
    });

    const res = await POST(chatRequest({ message: 'xin chào' }));

    expect(res.status).toBe(200);
    expect(capturedSystem).not.toContain('KÝ ỨC VỀ NGƯỜI DÙNG');
    expect(capturedSystem).not.toContain('LỘ TRÌNH HỌC');
  });

  it('memoryNote dài >120 ký tự → sanitize còn 120', async () => {
    askLLM.mockResolvedValue({ ...GEMINI_REPLY, memoryNote: 'x'.repeat(200) });

    const res = await POST(chatRequest({ message: 'gọi mình là Nam' }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.memoryNote).toHaveLength(120);
  });

  it('payload thiếu memoryNote → hợp lệ, memoryNote rỗng', async () => {
    askLLM.mockResolvedValue({ ...GEMINI_REPLY });

    const res = await POST(chatRequest({ message: 'xin chào' }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.memoryNote).toBe('');
  });
});
```

`beforeEach` đã có `askLLM.mockReset()` — `capturedSystem` chỉ đọc sau khi mock set lại trong từng test, không cần reset thêm.

- [x] **Step 2: Chạy test verify fail**

Run: `npx vitest run app/api/assistant/chat/route.test.ts`
Expected: 4 test mới FAIL — `expect(data.memoryNote).toHaveLength(120)` nhận `undefined`, và test 1 FAIL vì system chưa có 'KÝ ỨC VỀ NGƯỜI DÙNG'. 3 test cũ vẫn PASS.

- [x] **Step 3: Implement route.ts**

3 sửa đổi, giữ nguyên mọi cơ chế fallback:

**(a) Context types + payload type** — `AssistantContextPayload` thêm 2 field, `NormalizedAssistantPayload` thêm `memoryNote: string;`:

```ts
interface AssistantContextPayload {
  // ... 12 field cũ giữ nguyên ...
  memory?: { nickname?: string; preferences?: string[]; digest?: string[] };
  journey?: { srsDueCount?: number; weakWords?: { en: string; vi: string }[]; deckSummary?: string };
}

interface NormalizedAssistantPayload {
  replyVi: string;
  englishPhrase: string;
  emotion: string;
  action: string;
  moodDelta: number;
  suggestedAction: string;
  suggestedActionLabel: string;
  memoryNote: string;
}
```

**(b) `normalizeAssistantPayload`** — return object thêm:

```ts
  return {
    replyVi:
      sanitizeText(raw.replyVi, 450) || 'Mình nghe rõ rồi nè! Cậu muốn học tiếp phần nào?',
    englishPhrase: sanitizeText(raw.englishPhrase, 160),
    emotion,
    action,
    moodDelta,
    suggestedAction,
    suggestedActionLabel,
    memoryNote: sanitizeText(raw.memoryNote, 120),
  };
```

**(c) Prompt sections + rule** — trong `POST`, sau dòng `const liveCtx = sanitizeText(ctx.liveActivityTitle, 100);` thêm:

```ts
  const memorySection = ctx.memory
    ? [
        'KÝ ỨC VỀ NGƯỜI DÙNG:',
        `- Tên gọi: ${ctx.memory.nickname ? sanitizeText(ctx.memory.nickname, 40) : '(chưa biết — hãy tự nhiên hỏi tên cậu ấy 1 lần)'}`,
        `- Sở thích: ${
          ctx.memory.preferences?.length
            ? ctx.memory.preferences.slice(0, 5).map((p) => sanitizeText(p, 60)).join('; ')
            : '(chưa có)'
        }`,
        `- Chuyện đã kể: ${
          ctx.memory.digest?.length
            ? ctx.memory.digest.slice(-3).map((d) => sanitizeText(d, 80)).join(' | ')
            : '(chưa có)'
        }`,
      ].join('\n')
    : '';
  const journeySection = ctx.journey
    ? `LỘ TRÌNH HỌC: ${sanitizeText(ctx.journey.deckSummary, 120) || 'chưa có deck'}; ${
        typeof ctx.journey.srsDueCount === 'number' && Number.isFinite(ctx.journey.srsDueCount)
          ? Math.max(0, Math.round(ctx.journey.srsDueCount))
          : 0
      } từ sắp quên${
        ctx.journey.weakWords?.length
          ? `, yếu nhất: ${ctx.journey.weakWords
              .slice(0, 5)
              .map((w) => `"${sanitizeText(w?.en, 40)}" (${sanitizeText(w?.vi, 60)})`)
              .join(', ')}`
          : ''
      }`
    : '';
```

Trong mảng `systemInstruction`, chèn ngay sau dòng `Bối cảnh màn hình hiện tại...` (dòng có `${wordContext}`):

```ts
    ...(memorySection ? [memorySection] : []),
    ...(journeySection ? [journeySection] : []),
```

Và trong QUY TẮC, thêm 1 dòng sau rule `CHỦ ĐỘNG TƯƠNG TÁC & ĐIỀU HƯỚNG`:

```ts
    `- KÝ ỨC & LỘ TRÌNH: nếu có mục "KÝ ỨC VỀ NGƯỜI DÙNG", xưng gọi theo Tên gọi; chủ động nhắc các từ yếu/sắp quên khi liên quan; không kể lại chuyện cũ quá 1 lần mỗi phiên.`,
```

**(d) GLM contract + Gemini schema** — trong `jsonContractInstruction` đổi `'trả đúng 1 JSON object có đủ 7 field sau'` thành `'trả đúng 1 JSON object có đủ 8 field sau'` và thêm dòng sau `suggestedActionLabel`:

```ts
        '  "memoryNote": string (optional, tối đa 120 ký tự, ghi nhớ fact lâu dài về người dùng dạng "gọi mình là X" hoặc sở thích; trả "" nếu không có gì để nhớ),',
```

Trong `responseSchema.properties` (path Gemini), thêm property sau `suggestedActionLabel` — **không** thêm vào `required`:

```ts
                memoryNote: {
                  type: Type.STRING,
                  description:
                    'Ghi nhớ fact lâu dài về người dùng (tên gọi, sở thích), tối đa 120 ký tự; để trống "" nếu không có.',
                },
```

- [x] **Step 4: Chạy test verify pass**

Run: `npx vitest run app/api/assistant/chat/route.test.ts`
Expected: 7 test PASS (3 cũ + 4 mới).

- [x] **Step 5: Commit**

```bash
git add app/api/assistant/chat/route.ts app/api/assistant/chat/route.test.ts
git commit -m "feat: add memory and journey context to assistant chat

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

### Task 4: `companionTutor.ts` — plan buổi học 5 bước + state (Spec B §3)

**Files:**
- Create: `src/utils/companionTutor.ts`
- Test: `src/utils/companionTutor.test.ts`

**Interfaces:**
- Consumes: `VocabItem` (`src/data/flyersDecks.ts:4`), `LearningSignalsState` (`src/utils/companion.ts`), `buildSrsReviewSummary` + `normalizeSrsWordKey` (`src/utils/vocabSrs.ts` — `summary.allEntries`/`dueEntries` đã có sẵn ở `VocabSrsSummary`). Không sửa vocabSrs.ts.
- Produces: `TUTOR_STORAGE_KEY` (`'flyers_companion_tutor_v1'`), `NEW_WORDS_MIN = 4`, `NEW_WORDS_MAX = 6`, `STEP_COUNT = 5`, `LESSON_STEP_LABELS` (tuple 5 nhãn), types `TutorDueWord`, `SessionPlan`, `TutorSessionState` (có `swap34: boolean`), hàm `defaultTutorSession`, `readTutorSession`, `writeTutorSession`, `buildSessionPlan(input {dueEntries, newItems, now})`, `collectPlanInputs(params {uid?, poolItems, masteryMap, learningSignals?}) → {dueEntries, newItems}`, `startSession(state, {dueEntries, newItems}, now)`, `advanceStep(state, now)`, `setStepOrder(state, swap34)`, `orderedStepIndexes(state)`, `recordWrongAnswer(state, item)`, `currentPlanWords(plan)`. Task 5/7/8/9 dùng các tên này nguyên văn.

- [x] **Step 1: Viết failing test — `src/utils/companionTutor.test.ts`**

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  NEW_WORDS_MAX,
  TUTOR_STORAGE_KEY,
  advanceStep,
  buildSessionPlan,
  collectPlanInputs,
  currentPlanWords,
  defaultTutorSession,
  orderedStepIndexes,
  readTutorSession,
  recordWrongAnswer,
  setStepOrder,
  startSession,
  type TutorDueWord,
} from './companionTutor';
import type { VocabItem } from '../data/flyersDecks';

class MemoryStorage {
  private store = new Map<string, string>();
  getItem(k: string): string | null {
    return this.store.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.store.set(k, v);
  }
  removeItem(k: string): void {
    this.store.delete(k);
  }
  clear(): void {
    this.store.clear();
  }
}

function item(en: string, vi: string): VocabItem {
  return { id: `id-${en}`, en, vi };
}

function dueWord(en: string, vi: string, opts?: { priorityScore?: number; recallPercent?: number }): TutorDueWord {
  return {
    wordKey: en,
    item: item(en, vi),
    priorityScore: opts?.priorityScore ?? 0,
    recallPercent: opts?.recallPercent ?? 50,
    lapses: 0,
  };
}

const NOW = new Date('2026-12-13T20:00:00').getTime();

beforeEach(() => {
  vi.stubGlobal('localStorage', new MemoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('buildSessionPlan', () => {
  it('tỷ lệ ôn:mới ≈ 70:30 khi đủ due (6 mới / 14 ôn)', () => {
    const due = Array.from({ length: 20 }, (_, i) =>
      dueWord(`due${i}`, `từ ${i}`, { priorityScore: 1000 - i, recallPercent: 80 })
    );
    const fresh = Array.from({ length: 12 }, (_, i) => item(`new${i}`, `mới ${i}`));

    const plan = buildSessionPlan({ dueEntries: due, newItems: fresh, now: NOW });

    expect(plan.newWords).toHaveLength(NEW_WORDS_MAX); // cap cứng 6 từ mới
    expect(plan.review.weakWords).toHaveLength(15); // 1 warmup + round(6*7/3)=14 ôn ≈ 71%
  });

  it('SRS rỗng → plan chỉ từ mới, bỏ phần ôn', () => {
    const fresh = Array.from({ length: 6 }, (_, i) => item(`new${i}`, `mới ${i}`));

    const plan = buildSessionPlan({ dueEntries: [], newItems: fresh, now: NOW });

    expect(plan.warmup.word.en).toBe('new0');
    expect(plan.newWords).toHaveLength(6);
    expect(plan.review.weakWords).toEqual([plan.warmup.word]);
    expect(plan.practice.wordKeys).toHaveLength(4);
  });

  it('warmup = từ recallPercent thấp nhất, tie → priorityScore cao hơn', () => {
    const due = [
      dueWord('apple', 'quả táo', { priorityScore: 100, recallPercent: 20 }),
      dueWord('backyard', 'sân sau', { priorityScore: 900, recallPercent: 20 }),
      dueWord('cute', 'dễ thương', { priorityScore: 500, recallPercent: 80 }),
    ];
    const fresh = Array.from({ length: 5 }, (_, i) => item(`new${i}`, `mới ${i}`));

    const plan = buildSessionPlan({ dueEntries: due, newItems: fresh, now: NOW });

    expect(plan.warmup.word.en).toBe('backyard');
  });

  it('due sort priorityScore giảm dần cho phần ôn (sau khi trừ warmup)', () => {
    const due = [
      dueWord('low-recall', 'yếu', { priorityScore: 50, recallPercent: 10 }),
      dueWord('top', 'ưu tiên 1', { priorityScore: 900, recallPercent: 90 }),
      dueWord('second', 'ưu tiên 2', { priorityScore: 100, recallPercent: 90 }),
    ];
    const fresh = Array.from({ length: 4 }, (_, i) => item(`new${i}`, `mới ${i}`));

    const plan = buildSessionPlan({ dueEntries: due, newItems: fresh, now: NOW });

    expect(plan.review.weakWords[1].en).toBe('top');
    expect(plan.review.weakWords[2].en).toBe('second');
    expect(currentPlanWords(plan)).toHaveLength(5); // warmup + 4 từ mới
  });

  it('chỉ có due, không có từ mới → plan vẫn chạy', () => {
    const due = Array.from({ length: 5 }, (_, i) => dueWord(`due${i}`, `từ ${i}`));

    const plan = buildSessionPlan({ dueEntries: due, newItems: [], now: NOW });

    expect(plan.newWords).toHaveLength(0);
    expect(plan.review.weakWords).toHaveLength(5); // 1 warmup + 4 ôn
  });

  it('không có due lẫn từ mới → throw', () => {
    expect(() => buildSessionPlan({ dueEntries: [], newItems: [], now: NOW })).toThrow(
      'Không đủ từ vựng để lập buổi học'
    );
  });
});

describe('collectPlanInputs', () => {
  it('SRS chưa track gì → toàn bộ pool là từ mới', async () => {
    const { collectPlanInputs: collect } = await import('./companionTutor');
    const pool = [item('garden', 'vườn'), item('kitchen', 'nhà bếp')];

    const inputs = collect({ poolItems: pool, masteryMap: {} });

    expect(inputs.dueEntries).toHaveLength(0);
    expect(inputs.newItems).toHaveLength(2);
  });
});

describe('session state', () => {
  it('storage hỏng → readTutorSession trả default', () => {
    localStorage.setItem(TUTOR_STORAGE_KEY, 'not-json{{{');

    const state = readTutorSession();

    expect(state).toEqual(defaultTutorSession());
  });

  it('version lạ → default', () => {
    localStorage.setItem(TUTOR_STORAGE_KEY, JSON.stringify({ version: 99 }));

    expect(readTutorSession()).toEqual(defaultTutorSession());
  });

  it('startSession → advanceStep ×5 hoàn thành buổi: completedSessions 1, plan null', () => {
    const due = Array.from({ length: 5 }, (_, i) => dueWord(`due${i}`, `từ ${i}`));
    const fresh = Array.from({ length: 4 }, (_, i) => item(`new${i}`, `mới ${i}`));

    let state = startSession(readTutorSession(), { dueEntries: due, newItems: fresh }, NOW);
    expect(state.plan).not.toBeNull();
    expect(state.stepIndex).toBe(0);

    for (let i = 0; i < 4; i += 1) state = advanceStep(state, NOW);
    expect(state.stepIndex).toBe(4); // đang ở bước Chốt

    state = advanceStep(state, NOW);
    expect(state.plan).toBeNull();
    expect(state.completedSessions).toBe(1);
    expect(state.lastCompletedAt).toBe(NOW);

    // persist xuống storage
    expect(readTutorSession().completedSessions).toBe(1);
  });

  it('swap34 đổi thứ tự bước 3↔4', () => {
    let state = readTutorSession();
    expect(orderedStepIndexes(state)).toEqual([0, 1, 2, 3, 4]);

    state = setStepOrder(state, true);
    expect(orderedStepIndexes(state)).toEqual([0, 1, 3, 2, 4]);
    expect(readTutorSession().swap34).toBe(true);
  });

  it('recordWrongAnswer dedupe theo normalizeSrsWordKey', () => {
    const fresh = Array.from({ length: 4 }, (_, i) => item(`new${i}`, `mới ${i}`));
    let state = startSession(readTutorSession(), { dueEntries: [], newItems: fresh }, NOW);

    state = recordWrongAnswer(state, item('Garden', 'vườn'));
    state = recordWrongAnswer(state, item('garden', 'vườn')); // trùng key → bỏ qua

    expect(state.plan?.review.weakWords.filter((w) => w.en.toLowerCase() === 'garden')).toHaveLength(1);
  });
});
```

- [x] **Step 2: Chạy test verify fail**

Run: `npx vitest run src/utils/companionTutor.test.ts`
Expected: FAIL — `Cannot find module './companionTutor'`.

- [x] **Step 3: Implement `src/utils/companionTutor.ts`**

```ts
import type { VocabItem } from '../data/flyersDecks';
import type { LearningSignalsState } from './companion';
import { buildSrsReviewSummary, normalizeSrsWordKey } from './vocabSrs';

export const TUTOR_STORAGE_KEY = 'flyers_companion_tutor_v1';
export const NEW_WORDS_MIN = 4;
export const NEW_WORDS_MAX = 6;
export const STEP_COUNT = 5;
export const LESSON_STEP_LABELS = [
  'Khởi động',
  'Học từ mới',
  'Luyện',
  'Chơi đấu trí',
  'Chốt',
] as const;

export interface TutorDueWord {
  wordKey: string;
  item: VocabItem;
  priorityScore: number;
  recallPercent: number;
  lapses: number;
}

export interface SessionPlan {
  warmup: { word: VocabItem };
  newWords: VocabItem[];
  practice: { tool: 'dictation' | 'part1'; wordKeys: string[] };
  duel: { tool: 'minigame' };
  review: { weakWords: VocabItem[] };
  createdAt: number;
}

export interface TutorSessionState {
  version: 1;
  plan: SessionPlan | null;
  stepIndex: number;
  completedSessions: number;
  duelDebtOwedAt: number | null;
  lastCompletedAt: number;
  swap34: boolean; // autonomy: tráo bước 3↔4
}

export function defaultTutorSession(): TutorSessionState {
  return {
    version: 1,
    plan: null,
    stepIndex: 0,
    completedSessions: 0,
    duelDebtOwedAt: null,
    lastCompletedAt: 0,
    swap34: false,
  };
}

function isValidTutorSession(value: unknown): value is TutorSessionState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  return obj.version === 1 && typeof obj.completedSessions === 'number';
}

export function readTutorSession(): TutorSessionState {
  try {
    const raw = localStorage.getItem(TUTOR_STORAGE_KEY);
    if (!raw) return defaultTutorSession();
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidTutorSession(parsed)) return defaultTutorSession();
    const stepIndex =
      typeof parsed.stepIndex === 'number' && Number.isFinite(parsed.stepIndex)
        ? Math.max(0, Math.min(STEP_COUNT - 1, Math.round(parsed.stepIndex)))
        : 0;
    return { ...defaultTutorSession(), ...parsed, stepIndex };
  } catch {
    return defaultTutorSession();
  }
}

export function writeTutorSession(state: TutorSessionState): void {
  try {
    localStorage.setItem(TUTOR_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage đầy/hỏng — bỏ qua, phiên hiện tại vẫn chạy trên state trong nhớ
  }
}

export interface SessionPlanInput {
  dueEntries: TutorDueWord[];
  newItems: VocabItem[];
  now: number;
}

export function buildSessionPlan(input: SessionPlanInput): SessionPlan {
  const sortedDue = [...input.dueEntries].sort((a, b) => b.priorityScore - a.priorityScore);
  const newWords = input.newItems.slice(0, NEW_WORDS_MAX);
  if (sortedDue.length === 0 && newWords.length === 0) {
    throw new Error('Không đủ từ vựng để lập buổi học');
  }

  const newCount = Math.max(NEW_WORDS_MIN, Math.min(NEW_WORDS_MAX, newWords.length));
  const reviewCount = Math.min(sortedDue.length, Math.round((newCount * 7) / 3));

  // Warmup: từ due yếu nhất (recall thấp nhất; tie → priorityScore cao hơn)
  const warmupEntry = sortedDue.length
    ? [...sortedDue].sort(
        (a, b) => a.recallPercent - b.recallPercent || b.priorityScore - a.priorityScore
      )[0]
    : null;
  const warmupWord = warmupEntry ? warmupEntry.item : newWords[0];

  const reviewWords = sortedDue
    .filter((e) => !warmupEntry || e.wordKey !== warmupEntry.wordKey)
    .slice(0, reviewCount);

  const practiceKeys = [
    warmupEntry ? warmupEntry.wordKey : normalizeSrsWordKey(warmupWord.en),
    ...reviewWords.map((e) => e.wordKey),
  ].slice(0, 6);
  const practiceFallbackKeys = newWords.slice(0, 4).map((w) => normalizeSrsWordKey(w.en));
  const finalKeys = practiceKeys.length >= 3 ? practiceKeys : practiceKeys.concat(practiceFallbackKeys).slice(0, 6);
  const practice: SessionPlan['practice'] = {
    tool: finalKeys.length >= 3 ? 'dictation' : 'part1',
    wordKeys: finalKeys,
  };

  return {
    warmup: { word: warmupWord },
    newWords,
    practice,
    duel: { tool: 'minigame' },
    review: { weakWords: [warmupWord, ...reviewWords.map((e) => e.item)] },
    createdAt: input.now,
  };
}

export interface CollectPlanInputsParams {
  uid?: string;
  poolItems: VocabItem[];
  masteryMap: Record<string, boolean>;
  learningSignals?: LearningSignalsState;
}

export interface PlanInputs {
  dueEntries: TutorDueWord[];
  newItems: VocabItem[];
}

export function collectPlanInputs(params: CollectPlanInputsParams): PlanInputs {
  const summary = buildSrsReviewSummary({
    uid: params.uid,
    poolItems: params.poolItems,
    masteryMap: params.masteryMap,
    learningSignals: params.learningSignals,
  });
  const dueEntries: TutorDueWord[] = summary.dueEntries.map((entry) => ({
    wordKey: entry.wordKey,
    item: entry.item,
    priorityScore: entry.priorityScore,
    recallPercent: entry.recallPercent,
    lapses: entry.card.lapses,
  }));
  const trackedKeys = new Set(summary.allEntries.map((entry) => entry.wordKey));
  const newItems = params.poolItems.filter(
    (item) => !trackedKeys.has(normalizeSrsWordKey(item.en))
  );
  return { dueEntries, newItems };
}

export function startSession(
  current: TutorSessionState,
  input: { dueEntries: TutorDueWord[]; newItems: VocabItem[] },
  now: number
): TutorSessionState {
  const plan = buildSessionPlan({ ...input, now });
  const next: TutorSessionState = { ...current, plan, stepIndex: 0, swap34: false };
  writeTutorSession(next);
  return next;
}

export function advanceStep(state: TutorSessionState, now: number): TutorSessionState {
  if (!state.plan) return state;
  const stepIndex = state.stepIndex + 1;
  if (stepIndex < STEP_COUNT) {
    const next = { ...state, stepIndex };
    writeTutorSession(next);
    return next;
  }
  const next: TutorSessionState = {
    ...state,
    plan: null,
    stepIndex: 0,
    completedSessions: state.completedSessions + 1,
    lastCompletedAt: now,
    swap34: false,
  };
  writeTutorSession(next);
  return next;
}

export function setStepOrder(state: TutorSessionState, swap34: boolean): TutorSessionState {
  const next = { ...state, swap34 };
  writeTutorSession(next);
  return next;
}

export function orderedStepIndexes(state: TutorSessionState): number[] {
  return state.swap34 ? [0, 1, 3, 2, 4] : [0, 1, 2, 3, 4];
}

export function recordWrongAnswer(state: TutorSessionState, item: VocabItem): TutorSessionState {
  if (!state.plan) return state;
  const key = normalizeSrsWordKey(item.en);
  if (state.plan.review.weakWords.some((w) => normalizeSrsWordKey(w.en) === key)) return state;
  const next: TutorSessionState = {
    ...state,
    plan: { ...state.plan, review: { weakWords: [...state.plan.review.weakWords, item] } },
  };
  writeTutorSession(next);
  return next;
}

export function currentPlanWords(plan: SessionPlan): VocabItem[] {
  return [plan.warmup.word, ...plan.newWords];
}
```

- [x] **Step 4: Chạy test verify pass**

Run: `npx vitest run src/utils/companionTutor.test.ts`
Expected: 11 test PASS.

- [x] **Step 5: Commit**

```bash
git add src/utils/companionTutor.ts src/utils/companionTutor.test.ts
git commit -m "feat: companion tutor session plan and state

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```
