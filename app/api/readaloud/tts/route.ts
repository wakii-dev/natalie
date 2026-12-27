import { getGeminiClients } from '../../../../src/server/geminiClient';

const ALLOWED_TTS_VOICES = new Set(['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir']);
const MAX_TTS_TEXT_CHARS = 400;
const MAX_TTS_CACHE_ITEMS = 120;

const ttsCache = new Map<string, { audioBase64: string; mimeType: string }>();

export async function POST(req: Request) {
  const clients = getGeminiClients();
  if (!clients) {
    return Response.json(
      {
        code: 'MISSING_API_KEY',
        error: 'Chưa cấu hình GEMINI_API_KEY trong Settings > Secrets để tạo giọng đọc AI.',
      },
      { status: 503 }
    );
  }

  let body: { text?: unknown; voice?: unknown; style?: unknown; language?: unknown } = {};
  try {
    body = ((await req.json()) || {}) as typeof body;
  } catch {
    return Response.json({ error: 'Nội dung yêu cầu không hợp lệ.' }, { status: 400 });
  }

  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text || text.length > MAX_TTS_TEXT_CHARS) {
    return Response.json(
      { error: `Vui lòng nhập đoạn đọc từ 1 đến ${MAX_TTS_TEXT_CHARS} ký tự.` },
      { status: 400 }
    );
  }

  const voice =
    typeof body.voice === 'string' && ALLOWED_TTS_VOICES.has(body.voice) ? body.voice : 'Kore';
  const language = body.language === 'en-GB' ? 'en-GB' : 'en-US';
  const style =
    typeof body.style === 'string' && body.style.trim()
      ? body.style.trim().slice(0, 120)
      : 'Clear, natural English teacher speaking at a calm pace';

  const cacheKey = `${voice}|${language}|${style}|${text}`;
  const cached = ttsCache.get(cacheKey);
  if (cached) {
    ttsCache.delete(cacheKey);
    ttsCache.set(cacheKey, cached);
    return Response.json({ ...cached, cached: true });
  }

  try {
    const interaction = await clients.audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text,
          annotations: [
            {
              type: 'speech_metadata',
              style,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language,
            voice,
          },
        ],
      },
      store: false,
    });

    const outputAudio = (interaction as { output_audio?: { data?: string; mime_type?: string } })
      .output_audio;
    if (!outputAudio?.data) {
      return Response.json(
        { error: 'Không nhận được dữ liệu âm thanh từ dịch vụ TTS.' },
        { status: 502 }
      );
    }

    const payload = {
      audioBase64: outputAudio.data,
      mimeType: outputAudio.mime_type || 'audio/wav',
    };

    if (ttsCache.size >= MAX_TTS_CACHE_ITEMS) {
      const oldest = ttsCache.keys().next().value;
      if (oldest) ttsCache.delete(oldest);
    }
    ttsCache.set(cacheKey, payload);

    return Response.json({ ...payload, cached: false });
  } catch (err) {
    console.error('[/api/readaloud/tts] error:', err);
    return Response.json(
      { error: 'Không thể tạo giọng đọc AI lúc này. Trình duyệt sẽ dùng giọng đọc dự phòng.' },
      { status: 502 }
    );
  }
}
