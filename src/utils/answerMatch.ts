export { speakEnglish } from './speech';

export function normalizeReviewText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ');
}

/**
 * Checks a Part 1 prefix dictation answer.
 * Accepts either ONLY the remaining letters after the 2-letter prefix
 * (e.g., typing "ught" after "ca") OR the full word ("caught").
 */
export function checkDictationAnswer(
  item: { prefix: string; answer: string; acceptAnswers?: string[] },
  rawInput: string
): boolean {
  const cleaned = normalizeReviewText(rawInput);
  if (!cleaned) return false;

  const candidates = [item.answer, ...(item.acceptAnswers ?? [])].map(normalizeReviewText);
  const prefixNorm = normalizeReviewText(item.prefix);

  for (const target of candidates) {
    if (cleaned === target) return true;
    if (target.startsWith(prefixNorm)) {
      const expectedSuffix = target.slice(prefixNorm.length);
      if (cleaned === expectedSuffix) return true;
      if ((prefixNorm + cleaned).replace(/\s+/g, ' ') === target) return true;
    }
  }
  return false;
}

export function checkSimpleAnswer(
  rawInput: string,
  expected: string,
  acceptAnswers?: string[]
): boolean {
  const cleaned = normalizeReviewText(rawInput).replace(/[.?!]+$/, '');
  if (!cleaned) return false;

  const candidates = [expected, ...(acceptAnswers ?? [])].map((s) =>
    normalizeReviewText(s).replace(/[.?!]+$/, '')
  );
  return candidates.includes(cleaned);
}

/**
 * Derives a clean 2-letter prefix for any VocabItem (used when Prefix Hint mode is active in TypingQuiz).
 */
export function deriveTwoLetterPrefix(word: string): { prefix: string; suffix: string } {
  const trimmed = word.trim();
  if (!trimmed) return { prefix: '', suffix: '' };
  if (trimmed.length <= 2) {
    return { prefix: trimmed.slice(0, 1), suffix: trimmed.slice(1) };
  }
  return {
    prefix: trimmed.slice(0, 2),
    suffix: trimmed.slice(2),
  };
}
