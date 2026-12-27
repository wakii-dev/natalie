let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainValue = 0.08,
  delaySec = 0
): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Ignore audio context restriction errors
  }
}

export function playHitLetterFx(): void {
  playTone(660, 0.09, 'triangle', 0.07);
}

export function playMissLetterFx(): void {
  playTone(190, 0.14, 'sawtooth', 0.05);
}

export function playAttackBossFx(isCrit: boolean): void {
  playTone(523.25, 0.11, 'triangle', 0.09, 0);
  playTone(659.25, 0.12, 'triangle', 0.09, 0.08);
  playTone(isCrit ? 1046.5 : 783.99, 0.2, 'triangle', 0.1, 0.16);
}

export function playBossHitPlayerFx(): void {
  playTone(260, 0.14, 'sawtooth', 0.06, 0);
  playTone(175, 0.22, 'sawtooth', 0.06, 0.12);
}

export function playVictoryFx(): void {
  playTone(523.25, 0.12, 'triangle', 0.09, 0);
  playTone(659.25, 0.12, 'triangle', 0.09, 0.1);
  playTone(783.99, 0.12, 'triangle', 0.09, 0.2);
  playTone(1046.5, 0.3, 'triangle', 0.11, 0.3);
}

export function playFlipCardFx(): void {
  playTone(520, 0.06, 'sine', 0.05);
}

export function playMatchPairFx(combo = 1): void {
  const step = Math.min(combo - 1, 5) * 45;
  playTone(587.33 + step, 0.09, 'triangle', 0.08, 0);
  playTone(880 + step, 0.15, 'triangle', 0.09, 0.07);
}

export function playBlitzCorrectFx(multiplier = 1): void {
  const base = multiplier >= 3 ? 784 : multiplier === 2 ? 698 : 587;
  playTone(base, 0.08, 'triangle', 0.08, 0);
  playTone(base * 1.25, 0.11, 'triangle', 0.08, 0.05);
}

export function playFeverUpFx(): void {
  playTone(659.25, 0.08, 'triangle', 0.09, 0);
  playTone(880, 0.09, 'triangle', 0.09, 0.06);
  playTone(1174.66, 0.16, 'triangle', 0.1, 0.12);
}

export function playLaserCatchFx(): void {
  playTone(880, 0.06, 'sine', 0.07, 0);
  playTone(1174.66, 0.1, 'triangle', 0.08, 0.04);
}

export function playFreezeFx(): void {
  playTone(987.77, 0.08, 'sine', 0.06, 0);
  playTone(783.99, 0.1, 'sine', 0.06, 0.06);
  playTone(587.33, 0.16, 'sine', 0.06, 0.12);
}



