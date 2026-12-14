import { createHmac } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ClaudeDriver, type DriverOptions, type DriverResult } from 'wakii-cc-driver';
import {
  extractJsonObjectFromAgentOutput,
  validateGeneratedLessonBundle,
  type GeneratedLessonBundle,
} from './lessonMedia';

export interface LessonAutoGenRequest {
  topic: string;
  unitLabel: string;
  className: string;
  gradeLevel: string;
  vocabCount: number;
  includeWeb: boolean;
  includeImages: boolean;
  includeAudio: boolean;
  includeVideo: boolean;
  includeWorksheet: boolean;
  extraNotes: string;
}

export interface LessonSseStatusEvent {
  type: 'status';
  phase: 'starting' | 'researching' | 'designing' | 'validating';
  message: string;
}

export interface LessonSseToolEvent {
  type: 'tool';
  tool: string;
  summary: string;
}

export interface LessonSseThoughtEvent {
  type: 'thought';
  text: string;
}

export interface LessonSseResultEvent {
  type: 'result';
  bundle: GeneratedLessonBundle;
  meta: {
    numTurns: number;
    totalCostUsd: number;
    usedTools: string[];
  };
}

export interface LessonSseErrorEvent {
  type: 'error';
  code: string;
  error: string;
}

export type LessonSseEvent =
  | LessonSseStatusEvent
  | LessonSseToolEvent
  | LessonSseThoughtEvent
  | LessonSseResultEvent
  | LessonSseErrorEvent;

function cleanPromptText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeLessonAutoGenRequest(raw: unknown): LessonAutoGenRequest {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};

  const topic = cleanPromptText(obj.topic, 300);
  if (topic.length < 2) {
    throw new Error('Vui lòng nhập chủ đề bài học (ít nhất 2 ký tự).');
  }

  const rawCount = Number(obj.vocabCount);
  const vocabCount = Number.isFinite(rawCount)
    ? Math.max(4, Math.min(16, Math.round(rawCount)))
    : 8;

  return {
    topic,
    unitLabel: cleanPromptText(obj.unitLabel, 60),
    className: cleanPromptText(obj.className, 80) || 'Cambridge Flyers',
    gradeLevel: cleanPromptText(obj.gradeLevel, 80) || 'Học sinh Tiểu học / THCS (A2 Flyers)',
    vocabCount,
    includeWeb: obj.includeWeb !== false,
    includeImages: obj.includeImages !== false,
    includeAudio: obj.includeAudio !== false,
    includeVideo: obj.includeVideo !== false,
    includeWorksheet: Boolean(obj.includeWorksheet),
    extraNotes: cleanPromptText(obj.extraNotes, 600),
  };
}

export function resolveClaudeBinaryPath(cwd: string = process.cwd()): string {
  const candidates = [
    join(cwd, 'node_modules', '.bin', 'claude'),
    join(cwd, 'node_modules', '@anthropic-ai', 'claude-code-linux-x64', 'claude'),
    join(cwd, 'node_modules', '@anthropic-ai', 'claude-code-linux-arm64', 'claude'),
    join(cwd, 'node_modules', '@anthropic-ai', 'claude-code-linux-x64-musl', 'claude'),
    join(cwd, 'node_modules', '@anthropic-ai', 'claude-code-linux-arm64-musl', 'claude'),
    join(cwd, 'node_modules', '@anthropic-ai', 'claude-code-darwin-arm64', 'claude'),
    join(cwd, 'node_modules', '@anthropic-ai', 'claude-code-darwin-x64', 'claude'),
    join(cwd, 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe'),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return 'claude';
}

export function hasLocalClaudeBinary(cwd: string = process.cwd()): boolean {
  return resolveClaudeBinaryPath(cwd) !== 'claude';
}

export function buildLessonArchitectPrompt(req: LessonAutoGenRequest): string {
  const mediaFlags = [
    req.includeWeb ? 'web' : '',
    req.includeImages ? 'image' : '',
    req.includeAudio ? 'audio' : '',
    req.includeVideo ? 'video' : '',
  ]
    .filter(Boolean)
    .join(',');

  const lines = [
    `Hãy thiết kế một bài học tiếng Anh sinh động, linh hoạt theo yêu cầu của giáo viên:`,
    `- Chủ đề / Yêu cầu chính: ${req.topic}`,
    req.unitLabel ? `- Nhãn Unit / Buổi học: ${req.unitLabel}` : `- Hãy tự đặt unitLabel ngắn gọn phù hợp (<= 40 ký tự).`,
    `- Lớp học: ${req.className}`,
    `- Trình độ mục tiêu: ${req.gradeLevel}`,
    `- Số từ vựng trọng tâm mong muốn: khoảng ${req.vocabCount} từ/cụm từ`,
    `- Tài nguyên Internet cần tìm: ${mediaFlags || 'web'}`,
    `- Tạo kèm Worksheet kiểm tra cuối bài: ${req.includeWorksheet ? 'CÓ (6-8 câu hỏi đa dạng mcq/fill/sentence gắn với nội dung & video vừa tìm)' : 'KHÔNG (để worksheetQuestions là [])'}`,
    req.extraNotes ? `- Ghi chú sư phạm thêm của giáo viên: ${req.extraNotes}` : '',
    '',
    `BẮT BUỘC thực hiện đúng quy trình trong skill lesson-architect:`,
    mediaFlags
      ? `1. Chạy 1 lệnh Bash với \`node tools/lesson-kit/research.mjs research --topic "<English keywords>" --words "<${req.vocabCount} English words comma separated>" --media "${mediaFlags}"\` để thu thập dữ liệu & URL thật.`
      : `1. Thiết kế trực tiếp dựa trên kiến thức sư phạm chuẩn.`,
    `2. TUYỆT ĐỐI không tự bịa URL. Chỉ dùng URL ảnh/audio/video/web do \`research.mjs\` trả về.`,
    `3. Nhúng các media phù hợp vào trong Markdown \`content\` bằng đúng cú pháp dòng riêng: \`![Mô tả](url)\`, \`[audio:Tên audio](url)\`, \`[video:Tiêu đề video](youtube_url)\`.`,
    `4. Gắn \`image\` (URL đã kiểm chứng) và \`ipa\` cho từng từ trong \`vocabItems\` nếu có trong kết quả tool.`,
    `5. Trả lời cuối cùng CHỈ bằng 1 JSON object hợp lệ (không thêm chữ giải thích ngoài JSON).`,
  ];

  return lines.filter(Boolean).join('\n');
}

export function summarizeToolUse(toolName: string, input: Record<string, unknown>): string {
  if (toolName === 'Bash') {
    const cmd = typeof input.command === 'string' ? input.command : '';
    if (cmd.includes('research.mjs')) {
      return 'Đang tra cứu kiến thức Internet, ảnh minh họa, phát âm và video giáo dục...';
    }
    return 'Đang chạy công cụ kiểm tra dữ liệu bài học...';
  }
  if (toolName === 'Read') {
    return 'Đang đọc hướng dẫn thiết kế bài học (lesson-architect skill)...';
  }
  return `Đang dùng công cụ ${toolName}...`;
}

export function normalizeApiToken(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/^Bearer\s+/i, '')
    .trim();
}

export interface DetectedGlmEndpoint {
  ok: boolean;
  provider: 'glm' | 'claude';
  baseUrl: string;
  model: string;
  haikuModel: string;
  token: string;
  tokenSource: string;
  diagnostics: string[];
}

async function probeAnthropicMessagesEndpoint(params: {
  baseUrl: string;
  model: string;
  token: string;
  useXApiKeyOnly?: boolean;
}): Promise<{ ok: boolean; status: number; body: string }> {
  const url = `${params.baseUrl.replace(/\/+$/, '')}/v1/messages`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'anthropic-version': '2023-06-01',
    'x-api-key': params.token,
  };
  if (!params.useXApiKeyOnly) {
    headers.Authorization = `Bearer ${params.token}`;
  }
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: params.model,
      max_tokens: 16,
      messages: [{ role: 'user', content: 'Reply OK' }],
    }),
    signal: AbortSignal.timeout(8_000),
  });
  const body = (await res.text().catch(() => '')).slice(0, 200);
  return { ok: res.ok, status: res.status, body };
}

async function probeOpenAiChatEndpoint(params: {
  baseUrl: string;
  model: string;
  token: string;
}): Promise<{ ok: boolean; status: number; body: string }> {
  const url = `${params.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.token}`,
    },
    body: JSON.stringify({
      model: params.model,
      max_tokens: 16,
      messages: [{ role: 'user', content: 'Reply OK' }],
    }),
    signal: AbortSignal.timeout(8_000),
  });
  const body = (await res.text().catch(() => '')).slice(0, 200);
  return { ok: res.ok, status: res.status, body };
}

export async function detectWorkingGlmConfig(
  tokenOverride?: string
): Promise<DetectedGlmEndpoint> {
  const customBaseUrl = process.env.CC_DRIVER_GLM_BASE_URL?.trim();
  const model = process.env.CC_DRIVER_GLM_MODEL?.trim() || 'glm-4.6';
  const haikuModel = process.env.ANTHROPIC_DEFAULT_HAIKU_MODEL?.trim() || 'glm-4.5-air';

  const candidates: Array<{ source: string; token: string }> = [];
  const pushCandidate = (source: string, raw: string | undefined) => {
    const cleaned = normalizeApiToken(raw);
    if (cleaned && !candidates.some((c) => c.token === cleaned)) {
      candidates.push({ source, token: cleaned });
    }
  };

  if (tokenOverride) pushCandidate('override', tokenOverride);
  pushCandidate('CC_DRIVER_GLM_AUTH_TOKEN', process.env.CC_DRIVER_GLM_AUTH_TOKEN);
  pushCandidate('ANTHROPIC_AUTH_TOKEN', process.env.ANTHROPIC_AUTH_TOKEN);
  pushCandidate('ZAI_API_KEY', process.env.ZAI_API_KEY);
  pushCandidate('GLM_API_KEY', process.env.GLM_API_KEY);
  pushCandidate('BIGMODEL_API_KEY', process.env.BIGMODEL_API_KEY);
  pushCandidate('ZHIPU_API_KEY', process.env.ZHIPU_API_KEY);
  pushCandidate('ANTHROPIC_API_KEY', process.env.ANTHROPIC_API_KEY);

  const diagnostics: string[] = [];

  if (candidates.length === 0) {
    return {
      ok: false,
      provider: 'glm',
      baseUrl: customBaseUrl || 'https://api.z.ai/api/anthropic',
      model,
      haikuModel,
      token: '',
      tokenSource: 'none',
      diagnostics: ['Không tìm thấy biến môi trường CC_DRIVER_GLM_AUTH_TOKEN / ANTHROPIC_AUTH_TOKEN.'],
    };
  }

  const anthropicBases = [
    ...(customBaseUrl ? [customBaseUrl] : []),
    'https://api.z.ai/api/anthropic',
    'https://open.bigmodel.cn/api/anthropic',
  ].filter((v, i, arr) => arr.indexOf(v) === i);

  for (const cand of candidates) {
    if (cand.token.startsWith('sk-ant-')) {
      try {
        const res = await probeAnthropicMessagesEndpoint({
          baseUrl: 'https://api.anthropic.com',
          model: 'claude-3-5-haiku-latest',
          token: cand.token,
          useXApiKeyOnly: true,
        });
        diagnostics.push(`${cand.source} -> api.anthropic.com HTTP ${res.status}`);
        if (res.ok) {
          return {
            ok: true,
            provider: 'claude',
            baseUrl: 'https://api.anthropic.com',
            model: 'claude-sonnet-4-20250514',
            haikuModel: 'claude-3-5-haiku-latest',
            token: cand.token,
            tokenSource: cand.source,
            diagnostics,
          };
        }
      } catch (err) {
        diagnostics.push(`${cand.source} -> api.anthropic.com error: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    for (const base of anthropicBases) {
      for (const testModel of [model, haikuModel, 'glm-4.5']) {
        try {
          const res = await probeAnthropicMessagesEndpoint({
            baseUrl: base,
            model: testModel,
            token: cand.token,
          });
          diagnostics.push(`${cand.source} -> ${base} (${testModel}) HTTP ${res.status}: ${res.body}`);
          if (res.ok) {
            return {
              ok: true,
              provider: 'glm',
              baseUrl: base,
              model: testModel === 'glm-4.5' ? 'glm-4.5' : model,
              haikuModel,
              token: cand.token,
              tokenSource: cand.source,
              diagnostics,
            };
          }
          // Only retry other model names if error suggests model issue rather than 401 auth failure
          if (res.status === 401 || res.status === 403) break;
        } catch (err) {
          diagnostics.push(`${cand.source} -> ${base} error: ${err instanceof Error ? err.message : String(err)}`);
          break;
        }
      }
    }

    // Also probe PaaS OpenAI-compatible endpoints to identify general vs coding-plan keys
    for (const paasBase of [
      'https://api.z.ai/api/coding/paas/v4',
      'https://api.z.ai/api/paas/v4',
      'https://open.bigmodel.cn/api/paas/v4',
    ]) {
      try {
        const res = await probeOpenAiChatEndpoint({
          baseUrl: paasBase,
          model,
          token: cand.token,
        });
        diagnostics.push(`${cand.source} -> ${paasBase} HTTP ${res.status}: ${res.body}`);
      } catch (err) {
        diagnostics.push(`${cand.source} -> ${paasBase} error: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    // Check legacy Zhipu HS256 JWT exchange if key matches <id>.<secret>
    const dotIdx = cand.token.indexOf('.');
    if (dotIdx > 0 && dotIdx < cand.token.length - 1 && cand.token.indexOf('.', dotIdx + 1) === -1) {
      try {
        const keyId = cand.token.slice(0, dotIdx);
        const secret = cand.token.slice(dotIdx + 1);
        const now = Date.now();
        const b64u = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString('base64url');
        const signingInput = `${b64u({ alg: 'HS256', sign_type: 'SIGN' })}.${b64u({ api_key: keyId, exp: now + 300_000, timestamp: now })}`;
        const sig = createHmac('sha256', secret).update(signingInput).digest('base64url');
        const jwt = `${signingInput}.${sig}`;
        for (const base of anthropicBases) {
          const res = await probeAnthropicMessagesEndpoint({
            baseUrl: base,
            model,
            token: jwt,
          });
          diagnostics.push(`${cand.source} (JWT) -> ${base} HTTP ${res.status}: ${res.body}`);
          if (res.ok) {
            return {
              ok: true,
              provider: 'glm',
              baseUrl: base,
              model,
              haikuModel,
              token: jwt,
              tokenSource: `${cand.source} (JWT)`,
              diagnostics,
            };
          }
        }
      } catch {
        // ignore JWT format issues
      }
    }
  }

  return {
    ok: false,
    provider: 'glm',
    baseUrl: customBaseUrl || 'https://api.z.ai/api/anthropic',
    model,
    haikuModel,
    token: candidates[0].token,
    tokenSource: candidates[0].source,
    diagnostics,
  };
}

export function createLessonClaudeDriver(
  token: string,
  overrides?: { baseUrl?: string; model?: string; haikuModel?: string; provider?: 'glm' | 'claude' }
): ClaudeDriver {
  const baseUrl = overrides?.baseUrl?.trim() || process.env.CC_DRIVER_GLM_BASE_URL?.trim();
  const model = overrides?.model?.trim() || process.env.CC_DRIVER_GLM_MODEL?.trim() || 'glm-4.6';
  const haikuModel =
    overrides?.haikuModel?.trim() || process.env.ANTHROPIC_DEFAULT_HAIKU_MODEL?.trim() || 'glm-4.5-air';
  const cleanToken = normalizeApiToken(token);
  const provider = overrides?.provider || 'glm';

  const opts: DriverOptions = {
    provider,
    providerProfile: {
      authToken: cleanToken,
      ...(baseUrl ? { baseUrl } : {}),
      model,
    },
    workdir: process.cwd(),
    claudeCommand: resolveClaudeBinaryPath(),
    skills: ['lesson-architect'],
    permissions: {
      mode: 'default',
      allowedTools: ['Bash', 'Read'],
      disallowedTools: ['Edit', 'Write', 'WebFetch', 'WebSearch'],
    },
    maxTurns: 8,
    env: {
      ANTHROPIC_API_KEY: '',
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
      API_TIMEOUT_MS: '300000',
      ANTHROPIC_DEFAULT_HAIKU_MODEL: haikuModel,
      ANTHROPIC_DEFAULT_SONNET_MODEL: model,
      ANTHROPIC_DEFAULT_OPUS_MODEL: model,
    },
  };

  return new ClaudeDriver(opts);
}

export interface GlmClaudeProbeResult {
  ok: boolean;
  hasToken: boolean;
  hasClaudeCli: boolean;
  hasLessonSkill: boolean;
  hasResearchKit: boolean;
  claudeVersion?: string;
  baseUrl: string;
  model: string;
  diagnostics?: string[];
  error?: string;
}

export async function probeGlmClaudeSetup(
  tokenOverride?: string
): Promise<GlmClaudeProbeResult> {
  const cwd = process.cwd();
  const hasClaudeCli = hasLocalClaudeBinary(cwd);
  const hasLessonSkill = existsSync(
    join(cwd, '.claude', 'skills', 'lesson-architect', 'SKILL.md')
  );
  const hasResearchKit = existsSync(join(cwd, 'tools', 'lesson-kit', 'research.mjs'));

  const detected = await detectWorkingGlmConfig(tokenOverride);

  if (!detected.token) {
    return {
      ok: false,
      hasToken: false,
      hasClaudeCli,
      hasLessonSkill,
      hasResearchKit,
      baseUrl: detected.baseUrl,
      model: detected.model,
      diagnostics: detected.diagnostics,
      error:
        'Chưa thiết lập CC_DRIVER_GLM_AUTH_TOKEN trong Settings > Secrets.',
    };
  }

  const healthDriver = createLessonClaudeDriver(detected.token, {
    baseUrl: detected.baseUrl,
    model: detected.model,
    haikuModel: detected.haikuModel,
    provider: detected.provider,
  });
  const health = await healthDriver.checkHealth();
  if (!health.ok) {
    return {
      ok: false,
      hasToken: true,
      hasClaudeCli,
      hasLessonSkill,
      hasResearchKit,
      baseUrl: detected.baseUrl,
      model: detected.model,
      diagnostics: detected.diagnostics,
      error: health.error || 'Không chạy được Claude Code CLI.',
    };
  }

  if (!detected.ok) {
    return {
      ok: false,
      hasToken: true,
      hasClaudeCli,
      hasLessonSkill,
      hasResearchKit,
      claudeVersion: health.version,
      baseUrl: detected.baseUrl,
      model: detected.model,
      diagnostics: detected.diagnostics,
      error:
        'Không endpoint GLM/Anthropic nào chấp nhận API key hiện tại (HTTP 401). Xem chi tiết diagnostics để biết key thuộc endpoint nào hoặc đã hết hạn.',
    };
  }

  // Live Claude Code CLI round-trip through the verified endpoint
  const pingDriver = new ClaudeDriver({
    provider: detected.provider,
    providerProfile: {
      authToken: detected.token,
      baseUrl: detected.baseUrl,
      model: detected.model,
    },
    workdir: cwd,
    claudeCommand: resolveClaudeBinaryPath(cwd),
    permissions: {
      mode: 'default',
      disallowedTools: ['Bash', 'Read', 'Edit', 'Write', 'WebFetch', 'WebSearch'],
    },
    maxTurns: 1,
    env: {
      ANTHROPIC_API_KEY: '',
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
      API_TIMEOUT_MS: '300000',
      ANTHROPIC_DEFAULT_HAIKU_MODEL: detected.haikuModel,
      ANTHROPIC_DEFAULT_SONNET_MODEL: detected.model,
      ANTHROPIC_DEFAULT_OPUS_MODEL: detected.model,
    },
  });

  try {
    const job = pingDriver.run({
      task: 'Reply with exact word OK and nothing else.',
    });
    const timer = setTimeout(() => {
      try {
        job.cancel();
      } catch {
        // ignore cancel error
      }
    }, 30_000);
    const res = await job.done.finally(() => clearTimeout(timer));
    if (!res?.ok) {
      const detail = res?.result ? String(res.result) : '';
      const mapped = /401|403|expired|incorrect|no_credential|not logged in/i.test(detail)
        ? 'Token GLM (CC_DRIVER_GLM_AUTH_TOKEN) hết hạn hoặc không đúng (HTTP 401). Vui lòng cập nhật token mới từ Z.AI.'
        : detail || 'Claude Code không nhận được phản hồi hợp lệ từ GLM.';
      return {
        ok: false,
        hasToken: true,
        hasClaudeCli,
        hasLessonSkill,
        hasResearchKit,
        claudeVersion: health.version,
        baseUrl: detected.baseUrl,
        model: detected.model,
        diagnostics: detected.diagnostics,
        error: mapped,
      };
    }

    return {
      ok: true,
      hasToken: true,
      hasClaudeCli,
      hasLessonSkill,
      hasResearchKit,
      claudeVersion: health.version,
      baseUrl: detected.baseUrl,
      model: detected.model,
      diagnostics: detected.diagnostics,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err || '');
    const cleanErr = /401|403|expired|incorrect/i.test(msg)
      ? 'Token GLM (CC_DRIVER_GLM_AUTH_TOKEN) hết hạn hoặc không đúng (HTTP 401). Vui lòng cập nhật token mới từ Z.AI.'
      : msg || 'Không kết nối được Claude Code tới endpoint GLM.';
    return {
      ok: false,
      hasToken: true,
      hasClaudeCli,
      hasLessonSkill,
      hasResearchKit,
      claudeVersion: health.version,
      baseUrl: detected.baseUrl,
      model: detected.model,
      diagnostics: detected.diagnostics,
      error: cleanErr,
    };
  }
}

export async function runLessonAutoGeneration(params: {
  request: LessonAutoGenRequest;
  driver: Pick<ClaudeDriver, 'run'>;
  signal?: AbortSignal;
  onEvent: (event: LessonSseEvent) => void;
}): Promise<GeneratedLessonBundle> {
  const { request, driver, signal, onEvent } = params;
  const usedTools: string[] = [];

  onEvent({
    type: 'status',
    phase: 'starting',
    message: 'Đang khởi động Claude Code + GLM với skill lesson-architect...',
  });

  const job = driver.run({
    task: buildLessonArchitectPrompt(request),
    systemPrompt:
      'Đọc kỹ skill .claude/skills/lesson-architect/SKILL.md nếu cần và chỉ xuất kết quả cuối cùng dưới dạng 1 JSON object hợp lệ.',
  });

  const abortHandler = () => {
    try {
      job.cancel();
    } catch {
      // ignore cancel errors
    }
  };

  if (signal) {
    if (signal.aborted) {
      abortHandler();
      throw new Error('Yêu cầu tạo bài học đã bị hủy.');
    }
    signal.addEventListener('abort', abortHandler, { once: true });
  }

  let hasEmittedResearchPhase = false;
  let hasEmittedDesignPhase = false;

  job.on('toolUse', (ev) => {
    usedTools.push(ev.tool);
    if (!hasEmittedResearchPhase) {
      hasEmittedResearchPhase = true;
      onEvent({
        type: 'status',
        phase: 'researching',
        message: 'GLM đang chủ động tìm tài liệu, ảnh, audio và video trên Internet...',
      });
    }
    onEvent({
      type: 'tool',
      tool: ev.tool,
      summary: summarizeToolUse(ev.tool, ev.input || {}),
    });
  });

  job.on('assistantMessage', (ev) => {
    const snippet = (ev.text || '').trim();
    if (!snippet) return;
    if (!hasEmittedDesignPhase && !snippet.startsWith('{') && !snippet.startsWith('```')) {
      hasEmittedDesignPhase = true;
      onEvent({
        type: 'status',
        phase: 'designing',
        message: 'Đang tổng hợp giáo án, từ vựng và câu hỏi kiểm tra...',
      });
    }
    const preview = snippet.startsWith('{') || snippet.startsWith('```')
      ? 'Đang hoàn tất cấu trúc JSON bài giảng...'
      : snippet.slice(0, 180);
    onEvent({
      type: 'thought',
      text: preview,
    });
  });

  let driverResult: DriverResult;
  try {
    driverResult = await job.done;
  } finally {
    signal?.removeEventListener('abort', abortHandler);
  }

  if (!driverResult?.ok || !driverResult.result) {
    throw new Error('Claude Code + GLM không trả về kết quả bài học hợp lệ.');
  }

  onEvent({
    type: 'status',
    phase: 'validating',
    message: 'Đang kiểm tra an toàn URL, độ dài Firestore và chuẩn hóa bài học...',
  });

  const rawJson = extractJsonObjectFromAgentOutput(driverResult.result);
  const bundle = validateGeneratedLessonBundle(rawJson);

  onEvent({
    type: 'result',
    bundle,
    meta: {
      numTurns: driverResult.numTurns ?? 0,
      totalCostUsd: driverResult.totalCostUsd ?? 0,
      usedTools: [...new Set(usedTools)],
    },
  });

  return bundle;
}
