// Memory 2.0 — nhớ KIỂU LỖI của học trò: nhầm từ gần giống / quên nghĩa.
// Lưu localStorage, feed vào chat context + proactive prompt. Không đụng SM-2 (vocabSrs.ts).
import type { VocabItem } from '../data/flyersDecks';

export const ERROR_PATTERN_MEMORY_KEY = 'flyers_companion_error_patterns_v1';

const WORD_CAP = 30;
const CONFUSION_CAP_PER_WORD = 3;
const MENTION_THRESHOLD = 2; // dưới ngưỡng = nhiễu, chưa nêu trong context
const CONTEXT_LINE_MAX = 60;

export interface ErrorPatternEntry {
  wordKey: string;
  missCount: number;
  lastMissAt: number;
  confusions: Record<string, number>; // pickedAnswer (đã normalize) → số lần
  blankCount: number; // quên nghĩa — trả lời trống
}

export interface ErrorPatternMemory {
  version: 1;
  entries: Record<string, ErrorPatternEntry>;
  updatedAt: number;
}

export function defaultErrorPatternMemory(): ErrorPatternMemory {
  return { version: 1, entries: {}, updatedAt: 0 };
}

function isValidMemory(value: unknown): value is ErrorPatternMemory {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<ErrorPatternMemory>;
  return v.version === 1 && !!v.entries && typeof v.entries === 'object';
}

export function readErrorPatternMemory(): ErrorPatternMemory {
  try {
    const raw = localStorage.getItem(ERROR_PATTERN_MEMORY_KEY);
    if (!raw) return defaultErrorPatternMemory();
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidMemory(parsed)) return defaultErrorPatternMemory();
    return parsed;
  } catch {
    return defaultErrorPatternMemory();
  }
}

function normalizeAnswer(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

function writeMemory(memory: ErrorPatternMemory): void {
  try {
    localStorage.setItem(ERROR_PATTERN_MEMORY_KEY, JSON.stringify(memory));
  } catch {
    // storage đầy/hỏng — bỏ qua, không crash
  }
}

export function recordErrorMiss(wordKey: string, pickedAnswer?: string): void {
  const key = normalizeAnswer(wordKey);
  if (!key) return;
  const memory = readErrorPatternMemory();
  const prev = memory.entries[key] ?? { wordKey: key, missCount: 0, lastMissAt: 0, confusions: {}, blankCount: 0 };
  const next: ErrorPatternEntry = {
    ...prev,
    missCount: prev.missCount + 1,
    lastMissAt: Date.now(),
  };
  const picked = pickedAnswer ? normalizeAnswer(pickedAnswer) : '';
  if (picked) {
    next.confusions = { ...prev.confusions, [picked]: (prev.confusions[picked] ?? 0) + 1 };
    const ranked = Object.entries(next.confusions).sort((a, b) => b[1] - a[1]);
    next.confusions = Object.fromEntries(ranked.slice(0, CONFUSION_CAP_PER_WORD));
  } else {
    next.blankCount = prev.blankCount + 1;
  }
  const entries = { ...memory.entries, [key]: next };
  // Tràn 30 từ: đuổi entry cũ nhất theo lastMissAt
  const keys = Object.keys(entries);
  if (keys.length > WORD_CAP) {
    const ranked = keys
      .map((k) => entries[k])
      .sort((a, b) => a.lastMissAt - b.lastMissAt || a.missCount - b.missCount);
    for (const drop of ranked.slice(0, keys.length - WORD_CAP)) {
      delete entries[drop.wordKey];
    }
  }
  writeMemory({ version: 1, entries, updatedAt: Date.now() });
}

function mentionLine(entry: ErrorPatternEntry): string[] {
  const lines: string[] = [];
  const ranked = Object.entries(entry.confusions).sort((a, b) => b[1] - a[1]);
  for (const [picked, count] of ranked) {
    if (count >= MENTION_THRESHOLD) {
      lines.push(`${entry.wordKey}: hay nhầm với ${picked} (${count} lần)`.slice(0, CONTEXT_LINE_MAX));
    }
  }
  if (entry.blankCount >= MENTION_THRESHOLD) {
    lines.push(`${entry.wordKey}: hay quên nghĩa (${entry.blankCount} lần)`.slice(0, CONTEXT_LINE_MAX));
  }
  return lines;
}

// Dòng context cho LLM, sắp theo missCount giảm dần.
export function buildErrorPatternContext(limit = 10): string[] {
  const memory = readErrorPatternMemory();
  const ranked = Object.values(memory.entries)
    .sort((a, b) => b.missCount - a.missCount || b.lastMissAt - a.lastMissAt)
    .slice(0, limit);
  return ranked.flatMap(mentionLine);
}

export interface ErrorPatternBoost { wordKey: string; missCount: number }

// Từ hay sai nhất (missCount ≥ ngưỡng nêu, miss trong 14 ngày) — caller dùng làm patternBoost cho plan.
export function topErrorPatternBoosts(cap = 3, now: number = Date.now()): ErrorPatternBoost[] {
  const memory = readErrorPatternMemory();
  return Object.values(memory.entries)
    .filter(
      (entry) =>
        entry.missCount >= MENTION_THRESHOLD && now - entry.lastMissAt <= 14 * 86_400_000
    )
    .sort((a, b) => b.missCount - a.missCount || b.lastMissAt - a.lastMissAt)
    .slice(0, cap)
    .map((entry) => ({ wordKey: entry.wordKey, missCount: entry.missCount }));
}

export interface ErrorDrillCandidate {
  item: VocabItem;
  missCount: number;
  blankCount: number;
  topConfusion?: string;
}

export function getErrorDrillItems(candidates: VocabItem[], limit = 12): ErrorDrillCandidate[] {
  if (candidates.length === 0 || limit <= 0) return [];
  const memory = readErrorPatternMemory();
  const byKey = new Map<string, VocabItem>();
  for (const item of candidates) {
    const key = normalizeAnswer(item.en);
    if (key && !byKey.has(key)) {
      byKey.set(key, item);
    }
  }

  const rankedEntries = Object.values(memory.entries)
    .filter((entry) => entry.missCount > 0 && byKey.has(entry.wordKey))
    .sort((a, b) => b.missCount - a.missCount || b.lastMissAt - a.lastMissAt)
    .slice(0, limit);

  return rankedEntries.map((entry) => {
    const topConfusion = Object.entries(entry.confusions).sort((a, b) => b[1] - a[1])[0]?.[0];
    return {
      item: byKey.get(entry.wordKey)!,
      missCount: entry.missCount,
      blankCount: entry.blankCount,
      topConfusion,
    };
  });
}
