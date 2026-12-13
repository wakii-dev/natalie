import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  voiceDiagnostics,
  formatVoiceDiagnostics,
  canSpeakVietnamese,
  speakVietnameseOrMixed,
  primeSpeechSynthesis,
  playAssistantChime,
  isCompanionAudioMuted,
  resetAssistantAudioCooldowns,
} from './assistantAudio';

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

  it('Chrome có Google remote vẫn đọc được vi — route theo utterance.lang sang Google Tiếng Việt', () => {
    stubWindow([
      { name: 'Linh', lang: 'vi-VN' },
      { name: 'Google Tiếng Việt', lang: 'vi-VN', localService: false },
      { name: 'Google US English', lang: 'en-US', localService: false },
    ]);

    const d = voiceDiagnostics();

    expect(d.hasVi).toBe(true);
    expect(d.hasGoogleRemote).toBe(true);
    expect(d.canSpeakVi).toBe(true);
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

  it('Google remote + giọng vi → verdict bình thường, nói rõ Chrome dùng Google Tiếng Việt', () => {
    stubWindow([
      { name: 'Linh', lang: 'vi-VN' },
      { name: 'Google Tiếng Việt', lang: 'vi-VN', localService: false },
    ]);
    const d = voiceDiagnostics();

    const text = formatVoiceDiagnostics(d);

    expect(text).toContain('bình thường');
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

describe('speakVietnameseOrMixed', () => {
  function stubSpeakCapture(voices: StubVoice[]) {
    const utterances: Array<{
      text: string;
      lang: string;
      voiceName: string | null;
      volume: number;
      rate: number;
    }> = [];
    const synth = {
      getVoices: () =>
        voices.map((v) => ({ ...v, localService: v.localService ?? true, default: false })),
      cancel: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      speak: (u: {
        text: string;
        lang: string;
        volume: number;
        rate: number;
        voice: { name: string } | null;
        onend?: () => void;
      }) => {
        utterances.push({
          text: u.text,
          lang: u.lang,
          voiceName: u.voice ? u.voice.name : null,
          volume: u.volume,
          rate: u.rate,
        });
        u.onend?.();
      },
    };
    vi.stubGlobal('window', {
      speechSynthesis: synth,
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
    });
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        text: string;
        lang = '';
        voice: { name: string } | null = null;
        rate = 1;
        pitch = 1;
        volume = 1;
        onstart: (() => void) | null = null;
        onend: (() => void) | null = null;
        onerror: (() => void) | null = null;
        constructor(text: string) {
          this.text = text;
        }
      }
    );
    return utterances;
  }

  it('gán voice vi vẫn set utterance.lang — Chrome bỏ qua voice thì route theo lang sang giọng vi', () => {
    const utts = stubSpeakCapture([
      { name: 'Linh', lang: 'vi-VN' },
      { name: 'Google US English', lang: 'en-US', localService: false },
    ]);

    speakVietnameseOrMixed('Chào cậu nhé');

    expect(utts.length).toBe(1);
    expect(utts[0].voiceName).toBe('Linh');
    expect(utts[0].lang).toBe('vi-VN');
  });

  it('đoạn vi mặc định rate 1.15 — đọc nhanh hơn; options.rate nhân lên theo', () => {
    const utts = stubSpeakCapture([{ name: 'Linh', lang: 'vi-VN' }]);

    speakVietnameseOrMixed('Chào cậu nhé');
    speakVietnameseOrMixed('Câu hai này', { rate: 1.2 });

    expect(utts.length).toBe(2);
    expect(utts[0].rate).toBe(1.15);
    expect(utts[1].rate).toBeCloseTo(1.38, 5);
  });

  it('đoạn en giữ nguyên 0.92× — chỉ vi được tăng nhanh', () => {
    const utts = stubSpeakCapture([
      { name: 'Linh', lang: 'vi-VN' },
      { name: 'Daniel', lang: 'en-GB' },
    ]);

    speakVietnameseOrMixed('Hello world');

    expect(utts.length).toBe(1);
    expect(utts[0].rate).toBeCloseTo(0.92, 5);
  });

  it('primeSpeechSynthesis phát 1 utterance volume 0 — mở khóa synth cho speak async trên Safari', () => {
    const utts = stubSpeakCapture([{ name: 'Linh', lang: 'vi-VN' }]);

    primeSpeechSynthesis();

    expect(utts.length).toBe(1);
    expect(utts[0].text).toBe(' ');
    expect(utts[0].volume).toBe(0);
  });

  it('primeSpeechSynthesis không crash khi speechSynthesis không tồn tại', () => {
    vi.stubGlobal('window', {});
    vi.stubGlobal('SpeechSynthesisUtterance', class {});

    expect(() => primeSpeechSynthesis()).not.toThrow();
    expect(typeof window.speechSynthesis).toBe('undefined');
  });
});

describe('playAssistantChime & mute controls', () => {
  function stubAudioWindow(mutedPref?: boolean) {
    const startedFreqs: number[] = [];
    const createdOscillators: Array<{ type: OscillatorType; freq: number }> = [];
    let bufferSourcesCreated = 0;

    class MockAudioContext {
      currentTime = 1.0;
      sampleRate = 44100;
      state = 'running';
      destination = {};

      resume() {
        return Promise.resolve();
      }

      createOscillator() {
        const osc = {
          type: 'sine' as OscillatorType,
          frequency: {
            setValueAtTime: (val: number) => {
              startedFreqs.push(val);
              createdOscillators.push({ type: osc.type, freq: val });
            },
            exponentialRampToValueAtTime: () => {},
          },
          connect: () => {},
          start: () => {},
          stop: () => {},
        };
        return osc;
      }

      createGain() {
        return {
          gain: {
            setValueAtTime: () => {},
            exponentialRampToValueAtTime: () => {},
          },
          connect: () => {},
        };
      }

      createBuffer(_channels: number, length: number) {
        const arr = new Float32Array(length);
        return { getChannelData: () => arr };
      }

      createBufferSource() {
        bufferSourcesCreated += 1;
        return {
          buffer: null,
          connect: () => {},
          start: () => {},
          stop: () => {},
        };
      }

      createBiquadFilter() {
        return {
          type: 'bandpass',
          frequency: { setValueAtTime: () => {} },
          Q: { setValueAtTime: () => {} },
          connect: () => {},
        };
      }
    }

    const storageMap = new Map<string, string>();
    if (typeof mutedPref === 'boolean') {
      storageMap.set('flyers_3d_assistant_prefs_v1', JSON.stringify({ muted: mutedPref }));
    }

    vi.stubGlobal('window', {
      AudioContext: MockAudioContext,
      localStorage: {
        getItem: (k: string) => storageMap.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storageMap.set(k, v);
        },
      },
    });

    return {
      getStartedFreqs: () => startedFreqs,
      getCreatedOscillators: () => createdOscillators,
      getBufferSourcesCreated: () => bufferSourcesCreated,
    };
  }

  beforeEach(() => {
    resetAssistantAudioCooldowns();
  });

  it('phát âm thanh đa tầng khi nhận thưởng bánh sao (reward)', () => {
    const spy = stubAudioWindow(false);

    playAssistantChime('reward');

    // Arpeggio + sparkle overtones + twinkle tail (> 8 oscillators)
    expect(spy.getCreatedOscillators().length).toBeGreaterThanOrEqual(8);
    expect(spy.getStartedFreqs()).toContain(1318.51); // E6
  });

  it('phát âm thanh nhai giòn + chuông vui khi cho ăn bánh sao (feed)', () => {
    const spy = stubAudioWindow(false);

    playAssistantChime('feed');

    expect(spy.getBufferSourcesCreated()).toBe(2); // 2 crunchy cookie bites
    expect(spy.getStartedFreqs()).toContain(1046.5); // C6 finish
  });

  it('phát nhạc fanfare hợp âm rực rỡ khi thăng cấp (levelup)', () => {
    const spy = stubAudioWindow(false);

    playAssistantChime('levelup');

    expect(spy.getCreatedOscillators().length).toBeGreaterThanOrEqual(15);
    expect(spy.getStartedFreqs()).toContain(2093.0); // C7 stardust sparkle
  });

  it('tôn trọng cấu hình tắt tiếng (muted) trong localStorage', () => {
    const spy = stubAudioWindow(true);

    expect(isCompanionAudioMuted()).toBe(true);
    playAssistantChime('reward');
    playAssistantChime('levelup');

    expect(spy.getCreatedOscillators().length).toBe(0);
  });

  it('chống phát trùng lặp (debounce) và ưu tiên levelup hơn reward/celebrate', () => {
    const spy = stubAudioWindow(false);

    playAssistantChime('reward');
    const afterFirstReward = spy.getCreatedOscillators().length;
    playAssistantChime('reward'); // bị debounce trong 220ms
    playAssistantChime('celebrate'); // bị chặn vì reward ưu tiên cao hơn trong 480ms
    expect(spy.getCreatedOscillators().length).toBe(afterFirstReward);

    // Nhưng levelup ưu tiên cao nhất vẫn được phép phát ngay!
    playAssistantChime('levelup');
    expect(spy.getCreatedOscillators().length).toBeGreaterThan(afterFirstReward);
  });

  it('phát âm thanh pháo hoa + fanfare rực rỡ khi hoàn thành 100% bộ từ (deck_complete)', () => {
    const spy = stubAudioWindow(false);

    playAssistantChime('deck_complete');
    const oscCount = spy.getCreatedOscillators().length;

    expect(oscCount).toBeGreaterThanOrEqual(20);
    expect(spy.getBufferSourcesCreated()).toBe(3); // 3 firework bursts
    expect(spy.getStartedFreqs()).toContain(3135.96); // G7 firework tail sparkle

    // Chặn âm reward/celebrate thấp hơn phát đè ngay sau đó
    playAssistantChime('reward');
    expect(spy.getCreatedOscillators().length).toBe(oscCount);
  });
});
