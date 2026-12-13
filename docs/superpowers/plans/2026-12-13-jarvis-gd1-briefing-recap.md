# JARVIS GĐ1 — Hero Briefing + Session Recap — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bubo chào chủ động trên HomePage (briefing 1 câu + CTA, đọc to 1 lần/ngày) và tóm tắt buổi học bằng dữ liệu thật thay câu generic; kèm consent khi chèn từ hay sai + decay 14 ngày cho error boosts.

**Architecture:** Pure util mới `companionBriefing.ts` (buildBriefing + speak-gate helpers, test thuần vitest); extract `duelOutcomeOf` từ `settleDuel` để recap dùng chung; HomePage render banner + TTS qua `speakVietnameseOrMixed`; VA3D sửa 2 callback có sẵn (completion recap + startTutorPlan consent); decay là filter mới trong `topErrorPatternBoosts`.

**Tech Stack:** TypeScript, React, vitest, Web Speech API (đã có), localStorage (key `flyers_*`).

**Spec:** `docs/superpowers/specs/2026-12-13-jarvis-gd1-briefing-recap-design.md`

## Global Constraints

- Không thêm npm dependency mới.
- KHÔNG sửa: `src/utils/vocabSrs.ts`, game components (MemoryMatchGame, GameHub, …), `firestore.rules`, `firebase-applet-config.json`, `metadata.json`, `firebase-blueprint.json`.
- Storage keys theo convention `flyers_*`: key mới `flyers_last_briefing_at`; đọc prefs từ key có sẵn `flyers_3d_assistant_prefs_v2` (không ghi đè key đó).
- Mọi read/write localStorage bọc try/catch.
- Copy tiếng Việt ≤ 1 câu, giọng thân thiện cho trẻ 9–12.
- Commit KHÔNG dùng `git add -A`/`git add .` — liệt kê path tường minh. KHÔNG commit `.gitignore`, `package-lock.json`, `next-env.d.ts`, `.netlify/`.
- Mỗi commit kết thúc trailer: `Co-Authored-By: Claude Code <noreply@anthropic.com>`
- TDD: viết test trước, chạy thấy FAIL đúng lý do, rồi mới viết code.

---

### Task 1: Extract `duelOutcomeOf` từ `settleDuel`

**Files:**
- Modify: `src/utils/companionTutor.ts:326-347`
- Test: `src/utils/companionTutor.test.ts`

**Interfaces:**
- Consumes: không (pure function mới).
- Produces: `export function duelOutcomeOf(userScore: number, buboScore: number): DuelOutcome` — Task 6 (recap) dùng.

- [x] **Step 1: Write the failing test**

Thêm vào `src/utils/companionTutor.test.ts` (import `duelOutcomeOf` vào import block có sẵn từ `'./companionTutor'`):

```typescript
describe('duelOutcomeOf', () => {
  it('userScore > buboScore → user-win', () => {
    expect(duelOutcomeOf(3, 1)).toBe('user-win');
  });

  it('userScore < buboScore → bubo-win', () => {
    expect(duelOutcomeOf(1, 4)).toBe('bubo-win');
  });

  it('hòa → draw', () => {
    expect(duelOutcomeOf(2, 2)).toBe('draw');
  });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/utils/companionTutor.test.ts`
Expected: FAIL — `duelOutcomeOf` không tồn tại trong export.

- [x] **Step 3: Write minimal implementation**

Trong `src/utils/companionTutor.ts`, thêm hàm ngay trên `settleDuel` (giữ comment `Duel: Bubo virtual opponent…` và type `DuelOutcome` nguyên vị trí):

```typescript
// Tỷ số → kết quả trận (dùng chung settleDuel + session recap).
export function duelOutcomeOf(userScore: number, buboScore: number): DuelOutcome {
  return userScore > buboScore ? 'user-win' : userScore < buboScore ? 'bubo-win' : 'draw';
}
```

Sửa `settleDuel` để gọi hàm mới (giữ nguyên phần còn lại):

```typescript
  const outcome = duelOutcomeOf(input.userScore, input.buboScore);
```

- [x] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/utils/companionTutor.test.ts`
Expected: PASS — test cũ của `settleDuel` vẫn green (refactor giữ behavior).

- [x] **Step 5: Commit**

```bash
git add src/utils/companionTutor.ts src/utils/companionTutor.test.ts
git commit -m "refactor: extract duelOutcomeOf từ settleDuel — dùng chung cho session recap

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 2: Decay 14 ngày cho `topErrorPatternBoosts`

**Files:**
- Modify: `src/utils/companionErrorMemory.ts:116-123`
- Test: `src/utils/companionErrorMemory.test.ts`

**Interfaces:**
- Consumes: entry shape `{wordKey, missCount, lastMissAt, …}` qua `recordErrorMiss` (có sẵn).
- Produces: signature mới `topErrorPatternBoosts(cap = 3, now = number = Date.now())` — Task 5 (HomePage banner) gọi không `now` (default). `buildErrorPatternContext` KHÔNG đổi.

- [x] **Step 1: Write the failing test**

Thêm vào describe có sẵn trong `src/utils/companionErrorMemory.test.ts` (file dùng `MemoryStorage` + `vi.stubGlobal('localStorage', …)` + dynamic `await import('./companionErrorMemory')` — nhớ reset storage trong beforeEach như các test cũ):

```typescript
describe('topErrorPatternBoosts decay 14 ngày', () => {
  const DAY = 86_400_000;
  let mod: typeof import('./companionErrorMemory');

  beforeEach(async () => {
    localStorage.clear();
    mod = await import('./companionErrorMemory');
    mod.recordErrorMiss('apple', 'banana');
    mod.recordErrorMiss('apple', 'cherry');
  });

  it('miss mới hơn 14 ngày → còn vào boost', () => {
    const now = Date.now() - 13 * DAY;
    expect(mod.topErrorPatternBoosts(3, now)).toHaveLength(1);
  });

  it('miss cũ hơn 14 ngày → bị bỏ qua (không xoá entry)', () => {
    const now = Date.now() + 15 * DAY;
    expect(mod.topErrorPatternBoosts(3, now)).toHaveLength(0);
    // entry vẫn nằm trong memory — chỉ lọc lúc lấy boost
    expect(Object.keys(mod.readErrorPatternMemory().entries)).toContain('apple');
  });

  it('đúng 14 ngày → còn vào boost (biên <=)', () => {
    const t0 = Date.now();
    const now = t0 + 14 * DAY;
    expect(mod.topErrorPatternBoosts(3, now)).toHaveLength(1);
  });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/utils/companionErrorMemory.test.ts`
Expected: FAIL — `topErrorPatternBoosts` hiện không nhận `now`, entry 15 ngày vẫn trả về (test 2 fail).

- [x] **Step 3: Write minimal implementation**

Sửa `topErrorPatternBoosts` trong `src/utils/companionErrorMemory.ts`:

```typescript
// Từ hay sai nhất (missCount ≥ ngưỡng nêu, miss trong 14 ngày) — caller dùng làm patternBoost cho plan.
export function topErrorPatternBoosts(cap = 3, now: number = Date.now()): ErrorPatternBoost[] {
  const memory = readErrorPatternMemory();
  return Object.values(memory.entries)
    .filter(
      (entry) =>
        entry.missCount >= MENTION_THRESHOLD && now - entry.lastMissAt <= 14 * 86_400_000
    )
    .sort((a, b) => b.missCount - a.missCount || b.lastMissAt - a.lastMissAt)
    .slice(0, cap)
    .map((entry) => ({ wordKey: entry.wordKey, missCount: entry.missCount }));
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/utils/companionErrorMemory.test.ts`
Expected: PASS — cả test cũ (nếu có test không truyền `now`, default `Date.now()` giữ behavior).

- [x] **Step 5: Commit**

```bash
git add src/utils/companionErrorMemory.ts src/utils/companionErrorMemory.test.ts
git commit -m "feat: decay 14 ngày cho topErrorPatternBoosts — miss cũ hơn bị bỏ qua, không xoá

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 3: `companionBriefing.ts` — `buildBriefing`

**Files:**
- Create: `src/utils/companionBriefing.ts`
- Test: `src/utils/companionBriefing.test.ts`

**Interfaces:**
- Consumes: không (pure).
- Produces:
  - `export interface BriefingInput { nickname?: string; dueCount: number; patternTop?: { wordKey: string; missCount: number }; streak: number }`
  - `export interface Briefing { line: string; tone: 'due'|'weak'|'streak'|'fresh'; cta: 'review'|null }`
  - `export function buildBriefing(input: BriefingInput): Briefing` — Task 5 dùng.

- [x] **Step 1: Write the failing test**

Create `src/utils/companionBriefing.test.ts`:

```typescript
import { describe, expect, it } from 'vitest';
import { buildBriefing } from './companionBriefing';

describe('buildBriefing', () => {
  it('dueCount > 0 → tone due, CTA review, nhắc số từ đến hạn', () => {
    const b = buildBriefing({ dueCount: 4, streak: 0 });
    expect(b.tone).toBe('due');
    expect(b.cta).toBe('review');
    expect(b.line).toContain('4');
    expect(b.line).toContain('ôn');
  });

  it('due tone có nickname → chèn tên vào đầu câu', () => {
    const b = buildBriefing({ nickname: 'Bơ', dueCount: 2, streak: 0 });
    expect(b.line.startsWith('Bơ ơi')).toBe(true);
  });

  it('không due, có patternTop → tone weak, nhắc từ hay sai, CTA null', () => {
    const b = buildBriefing({
      dueCount: 0,
      patternTop: { wordKey: 'apple', missCount: 3 },
      streak: 0,
    });
    expect(b.tone).toBe('weak');
    expect(b.cta).toBeNull();
    expect(b.line).toContain('apple');
  });

  it('không due/không pattern, streak >= 2 → tone streak, khen streak, CTA null', () => {
    const b = buildBriefing({ dueCount: 0, streak: 5 });
    expect(b.tone).toBe('streak');
    expect(b.cta).toBeNull();
    expect(b.line).toContain('5');
  });

  it('rỗng hoàn toàn → tone fresh, chào nhẹ, CTA null', () => {
    const b = buildBriefing({ dueCount: 0, streak: 0 });
    expect(b.tone).toBe('fresh');
    expect(b.cta).toBeNull();
    expect(b.line.length).toBeGreaterThan(0);
  });

  it('due ưu tiên hơn weak/streak dù có đủ dữ kiện', () => {
    const b = buildBriefing({
      dueCount: 1,
      patternTop: { wordKey: 'apple', missCount: 3 },
      streak: 5,
    });
    expect(b.tone).toBe('due');
  });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/utils/companionBriefing.test.ts`
Expected: FAIL — module `./companionBriefing` không tồn tại.

- [x] **Step 3: Write minimal implementation**

Create `src/utils/companionBriefing.ts`:

```typescript
export interface BriefingInput {
  nickname?: string;
  dueCount: number;
  patternTop?: { wordKey: string; missCount: number };
  streak: number;
}

export interface Briefing {
  line: string;
  tone: 'due' | 'weak' | 'streak' | 'fresh';
  cta: 'review' | null;
}

// Hero Briefing: 1 câu chào + việc cần làm hôm nay. Ưu tiên due > weak > streak > fresh.
export function buildBriefing(input: BriefingInput): Briefing {
  const hi = input.nickname ? `${input.nickname} ơi, ` : '';
  if (input.dueCount > 0) {
    return {
      line: `${hi}có ${input.dueCount} từ đến hạn ôn hôm nay rồi đó — bấm ôn ngay nha!`,
      tone: 'due',
      cta: 'review',
    };
  }
  if (input.patternTop) {
    return {
      line: `${hi}hôm nay không có từ đến hạn, nhưng '${input.patternTop.wordKey}' cứ hay sai với cậu — nhớ để ý từ đó nha.`,
      tone: 'weak',
      cta: null,
    };
  }
  if (input.streak >= 2) {
    return {
      line: `${hi}chuỗi ${input.streak} ngày học liên tiếp rồi, giỏi lắm! Hôm nay học tiếp để giữ chuỗi nha.`,
      tone: 'streak',
      cta: null,
    };
  }
  return { line: `${hi}hôm nay học từ mới hay ôn bài đều được nè — bắt đầu khi cậu sẵn sàng nha!`, tone: 'fresh', cta: null };
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/utils/companionBriefing.test.ts`
Expected: PASS — 6/6.

- [x] **Step 5: Commit**

```bash
git add src/utils/companionBriefing.ts src/utils/companionBriefing.test.ts
git commit -m "feat: buildBriefing — Bubo chào 1 câu theo tone due/weak/streak/fresh

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 4: Speak-once/ngày — `shouldSpeakBriefing` / `markBriefingSpoken`

**Files:**
- Modify: `src/utils/companionBriefing.ts` (thêm 2 helper)
- Test: `src/utils/companionBriefing.test.ts`

**Interfaces:**
- Consumes: localStorage keys `flyers_last_briefing_at` (ghi) + `flyers_3d_assistant_prefs_v2` (đọc muted/voiceReply — key của VA3D, shape StoredPrefs `{muted: boolean; voiceReply: boolean; …}`; `voiceReply` undefined → true).
- Produces:
  - `export function shouldSpeakBriefing(now: number): boolean`
  - `export function markBriefingSpoken(now: number): void`
  - Task 5 (HomePage useEffect) dùng cặp này.

- [x] **Step 1: Write the failing test**

Thêm vào `src/utils/companionBriefing.test.ts`:

```typescript
import { afterEach, beforeEach, vi } from 'vitest';
import { shouldSpeakBriefing, markBriefingSpoken } from './companionBriefing';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
}

describe('speak-once/ngày', () => {
  const MORNING = new Date('2026-12-13T09:00:00').getTime();

  beforeEach(() => {
    vi.stubGlobal('localStorage', new MemoryStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('chưa nói hôm nay + voice on → true', () => {
    expect(shouldSpeakBriefing(MORNING)).toBe(true);
  });

  it('đã nói hôm nay → false', () => {
    markBriefingSpoken(MORNING);
    expect(shouldSpeakBriefing(MORNING)).toBe(false);
  });

  it('ngày khác → true lại', () => {
    markBriefingSpoken(MORNING);
    expect(shouldSpeakBriefing(MORNING + 86_400_000)).toBe(true);
  });

  it('muted → false (nhưng mark vẫn lưu timestamp)', () => {
    localStorage.setItem(
      'flyers_3d_assistant_prefs_v2',
      JSON.stringify({ muted: true, voiceReply: true })
    );
    expect(shouldSpeakBriefing(MORNING)).toBe(false);
    markBriefingSpoken(MORNING);
    expect(localStorage.getItem('flyers_last_briefing_at')).not.toBeNull();
  });

  it('voiceReply off → false', () => {
    localStorage.setItem(
      'flyers_3d_assistant_prefs_v2',
      JSON.stringify({ muted: false, voiceReply: false })
    );
    expect(shouldSpeakBriefing(MORNING)).toBe(false);
  });

  it('prefs hỏng/voiceReply thiếu → coi như voice on', () => {
    localStorage.setItem('flyers_3d_assistant_prefs_v2', 'not-json{');
    expect(shouldSpeakBriefing(MORNING)).toBe(true);
  });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/utils/companionBriefing.test.ts`
Expected: FAIL — `shouldSpeakBriefing`/`markBriefingSpoken` không tồn tại.

- [x] **Step 3: Write minimal implementation**

Thêm vào `src/utils/companionBriefing.ts`:

```typescript
const LAST_BRIEFING_KEY = 'flyers_last_briefing_at';
const ASSISTANT_PREFS_KEY = 'flyers_3d_assistant_prefs_v2';

interface AssistantPrefs {
  muted: boolean;
  voiceReply: boolean;
}

function readAssistantPrefs(): AssistantPrefs {
  try {
    const raw = localStorage.getItem(ASSISTANT_PREFS_KEY);
    if (!raw) return { muted: false, voiceReply: true };
    const parsed = JSON.parse(raw) as Partial<AssistantPrefs>;
    return {
      muted: Boolean(parsed.muted),
      voiceReply: parsed.voiceReply === undefined ? true : Boolean(parsed.voiceReply),
    };
  } catch {
    return { muted: false, voiceReply: true };
  }
}

// Chỉ đọc to briefing 1 lần/ngày + tôn trọng muted/voiceReply của pill VA3D.
export function shouldSpeakBriefing(now: number): boolean {
  try {
    const prefs = readAssistantPrefs();
    if (prefs.muted || !prefs.voiceReply) return false;
    const raw = localStorage.getItem(LAST_BRIEFING_KEY);
    if (raw && new Date(Number(raw)).toDateString() === new Date(now).toDateString()) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

// Vẫn lưu timestamp dù muted — banner vẫn hiện, chỉ bỏ đọc to.
export function markBriefingSpoken(now: number): void {
  try {
    localStorage.setItem(LAST_BRIEFING_KEY, String(now));
  } catch {
    // storage unavailable (private mode) — bỏ qua
  }
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/utils/companionBriefing.test.ts`
Expected: PASS — cả test Task 3 vẫn green.

- [x] **Step 5: Commit**

```bash
git add src/utils/companionBriefing.ts src/utils/companionBriefing.test.ts
git commit -m "feat: speak-once/ngày cho briefing — tôn trọng muted/voiceReply, lưu timestamp dù muted

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 5: HomePage Hero Briefing banner

**Files:**
- Modify: `src/components/HomePage.tsx` (imports ~1-60; banner JSX chèn giữa dòng 732 và 734; hooks vùng component)
- Test: kiểm logic qua unit test (Task 3/4) + chạy app `npm run dev` xem banner.

**Interfaces:**
- Consumes: `buildBriefing` (Task 3), `shouldSpeakBriefing`/`markBriefingSpoken` (Task 4), `topErrorPatternBoosts()` (Task 2, gọi không `now`), `readCompanionMemory()` từ `src/utils/companionMemory.ts`, `speakVietnameseOrMixed` từ `src/utils/assistantAudio.ts`, `onOpenReview` prop có sẵn (form gọi tại HomePage.tsx:522: `onOpenReview?.('part1', undefined, activeClassInfo?.id)`), `guidance.srsSummary?.dueEntries`, `companion.streak`.
- Produces: banner JSX trong vùng Priority Alerts (giữa pendingInvite và routeJoinCode).

- [x] **Step 1: Thêm imports**

Vào import block của `src/components/HomePage.tsx` (sau import từ `'../utils/companion'`):

```typescript
import { buildBriefing, shouldSpeakBriefing, markBriefingSpoken } from '../utils/companionBriefing';
import { readCompanionMemory } from '../utils/companionMemory';
import { speakVietnameseOrMixed } from '../utils/assistantAudio';
```

`Sparkles` đã import sẵn (dòng ~20) — dùng cho icon banner.

- [x] **Step 2: Thêm hooks trong component**

Đặt sau khối `srsDueKeySet` (~dòng 475). LƯU Ý: đọc `activeClassInfo` quanh dòng 476-500 trước khi viết — biến phải được định nghĩa trước chỗ dùng. `useEffect` TTS đặt sau cùng cụm hooks guidance.

```typescript
// Hero Briefing (GĐ1): Bubo chào + tóm tắt việc cần làm hôm nay, đọc to 1 lần/ngày.
const briefing = useMemo(() => {
  const patternTop = topErrorPatternBoosts(1)[0];
  return buildBriefing({
    nickname: readCompanionMemory().nickname || undefined,
    dueCount: guidance.srsSummary?.dueEntries?.length ?? 0,
    patternTop,
    streak: companion.streak ?? 0,
  });
}, [guidance, companion.streak]);
const briefingSpokenRef = useRef(false);
useEffect(() => {
  if (briefingSpokenRef.current) return;
  const now = Date.now();
  if (!shouldSpeakBriefing(now)) return;
  briefingSpokenRef.current = true;
  markBriefingSpoken(now);
  speakVietnameseOrMixed(briefing.line);
}, [briefing.line]);
```

`topErrorPatternBoosts` cần import từ `'../utils/companionErrorMemory'`; `useMemo`/`useRef`/`useEffect` đã có trong import React (kiểm dòng 1-5).

- [x] **Step 3: Chèn banner JSX**

Giữa `)}` đóng pendingInvite (~732) và `{!user && authReady && routeJoinCode && (` (~734):

```tsx
{/* Hero Briefing — Bubo chào + việc cần làm hôm nay */}
<div className="bg-[#FFFDF8] border border-[#1769AA]/40 rounded-2xl p-4 sm:p-5 shadow-xs flex items-start gap-3">
  <Sparkles className="h-5 w-5 text-[#1769AA] mt-0.5 shrink-0" aria-hidden="true" />
  <div className="flex-1 min-w-0">
    <p className="text-sm sm:text-base text-[#0F3A56] leading-relaxed">{briefing.line}</p>
  </div>
  {briefing.cta === 'review' && (
    <button
      type="button"
      onClick={() => onOpenReview?.('part1', undefined, activeClassInfo?.id)}
      className="shrink-0 rounded-full bg-[#1769AA] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F3A56] transition-colors"
    >
      Ôn ngay
    </button>
  )}
</div>
```

- [x] **Step 4: Verify**

Run: `npx vitest run src/utils/ && npx next lint 2>/dev/null || npm run lint`
Expected: tất cả PASS, lint không lỗi mới.

Chạy `npm run dev`, mở trang chủ: banner hiện với câu briefing; CTA "Ôn ngay" chỉ khi tone due; reload trang → không đọc to lại (TTS), banner vẫn hiện.

- [x] **Step 5: Commit**

```bash
git add src/components/HomePage.tsx
git commit -m "feat: Hero Briefing banner trên HomePage — Bubo chào + CTA ôn tập, đọc to 1 lần/ngày

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 6: VA3D Session Recap — dữ liệu thật khi kết buổi

**Files:**
- Modify: `src/components/VirtualAssistant3D.tsx` trong `completeTutorStep` (~1846-1918)
- Test: logic qua `duelOutcomeOf` test (Task 1) + chạy app kiểm bằng tay.

**Interfaces:**
- Consumes: `duelOutcomeOf(userScore, buboScore)` (Task 1 — VA3D đã import các hàm từ `'../utils/companionTutor'`, thêm `duelOutcomeOf` vào import đó); `duelScoreRef` có sẵn; `base.plan` trước `advanceStep`.
- Produces: câu recap thay dòng generic ở nhánh `next.plan === null`.

- [ ] **Step 1: Capture plan + score trước advanceStep**

Trong `completeTutorStep`, dòng ngay trước `const next = advanceStep(base, Date.now());` (~1892), thêm:

```typescript
    const donePlan = base.plan;
    const doneScore = { ...duelScoreRef.current };
```

- [ ] **Step 2: Thay nhánh else (kết buổi) bằng recap**

Thay khối `} else { // peak-end: kết buổi … }` (~1908-1917) bằng:

```typescript
    } else {
      // peak-end: kết buổi — recap bằng dữ liệu thật của buổi vừa xong
      let recapLine = `Buổi học hoàn thành! Cậu vừa xong ${next.completedSessions} buổi rồi đó. Nghỉ tí rồi học tiếp nha!`;
      if (donePlan) {
        const newCount = donePlan.newWords.length;
        const weak = donePlan.review.weakWords.slice(0, 2).map((w) => `'${w.en}'`);
        const outcome = duelOutcomeOf(doneScore.user, doneScore.bubo);
        const duelPart =
          outcome === 'draw' || (doneScore.user === 0 && doneScore.bubo === 0)
            ? ''
            : outcome === 'user-win'
              ? ` Trận đấu cậu thắng ${doneScore.user}–${doneScore.bubo} luôn, đỉnh quá!`
              : ` Trận đấu mình thắng ${doneScore.bubo}–${doneScore.user} nè, trả gươm buổi sau nha!`;
        const weakPart = weak.length ? ` Từ cần nhớ lại: ${weak.join(', ')}.` : '';
        recapLine = `Buổi học hoàn thành! Cậu học ${newCount} từ mới.${weakPart}${duelPart} Nghỉ tí rồi học tiếp nha!`;
      }
      triggerEmoteAction('dance', {
        line: recapLine,
        speakLine: true,
        sound: 'dance',
        jumpSpin: true,
        autoReset: true,
      });
    }
```

- [ ] **Step 3: Verify**

Run: `npx vitest run src/utils/companionTutor.test.ts`
Expected: PASS. Chạy `npm run dev`, hoàn thành 1 buổi tutor (bấm "Xong bước" đủ 5 bước): câu kết buổi nêu số từ mới + từ sai + tỷ số duel (nếu có chơi).

- [ ] **Step 4: Commit**

```bash
git add src/components/VirtualAssistant3D.tsx
git commit -m "feat: session recap — Bubo tóm tắt buổi học bằng dữ liệu thật (từ mới, từ sai, tỷ số duel)

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 7: VA3D Consent khi chèn từ hay sai

**Files:**
- Modify: `src/components/VirtualAssistant3D.tsx` trong `startTutorPlan` (~1815-1844)
- Test: chạy app — với `topErrorPatternBoosts()` trả ≥1 entry, câu start biến thể mới.

**Interfaces:**
- Consumes: `inputs.patternBoost` từ `collectPlanInputs` (có sẵn tại :1817-1822).
- Produces: dòng consent biến thể thứ 3.

- [ ] **Step 1: Thêm biến thể consent**

Trong `startTutorPlan`, sau `const inputs = collectPlanInputs({...});` (~1822), thêm:

```typescript
      const boosted = (inputs.patternBoost ?? []).length > 0;
```

Thay khối `triggerEmoteAction('cheer', { line: checkDuelDebt(next) ? … : … })` (~1827-1834) bằng:

```typescript
      triggerEmoteAction('cheer', {
        line: boosted
          ? 'Mình để ý cậu hay sai mấy từ cũ nên chèn vào buổi này luôn — coi như ôn lại nha!'
          : checkDuelDebt(next)
            ? 'Còn nợ mình một trận đó nha! Buổi này trả nợ thôi, mình dẫn đường nhé.'
            : 'Bắt đầu buổi học nè! Mình dẫn đường nhé.',
        speakLine: true,
        sound: 'celebrate',
        autoReset: true,
      });
```

Consent ưu tiên hơn debt-tease (lý do chèn từ quan trọng hơn tease).

- [ ] **Step 2: Verify**

Run: `npm run lint` (hoặc `npx next lint`)
Expected: không lỗi mới. Chạy app: khi memory có từ sai ≥ ngưỡng, câu start buổi là câu consent; ngược lại giữ 2 câu cũ.

- [ ] **Step 3: Commit**

```bash
git add src/components/VirtualAssistant3D.tsx
git commit -m "feat: consent khi chèn từ hay sai vào buổi học — Bubo nói rõ lý do

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 8: Full verify + completion report

**Files:** không đổi code.

- [ ] **Step 1: Chạy toàn bộ test utils**

Run: `npx vitest run src/utils/`
Expected: tất cả PASS (baseline 51 + test mới).

- [ ] **Step 2: Lint + build**

Run: `npm run lint && npm run build`
Expected: 0 lỗi.

- [ ] **Step 3: Completion report**

Báo user: 4 tính năng shipped (briefing banner, recap, consent, decay), số test, link commit. KHÔNG tự deploy vercel (chờ user yêu cầu).
