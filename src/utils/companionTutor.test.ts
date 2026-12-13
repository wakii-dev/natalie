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
