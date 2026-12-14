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

export function createLessonClaudeDriver(token: string): ClaudeDriver {
  const baseUrl = process.env.CC_DRIVER_GLM_BASE_URL?.trim();
  const model = process.env.CC_DRIVER_GLM_MODEL?.trim();

  const opts: DriverOptions = {
    provider: 'glm',
    providerProfile: {
      authToken: token,
      ...(baseUrl ? { baseUrl } : {}),
      ...(model ? { model } : {}),
    },
    workdir: process.cwd(),
    claudeCommand: resolveClaudeBinaryPath(),
    skills: ['lesson-architect'],
    permissions: {
      mode: 'bypassPermissions',
      allowedTools: ['Bash', 'Read'],
    },
    maxTurns: 8,
  };

  return new ClaudeDriver(opts);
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
