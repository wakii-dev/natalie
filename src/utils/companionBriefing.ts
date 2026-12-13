import { CompanionGuidance, getEffectiveStreakInfo, getLocalDateKey } from './companion';
import { CompanionMemory, resolveNickname } from './companionMemory';
import type { CloudCompanionState } from './firestoreSync';

const BRIEFING_SPOKEN_PREFIX = 'flyers_briefing_spoken_v1_';

export interface CompanionBriefing {
  headline: string;
  line: string;
  spokenLine: string;
}

export function buildBriefing(params: {
  companion: CloudCompanionState;
  guidance: CompanionGuidance;
  memory: CompanionMemory;
  user?: { displayName?: string | null; email?: string | null } | null;
}): CompanionBriefing {
  const { companion, guidance, memory, user } = params;
  const buddyName = companion.companionName || 'Bubo';
  const learnerName = resolveNickname(memory, user);
  const streakInfo = getEffectiveStreakInfo(companion);
  const dueCount = guidance.srsSummary?.dueCount || 0;

  if (guidance.actionKind === 'signin') {
    return {
      headline: `Chào ${learnerName}!`,
      line: `Mình là ${buddyName}. Đăng nhập Google để lưu chuỗi ngày và mở lộ trình lớp học nhé!`,
      spokenLine: `Hello ${learnerName}! Sign in to start learning with ${buddyName}.`,
    };
  }

  if (guidance.actionKind === 'focus-join') {
    return {
      headline: `Chào ${learnerName}!`,
      line: `Nhập mã lớp cô giáo gửi để ${buddyName} mở đúng bài học và trò chơi của lớp mình nhé!`,
      spokenLine: `Welcome ${learnerName}! Enter your class code to unlock today's lessons.`,
    };
  }

  if (guidance.urgentNote) {
    return {
      headline: `${buddyName} nhắc ${learnerName}`,
      line: `${guidance.urgentNote}: ${guidance.headline}. Làm ngay để giữ tiến độ lớp (+${guidance.rewardXpHint} XP)!`,
      spokenLine: `Hi ${learnerName}! You have an urgent task today.`,
    };
  }

  if (dueCount >= 4) {
    return {
      headline: `Chào ${learnerName}!`,
      line: `Có ${dueCount} từ sắp quên cần ôn hôm nay. Cùng ${buddyName} ôn nhanh 2 phút nhé!`,
      spokenLine: `Hi ${learnerName}! You have ${dueCount} words ready to review.`,
    };
  }

  if (streakInfo.atRiskToday && streakInfo.displayStreak > 0) {
    return {
      headline: `Chào ${learnerName}!`,
      line: `Chuỗi ${streakInfo.displayStreak} ngày đang chờ bạn giữ lửa! Hoàn thành nhiệm vụ hôm nay nhé.`,
      spokenLine: `Hi ${learnerName}! Let's keep your ${streakInfo.displayStreak} day streak alive.`,
    };
  }

  const prefHint =
    memory.preferences.length > 0 ? ` (${memory.preferences[0]})` : '';
  return {
    headline: `Chào ${learnerName}!`,
    line: `Hôm nay ${buddyName} gợi ý: ${guidance.headline}${prefHint}.`,
    spokenLine: `Hi ${learnerName}! Ready for today's Flyers practice?`,
  };
}

export function shouldSpeakBriefing(uid?: string | null, todayKey: string = getLocalDateKey()): boolean {
  try {
    const key = `${BRIEFING_SPOKEN_PREFIX}${uid || 'guest'}`;
    return globalThis.localStorage?.getItem(key) !== todayKey;
  } catch {
    return false;
  }
}

export function markBriefingSpoken(uid?: string | null, todayKey: string = getLocalDateKey()): void {
  try {
    const key = `${BRIEFING_SPOKEN_PREFIX}${uid || 'guest'}`;
    globalThis.localStorage?.setItem(key, todayKey);
  } catch {
    // Ignore storage quota errors
  }
}
