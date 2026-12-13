export type AssistantSoundKind =
  | 'greet'
  | 'happy'
  | 'celebrate'
  | 'dance'
  | 'sulky'
  | 'think'
  | 'talk'
  | 'step'
  | 'feed'
  | 'reward'
  | 'levelup'
  | 'deck_complete';

export const ASSISTANT_AUDIO_PREF_KEY = 'flyers_3d_assistant_prefs_v1';

let sharedAudioCtx: AudioContext | null = null;
const lastPlayedByKind: Partial<Record<AssistantSoundKind, number>> = {};
let lastLevelUpAtMs = 0;
let lastRewardAtMs = 0;

const SOUND_PRIORITY: Record<AssistantSoundKind, number> = {
  levelup: 4,
  deck_complete: 4,
  reward: 3,
  feed: 2,
  celebrate: 2,
  dance: 2,
  greet: 1,
  happy: 1,
  sulky: 1,
  think: 1,
  talk: 1,
  step: 1,
};

export function isCompanionAudioMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage?.getItem(ASSISTANT_AUDIO_PREF_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { muted?: unknown };
    return Boolean(parsed?.muted);
  } catch {
    return false;
  }
}

export function resetAssistantAudioCooldowns(): void {
  for (const key of Object.keys(lastPlayedByKind) as AssistantSoundKind[]) {
    delete lastPlayedByKind[key];
  }
  lastLevelUpAtMs = 0;
  lastRewardAtMs = 0;
  sharedAudioCtx = null;
}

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

export function playAssistantChime(kind: AssistantSoundKind, muted?: boolean): void {
  const effectiveMuted = typeof muted === 'boolean' ? muted : isCompanionAudioMuted();
  if (effectiveMuted) return;

  const nowMs = Date.now();
  const prevSameKind = lastPlayedByKind[kind] ?? 0;
  if (nowMs - prevSameKind < 220) {
    return;
  }
  const priority = SOUND_PRIORITY[kind];
  if (priority < SOUND_PRIORITY.levelup && nowMs - lastLevelUpAtMs < 1150) {
    return;
  }
  if (priority < SOUND_PRIORITY.reward && nowMs - lastRewardAtMs < 480) {
    return;
  }

  const ctx = getAudioContext();
  if (!ctx) return;

  lastPlayedByKind[kind] = nowMs;
  if (kind === 'levelup' || kind === 'deck_complete') {
    lastLevelUpAtMs = nowMs;
  } else if (kind === 'reward') {
    lastRewardAtMs = nowMs;
  }

  const now = ctx.currentTime;

  const scheduleTone = (
    freq: number,
    startOffset: number,
    duration: number,
    peakGain = 0.06,
    type: OscillatorType = 'triangle',
    freqEnd?: number
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + startOffset);
    if (typeof freqEnd === 'number' && freqEnd > 0 && osc.frequency.exponentialRampToValueAtTime) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, now + startOffset + duration);
    }

    gain.gain.setValueAtTime(0.0001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.016);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.025);
  };

  const scheduleSparkleNote = (
    freq: number,
    startOffset: number,
    duration: number,
    peakGain = 0.065
  ) => {
    scheduleTone(freq, startOffset, duration, peakGain, 'triangle');
    scheduleTone(freq * 2, startOffset + 0.008, duration * 0.85, peakGain * 0.36, 'sine');
  };

  const scheduleCrunchBurst = (startOffset: number, duration = 0.06, peakGain = 0.05) => {
    if (typeof ctx.createBuffer !== 'function' || typeof ctx.createBufferSource !== 'function') {
      return;
    }
    try {
      const sampleRate = ctx.sampleRate || 44100;
      const frameCount = Math.max(64, Math.floor(sampleRate * duration));
      const buffer = ctx.createBuffer(1, frameCount, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < frameCount; i++) {
        const decay = 1 - i / frameCount;
        data[i] = (Math.random() * 2 - 1) * decay;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(peakGain, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

      if (typeof ctx.createBiquadFilter === 'function') {
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1450, now + startOffset);
        filter.Q.setValueAtTime(1.8, now + startOffset);
        source.connect(filter);
        filter.connect(gain);
      } else {
        source.connect(gain);
      }

      gain.connect(ctx.destination);
      source.start(now + startOffset);
      source.stop(now + startOffset + duration + 0.01);
    } catch {
      // Ignore crunch buffer errors on constrained audio devices
    }
  };

  if (kind === 'reward') {
    // Bright star-cookie reward chime: warm pad + celesta arpeggio + stardust shimmer
    scheduleTone(329.63, 0, 0.38, 0.04, 'sine'); // E4 warmth
    scheduleSparkleNote(659.25, 0, 0.13, 0.065); // E5
    scheduleSparkleNote(830.61, 0.07, 0.13, 0.07); // G#5
    scheduleSparkleNote(987.77, 0.14, 0.15, 0.075); // B5
    scheduleSparkleNote(1318.51, 0.21, 0.26, 0.085); // E6
    scheduleTone(1661.22, 0.29, 0.22, 0.045, 'sine'); // G#6 twinkle
    scheduleTone(1975.53, 0.35, 0.28, 0.04, 'sine'); // B6 tail
    return;
  }

  if (kind === 'feed') {
    // Playful 2-bite crunchy cookie pop followed by happy satisfied bell
    scheduleCrunchBurst(0, 0.055, 0.055);
    scheduleTone(270, 0, 0.09, 0.055, 'triangle', 460);
    scheduleCrunchBurst(0.13, 0.055, 0.055);
    scheduleTone(340, 0.13, 0.09, 0.06, 'triangle', 560);
    scheduleSparkleNote(523.25, 0.24, 0.11, 0.055); // C5
    scheduleSparkleNote(659.25, 0.31, 0.12, 0.06); // E5
    scheduleSparkleNote(783.99, 0.38, 0.14, 0.065); // G5
    scheduleSparkleNote(1046.5, 0.45, 0.24, 0.07); // C6
    return;
  }

  if (kind === 'deck_complete') {
    // Festive deck completion: rocket whistle -> firework burst crackle -> grand fanfare + trailing sparkles
    scheduleTone(360, 0, 0.24, 0.036, 'sine', 1320); // rocket whistle up
    scheduleTone(261.63, 0.24, 0.3, 0.056, 'triangle'); // C4 boom anchor
    scheduleCrunchBurst(0.24, 0.13, 0.06); // firework pop 1
    scheduleSparkleNote(523.25, 0.24, 0.15, 0.076); // C5
    scheduleSparkleNote(659.25, 0.32, 0.15, 0.08); // E5
    scheduleSparkleNote(783.99, 0.4, 0.16, 0.084); // G5
    scheduleSparkleNote(1046.5, 0.48, 0.24, 0.092); // C6

    // Second higher firework burst + victory cadence
    scheduleCrunchBurst(0.64, 0.12, 0.054);
    scheduleTone(392.0, 0.64, 0.2, 0.052, 'triangle'); // G4
    scheduleSparkleNote(783.99, 0.64, 0.13, 0.076); // G5
    scheduleSparkleNote(880.0, 0.73, 0.12, 0.078); // A5
    scheduleSparkleNote(987.77, 0.81, 0.12, 0.082); // B5

    // Grand finale shimmer chord + crackling stars
    scheduleTone(523.25, 0.9, 0.72, 0.062, 'triangle'); // C5
    scheduleSparkleNote(1046.5, 0.9, 0.68, 0.095); // C6
    scheduleSparkleNote(1318.51, 0.93, 0.66, 0.082); // E6
    scheduleSparkleNote(1567.98, 0.96, 0.66, 0.074); // G6
    scheduleSparkleNote(1975.53, 1.0, 0.56, 0.048); // B6 major-7 lift
    scheduleCrunchBurst(0.92, 0.15, 0.048);
    scheduleTone(2093.0, 1.05, 0.38, 0.042, 'sine'); // C7 starlight
    scheduleTone(2637.02, 1.14, 0.35, 0.034, 'sine'); // E7 starlight
    scheduleTone(3135.96, 1.24, 0.32, 0.026, 'sine'); // G7 tail sparkle
    return;
  }

  if (kind === 'levelup') {
    // Triumphant ascending fanfare + harmonic chord + high stardust tail
    scheduleTone(261.63, 0, 0.26, 0.05, 'triangle'); // C4 bass
    scheduleSparkleNote(523.25, 0, 0.11, 0.07); // C5
    scheduleSparkleNote(659.25, 0.09, 0.11, 0.072); // E5
    scheduleSparkleNote(783.99, 0.18, 0.12, 0.075); // G5
    scheduleSparkleNote(1046.5, 0.27, 0.18, 0.082); // C6
    scheduleTone(392.0, 0.42, 0.16, 0.05, 'triangle'); // G4 lift
    scheduleSparkleNote(783.99, 0.42, 0.13, 0.072); // G5
    scheduleTone(523.25, 0.54, 0.55, 0.055, 'triangle'); // C5 resonant anchor
    scheduleSparkleNote(1046.5, 0.54, 0.52, 0.088); // C6 chord root
    scheduleSparkleNote(1318.51, 0.57, 0.5, 0.072); // E6 chord third
    scheduleSparkleNote(1567.98, 0.6, 0.52, 0.065); // G6 chord fifth
    scheduleTone(2093.0, 0.68, 0.36, 0.036, 'sine'); // C7 stardust
    scheduleTone(2637.02, 0.76, 0.34, 0.028, 'sine'); // E7 stardust tail
    return;
  }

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
