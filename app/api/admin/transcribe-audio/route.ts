import { extractJsonObject, getGeminiClients } from '../../../../src/server/geminiClient';

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/ogg',
  'audio/webm',
]);

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const MAX_TRANSCRIPT_CHARS = 12_000;

interface TranscribedSegment {
  text: string;
  translationVi: string;
  speaker: string;
  startSec: number;
  endSec: number;
}

interface TranscribeResultPayload {
  titleSuggested: string;
  accent: 'en-GB' | 'en-US';
  segments: TranscribedSegment[];
}

function normalizeMime(mime: string): string {
  if (mime === 'audio/mpeg') return 'audio/mp3';
  if (mime === 'audio/x-wav') return 'audio/wav';
  if (mime === 'audio/x-m4a' || mime === 'audio/m4a') return 'audio/mp4';
  return mime;
}

export async function POST(req: Request) {
  const clients = getGeminiClients();
  if (!clients) {
    return Response.json(
      {
        code: 'MISSING_API_KEY',
        error:
          'Máy chủ chưa cấu hình GEMINI_API_KEY trong Settings > Secrets để bóc băng audio tự động.',
      },
      { status: 503 }
    );
  }

  let body: {
    audioBase64?: unknown;
    mimeType?: unknown;
    durationSec?: unknown;
    accentHint?: unknown;
    transcriptText?: unknown;
  } = {};

  try {
    body = ((await req.json()) || {}) as typeof body;
  } catch {
    return Response.json({ error: 'Dữ liệu yêu cầu không hợp lệ.' }, { status: 400 });
  }

  if (typeof body.audioBase64 !== 'string' || !body.audioBase64.trim()) {
    return Response.json({ error: 'Thiếu dữ liệu audio.' }, { status: 400 });
  }

  const rawMime = typeof body.mimeType === 'string' ? body.mimeType : '';
  const baseMime = rawMime.split(';')[0].trim().toLowerCase();
  if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
    return Response.json(
      { error: 'Định dạng audio không được hỗ trợ. Hãy dùng MP3, WAV, M4A, OGG hoặc WebM.' },
      { status: 400 }
    );
  }

  const cleanBase64 = body.audioBase64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  const decodedBytes = Buffer.byteLength(cleanBase64, 'base64');
  if (decodedBytes <= 0 || decodedBytes > MAX_AUDIO_BYTES) {
    return Response.json({ error: 'File audio vượt quá giới hạn 10 MB.' }, { status: 400 });
  }

  const durationSec =
    typeof body.durationSec === 'number' && Number.isFinite(body.durationSec) && body.durationSec > 0
      ? Math.min(300, body.durationSec)
      : 0;
  const accentHint = body.accentHint === 'en-US' ? 'en-US' : 'en-GB';
  const transcriptText =
    typeof body.transcriptText === 'string'
      ? body.transcriptText.trim().slice(0, MAX_TRANSCRIPT_CHARS)
      : '';

  const prompt = [
    'Transcribe the English speech in this audio into clean sentence-level segments with timestamps (startSec, endSec), speaker name if detectable, and a concise natural Vietnamese translation.',
    durationSec ? `Total audio duration is approximately ${durationSec.toFixed(1)} seconds.` : '',
    `Preferred accent tag: ${accentHint}.`,
    transcriptText ? `Optional reference transcript:\n${transcriptText}` : '',
    'Return ONLY a valid JSON object matching:',
    '{"titleSuggested":"...","accent":"en-GB","segments":[{"text":"...","translationVi":"...","speaker":"","startSec":0,"endSec":3.2}]}',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    let outputText = '';
    try {
      const interaction = await clients.audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            mime_type: normalizeMime(baseMime),
            data: cleanBase64,
          },
          {
            type: 'text',
            text: prompt,
          },
        ],
        store: false,
      });
      outputText = (interaction as { output_text?: string }).output_text || '';
    } catch {
      const fallback = await clients.ai.interactions.create({
        model: 'gemini-helium',
        input: [
          {
            type: 'audio',
            mime_type: normalizeMime(baseMime),
            data: cleanBase64,
          },
          {
            type: 'text',
            text: prompt,
          },
        ],
        store: false,
      });
      outputText = (fallback as { output_text?: string }).output_text || '';
    }

    const parsed = extractJsonObject<TranscribeResultPayload>(outputText);
    if (parsed && Array.isArray(parsed.segments) && parsed.segments.length > 0) {
      const segments: TranscribedSegment[] = parsed.segments
        .map((seg, i) => ({
          text: String(seg?.text || '').trim(),
          translationVi: String(seg?.translationVi || '').trim(),
          speaker: String(seg?.speaker || '').trim(),
          startSec:
            typeof seg?.startSec === 'number' && Number.isFinite(seg.startSec)
              ? Math.max(0, Number(seg.startSec.toFixed(2)))
              : i * 3,
          endSec:
            typeof seg?.endSec === 'number' && Number.isFinite(seg.endSec)
              ? Math.max(0.5, Number(seg.endSec.toFixed(2)))
              : (i + 1) * 3,
        }))
        .filter((s) => s.text.length > 0);

      return Response.json({
        titleSuggested: String(parsed.titleSuggested || 'Bài nghe chính tả mới').trim(),
        accent: parsed.accent === 'en-US' ? 'en-US' : 'en-GB',
        segments,
      });
    }

    // Fallback: plain transcript text split into sentences
    const plainLines = outputText
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 2)
      .slice(0, 60);

    if (plainLines.length === 0) {
      return Response.json({ error: 'Không bóc tách được nội dung từ audio.' }, { status: 422 });
    }

    const stepSec = durationSec > 0 ? durationSec / plainLines.length : 3.5;
    return Response.json({
      titleSuggested: 'Bài nghe chính tả mới',
      accent: accentHint,
      segments: plainLines.map((text, idx) => ({
        text,
        translationVi: '',
        speaker: '',
        startSec: Number((idx * stepSec).toFixed(2)),
        endSec: Number(((idx + 1) * stepSec).toFixed(2)),
      })),
    });
  } catch (err) {
    console.error('[/api/admin/transcribe-audio] error:', err);
    return Response.json(
      { error: 'Không thể bóc băng audio lúc này. Vui lòng thử lại hoặc dán transcript trực tiếp.' },
      { status: 502 }
    );
  }
}
