import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BUBO_ACCURACY_MAX,
  BUBO_ACCURACY_MIN,
  NEW_WORDS_MAX,
  TEASE_TEMPLATES,
  TUTOR_STORAGE_KEY,
  UNLOCK_DRAGON_SESSIONS,
  UNLOCK_FOX_SESSIONS,
  TEASE_CAP_PER_SESSION,
  advanceStep,
  addTeaseToBucket,
  buboAccuracyForLevel,
  buildSessionPlan,
  collectPlanInputs,
  currentPlanWords,
  defaultTutorSession,
  duelOutcomeOf,
  getRandomTeaseFromBucket,
  orderedStepIndexes,
  readTutorSession,
  recordWrongAnswer,
  rollBuboAnswer,
  setStepOrder,
  settleDuel,
  shouldTriggerFeynman,
  startSession,
  unlockedSpecies,
  writeTutorSession,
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

  it('patternBoost → due entry giả priority 2000+, recall 0, dùng item từ pool', async () => {
    const { collectPlanInputs: collect } = await import('./companionTutor');
    const pool = [item('backyard', 'sân sau'), item('garden', 'vườn')];

    const inputs = collect({
      poolItems: pool,
      masteryMap: {},
      patternBoost: [
        { wordKey: 'backyard', missCount: 3 },
        { wordKey: 'ghost', missCount: 5 }, // không có trong pool → bỏ
      ],
    });

    expect(inputs.dueEntries).toHaveLength(1);
    const boost = inputs.dueEntries[0];
    expect(boost.wordKey).toBe('backyard');
    expect(boost.item.en).toBe('backyard');
    expect(boost.priorityScore).toBe(2000 + 3 * 10);
    expect(boost.recallPercent).toBe(0);
    expect(boost.lapses).toBe(1);
    // từ được boost vẫn tính là từ mới (chưa vào SRS tracking)
    expect(inputs.newItems.map((i) => i.en)).toContain('backyard');
  });

  it('patternBoost trùng từ SRS due → giữ nguyên score SRS, không nhân đôi', async () => {
    vi.stubGlobal('window', { dispatchEvent: () => {} }); // vocabSrs guard typeof window
    const { collectPlanInputs: collect } = await import('./companionTutor');
    const pool = [item('garden', 'vườn')];
    localStorage.setItem('flyers_vocab_srs_v1_guest', JSON.stringify({
      garden: {
        wordKey: 'garden', item: item('garden', 'vườn'),
        easeFactor: 2.5, intervalDays: 0, repetitions: 1, lapses: 1,
        totalReviews: 1, lastQuality: 0, lastReviewedAt: Date.now() - 1000, nextReviewAt: Date.now() - 500,
      },
    }));

    const inputs = collect({
      poolItems: pool,
      masteryMap: {},
      patternBoost: [{ wordKey: 'garden', missCount: 2 }],
    });

    expect(inputs.dueEntries.filter((e) => e.wordKey === 'garden')).toHaveLength(1);
    // score giữ SRS thật, không phải 2000+
    expect(inputs.dueEntries[0].priorityScore).toBeLessThan(2000);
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

describe('duel + tease + unlock', () => {
  it('buboAccuracyForLevel nằm 60–75%, tăng theo level, clamp ngoài 1–5', () => {
    expect(BUBO_ACCURACY_MIN).toBe(0.6);
    expect(BUBO_ACCURACY_MAX).toBe(0.75);
    expect(buboAccuracyForLevel(1)).toBe(0.6);
    expect(buboAccuracyForLevel(5)).toBe(0.75);
    expect(buboAccuracyForLevel(3)).toBeCloseTo(0.675);
    expect(buboAccuracyForLevel(0)).toBe(0.6);
    expect(buboAccuracyForLevel(9)).toBe(0.75);
  });

  it('rollBuboAnswer: rng dưới accuracy → đúng, trên → sai', () => {
    expect(rollBuboAnswer(0.6, () => 0.59)).toBe(true);
    expect(rollBuboAnswer(0.6, () => 0.61)).toBe(false);
  });

  it('rollBuboAnswer seed level 3: 1000 round → tỉ lệ đúng trong khoảng 60–75%', () => {
    let s = 42;
    const lcg = () => {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
    const accuracy = buboAccuracyForLevel(3);
    let correct = 0;
    for (let i = 0; i < 1000; i += 1) {
      if (rollBuboAnswer(accuracy, lcg)) correct += 1;
    }
    expect(correct / 1000).toBeGreaterThanOrEqual(0.55);
    expect(correct / 1000).toBeLessThanOrEqual(0.8);
  });

  it('settleDuel user thắng → xoá nợ trận, persist', () => {
    const fresh = Array.from({ length: 4 }, (_, i) => item(`new${i}`, `mới ${i}`));
    let state = startSession(readTutorSession(), { dueEntries: [], newItems: fresh }, NOW);
    state = { ...state, duelDebtOwedAt: NOW - 86_400_000 };
    writeTutorSession(state);

    const result = settleDuel(state, { userScore: 7, buboScore: 4, now: NOW });

    expect(result.outcome).toBe('user-win');
    expect(result.state.duelDebtOwedAt).toBeNull();
    expect(readTutorSession().duelDebtOwedAt).toBeNull();
  });

  it('settleDuel Bubo thắng → ghi nợ trận, persist', () => {
    const fresh = Array.from({ length: 4 }, (_, i) => item(`new${i}`, `mới ${i}`));
    const state = startSession(readTutorSession(), { dueEntries: [], newItems: fresh }, NOW);

    const result = settleDuel(state, { userScore: 3, buboScore: 5, now: NOW });

    expect(result.outcome).toBe('bubo-win');
    expect(result.state.duelDebtOwedAt).toBe(NOW);
    expect(readTutorSession().duelDebtOwedAt).toBe(NOW);
  });

  it('settleDuel hoà → không đổi nợ', () => {
    const fresh = Array.from({ length: 4 }, (_, i) => item(`new${i}`, `mới ${i}`));
    const state = startSession(readTutorSession(), { dueEntries: [], newItems: fresh }, NOW);

    const result = settleDuel(state, { userScore: 4, buboScore: 4, now: NOW });

    expect(result.outcome).toBe('draw');
    expect(result.state.duelDebtOwedAt).toBeNull();
  });

  it('tease bucket: cap 2/buổi, random pick xoá phần tử đã lấy', () => {
    let state = readTutorSession();
    state = addTeaseToBucket(state, 'tease-1');
    state = addTeaseToBucket(state, 'tease-2');
    state = addTeaseToBucket(state, 'tease-3'); // vượt cap → bỏ qua

    expect(state.teaseBucket).toEqual(['tease-1', 'tease-2']);
    expect(state.teaseBucket).toHaveLength(TEASE_CAP_PER_SESSION);

    const pick = getRandomTeaseFromBucket(state);
    expect(['tease-1', 'tease-2']).toContain(pick);
    expect(readTutorSession().teaseBucket).toHaveLength(1);
  });

  it('TEASE_TEMPLATES đủ 5 bucket theo hành vi', () => {
    expect(Object.keys(TEASE_TEMPLATES).sort()).toEqual([
      'bubo-win',
      'complete',
      'miss',
      'stuck',
      'user-win',
    ]);
    for (const list of Object.values(TEASE_TEMPLATES)) {
      expect(list.length).toBeGreaterThan(0);
    }
  });

  it('unlock mốc: 0 buổi chỉ owl, 3 buổi + fox, 7 buổi + dragon', () => {
    expect(UNLOCK_FOX_SESSIONS).toBe(3);
    expect(UNLOCK_DRAGON_SESSIONS).toBe(7);
    expect(unlockedSpecies(0)).toEqual(['owl']);
    expect(unlockedSpecies(2)).toEqual(['owl']);
    expect(unlockedSpecies(3)).toEqual(['owl', 'fox']);
    expect(unlockedSpecies(6)).toEqual(['owl', 'fox']);
    expect(unlockedSpecies(7)).toEqual(['owl', 'fox', 'dragon']);
  });

  it('Feynman kích buổi thứ 3, 6, 9 (completedSessions % 3 === 2)', () => {
    expect(shouldTriggerFeynman(0)).toBe(false);
    expect(shouldTriggerFeynman(2)).toBe(true);
    expect(shouldTriggerFeynman(3)).toBe(false);
    expect(shouldTriggerFeynman(5)).toBe(true);
    expect(shouldTriggerFeynman(8)).toBe(true);
  });
});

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
