// Engine chủ động của Bubo — Spec A: proactive triggers + focus gate + cooldowns.
// Thuần logic, không đụng DOM/TTS; VirtualAssistant3D wire ở Task 7.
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
  | 'care-nudge'
  | 'check-in'
  | 'streak-save'
  | 'game-comment';

export interface ProactiveMessage {
  trigger: ProactiveTrigger;
  kind: 'question' | 'info' | 'cheer' | 'comment';
  text: string;
  englishPhrase?: string;
  emote: Assistant3DEmote;
  action?: 'speak' | 'nav' | 'care';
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

export function defaultProactivitySnapshot(): ProactivitySnapshot {
  return {
    srsDueCount: 0,
    happiness: 80,
    satiety: 80,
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
    // storage đầy/hỏng — bỏ qua
  }
}

function minutesToMidnight(now: number): number {
  const d = new Date(now);
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  return Math.max(0, Math.round((next - now) / 60_000));
}

const TRIGGER_ORDER: ProactiveTrigger[] = [
  'welcome-back',
  'streak-save',
  'srs-due',
  'care-nudge',
  'check-in',
];

export interface ProactivityEngineOptions {
  getNow?: () => number;
}

export function createProactivityEngine(options: ProactivityEngineOptions = {}) {
  const getNow = options.getNow ?? (() => Date.now());
  const now0 = getNow();

  let lastActivityAt = now0;
  let hasFocus = false;
  let lastGlobalAt = 0;
  let firedTimestamps: number[] = [];
  let welcomePending = false;
  let srsDueFiredThisSession = false;
  let tickPresent = false; // đã có tick evaluateScheduled khi focus trước đó
  const lastFiredAt: Partial<Record<ProactiveTrigger, number>> = {};
  let snapshot: ProactivitySnapshot = defaultProactivitySnapshot();

  function buildWelcomeMessage(): ProactiveMessage {
    let text = 'Chào cậu quay lại nè! Hôm nay học gì ha?';
    if (snapshot.duelDebtOwed) {
      text = 'Còn nợ mình 1 trận đó, giờ trả nợ không?';
    } else if (snapshot.planInProgress) {
      text = `Buổi trước còn ${snapshot.remainingSteps} bước chưa xong đó, làm tiếp không?`;
    }
    return {
      trigger: 'welcome-back',
      kind: 'question',
      text,
      englishPhrase: 'Welcome back!',
      emote: 'wave',
      chips: ['Học thôi', 'Để sau'],
      priority: 1,
    };
  }

  function buildScheduledMessage(trigger: ProactiveTrigger): ProactiveMessage | null {
    switch (trigger) {
      case 'streak-save':
        return {
          trigger,
          kind: 'question',
          text: `Chuỗi ${snapshot.streak} ngày sứt mẻ rồi đó! Học 1 bài nhỏ lưu chuỗi nha?`,
          englishPhrase: 'Save your streak!',
          emote: 'cheer',
          suggestedAction: 'next-quest',
          chips: ['Lưu chuỗi', 'Để sau'],
          priority: 1,
        };
      case 'srs-due':
        return {
          trigger,
          kind: 'info',
          text: `Có ${snapshot.srsDueCount} từ sắp quên đó, ôn lẹ không là bay màu!`,
          englishPhrase: 'Time to review!',
          emote: 'think',
          suggestedAction: 'next-quest',
          chips: ['Ôn ngay', 'Để sau'],
          priority: 2,
        };
      case 'care-nudge':
        return {
          trigger,
          kind: 'question',
          text: 'Mình đói lả rồi đó, cho mình ăn gì đi cậu ơi!',
          englishPhrase: 'Feed me please!',
          emote: 'sad',
          action: 'care',
          suggestedAction: 'pet-play',
          chips: ['Cho ăn', 'Vuốt ve'],
          priority: 2,
        };
      case 'check-in':
        return {
          trigger,
          kind: 'question',
          text: 'Cậu đang làm gì vậy? Bobo ngồi cạnh nè!',
          englishPhrase: 'How is it going?',
          emote: 'talk',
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
    const gapOk = snapshot.minutesAway * 60_000 >= PROACTIVE_WELCOME_GAP_MS;
    return gapOk && !readDayGate(WELCOME_DAY_KEY, now);
  }

  function markFired(trigger: ProactiveTrigger, now: number): void {
    lastFiredAt[trigger] = now;
    lastGlobalAt = now;
    firedTimestamps.push(now);
    if (trigger === 'welcome-back') writeDayGate(WELCOME_DAY_KEY, now);
    if (trigger === 'streak-save') writeDayGate(STREAK_SAVE_DAY_KEY, now);
    if (trigger === 'srs-due') srsDueFiredThisSession = true;
    welcomePending = false;
  }

  function evaluateScheduled(now: number): ProactiveMessage | null {
    if (!passesVolumeCap(now)) return null;
    if (!passesGlobalCooldown(now)) return null;
    if (welcomeDataOk(now)) {
      if (hasFocus) return buildWelcomeMessage();
      welcomePending = true;
    }
    // Tick scheduler khi focus = tín hiệu hiện diện (user đang mở tab, app đang chạy) —
    // giữ gate 60s cho tick đầu tiên (chưa có tick nào), tick sau dựa heartbeat.
    const activeNow = hasFocus && (hasRecentActivity(now) || tickPresent);
    if (hasFocus) tickPresent = true;
    if (!activeNow) return null;
    for (const trigger of TRIGGER_ORDER) {
      if (trigger === 'welcome-back') continue;
      let ok = false;
      if (trigger === 'srs-due') {
        ok = snapshot.srsDueCount >= 5 && !srsDueFiredThisSession;
      } else if (trigger === 'care-nudge') {
        ok = snapshot.happiness < 25 || snapshot.satiety < 25;
      } else if (trigger === 'check-in') {
        ok =
          snapshot.minutesIdle >= 10 &&
          now - (lastFiredAt['check-in'] ?? 0) >= PROACTIVE_CHECKIN_COOLDOWN_MS &&
          !snapshot.chatPanelOpen;
      } else if (trigger === 'streak-save') {
        // Cửa sổ buổi tối: BASE test 20:00 còn 4h tới nửa đêm — spec chốt cửa sổ 5h cuối ngày.
        ok = !snapshot.studiedToday && minutesToMidnight(now) < 300 && !readDayGate(STREAK_SAVE_DAY_KEY, now);
      }
      if (!ok) continue;
      const perTriggerAt = lastFiredAt[trigger] ?? 0;
      const cooldownOk =
        trigger === 'srs-due' || trigger === 'streak-save' || now - perTriggerAt >= PROACTIVE_GLOBAL_COOLDOWN_MS;
      if (!cooldownOk) continue;
      if (trigger === 'care-nudge' && now - (lastFiredAt['care-nudge'] ?? 0) < PROACTIVE_CARE_NUDGE_COOLDOWN_MS) {
        continue;
      }
      const msg = buildScheduledMessage(trigger);
      if (msg) return msg;
    }
    return null;
  }

  function evaluateGameComment(outcome: 'win' | 'combo' | 'miss'): ProactiveMessage | null {
    const now = getNow();
    if (!hasFocus) return null; // event-driven — LIVE_ACTIVITY_EVENT nghĩa user đang chơi
    if (!passesVolumeCap(now)) return null;
    if (now - (lastFiredAt['game-comment'] ?? 0) < PROACTIVE_GAME_COMMENT_COOLDOWN_MS) return null;
    if (!passesGlobalCooldown(now)) return null;
    const text =
      outcome === 'win'
        ? 'Đỉnh đó! Cậu làm mình nể quá trời'
        : outcome === 'combo'
          ? 'Combo xịn quá! Tiếp nào'
          : 'Ai nha, từ đó khó ghê ha? Mình đọc lại cho nè';
    return {
      trigger: 'game-comment',
      kind: 'comment',
      text,
      emote: outcome === 'miss' ? 'sad' : outcome === 'combo' ? 'celebrate' : 'cheer',
      priority: 3,
    };
  }

  function pendingFocusMessage(): ProactiveMessage | null {
    if (!welcomePending) return null;
    welcomePending = false;
    return buildWelcomeMessage();
  }

  return {
    noteActivity(now: number): void {
      lastActivityAt = now;
    },
    setFocus(focused: boolean, now: number): void {
      hasFocus = focused;
      if (focused) lastActivityAt = now;
    },
    setChatPanelOpen(open: boolean): void {
      snapshot = { ...snapshot, chatPanelOpen: open };
    },
    setSnapshot(partial: Partial<ProactivitySnapshot>): void {
      snapshot = { ...snapshot, ...partial };
    },
    evaluateScheduled,
    evaluateGameComment,
    markFired,
    pendingFocusMessage,
  };
}

export type ProactivityEngine = ReturnType<typeof createProactivityEngine>;
