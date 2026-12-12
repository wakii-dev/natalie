import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_EMOTIONS = new Set([
  'idle',
  'happy',
  'celebrate',
  'sulky',
  'sad',
  'think',
  'talk',
]);

const VALID_ACTIONS = new Set([
  'idle',
  'wave',
  'happy',
  'celebrate',
  'dance',
  'sulky',
  'sad',
  'think',
  'talk',
  'nod',
  'shake_head',
]);

const VALID_NAV_TARGETS = new Set([
  'none',
  'next-quest',
  'classroom',
  'grammar',
  'games',
  'minigame',
  'part1',
  'part2',
  'flashcards',
  'dictation',
  'pet-play',
]);

interface ChatHistoryTurn {
  sender: 'user' | 'assistant';
  text: string;
}

interface AssistantContextPayload {
  companionName?: string;
  companionType?: 'owl' | 'fox' | 'dragon';
  level?: number;
  streak?: number;
  xp?: number;
  happiness?: number;
  currentMood?: string;
  role?: 'teacher' | 'student';
  screen?: string;
  deckTitle?: string;
  currentWord?: { en: string; vi: string; example?: string } | null;
}

interface AssistantChatRequestBody {
  message?: string;
  history?: ChatHistoryTurn[];
  context?: AssistantContextPayload;
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function extractGeminiErrorInfo(err: unknown): { status: number; message: string; code: string } {
  const rawMessage = err instanceof Error ? err.message : String(err || 'Unknown Gemini API error');
  if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('400')) {
    return {
      status: 400,
      code: 'API_KEY_INVALID',
      message: 'API key Gemini không hợp lệ. Vui lòng kiểm tra Settings > Secrets.',
    };
  }
  if (rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('403')) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message: 'Không có quyền truy cập Gemini API. Vui lòng kiểm tra API key trong Settings > Secrets.',
    };
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')) {
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message: 'Trợ lý đang nhận quá nhiều lượt hỏi, vui lòng thử lại sau ít giây.',
    };
  }
  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    message: 'Trợ lý 3D tạm thời không kết nối được máy chủ hội thoại. Vui lòng thử lại.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()) });
  });

  app.post('/api/assistant/chat', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: 'Chưa thiết lập GEMINI_API_KEY trong mục Settings > Secrets trên AI Studio.',
      });
      return;
    }

    const body = (req.body || {}) as AssistantChatRequestBody;
    const message = sanitizeText(body.message, 600);
    if (!message) {
      res.status(400).json({
        code: 'EMPTY_MESSAGE',
        error: 'Vui lòng nhập lời nhắn để trò chuyện cùng trợ lý 3D.',
      });
      return;
    }

    const ctx = body.context || {};
    const companionName = sanitizeText(ctx.companionName, 40) || 'Bubo';
    const speciesMap = {
      owl: 'Cú Thông Thái (thích đọc sách, hay suy nghĩ sâu sắc, điềm đạm nhưng rất tình cảm)',
      fox: 'Cáo Nhanh Nhẹn (hoạt bát, thích nghe chính tả, nhanh nhạy, dễ hờn dỗi đáng yêu nếu bị trêu)',
      dragon: 'Rồng Nhỏ Flyers (dũng cảm, mê săn sao XP, hào hứng ăn mừng khi học tốt)',
    };
    const speciesDesc =
      speciesMap[ctx.companionType || 'owl'] || speciesMap.owl;
    const happiness =
      typeof ctx.happiness === 'number' && Number.isFinite(ctx.happiness)
        ? Math.max(0, Math.min(100, Math.round(ctx.happiness)))
        : 75;
    const isSulking = ctx.currentMood === 'sulky' || happiness < 35;
    const roleLabel = ctx.role === 'teacher' ? 'Cô giáo Ms.Như' : 'bạn học sinh';

    const historyTurns = Array.isArray(body.history)
      ? body.history
          .slice(-6)
          .map((turn) => {
            const text = sanitizeText(turn?.text, 300);
            if (!text) return '';
            return `${turn.sender === 'assistant' ? companionName : 'Người dùng'}: ${text}`;
          })
          .filter(Boolean)
      : [];

    const wordContext = ctx.currentWord
      ? `Từ vựng đang mở trên màn hình: "${sanitizeText(ctx.currentWord.en, 80)}" (nghĩa: "${sanitizeText(ctx.currentWord.vi, 120)}")${ctx.currentWord.example ? `, ví dụ: "${sanitizeText(ctx.currentWord.example, 160)}"` : ''}.`
      : 'Không có từ vựng cụ thể đang mở.';

    const systemInstruction = [
      `Bạn là ${companionName} — nhân vật trợ lý ảo 3D sống động trên màn hình của ứng dụng học tiếng Anh "Học cùng Ms.Như" (Cambridge Flyers · Prepare 3).`,
      `Tính cách: ${speciesDesc}. Cấp hiện tại: ${ctx.level || 1}/5, XP: ${ctx.xp || 0}, Chuỗi ngày: ${ctx.streak || 0}.`,
      `Bạn đang trò chuyện với: ${roleLabel}. Bối cảnh màn hình hiện tại: ${sanitizeText(ctx.screen, 60) || 'trang chủ'}${ctx.deckTitle ? ` (${sanitizeText(ctx.deckTitle, 80)})` : ''}. ${wordContext}`,
      `Chỉ số vui vẻ hiện tại của bạn: ${happiness}/100 (${isSulking ? 'ĐANG GIẬN DỖI / HỜN DỖI' : 'đang vui vẻ/bình thường'}).`,
      `QUY TẮC NHẬP VAI & CẢM XÚC:`,
      `- Luôn xưng tên ("${companionName}" hoặc "mình") và gọi người dùng thân thiện ("cậu" với học sinh, "cô ơi" với Cô giáo Ms.Như).`,
      `- Trả lời tự nhiên bằng tiếng Việt ngắn gọn (tối đa 2-3 câu, giàu biểu cảm). Nếu phù hợp để luyện tiếng Anh Cambridge Flyers, kèm thêm 1 câu/cụm tiếng Anh ngắn ở field englishPhrase.`,
      `- Nếu người dùng trêu chọc, nói lời thiếu lễ phép, chê bai bạn, hoặc bắt bạn làm điều vô lý, hãy biết GIẬN DỖI thật đáng yêu (emotion: "sulky", action: "sulky", moodDelta âm) — ví dụ khoanh tay quay mặt đi ("Hứ! Cậu nói vậy làm ${companionName} dỗi rồi đấy nha!").`,
      `- Nếu hiện tại bạn ĐANG GIẬN DỖI (${isSulking ? 'ĐÚNG' : 'KHÔNG'}): ban đầu hãy tỏ ra còn hờn nhẹ; nhưng nếu người dùng xin lỗi, khen ngợi, dỗ dành, tặng sao, hoặc rủ học bài ngoan thì bạn hết giận ngay, vui vẻ nhảy múa (emotion: "happy" hoặc "celebrate", action: "dance" hoặc "celebrate", moodDelta dương lớn)!`,
      `- Nếu người dùng hỏi giải thích từ, đặt câu, mẹo nhớ từ hoặc ngữ pháp Flyers: trả lời chính xác, dễ hiểu cho học sinh cấp 1-2, đặt action: "think" hoặc "talk" hoặc "nod".`,
      `- Nếu người dùng khen hoặc rủ ăn mừng / nhảy: chọn action "dance", "celebrate", hoặc "wave".`,
      `- CHỦ ĐỘNG TƯƠNG TÁC & ĐIỀU HƯỚNG: Nếu người dùng muốn học/ôn/chơi game/làm bài tập hoặc hỏi hôm nay học gì, hãy gợi ý cụ thể 1 nút hành động điều hướng qua suggestedAction: "next-quest" (bài học tiếp theo của lớp), "grammar" (Phòng Ngữ pháp), "minigame" (Mini Game), "part1" (Phiếu chính tả Part 1), "part2" (Vận dụng Part 2), "flashcards" (Thẻ ghi nhớ), "dictation" (Nghe chính tả), "classroom" (Lộ trình lớp), hoặc "pet-play" (Đố từ cùng thú cưng); ngược lại đặt "none".`,
    ].join('\n');

    const promptText = [
      historyTurns.length > 0 ? `Lịch sử gần đây:\n${historyTurns.join('\n')}` : '',
      `Tin nhắn mới từ người dùng: "${message}"`,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: promptText,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  replyVi: {
                    type: Type.STRING,
                    description: 'Câu trả lời ngắn gọn, tự nhiên bằng tiếng Việt (1-3 câu).',
                  },
                  englishPhrase: {
                    type: Type.STRING,
                    description: 'Một câu hoặc từ tiếng Anh Cambridge Flyers ngắn để minh họa hoặc đọc cho bé nghe (để trống "" nếu không cần).',
                  },
                  emotion: {
                    type: Type.STRING,
                    description: 'Một trong các cảm xúc: idle, happy, celebrate, sulky, sad, think, talk.',
                  },
                  action: {
                    type: Type.STRING,
                    description: 'Hành động cơ thể 3D tương ứng: idle, wave, happy, celebrate, dance, sulky, sad, think, talk, nod, shake_head.',
                  },
                  moodDelta: {
                    type: Type.INTEGER,
                    description: 'Mức thay đổi độ vui vẻ từ -25 đến +25.',
                  },
                  suggestedAction: {
                    type: Type.STRING,
                    description:
                      'Nút điều hướng gợi ý mở trang tương ứng: none, next-quest, classroom, grammar, minigame, part1, part2, flashcards, dictation, pet-play.',
                  },
                  suggestedActionLabel: {
                    type: Type.STRING,
                    description:
                      'Nhãn ngắn tiếng Việt (2-5 từ) cho nút điều hướng, ví dụ "Mở Phòng Ngữ pháp" hoặc "Vào Mini Game" (để "" nếu suggestedAction là none).',
                  },
                },
                required: [
                  'replyVi',
                  'englishPhrase',
                  'emotion',
                  'action',
                  'moodDelta',
                  'suggestedAction',
                  'suggestedActionLabel',
                ],
              },
            },
          });
          break;
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : String(err || '');
          const isTransient = msg.includes('429') || msg.includes('503') || msg.includes('500') || msg.includes('fetch');
          if (attempt === 0 && isTransient) {
            await new Promise((r) => setTimeout(r, 450));
            continue;
          }
          throw err;
        }
      }

      if (!response) {
        throw lastErr || new Error('Empty Gemini response');
      }

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson) as {
        replyVi?: string;
        englishPhrase?: string;
        emotion?: string;
        action?: string;
        moodDelta?: number;
        suggestedAction?: string;
        suggestedActionLabel?: string;
      };

      const emotion = VALID_EMOTIONS.has(parsed.emotion || '') ? parsed.emotion! : 'talk';
      const action = VALID_ACTIONS.has(parsed.action || '') ? parsed.action! : emotion;
      const moodDelta =
        typeof parsed.moodDelta === 'number' && Number.isFinite(parsed.moodDelta)
          ? Math.max(-25, Math.min(25, Math.round(parsed.moodDelta)))
          : 4;
      const suggestedAction = VALID_NAV_TARGETS.has(parsed.suggestedAction || '')
        ? parsed.suggestedAction!
        : 'none';
      const suggestedActionLabel =
        suggestedAction !== 'none' ? sanitizeText(parsed.suggestedActionLabel, 40) : '';

      res.json({
        replyVi: sanitizeText(parsed.replyVi, 450) || 'Mình nghe rõ rồi nè! Cậu muốn học tiếp phần nào?',
        englishPhrase: sanitizeText(parsed.englishPhrase, 160),
        emotion,
        action,
        moodDelta,
        suggestedAction,
        suggestedActionLabel,
      });
    } catch (err) {
      console.error('[assistant/chat] Gemini error:', err);
      const info = extractGeminiErrorInfo(err);
      res.status(info.status).json({ code: info.code, error: info.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
