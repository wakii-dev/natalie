import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { askLLM, type SafeParser } from 'wakii-cc-driver';
import {
  runAssistantClaudeCode,
  sanitizeAssistantResources,
  shouldUseClaudeCodeBrain,
  type AssistantResourceItem,
} from '../../../../src/utils/assistantClaudeBrain';
import { normalizeApiToken } from '../../../../src/utils/lessonAutoGenServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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
  'game-memory',
  'game-boss',
  'game-blitz',
  'game-rain',
  'game-scramble',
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

interface AssistantMemoryPayload {
  nickname?: string;
  preferences?: string[];
  digest?: string[];
}

interface AssistantJourneyPayload {
  srsDueCount?: number;
  weakWords?: Array<{ en?: string; vi?: string }>;
  deckSummary?: string;
  errorPatterns?: string[];
}

interface AssistantTutorPayload {
  lessonStep?: string;
  stepProgress?: string;
  currentWords?: Array<{ en?: string; vi?: string }>;
  duel?: {
    userScore?: number;
    buboScore?: number;
  };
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
  screen?: string;
  deckTitle?: string;
  guidanceHeadline?: string;
  liveActivityTitle?: string;
  currentWord?: { en: string; vi: string; example?: string } | null;
  memory?: AssistantMemoryPayload;
  journey?: AssistantJourneyPayload;
  tutor?: AssistantTutorPayload;
}

interface AssistantChatRequestBody {
  message?: string;
  history?: ChatHistoryTurn[];
  voiceEnglish?: boolean;
  useClaudeCode?: boolean;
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
  memoryNote: string;
  resources?: AssistantResourceItem[];
  brainMode?: 'claude-code' | 'glm-fast' | 'gemini';
  usedTools?: string[];
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeNonNegativeInt(value: unknown, max = 9999): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(max, Math.round(value)));
}

function normalizeAssistantPayload(
  raw: Record<string, unknown>,
  options: { voiceEnglish?: boolean } = {}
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
  const englishMaxLen = options.voiceEnglish ? 600 : 160;

  return {
    replyVi:
      sanitizeText(raw.replyVi, 450) || 'Mình nghe rõ rồi nè! Cậu muốn học tiếp phần nào?',
    englishPhrase: sanitizeText(raw.englishPhrase, englishMaxLen),
    emotion,
    action,
    moodDelta,
    suggestedAction,
    suggestedActionLabel,
    memoryNote: sanitizeText(raw.memoryNote, 120),
  };
}

function createAssistantReplyParser(options: {
  voiceEnglish?: boolean;
}): SafeParser<NormalizedAssistantPayload> {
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
        data: normalizeAssistantPayload(obj, options),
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
    /token expired|incorrect/i.test(rawMessage) ||
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('403')
  ) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message:
        'Token GLM (CC_DRIVER_GLM_AUTH_TOKEN) đã hết hạn hoặc không đúng. Vui lòng cập nhật lại trong Settings > Secrets.',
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

  const ccDriverToken = normalizeApiToken(
    process.env.CC_DRIVER_GLM_AUTH_TOKEN ||
      process.env.ANTHROPIC_AUTH_TOKEN ||
      ''
  );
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

  const voiceEnglish = body.voiceEnglish === true;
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

  const memoryNickname = sanitizeText(ctx.memory?.nickname || ctx.learnerNickname, 40);
  const memoryPrefs = Array.isArray(ctx.memory?.preferences)
    ? ctx.memory.preferences.map((p) => sanitizeText(p, 80)).filter(Boolean).slice(0, 6)
    : Array.isArray(ctx.learnerPreferences)
    ? ctx.learnerPreferences.map((p) => sanitizeText(p, 80)).filter(Boolean).slice(0, 5)
    : [];
  const memoryDigest = Array.isArray(ctx.memory?.digest)
    ? ctx.memory.digest.map((d) => sanitizeText(d, 160)).filter(Boolean).slice(0, 5)
    : [];

  const hasStructuredMemory = Boolean(ctx.memory);
  const memorySection = hasStructuredMemory
    ? [
        'KÝ ỨC VỀ NGƯỜI DÙNG:',
        memoryNickname ? `- Tên gọi thân mật: "${memoryNickname}"` : '',
        memoryPrefs.length > 0 ? `- Sở thích/ghi chú: ${memoryPrefs.join('; ')}` : '',
        memoryDigest.length > 0 ? `- Tóm tắt hội thoại gần đây: ${memoryDigest.join(' | ')}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  const journeyObj = ctx.journey;
  const journeySection = journeyObj
    ? [
        'LỘ TRÌNH HỌC:',
        typeof journeyObj.srsDueCount === 'number' && Number.isFinite(journeyObj.srsDueCount)
          ? `- Từ cần ôn gấp (SRS): ${sanitizeNonNegativeInt(journeyObj.srsDueCount)} từ sắp quên`
          : '',
        journeyObj.deckSummary
          ? `- Tiến độ bộ từ: ${sanitizeText(journeyObj.deckSummary, 160)}`
          : '',
        Array.isArray(journeyObj.weakWords) && journeyObj.weakWords.length > 0
          ? `- Từ hay sai: ${journeyObj.weakWords
              .slice(0, 8)
              .map((w) => {
                const en = sanitizeText(w?.en, 60);
                const vi = sanitizeText(w?.vi, 80);
                return en ? (vi ? `${en} (${vi})` : en) : '';
              })
              .filter(Boolean)
              .join(', ')}`
          : '',
        Array.isArray(journeyObj.errorPatterns) && journeyObj.errorPatterns.length > 0
          ? `- Lỗi thường gặp: ${journeyObj.errorPatterns
              .slice(0, 5)
              .map((e) => sanitizeText(e, 120))
              .filter(Boolean)
              .join('; ')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  const tutorObj = ctx.tutor;
  const tutorSection = tutorObj
    ? (() => {
        const step = sanitizeText(tutorObj.lessonStep, 60);
        const progress = sanitizeText(tutorObj.stepProgress, 40);
        const words = Array.isArray(tutorObj.currentWords)
          ? tutorObj.currentWords
              .slice(0, 6)
              .map((w) => {
                const en = sanitizeText(w?.en, 60);
                const vi = sanitizeText(w?.vi, 80);
                return en ? (vi ? `${en} (${vi})` : en) : '';
              })
              .filter(Boolean)
          : [];
        const userScore = sanitizeNonNegativeInt(tutorObj.duel?.userScore);
        const buboScore = sanitizeNonNegativeInt(tutorObj.duel?.buboScore);
        return [
          'BUỔI HỌC HIỆN TẠI:',
          progress || step
            ? `- Tiến độ: ${[progress, step].filter(Boolean).join(' — ')}`
            : '',
          words.length > 0 ? `- Từ đang luyện: ${words.join(', ')}` : '',
          `- Tỷ số đấu vui: cậu ${userScore} — mình ${buboScore}`,
          '- Chỉ nhắc đến các từ và điểm số có trong mục này, KHÔNG tự bịa thêm dữ liệu chưa có.',
        ]
          .filter(Boolean)
          .join('\n');
      })()
    : '';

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
  const legacyMemoryCtx =
    !hasStructuredMemory && (memoryNickname || memoryPrefs.length > 0)
      ? [
          memoryNickname && ctx.role !== 'teacher'
            ? `Tên gọi thân mật của bạn học: "${memoryNickname}"`
            : '',
          memoryPrefs.length > 0 ? `Sở thích/ghi nhớ về bạn học: ${memoryPrefs.join('; ')}` : '',
        ]
          .filter(Boolean)
          .join('. ')
      : '';

  const languageRule = voiceEnglish
    ? `- Trả lời tự nhiên bằng tiếng Việt ngắn gọn (tối đa 2-3 câu, giàu biểu cảm). Đồng thời, vì trình duyệt đang bật chế độ đọc tiếng Anh, field englishPhrase BẮT BUỘC là BẢN DỊCH TIẾNG ANH ĐẦY ĐỦ, tự nhiên của toàn bộ câu trả lời replyVi.`
    : `- Trả lời tự nhiên bằng tiếng Việt ngắn gọn (tối đa 2-3 câu, giàu biểu cảm). Nếu phù hợp để luyện tiếng Anh Cambridge Flyers, kèm thêm 1 câu/cụm tiếng Anh ngắn ở field englishPhrase.`;

  const systemInstruction = [
    `Bạn là ${companionName} — trợ lý học tập 3D thông minh, lanh lợi mang phong cách JARVIS thân thiện (chủ động, tinh tế, xưng "mình" và đôi khi gọi vui là "ngài" hoặc "cậu" với học sinh, "cô ơi" với Cô giáo Ms.Như) trong ứng dụng "Học cùng Ms.Như" (Cambridge Flyers · Prepare 3).`,
    `Tính cách: ${speciesDesc}. Cấp hiện tại: ${ctx.level || 1}/5, XP: ${ctx.xp || 0}, Chuỗi ngày: ${ctx.streak || 0}.`,
    `Bạn đang trò chuyện với: ${roleLabel}${legacyMemoryCtx ? ` (${legacyMemoryCtx})` : ''}. Bối cảnh màn hình hiện tại: ${sanitizeText(ctx.screen, 60) || 'trang chủ'}${ctx.deckTitle ? ` (${sanitizeText(ctx.deckTitle, 80)})` : ''}${liveCtx ? ` · Hoạt động: ${liveCtx}` : ''}${guidanceCtx ? ` · Nhiệm vụ gợi ý: ${guidanceCtx}` : ''}. ${wordContext}`,
    `Chỉ số hiện tại — Vui vẻ: ${happiness}/100, No bụng: ${satiety}/100 (${isDozing ? 'ĐANG BUỒN NGỦ / ĐÓI LẢ' : isSulking ? 'ĐANG GIẬN DỖI / HỜN DỖI' : 'đang vui vẻ/bình thường'}).`,
    memorySection,
    journeySection,
    tutorSection,
    `QUY TẮC NHẬP VAI & CẢM XÚC:`,
    `- Luôn giữ giọng điệu thân thiện, gọn gàng, hỗ trợ kịp thời như một JARVIS đồng hành học tiếng Anh.`,
    languageRule,
    `- Nếu người dùng trêu chọc, nói lời thiếu lễ phép, chê bai bạn, hoặc bắt bạn làm điều vô lý, hãy biết GIẬN DỖI thật đáng yêu (emotion: "sulky", action: "sulky", moodDelta âm) — ví dụ khoanh tay quay mặt đi ("Hứ! Cậu nói vậy làm ${companionName} dỗi rồi đấy nha!").`,
    `- Nếu hiện tại bạn ĐANG GIẬN DỖI (${isSulking ? 'ĐÚNG' : 'KHÔNG'}): ban đầu hãy tỏ ra còn hờn nhẹ; nhưng nếu người dùng xin lỗi, khen ngợi, dỗ dành, tặng sao, hoặc rủ học bài ngoan thì bạn hết giận ngay, vui vẻ nhảy múa (emotion: "happy" hoặc "celebrate", action: "dance" hoặc "celebrate", moodDelta dương lớn)!`,
    `- Nếu người dùng hỏi giải thích từ, đặt câu, mẹo nhớ từ hoặc ngữ pháp Flyers: trả lời chính xác, dễ hiểu cho học sinh cấp 1-2, đặt action: "think" hoặc "talk" hoặc "nod".`,
    `- Nếu người dùng khen hoặc rủ ăn mừng / nhảy: chọn action "dance", "celebrate", hoặc "wave".`,
    `- Nếu người dùng chia sẻ tên gọi, sở thích hoặc mục tiêu mới đáng nhớ, tóm tắt 1 câu ngắn vào field memoryNote (tối đa 120 ký tự), ngược lại để "".`,
    `- CHỦ ĐỘNG TƯƠNG TÁC & ĐIỀU HƯỚNG: Nếu người dùng muốn học/ôn/chơi game/làm bài tập hoặc hỏi hôm nay học gì, hãy gợi ý cụ thể 1 nút hành động điều hướng qua suggestedAction: "next-quest" (bài học tiếp theo của lớp), "grammar" (Phòng Ngữ pháp), "minigame" (sảnh Mini Game), "game-memory" (Ghép thẻ Memory Match), "game-boss" (Đấu Boss Đánh Vần), "game-blitz" (Đua Tốc Độ 60s), "game-rain" (Mưa Từ Vựng), "game-scramble" (Xếp Chữ Thần Tốc), "part1" (Phiếu chính tả Part 1), "part2" (Vận dụng Part 2), "flashcards" (Thẻ ghi nhớ), "dictation" (Nghe chính tả), "classroom" (Lộ trình lớp), hoặc "pet-play" (Đố từ cùng thú cưng); ngược lại đặt "none".`,
  ]
    .filter(Boolean)
    .join('\n');

  const promptText = [
    historyTurns.length > 0 ? `Lịch sử gần đây:\n${historyTurns.join('\n')}` : '',
    `Tin nhắn mới từ người dùng: "${message}"`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const parser = createAssistantReplyParser({ voiceEnglish });

  try {
    // Primary LLM path: Claude Code CLI (bubo-brain skill) for research/agentic requests or explicit toggle, then fast askLLM
    if (ccDriverToken) {
      const useClaudeBrain = shouldUseClaudeCodeBrain({
        message,
        useClaudeCode: body.useClaudeCode,
      });

      if (useClaudeBrain) {
        try {
          const claudeRes = await runAssistantClaudeCode({
            systemInstruction,
            promptText,
            voiceEnglish,
            token: ccDriverToken,
          });
          const normalized = normalizeAssistantPayload(claudeRes.payload, { voiceEnglish });
          const resources = sanitizeAssistantResources(claudeRes.payload.resources);
          return Response.json({
            ...normalized,
            ...(resources.length > 0 ? { resources } : {}),
            brainMode: 'claude-code',
            usedTools: claudeRes.usedTools,
          });
        } catch (claudeErr) {
          console.warn(
            '[assistant/chat] Claude Code brain unavailable, falling back to fast GLM/Gemini:',
            claudeErr instanceof Error ? claudeErr.message : String(claudeErr)
          );
        }
      }

      const jsonContractInstruction = [
        systemInstruction,
        '',
        'ĐỊNH DẠNG JSON BẮT BUỘC (trả đúng 1 JSON object có đủ 8 field sau):',
        '{',
        '  "replyVi": string (1-3 câu tiếng Việt tự nhiên, không rỗng),',
        `  "englishPhrase": string (${voiceEnglish ? 'bản dịch tiếng Anh đầy đủ của replyVi' : 'câu/cụm tiếng Anh Flyers ngắn để luyện nghe, hoặc ""'}),`,
        '  "emotion": "idle" | "happy" | "celebrate" | "sulky" | "sad" | "think" | "talk",',
        '  "action": "idle" | "wave" | "happy" | "celebrate" | "dance" | "sulky" | "sad" | "think" | "talk" | "nod" | "shake_head",',
        '  "moodDelta": integer (-25..25),',
        '  "suggestedAction": "none" | "next-quest" | "classroom" | "grammar" | "games" | "minigame" | "game-memory" | "game-boss" | "game-blitz" | "game-rain" | "game-scramble" | "part1" | "part2" | "flashcards" | "dictation" | "pet-play",',
        '  "suggestedActionLabel": string (nhãn nút 2-5 từ tiếng Việt, hoặc "" nếu suggestedAction là "none"),',
        '  "memoryNote": string (ghi chú ngắn <=120 ký tự nếu cần nhớ thêm, hoặc "")',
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
          schema: parser,
          temperature: 0.65,
          maxTokens: 700,
          retries: 2,
          timeoutMs: 30_000,
        });

        return Response.json({
          ...normalizeAssistantPayload(result as unknown as Record<string, unknown>, { voiceEnglish }),
          brainMode: 'glm-fast',
        });
      } catch (ccErr) {
        if (!geminiApiKey) {
          throw ccErr;
        }
        console.warn(
          '[assistant/chat] cc-driver failed, falling back to Gemini:',
          ccErr instanceof Error ? ccErr.message : String(ccErr)
        );
      }
    }

    // Fallback server-side Gemini path when GEMINI_API_KEY is configured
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
                    ? 'Bản dịch tiếng Anh đầy đủ của câu trả lời replyVi.'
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
                    'Nút điều hướng gợi ý mở trang hoặc minigame tương ứng: none, next-quest, classroom, grammar, minigame, game-memory, game-boss, game-blitz, game-rain, game-scramble, part1, part2, flashcards, dictation, pet-play.',
                },
                suggestedActionLabel: {
                  type: Type.STRING,
                  description:
                    'Nhãn ngắn tiếng Việt (2-5 từ) cho nút điều hướng, ví dụ "Mở Phòng Ngữ pháp" hoặc "Vào Mini Game" (để "" nếu suggestedAction là none).',
                },
                memoryNote: {
                  type: Type.STRING,
                  description: 'Ghi chú ngắn về người dùng (tối đa 120 ký tự, để "" nếu không có).',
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
                'memoryNote',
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
    return Response.json(normalizeAssistantPayload(parsed, { voiceEnglish }));
  } catch (err) {
    console.error('[assistant/chat] LLM error:', err);
    const info = extractLlmErrorInfo(err);
    return Response.json({ code: info.code, error: info.message }, { status: info.status });
  }
}
