import { User } from 'firebase/auth';
import { VocabDeck, VocabItem } from '../data/flyersDecks';
import { GrammarTopic, matchGrammarTopicForLessonText } from '../data/flyersGrammarData';
import {
  ClassLesson,
  ClassWorksheet,
  CloudCompanionState,
  CompanionType,
  TeacherAssignment,
  WorksheetSubmission,
} from './firestoreSync';
import {
  VocabSrsSummary,
  buildSrsReviewDeck,
  buildSrsReviewSummary,
} from './vocabSrs';

export interface CompanionProfileMeta {
  type: CompanionType;
  defaultName: string;
  speciesLabel: string;
  specialty: string;
  accentHex: string;
  softBgClass: string;
  borderClass: string;
}

export const COMPANION_CATALOG: Record<CompanionType, CompanionProfileMeta> = {
  owl: {
    type: 'owl',
    defaultName: 'Bubo',
    speciesLabel: 'Cú Thông Thái',
    specialty: 'Thích đọc bài giảng và nhớ mặt chữ',
    accentHex: '#0284C7',
    softBgClass: 'bg-[#EFF8FF]',
    borderClass: 'border-[#0284C7]/30',
  },
  fox: {
    type: 'fox',
    defaultName: 'Pip',
    speciesLabel: 'Cáo Nhanh Nhẹn',
    specialty: 'Thích nghe chính tả và gõ từ tốc độ',
    accentHex: '#D97706',
    softBgClass: 'bg-[#FFFBEB]',
    borderClass: 'border-[#D97706]/30',
  },
  dragon: {
    type: 'dragon',
    defaultName: 'Draco',
    speciesLabel: 'Rồng Nhỏ Flyers',
    specialty: 'Thích chinh phục Worksheet và chuỗi ngày học',
    accentHex: '#059669',
    softBgClass: 'bg-[#ECFDF5]',
    borderClass: 'border-[#059669]/30',
  },
  bird: {
    type: 'bird',
    defaultName: 'Kiko',
    speciesLabel: 'Chim Sơn Ca',
    specialty: 'Thích hót vang từ vựng mới và bay nhảy quanh đảo',
    accentHex: '#0EA5E9',
    softBgClass: 'bg-[#E0F2FE]',
    borderClass: 'border-[#0EA5E9]/30',
  },
  fish: {
    type: 'fish',
    defaultName: 'Finny',
    speciesLabel: 'Cá Koi Lấp Lánh',
    specialty: 'Thích bơi lội thư giãn và nhắc ôn tập đều đặn',
    accentHex: '#EA580C',
    softBgClass: 'bg-[#FFF7ED]',
    borderClass: 'border-[#EA580C]/30',
  },
  frog: {
    type: 'frog',
    defaultName: 'Kero',
    speciesLabel: 'Ếch Cốm Vui Nhộn',
    specialty: 'Thích nhảy bật lá sen và chinh phục mini game',
    accentHex: '#16A34A',
    softBgClass: 'bg-[#F0FDF4]',
    borderClass: 'border-[#16A34A]/30',
  },
};

export interface CompanionStage {
  level: number;
  title: string;
  minXp: number;
  nextXp: number | null;
}

export const COMPANION_STAGES: CompanionStage[] = [
  { level: 1, title: 'Tập sự', minXp: 0, nextXp: 60 },
  { level: 2, title: 'Sưu tầm sao', minXp: 60, nextXp: 160 },
  { level: 3, title: 'Nhà thám hiểm', minXp: 160, nextXp: 320 },
  { level: 4, title: 'Chiến binh Flyers', minXp: 320, nextXp: 600 },
  { level: 5, title: 'Đại sứ Cambridge', minXp: 600, nextXp: null },
];

export const DEFAULT_COMPANION_STATE: CloudCompanionState = {
  companionType: 'owl',
  companionName: 'Bubo',
  xp: 0,
  streak: 0,
  bestStreak: 0,
  shields: 1,
  lastActiveDate: '',
  readLessonIds: [],
  rewardedTaskIds: [],
  dailyTasksDone: 0,
};

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function diffDaysBetweenKeys(olderKey: string, newerKey: string): number {
  if (!olderKey || !newerKey) return 999;
  const [y1, m1, d1] = olderKey.split('-').map(Number);
  const [y2, m2, d2] = newerKey.split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 999;
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

export function getCompanionStage(xp: number): {
  stage: CompanionStage;
  progressPercent: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
} {
  let current = COMPANION_STAGES[0];
  for (const s of COMPANION_STAGES) {
    if (xp >= s.minXp) current = s;
  }
  if (current.nextXp === null) {
    return {
      stage: current,
      progressPercent: 100,
      xpIntoLevel: xp - current.minXp,
      xpForNextLevel: 0,
    };
  }
  const span = Math.max(1, current.nextXp - current.minXp);
  const gained = Math.max(0, xp - current.minXp);
  return {
    stage: current,
    progressPercent: Math.min(100, Math.round((gained / span) * 100)),
    xpIntoLevel: gained,
    xpForNextLevel: current.nextXp - xp,
  };
}

export function getEffectiveStreakInfo(
  state: CloudCompanionState,
  todayKey: string = getLocalDateKey()
): {
  activeToday: boolean;
  displayStreak: number;
  shieldAvailable: boolean;
  atRiskToday: boolean;
} {
  if (!state.lastActiveDate) {
    return {
      activeToday: false,
      displayStreak: 0,
      shieldAvailable: state.shields > 0,
      atRiskToday: false,
    };
  }
  const gap = diffDaysBetweenKeys(state.lastActiveDate, todayKey);
  if (gap <= 0) {
    return {
      activeToday: true,
      displayStreak: state.streak,
      shieldAvailable: state.shields > 0,
      atRiskToday: false,
    };
  }
  if (gap === 1) {
    return {
      activeToday: false,
      displayStreak: state.streak,
      shieldAvailable: state.shields > 0,
      atRiskToday: state.streak > 0,
    };
  }
  if (gap === 2 && state.shields > 0) {
    return {
      activeToday: false,
      displayStreak: state.streak,
      shieldAvailable: true,
      atRiskToday: true,
    };
  }
  return {
    activeToday: false,
    displayStreak: 0,
    shieldAvailable: state.shields > 0,
    atRiskToday: false,
  };
}

export function applyStudyReward(
  prev: CloudCompanionState,
  options: {
    xpAmount: number;
    taskId?: string;
    markLessonReadId?: string;
    countAsDailyTask?: boolean;
  }
): {
  nextState: CloudCompanionState;
  xpEarned: number;
  leveledUpTo: number | null;
  streakChanged: boolean;
  usedShield: boolean;
} {
  const todayKey = getLocalDateKey();
  const alreadyRewarded =
    Boolean(options.taskId) && prev.rewardedTaskIds.includes(options.taskId!);
  const xpEarned = alreadyRewarded ? 0 : Math.max(0, Math.round(options.xpAmount));

  const nextReadLessons =
    options.markLessonReadId && !prev.readLessonIds.includes(options.markLessonReadId)
      ? [...prev.readLessonIds, options.markLessonReadId].slice(-200)
      : prev.readLessonIds;

  const nextRewardedTasks =
    options.taskId && !alreadyRewarded
      ? [...prev.rewardedTaskIds, options.taskId].slice(-500)
      : prev.rewardedTaskIds;

  const prevLevel = getCompanionStage(prev.xp).stage.level;
  const nextXp = prev.xp + xpEarned;
  const nextLevel = getCompanionStage(nextXp).stage.level;

  let nextStreak = prev.streak;
  let nextShields = prev.shields;
  let usedShield = false;
  let streakChanged = false;
  let nextDailyTasks = prev.dailyTasksDone;

  if (!prev.lastActiveDate) {
    nextStreak = 1;
    streakChanged = true;
    nextDailyTasks = options.countAsDailyTask === false ? 0 : 1;
  } else {
    const gap = diffDaysBetweenKeys(prev.lastActiveDate, todayKey);
    if (gap <= 0) {
      if (options.countAsDailyTask !== false) {
        nextDailyTasks = Math.min(100, prev.dailyTasksDone + 1);
      }
    } else if (gap === 1) {
      nextStreak = prev.streak + 1;
      streakChanged = true;
      nextDailyTasks = options.countAsDailyTask === false ? 0 : 1;
      if (nextStreak % 5 === 0 && nextShields < 5) {
        nextShields += 1;
      }
    } else if (gap === 2 && prev.shields > 0) {
      nextShields = prev.shields - 1;
      nextStreak = prev.streak + 1;
      usedShield = true;
      streakChanged = true;
      nextDailyTasks = options.countAsDailyTask === false ? 0 : 1;
    } else {
      nextStreak = 1;
      streakChanged = true;
      nextDailyTasks = options.countAsDailyTask === false ? 0 : 1;
    }
  }

  const nextBestStreak = Math.max(prev.bestStreak, nextStreak);
  const nextState: CloudCompanionState = {
    ...prev,
    xp: nextXp,
    streak: nextStreak,
    bestStreak: nextBestStreak,
    shields: nextShields,
    lastActiveDate: todayKey,
    readLessonIds: nextReadLessons,
    rewardedTaskIds: nextRewardedTasks,
    dailyTasksDone: nextDailyTasks,
  };

  return {
    nextState,
    xpEarned,
    leveledUpTo: nextLevel > prevLevel ? nextLevel : null,
    streakChanged,
    usedShield,
  };
}

export function mergeCompanionStates(
  local: CloudCompanionState,
  cloud: CloudCompanionState | null
): CloudCompanionState {
  if (!cloud) return local;
  const readLessons = Array.from(
    new Set([...cloud.readLessonIds, ...local.readLessonIds])
  ).slice(-200);
  const rewardedTasks = Array.from(
    new Set([...cloud.rewardedTaskIds, ...local.rewardedTaskIds])
  ).slice(-500);

  const cloudNewerOrEqual =
    !local.lastActiveDate ||
    (cloud.lastActiveDate && cloud.lastActiveDate >= local.lastActiveDate);

  const base = cloudNewerOrEqual ? cloud : local;
  return {
    companionType: cloud.companionType || local.companionType,
    companionName: cloud.companionName || local.companionName,
    xp: Math.max(cloud.xp, local.xp),
    streak: base.streak,
    bestStreak: Math.max(cloud.bestStreak, local.bestStreak, base.streak),
    shields: Math.max(cloud.shields, local.shields),
    lastActiveDate: base.lastActiveDate,
    readLessonIds: readLessons,
    rewardedTaskIds: rewardedTasks,
    dailyTasksDone:
      cloud.lastActiveDate === local.lastActiveDate
        ? Math.max(cloud.dailyTasksDone, local.dailyTasksDone)
        : base.dailyTasksDone,
  };
}

export type CompanionMood = 'celebrating' | 'happy' | 'reminding' | 'sleepy';

export type PathActionKind =
  | 'signin'
  | 'focus-join'
  | 'lesson'
  | 'grammar'
  | 'worksheet'
  | 'assignment'
  | 'review-part1'
  | 'review-part2'
  | 'srs-review'
  | 'warmup-deck'
  | 'minigame';

export interface GuidanceRoadmapStep {
  id: string;
  title: string;
  kindLabel: string;
  done: boolean;
  isCurrent: boolean;
  xpHint: number;
  actionKind: PathActionKind;
  targetLesson?: ClassLesson;
  targetGrammarTopicId?: string;
  targetWorksheet?: ClassWorksheet;
  targetAssignment?: TeacherAssignment;
  targetDeck?: VocabDeck;
}

export type AchievementTier = 'bronze' | 'silver' | 'gold';
export type AchievementIconKey =
  | 'book'
  | 'sparkles'
  | 'layers'
  | 'award'
  | 'flame'
  | 'trophy'
  | 'star'
  | 'crown';

export interface AchievementTitle {
  id: string;
  title: string;
  requirementLabel: string;
  progressText: string;
  progressPercent: number;
  unlocked: boolean;
  tier: AchievementTier;
  iconKey: AchievementIconKey;
}

export interface VocabSignalEntry {
  item: VocabItem;
  wrongCount: number;
  correctCount: number;
  lastPracticedAt: number;
}

export interface LearningSignalsState {
  vocab: Record<string, VocabSignalEntry>;
  skillWrong: {
    typing: number;
    dictation: number;
    choice: number;
    grammar: number;
  };
  skillTotal: {
    typing: number;
    dictation: number;
    choice: number;
    grammar: number;
  };
  grammarBestPercent: Record<string, number>;
}

export interface PersonalizedWeaknessProfile {
  weakVocabItems: VocabItem[];
  weakGrammarTopic: { topic: GrammarTopic; bestPercent: number } | null;
  weakWorksheet: { worksheet: ClassWorksheet; scorePercent: number } | null;
  weakestSkill: {
    mode: 'typing' | 'dictation' | 'choice' | 'grammar';
    label: string;
    wrongCount: number;
  } | null;
  summaryLine: string;
  ctaLabel: string;
  actionKind: PathActionKind;
  targetDeck?: VocabDeck;
  targetWorksheet?: ClassWorksheet;
  targetGrammarTopicId?: string;
}

export interface CompanionGuidance {
  mood: CompanionMood;
  headline: string;
  message: string;
  ctaLabel: string;
  actionKind: PathActionKind;
  targetLesson?: ClassLesson;
  targetGrammarTopicId?: string;
  targetWorksheet?: ClassWorksheet;
  targetAssignment?: TeacherAssignment;
  targetDeck?: VocabDeck;
  rewardXpHint: number;
  dailyGoalDone: number;
  dailyGoalTarget: number;
  currentUnitLabel?: string;
  currentStepLabel?: string;
  urgentNote?: string;
  roadmapQueue?: GuidanceRoadmapStep[];
  weakness?: PersonalizedWeaknessProfile | null;
  srsSummary?: VocabSrsSummary | null;
}

function getDueUrgencyDays(dueDate: string | undefined, todayKey: string): number | null {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return null;
  return diffDaysBetweenKeys(todayKey, dueDate);
}

const SIGNALS_KEY_PREFIX = 'flyers_learning_signals_v1_';
const EQUIPPED_TITLE_KEY_PREFIX = 'flyers_equipped_title_v1_';
const SEEN_TITLES_KEY_PREFIX = 'flyers_seen_titles_v1_';

function emptySignals(): LearningSignalsState {
  return {
    vocab: {},
    skillWrong: { typing: 0, dictation: 0, choice: 0, grammar: 0 },
    skillTotal: { typing: 0, dictation: 0, choice: 0, grammar: 0 },
    grammarBestPercent: {},
  };
}

export function readLearningSignals(uid?: string): LearningSignalsState {
  const key = `${SIGNALS_KEY_PREFIX}${uid || 'guest'}`;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return emptySignals();
    const parsed = JSON.parse(raw) as Partial<LearningSignalsState>;
    return {
      vocab: parsed.vocab && typeof parsed.vocab === 'object' ? parsed.vocab : {},
      skillWrong: {
        typing: parsed.skillWrong?.typing || 0,
        dictation: parsed.skillWrong?.dictation || 0,
        choice: parsed.skillWrong?.choice || 0,
        grammar: parsed.skillWrong?.grammar || 0,
      },
      skillTotal: {
        typing: parsed.skillTotal?.typing || 0,
        dictation: parsed.skillTotal?.dictation || 0,
        choice: parsed.skillTotal?.choice || 0,
        grammar: parsed.skillTotal?.grammar || 0,
      },
      grammarBestPercent:
        parsed.grammarBestPercent && typeof parsed.grammarBestPercent === 'object'
          ? parsed.grammarBestPercent
          : {},
    };
  } catch {
    return emptySignals();
  }
}

function writeLearningSignals(uid: string | undefined, state: LearningSignalsState): void {
  const key = `${SIGNALS_KEY_PREFIX}${uid || 'guest'}`;
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordVocabSignal(
  uid: string | undefined,
  item: VocabItem,
  isCorrect: boolean,
  skillMode: 'typing' | 'dictation' | 'choice'
): void {
  const wordKey = item.en.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!wordKey) return;
  const state = readLearningSignals(uid);
  const prev = state.vocab[wordKey];
  state.vocab[wordKey] = {
    item,
    wrongCount: Math.min(99, (prev?.wrongCount || 0) + (isCorrect ? 0 : 1)),
    correctCount: Math.min(99, (prev?.correctCount || 0) + (isCorrect ? 1 : 0)),
    lastPracticedAt: Date.now(),
  };
  state.skillTotal[skillMode] = (state.skillTotal[skillMode] || 0) + 1;
  if (!isCorrect) {
    state.skillWrong[skillMode] = (state.skillWrong[skillMode] || 0) + 1;
  }

  // Keep storage bounded to recent 250 unique words
  const entries = Object.entries(state.vocab);
  if (entries.length > 250) {
    entries.sort((a, b) => b[1].lastPracticedAt - a[1].lastPracticedAt);
    state.vocab = Object.fromEntries(entries.slice(0, 250));
  }
  writeLearningSignals(uid, state);
}

export function recordGrammarSignal(
  uid: string | undefined,
  topicId: string,
  correctCount: number,
  totalCount: number
): void {
  if (!topicId || totalCount <= 0) return;
  const state = readLearningSignals(uid);
  const pct = Math.round((correctCount / totalCount) * 100);
  state.grammarBestPercent[topicId] = Math.max(state.grammarBestPercent[topicId] || 0, pct);
  const missed = Math.max(0, totalCount - correctCount);
  state.skillTotal.grammar = (state.skillTotal.grammar || 0) + totalCount;
  state.skillWrong.grammar = (state.skillWrong.grammar || 0) + missed;
  writeLearningSignals(uid, state);
}

export function readEquippedTitleId(uid?: string): string | null {
  try {
    return localStorage.getItem(`${EQUIPPED_TITLE_KEY_PREFIX}${uid || 'guest'}`);
  } catch {
    return null;
  }
}

export function writeEquippedTitleId(titleId: string, uid?: string): void {
  try {
    localStorage.setItem(`${EQUIPPED_TITLE_KEY_PREFIX}${uid || 'guest'}`, titleId);
  } catch {
    // Ignore storage errors
  }
}

export function readSeenTitleIds(uid?: string): string[] {
  try {
    const raw = localStorage.getItem(`${SEEN_TITLES_KEY_PREFIX}${uid || 'guest'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function markTitlesSeen(titleIds: string[], uid?: string): void {
  try {
    const current = new Set(readSeenTitleIds(uid));
    for (const id of titleIds) {
      if (id) current.add(id);
    }
    localStorage.setItem(
      `${SEEN_TITLES_KEY_PREFIX}${uid || 'guest'}`,
      JSON.stringify(Array.from(current))
    );
  } catch {
    // Ignore storage errors
  }
}

export function computeAchievementTitles(params: {
  companion: CloudCompanionState;
  masteredWordsCount: number;
  completedGrammarCount: number;
  worksheetSubmissions: Record<string, WorksheetSubmission>;
  completedUnitCount: number;
}): AchievementTitle[] {
  const {
    companion,
    masteredWordsCount,
    completedGrammarCount,
    worksheetSubmissions,
    completedUnitCount,
  } = params;

  const lessonsReadCount = companion.readLessonIds.length;
  const effectiveStreak = Math.max(
    companion.bestStreak,
    getEffectiveStreakInfo(companion).displayStreak
  );
  const highScoreWorksheet = Object.values(worksheetSubmissions).some(
    (s) => s.maxScore > 0 && s.score / s.maxScore >= 0.8
  );
  const maxWorksheetRatio = Object.values(worksheetSubmissions).reduce((best, s) => {
    if (s.maxScore <= 0) return best;
    return Math.max(best, Math.round((s.score / s.maxScore) * 100));
  }, 0);

  return [
    {
      id: 'khoi-hanh',
      title: 'Người Khởi Hành',
      requirementLabel: 'Đọc hoàn tất bài học đầu tiên trên lớp',
      progressText: lessonsReadCount >= 1 ? 'Đã mở khóa' : `${lessonsReadCount}/1 bài học`,
      progressPercent: Math.min(100, lessonsReadCount * 100),
      unlocked: lessonsReadCount >= 1,
      tier: 'bronze',
      iconKey: 'book',
    },
    {
      id: 'tho-san-tu',
      title: 'Thợ Săn Từ Vựng',
      requirementLabel: 'Thuộc ít nhất 15 từ vựng',
      progressText: masteredWordsCount >= 15 ? 'Đã mở khóa' : `${masteredWordsCount}/15 từ`,
      progressPercent: Math.min(100, Math.round((masteredWordsCount / 15) * 100)),
      unlocked: masteredWordsCount >= 15,
      tier: 'bronze',
      iconKey: 'layers',
    },
    {
      id: 'chien-binh-ngu-phap',
      title: 'Chiến Binh Ngữ Pháp',
      requirementLabel: 'Hoàn thành ít nhất 1 chủ điểm Ngữ pháp Flyers',
      progressText:
        completedGrammarCount >= 1 ? 'Đã mở khóa' : `${completedGrammarCount}/1 chủ điểm`,
      progressPercent: Math.min(100, completedGrammarCount * 100),
      unlocked: completedGrammarCount >= 1,
      tier: 'silver',
      iconKey: 'sparkles',
    },
    {
      id: 'ngoi-sao-worksheet',
      title: 'Ngôi Sao Worksheet',
      requirementLabel: 'Đạt từ 80% điểm trở lên ở một phiếu Worksheet',
      progressText: highScoreWorksheet
        ? 'Đã mở khóa'
        : maxWorksheetRatio > 0
        ? `Cao nhất ${maxWorksheetRatio}% / 80%`
        : 'Chưa có bài đạt ≥ 80%',
      progressPercent: highScoreWorksheet
        ? 100
        : Math.min(99, Math.round((maxWorksheetRatio / 80) * 100)),
      unlocked: highScoreWorksheet,
      tier: 'silver',
      iconKey: 'award',
    },
    {
      id: 'nguoi-giu-lua',
      title: 'Người Giữ Lửa',
      requirementLabel: 'Duy trì chuỗi học tập 3 ngày liên tiếp',
      progressText: effectiveStreak >= 3 ? 'Đã mở khóa' : `${effectiveStreak}/3 ngày`,
      progressPercent: Math.min(100, Math.round((effectiveStreak / 3) * 100)),
      unlocked: effectiveStreak >= 3,
      tier: 'silver',
      iconKey: 'flame',
    },
    {
      id: 'chinh-phuc-buoi-hoc',
      title: 'Chinh Phục Buổi Học',
      requirementLabel: 'Hoàn tất đủ các bước của ít nhất 1 Unit',
      progressText: completedUnitCount >= 1 ? 'Đã mở khóa' : `${completedUnitCount}/1 Unit`,
      progressPercent: Math.min(100, completedUnitCount * 100),
      unlocked: completedUnitCount >= 1,
      tier: 'gold',
      iconKey: 'trophy',
    },
    {
      id: 'bac-thay-tu-vung',
      title: 'Bậc Thầy Từ Vựng',
      requirementLabel: 'Thuộc ít nhất 45 từ vựng Cambridge Flyers',
      progressText: masteredWordsCount >= 45 ? 'Đã mở khóa' : `${masteredWordsCount}/45 từ`,
      progressPercent: Math.min(100, Math.round((masteredWordsCount / 45) * 100)),
      unlocked: masteredWordsCount >= 45,
      tier: 'gold',
      iconKey: 'star',
    },
    {
      id: 'dai-su-flyers',
      title: 'Đại Sứ Flyers',
      requirementLabel: 'Cùng bạn đồng hành đạt Cấp 4 trở lên (≥ 320 XP)',
      progressText: companion.xp >= 320 ? 'Đã mở khóa' : `${companion.xp}/320 XP`,
      progressPercent: Math.min(100, Math.round((companion.xp / 320) * 100)),
      unlocked: companion.xp >= 320,
      tier: 'gold',
      iconKey: 'crown',
    },
  ];
}

export function computeLearningPathGuidance(params: {
  user: User | null;
  hasActiveClass: boolean;
  className?: string;
  lessons: ClassLesson[];
  worksheets: ClassWorksheet[];
  classAssignments: TeacherAssignment[];
  generalAssignments: TeacherAssignment[];
  worksheetSubmissions: Record<string, WorksheetSubmission>;
  masteryMap: Record<string, boolean>;
  companion: CloudCompanionState;
  grammarTopics?: GrammarTopic[];
  grammarProgress?: Record<string, { completed?: boolean; bestCorrect?: number }>;
  continueDeck?: VocabDeck;
  learningSignals?: LearningSignalsState;
}): CompanionGuidance {
  const {
    user,
    hasActiveClass,
    className,
    lessons,
    worksheets,
    classAssignments,
    generalAssignments,
    worksheetSubmissions,
    masteryMap,
    companion,
    grammarTopics,
    grammarProgress = {},
    continueDeck,
    learningSignals,
  } = params;

  const todayKey = getLocalDateKey();
  const streakInfo = getEffectiveStreakInfo(companion, todayKey);
  const dailyGoalDone =
    companion.lastActiveDate === todayKey ? Math.min(3, companion.dailyTasksDone) : 0;
  const dailyGoalTarget = 3;
  const name = companion.companionName || 'Bubo';

  if (!user) {
    return {
      mood: 'reminding',
      headline: `Chào cậu! Mình là ${name}`,
      message:
        'Đăng nhập Google để mình lưu chuỗi ngày học và dẫn cậu đi từng bước trên lớp nhé!',
      ctaLabel: 'Đăng nhập Google ngay',
      actionKind: 'signin',
      rewardXpHint: 20,
      dailyGoalDone,
      dailyGoalTarget,
    };
  }

  if (!hasActiveClass) {
    return {
      mood: 'reminding',
      headline: 'Hãy vào lớp học đầu tiên!',
      message:
        'Nhập mã lớp cô giáo gửi bên dưới để mở đúng lộ trình từng buổi và nhận +20 XP đầu tiên.',
      ctaLabel: 'Nhập mã lớp học',
      actionKind: 'focus-join',
      rewardXpHint: 20,
      dailyGoalDone,
      dailyGoalTarget,
    };
  }

  const normalizeWordKey = (word: string) => word.trim().toLowerCase().replace(/\s+/g, ' ');
  const isTestAssignmentTitle = (title: string) => {
    const lower = title.toLowerCase();
    return (
      lower.includes('part 1') ||
      lower.includes('part 2') ||
      lower.includes('kiểm tra') ||
      lower.includes('đề tổng hợp')
    );
  };

  const allAssignments = [...classAssignments, ...generalAssignments];
  const practiceMasteredWords = new Set<string>();
  for (const l of lessons) {
    for (const v of l.vocabItems) {
      if (masteryMap[v.id]) {
        const key = normalizeWordKey(v.en);
        if (key) practiceMasteredWords.add(key);
      }
    }
  }
  for (const a of allAssignments) {
    if (!isTestAssignmentTitle(a.title)) {
      for (const v of a.items) {
        if (masteryMap[v.id]) {
          const key = normalizeWordKey(v.en);
          if (key) practiceMasteredWords.add(key);
        }
      }
    }
  }

  const isPracticeWordMastered = (item: { id: string; en: string }) => {
    if (masteryMap[item.id]) return true;
    const key = normalizeWordKey(item.en);
    return Boolean(key && practiceMasteredWords.has(key));
  };

  const getMasteredCount = (a: TeacherAssignment) => {
    const isTest = isTestAssignmentTitle(a.title);
    return a.items.filter((item) => {
      if (masteryMap[item.id]) return true;
      if (isTest) return false;
      const key = normalizeWordKey(item.en);
      return Boolean(key && practiceMasteredWords.has(key));
    }).length;
  };

  const availableGrammarPool = grammarTopics && grammarTopics.length > 0 ? grammarTopics : undefined;
  const allowGrammar = !grammarTopics || grammarTopics.length > 0;

  // Build ordered step queue per unit so the character always guides the student cleanly unit-by-unit
  interface UnitQueueBundle {
    lesson: ClassLesson;
    unitLabel: string;
    steps: GuidanceRoadmapStep[];
  }

  const placedWorksheetIds = new Set<string>();
  const placedAssignmentIds = new Set<string>();

  const unitBundles: UnitQueueBundle[] = lessons.map((lesson, idx) => {
    const unitLabel = lesson.unitLabel || `Buổi ${idx + 1}`;
    const steps: GuidanceRoadmapStep[] = [];

    const lessonDone = companion.readLessonIds.includes(lesson.id);
    steps.push({
      id: `lesson-${lesson.id}`,
      title: lesson.title,
      kindLabel: '1. Bài học',
      done: lessonDone,
      isCurrent: false,
      xpHint: 20,
      actionKind: 'lesson',
      targetLesson: lesson,
    });

    if (allowGrammar) {
      const topic = matchGrammarTopicForLessonText(
        `${lesson.unitLabel || ''} ${lesson.title} ${lesson.summary || ''}\n${lesson.content}`,
        availableGrammarPool
      );
      const grammarDone =
        Boolean(grammarProgress[topic.id]?.completed) ||
        companion.rewardedTaskIds.includes(`gram-${topic.id}`);
      steps.push({
        id: `grammar-${lesson.id}-${topic.id}`,
        title: `Ngữ pháp: ${topic.viTitle}`,
        kindLabel: '2. Ngữ pháp',
        done: grammarDone,
        isCurrent: false,
        xpHint: topic.xpReward,
        actionKind: 'grammar',
        targetGrammarTopicId: topic.id,
      });
    }

    const linkedAssignments = classAssignments.filter((asg) => {
      if (asg.lessonId === lesson.id && !placedAssignmentIds.has(asg.id)) {
        placedAssignmentIds.add(asg.id);
        return true;
      }
      return false;
    });
    const practiceAsgs = linkedAssignments.filter((a) => !isTestAssignmentTitle(a.title));
    const testAsgs = linkedAssignments.filter((a) => isTestAssignmentTitle(a.title));

    if (practiceAsgs.length > 0) {
      for (const asg of practiceAsgs) {
        if (asg.status !== 'open') continue;
        const done = asg.items.length > 0 && getMasteredCount(asg) === asg.items.length;
        steps.push({
          id: `asg-${asg.id}`,
          title: asg.title,
          kindLabel: '3. Từ vựng',
          done,
          isCurrent: false,
          xpHint: 30,
          actionKind: 'assignment',
          targetAssignment: asg,
        });
      }
    } else if (lesson.vocabItems.length > 0) {
      const vocabDone = lesson.vocabItems.every((item) => isPracticeWordMastered(item));
      steps.push({
        id: `lesson-vocab-${lesson.id}`,
        title: `Luyện ${lesson.vocabItems.length} từ bài học`,
        kindLabel: '3. Từ vựng',
        done: vocabDone,
        isCurrent: false,
        xpHint: 30,
        actionKind: 'warmup-deck',
        targetDeck: {
          id: `lesson-${lesson.id}`,
          title: `${lesson.unitLabel ? `${lesson.unitLabel} · ` : ''}${lesson.title}`,
          subtitle: lesson.summary || `Từ vựng bài học · ${lesson.vocabItems.length} từ`,
          isCustom: true,
          items: lesson.vocabItems,
        },
      });
    }

    const unitWorksheets = worksheets.filter((ws) => {
      if (ws.lessonId === lesson.id && !placedWorksheetIds.has(ws.id)) {
        placedWorksheetIds.add(ws.id);
        return true;
      }
      return false;
    });

    for (const ws of unitWorksheets) {
      steps.push({
        id: `ws-${ws.id}`,
        title: ws.title,
        kindLabel: '4. Kiểm tra',
        done: Boolean(worksheetSubmissions[ws.id]),
        isCurrent: false,
        xpHint: 35,
        actionKind: 'worksheet',
        targetWorksheet: ws,
      });
    }

    for (const asg of testAsgs) {
      if (asg.status !== 'open') continue;
      const done = asg.items.length > 0 && getMasteredCount(asg) === asg.items.length;
      steps.push({
        id: `asg-test-${asg.id}`,
        title: asg.title,
        kindLabel: '4. Kiểm tra',
        done,
        isCurrent: false,
        xpHint: 30,
        actionKind: 'assignment',
        targetAssignment: asg,
      });
    }

    return { lesson, unitLabel, steps };
  });

  // Check for urgent deadlines (overdue or due within 2 days) on pending worksheets/assignments
  const urgentWorksheets = worksheets
    .filter((ws) => !worksheetSubmissions[ws.id])
    .map((ws) => ({ ws, daysLeft: getDueUrgencyDays(ws.dueDate, todayKey) }))
    .filter((entry): entry is { ws: ClassWorksheet; daysLeft: number } => entry.daysLeft !== null && entry.daysLeft <= 2)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const urgentAssignments = allAssignments
    .filter((asg) => asg.status === 'open' && getMasteredCount(asg) < asg.items.length)
    .map((asg) => ({ asg, daysLeft: getDueUrgencyDays(asg.dueDate, todayKey) }))
    .filter((entry): entry is { asg: TeacherAssignment; daysLeft: number } => entry.daysLeft !== null && entry.daysLeft <= 2)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const activeBundle =
    unitBundles.find((b) => b.steps.some((s) => !s.done)) ||
    unitBundles[unitBundles.length - 1] ||
    null;

  const activeBundleIndex = activeBundle ? unitBundles.indexOf(activeBundle) : unitBundles.length - 1;
  const scopedBundles =
    activeBundleIndex >= 0 ? unitBundles.slice(0, activeBundleIndex + 1) : unitBundles;
  const signals = learningSignals || readLearningSignals(user.uid);

  const classVocabPoolMap = new Map<string, VocabItem>();
  for (const lesson of lessons) {
    const lessonPracticed =
      companion.readLessonIds.includes(lesson.id) ||
      lesson.vocabItems.some((item) => isPracticeWordMastered(item));
    if (!lessonPracticed) continue;
    for (const item of lesson.vocabItems) {
      const k = normalizeWordKey(item.en);
      if (k && !classVocabPoolMap.has(k)) classVocabPoolMap.set(k, item);
    }
  }
  for (const asg of allAssignments) {
    if (isTestAssignmentTitle(asg.title)) continue;
    for (const item of asg.items) {
      const k = normalizeWordKey(item.en);
      if (!k) continue;
      if (isPracticeWordMastered(item) || Boolean(signals.vocab[k])) {
        if (!classVocabPoolMap.has(k)) classVocabPoolMap.set(k, item);
      }
    }
  }

  const srsSummary: VocabSrsSummary | null =
    classVocabPoolMap.size > 0
      ? buildSrsReviewSummary({
          uid: user.uid,
          poolItems: Array.from(classVocabPoolMap.values()),
          masteryMap,
          learningSignals: signals,
        })
      : null;

  // Personalized weakness engine strictly scoped to unlocked/current Units of the active class
  const weaknessProfile: PersonalizedWeaknessProfile | null = (() => {
    const scopedLessonIds = new Set(scopedBundles.map((b) => b.lesson.id));
    const vocabPoolMap = new Map<string, VocabItem>();
    for (const bundle of scopedBundles) {
      for (const item of bundle.lesson.vocabItems) {
        const k = normalizeWordKey(item.en);
        if (k && !vocabPoolMap.has(k)) vocabPoolMap.set(k, item);
      }
    }
    for (const asg of classAssignments) {
      if (asg.lessonId && scopedLessonIds.has(asg.lessonId) && !isTestAssignmentTitle(asg.title)) {
        for (const item of asg.items) {
          const k = normalizeWordKey(item.en);
          if (k && !vocabPoolMap.has(k)) vocabPoolMap.set(k, item);
        }
      }
    }

    const scoredWeakVocab: Array<{ item: VocabItem; score: number }> = [];
    for (const [wordKey, item] of vocabPoolMap.entries()) {
      const sig = signals.vocab[wordKey];
      const wrongCount = sig?.wrongCount || 0;
      const correctCount = sig?.correctCount || 0;
      const isUnmastered = !isPracticeWordMastered(item);
      if (wrongCount > 0 && (wrongCount >= correctCount || isUnmastered)) {
        scoredWeakVocab.push({
          item,
          score: wrongCount * 3 + (isUnmastered ? 2 : 0),
        });
      }
    }
    scoredWeakVocab.sort((a, b) => b.score - a.score);
    const weakVocabItems = scoredWeakVocab.map((entry) => entry.item).slice(0, 10);

    // Weak submitted worksheet (< 75%) inside active class
    let weakWorksheet: { worksheet: ClassWorksheet; scorePercent: number } | null = null;
    for (const ws of worksheets) {
      const sub = worksheetSubmissions[ws.id];
      if (sub && sub.maxScore > 0) {
        const pct = Math.round((sub.score / sub.maxScore) * 100);
        if (pct < 75 && (!weakWorksheet || pct < weakWorksheet.scorePercent)) {
          weakWorksheet = { worksheet: ws, scorePercent: pct };
        }
      }
    }

    // Weak grammar topic (< 80%) among scoped class lessons
    let weakGrammarTopic: { topic: GrammarTopic; bestPercent: number } | null = null;
    if (allowGrammar) {
      for (const bundle of scopedBundles) {
        const topic = matchGrammarTopicForLessonText(
          `${bundle.lesson.unitLabel || ''} ${bundle.lesson.title} ${bundle.lesson.summary || ''}\n${bundle.lesson.content}`,
          availableGrammarPool
        );
        const rec = grammarProgress[topic.id];
        const recPct =
          rec && topic.exercises.length > 0 && typeof rec.bestCorrect === 'number'
            ? Math.round((rec.bestCorrect / topic.exercises.length) * 100)
            : null;
        const bestPct = Math.max(signals.grammarBestPercent[topic.id] || 0, recPct || 0);
        const attempted = Boolean(rec && (rec.bestCorrect || 0) > 0) || Boolean(signals.grammarBestPercent[topic.id]);
        if (attempted && bestPct < 80) {
          if (!weakGrammarTopic || bestPct < weakGrammarTopic.bestPercent) {
            weakGrammarTopic = { topic, bestPercent: bestPct };
          }
        }
      }
    }

    const skillCandidates: Array<{
      mode: 'typing' | 'dictation' | 'choice' | 'grammar';
      label: string;
      wrongCount: number;
    }> = [
      { mode: 'dictation', label: 'Nghe chính tả', wrongCount: signals.skillWrong.dictation },
      { mode: 'typing', label: 'Gõ nhớ mặt chữ', wrongCount: signals.skillWrong.typing },
      { mode: 'grammar', label: 'Ngữ pháp & đặt câu', wrongCount: signals.skillWrong.grammar },
      { mode: 'choice', label: 'Trắc nghiệm nghĩa từ', wrongCount: signals.skillWrong.choice },
    ];
    skillCandidates.sort((a, b) => b.wrongCount - a.wrongCount);
    const weakestSkill = skillCandidates[0].wrongCount >= 2 ? skillCandidates[0] : null;

    if (weakWorksheet) {
      return {
        weakVocabItems,
        weakGrammarTopic,
        weakWorksheet,
        weakestSkill,
        summaryLine: `Phiếu "${weakWorksheet.worksheet.title}" mới đạt ${weakWorksheet.scorePercent}% — ôn lại ngay để lên ≥ 80% nhé!`,
        ctaLabel: `Ôn lại Worksheet (${weakWorksheet.scorePercent}%)`,
        actionKind: 'worksheet',
        targetWorksheet: weakWorksheet.worksheet,
      };
    }

    if (weakVocabItems.length > 0) {
      const weakDeck: VocabDeck = {
        id: `weak-review-${className || 'class'}`,
        title: `Ôn ${weakVocabItems.length} từ hay sai · ${className || 'Lớp học'}`,
        subtitle: 'Bộ từ được lọc riêng theo các câu em hay nhầm trong tiến độ lớp hiện tại.',
        isCustom: true,
        items: weakVocabItems,
      };
      return {
        weakVocabItems,
        weakGrammarTopic,
        weakWorksheet: null,
        weakestSkill,
        summaryLine: weakestSkill
          ? `Em còn ${weakVocabItems.length} từ trong lớp hay nhầm (${weakestSkill.label.toLowerCase()}) — ôn gọn 2 phút cho chắc nhé!`
          : `Em có ${weakVocabItems.length} từ trong lớp hay gõ nhầm — ôn lại ngay để không mất điểm nhé!`,
        ctaLabel: `Ôn ${weakVocabItems.length} từ còn yếu`,
        actionKind: 'warmup-deck',
        targetDeck: weakDeck,
      };
    }

    if (weakGrammarTopic) {
      return {
        weakVocabItems: [],
        weakGrammarTopic,
        weakWorksheet: null,
        weakestSkill,
        summaryLine: `Chủ điểm "${weakGrammarTopic.topic.viTitle}" mới đạt ${weakGrammarTopic.bestPercent}% — luyện thêm vài câu để chắc kiến thức lớp nhé!`,
        ctaLabel: `Củng cố Ngữ pháp (${weakGrammarTopic.bestPercent}%)`,
        actionKind: 'grammar',
        targetGrammarTopicId: weakGrammarTopic.topic.id,
      };
    }

    return null;
  })();

  const withWeakness = (g: CompanionGuidance): CompanionGuidance => ({
    ...g,
    weakness: weaknessProfile,
    srsSummary,
  });

  const markQueueWithCurrent = (
    steps: GuidanceRoadmapStep[],
    currentId: string | undefined
  ): GuidanceRoadmapStep[] =>
    steps.map((s) => ({
      ...s,
      isCurrent: Boolean(currentId && s.id === currentId),
    }));

  if (urgentWorksheets.length > 0) {
    const { ws, daysLeft } = urgentWorksheets[0];
    const urgentText =
      daysLeft < 0
        ? `Quá hạn ${Math.abs(daysLeft)} ngày`
        : daysLeft === 0
        ? 'Hết hạn hôm nay'
        : `Còn ${daysLeft} ngày hết hạn`;
    const relatedBundle =
      unitBundles.find((b) => b.steps.some((s) => s.targetWorksheet?.id === ws.id)) ||
      activeBundle;
    const queue = relatedBundle
      ? markQueueWithCurrent(relatedBundle.steps, `ws-${ws.id}`)
      : undefined;

    return withWeakness({
      mood: 'reminding',
      headline: `Nhắc gấp: Hoàn thành "${ws.title}"`,
      message: `${urgentText}! Làm ngay phiếu này để nộp đúng tiến độ lớp và tặng ${name} +35 XP nhé.`,
      ctaLabel: 'Làm Worksheet ngay',
      actionKind: 'worksheet',
      targetWorksheet: ws,
      rewardXpHint: 35,
      dailyGoalDone,
      dailyGoalTarget,
      currentUnitLabel: relatedBundle?.unitLabel || className,
      currentStepLabel: urgentText,
      urgentNote: urgentText,
      roadmapQueue: queue,
    });
  }

  if (urgentAssignments.length > 0) {
    const { asg, daysLeft } = urgentAssignments[0];
    const urgentText =
      daysLeft < 0
        ? `Quá hạn ${Math.abs(daysLeft)} ngày`
        : daysLeft === 0
        ? 'Hết hạn hôm nay'
        : `Còn ${daysLeft} ngày hết hạn`;
    const mastered = getMasteredCount(asg);
    const relatedBundle =
      unitBundles.find((b) => b.steps.some((s) => s.targetAssignment?.id === asg.id)) ||
      activeBundle;
    const queue = relatedBundle
      ? markQueueWithCurrent(relatedBundle.steps, `asg-${asg.id}`)
      : undefined;

    return withWeakness({
      mood: 'reminding',
      headline: `Nhắc gấp: Hoàn thành "${asg.title}"`,
      message: `${urgentText} — mới thuộc ${mastered}/${asg.items.length} từ. Ôn nốt để kịp lịch của cô giáo nhé!`,
      ctaLabel: 'Luyện bài này ngay',
      actionKind: 'assignment',
      targetAssignment: asg,
      rewardXpHint: 30,
      dailyGoalDone,
      dailyGoalTarget,
      currentUnitLabel: relatedBundle?.unitLabel || className,
      currentStepLabel: urgentText,
      urgentNote: urgentText,
      roadmapQueue: queue,
    });
  }

  // If several learned words have crossed the forgetting-curve threshold, remind before new units
  if (srsSummary && srsSummary.dueCount >= 4) {
    const srsDeck = buildSrsReviewDeck(srsSummary, className);
    if (srsDeck) {
      return withWeakness({
        mood: 'reminding',
        headline: `Nhắc ôn: ${srsSummary.dueCount} từ sắp quên`,
        message: `Thuật toán ghi nhớ thấy ${srsSummary.dueCount} từ đã học sắp tới lúc quên (${srsSummary.dueEntries
          .slice(0, 3)
          .map((e) => e.item.en)
          .join(', ')}). Ôn nhanh 2 phút để giữ trí nhớ +25 XP nhé!`,
        ctaLabel: `Ôn ${srsDeck.items.length} từ đến hạn`,
        actionKind: 'srs-review',
        targetDeck: srsDeck,
        rewardXpHint: 25,
        dailyGoalDone,
        dailyGoalTarget,
        currentUnitLabel: className,
        currentStepLabel: 'Ôn theo lịch SRS',
      });
    }
  }

  // Guide step-by-step through the earliest incomplete Unit
  if (activeBundle) {
    const nextStepIdx = activeBundle.steps.findIndex((s) => !s.done);
    if (nextStepIdx >= 0) {
      const nextStep = activeBundle.steps[nextStepIdx];
      const stepNumber = nextStepIdx + 1;
      const totalSteps = activeBundle.steps.length;
      const queue = markQueueWithCurrent(activeBundle.steps, nextStep.id);
      const streakPrefix = streakInfo.atRiskToday
        ? `Giữ chuỗi ${streakInfo.displayStreak} ngày · `
        : '';

      if (nextStep.actionKind === 'lesson' && nextStep.targetLesson) {
        return withWeakness({
          mood: streakInfo.atRiskToday ? 'reminding' : 'happy',
          headline: `${streakPrefix}Đọc bài "${nextStep.targetLesson.title}"`,
          message: `Bắt đầu ${activeBundle.unitLabel} bằng việc đọc bài giảng và nghe từ mới. Xong bước này nhận ngay +20 XP cho ${name}!`,
          ctaLabel: 'Mở bài học ngay',
          actionKind: 'lesson',
          targetLesson: nextStep.targetLesson,
          rewardXpHint: 20,
          dailyGoalDone,
          dailyGoalTarget,
          currentUnitLabel: activeBundle.unitLabel,
          currentStepLabel: `Bước ${stepNumber}/${totalSteps}`,
          roadmapQueue: queue,
        });
      }

      if (nextStep.actionKind === 'grammar' && nextStep.targetGrammarTopicId) {
        return withWeakness({
          mood: streakInfo.atRiskToday ? 'reminding' : 'happy',
          headline: `Tiếp theo: ${nextStep.title}`,
          message: `Đọc bài xong rồi — luyện công thức & ghép câu trong ${activeBundle.unitLabel} để nhận +${nextStep.xpHint} XP cho ${name} nhé!`,
          ctaLabel: 'Luyện Ngữ pháp ngay',
          actionKind: 'grammar',
          targetGrammarTopicId: nextStep.targetGrammarTopicId,
          rewardXpHint: nextStep.xpHint,
          dailyGoalDone,
          dailyGoalTarget,
          currentUnitLabel: activeBundle.unitLabel,
          currentStepLabel: `Bước ${stepNumber}/${totalSteps}`,
          roadmapQueue: queue,
        });
      }

      if (nextStep.actionKind === 'assignment' && nextStep.targetAssignment) {
        const asg = nextStep.targetAssignment;
        const mastered = getMasteredCount(asg);
        return withWeakness({
          mood: streakInfo.activeToday ? 'happy' : 'reminding',
          headline: `Luyện từ vựng: ${asg.title}`,
          message: `Thuộc ${mastered}/${asg.items.length} từ trong ${activeBundle.unitLabel}. Hoàn thành nốt để mở chặng kiểm tra nhé!`,
          ctaLabel: 'Luyện từ ngay',
          actionKind: 'assignment',
          targetAssignment: asg,
          rewardXpHint: 30,
          dailyGoalDone,
          dailyGoalTarget,
          currentUnitLabel: activeBundle.unitLabel,
          currentStepLabel: `Bước ${stepNumber}/${totalSteps}`,
          roadmapQueue: queue,
        });
      }

      if (nextStep.actionKind === 'warmup-deck' && nextStep.targetDeck) {
        const vocabDeck = nextStep.targetDeck;
        const mastered = vocabDeck.items.filter((i) => isPracticeWordMastered(i)).length;
        return withWeakness({
          mood: streakInfo.activeToday ? 'happy' : 'reminding',
          headline: `Gõ & nhớ ${vocabDeck.items.length} từ ${activeBundle.unitLabel}`,
          message: `Đang thuộc ${mastered}/${vocabDeck.items.length} từ trọng tâm của bài. Luyện nhanh để chuẩn bị làm kiểm tra nhé!`,
          ctaLabel: 'Luyện từ bài học',
          actionKind: 'warmup-deck',
          targetDeck: vocabDeck,
          rewardXpHint: 30,
          dailyGoalDone,
          dailyGoalTarget,
          currentUnitLabel: activeBundle.unitLabel,
          currentStepLabel: `Bước ${stepNumber}/${totalSteps}`,
          roadmapQueue: queue,
        });
      }

      if (nextStep.actionKind === 'worksheet' && nextStep.targetWorksheet) {
        const ws = nextStep.targetWorksheet;
        const dueText = ws.dueDate ? ` (hạn ${ws.dueDate})` : '';
        return withWeakness({
          mood: 'reminding',
          headline: `Về đích ${activeBundle.unitLabel}: ${ws.title}`,
          message: `Đã ôn bài và từ vựng xong${dueText} — làm Worksheet để chấm điểm và cộng +35 XP cho ${name} nhé!`,
          ctaLabel: 'Làm Worksheet ngay',
          actionKind: 'worksheet',
          targetWorksheet: ws,
          rewardXpHint: 35,
          dailyGoalDone,
          dailyGoalTarget,
          currentUnitLabel: activeBundle.unitLabel,
          currentStepLabel: `Bước ${stepNumber}/${totalSteps}`,
          roadmapQueue: queue,
        });
      }
    }
  }

  // Standalone worksheets or assignments not tied to a single unit
  const pendingStandaloneWorksheet = [...worksheets]
    .filter((ws) => !placedWorksheetIds.has(ws.id) && !worksheetSubmissions[ws.id])
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))[0];

  if (pendingStandaloneWorksheet) {
    const dueText = pendingStandaloneWorksheet.dueDate
      ? ` (hạn ${pendingStandaloneWorksheet.dueDate})`
      : '';
    return withWeakness({
      mood: 'reminding',
      headline: `Phiếu tổng hợp: ${pendingStandaloneWorksheet.title}`,
      message: `Các buổi học đã xong${dueText} — làm phiếu kiểm tra tổng hợp này để ghi điểm +35 XP nhé!`,
      ctaLabel: 'Làm Worksheet ngay',
      actionKind: 'worksheet',
      targetWorksheet: pendingStandaloneWorksheet,
      rewardXpHint: 35,
      dailyGoalDone,
      dailyGoalTarget,
      currentUnitLabel: 'Tổng ôn toàn lớp',
      currentStepLabel: 'Kiểm tra tổng hợp',
    });
  }

  const pendingStandaloneAssignment = allAssignments.find((a) => {
    if (a.status !== 'open' || placedAssignmentIds.has(a.id)) return false;
    return getMasteredCount(a) < a.items.length;
  });

  if (pendingStandaloneAssignment) {
    const mastered = getMasteredCount(pendingStandaloneAssignment);
    return withWeakness({
      mood: streakInfo.activeToday ? 'happy' : 'reminding',
      headline: `Ôn tổng hợp: ${pendingStandaloneAssignment.title}`,
      message: `Còn ${pendingStandaloneAssignment.items.length - mastered} từ chưa thuộc. Luyện nốt để hoàn tất bài lớp nhé!`,
      ctaLabel: 'Luyện bài ngay',
      actionKind: 'assignment',
      targetAssignment: pendingStandaloneAssignment,
      rewardXpHint: 30,
      dailyGoalDone,
      dailyGoalTarget,
      currentUnitLabel: 'Tổng ôn toàn lớp',
      currentStepLabel: 'Bài tập mở rộng',
    });
  }

  const hasClassLessons = lessons.length > 0;
  const donePart1 = companion.rewardedTaskIds.some((id) => id.startsWith('review-p1-'));
  const donePart2 = companion.rewardedTaskIds.some((id) => id.startsWith('review-p2-'));

  if (hasClassLessons && !donePart1) {
    return withWeakness({
      mood: streakInfo.atRiskToday ? 'reminding' : 'happy',
      headline: 'Chặng tổng ôn: Chính tả Part 1',
      message: `Đã hoàn thành các bài học! Nghe và gõ từ theo gợi ý 2 chữ cái đầu để nhận +25 XP cho ${name}.`,
      ctaLabel: 'Làm Part 1 (+25 XP)',
      actionKind: 'review-part1',
      rewardXpHint: 25,
      dailyGoalDone,
      dailyGoalTarget,
      currentUnitLabel: 'Tổng ôn toàn lớp',
      currentStepLabel: 'Part 1',
    });
  }

  if (hasClassLessons && !donePart2) {
    return withWeakness({
      mood: streakInfo.atRiskToday ? 'reminding' : 'happy',
      headline: 'Chặng về đích: Vận dụng Part 2',
      message: `Tổng ôn điền từ, trắc nghiệm và viết câu theo đúng nội dung lớp để tặng ${name} thêm +35 XP!`,
      ctaLabel: 'Làm Part 2 (+35 XP)',
      actionKind: 'review-part2',
      rewardXpHint: 35,
      dailyGoalDone,
      dailyGoalTarget,
      currentUnitLabel: 'Tổng ôn toàn lớp',
      currentStepLabel: 'Part 2',
    });
  }

  if (srsSummary && srsSummary.dueCount > 0) {
    const srsDeck = buildSrsReviewDeck(srsSummary, className);
    if (srsDeck) {
      return withWeakness({
        mood: 'reminding',
        headline: `Đến lịch ôn ${srsSummary.dueCount} từ vựng`,
        message: `Đã tới điểm nhắc lại tối ưu cho ${srsSummary.dueCount} từ trong lớp (như ${srsSummary.dueEntries
          .slice(0, 3)
          .map((e) => `"${e.item.en}"`)
          .join(', ')}). Ôn lại để tăng chu kỳ nhớ nhé!`,
        ctaLabel: `Ôn ${srsDeck.items.length} từ đến hạn`,
        actionKind: 'srs-review',
        targetDeck: srsDeck,
        rewardXpHint: 25,
        dailyGoalDone,
        dailyGoalTarget,
        currentUnitLabel: className,
        currentStepLabel: 'Ôn theo lịch SRS',
      });
    }
  }

  if (weaknessProfile) {
    return withWeakness({
      mood: 'reminding',
      headline: 'Ôn lại phần còn yếu trong lớp',
      message: weaknessProfile.summaryLine,
      ctaLabel: weaknessProfile.ctaLabel,
      actionKind: weaknessProfile.actionKind,
      targetDeck: weaknessProfile.targetDeck,
      targetWorksheet: weaknessProfile.targetWorksheet,
      targetGrammarTopicId: weaknessProfile.targetGrammarTopicId,
      rewardXpHint: 25,
      dailyGoalDone,
      dailyGoalTarget,
      currentUnitLabel: className,
      currentStepLabel: 'Củng cố cá nhân',
    });
  }

  if (dailyGoalDone >= dailyGoalTarget) {
    return withWeakness({
      mood: 'celebrating',
      headline: `Tuyệt vời! Hôm nay xong hết lộ trình rồi!`,
      message: `${name} đã đủ 3/3 nhiệm vụ hôm nay. Cậu có thể chơi Mini Game thưởng hoặc tự luyện thêm kho từ.`,
      ctaLabel: 'Chơi Mini Game thưởng',
      actionKind: 'minigame',
      targetDeck: continueDeck,
      rewardXpHint: 15,
      dailyGoalDone,
      dailyGoalTarget,
      currentUnitLabel: className,
      currentStepLabel: 'Hoàn thành hôm nay',
    });
  }

  return withWeakness({
    mood: streakInfo.activeToday ? 'happy' : 'sleepy',
    headline: streakInfo.activeToday
      ? 'Bài trên lớp đã xong hết rồi!'
      : `Đánh thức ${name} bằng 3 phút ôn từ nhé!`,
    message: continueDeck
      ? `Ôn nhanh bộ "${continueDeck.title}" để giữ chuỗi ${Math.max(1, streakInfo.displayStreak)} ngày và nhận thêm XP.`
      : 'Chọn một bộ từ ở mục Tự luyện thêm để giữ nhịp học mỗi ngày nhé!',
    ctaLabel: 'Khởi động nhanh ngay',
    actionKind: 'warmup-deck',
    targetDeck: continueDeck,
    rewardXpHint: 15,
    dailyGoalDone,
    dailyGoalTarget,
    currentUnitLabel: className,
    currentStepLabel: 'Ôn luyện thêm',
  });
}

export function sanitizeClassroomCopy(
  text: string | undefined,
  classroomEnabled: boolean
): string {
  const raw = text || '';
  if (classroomEnabled || !raw) return raw;
  return raw
    .replace(/sẵn sàng đẩy lên\s+Google\s+Classroom/gi, 'sẵn sàng luyện tập và chấm điểm ngay trên ứng dụng')
    .replace(/và cô giáo có thể đồng bộ điểm này về\s+Google\s+Classroom/gi, 'và lưu kết quả trực tiếp vào bảng điểm lớp học')
    .replace(/đồng bộ điểm(?:\s+này)?\s+về\s+Google\s+Classroom/gi, 'lưu điểm vào bảng điểm lớp học')
    .replace(/,\s*Worksheet\s+và\s+Google\s+Classroom/gi, ', luyện từ vựng và Worksheet chấm điểm tự động')
    .replace(/Google\s+Classroom/gi, 'hệ thống lớp học');
}

