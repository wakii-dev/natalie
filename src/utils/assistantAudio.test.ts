import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { voiceDiagnostics, formatVoiceDiagnostics } from './assistantAudio';

type StubVoice = { name: string; lang: string; localService?: boolean };

function stubWindow(voices: StubVoice[], opts?: { supported?: boolean }) {
  const synth = {
    getVoices: () =>
      voices.map((v) => ({ ...v, localService: v.localService ?? true, default: false })),
  };
  const supported = opts?.supported !== false;
  vi.stubGlobal('window', {
    speechSynthesis: supported ? synth : undefined,
  });
  if (!supported) {
    // 'speechSynthesis' in window phải false khi không hỗ trợ
    (window as unknown as Record<string, unknown>).speechSynthesis = undefined;
    Object.defineProperty(window, 'speechSynthesis', {
      value: undefined,
      configurable: true,
    });
  }
}

beforeEach(() => {
  vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.resolve() } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('voiceDiagnostics', () => {
  it('macOS thuần: giọng vi local + en, không Google remote → canSpeakVi true', () => {
    stubWindow([
      { name: 'Linh', lang: 'vi-VN' },
      { name: 'Daniel', lang: 'en-GB' },
    ]);

    const d = voiceDiagnostics();

    expect(d.synthSupported).toBe(true);
    expect(d.voicesCount).toBe(2);
    expect(d.hasVi).toBe(true);
    expect(d.hasGoogleRemote).toBe(false);
    expect(d.canSpeakVi).toBe(true);
    expect(d.viVoiceName).toBe('Linh');
    expect(d.enVoiceName).toBe('Daniel');
  });

  it('Chrome có Google remote → canSpeakVi false dù máy có giọng vi', () => {
    stubWindow([
      { name: 'Linh', lang: 'vi-VN' },
      { name: 'Google Tiếng Việt', lang: 'vi-VN', localService: false },
      { name: 'Google US English', lang: 'en-US', localService: false },
    ]);

    const d = voiceDiagnostics();

    expect(d.hasVi).toBe(true);
    expect(d.hasGoogleRemote).toBe(true);
    expect(d.canSpeakVi).toBe(false);
    expect(d.viVoiceName).toBe('Linh');
    expect(d.enVoiceName).toBe('Google US English');
  });

  it('voices rỗng (Chrome chết TTS / headless) → canSpeakVi false, vi/en null', () => {
    stubWindow([]);

    const d = voiceDiagnostics();

    expect(d.voicesCount).toBe(0);
    expect(d.canSpeakVi).toBe(false);
    expect(d.viVoiceName).toBeNull();
    expect(d.enVoiceName).toBeNull();
  });

  it('không có giọng vi nào → canSpeakVi false', () => {
    stubWindow([{ name: 'Daniel', lang: 'en-GB' }]);

    const d = voiceDiagnostics();

    expect(d.hasVi).toBe(false);
    expect(d.canSpeakVi).toBe(false);
    expect(d.viVoiceName).toBeNull();
    expect(d.enVoiceName).toBe('Daniel');
  });
});

describe('formatVoiceDiagnostics', () => {
  it('mọi thứ ok → verdict "bình thường" kèm tên giọng vi', () => {
    stubWindow([
      { name: 'Linh', lang: 'vi-VN' },
      { name: 'Daniel', lang: 'en-GB' },
    ]);
    const d = voiceDiagnostics();

    const text = formatVoiceDiagnostics(d);

    expect(text).toContain('bình thường');
    expect(text).toContain('Linh');
  });

  it('voices rỗng → verdict chỉ dẫn khởi động lại browser', () => {
    stubWindow([]);
    const d = voiceDiagnostics();

    const text = formatVoiceDiagnostics(d);

    expect(text).toContain('không nạp được giọng nào');
    expect(text).toContain('khởi động lại');
  });

  it('Google remote → verdict nói rõ đang dùng giọng Google remote', () => {
    stubWindow([
      { name: 'Linh', lang: 'vi-VN' },
      { name: 'Google Tiếng Việt', lang: 'vi-VN', localService: false },
    ]);
    const d = voiceDiagnostics();

    const text = formatVoiceDiagnostics(d);

    expect(text).toContain('Google');
    expect(text).toContain('Linh');
  });

  it('không hỗ trợ speechSynthesis → verdict nói trình duyệt không hỗ trợ', () => {
    stubWindow([], { supported: false });
    const d = voiceDiagnostics();

    const text = formatVoiceDiagnostics(d);

    expect(text).toContain('không hỗ trợ');
  });

  it('luôn kèm danh sách voice nguyên văn để user paste lại', () => {
    stubWindow([
      { name: 'Linh', lang: 'vi-VN' },
      { name: 'Daniel', lang: 'en-GB' },
    ]);
    const d = voiceDiagnostics();

    const text = formatVoiceDiagnostics(d);

    expect(text).toContain('Linh @ vi-VN');
    expect(text).toContain('Daniel @ en-GB');
  });
});
