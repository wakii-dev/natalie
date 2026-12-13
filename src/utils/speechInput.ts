// Web Speech API SpeechRecognition — push-to-talk mic input (Chrome/Edge only).
// Safari/Firefox không có SpeechRecognition → isSpeechRecognitionSupported() = false.

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

export interface SpeechRecognizerCallbacks {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (code: string) => void;
  onEnd: () => void;
}

export interface SpeechRecognizer {
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function createSpeechRecognizer(callbacks: SpeechRecognizerCallbacks): SpeechRecognizer | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) return null;

  const rec = new Ctor();
  rec.lang = 'vi-VN';
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;

  let finalText = '';
  rec.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      const alt = result?.[0];
      if (!alt) continue;
      if (result.isFinal) finalText += alt.transcript;
      else interim += alt.transcript;
    }
    if (interim) callbacks.onInterim(interim);
  };
  rec.onerror = (event) => callbacks.onError(event?.error || 'unknown');
  rec.onend = () => {
    const text = finalText.trim();
    finalText = '';
    if (text) callbacks.onFinal(text);
    callbacks.onEnd();
  };

  return {
    start: () => {
      finalText = '';
      try {
        rec.start();
      } catch {
        callbacks.onError('already-started');
      }
    },
    stop: () => {
      try {
        rec.stop();
      } catch {
        // đã dừng rồi thì bỏ qua
      }
    },
    abort: () => {
      try {
        rec.abort();
      } catch {
        // bỏ qua
      }
    },
  };
}
