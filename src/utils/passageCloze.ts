export interface ClozeSegment {
  type: 'text' | 'blank';
  value: string;
  index?: number;
  answer?: string;
}

/**
 * Parses bracketed cloze passages such as:
 * "Alex: No, actually I'm (1) [preparing] for a presentation."
 */
export function parseClozeLine(line: string): ClozeSegment[] {
  const regex = /(?:\(\d+\)\s*)?\[([^\]]+)\]/g;
  const parts: ClozeSegment[] = [];
  let lastIdx = 0;
  let blankIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      parts.push({ type: 'text', value: line.slice(lastIdx, match.index) });
    }
    blankIdx += 1;
    parts.push({
      type: 'blank',
      value: match[1].trim(),
      answer: match[1].trim(),
      index: blankIdx,
    });
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < line.length) {
    parts.push({ type: 'text', value: line.slice(lastIdx) });
  }
  return parts;
}

export function normalizeEnglishAnswer(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:'"“”’‘()]/g, '')
    .replace(/\s+/g, ' ');
}

export function checkClozeAnswer(input: string, expected: string): boolean {
  return normalizeEnglishAnswer(input) === normalizeEnglishAnswer(expected);
}

/**
 * Splits a sentence into clean word tokens for Sentence Scramble drills.
 */
export function tokenizeSentence(sentence: string): string[] {
  return sentence
    .trim()
    .replace(/[.!?]+$/g, '')
    .split(/\s+/)
    .filter(Boolean);
}

export interface RewriteErrorSpan {
  start: number;
  end: number;
  category: string;
  detail: string;
}

export interface OfflineRewriteFeedback {
  sentence?: string;
  layer1_validation: string;
  layer2_errors: Array<{ category: string; detail: string }>;
  error_spans?: RewriteErrorSpan[];
  layer3_natural_rewrite: string;
  recurring_error_category: string | null;
}

/**
 * Deterministic 3-layer Rewrite Grader used as instant fallback when no LLM secret is attached.
 */
export function evaluateRewriteOffline(
  sentence: string,
  targetCollocation: string
): OfflineRewriteFeedback {
  const trimmed = sentence.trim();
  const words = trimmed.split(/\s+/).filter(Boolean);
  const errors: Array<{ category: string; detail: string }> = [];
  const spans: RewriteErrorSpan[] = [];

  if (trimmed.length > 0 && !/^[A-Z]/.test(trimmed)) {
    const detail = 'Nên viết hoa chữ cái đầu câu.';
    errors.push({ category: 'Chính tả', detail });
    spans.push({ start: 0, end: 1, category: 'Chính tả', detail });
  }
  if (trimmed.length > 0 && !/[.!?]$/.test(trimmed)) {
    const detail = 'Nên thêm dấu chấm (.) hoặc dấu chấm than (!) ở cuối câu.';
    errors.push({ category: 'Chính tả', detail });
    const start = Math.max(0, trimmed.length - 1);
    spans.push({ start, end: trimmed.length, category: 'Chính tả', detail });
  }

  const prepMatch = /\bgood\s+at\s+(?:make|do|learn|speak|work|motivate|write)\b/i.exec(trimmed);
  if (prepMatch) {
    const detail = 'Sau giới từ "at" cần dùng động từ dạng V-ing (ví dụ: good at motivating).';
    errors.push({ category: 'Giới từ', detail });
    spans.push({
      start: prepMatch.index,
      end: prepMatch.index + prepMatch[0].length,
      category: 'Giới từ',
      detail,
    });
  }

  const wantBeMatch = /\bi\s+want\s+be\b/i.exec(trimmed);
  if (wantBeMatch) {
    const detail = 'Thiếu "to" giữa "want" và động từ nguyên mẫu (want to be).';
    errors.push({ category: 'Ngữ pháp', detail });
    spans.push({
      start: wantBeMatch.index,
      end: wantBeMatch.index + wantBeMatch[0].length,
      category: 'Ngữ pháp',
      detail,
    });
  }

  const pastTimeMatch = /\bat\s+(?:twenty|ten|quarter)\s+for\s+\w+/i.exec(trimmed);
  if (pastTimeMatch) {
    const detail = 'Với cách nói giờ còn thiếu, dùng giới từ "to" thay vì "for" (ví dụ: twenty to two).';
    errors.push({ category: 'Giới từ', detail });
    spans.push({
      start: pastTimeMatch.index,
      end: pastTimeMatch.index + pastTimeMatch[0].length,
      category: 'Giới từ',
      detail,
    });
  }

  const lower = trimmed.toLowerCase();
  const targets = targetCollocation
    .split('/')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  const usedTarget = targets.some((t) => lower.includes(t));

  if (!usedTarget && targets.length > 0) {
    errors.push({
      category: 'Collocation',
      detail: `Thử lồng ghép cụm từ mục tiêu (${targets[0]}) vào câu của riêng bạn nhé.`,
    });
  }

  const hasEnoughLength = words.length >= 5;
  const primaryCategory = errors[0]?.category || null;
  const isTimeLesson = targets.some((t) => t.includes('twenty to') || t.includes('quarter after'));

  return {
    sentence: trimmed,
    layer1_validation: hasEnoughLength
      ? `Câu của bạn dài ${words.length} từ và thể hiện rõ ý cá nhân${usedTarget ? ' kèm đúng cụm từ mục tiêu' : ''}.`
      : 'Bạn đã bắt đầu viết câu đúng hướng! Thử mở rộng thêm 1–2 chi tiết nhỏ nữa nhé.',
    layer2_errors: errors.slice(0, 3),
    error_spans: spans.sort((a, b) => a.start - b.start),
    layer3_natural_rewrite: isTimeLesson
      ? 'My English class starts at twenty to two, so I usually arrive at quarter after one.'
      : usedTarget
      ? 'My short-term goal is to improve my English speaking so I can feel confident in meetings.'
      : 'My short-term goal is to get an entry-level job where I can learn from a supportive team.',
    recurring_error_category: primaryCategory,
  };
}
