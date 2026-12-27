import { askLLM, type SafeParser } from 'wakii-cc-driver';
import {
  ALL_ASSISTANT_TRIGGERS,
  type AssistantActionTrigger,
  type CompanionEvent,
  isValidAssistantTrigger,
  validateToolGapRequest,
  type ToolGapRequest,
} from '../../../../src/types/lessonKit';
import { extractJsonObject, getGeminiClients } from '../../../../src/server/geminiClient';

const VALID_MOODS = new Set([
  'idle',
  'happy',
  'celebrate',
  'think',
  'talk',
  'wave',
  'dance',
  'sulky',
  'sad',
]);

export interface StudioAssistantResponse {
  speech: string;
  englishPhrase: string;
  mood: string;
  quick_replies: string[];
  action: AssistantActionTrigger | 'none';
  advanceStep?: boolean;
  rewrite_feedback?: {
    layer1_validation: string;
    layer2_errors: Array<{ category: string; detail: string }>;
    layer3_natural_rewrite: string;
  } | null;
  recurring_error_category?: string | null;
  tool_gap_request?: ToolGapRequest | null;
}

function clampStr(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function normalizeResponse(raw: Record<string, unknown>): StudioAssistantResponse {
  const moodRaw = clampStr(raw.mood, 24);
  const moodMap: Record<string, string> = {
    curious_encouraging: 'think',
    excited: 'celebrate',
    guiding: 'talk',
    attentive: 'talk',
    proud: 'happy',
  };
  const mappedMood = moodMap[moodRaw] || moodRaw;
  const mood = VALID_MOODS.has(mappedMood) ? mappedMood : 'talk';

  const actionRaw = clampStr(raw.action, 48);
  const action: AssistantActionTrigger | 'none' = isValidAssistantTrigger(actionRaw)
    ? actionRaw
    : 'none';

  const quickReplies = Array.isArray(raw.quick_replies)
    ? raw.quick_replies
        .map((q) => clampStr(q, 56))
        .filter(Boolean)
        .slice(0, 3)
    : [];

  let rewriteFeedback: StudioAssistantResponse['rewrite_feedback'] = null;
  if (raw.rewrite_feedback && typeof raw.rewrite_feedback === 'object' && !Array.isArray(raw.rewrite_feedback)) {
    const rf = raw.rewrite_feedback as Record<string, unknown>;
    const errors = Array.isArray(rf.layer2_errors)
      ? rf.layer2_errors
          .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
          .slice(0, 3)
          .map((e) => ({
            category: clampStr(e.category, 32) || 'Ngữ pháp',
            detail: clampStr(e.detail, 180),
          }))
          .filter((e) => e.detail)
      : [];
    const l1 = clampStr(rf.layer1_validation, 220);
    const l3 = clampStr(rf.layer3_natural_rewrite, 220);
    if (l1 || l3 || errors.length > 0) {
      rewriteFeedback = {
        layer1_validation: l1 || 'Bạn đã truyền đạt rõ ý chính của mình!',
        layer2_errors: errors,
        layer3_natural_rewrite: l3,
      };
    }
  }

  let toolGap: ToolGapRequest | null = null;
  if (raw.tool_gap_request && typeof raw.tool_gap_request === 'object') {
    const check = validateToolGapRequest(raw.tool_gap_request);
    if (check.valid) {
      toolGap = raw.tool_gap_request as ToolGapRequest;
    }
  }

  return {
    speech: clampStr(raw.speech, 420) || 'Mình đã sẵn sàng trên bảng. Bạn thử trả lời câu hỏi này nhé!',
    englishPhrase: clampStr(raw.englishPhrase, 180),
    mood,
    quick_replies: quickReplies,
    action,
    advanceStep: Boolean(raw.advanceStep),
    rewrite_feedback: rewriteFeedback,
    recurring_error_category: clampStr(raw.recurring_error_category, 40) || null,
    tool_gap_request: toolGap,
  };
}

const studioParser: SafeParser<StudioAssistantResponse> = {
  safeParse(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { success: false, error: { message: 'Output phải là JSON object.' } };
    }
    const obj = value as Record<string, unknown>;
    if (typeof obj.speech !== 'string' || !obj.speech.trim()) {
      return { success: false, error: { message: 'Thiếu trường speech.' } };
    }
    return { success: true, data: normalizeResponse(obj) };
  },
};

interface StudioRequestBody {
  message?: string;
  event?: CompanionEvent;
  history?: Array<{ sender: 'user' | 'assistant'; text: string }>;
  context?: {
    kitTitle?: string;
    stepId?: string;
    lessonStep?: string;
    headline?: string;
    targetVocabulary?: string[];
    errorCountOnStep?: number;
    audioReplayCount?: number;
  };
}

export async function POST(req: Request) {
  let body: StudioRequestBody = {};
  try {
    body = ((await req.json()) || {}) as StudioRequestBody;
  } catch {
    body = {};
  }

  const ccDriverToken =
    process.env.CC_DRIVER_GLM_AUTH_TOKEN?.trim() ||
    process.env.ANTHROPIC_AUTH_TOKEN?.trim() ||
    '';
  const clients = getGeminiClients();

  if (!ccDriverToken && !clients) {
    return Response.json(
      {
        code: 'MISSING_API_KEY',
        error: 'Chưa cấu hình GEMINI_API_KEY hoặc CC_DRIVER_GLM_AUTH_TOKEN trong Settings > Secrets.',
      },
      { status: 503 }
    );
  }

  const message = clampStr(body.message, 800);
  const event = body.event;
  if (!message && !event) {
    return Response.json({ error: 'Thiếu tin nhắn hoặc sự kiện.' }, { status: 400 });
  }

  const ctx = body.context || {};
  const historyLines = Array.isArray(body.history)
    ? body.history
        .slice(-6)
        .map((h) => `${h.sender === 'assistant' ? 'Teacher' : 'Learner'}: ${clampStr(h.text, 240)}`)
    : [];

  const systemInstruction = [
    'ROLE & PERSONA: You are the enthusiastic, proactive 3D English Teacher & Companion on the Natalie platform for Vietnamese adult/beginner-to-TOEIC learners. Speak warmly and professionally ("mình" - "bạn", never childish tone).',
    'MINIMAL UI (ASSISTANT-FIRST): There are no complex menus or tool buttons on the student screen. You control the single central Interactive Whiteboard via structured JSON output.',
    'GUIDED DISCOVERY & SAFETY NET: Do NOT translate immediately or dump dry grammar rules. Praise effort first, ask short Concept Questions, and keep speech concise (max 2 short Vietnamese sentences). If [EVENT: REPEATED_ERROR_2X] occurs, step back and zoom/highlight ONE Lego piece, timeline cue, or clock arrow using HIGHLIGHT_WHITEBOARD_LEGO, DRAW_WHITEBOARD_TIMELINE, or DRAW_WHITEBOARD_CLOCK.',
    'CHALKBOARD VISUALS: Use DRAW_WHITEBOARD_CLOCK for time expressions (after: 12->6 clockwise; to: 12->11,10->6 counter-clockwise) with pronunciation board cues like 1:40 -> 20 2 2. Use DRAW_WHITEBOARD_TIMELINE for interrupting "when" clauses or goal progression.',
    'FLOWS: (1) 5-step Lesson Flow (Vocabulary/Lego -> Variant Conversation -> Language Booster/Just-in-time Grammar -> Audio Lab -> Confidence/Rewrite/Can-Do), (2) Event-Driven Interventions, (3) 3-Layer Rewrite Grader on [EVENT: REWRITE_SUBMITTED] (Validate -> Pinpoint max 3 errors -> Natural Rewrite), (4) Review Unit Video Cloze, (5) Detect genuine tool gaps (optional tool_gap_request).',
    `VALID ACTIONS (use one or "none"): ${ALL_ASSISTANT_TRIGGERS.join(', ')}, none.`,
    'OUTPUT EXACTLY ONE JSON OBJECT:',
    '{"speech":"...","englishPhrase":"...","mood":"idle|happy|celebrate|think|talk|wave|dance","quick_replies":["max 3 short chips"],"action":"TRIGGER_OR_none","advanceStep":false,"rewrite_feedback":null,"recurring_error_category":null,"tool_gap_request":null}',
    'If grading a rewrite, populate rewrite_feedback: {"layer1_validation":"...","layer2_errors":[{"category":"Collocation|Ngữ pháp|Chính tả|Giới từ|Chia thì","detail":"..."}],"layer3_natural_rewrite":"..."} and recurring_error_category.',
  ].join('\n');

  const prompt = [
    `Lesson context: ${clampStr(ctx.kitTitle, 120)} · Step: ${clampStr(ctx.lessonStep, 60)} (${clampStr(ctx.headline, 120)})`,
    ctx.targetVocabulary?.length ? `Target vocabulary: ${ctx.targetVocabulary.join(', ')}` : '',
    typeof ctx.errorCountOnStep === 'number' ? `Errors on current step: ${ctx.errorCountOnStep}` : '',
    typeof ctx.audioReplayCount === 'number' ? `Audio replay count: ${ctx.audioReplayCount}` : '',
    event ? `[EVENT: ${event}]` : '',
    historyLines.length ? `Recent dialogue:\n${historyLines.join('\n')}` : '',
    message ? `Learner says: "${message}"` : 'Respond proactively to the event above.',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    if (ccDriverToken) {
      const result = await askLLM<StudioAssistantResponse>(prompt, {
        provider: 'glm',
        providerProfile: {
          authToken: ccDriverToken,
          ...(process.env.CC_DRIVER_GLM_BASE_URL?.trim()
            ? { baseUrl: process.env.CC_DRIVER_GLM_BASE_URL.trim() }
            : {}),
          ...(process.env.CC_DRIVER_GLM_MODEL?.trim()
            ? { model: process.env.CC_DRIVER_GLM_MODEL.trim() }
            : {}),
        },
        system: systemInstruction,
        schema: studioParser,
        temperature: 0.55,
        maxTokens: 700,
        retries: 1,
        timeoutMs: 25_000,
      });
      return Response.json(result);
    }

    const interaction = await clients!.ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: prompt,
      store: false,
    });
    const outputText = (interaction as { output_text?: string }).output_text || '';
    const parsed = extractJsonObject<Record<string, unknown>>(outputText);
    if (!parsed) {
      return Response.json(
        normalizeResponse({
          speech: outputText.trim().slice(0, 360) || 'Mình hiểu rồi, bạn thử đặt thêm một câu ngắn với cụm từ trên bảng nhé!',
          mood: 'talk',
          action: 'none',
        })
      );
    }
    return Response.json(normalizeResponse(parsed));
  } catch (err) {
    console.error('[/api/studio/assistant] error:', err);
    return Response.json(
      { error: 'Không kết nối được máy chủ AI lúc này. Chế độ trợ lý cục bộ sẽ tiếp tục hỗ trợ bạn.' },
      { status: 502 }
    );
  }
}
