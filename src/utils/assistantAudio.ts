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

export interface VoiceDiagnosticsInfo {
  synthSupported: boolean;
  voicesCount: number;
  hasVi: boolean;
  hasGoogleRemote: boolean;
  canSpeakVi: boolean;
  viVoiceName: string | null;
  enVoiceName: string | null;
  voices: Array<{ name: string; lang: string; localService: boolean }>;
}

function pickPreferredVoice(
  voices: SpeechSynthesisVoice[],
  langPrefix: 'vi' | 'en'
): SpeechSynthesisVoice | null {
  const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  if (matching.length === 0) return null;
  return matching.find((v) => v.localService !== false) || matching[0];
}

export function voiceDiagnostics(): VoiceDiagnosticsInfo {
  const synthSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    Boolean(window.speechSynthesis);

  if (!synthSupported) {
    return {
      synthSupported: false,
      voicesCount: 0,
      hasVi: false,
      hasGoogleRemote: false,
      canSpeakVi: false,
      viVoiceName: null,
      enVoiceName: null,
      voices: [],
    };
  }

  let rawVoices: SpeechSynthesisVoice[] = [];
  try {
    rawVoices = window.speechSynthesis.getVoices() || [];
  } catch {
    rawVoices = [];
  }

  const viVoice = pickPreferredVoice(rawVoices, 'vi');
  const enVoice = pickPreferredVoice(rawVoices, 'en');
  const hasVi = Boolean(viVoice);
  const hasGoogleRemote = rawVoices.some(
    (v) => /google/i.test(v.name) && v.localService === false
  );

  return {
    synthSupported: true,
    voicesCount: rawVoices.length,
    hasVi,
    hasGoogleRemote,
    canSpeakVi: rawVoices.length > 0 && hasVi,
    viVoiceName: viVoice?.name ?? null,
    enVoiceName: enVoice?.name ?? null,
    voices: rawVoices.map((v) => ({
      name: v.name,
      lang: v.lang,
      localService: v.localService !== false,
    })),
  };
}

export function canSpeakVietnamese(): boolean {
  return voiceDiagnostics().canSpeakVi;
}

export function formatVoiceDiagnostics(d: VoiceDiagnosticsInfo): string {
  const voiceLines = d.voices.map((v) => `- ${v.name} @ ${v.lang}`).join('\n');
  let verdict = '';
  if (!d.synthSupported) {
    verdict = 'Trình duyệt không hỗ trợ đọc giọng nói (speechSynthesis).';
  } else if (d.voicesCount === 0) {
    verdict =
      'Trình duyệt không nạp được giọng nào (0 voices). Hãy thử khởi động lại trình duyệt.';
  } else if (!d.hasVi) {
    verdict = 'Không tìm thấy giọng tiếng Việt trên thiết bị.';
  } else if (d.hasGoogleRemote) {
    verdict = `Giọng đọc hoạt động bình thường (ưu tiên ${d.viVoiceName}; Chrome có Google Tiếng Việt).`;
  } else {
    verdict = `Giọng đọc tiếng Việt hoạt động bình thường (${d.viVoiceName}).`;
  }

  return voiceLines ? `${verdict}\n${voiceLines}` : verdict;
}

export function primeSpeechSynthesis(): void {
  if (
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    !window.speechSynthesis ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    return;
  }
  try {
    const utterance = new SpeechSynthesisUtterance(' ');
    utterance.volume = 0;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore SpeechSynthesis unlock errors
  }
}

const VI_DIACRITICS_REGEX =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

export function speakVietnameseOrMixed(
  text: string,
  options?: { muted?: boolean; rate?: number; onStart?: () => void; onEnd?: () => void }
): void {
  if (
    options?.muted ||
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    !window.speechSynthesis ||
    !text.trim()
  ) {
    options?.onEnd?.();
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices() || [];
    const viVoice = pickPreferredVoice(voices, 'vi');
    const enVoice = pickPreferredVoice(voices, 'en');
    const isVietnamese = VI_DIACRITICS_REGEX.test(text);
    const userRate =
      typeof options?.rate === 'number' && Number.isFinite(options.rate) && options.rate > 0
        ? options.rate
        : 1;

    if (isVietnamese) {
      if (viVoice) {
        utterance.voice = viVoice;
        utterance.lang = viVoice.lang;
      } else {
        utterance.lang = 'vi-VN';
      }
      utterance.rate = Math.round(1.15 * userRate * 100000) / 100000;
    } else if (enVoice) {
      utterance.voice = enVoice;
      utterance.lang = enVoice.lang;
      utterance.rate = Math.round(0.92 * userRate * 100000) / 100000;
    } else if (viVoice) {
      utterance.voice = viVoice;
      utterance.lang = viVoice.lang;
      utterance.rate = Math.round(1.15 * userRate * 100000) / 100000;
    } else {
      utterance.lang = 'en-US';
      utterance.rate = Math.round(0.92 * userRate * 100000) / 100000;
    }

    utterance.pitch = 1.08;

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(safetyTimer);
      options?.onEnd?.();
    };
    const safetyTimer = window.setTimeout(finish, Math.max(2500, text.length * 95));

    utterance.onstart = () => options?.onStart?.();
    utterance.onend = finish;
    utterance.onerror = finish;
    window.speechSynthesis.speak(utterance);
  } catch {
    options?.onEnd?.();
  }
}
