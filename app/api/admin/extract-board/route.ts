import { extractJsonObject, getGeminiClients } from '../../../../src/server/geminiClient';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

interface ExtractedVocabItem {
  en: string;
  vi: string;
  example?: string;
}

interface BoardExtractResult {
  titleSuggested: string;
  headline: string;
  items: ExtractedVocabItem[];
  legoSentence?: {
    sentence: string;
    S: string;
    V: string;
    C: string;
    modifier_note?: string;
  };
  boardCues?: string[];
  conceptQuestion?: string;
}

export async function POST(req: Request) {
  const clients = getGeminiClients();
  if (!clients) {
    return Response.json(
      {
        code: 'MISSING_API_KEY',
        error: 'Máy chủ chưa có GEMINI_API_KEY trong Settings > Secrets để nhận diện ảnh bảng.',
      },
      { status: 503 }
    );
  }

  let body: { imageBase64?: unknown; mimeType?: unknown; classHint?: unknown } = {};
  try {
    body = ((await req.json()) || {}) as typeof body;
  } catch {
    return Response.json({ error: 'Dữ liệu ảnh không hợp lệ.' }, { status: 400 });
  }

  if (typeof body.imageBase64 !== 'string' || !body.imageBase64.trim()) {
    return Response.json({ error: 'Thiếu dữ liệu ảnh bảng lớp.' }, { status: 400 });
  }

  const rawMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'image/jpeg';
  const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  if (!ALLOWED_IMAGE_MIMES.has(rawMime)) {
    return Response.json(
      { error: 'Định dạng ảnh chưa hỗ trợ. Vui lòng dùng JPG, PNG hoặc WebP.' },
      { status: 400 }
    );
  }

  const cleanBase64 = body.imageBase64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  const decodedBytes = Buffer.byteLength(cleanBase64, 'base64');
  if (decodedBytes <= 0 || decodedBytes > MAX_IMAGE_BYTES) {
    return Response.json({ error: 'Ảnh vượt quá giới hạn 8 MB.' }, { status: 400 });
  }

  const classHint = typeof body.classHint === 'string' ? body.classHint.trim().slice(0, 80) : '';

  const prompt = [
    'You are an English teacher digitizing a classroom whiteboard photo for Vietnamese adult learners (Zero-to-Communication / TOEIC).',
    classHint ? `Class context: ${classHint}` : '',
    'Extract all vocabulary words/phrases with natural Vietnamese meanings, one example sentence split into Lego blocks (S, V, C), pronunciation/grammar board cues, and one short Guided Discovery concept question (in Vietnamese, never translating directly).',
    'Return ONLY a valid JSON object matching:',
    '{"titleSuggested":"...","headline":"...","items":[{"en":"...","vi":"...","example":"..."}],"legoSentence":{"sentence":"...","S":"...","V":"...","C":"...","modifier_note":"..."},"boardCues":["..."],"conceptQuestion":"..."}',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const interaction = await clients.ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: 'image',
          mime_type: normalizedMime,
          data: cleanBase64,
        },
        {
          type: 'text',
          text: prompt,
        },
      ],
      store: false,
    });

    const outputText = (interaction as { output_text?: string }).output_text || '';
    const parsed = extractJsonObject<BoardExtractResult>(outputText);
    if (!parsed || !Array.isArray(parsed.items)) {
      return Response.json(
        { error: 'Không đọc được nội dung rõ ràng từ ảnh bảng. Hãy chụp thẳng và đủ sáng hơn.' },
        { status: 422 }
      );
    }

    const items = parsed.items
      .map((item) => ({
        en: String(item?.en || '').trim().slice(0, 120),
        vi: String(item?.vi || '').trim().slice(0, 160),
        example: item?.example ? String(item.example).trim().slice(0, 220) : undefined,
      }))
      .filter((item) => item.en && item.vi)
      .slice(0, 40);

    return Response.json({
      titleSuggested: String(parsed.titleSuggested || 'Bảng lớp vừa quét').trim().slice(0, 100),
      headline: String(parsed.headline || parsed.titleSuggested || 'Whiteboard Lesson').trim().slice(0, 120),
      items,
      legoSentence: parsed.legoSentence?.sentence ? parsed.legoSentence : undefined,
      boardCues: Array.isArray(parsed.boardCues)
        ? parsed.boardCues.map((c) => String(c).trim()).filter(Boolean).slice(0, 6)
        : [],
      conceptQuestion: parsed.conceptQuestion ? String(parsed.conceptQuestion).trim().slice(0, 240) : '',
    });
  } catch (err) {
    console.error('[/api/admin/extract-board] error:', err);
    return Response.json(
      { error: 'Không thể xử lý ảnh bảng lúc này. Vui lòng thử lại sau.' },
      { status: 502 }
    );
  }
}
