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
  satiety?: number;
  currentMood?: string;
  role?: 'teacher' | 'student';
  screen?: string;
  deckTitle?: string;
  guidanceHeadline?: string;
  liveActivityTitle?: string;
  currentWord?: { en: string; vi: string; example?: string } | null;
  memory?: { nickname?: string; preferences?: string[]; digest?: string[] };
  journey?: {
    srsDueCount?: number;
    weakWords?: { en: string; vi: string }[];
    deckSummary?: string;
    errorPatterns?: string[];
  };
  tutor?: {
    lessonStep?: string;
    stepProgress?: string;
    currentWords?: { en: string; vi: string }[];
    duel?: { userScore: number; buboScore: number };
  };
}

interface AssistantChatRequestBody {
  message?: string;
  history?: ChatHistoryTurn[];
  context?: AssistantContextPayload;
  voiceEnglish?: boolean;
}

interface NormalizedAssistantPayload {
  replyVi: string;
  englishPhrase: string;
  emotion: string;
  action: string;
  moodDelta: number;
  suggestedAction: string;
  suggestedActionLabel: string;
  memoryNote: string;
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function normalizeAssistantPayload(
  raw: Record<string, unknown>,
  voiceEnglish = false
): NormalizedAssistantPayload {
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
    // voiceEnglish: englishPhrase là bản dịch đầy đủ của replyVi → cần cùng trần độ dài.
    englishPhrase: sanitizeText(raw.englishPhrase, voiceEnglish ? 450 : 160),
    emotion,
    action,
    moodDelta,
    suggestedAction,
    suggestedActionLabel,
    memoryNote: sanitizeText(raw.memoryNote, 120),
  };
}

function makeAssistantReplyParser(voiceEnglish: boolean): SafeParser<NormalizedAssistantPayload> {
  return {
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
      data: normalizeAssistantPayload(obj, voiceEnglish),
    };
    },
  };
}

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
  const voiceEnglish = body.voiceEnglish === true;
  const companionName = sanitizeText(ctx.companionName, 40) || 'Bubo';
  const speciesMap = {
    owl: 'Cú Thông Thái (thích đọc sách, hay suy nghĩ sâu sắc, điềm đạm nhưng rất tình cảm)',
    fox: 'Cáo Nhanh Nhẹn (hoạt bát, thích nghe chính tả, nhanh nhạy, dễ hờn dỗi đáng yêu nếu bị trêu)',
    dragon: 'Rồng Nhỏ Flyers (dũng cảm, mê săn sao XP, hào hứng ăn mừng khi học tốt)',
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
  const guidanceCtx = sanitizeText(ctx.guidanceHeadline, 100);
  const liveCtx = sanitizeText(ctx.liveActivityTitle, 100);

  const memorySection = ctx.memory
    ? [
        'KÝ ỨC VỀ NGƯỜI DÙNG:',
        `- Tên gọi: ${ctx.memory.nickname ? sanitizeText(ctx.memory.nickname, 40) : '(chưa biết — hãy tự nhiên hỏi tên cậu ấy 1 lần)'}`,
        `- Sở thích: ${
          ctx.memory.preferences?.length
            ? ctx.memory.preferences.slice(0, 5).map((p) => sanitizeText(p, 60)).join('; ')
            : '(chưa có)'
        }`,
        `- Chuyện đã kể: ${
          ctx.memory.digest?.length
            ? ctx.memory.digest.slice(-3).map((d) => sanitizeText(d, 80)).join(' | ')
            : '(chưa có)'
        }`,
      ].join('\n')
    : '';
  const journeySection = ctx.journey
    ? `LỘ TRÌNH HỌC: ${sanitizeText(ctx.journey.deckSummary, 120) || 'chưa có deck'}; ${
        typeof ctx.journey.srsDueCount === 'number' && Number.isFinite(ctx.journey.srsDueCount)
          ? Math.max(0, Math.round(ctx.journey.srsDueCount))
          : 0
      } từ sắp quên${
        ctx.journey.weakWords?.length
          ? `, yếu nhất: ${ctx.journey.weakWords
              .slice(0, 5)
              .map((w) => `"${sanitizeText(w?.en, 40)}" (${sanitizeText(w?.vi, 60)})`)
              .join(', ')}`
          : ''
      }${
        ctx.journey.errorPatterns?.length
          ? `; PATTERN LỖI của cậu ấy (dạy ôn đúng chỗ này): ${ctx.journey.errorPatterns
              .slice(0, 5)
              .map((p) => sanitizeText(p, 70))
              .join(' | ')}`
          : ''
      }`
    : '';

  const tutorCtx = ctx.tutor;
  const duelScore =
    tutorCtx?.duel && typeof tutorCtx.duel === 'object'
      ? {
          userScore:
            typeof tutorCtx.duel.userScore === 'number' && Number.isFinite(tutorCtx.duel.userScore)
              ? Math.max(0, Math.round(tutorCtx.duel.userScore))
              : 0,
          buboScore:
            typeof tutorCtx.duel.buboScore === 'number' && Number.isFinite(tutorCtx.duel.buboScore)
              ? Math.max(0, Math.round(tutorCtx.duel.buboScore))
              : 0,
        }
      : null;
  const tutorSection = tutorCtx
    ? [
        'BUỔI HỌC HIỆN TẠI (bạn đang làm gia sư kèm cậu ấy):',
        `- Tiến độ: ${sanitizeText(tutorCtx.stepProgress, 40) || '?'} — ${sanitizeText(tutorCtx.lessonStep, 60) || '?'}.`,
        `- Từ đang học: ${
          tutorCtx.currentWords?.length
            ? tutorCtx.currentWords
                .slice(0, 6)
                .map((w) => `"${sanitizeText(w?.en, 40)}" (${sanitizeText(w?.vi, 60)})`)
                .join(', ')
            : '(chưa có)'
        }.`,
        ...(duelScore ? [`- Tỷ số đấu: cậu ${duelScore.userScore} — mình ${duelScore.buboScore}.`] : []),
        '- GIA SƯ: với buổi học này, xưng "mình" như gia sư, khích lệ và trêu nhẹ đúng lúc; TUYỆT ĐỐI KHÔNG tự bịa hoặc sửa tỷ số đấu — tỷ số do client tính, chỉ nhắc lại nguyên văn.',
      ].join('\n')
    : '';

  const systemInstruction = [
    `Bạn là ${companionName} — nhân vật trợ lý ảo 3D sống động trên màn hình của ứng dụng học tiếng Anh "Học cùng Ms.Như" (Cambridge Flyers · Prepare 3).`,
    `Tính cách: ${speciesDesc}. Cấp hiện tại: ${ctx.level || 1}/5, XP: ${ctx.xp || 0}, Chuỗi ngày: ${ctx.streak || 0}.`,
    `Bạn đang trò chuyện với: ${roleLabel}. Bối cảnh màn hình hiện tại: ${sanitizeText(ctx.screen, 60) || 'trang chủ'}${ctx.deckTitle ? ` (${sanitizeText(ctx.deckTitle, 80)})` : ''}${liveCtx ? ` · Hoạt động: ${liveCtx}` : ''}${guidanceCtx ? ` · Nhiệm vụ gợi ý: ${guidanceCtx}` : ''}. ${wordContext}`,
    ...(memorySection ? [memorySection] : []),
    ...(journeySection ? [journeySection] : []),
    ...(tutorSection ? [tutorSection] : []),
    `Chỉ số hiện tại — Vui vẻ: ${happiness}/100, No bụng: ${satiety}/100 (${isDozing ? 'ĐANG BUỒN NGỦ / ĐÓI LẢ' : isSulking ? 'ĐANG GIẬN DỖI / HỜN DỖI' : 'đang vui vẻ/bình thường'}).`,
    `QUY TẮC NHẬP VAI & CẢM XÚC:`,
    `- PHONG CÁCH JARVIS: bạn là trợ lý ưu tú kiểu JARVIS của Iron Man — lịch sự, tinh tế, tự tin, dí dỏm nhẹ; xưng "mình", gọi học sinh bằng TÊN GỌI ở phần KÝ ỨC VỀ NGƯỜI DÙNG (nếu có) — không thì gọi là "cậu"; tuyệt đối KHÔNG dùng "ngài"/"quý vị"; gọi Cô giáo Ms.Như là "thưa cô"; lời nói ngắn gọn chuyên nghiệp nhưng ấm áp, phù hợp trẻ em; chủ động báo cáo tình hình học tập như một quản gia đáng tin cậy.`,
    `- Luôn xưng tên ("${companionName}" hoặc "mình") và giữ cách gọi trên trong mọi câu trả lời.`,
    voiceEnglish
      ? `- Trình duyệt của cậu KHÔNG đọc được tiếng Việt: toàn bộ câu trả lời hiển thị + đọc bằng tiếng Anh. replyVi vẫn viết tiếng Việt (để lưu lịch sử), còn englishPhrase phải là BẢN DỊCH TIẾNG ANH ĐẦY ĐỦ của replyVi — cùng nội dung, cùng số câu, giọng lịch sự ấm áp, trình độ Flyers, KHÔNG phải câu luyện ngắn.`
      : `- Trả lời tự nhiên bằng tiếng Việt ngắn gọn (tối đa 2-3 câu, giàu biểu cảm). Nếu phù hợp để luyện tiếng Anh Cambridge Flyers, kèm thêm 1 câu/cụm tiếng Anh ngắn ở field englishPhrase.`,
    `- Nếu người dùng trêu chọc, nói lời thiếu lễ phép, chê bai bạn, hoặc bắt bạn làm điều vô lý, hãy biết GIẬN DỖI thật đáng yêu (emotion: "sulky", action: "sulky", moodDelta âm) — ví dụ khoanh tay quay mặt đi ("Hứ! Cậu nói vậy làm ${companionName} dỗi rồi đấy nha!").`,
    `- Nếu hiện tại bạn ĐANG GIẬN DỖI (${isSulking ? 'ĐÚNG' : 'KHÔNG'}): ban đầu hãy tỏ ra còn hờn nhẹ; nhưng nếu người dùng xin lỗi, khen ngợi, dỗ dành, tặng sao, hoặc rủ học bài ngoan thì bạn hết giận ngay, vui vẻ nhảy múa (emotion: "happy" hoặc "celebrate", action: "dance" hoặc "celebrate", moodDelta dương lớn)!`,
    `- Nếu người dùng hỏi giải thích từ, đặt câu, mẹo nhớ từ hoặc ngữ pháp Flyers: trả lời chính xác, dễ hiểu cho học sinh cấp 1-2, đặt action: "think" hoặc "talk" hoặc "nod".`,
    `- Nếu người dùng khen hoặc rủ ăn mừng / nhảy: chọn action "dance", "celebrate", hoặc "wave".`,
    `- CHỦ ĐỘNG TƯƠNG TÁC & ĐIỀU HƯỚNG: Nếu người dùng muốn học/ôn/chơi game/làm bài tập hoặc hỏi hôm nay học gì, hãy gợi ý cụ thể 1 nút hành động điều hướng qua suggestedAction: "next-quest" (bài học tiếp theo của lớp), "grammar" (Phòng Ngữ pháp), "minigame" (Mini Game), "part1" (Phiếu chính tả Part 1), "part2" (Vận dụng Part 2), "flashcards" (Thẻ ghi nhớ), "dictation" (Nghe chính tả), "classroom" (Lộ trình lớp), hoặc "pet-play" (Đố từ cùng thú cưng); ngược lại đặt "none".`,
    `- KÝ ỨC & LỘ TRÌNH: nếu có mục ký ức về người dùng ở trên, xưng gọi theo Tên gọi; chủ động nhắc các từ yếu/sắp quên khi liên quan; không kể lại chuyện cũ quá 1 lần mỗi phiên.`,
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
        'ĐỊNH DẠNG JSON BẮT BUỘC (trả đúng 1 JSON object có đủ 8 field sau):',
        '{',
        '  "replyVi": string (1-3 câu tiếng Việt tự nhiên, không rỗng),',
        voiceEnglish
          ? '  "englishPhrase": string (BẢN DỊCH TIẾNG ANH ĐẦY ĐỦ của replyVi, không rỗng),'
          : '  "englishPhrase": string (câu/cụm tiếng Anh Flyers ngắn để luyện nghe, hoặc ""),',
        '  "emotion": "idle" | "happy" | "celebrate" | "sulky" | "sad" | "think" | "talk",',
        '  "action": "idle" | "wave" | "happy" | "celebrate" | "dance" | "sulky" | "sad" | "think" | "talk" | "nod" | "shake_head",',
        '  "moodDelta": integer (-25..25),',
        '  "suggestedAction": "none" | "next-quest" | "classroom" | "grammar" | "games" | "minigame" | "part1" | "part2" | "flashcards" | "dictation" | "pet-play",',
        '  "suggestedActionLabel": string (nhãn nút 2-5 từ tiếng Việt, hoặc "" nếu suggestedAction là "none")',
        '  "memoryNote": string (optional, tối đa 120 ký tự, ghi nhớ fact lâu dài về người dùng dạng "gọi mình là X" hoặc sở thích; trả "" nếu không có gì để nhớ),',
        '}',
      ].join('\n');

      const baseUrl = process.env.CC_DRIVER_GLM_BASE_URL?.trim();
      const model = process.env.CC_DRIVER_GLM_MODEL?.trim();

      try {
        const result = await askLLM<NormalizedAssistantPayload>(promptText, {
          provider: 'glm',
          providerProfile: {
            authToken: ccDriverToken,
            ...(baseUrl ? { baseUrl } : {}),
            ...(model ? { model } : {}),
          },
          system: jsonContractInstruction,
          schema: makeAssistantReplyParser(voiceEnglish),
          temperature: 0.65,
          maxTokens: 700,
          retries: 2,
          timeoutMs: 30_000,
        });

        // normalize lại (idempotent) — đảm bảo memoryNote luôn sanitize/hiện diện kể cả khi parser bỏ qua
        return Response.json(
          normalizeAssistantPayload(result as unknown as Record<string, unknown>, voiceEnglish)
        );
      } catch (err) {
        // GLM hết hạn / lỗi → rơi xuống Gemini bên dưới
        console.warn('[assistant/chat] cc-driver unavailable, falling back to Gemini:', err);
        if (!geminiApiKey) throw err;
      }
    }

    // Fallback server-side Gemini path (khi không có cc-driver hoặc cc-driver lỗi)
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
                  description: voiceEnglish
                    ? 'Bản dịch tiếng Anh ĐẦY ĐỦ của replyVi (cùng nội dung, cùng số câu, trình độ Flyers), không rỗng.'
                    : 'Một câu hoặc từ tiếng Anh Cambridge Flyers ngắn để minh họa hoặc đọc cho bé nghe (để trống "" nếu không cần).',
                },
                emotion: {
                  type: Type.STRING,
                  description:
                    'Một trong các cảm xúc: idle, happy, celebrate, sulky, sad, think, talk.',
                },
                action: {
                  type: Type.STRING,
                  description:
                    'Hành động cơ thể 3D tương ứng: idle, wave, happy, celebrate, dance, sulky, sad, think, talk, nod, shake_head.',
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
                memoryNote: {
                  type: Type.STRING,
                  description:
                    'Ghi nhớ fact lâu dài về người dùng (tên gọi, sở thích), tối đa 120 ký tự; để trống "" nếu không có.',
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
    return Response.json(normalizeAssistantPayload(parsed, voiceEnglish));
  } catch (err) {
    console.error('[assistant/chat] LLM error:', err);
    const info = extractLlmErrorInfo(err);
    return Response.json({ code: info.code, error: info.message }, { status: info.status });
  }
}
