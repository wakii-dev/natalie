import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const askLLM = vi.fn();
const generateContent = vi.fn();

let capturedSystem = '';

vi.mock('wakii-cc-driver', () => ({
  askLLM: (...args: unknown[]) => askLLM(...args),
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent: (...args: unknown[]) => generateContent(...args) };
  },
  ThinkingLevel: { LOW: 'low' },
  Type: new Proxy({}, { get: (_, key) => String(key) }),
}));

const { POST } = await import('./route');

const GEMINI_REPLY = {
  replyVi: 'Gemini trả lời nè',
  englishPhrase: 'Hello there!',
  emotion: 'happy',
  action: 'wave',
  moodDelta: 3,
  suggestedAction: 'none',
  suggestedActionLabel: '',
};

beforeEach(() => {
  process.env.CC_DRIVER_GLM_AUTH_TOKEN = 'test-cc-token';
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  askLLM.mockReset();
  generateContent.mockReset();
});

afterEach(() => {
  delete process.env.CC_DRIVER_GLM_AUTH_TOKEN;
  delete process.env.GEMINI_API_KEY;
});

function chatRequest(body: object) {
  return new Request('http://localhost/api/assistant/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('assistant chat fallback', () => {
  it('dùng cc-driver khi askLLM thành công, không chạm Gemini', async () => {
    askLLM.mockResolvedValue({ ...GEMINI_REPLY, replyVi: 'Bubo trả lời nè' });

    const res = await POST(chatRequest({ message: 'xin chào' }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.replyVi).toBe('Bubo trả lời nè');
    expect(askLLM).toHaveBeenCalledOnce();
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('askLLM lỗi (hết hạn/quota) → fallback Gemini trả 200', async () => {
    askLLM.mockRejectedValue(new Error('[cc-driver] askLLM HTTP 401: token expired'));
    generateContent.mockResolvedValue({ text: JSON.stringify(GEMINI_REPLY) });

    const res = await POST(chatRequest({ message: 'xin chào' }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.replyVi).toBe('Gemini trả lời nè');
    expect(generateContent).toHaveBeenCalledOnce();
  });

  it('cc-driver lỗi mà không có GEMINI_API_KEY → trả lỗi gốc (không crash)', async () => {
    delete process.env.GEMINI_API_KEY;
    askLLM.mockRejectedValue(new Error('[cc-driver] askLLM HTTP 401: token expired'));

    const res = await POST(chatRequest({ message: 'xin chào' }));
    const data = await res.json();

    expect(res.status).toBe(403);
    expect(data.code).toBe('PERMISSION_DENIED');
    expect(generateContent).not.toHaveBeenCalled();
  });
});

describe('assistant chat memory + journey context', () => {
  it('nhét memory + journey vào system prompt khi context có', async () => {
    askLLM.mockImplementation((_prompt: string, opts: { system?: string }) => {
      capturedSystem = opts.system || '';
      return { ...GEMINI_REPLY };
    });

    const res = await POST(
      chatRequest({
        message: 'nhớ gì về mình?',
        context: {
          memory: {
            nickname: 'Nam',
            preferences: ['thích rồng'],
            digest: ['Người dùng: hỏi từ đẹp | Bubo: trả lời văng văn'],
          },
          journey: {
            srsDueCount: 7,
            weakWords: [{ en: 'backyard', vi: 'sân sau' }],
            deckSummary: 'Deck My place',
          },
        },
      })
    );

    expect(res.status).toBe(200);
    expect(capturedSystem).toContain('KÝ ỨC VỀ NGƯỜI DÙNG');
    expect(capturedSystem).toContain('Nam');
    expect(capturedSystem).toContain('thích rồng');
    expect(capturedSystem).toContain('LỘ TRÌNH HỌC');
    expect(capturedSystem).toContain('7 từ sắp quên');
    expect(capturedSystem).toContain('backyard');
  });

  it('thiếu memory/journey → prompt bỏ 2 mục đó, vẫn 200', async () => {
    askLLM.mockImplementation((_prompt: string, opts: { system?: string }) => {
      capturedSystem = opts.system || '';
      return { ...GEMINI_REPLY };
    });

    const res = await POST(chatRequest({ message: 'xin chào' }));

    expect(res.status).toBe(200);
    expect(capturedSystem).not.toContain('KÝ ỨC VỀ NGƯỜI DÙNG');
    expect(capturedSystem).not.toContain('LỘ TRÌNH HỌC');
  });

  it('memoryNote dài >120 ký tự → sanitize còn 120', async () => {
    askLLM.mockResolvedValue({ ...GEMINI_REPLY, memoryNote: 'x'.repeat(200) });

    const res = await POST(chatRequest({ message: 'gọi mình là Nam' }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.memoryNote).toHaveLength(120);
  });

  it('payload thiếu memoryNote → hợp lệ, memoryNote rỗng', async () => {
    askLLM.mockResolvedValue({ ...GEMINI_REPLY });

    const res = await POST(chatRequest({ message: 'xin chào' }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.memoryNote).toBe('');
  });
});
