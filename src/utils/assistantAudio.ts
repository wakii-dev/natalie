export type AssistantSoundKind =
  | 'greet'
  | 'happy'
  | 'celebrate'
  | 'dance'
  | 'sulky'
  | 'think'
  | 'talk'
  | 'step';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function playAssistantChime(kind: AssistantSoundKind, muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const scheduleTone = (
    freq: number,
    startOffset: number,
    duration: number,
    peakGain = 0.06,
    type: OscillatorType = 'triangle'
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + startOffset);

    gain.gain.setValueAtTime(0.0001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.02);
  };

  if (kind === 'greet' || kind === 'happy') {
    scheduleTone(523.25, 0, 0.14, 0.055, 'triangle'); // C5
    scheduleTone(659.25, 0.08, 0.16, 0.06, 'sine'); // E5
    scheduleTone(783.99, 0.16, 0.18, 0.055, 'sine'); // G5
    return;
  }

  if (kind === 'celebrate') {
    scheduleTone(523.25, 0, 0.12, 0.05, 'triangle'); // C5
    scheduleTone(659.25, 0.07, 0.12, 0.055, 'triangle'); // E5
    scheduleTone(783.99, 0.14, 0.14, 0.06, 'triangle'); // G5
    scheduleTone(1046.5, 0.21, 0.28, 0.065, 'sine'); // C6
    return;
  }

  if (kind === 'dance') {
    scheduleTone(587.33, 0, 0.1, 0.05, 'triangle');
    scheduleTone(659.25, 0.09, 0.1, 0.05, 'triangle');
    scheduleTone(783.99, 0.18, 0.12, 0.055, 'triangle');
    scheduleTone(659.25, 0.29, 0.12, 0.05, 'triangle');
    scheduleTone(880, 0.4, 0.2, 0.06, 'sine');
    return;
  }

  if (kind === 'sulky') {
    // Cute playful "hmph!" descending pout sound
    scheduleTone(311.13, 0, 0.14, 0.045, 'sawtooth');
    scheduleTone(233.08, 0.11, 0.22, 0.04, 'triangle');
    return;
  }

  if (kind === 'talk') {
    scheduleTone(587.33, 0, 0.08, 0.04, 'sine');
    scheduleTone(698.46, 0.07, 0.1, 0.045, 'sine');
    return;
  }

  if (kind === 'think') {
    scheduleTone(440, 0, 0.12, 0.045, 'sine'); // A4
    scheduleTone(587.33, 0.09, 0.16, 0.045, 'sine'); // D5
    return;
  }

  scheduleTone(587.33, 0, 0.11, 0.04, 'sine');
}

export type LangSegment = { lang: 'vi' | 'en'; text: string };

const VI_CHAR_RE =
  /[À-ÃÈ-ÊÌ-ÍÒ-ÕÙ-ÚÝà-ãè-êì-íò-õù-úýĂăĐđĨĩŨũƠơƯưẠ-ỹ]/;

// Phát hiện ngôn ngữ mức CÂU: có dấu tiếng Việt → vi (từ vựng en lồng trong câu vi
// được giọng vi đọc kèm — không thể phân từ vi/en chính xác mà không cần từ điển).
// Câu thuần ASCII → en.
export function splitLangSegments(text: string): LangSegment[] {
  if (!text) return [];
  return [{ lang: VI_CHAR_RE.test(text) ? 'vi' : 'en', text }];
}

// "Có tiếng Việt" theo nghĩa ĐỌC ĐÚNG ĐƯỢC: chỉ cần có voice vi trong danh sách.
// Chrome có Google remote voices bỏ qua utterance.voice nhưng route theo
// utterance.lang → runPart luôn set lang vi-VN để Chrome dùng đúng Google Tiếng Việt.
export function canSpeakVietnamese(): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const voices = window.speechSynthesis.getVoices();
  return voices.some((v) => v.lang.toLowerCase().startsWith('vi'));
}

export interface VoiceDiagnostics {
  synthSupported: boolean;
  voicesCount: number;
  voices: string[]; // "Name @ lang [local|remote]"
  hasVi: boolean;
  hasGoogleRemote: boolean;
  canSpeakVi: boolean;
  viVoiceName: string | null;
  enVoiceName: string | null;
}

// Chẩn đoán môi trường giọng nói: bấm nút trong drawer → user paste verdict
// về cho dev thay vì đoán mò tại sao không nghe được tiếng.
export function voiceDiagnostics(): VoiceDiagnostics {
  const supported =
    typeof window !== 'undefined' && 'speechSynthesis' in window && !!window.speechSynthesis;
  if (!supported) {
    return {
      synthSupported: false,
      voicesCount: 0,
      voices: [],
      hasVi: false,
      hasGoogleRemote: false,
      canSpeakVi: false,
      viVoiceName: null,
      enVoiceName: null,
    };
  }
  const voices = window.speechSynthesis.getVoices();
  const viVoice = voices.find((v) => v.lang.toLowerCase().startsWith('vi'));
  const enVoice =
    voices.find((v) => v.lang.toLowerCase().startsWith('en-gb')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en'));
  return {
    synthSupported: true,
    voicesCount: voices.length,
    voices: voices.map(
      (v) => `${v.name} @ ${v.lang} [${v.localService ? 'local' : 'remote'}]`
    ),
    hasVi: !!viVoice,
    hasGoogleRemote: voices.some((v) => v.name.startsWith('Google')),
    canSpeakVi: canSpeakVietnamese(),
    viVoiceName: viVoice?.name ?? null,
    enVoiceName: enVoice?.name ?? null,
  };
}

export function formatVoiceDiagnostics(d: VoiceDiagnostics): string {
  if (!d.synthSupported) {
    return 'Trình duyệt không hỗ trợ giọng đọc (speechSynthesis). Thử Chrome/Safari mới hơn.';
  }
  const lines: string[] = [];
  if (d.voicesCount === 0) {
    lines.push('Trình duyệt không nạp được giọng nào → khởi động lại browser rồi mở lại trang.');
  } else if (d.canSpeakVi) {
    lines.push(
      d.hasGoogleRemote
        ? `Mọi thứ bình thường — Chrome sẽ đọc tiếng Việt qua Google Tiếng Việt (remote); máy có giọng vi local: ${d.viVoiceName}.`
        : `Mọi thứ bình thường — giọng vi: ${d.viVoiceName}.`
    );
  } else {
    lines.push('Không có giọng tiếng Việt nào → app sẽ đọc tiếng Anh.');
  }
  lines.push('Danh sách giọng (paste lại cho dev nếu vẫn im lặng):');
  lines.push(...(d.voices.length ? d.voices : ['(rỗng)']));
  return lines.join('\n');
}

// Safari chặn speechSynthesis.speak() nếu lượt gọi không nằm trong user gesture:
// speak sau await fetch bị im lặng hoàn toàn. Gọi hàm này TRONG gesture đầu tiên
// (click mở drawer / nút chat) để "mở khóa" synth cho các lượt speak async sau đó.
// Utterance volume 0, rỗng tiếng → không phát âm thanh gì.
export function primeSpeechSynthesis(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const utterance = new SpeechSynthesisUtterance(' ');
    utterance.volume = 0;
    window.speechSynthesis.speak(utterance);
  } catch {
    // môi trường không có SpeechSynthesisUtterance — bỏ qua
  }
}

export function speakVietnameseOrMixed(
  text: string,
  options?: {
    muted?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
    pitch?: number;
    rate?: number;
    followUp?: { text: string; rate?: number };
  }
): void {
  if (
    options?.muted ||
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    !text.trim()
  ) {
    options?.onEnd?.();
    return;
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const startSpeaking = () => {
    const voices = synth.getVoices();
    // JARVIS-style: ưu tiên giọng nam trầm (macOS vi voice "Nam Minh") khi có.
    // KHÔNG fallback giọng en cho đoạn vi — nguyên nhân lỗi đọc tiếng Việt kiểu Anh.
    const viVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('vi') && /nam|male/i.test(v.name)) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('vi'));

    const runPart = (partText: string, lang: 'vi' | 'en', partRate: number, onPartEnd: () => void) => {
      const utterance = new SpeechSynthesisUtterance(partText);
      if (lang === 'en') {
        const enVoice =
          voices.find((v) => v.lang.toLowerCase().startsWith('en-gb')) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('en'));
        if (enVoice) {
          utterance.voice = enVoice;
          utterance.lang = enVoice.lang;
        } else {
          utterance.lang = 'en-GB';
        }
      } else if (viVoice) {
        // Set CẢ voice (Safari/macOS dùng local voice) VÀ lang: Chrome có Google
        // remote voices bỏ qua utterance.voice nhưng route theo utterance.lang
        // → chọn đúng Google Tiếng Việt thay vì đọc tiếng Việt kiểu Anh.
        utterance.voice = viVoice;
        utterance.lang = viVoice.lang;
      } else {
        utterance.lang = 'vi-VN';
      }
      utterance.rate = partRate;
      utterance.pitch = options?.pitch ?? 0.95;
      utterance.onstart = () => options?.onStart?.();
      utterance.onend = onPartEnd;
      utterance.onerror = () => {
        onPartEnd();
      };
      window.speechSynthesis.speak(utterance);
    };

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(safetyTimer);
      options?.onEnd?.();
    };
    const speakFollowUp = () => {
      const fu = options?.followUp;
      if (!fu || !fu.text.trim()) {
        finish();
        return;
      }
      runPart(fu.text, 'en', fu.rate ?? 0.92, finish);
    };
    const followUpMs = options?.followUp ? Math.max(2500, options.followUp.text.length * 95) : 0;
    const safetyTimer = window.setTimeout(
      finish,
      Math.max(2500, text.length * 95) + followUpMs
    );

    // Nói từng đoạn theo ngôn ngữ: vi giọng vi 1.15× (giọng Google Tiếng Việt
    // đọc 1.0 hơi chậm), en giữ 0.92× như cũ.
    const segments = splitLangSegments(text);
    const baseRate = options?.rate ?? 1.0;
    const speakSegment = (idx: number) => {
      if (idx >= segments.length) {
        speakFollowUp();
        return;
      }
      const seg = segments[idx];
      const rate = seg.lang === 'en' ? baseRate * 0.92 : baseRate * 1.15;
      runPart(seg.text, seg.lang, rate, () => speakSegment(idx + 1));
    };
    speakSegment(0);
    };

    // Chrome nạp voices BẤT ĐỒNG BỘ: getVoices() lần đầu có thể rỗng → nếu nói ngay,
    // utterance rơi vào giọng mặc định (en) dù máy có giọng vi. Chờ voiceschanged
    // (tối đa 500ms) trước khi chọn giọng.
    let voices = synth.getVoices();
    if (voices.length === 0 && typeof synth.addEventListener === 'function') {
      let started = false;
      const startOnce = () => {
        if (started) return;
        started = true;
        synth.removeEventListener('voiceschanged', startOnce);
        startSpeaking();
      };
      synth.addEventListener('voiceschanged', startOnce);
      window.setTimeout(startOnce, 500);
    } else {
      startSpeaking();
    }
  } catch {
    options?.onEnd?.();
  }
}
