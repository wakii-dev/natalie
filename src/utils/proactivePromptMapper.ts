import type { ProactiveMessage } from './companionProactivity';
import type { AssistantNavTarget } from './petBridge';

export type MappedProactiveAction =
  | AssistantNavTarget
  | 'feed'
  | 'soothe'
  | 'speak-word'
  | 'hint-word';

export interface MappedProactivePrompt {
  text: string;
  englishPhrase?: string;
  primary?: {
    label: string;
    action: MappedProactiveAction;
  };
  secondary?: {
    label: string;
    action: MappedProactiveAction;
  };
}

export function mapProactiveMessageToPrompt(
  msg: ProactiveMessage,
  ctx: {
    duelDebtOwed: boolean;
    planInProgress: boolean;
    treats: number;
    pats: number;
  }
): MappedProactivePrompt {
  const base = {
    text: msg.text,
    englishPhrase: msg.englishPhrase,
  };

  switch (msg.trigger) {
    case 'welcome-back':
      if (ctx.duelDebtOwed) {
        return {
          ...base,
          primary: { label: 'Trả nợ ngay →', action: 'minigame' },
          secondary: { label: 'Buổi học 5 bước', action: 'tutor-session' },
        };
      }
      if (ctx.planInProgress) {
        return {
          ...base,
          primary: { label: 'Học tiếp buổi dở →', action: 'tutor-session' },
          secondary: { label: 'Bản tin hôm nay', action: 'daily-briefing' },
        };
      }
      return {
        ...base,
        primary: { label: 'Học ngay →', action: 'next-quest' },
        secondary: { label: 'Bản tin hôm nay', action: 'daily-briefing' },
      };

    case 'streak-save':
      return {
        ...base,
        primary: { label: 'Lưu chuỗi ngay →', action: 'streak-challenge' },
        secondary: { label: 'Làm bài lớp', action: 'next-quest' },
      };

    case 'srs-due':
      return {
        ...base,
        primary: { label: 'Ôn từ sắp quên →', action: 'srs-review' },
        secondary: { label: 'Luyện từ hay sai', action: 'error-drill' },
      };

    case 'care-nudge':
      return {
        ...base,
        primary:
          ctx.treats > 0
            ? { label: 'Cho ăn bánh', action: 'feed' }
            : ctx.pats > 0
            ? { label: 'Xoa đầu ngay', action: 'soothe' }
            : { label: 'Kiếm bánh sao', action: 'earn-treat-quest' },
        secondary:
          ctx.treats > 0 && ctx.pats > 0
            ? { label: 'Vuốt ve', action: 'soothe' }
            : { label: 'Đố từ (+XP)', action: 'pet-play' },
      };

    case 'leaderboard-nudge':
      return {
        ...base,
        primary: { label: 'Bứt phá (+XP) →', action: 'next-quest' },
        secondary: { label: 'Đố từ (+XP)', action: 'pet-play' },
      };

    case 'check-in':
      return {
        ...base,
        primary: { label: 'Đố nhanh 1 câu', action: 'mini-quiz-chat' },
        secondary: { label: 'Chọn tâm trạng', action: 'mood-check' },
      };

    default:
      return {
        ...base,
        primary: msg.suggestedAction
          ? { label: 'Mở ngay →', action: msg.suggestedAction }
          : undefined,
      };
  }
}
