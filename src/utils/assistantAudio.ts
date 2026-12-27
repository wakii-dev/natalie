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

export function speakVietnameseOrMixed(
  text: string,
  options?: { muted?: boolean; onStart?: () => void; onEnd?: () => void }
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
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const viVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('vi')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));

    if (viVoice) {
      utterance.voice = viVoice;
      utterance.lang = viVoice.lang;
    } else {
      utterance.lang = 'vi-VN';
    }
    utterance.rate = 1.02;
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
