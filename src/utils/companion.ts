import { User } from 'firebase/auth';
import { VocabDeck } from '../data/flyersDecks';
import {
  ClassLesson,
  ClassWorksheet,
  CloudCompanionState,
  CompanionType,
  TeacherAssignment,
  WorksheetSubmission,
} from './firestoreSync';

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
    accentHex: '#1769AA',
    softBgClass: 'bg-[#E8F3FC]',
    borderClass: 'border-[#1769AA]/30',
  },
  fox: {
    type: 'fox',
    defaultName: 'Pip',
    speciesLabel: 'Cáo Nhanh Nhẹn',
    specialty: 'Thích nghe chính tả và gõ từ tốc độ',
    accentHex: '#D97706',
    softBgClass: 'bg-[#FEF3DE]',
    borderClass: 'border-[#D97706]/30',
  },
  dragon: {
    type: 'dragon',
    defaultName: 'Draco',
    speciesLabel: 'Rồng Nhỏ Flyers',
    specialty: 'Thích chinh phục Worksheet và chuỗi ngày học',
    accentHex: '#158D64',
    softBgClass: 'bg-[#E7F7EF]',
    borderClass: 'border-[#158D64]/30',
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
  | 'worksheet'
  | 'assignment'
  | 'review-part1'
  | 'review-part2'
  | 'warmup-deck'
  | 'minigame';

export interface CompanionGuidance {
  mood: CompanionMood;
  headline: string;
  message: string;
  ctaLabel: string;
  actionKind: PathActionKind;
  targetLesson?: ClassLesson;
  targetWorksheet?: ClassWorksheet;
  targetAssignment?: TeacherAssignment;
  targetDeck?: VocabDeck;
  rewardXpHint: number;
  dailyGoalDone: number;
  dailyGoalTarget: number;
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
  continueDeck?: VocabDeck;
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
    continueDeck,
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
        'Đăng nhập Google để mình lưu chuỗi ngày học, nhận bài giảng của lớp và cùng nhau thăng cấp nhé!',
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
        'Nhập mã lớp cô giáo gửi ở ngay bên dưới để mở bản đồ bài học, Worksheet và nhận XP đầu tiên cho mình nha.',
      ctaLabel: 'Nhập mã lớp học',
      actionKind: 'focus-join',
      rewardXpHint: 20,
      dailyGoalDone,
      dailyGoalTarget,
    };
  }

  const nextUnreadLesson = lessons.find((l) => !companion.readLessonIds.includes(l.id));
  const pendingWorksheets = [...worksheets]
    .filter((ws) => !worksheetSubmissions[ws.id])
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
  const nextWorksheet = pendingWorksheets[0];

  const allAssignments = [...classAssignments, ...generalAssignments];
  const nextAssignment = allAssignments.find((a) => {
    if (a.status !== 'open') return false;
    const mastered = a.items.filter((item) => masteryMap[item.id]).length;
    return mastered < a.items.length;
  });

  if (nextUnreadLesson) {
    return {
      mood: streakInfo.atRiskToday ? 'reminding' : 'happy',
      headline: streakInfo.atRiskToday
        ? `Giữ chuỗi ${streakInfo.displayStreak} ngày nào!`
        : `Bước 1 của lớp ${className || ''}`.trim(),
      message: `Mở đọc "${nextUnreadLesson.title}" để nắm từ mới trước khi làm bài tập. Học xong cậu nhận ngay +20 XP cho ${name}!`,
      ctaLabel: 'Mở bài học ngay',
      actionKind: 'lesson',
      targetLesson: nextUnreadLesson,
      rewardXpHint: 20,
      dailyGoalDone,
      dailyGoalTarget,
    };
  }

  if (nextWorksheet) {
    const dueText = nextWorksheet.dueDate ? ` (hạn ${nextWorksheet.dueDate})` : '';
    return {
      mood: 'reminding',
      headline: `Còn Worksheet đang chờ${dueText}!`,
      message: `Cậu đã đọc bài giảng rồi — làm nhanh "${nextWorksheet.title}" để ghi điểm và tặng ${name} thêm +35 XP nhé!`,
      ctaLabel: 'Làm Worksheet ngay',
      actionKind: 'worksheet',
      targetWorksheet: nextWorksheet,
      rewardXpHint: 35,
      dailyGoalDone,
      dailyGoalTarget,
    };
  }

  if (nextAssignment) {
    const mastered = nextAssignment.items.filter((item) => masteryMap[item.id]).length;
    return {
      mood: streakInfo.activeToday ? 'happy' : 'reminding',
      headline: 'Chặng 3: Luyện từ vựng lớp',
      message: `Bài "${nextAssignment.title}" mới thuộc ${mastered}/${nextAssignment.items.length} từ. Ôn nốt để mở chặng ôn kiểm tra Part 1 nhé!`,
      ctaLabel: 'Luyện từ vựng ngay',
      actionKind: 'assignment',
      targetAssignment: nextAssignment,
      rewardXpHint: 30,
      dailyGoalDone,
      dailyGoalTarget,
    };
  }

  const hasClassLessons = lessons.length > 0;
  const donePart1 = companion.rewardedTaskIds.some((id) => id.startsWith('review-p1-'));
  const donePart2 = companion.rewardedTaskIds.some((id) => id.startsWith('review-p2-'));

  if (hasClassLessons && !donePart1) {
    return {
      mood: streakInfo.atRiskToday ? 'reminding' : 'happy',
      headline: 'Chặng 4: Chính tả Part 1 (2 chữ đầu)',
      message: `Đã nắm từ vựng lớp rồi! Hãy nghe và gõ từ theo gợi ý 2 chữ cái đầu để nhận +25 XP cho ${name} nhé.`,
      ctaLabel: 'Làm Part 1 (+25 XP)',
      actionKind: 'review-part1',
      rewardXpHint: 25,
      dailyGoalDone,
      dailyGoalTarget,
    };
  }

  if (hasClassLessons && !donePart2) {
    return {
      mood: streakInfo.atRiskToday ? 'reminding' : 'happy',
      headline: 'Chặng về đích: Tổng ôn vận dụng Part 2',
      message: `Tổng ôn điền từ vào câu, trắc nghiệm và sắp xếp câu theo đúng bài học của lớp để tặng ${name} thêm +35 XP!`,
      ctaLabel: 'Làm Part 2 (+35 XP)',
      actionKind: 'review-part2',
      rewardXpHint: 35,
      dailyGoalDone,
      dailyGoalTarget,
    };
  }

  if (dailyGoalDone >= dailyGoalTarget) {
    return {
      mood: 'celebrating',
      headline: 'Xuất sắc! Hôm nay hoàn thành hết lộ trình!',
      message: `${name} no nê XP rồi! Cậu có thể chơi thêm Mini Game hoặc ôn thẻ từ để tích lũy kỷ lục mới.`,
      ctaLabel: 'Chơi Mini Game thưởng',
      actionKind: 'minigame',
      targetDeck: continueDeck,
      rewardXpHint: 15,
      dailyGoalDone,
      dailyGoalTarget,
    };
  }

  return {
    mood: streakInfo.activeToday ? 'happy' : 'sleepy',
    headline: streakInfo.activeToday
      ? 'Bài trên lớp đã xong hết rồi!'
      : `Đánh thức ${name} bằng 5 phút ôn từ nhé!`,
    message: continueDeck
      ? `Ôn nhanh bộ "${continueDeck.title}" để tăng chuỗi ${Math.max(1, streakInfo.displayStreak)} ngày và nhận thêm XP.`
      : 'Chọn một bộ từ bên dưới để khởi động và nuôi bạn đồng hành nhé!',
    ctaLabel: 'Khởi động nhanh ngay',
    actionKind: 'warmup-deck',
    targetDeck: continueDeck,
    rewardXpHint: 15,
    dailyGoalDone,
    dailyGoalTarget,
  };
}
