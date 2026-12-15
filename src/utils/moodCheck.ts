import type { Assistant3DEmote } from '../three/companionBuilder';
import type { AssistantNavTarget } from './petBridge';

export type MoodPresetId = 'energetic' | 'normal' | 'tired' | 'stressed';

export interface MoodPresetOption {
  id: MoodPresetId;
  label: string;
  shortDesc: string;
  replyVi: string;
  englishPhrase: string;
  emote: Assistant3DEmote;
  recommendedAction: AssistantNavTarget;
  recommendedLabel: string;
  secondaryAction: AssistantNavTarget;
  secondaryLabel: string;
}

export const MOOD_CHECK_STORAGE_KEY = 'flyers_learner_mood_v1';

export const MOOD_PRESETS: MoodPresetOption[] = [
  {
    id: 'energetic',
    label: 'Sung sức',
    shortDesc: 'Sẵn sàng bứt phá',
    replyVi: 'Tuyệt vời! Năng lượng tràn đầy thì vào thử thách chuỗi 5 câu đúng hoặc Đua 60s nhé!',
    englishPhrase: 'Let us crush our goals today!',
    emote: 'cheer',
    recommendedAction: 'streak-challenge',
    recommendedLabel: 'Thử thách chuỗi 5 đúng',
    secondaryAction: 'game-blitz',
    secondaryLabel: 'Chơi Đua 60s',
  },
  {
    id: 'normal',
    label: 'Bình thường',
    shortDesc: 'Học đều từng bước',
    replyVi: 'Nhịp độ rất ổn định! Mình cùng mở buổi học 5 bước hoặc nhiệm vụ lớp hôm nay nhé.',
    englishPhrase: 'Steady steps bring great results!',
    emote: 'wave',
    recommendedAction: 'next-quest',
    recommendedLabel: 'Làm nhiệm vụ tiếp theo',
    secondaryAction: 'tutor-session',
    secondaryLabel: 'Buổi học 5 bước',
  },
  {
    id: 'tired',
    label: 'Hơi mệt',
    shortDesc: 'Cần học nhẹ nhàng',
    replyVi: 'Thương quá! Mình nghỉ giải lao 10 giây hoặc lật thẻ ghi nhớ nhẹ nhàng thôi, không cần vội nhé.',
    englishPhrase: 'Take it easy, one word at a time.',
    emote: 'cuddle',
    recommendedAction: 'break-celebration',
    recommendedLabel: 'Giải lao 10 giây',
    secondaryAction: 'flashcards',
    secondaryLabel: 'Lật thẻ nhẹ nhàng',
  },
  {
    id: 'stressed',
    label: 'Hơi rối',
    shortDesc: 'Từ khó / sợ sai',
    replyVi: 'Đừng lo! Ai mới học cũng có lúc vấp mà. Mình làm 1 câu đố siêu dễ hoặc chơi Lật Thẻ thư giãn nhé!',
    englishPhrase: 'Mistakes help your brain grow!',
    emote: 'nod',
    recommendedAction: 'mini-quiz-chat',
    recommendedLabel: 'Đố nhanh 1 câu dễ',
    secondaryAction: 'game-memory',
    secondaryLabel: 'Chơi Lật Thẻ',
  },
];

export function getMoodPreset(id: MoodPresetId): MoodPresetOption {
  return MOOD_PRESETS.find((m) => m.id === id) || MOOD_PRESETS[1];
}

export function readTodayLearnerMood(now = new Date()): MoodPresetId | null {
  try {
    const raw = globalThis.localStorage?.getItem(MOOD_CHECK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { id?: unknown; date?: unknown };
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    if (parsed.date !== today) return null;
    if (
      parsed.id === 'energetic' ||
      parsed.id === 'normal' ||
      parsed.id === 'tired' ||
      parsed.id === 'stressed'
    ) {
      return parsed.id;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeTodayLearnerMood(id: MoodPresetId, now = new Date()): void {
  try {
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    globalThis.localStorage?.setItem(
      MOOD_CHECK_STORAGE_KEY,
      JSON.stringify({ id, date: today, updatedAt: now.getTime() })
    );
  } catch {
    // ignore storage errors
  }
}
