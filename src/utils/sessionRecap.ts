import type { VocabItem } from '../data/flyersDecks';
import { getErrorDrillItems } from './companionErrorMemory';
import { shouldTriggerFeynman } from './companionTutor';
import type { AssistantNavTarget } from './petBridge';

export interface SessionRecapInput {
  title: string;
  score?: number;
  total?: number;
  vocabPool: VocabItem[];
  completedTutorSessions: number;
  srsDueCount: number;
}

export interface SessionRecapResult {
  headline: string;
  summaryVi: string;
  englishPhrase: string;
  weakWords: string[];
  primaryAction: AssistantNavTarget;
  primaryLabel: string;
  secondaryAction: AssistantNavTarget;
  secondaryLabel: string;
}

export function buildSessionRecap(input: SessionRecapInput): SessionRecapResult {
  const hasScore =
    typeof input.score === 'number' &&
    typeof input.total === 'number' &&
    input.total > 0;
  const pct = hasScore ? Math.round(((input.score || 0) / (input.total || 1)) * 100) : null;

  const drills = getErrorDrillItems(input.vocabPool, 3);
  const weakWords = drills.map((d) => d.item.en);
  const feynmanReady = shouldTriggerFeynman(input.completedTutorSessions);

  let headline = `Tổng kết: ${input.title}`;
  if (pct === 100) {
    headline = `Hoàn hảo 100% · ${input.title}`;
  } else if (pct !== null && pct >= 80) {
    headline = `Rất tốt (${pct}%) · ${input.title}`;
  }

  const scorePart = hasScore ? `Đạt ${input.score}/${input.total} (${pct}%). ` : '';
  const weakPart =
    weakWords.length > 0
      ? `Từ cần để mắt thêm: ${weakWords.join(', ')}. `
      : 'Không phát hiện lỗi lặp lại đáng ngại nào! ';
  const nextPart = feynmanReady
    ? 'Đến lượt cậu làm thầy/cô dạy lại Bubo (Feynman) rồi đó!'
    : input.srsDueCount >= 3
    ? `Còn ${input.srsDueCount} từ đến lịch SRS đang chờ.`
    : 'Thử 1 ván Mini Game hoặc hội thoại 3 lượt để nhớ sâu hơn nhé!';

  let primaryAction: AssistantNavTarget = 'next-quest';
  let primaryLabel = 'Học nhiệm vụ tiếp';
  let secondaryAction: AssistantNavTarget = 'roleplay-mini';
  let secondaryLabel = 'Hội thoại 3 lượt';

  if (feynmanReady) {
    primaryAction = 'feynman-teach';
    primaryLabel = 'Dạy lại cho Bubo';
  } else if (weakWords.length > 0 && (pct === null || pct < 90)) {
    primaryAction = 'error-drill';
    primaryLabel = 'Ôn ngay từ hay sai';
  } else if (input.srsDueCount >= 3) {
    primaryAction = 'srs-review';
    primaryLabel = `Ôn ${input.srsDueCount} từ SRS`;
  }

  if (primaryAction === 'error-drill' && input.srsDueCount > 0) {
    secondaryAction = 'srs-review';
    secondaryLabel = 'Ôn lịch SRS';
  }

  return {
    headline,
    summaryVi: `${scorePart}${weakPart}${nextPart}`.trim(),
    englishPhrase:
      pct !== null && pct >= 80
        ? 'Great progress! Keep up the good work!'
        : 'Every practice step makes you stronger!',
    weakWords,
    primaryAction,
    primaryLabel,
    secondaryAction,
    secondaryLabel,
  };
}
