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

export const UNLOCK_FOX_SESSIONS = 3;
export const UNLOCK_DRAGON_SESSIONS = 7;
export const TEASE_CAP_PER_SESSION = 2;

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
  swap34: boolean;
  teaseBucket: string[]; // teasers for this session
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
    teaseBucket: [],
  };
}

function isValidTutorSession(value: unknown): value is TutorSessionState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  return (
    obj.version === 1 &&
    typeof obj.completedSessions === 'number' &&
    Array.isArray(obj.teaseBucket) &&
    obj.teaseBucket.every((t) => typeof t === 'string')
  );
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
    return {
      ...defaultTutorSession(),
      ...parsed,
      stepIndex,
    };
  } catch {
    return defaultTutorSession();
  }
}

export function writeTutorSession(state: TutorSessionState): void {
  try {
    localStorage.setItem(TUTOR_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage full/broken - ignore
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
  const finalKeys =
    practiceKeys.length >= 3
      ? practiceKeys
      : Array.from(new Set(practiceKeys.concat(practiceFallbackKeys))).slice(0, 6);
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
  // Autonomy: từ hay sai (memory lỗi) → due entry giả priority 2000+ để vượt mọi từ SRS due.
  patternBoost?: { wordKey: string; missCount: number }[];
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
  const boostByKey = new Map(
    (params.patternBoost ?? []).map((boost) => [boost.wordKey, boost])
  );
  for (const boost of boostByKey.values()) {
    if (dueEntries.some((entry) => entry.wordKey === boost.wordKey)) continue;
    const item = params.poolItems.find(
      (candidate) => normalizeSrsWordKey(candidate.en) === boost.wordKey
    );
    if (!item) continue;
    dueEntries.push({
      wordKey: boost.wordKey,
      item,
      priorityScore: 2000 + boost.missCount * 10,
      recallPercent: 0,
      lapses: 1,
    });
  }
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
  const next: TutorSessionState = {
    ...current,
    plan,
    stepIndex: 0,
    swap34: false,
    teaseBucket: [], // reset bucket for new session
  };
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
    teaseBucket: [], // clear bucket after session
  };

  // Check unlock conditions
  if (next.completedSessions >= UNLOCK_FOX_SESSIONS) {
    // unlock fox (Pip)
    // Logic to update companionType in companion state (not in this file)
  }
  if (next.completedSessions >= UNLOCK_DRAGON_SESSIONS) {
    // unlock dragon (Draco)
    // Logic to update companionType in companion state (not in this file)
  }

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

// Tease bucket functions
export function addTeaseToBucket(state: TutorSessionState, tease: string): TutorSessionState {
  if (state.teaseBucket.length >= TEASE_CAP_PER_SESSION) return state;
  const next = { ...state, teaseBucket: [...state.teaseBucket, tease] };
  writeTutorSession(next);
  return next;
}

export function getRandomTeaseFromBucket(state: TutorSessionState): string | null {
  if (state.teaseBucket.length === 0) return null;
  const randomIndex = Math.floor(Math.random() * state.teaseBucket.length);
  const tease = state.teaseBucket[randomIndex];
  const next = {
    ...state,
    teaseBucket: state.teaseBucket.filter((_, i) => i !== randomIndex),
  };
  writeTutorSession(next);
  return tease;
}

export function clearTeaseBucket(state: TutorSessionState): TutorSessionState {
  return { ...state, teaseBucket: [] };
}

// Duel logic
export function checkDuelDebt(state: TutorSessionState): boolean {
  return state.duelDebtOwedAt !== null;
}

export function clearDuelDebt(state: TutorSessionState): TutorSessionState {
  return { ...state, duelDebtOwedAt: null };
}

// Duel: Bubo virtual opponent — accuracy theo level, khoảng 60–75% (spec §5)
export const BUBO_ACCURACY_MIN = 0.6;
export const BUBO_ACCURACY_MAX = 0.75;

export function buboAccuracyForLevel(level: number): number {
  const t = Math.max(0, Math.min(1, (level - 1) / 4));
  return BUBO_ACCURACY_MIN + (BUBO_ACCURACY_MAX - BUBO_ACCURACY_MIN) * t;
}

export function rollBuboAnswer(accuracy: number, rng: () => number = Math.random): boolean {
  return rng() < accuracy;
}

export type DuelOutcome = 'user-win' | 'bubo-win' | 'draw';

// Tỷ số → kết quả trận (dùng chung settleDuel + session recap).
export function duelOutcomeOf(userScore: number, buboScore: number): DuelOutcome {
  return userScore > buboScore ? 'user-win' : userScore < buboScore ? 'bubo-win' : 'draw';
}

// Chốt trận khi exit/thắng/thua: Bubo thắng → ghi nợ trận, user thắng ở buổi sau → trả nợ
export function settleDuel(
  state: TutorSessionState,
  input: { userScore: number; buboScore: number; now: number }
): { state: TutorSessionState; outcome: DuelOutcome } {
  const outcome: DuelOutcome = duelOutcomeOf(input.userScore, input.buboScore);
  let next = state;
  if (outcome === 'bubo-win') {
    next = { ...state, duelDebtOwedAt: input.now };
  } else if (outcome === 'user-win' && state.duelDebtOwedAt !== null) {
    next = { ...state, duelDebtOwedAt: null };
  }
  if (next !== state) writeTutorSession(next);
  return { state: next, outcome };
}

// Tease bucket theo hành vi (spec §7) — caller tự thay {word}/{spelled} trong template
export type TeaseBucketKey = 'complete' | 'stuck' | 'miss' | 'user-win' | 'bubo-win';
export const TEASE_TEMPLATES: Record<TeaseBucketKey, string[]> = {
  complete: [
    'Nhanh quá! Làm mình chưa kịp nghĩ hết ấy.',
    'Cậu xong rồi còn mình đang lúng túng nữa.',
  ],
  stuck: [
    "Lại '{word}' hả... Thôi mình đọc chậm cho nè: '{spelled}'~",
    'Từ này cứ bám theo cậu ấy. Nhìn mặt nó kỹ lại nha!',
  ],
  miss: [
    'Ai nha, cậu cố tình nhường mình đúng không đó?',
    'Ui, trượt gần rồi! Thử lại phát nữa đi.',
  ],
  'user-win': [
    'Được lắm! Mình xin thua... Lần sau MÌNH sẽ thắng đó nha!',
    'Ôi thắng mình rồi! Coi bộ mình phải luyện thêm đây.',
  ],
  'bubo-win': [
    'Hê hê mình thắng rồi nè! Nhưng cho cậu một cơ hội trả nợ đó 😏',
    'Mình thắng vòng này! Vậy là cậu còn nợ mình một trận đó nha.',
  ],
};

// Feynman teach trigger (spec §6a): buổi thứ 3, 6, 9...
export function shouldTriggerFeynman(completedSessions: number): boolean {
  return completedSessions % 3 === 2;
}

export type CompanionSpecies = 'owl' | 'fox' | 'dragon';

export function unlockedSpecies(completedSessions: number): CompanionSpecies[] {
  const out: CompanionSpecies[] = ['owl'];
  if (completedSessions >= UNLOCK_FOX_SESSIONS) out.push('fox');
  if (completedSessions >= UNLOCK_DRAGON_SESSIONS) out.push('dragon');
  return out;
}