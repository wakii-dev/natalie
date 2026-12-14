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

describe('assistant chat JARVIS persona', () => {
  it('system prompt mang phong cách JARVIS: xưng "mình", gọi "ngài"', async () => {
    askLLM.mockImplementation((_prompt: string, opts: { system?: string }) => {
      capturedSystem = opts.system || '';
      return { ...GEMINI_REPLY };
    });

    const res = await POST(chatRequest({ message: 'xin chào' }));

    expect(res.status).toBe(200);
    expect(capturedSystem).toContain('JARVIS');
    expect(capturedSystem).toContain('ngài');
  });
});

describe('assistant chat English fallback (browser không đọc được tiếng Việt)', () => {
  it('voiceEnglish=true → prompt đổi: englishPhrase là BẢN DỊCH TIẾNG ANH ĐẦY ĐỦ của replyVi, bỏ rule luyện ngắn', async () => {
    askLLM.mockImplementation((_prompt: string, opts: { system?: string }) => {
      capturedSystem = opts.system || '';
      return { ...GEMINI_REPLY };
    });

    const res = await POST(chatRequest({ message: 'xin chào', voiceEnglish: true }));

    expect(res.status).toBe(200);
    expect(capturedSystem).toContain('BẢN DỊCH TIẾNG ANH ĐẦY ĐỦ');
    expect(capturedSystem).not.toContain('kèm thêm 1 câu/cụm tiếng Anh ngắn');
  });

  it('mặc định (không flag): giữ rule trả lời tiếng Việt + englishPhrase luyện ngắn', async () => {
    askLLM.mockImplementation((_prompt: string, opts: { system?: string }) => {
      capturedSystem = opts.system || '';
      return { ...GEMINI_REPLY };
    });

    const res = await POST(chatRequest({ message: 'xin chào' }));

    expect(res.status).toBe(200);
    expect(capturedSystem).toContain('kèm thêm 1 câu/cụm tiếng Anh ngắn');
    expect(capturedSystem).not.toContain('BẢN DỊCH TIẾNG ANH ĐẦY ĐỦ');
  });

  it('voiceEnglish=true → englishPhrase dài (bản dịch đầy đủ) không bị cắt ở 160 ký tự', async () => {
    askLLM.mockResolvedValue({ ...GEMINI_REPLY, englishPhrase: 'x'.repeat(400) });

    const res = await POST(chatRequest({ message: 'xin chào', voiceEnglish: true }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.englishPhrase).toHaveLength(400);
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
            errorPatterns: ['backyard: hay nhầm với garden (3 lần)'],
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
    expect(capturedSystem).toContain('hay nhầm với garden');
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

describe('assistant chat tutor context', () => {
  it('context có tutor → prompt nhét BUỔI HỌC HIỆN TẠI + tỷ số đấu', async () => {
    askLLM.mockImplementation((_prompt: string, opts: { system?: string }) => {
      capturedSystem = opts.system || '';
      return { ...GEMINI_REPLY };
    });

    const res = await POST(
      chatRequest({
        message: 'học tới đâu rồi?',
        context: {
          tutor: {
            lessonStep: 'Luyện',
            stepProgress: 'Bước 3/5',
            currentWords: [
              { en: 'backyard', vi: 'sân sau' },
              { en: 'garden', vi: 'vườn' },
            ],
            duel: { userScore: 7, buboScore: 5 },
          },
        },
      })
    );

    expect(res.status).toBe(200);
    expect(capturedSystem).toContain('BUỔI HỌC HIỆN TẠI');
    expect(capturedSystem).toContain('Bước 3/5 — Luyện');
    expect(capturedSystem).toContain('backyard');
    expect(capturedSystem).toContain('cậu 7 — mình 5');
    expect(capturedSystem).toContain('KHÔNG tự bịa');
  });

  it('thiếu tutor → prompt bỏ mục buổi học, vẫn 200', async () => {
    askLLM.mockImplementation((_prompt: string, opts: { system?: string }) => {
      capturedSystem = opts.system || '';
      return { ...GEMINI_REPLY };
    });

    const res = await POST(chatRequest({ message: 'xin chào' }));

    expect(res.status).toBe(200);
    expect(capturedSystem).not.toContain('BUỔI HỌC HIỆN TẠI');
  });

  it('tutor fields lạ → sanitize: step cắt, từ còn 6, score âm/NaN → 0', async () => {
    askLLM.mockImplementation((_prompt: string, opts: { system?: string }) => {
      capturedSystem = opts.system || '';
      return { ...GEMINI_REPLY };
    });

    const res = await POST(
      chatRequest({
        message: 'tiếp đi',
        context: {
          tutor: {
            lessonStep: 'x'.repeat(100),
            stepProgress: 'y'.repeat(80),
            currentWords: Array.from({ length: 8 }, (_, i) => ({ en: `w${i}`, vi: `từ ${i}` })),
            duel: { userScore: -3, buboScore: Number.NaN },
          },
        },
      })
    );

    expect(res.status).toBe(200);
    expect(capturedSystem).toContain('x'.repeat(60));
    expect(capturedSystem).not.toContain('x'.repeat(61));
    expect(capturedSystem).toContain('cậu 0 — mình 0');
    expect(capturedSystem).toContain('w5');
    expect(capturedSystem).not.toContain('w6');
  });
});

describe('assistant chat Claude Code brain fallback', () => {
  it('useClaudeCode=true fallback mượt sang askLLM khi ClaudeDriver không khả dụng', async () => {
    askLLM.mockResolvedValue({ ...GEMINI_REPLY, replyVi: 'Fallback GLM fast nè' });

    const res = await POST(chatRequest({ message: 'Tìm video động vật biển', useClaudeCode: true }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.replyVi).toBe('Fallback GLM fast nè');
    expect(data.brainMode).toBe('glm-fast');
    expect(askLLM).toHaveBeenCalledOnce();
  });
});
