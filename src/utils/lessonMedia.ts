import type { VocabItem } from '../data/flyersDecks';
import type { WorksheetQuestion, WorksheetQuestionType } from './firestoreSync';

export interface LessonSourceRef {
  title: string;
  url: string;
  kind: 'web' | 'image' | 'audio' | 'video';
}

export interface GeneratedLessonBundle {
  unitLabel: string;
  title: string;
  summary: string;
  content: string;
  grammarTopicId?: string;
  vocabItems: VocabItem[];
  worksheetTitle?: string;
  worksheetInstructions?: string;
  worksheetQuestions?: WorksheetQuestion[];
  sources: LessonSourceRef[];
}

export type ParsedMediaBlock =
  | { kind: 'image'; alt: string; url: string }
  | { kind: 'audio'; label: string; url: string }
  | { kind: 'video'; title: string; url: string; youtubeId: string };

const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtube-nocookie.com',
  'youtube-nocookie.com',
]);

const PRIVATE_HOSTNAME_PATTERNS: RegExp[] = [
  /^localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /\.localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^\[?::1\]?$/,
  /^\[?fe80:/i,
  /^\[?fc00:/i,
  /^\[?fd[0-9a-f]{2}:/i,
];

export function isPrivateOrReservedHost(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase();
  if (!clean) return true;
  return PRIVATE_HOSTNAME_PATTERNS.some((re) => re.test(clean));
}

export function isSafeExternalHttpUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    if (parsed.username || parsed.password) {
      return false;
    }
    if (isPrivateOrReservedHost(parsed.hostname)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function extractYouTubeVideoId(rawUrl: string): string | null {
  if (!isSafeExternalHttpUrl(rawUrl)) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_YOUTUBE_HOSTS.has(host)) return null;

    let candidate = '';
    if (host === 'youtu.be') {
      candidate = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
    } else if (parsed.pathname.startsWith('/embed/')) {
      candidate = parsed.pathname.slice('/embed/'.length).split('/')[0] || '';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      candidate = parsed.pathname.slice('/shorts/'.length).split('/')[0] || '';
    } else if (parsed.pathname === '/watch') {
      candidate = parsed.searchParams.get('v') || '';
    }

    return /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function buildSafeYouTubeEmbedUrl(videoId: string): string {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return '';
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;
}

export function parseLessonMediaLine(line: string): ParsedMediaBlock | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  // ![alt](url)
  const imgMatch = trimmed.match(/^!\[([^\]]{0,200})\]\(([^\s]+)\)$/);
  if (imgMatch) {
    const alt = imgMatch[1].trim() || 'Minh họa bài học';
    const url = imgMatch[2].trim();
    if (!isSafeExternalHttpUrl(url)) return null;
    return { kind: 'image', alt, url };
  }

  // [audio:label](url)
  const audioMatch = trimmed.match(/^\[audio:([^\]]{0,160})\]\(([^\s]+)\)$/i);
  if (audioMatch) {
    const label = audioMatch[1].trim() || 'Nghe đoạn audio';
    const url = audioMatch[2].trim();
    if (!isSafeExternalHttpUrl(url)) return null;
    return { kind: 'audio', label, url };
  }

  // [video:title](youtubeUrl)
  const videoMatch = trimmed.match(/^\[video:([^\]]{0,160})\]\(([^\s]+)\)$/i);
  if (videoMatch) {
    const title = videoMatch[1].trim() || 'Video bài học';
    const url = videoMatch[2].trim();
    const youtubeId = extractYouTubeVideoId(url);
    if (!youtubeId) return null;
    return { kind: 'video', title, url, youtubeId };
  }

  return null;
}

function clampText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

/**
 * Strips any Markdown media embeds whose URLs fail safety validation,
 * preventing javascript:, data:, or loopback/internal URLs from reaching Firestore/UI.
 */
export function sanitizeLessonMarkdownContent(rawContent: string): string {
  const lines = rawContent.replace(/\r\n/g, '\n').split('\n');
  const cleanedLines = lines.map((line) => {
    const trimmed = line.trim();
    if (/^!\[[^\]]*\]\(.+\)$/.test(trimmed)) {
      return parseLessonMediaLine(trimmed) ? trimmed : '';
    }
    if (/^\[(audio|video):[^\]]*\]\(.+\)$/i.test(trimmed)) {
      return parseLessonMediaLine(trimmed) ? trimmed : '';
    }
    return line;
  });

  return cleanedLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 12000);
}

export function extractJsonObjectFromAgentOutput(rawText: string): Record<string, unknown> {
  const text = rawText.trim();
  if (!text) {
    throw new Error('Agent trả về kết quả rỗng.');
  }

  const tryParseObj = (candidate: string): Record<string, unknown> | null => {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
    return null;
  };

  // 1. Direct parse
  const direct = tryParseObj(text);
  if (direct) return direct;

  // 2. Last fenced json block
  const fenceMatches = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
  for (let i = fenceMatches.length - 1; i >= 0; i -= 1) {
    const parsed = tryParseObj(fenceMatches[i][1].trim());
    if (parsed) return parsed;
  }

  // 3. Balanced outermost JSON object scan (from first '{' or last valid '{...}')
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const slice = text.slice(firstBrace, lastBrace + 1);
    const parsed = tryParseObj(slice);
    if (parsed) return parsed;
  }

  throw new Error('Không phân tích được JSON bài học hợp lệ từ Claude Code.');
}

function normalizeVocabItems(rawItems: unknown): VocabItem[] {
  if (!Array.isArray(rawItems)) return [];
  const seenEn = new Set<string>();
  const out: VocabItem[] = [];

  for (let i = 0; i < rawItems.length && out.length < 100; i += 1) {
    const item = rawItems[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const en = clampText(obj.en, 120);
    const vi = clampText(obj.vi, 160);
    if (!en || !vi) continue;

    const dedupeKey = en.toLowerCase();
    if (seenEn.has(dedupeKey)) continue;
    seenEn.add(dedupeKey);

    const pos = clampText(obj.pos, 32);
    const ipa = clampText(obj.ipa, 80);
    const example = clampText(obj.example, 240);
    const exampleVi = clampText(obj.exampleVi, 240);
    const imageCandidate = clampText(obj.image, 500);
    const safeImage = imageCandidate && isSafeExternalHttpUrl(imageCandidate) ? imageCandidate : '';

    const acceptedEn = Array.isArray(obj.acceptedEn)
      ? obj.acceptedEn
          .map((alt) => clampText(alt, 120))
          .filter(Boolean)
          .slice(0, 6)
      : undefined;

    out.push({
      id: clampText(obj.id, 64) || `ai-v-${out.length + 1}`,
      en,
      vi,
      ...(pos ? { pos } : {}),
      ...(ipa ? { ipa } : {}),
      ...(example ? { example } : {}),
      ...(exampleVi ? { exampleVi } : {}),
      ...(acceptedEn && acceptedEn.length > 0 ? { acceptedEn } : {}),
      ...(safeImage ? { image: safeImage } : {}),
    });
  }

  return out;
}

function normalizeWorksheetQuestions(rawQuestions: unknown): WorksheetQuestion[] {
  if (!Array.isArray(rawQuestions)) return [];
  const out: WorksheetQuestion[] = [];

  for (let i = 0; i < rawQuestions.length && out.length < 50; i += 1) {
    const item = rawQuestions[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const qType: WorksheetQuestionType =
      obj.type === 'fill' || obj.type === 'sentence' ? obj.type : 'mcq';
    const prompt = clampText(obj.prompt, 500);
    const correctAnswer = clampText(obj.correctAnswer, 300);
    if (!prompt || !correctAnswer) continue;

    const pointsRaw = Number(obj.points);
    const points = Number.isFinite(pointsRaw) ? Math.max(1, Math.min(100, Math.round(pointsRaw))) : 2;
    const hint = clampText(obj.hint, 200);
    const explanation = clampText(obj.explanation, 300);

    const clean: WorksheetQuestion = {
      id: clampText(obj.id, 64) || `ai-q-${out.length + 1}`,
      type: qType,
      prompt,
      correctAnswer,
      points,
      ...(hint ? { hint } : {}),
      ...(explanation ? { explanation } : {}),
    };

    if (qType === 'mcq' && Array.isArray(obj.options)) {
      const options = obj.options
        .map((opt) => clampText(opt, 200))
        .filter(Boolean)
        .slice(0, 6);
      if (options.length >= 2) {
        clean.options = options;
      } else {
        clean.type = 'fill';
      }
    }

    out.push(clean);
  }

  return out;
}

function normalizeSources(rawSources: unknown): LessonSourceRef[] {
  if (!Array.isArray(rawSources)) return [];
  const seen = new Set<string>();
  const out: LessonSourceRef[] = [];

  for (const src of rawSources) {
    if (out.length >= 12) break;
    if (!src || typeof src !== 'object' || Array.isArray(src)) continue;
    const obj = src as Record<string, unknown>;
    const url = clampText(obj.url, 500);
    if (!url || !isSafeExternalHttpUrl(url) || seen.has(url)) continue;
    seen.add(url);

    const kind =
      obj.kind === 'image' || obj.kind === 'audio' || obj.kind === 'video' ? obj.kind : 'web';
    const title = clampText(obj.title, 120) || url;
    out.push({ title, url, kind });
  }

  return out;
}

export function validateGeneratedLessonBundle(raw: unknown): GeneratedLessonBundle {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Dữ liệu bài học AI phải là một JSON object.');
  }
  const obj = raw as Record<string, unknown>;
  const title = clampText(obj.title, 140);
  const content = sanitizeLessonMarkdownContent(clampText(obj.content, 12000));
  if (!title || !content) {
    throw new Error('Bài học thiếu tiêu đề hoặc nội dung giảng dạy.');
  }

  const unitLabel = clampText(obj.unitLabel, 60) || 'AI Lesson';
  const summary = clampText(obj.summary, 300);
  const grammarTopicId = clampText(obj.grammarTopicId, 64);
  const vocabItems = normalizeVocabItems(obj.vocabItems);
  const worksheetQuestions = normalizeWorksheetQuestions(obj.worksheetQuestions);
  const worksheetTitle = clampText(obj.worksheetTitle, 140);
  const worksheetInstructions = clampText(obj.worksheetInstructions, 500);
  const sources = normalizeSources(obj.sources);

  return {
    unitLabel,
    title,
    summary,
    content,
    ...(grammarTopicId ? { grammarTopicId } : {}),
    vocabItems,
    ...(worksheetQuestions.length > 0
      ? {
          worksheetTitle: worksheetTitle || `Worksheet: ${title}`.slice(0, 140),
          worksheetInstructions:
            worksheetInstructions ||
            'Hoàn thành các câu hỏi ôn tập sau khi đọc kỹ bài giảng và xem video/từ vựng.',
          worksheetQuestions,
        }
      : {}),
    sources,
  };
}
