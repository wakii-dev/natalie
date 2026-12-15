import type { VocabItem } from '../data/flyersDecks';
import { getErrorDrillItems } from './companionErrorMemory';

export interface FeynmanPromptTarget {
  en: string;
  vi: string;
  example?: string;
}

export interface FeynmanSessionState {
  target: FeynmanPromptTarget;
  attempts: number;
  completed: boolean;
  lastFeedback?: string;
}

export interface FeynmanEvaluationResult {
  passed: boolean;
  score: number;
  feedbackVi: string;
  englishPhrase: string;
  xpReward: number;
}

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function pickFeynmanTarget(params: {
  currentItem?: VocabItem | null;
  pool: VocabItem[];
}): FeynmanPromptTarget | null {
  if (params.currentItem?.en && params.currentItem?.vi) {
    return {
      en: params.currentItem.en,
      vi: params.currentItem.vi,
      example: params.currentItem.example,
    };
  }
  const drills = getErrorDrillItems(params.pool, 3);
  if (drills.length > 0) {
    const picked = drills[0].item;
    return { en: picked.en, vi: picked.vi, example: picked.example };
  }
  const valid = params.pool.filter((i) => i.en.trim() && i.vi.trim());
  if (valid.length === 0) return null;
  const fallback = valid[Math.floor(Math.random() * valid.length)];
  return { en: fallback.en, vi: fallback.vi, example: fallback.example };
}

export function evaluateFeynmanExplanation(input: {
  explanation: string;
  target: FeynmanPromptTarget;
}): FeynmanEvaluationResult {
  const raw = input.explanation.trim();
  const normExp = normalizeText(raw);
  const normEn = normalizeText(input.target.en);
  const normVi = normalizeText(input.target.vi);

  const viTokens = normVi
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  const expTokens = new Set(normExp.split(/\s+/).filter(Boolean));

  const viHits = viTokens.filter((t) => expTokens.has(t)).length;
  const viCoverage = viTokens.length > 0 ? viHits / viTokens.length : 0;
  const mentionsEnglish = normEn.length > 0 && normExp.includes(normEn);
  const hasSentenceEffort = expTokens.size >= 3;

  let score = 0;
  if (viCoverage >= 0.5) score += 55;
  else if (viHits >= 1) score += 35;
  if (mentionsEnglish) score += 25;
  if (hasSentenceEffort) score += 20;
  score = Math.min(100, score);

  if (score >= 60) {
    return {
      passed: true,
      score,
      xpReward: 15,
      englishPhrase: input.target.example || `I can explain "${input.target.en}" clearly!`,
      feedbackVi: `Giảng hay quá! Cậu giải thích từ "${input.target.en}" (${input.target.vi}) rất dễ hiểu. Thầy/cô nhí nhận +15 XP & +1 Bánh sao nhé!`,
    };
  }

  return {
    passed: false,
    score,
    xpReward: 0,
    englishPhrase: input.target.en,
    feedbackVi: `Gần hiểu rồi đó! Cậu thử nói thêm nghĩa "${input.target.vi}" hoặc đặt 1 ví dụ ngắn bằng tiếng Anh với "${input.target.en}" giúp mình nha!`,
  };
}
