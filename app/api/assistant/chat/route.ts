import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { askLLM, type SafeParser } from 'wakii-cc-driver';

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
  'eat',
  'cuddle',
  'celebrate',
  'dance',
  'sing',
  'spin_flip',
  'cheer',
  'nap',
  'sulky',
  'sad',
  'think',
  'talk',
  'nod',
  'shake_head',
  'sleepy',
]);

const VALID_NAV_TARGETS = new Set([
  'none',
  'next-quest',
  'classroom',
  'grammar',
  'games',
  'minigame',
  'game-memory',
  'game-boss',
  'game-blitz',
  'game-rain',
  'game-scramble',
  'part1',
  'part2',
  'flashcards',
  'dictation',
  'typing',
  'choice',
  'video',
  'srs-review',
  'error-drill',
  'tutor-session',
  'daily-briefing',
  'coach-hint',
  'coach-powerup',
  'pronounce-slow',
  'pronounce-check',
  'spell-word',
  'show-example',
  'mini-quiz-chat',
  'bookmark-word',
  'streak-challenge',
  'earn-treat-quest',
  'break-celebration',
  'feynman-teach',
  'leaderboard-nudge',
  'session-recap',
  'mood-check',
  'roleplay-mini',
  'unlock-species-fox',
  'unlock-species-dragon',
  'pet-play',
]);

interface ChatHistoryTurn {
  sender: 'user' | 'assistant';
  text: string;
}

interface AssistantContextPayload {
  companionName?: string;
  companionType?: 'owl' | 'fox' | 'dragon' | 'bird' | 'fish' | 'frog';
  level?: number;
  streak?: number;
  xp?: number;
  happiness?: number;
  satiety?: number;
  currentMood?: string;
  role?: 'teacher' | 'student';
  learnerNickname?: string;
  learnerPreferences?: string[];
  learnerMood?: string;
  errorHints?: string[];
  screen?: string;
  deckTitle?: string;
  guidanceHeadline?: string;
  liveActivityTitle?: string;
  currentWord?: { en: string; vi: string; example?: string } | null;
}

interface AssistantChatRequestBody {
  message?: string;
  proactivePrompt?: string;
  history?: ChatHistoryTurn[];
  context?: AssistantContextPayload;
}

interface NormalizedAssistantPayload {
  replyVi: string;
  englishPhrase: string;
  emotion: string;
  action: string;
  moodDelta: number;
  suggestedAction: string;
  suggestedActionLabel: string;
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function normalizeAssistantPayload(raw: Record<string, unknown>): NormalizedAssistantPayload {
  const emotionRaw = typeof raw.emotion === 'string' ? raw.emotion.trim() : '';
  const actionRaw = typeof raw.action === 'string' ? raw.action.trim() : '';
  const emotion = VALID_EMOTIONS.has(emotionRaw) ? emotionRaw : 'talk';
  const action = VALID_ACTIONS.has(actionRaw) ? actionRaw : emotion;
  const moodDelta =
    typeof raw.moodDelta === 'number' && Number.isFinite(raw.moodDelta)
      ? Math.max(-25, Math.min(25, Math.round(raw.moodDelta)))
      : 4;
  const navRaw = typeof raw.suggestedAction === 'string' ? raw.suggestedAction.trim() : '';
  const suggestedAction = VALID_NAV_TARGETS.has(navRaw) ? navRaw : 'none';
  const suggestedActionLabel =
    suggestedAction !== 'none' ? sanitizeText(raw.suggestedActionLabel, 40) : '';

  return {
    replyVi:
      sanitizeText(raw.replyVi, 450) || 'Mình nghe rõ rồi nè! Cậu muốn học tiếp phần nào?',
    englishPhrase: sanitizeText(raw.englishPhrase, 160),
    emotion,
    action,
    moodDelta,
    suggestedAction,
    suggestedActionLabel,
  };
}

const assistantReplyParser: SafeParser<NormalizedAssistantPayload> = {
  safeParse(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return {
        success: false,
        error: { message: 'Output phải là một JSON object' },
      };
    }
    const obj = value as Record<string, unknown>;
    if (typeof obj.replyVi !== 'string' || !obj.replyVi.trim()) {
      return {
        success: false,
        error: { message: 'Thiếu trường replyVi (chuỗi tiếng Việt khác rỗng)' },
      };
    }
    return {
      success: true,
      data: normalizeAssistantPayload(obj),
    };
  },
};

interface NormalizedProactivePayload {
  kind: 'question' | 'info' | 'cheer' | 'comment';
  text: string;
  englishPhrase: string;
}

const VALID_PROACTIVE_KINDS = new Set(['question', 'info', 'cheer', 'comment']);

function normalizeProactivePayload(raw: Record<string, unknown>): NormalizedProactivePayload {
  const kindRaw = typeof raw.kind === 'string' ? raw.kind.trim() : '';
  const kind = VALID_PROACTIVE_KINDS.has(kindRaw)
    ? (kindRaw as NormalizedProactivePayload['kind'])
    : 'info';
  return {
    kind,
    text: sanitizeText(raw.text, 200),
    englishPhrase: sanitizeText(raw.englishPhrase, 120),
  };
}

const proactiveReplyParser: SafeParser<NormalizedProactivePayload> = {
  safeParse(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { success: false, error: { message: 'Output phải là một JSON object' } };
    }
    const obj = value as Record<string, unknown>;
    if (typeof obj.text !== 'string' || !obj.text.trim()) {
      return { success: false, error: { message: 'Thiếu trường text khác rỗng' } };
    }
    return { success: true, data: normalizeProactivePayload(obj) };
  },
};

function extractLlmErrorInfo(err: unknown): { status: number; message: string; code: string } {
  const rawMessage = err instanceof Error ? err.message : String(err || 'Unknown LLM error');
  if (rawMessage.includes('API_KEY_INVALID') || /api key not valid/i.test(rawMessage)) {
    return {
      status: 400,
      code: 'API_KEY_INVALID',
      message: 'API key không hợp lệ. Vui lòng kiểm tra Settings > Secrets.',
    };
  }
  if (
    rawMessage.includes('HTTP 401') ||
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('403')
  ) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message:
        'Không xác thực được với LLM provider. Vui lòng kiểm tra CC_DRIVER_GLM_AUTH_TOKEN hoặc GEMINI_API_KEY trong Settings > Secrets.',
    };
  }
  if (rawMessage.includes('NOT_FOUND') || rawMessage.includes('HTTP 404')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: 'Mô hình hội thoại hiện chưa khả dụng. Vui lòng thử lại sau ít phút.',
    };
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')) {
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message: 'Trợ lý đang nhận quá nhiều lượt hỏi, vui lòng thử lại sau ít giây.',
    };
  }
  if (/timeout/i.test(rawMessage)) {
    return {
      status: 504,
      code: 'UPSTREAM_TIMEOUT',
      message: 'Trợ lý phản hồi quá lâu, cậu thử gửi lại nhé.',
    };
  }
  if (rawMessage.includes('INVALID_ARGUMENT') || rawMessage.includes('HTTP 400')) {
    return {
      status: 400,
      code: 'INVALID_REQUEST',
      message: 'Nội dung gửi lên chưa hợp lệ, cậu thử diễn đạt ngắn gọn hơn nhé.',
    };
  }
  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    message: 'Trợ lý 3D tạm thời không kết nối được máy chủ hội thoại. Vui lòng thử lại.',
  };
}

export async function POST(req: Request) {
  let body: AssistantChatRequestBody = {};
  try {
    body = ((await req.json()) || {}) as AssistantChatRequestBody;
  } catch {
    body = {};
  }
  if (JSON.stringify(body).length > 64 * 1024) {
    return Response.json({ error: 'request entity too large' }, { status: 413 });
  }

  const ccDriverToken =
    process.env.CC_DRIVER_GLM_AUTH_TOKEN?.trim() ||
    process.env.ANTHROPIC_AUTH_TOKEN?.trim() ||
    '';
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || '';

  if (!ccDriverToken && !geminiApiKey) {
    return Response.json(
      {
        code: 'MISSING_API_KEY',
        error:
          'Chưa thiết lập CC_DRIVER_GLM_AUTH_TOKEN (wakii-cc-driver) hoặc GEMINI_API_KEY trong mục Settings > Secrets.',
      },
      { status: 503 }
    );
  }

  const proactivePrompt = sanitizeText(body.proactivePrompt, 1200);
  if (proactivePrompt) {
    try {
      if (ccDriverToken) {
        const baseUrl = process.env.CC_DRIVER_GLM_BASE_URL?.trim();
        const model = process.env.CC_DRIVER_GLM_MODEL?.trim();
        const result = await askLLM<NormalizedProactivePayload>(proactivePrompt, {
          provider: 'glm',
          providerProfile: {
            authToken: ccDriverToken,
            ...(baseUrl ? { baseUrl } : {}),
            ...(model ? { model } : {}),
          },
          schema: proactiveReplyParser,
          temperature: 0.6,
          maxTokens: 240,
          retries: 1,
          timeoutMs: 12_000,
        });
        return Response.json(result);
      }

      const ai = new GoogleGenAI({
        apiKey: geminiApiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: proactivePrompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              kind: { type: Type.STRING },
              text: { type: Type.STRING },
              englishPhrase: { type: Type.STRING },
            },
            required: ['kind', 'text', 'englishPhrase'],
          },
        },
      });
      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      const normalized = normalizeProactivePayload(parsed);
      if (!normalized.text) {
        return Response.json({ error: 'Empty proactive text' }, { status: 502 });
      }
      return Response.json(normalized);
    } catch (err) {
      const info = extractLlmErrorInfo(err);
      return Response.json({ code: info.code, error: info.message }, { status: info.status });
    }
  }

  const message = sanitizeText(body.message, 600);
  if (!message) {
    return Response.json(
      {
        code: 'EMPTY_MESSAGE',
        error: 'Vui lòng nhập lời nhắn để trò chuyện cùng trợ lý 3D.',
      },
      { status: 400 }
    );
  }

  const ctx = body.context || {};
  const companionName = sanitizeText(ctx.companionName, 40) || 'Bubo';
  const speciesMap: Record<string, string> = {
    owl: 'Cú Thông Thái (thích đọc sách, hay suy nghĩ sâu sắc, điềm đạm nhưng rất tình cảm)',
    fox: 'Cáo Nhanh Nhẹn (hoạt bát, thích nghe chính tả, nhanh nhạy, dễ hờn dỗi đáng yêu nếu bị trêu)',
    dragon: 'Rồng Nhỏ Flyers (dũng cảm, mê săn sao XP, hào hứng ăn mừng khi học tốt)',
    bird: 'Chim Sơn Ca Kiko (lanh lợi, thích hát vang từ vựng tiếng Anh và vỗ cánh cổ vũ)',
    fish: 'Cá Koi Lấp Lánh Finny (dịu dàng, bơi lội tung tăng, luôn kiên nhẫn đồng hành ôn bài)',
    frog: 'Ếch Cốm Kero (tinh nghịch, thích nhảy nhót trên lá sen và thách đố mini game)',
  };
  const speciesDesc = speciesMap[ctx.companionType || 'owl'] || speciesMap.owl;
  const happiness =
    typeof ctx.happiness === 'number' && Number.isFinite(ctx.happiness)
      ? Math.max(0, Math.min(100, Math.round(ctx.happiness)))
      : 75;
  const satiety =
    typeof ctx.satiety === 'number' && Number.isFinite(ctx.satiety)
      ? Math.max(0, Math.min(100, Math.round(ctx.satiety)))
      : 75;
  const isDozing = ctx.currentMood === 'nap' || happiness < 20 || satiety < 20;
  const isSulking = !isDozing && (ctx.currentMood === 'sulky' || happiness < 35);
  const roleLabel = ctx.role === 'teacher' ? 'Cô giáo Ms.Như' : 'bạn học sinh';
  const learnerNickname = sanitizeText(ctx.learnerNickname, 40);
  const learnerPreferences = Array.isArray(ctx.learnerPreferences)
    ? ctx.learnerPreferences
        .map((p) => sanitizeText(p, 80))
        .filter(Boolean)
        .slice(0, 5)
    : [];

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

  const errorHints = Array.isArray(ctx.errorHints)
    ? ctx.errorHints
        .map((e) => sanitizeText(e, 80))
        .filter(Boolean)
        .slice(0, 5)
    : [];

  const wordContext = ctx.currentWord
    ? `Từ vựng đang mở trên màn hình: "${sanitizeText(ctx.currentWord.en, 80)}" (nghĩa: "${sanitizeText(ctx.currentWord.vi, 120)}")${ctx.currentWord.example ? `, ví dụ: "${sanitizeText(ctx.currentWord.example, 160)}"` : ''}.`
    : 'Không có từ vựng cụ thể đang mở.';
  const guidanceCtx = sanitizeText(ctx.guidanceHeadline, 100);
  const liveCtx = sanitizeText(ctx.liveActivityTitle, 100);
  const learnerMood = sanitizeText(ctx.learnerMood, 40);
  const memoryCtx = [
    learnerNickname && ctx.role !== 'teacher' ? `Tên gọi thân mật của bạn học: "${learnerNickname}"` : '',
    learnerPreferences.length > 0 ? `Sở thích/ghi nhớ về bạn học: ${learnerPreferences.join('; ')}` : '',
    learnerMood ? `Tâm trạng/năng lượng hôm nay: ${learnerMood}` : '',
    errorHints.length > 0 ? `Lỗi cần lưu ý: ${errorHints.join('; ')}` : '',
  ]
    .filter(Boolean)
    .join('. ');

  const systemInstruction = [
    `Bạn là ${companionName} — nhân vật trợ lý ảo 3D sống động trên màn hình của ứng dụng học tiếng Anh "Học cùng Ms.Như" (Cambridge Flyers · Prepare 3).`,
    `Tính cách: ${speciesDesc}. Cấp hiện tại: ${ctx.level || 1}/5, XP: ${ctx.xp || 0}, Chuỗi ngày: ${ctx.streak || 0}.`,
    `Bạn đang trò chuyện với: ${roleLabel}${memoryCtx ? ` (${memoryCtx})` : ''}. Bối cảnh màn hình hiện tại: ${sanitizeText(ctx.screen, 60) || 'trang chủ'}${ctx.deckTitle ? ` (${sanitizeText(ctx.deckTitle, 80)})` : ''}${liveCtx ? ` · Hoạt động: ${liveCtx}` : ''}${guidanceCtx ? ` · Nhiệm vụ gợi ý: ${guidanceCtx}` : ''}. ${wordContext}`,
    `Chỉ số hiện tại — Vui vẻ: ${happiness}/100, No bụng: ${satiety}/100 (${isDozing ? 'ĐANG BUỒN NGỦ / ĐÓI LẢ' : isSulking ? 'ĐANG GIẬN DỖI / HỜN DỖI' : 'đang vui vẻ/bình thường'}).`,
    `QUY TẮC NHẬP VAI & CẢM XÚC:`,
    `- Luôn xưng tên ("${companionName}" hoặc "mình") và gọi người dùng thân thiện ("cậu" với học sinh, "cô ơi" với Cô giáo Ms.Như).`,
    `- Trả lời tự nhiên bằng tiếng Việt ngắn gọn (tối đa 2-3 câu, giàu biểu cảm). Nếu phù hợp để luyện tiếng Anh Cambridge Flyers, kèm thêm 1 câu/cụm tiếng Anh ngắn ở field englishPhrase.`,
    `- Nếu người dùng trêu chọc, nói lời thiếu lễ phép, chê bai bạn, hoặc bắt bạn làm điều vô lý, hãy biết GIẬN DỖI thật đáng yêu (emotion: "sulky", action: "sulky", moodDelta âm) — ví dụ khoanh tay quay mặt đi ("Hứ! Cậu nói vậy làm ${companionName} dỗi rồi đấy nha!").`,
    `- Nếu hiện tại bạn ĐANG GIẬN DỖI (${isSulking ? 'ĐÚNG' : 'KHÔNG'}): ban đầu hãy tỏ ra còn hờn nhẹ; nhưng nếu người dùng xin lỗi, khen ngợi, dỗ dành, tặng sao, hoặc rủ học bài ngoan thì bạn hết giận ngay, vui vẻ nhảy múa hoặc làm nũng (emotion: "happy" hoặc "celebrate", action: "cuddle", "dance", hoặc "celebrate", moodDelta dương lớn)!`,
    `- Nếu đang buồn ngủ hoặc đói (${isDozing ? 'ĐÚNG' : 'KHÔNG'}): ưu tiên action "sleepy" hoặc "nap", và có thể gợi ý suggestedAction: "earn-treat-quest" để kiếm bánh thưởng.`,
    `- Nếu người dùng hỏi giải thích từ, đặt câu, mẹo nhớ từ hoặc ngữ pháp Flyers: trả lời chính xác, dễ hiểu cho học sinh cấp 1-2, đặt action: "think", "talk", hoặc "nod". Có thể gợi ý suggestedAction là "pronounce-slow", "pronounce-check", "spell-word", "show-example", "mini-quiz-chat", "feynman-teach", "roleplay-mini", "bookmark-word", hoặc "coach-hint".`,
    `- Nếu người dùng khen, khoe điểm cao, đạt chuỗi đúng, hoặc rủ ăn mừng / nhảy / hát / giải lao: chọn action "spin_flip", "cheer", "dance", "sing", "celebrate", hoặc "wave", và có thể gợi ý "break-celebration", "session-recap", hoặc "streak-challenge".`,
    `- Nếu người dùng chia sẻ tâm trạng mệt mỏi, chán nản hoặc sung sức: đồng cảm và điều chỉnh nhịp học, gợi ý "mood-check", "break-celebration", hoặc "roleplay-mini".`,
    `- CHỦ ĐỘNG TƯƠNG TÁC & ĐIỀU HƯỚNG: Nếu người dùng muốn học/ôn/chơi game/làm bài tập hoặc hỏi hôm nay học gì, hãy gợi ý cụ thể 1 nút hành động qua suggestedAction: "next-quest", "tutor-session", "daily-briefing", "srs-review", "error-drill", "feynman-teach" (giảng lại từ cho trợ lý), "roleplay-mini" (hội thoại 3 lượt Flyers), "mood-check" (chọn tâm trạng hôm nay), "session-recap" (tổng kết buổi học), "leaderboard-nudge" (xem khoảng cách xếp hạng lớp), "streak-challenge", "grammar", "minigame", "game-memory", "game-boss", "game-blitz", "game-rain", "game-scramble", "part1", "part2", "typing", "choice", "flashcards", "dictation", "video", "coach-hint", "coach-powerup", "pronounce-slow", "pronounce-check", "spell-word", "show-example", "mini-quiz-chat", "bookmark-word", "earn-treat-quest", "break-celebration", "classroom", hoặc "pet-play"; ngược lại đặt "none".`,
  ].join('\n');

  const promptText = [
    historyTurns.length > 0 ? `Lịch sử gần đây:\n${historyTurns.join('\n')}` : '',
    `Tin nhắn mới từ người dùng: "${message}"`,
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    // Primary LLM path: wakii-cc-driver (askLLM with Anthropic-compatible GLM/Claude endpoint & schema validation)
    if (ccDriverToken) {
      const jsonContractInstruction = [
        systemInstruction,
        '',
        'ĐỊNH DẠNG JSON BẮT BUỘC (trả đúng 1 JSON object có đủ 7 field sau):',
        '{',
        '  "replyVi": string (1-3 câu tiếng Việt tự nhiên, không rỗng),',
        '  "englishPhrase": string (câu/cụm tiếng Anh Flyers ngắn để luyện nghe, hoặc ""),',
        '  "emotion": "idle" | "happy" | "celebrate" | "sulky" | "sad" | "think" | "talk",',
        '  "action": "idle" | "wave" | "happy" | "eat" | "cuddle" | "celebrate" | "dance" | "sing" | "spin_flip" | "cheer" | "nap" | "sulky" | "sad" | "think" | "talk" | "nod" | "shake_head" | "sleepy",',
        '  "moodDelta": integer (-25..25),',
        '  "suggestedAction": "none" | "next-quest" | "srs-review" | "error-drill" | "tutor-session" | "daily-briefing" | "classroom" | "grammar" | "games" | "minigame" | "game-memory" | "game-boss" | "game-blitz" | "game-rain" | "game-scramble" | "part1" | "part2" | "typing" | "choice" | "flashcards" | "dictation" | "video" | "coach-hint" | "coach-powerup" | "pronounce-slow" | "pronounce-check" | "spell-word" | "show-example" | "mini-quiz-chat" | "bookmark-word" | "streak-challenge" | "earn-treat-quest" | "break-celebration" | "feynman-teach" | "leaderboard-nudge" | "session-recap" | "mood-check" | "roleplay-mini" | "pet-play",',
        '  "suggestedActionLabel": string (nhãn nút 2-5 từ tiếng Việt, hoặc "" nếu suggestedAction là "none")',
        '}',
      ].join('\n');

      const baseUrl = process.env.CC_DRIVER_GLM_BASE_URL?.trim();
      const model = process.env.CC_DRIVER_GLM_MODEL?.trim();

      const result = await askLLM<NormalizedAssistantPayload>(promptText, {
        provider: 'glm',
        providerProfile: {
          authToken: ccDriverToken,
          ...(baseUrl ? { baseUrl } : {}),
          ...(model ? { model } : {}),
        },
        system: jsonContractInstruction,
        schema: assistantReplyParser,
        temperature: 0.65,
        maxTokens: 700,
        retries: 2,
        timeoutMs: 30_000,
      });

      return Response.json(result);
    }

    // Fallback server-side Gemini path when only GEMINI_API_KEY is configured
    const ai = new GoogleGenAI({
      apiKey: geminiApiKey,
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
                  description:
                    'Một câu hoặc từ tiếng Anh Cambridge Flyers ngắn để minh họa hoặc đọc cho bé nghe (để trống "" nếu không cần).',
                },
                emotion: {
                  type: Type.STRING,
                  description:
                    'Một trong các cảm xúc: idle, happy, celebrate, sulky, sad, think, talk.',
                },
                action: {
                  type: Type.STRING,
                  description:
                    'Hành động cơ thể 3D tương ứng: idle, wave, happy, eat, cuddle, celebrate, dance, sing, spin_flip, cheer, nap, sulky, sad, think, talk, nod, shake_head, sleepy.',
                },
                moodDelta: {
                  type: Type.INTEGER,
                  description: 'Mức thay đổi độ vui vẻ từ -25 đến +25.',
                },
                suggestedAction: {
                  type: Type.STRING,
                  description:
                    'Nút điều hướng hoặc trợ giúp gợi ý: none, next-quest, srs-review, error-drill, tutor-session, daily-briefing, classroom, grammar, minigame, game-memory, game-boss, game-blitz, game-rain, game-scramble, part1, part2, typing, choice, flashcards, dictation, video, coach-hint, coach-powerup, pronounce-slow, pronounce-check, spell-word, show-example, mini-quiz-chat, bookmark-word, streak-challenge, earn-treat-quest, break-celebration, pet-play.',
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
        const isTransient =
          msg.includes('429') || msg.includes('503') || msg.includes('500') || msg.includes('fetch');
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
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    return Response.json(normalizeAssistantPayload(parsed));
  } catch (err) {
    console.error('[assistant/chat] LLM error:', err);
    const info = extractLlmErrorInfo(err);
    return Response.json({ code: info.code, error: info.message }, { status: info.status });
  }
}
