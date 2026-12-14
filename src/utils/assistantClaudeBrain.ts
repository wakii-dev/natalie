import { ClaudeDriver } from 'wakii-cc-driver';
import {
  detectWorkingGlmConfig,
  hasLocalClaudeBinary,
  normalizeApiToken,
  resolveClaudeBinaryPath,
} from './lessonAutoGenServer';
import {
  extractJsonObjectFromAgentOutput,
  isSafeExternalHttpUrl,
} from './lessonMedia';

export interface AssistantResourceItem {
  title: string;
  url: string;
  kind: 'web' | 'image' | 'audio' | 'video';
}

const DEEP_BRAIN_KEYWORDS =
  /\b(claude\s*code|tìm\s*kiếm|tra\s*cứu|nghiên\s*cứu|tìm\s*(video|ảnh|hình|hình\s*ảnh|audio|phát\s*âm|tài\s*liệu|bài)|youtube|wikipedia|giải\s*thích\s*chi\s*tiết|ví\s*dụ\s*mở\s*rộng|soạn\s*(nhanh|thử|câu\s*hỏi|bài)|quiz|mini\s*quiz|ngữ\s*pháp\s*nâng\s*cao|giáo\s*trình)\b/i;

export function shouldUseClaudeCodeBrain(params: {
  message: string;
  useClaudeCode?: boolean;
}): boolean {
  if (params.useClaudeCode === true) return true;
  if (params.useClaudeCode === false) return false;
  return DEEP_BRAIN_KEYWORDS.test(params.message);
}

export function sanitizeAssistantResources(raw: unknown): AssistantResourceItem[] {
  if (!Array.isArray(raw)) return [];
  const out: AssistantResourceItem[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const url = typeof obj.url === 'string' ? obj.url.trim() : '';
    if (!url || !isSafeExternalHttpUrl(url) || seen.has(url)) continue;

    const rawKind = typeof obj.kind === 'string' ? obj.kind.trim().toLowerCase() : 'web';
    const kind: AssistantResourceItem['kind'] =
      rawKind === 'image' || rawKind === 'audio' || rawKind === 'video' ? rawKind : 'web';
    const title =
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim().slice(0, 120)
        : url.slice(0, 80);

    seen.add(url);
    out.push({ title, url, kind });
    if (out.length >= 4) break;
  }

  return out;
}

export async function runAssistantClaudeCode(params: {
  systemInstruction: string;
  promptText: string;
  voiceEnglish: boolean;
  token?: string;
}): Promise<{
  payload: Record<string, unknown>;
  usedTools: string[];
}> {
  if (typeof ClaudeDriver !== 'function') {
    throw new Error('ClaudeDriver unavailable');
  }
  const cwd = process.cwd();
  if (!hasLocalClaudeBinary(cwd)) {
    throw new Error('Claude CLI binary unavailable');
  }

  const detected = await detectWorkingGlmConfig(params.token);
  const effectiveToken = detected.token || normalizeApiToken(params.token);
  if (!effectiveToken) {
    throw new Error('Missing GLM/Claude auth token');
  }

  const driver = new ClaudeDriver({
    provider: detected.provider,
    providerProfile: {
      authToken: effectiveToken,
      baseUrl: detected.baseUrl,
      model: detected.model,
    },
    workdir: cwd,
    claudeCommand: resolveClaudeBinaryPath(cwd),
    skills: ['bubo-brain'],
    permissions: {
      mode: 'default',
      allowedTools: ['Bash', 'Read'],
      disallowedTools: ['Edit', 'Write', 'WebFetch', 'WebSearch'],
    },
    maxTurns: 4,
    env: {
      ANTHROPIC_API_KEY: '',
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
      API_TIMEOUT_MS: '300000',
      ANTHROPIC_DEFAULT_HAIKU_MODEL: detected.haikuModel,
      ANTHROPIC_DEFAULT_SONNET_MODEL: detected.model,
      ANTHROPIC_DEFAULT_OPUS_MODEL: detected.model,
    },
  });

  const taskPrompt = [
    params.promptText,
    '',
    'Nếu người dùng yêu cầu tìm tài liệu, ảnh minh họa, phát âm hoặc video YouTube, hãy dùng Bash chạy `node tools/lesson-kit/research.mjs research --topic "<English topic>" --words "<keywords>" --media "web,image,audio,video"` rồi gắn các URL thật tìm được vào mảng `resources: [{"title":"...","url":"https://...","kind":"video"|"image"|"audio"|"web"}]` (tối đa 4 link).',
    'Nếu là câu hỏi giao tiếp hoặc giải thích tiếng Anh bình thường, trả lời trực tiếp thật tự nhiên mà không cần gọi tool.',
    `Trả lời cuối cùng CHỈ bằng 1 JSON object có đủ 8 field (replyVi, englishPhrase, emotion, action, moodDelta, suggestedAction, suggestedActionLabel, memoryNote) và field resources (nếu có dùng research.mjs). ${
      params.voiceEnglish ? 'Nhớ: englishPhrase phải là bản dịch tiếng Anh đầy đủ của replyVi.' : ''
    }`,
  ].join('\n');

  const usedTools: string[] = [];
  const job = driver.run({
    task: taskPrompt,
    systemPrompt: params.systemInstruction,
  });

  job.on('toolUse', (ev) => {
    if (ev.tool && !usedTools.includes(ev.tool)) {
      usedTools.push(ev.tool);
    }
  });

  const timer = setTimeout(() => {
    try {
      job.cancel();
    } catch {
      // ignore cancel error
    }
  }, 55_000);

  const result = await job.done.finally(() => clearTimeout(timer));
  if (!result?.ok || !result.result) {
    throw new Error('Claude Code did not return a valid assistant response');
  }

  const parsed = extractJsonObjectFromAgentOutput(result.result);
  return {
    payload: parsed,
    usedTools,
  };
}
