import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canSpeakVietnamese, splitLangSegments, speakVietnameseOrMixed } from './assistantAudio';

type StubVoice = { lang: string; name: string; localService?: boolean };

class FakeUtterance {
  text: string;
  lang = '';
  voice: StubVoice | null = null;
  rate = 1;
  pitch = 1;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

function stubSpeech(voices: StubVoice[], initialVoices?: StubVoice[]) {
  const spoken: FakeUtterance[] = [];
  const listeners: Record<string, Array<() => void>> = {};
  let loaded = initialVoices === undefined;
  const synth = {
    getVoices: () => (loaded ? voices : (initialVoices as StubVoice[])),
    cancel: () => {},
    addEventListener: (ev: string, cb: () => void) => {
      (listeners[ev] ||= []).push(() => {
        loaded = true;
        cb();
      });
    },
    removeEventListener: () => {},
    speak: (u: FakeUtterance) => {
      spoken.push(u);
      u.onend?.();
    },
  };
  vi.stubGlobal('window', {
    speechSynthesis: synth,
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clearTimeout: (t: number) => clearTimeout(t),
  });
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  return Object.assign(spoken, { listeners });
}

describe('splitLangSegments', () => {
  it('câu trộn vi/en (có dấu Việt) đọc bằng giọng vi — từ vựng en lồng trong câu vi đọc kèm', () => {
    expect(splitLangSegments('Con này gọi là lion nhé.')).toEqual([
      { lang: 'vi', text: 'Con này gọi là lion nhé.' },
    ]);
  });

  it('câu thuần tiếng Việt giữ nguyên 1 đoạn vi', () => {
    expect(splitLangSegments('Chào bạn, mình ở đây nhé!')).toEqual([
      { lang: 'vi', text: 'Chào bạn, mình ở đây nhé!' },
    ]);
  });

  it('câu thuần tiếng Anh thành 1 đoạn en', () => {
    expect(splitLangSegments('The lion has a big orange mane.')).toEqual([
      { lang: 'en', text: 'The lion has a big orange mane.' },
    ]);
  });

  it('chữ số và dấu câu trung tính bám vào đoạn hiện tại', () => {
    expect(splitLangSegments('Đáp án là 3 điểm, chính xác!')).toEqual([
      { lang: 'vi', text: 'Đáp án là 3 điểm, chính xác!' },
    ]);
  });

  it('dấu câu đầu/cuối bám vào đoạn kế cạnh', () => {
    expect(splitLangSegments('... lion.')).toEqual([{ lang: 'en', text: '... lion.' }]);
  });

  it('text rỗng/trắng ra mảng rỗng', () => {
    expect(splitLangSegments('')).toEqual([]);
    expect(splitLangSegments('   ')).toEqual([{ lang: 'en', text: '   ' }]);
  });
});

describe('canSpeakVietnamese', () => {
  const viVoice = { lang: 'vi-VN', name: 'Linh', localService: true };
  const enVoice = { lang: 'en-US', name: 'Sam', localService: true };
  const googleEn = { lang: 'en-US', name: 'Google US English', localService: false };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('có giọng vi, không Google remote: true — đọc vi đúng được', () => {
    stubSpeech([enVoice, viVoice]);
    expect(canSpeakVietnamese()).toBe(true);
  });

  it('không có giọng vi: false', () => {
    stubSpeech([enVoice, googleEn]);
    expect(canSpeakVietnamese()).toBe(false);
  });

  it('có giọng vi nhưng Chrome có Google remote voices (poison — Chrome bỏ qua utterance.voice): false', () => {
    stubSpeech([enVoice, viVoice, googleEn]);
    expect(canSpeakVietnamese()).toBe(false);
  });

  it('không có speechSynthesis hoặc voices chưa nạp (rỗng): false', () => {
    vi.stubGlobal('window', {});
    expect(canSpeakVietnamese()).toBe(false);
    stubSpeech([enVoice, viVoice], []);
    expect(canSpeakVietnamese()).toBe(false);
  });
});

describe('speakVietnameseOrMixed', () => {
  const enVoice = { lang: 'en-US', name: 'Sam' };
  const viVoice = { lang: 'vi-VN', name: 'Nam Minh' };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('không có giọng vi: câu tiếng Việt KHÔNG bị ép giọng en (fix lỗi đọc vi kiểu anh)', () => {
    const spoken = stubSpeech([enVoice]);
    const onEnd = vi.fn();
    speakVietnameseOrMixed('Con này gọi là lion nhé.', { onEnd });
    expect(spoken.length).toBe(1);
    expect(spoken[0].lang).toBe('vi-VN');
    expect(spoken[0].voice).toBeNull();
    expect(onEnd).toHaveBeenCalled();
  });

  it('có giọng vi: câu tiếng Việt dùng giọng vi', () => {
    const spoken = stubSpeech([enVoice, viVoice]);
    speakVietnameseOrMixed('Con này gọi là lion nhé.', { rate: 1.0 });
    expect(spoken[0].voice).toBe(viVoice);
    expect(spoken[0].rate).toBe(1.0);
  });

  it('đã gán giọng vi: KHÔNG set utterance.lang (Chrome có Google remote voices sẽ route theo lang và bỏ qua giọng local)', () => {
    const spoken = stubSpeech([viVoice]);
    speakVietnameseOrMixed('Chào bạn nhé!');
    expect(spoken[0].voice).toBe(viVoice);
    expect(spoken[0].lang).toBe(''); // voice tự mang lang của nó — engine tự suy từ voice
  });

  it('câu thuần tiếng Anh dùng giọng en chậm hơn', () => {
    const spoken = stubSpeech([enVoice, viVoice]);
    speakVietnameseOrMixed('The lion has a big orange mane.', { rate: 1.0 });
    expect(spoken.length).toBe(1);
    expect(spoken[0].voice).toBe(enVoice);
    expect(spoken[0].lang).toBe('en-US');
    expect(spoken[0].rate).toBeLessThan(1.0);
  });

  it('câu thuần vi chỉ nói 1 utterance', () => {
    const spoken = stubSpeech([viVoice]);
    speakVietnameseOrMixed('Chào bạn nhé!');
    expect(spoken.length).toBe(1);
    expect(spoken[0].voice).toBe(viVoice); // có giọng vi → chỉ gán voice, không set lang
    expect(spoken[0].lang).toBe('');
  });

  it('muted thì không nói gì nhưng vẫn gọi onEnd', () => {
    const spoken = stubSpeech([viVoice]);
    const onEnd = vi.fn();
    speakVietnameseOrMixed('Chào bạn!', { muted: true, onEnd });
    expect(spoken.length).toBe(0);
    expect(onEnd).toHaveBeenCalled();
  });

  it('followUp vẫn đọc sau đoạn chính bằng giọng en', () => {
    const spoken = stubSpeech([enVoice, viVoice]);
    speakVietnameseOrMixed('Chào bạn!', { followUp: { text: 'Well done!' } });
    const last = spoken[spoken.length - 1];
    expect(last.text).toBe('Well done!');
    expect(last.lang).toBe('en-US');
  });

  it('getVoices() rỗng lúc gọi (Chrome nạp voices bất đồng bộ): chờ voiceschanged rồi mới nói bằng giọng vi', () => {
    const spoken = stubSpeech([enVoice, viVoice], []);
    speakVietnameseOrMixed('Chào bạn nhé!');
    expect(spoken.length).toBe(0); // chưa nói ngay khi danh sách voices rỗng
    spoken.listeners['voiceschanged'].forEach((cb) => cb()); // Chrome nạp xong
    expect(spoken.length).toBe(1);
    expect(spoken[0].voice).toBe(viVoice);
  });

  it('voices không bao giờ nạp (voiceschanged không fire): timeout vẫn nói với lang vi-VN, không treo', () => {
    const spoken = stubSpeech([enVoice, viVoice], []);
    const onEnd = vi.fn();
    speakVietnameseOrMixed('Chào bạn nhé!', { onEnd });
    vi.advanceTimersByTime(500);
    expect(spoken.length).toBe(1);
    expect(spoken[0].lang).toBe('vi-VN');
    expect(spoken[0].voice).toBeNull();
    expect(onEnd).toHaveBeenCalled();
  });
});
