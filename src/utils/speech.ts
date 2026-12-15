export function speakEnglish(text: string, rate = 0.92): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-GB';
    utterance.rate = rate;

    const voices = window.speechSynthesis.getVoices();
    const preferredVoice =
      voices.find((v) => v.lang === 'en-GB') ||
      voices.find((v) => v.lang.startsWith('en-'));

    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    // Graceful no-op when audio synthesis is unavailable
  }
}

export function stopSpeaking(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function speakEnglishPromise(
  text: string,
  rate = 0.92,
  signal?: AbortSignal
): Promise<void> {
  return new Promise((resolve) => {
    if (
      signal?.aborted ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      resolve();
      return;
    }

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(fallbackTimer);
      signal?.removeEventListener('abort', onAbort);
      resolve();
    };

    const onAbort = () => {
      stopSpeaking();
      finish();
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    // Safety timeout in case a browser fails to fire onend
    const estimatedMs = Math.max(2200, Math.round((text.length * 95) / Math.max(rate, 0.5)) + 1500);
    const fallbackTimer = window.setTimeout(finish, estimatedMs);

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-GB';
      utterance.rate = rate;

      const voices = window.speechSynthesis.getVoices();
      const preferredVoice =
        voices.find((v) => v.lang === 'en-GB') ||
        voices.find((v) => v.lang.startsWith('en-'));

      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }

      utterance.onend = finish;
      utterance.onerror = finish;
      window.speechSynthesis.speak(utterance);
    } catch {
      finish();
    }
  });
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function formatWordSpelling(word: string): string {
  const cleaned = word.trim().replace(/\.\.\./g, '').replace(/\s+/g, ' ');
  if (!cleaned) return '';

  const segments = cleaned
    .split(' ')
    .map((segment) =>
      segment
        .split('')
        .filter((ch) => /[a-z0-9]/i.test(ch))
        .map((ch) => ch.toUpperCase())
        .join(' - ')
    )
    .filter(Boolean);

  return segments.join('  /  ');
}

export function spellEnglishWord(word: string, rate = 0.8): string {
  const cleaned = word.trim().replace(/\.\.\./g, '').replace(/\s+/g, ' ');
  const display = formatWordSpelling(cleaned);
  if (!display) return '';

  const spokenLetters = cleaned
    .split(' ')
    .map((segment) =>
      segment
        .split('')
        .filter((ch) => /[a-z0-9]/i.test(ch))
        .join(', ')
    )
    .filter(Boolean)
    .join('. ');

  speakEnglish(`${spokenLetters}. ${cleaned}`, rate);
  return display;
}

