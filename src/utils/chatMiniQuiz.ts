import type { VocabItem } from '../data/flyersDecks';

export interface ChatInlineQuiz {
  prompt: string;
  targetEn: string;
  targetVi: string;
  options: Array<{ id: string; label: string; isCorrect: boolean }>;
  selectedOptionId?: string;
}

export function buildChatMiniQuiz(params: {
  targetItem?: VocabItem | null;
  pool: VocabItem[];
}): ChatInlineQuiz | null {
  const validPool = params.pool.filter((item) => item.en.trim() && item.vi.trim());
  const target =
    params.targetItem && params.targetItem.en.trim() && params.targetItem.vi.trim()
      ? params.targetItem
      : validPool.length > 0
      ? validPool[Math.floor(Math.random() * validPool.length)]
      : null;

  if (!target) return null;

  const distractors = validPool
    .filter(
      (item) =>
        item.en.trim().toLowerCase() !== target.en.trim().toLowerCase() &&
        item.vi.trim().toLowerCase() !== target.vi.trim().toLowerCase()
    )
    .slice()
    .sort(() => Math.random() - 0.5)
    .slice(0, 2);

  if (distractors.length < 2) {
    return null;
  }

  const options = [
    { id: `opt-correct-${target.id}`, label: target.vi.trim(), isCorrect: true },
    ...distractors.map((d, idx) => ({
      id: `opt-dist-${idx}-${d.id}`,
      label: d.vi.trim(),
      isCorrect: false,
    })),
  ].sort(() => Math.random() - 0.5);

  return {
    prompt: `Đố nhanh: "${target.en}" nghĩa là gì?`,
    targetEn: target.en.trim(),
    targetVi: target.vi.trim(),
    options,
  };
}
