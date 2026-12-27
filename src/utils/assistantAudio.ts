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

export interface BilingualSpeechSegment {
  text: string;
  lang: 'vi' | 'en';
}

const VI_DIACRITIC_RE = /[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i;

const KNOWN_EN_WORDS = new Set([
  'studio',
  'lego',
  'rewrite',
  'dictation',
  'conversation',
  'preview',
  'booster',
  'language',
  'vocabulary',
  'grammar',
  'timeline',
  'clock',
  'readaloud',
  'quiz',
  'unit',
  'lesson',
  'part',
  'xp',
  'ai',
  'ocr',
  'english',
  'career',
  'careers',
  'ambitions',
  'entry',
  'level',
  'job',
  'dream',
  'short',
  'long',
  'term',
  'goal',
  'film',
  'director',
  'position',
  'promotion',
  'presentation',
  'after',
  'when',
  'twenty',
  'quarter',
  'half',
  'past',
  'train',
  'leaves',
  'afternoon',
  'bus',
  'waiting',
  'started',
  'rain',
  'good',
  'at',
  'motivating',
  'people',
  'is',
  'my',
  'are',
  'was',
  'were',
  'the',
  'very',
  'well',
  'need',
  'more',
  'practice',
  'take',
  'your',
  'time',
  'make',
  'eye',
  'contact',
  'what',
  'you',
  'saying',
  'hello',
  'hi',
  'ok',
  'okay',
  'yes',
  'bye',
  'please',
  'thank',
  'thanks',
  'great',
  'nice',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'ten',
  'flyers',
  'toeic',
  'bubo',
  'natalie',
  'alex',
  'juliana',
  'dan',
  'maria',
  'tom',
  's',
  'v',
  'o',
  'c',
]);

// Plain (unaccented) Vietnamese words that should never be mistaken for English
const VI_PLAIN_WORDS = new Set([
  'va',
  'la',
  'co',
  'cho',
  'ban',
  'em',
  'anh',
  'chi',
  'di',
  'ra',
  'hay',
  'xem',
  'hoc',
  'lam',
  'doc',
  'nghe',
  'noi',
  'nay',
  'sau',
  'truoc',
  'nha',
  'nhe',
  'tu',
  'cau',
  'bai',
  'moi',
  'vui',
  'tot',
  'khong',
  'duoc',
  'minh',
  'trong',
  'tren',
  'theo',
  'thay',
  'thanh',
  'tham',
  'thoi',
  'thuong',
  'trang',
  'tranh',
  'trai',
  'trao',
  'trung',
  'phai',
  'phan',
  'phat',
  'phim',
  'phong',
  'phuc',
  'phuong',
  'quan',
  'quen',
  'quanh',
  'quyen',
  'quay',
  'vao',
  'len',
  'xuong',
  'nhung',
  'cung',
  'rat',
  'dang',
  'chua',
  'roi',
  'voi',
  'de',
  'ma',
  'thi',
  'neu',
  'nen',
  'nhu',
  'khi',
  'con',
  'tai',
  'vi',
  'se',
  'da',
  'ta',
  've',
]);

function looksLikeEnglishToken(token: string): boolean {
  const cleaned = token.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9'-]+$/g, '');
  if (!cleaned || VI_DIACRITIC_RE.test(cleaned)) return false;
  if (/^\d+([:.-]\d+)*$/.test(cleaned)) return false;
  const lower = cleaned.toLowerCase();
  if (VI_PLAIN_WORDS.has(lower)) return false;
  if (KNOWN_EN_WORDS.has(lower)) return true;
  if (/[fwjz]/i.test(cleaned)) return true;
  if (cleaned.includes('-') && /^[a-z]+-[a-z-]+$/i.test(cleaned)) return true;
  if (cleaned.includes("'") && /^[a-z]+'[a-z]+$/i.test(cleaned)) return true;
  if (
    cleaned.length >= 4 &&
    /(tion|sion|ment|ness|able|ible|less|ship|ing|ous|ive|ful|ize|ise|ght|cks|tch|sh|wh|ee|oo|ck|st|pr|br|cl|fl|pl|dr|gr|cr|sp|sk|sw|bl|gl)/i.test(
      cleaned
    )
  ) {
    return true;
  }
  return false;
}

function classifyUnquotedChunk(chunk: string): BilingualSpeechSegment[] {
  const parts = chunk.split(/(\s+)/);
  const out: BilingualSpeechSegment[] = [];
  let buf = '';
  let bufLang: 'vi' | 'en' | null = null;

  const flush = () => {
    const trimmed = buf.trim();
    if (trimmed && bufLang) {
      const prev = out[out.length - 1];
      if (prev && prev.lang === bufLang) {
        prev.text = `${prev.text} ${trimmed}`;
      } else {
        out.push({ text: trimmed, lang: bufLang });
      }
    }
    buf = '';
    bufLang = null;
  };

  for (const part of parts) {
    if (!part) continue;
    if (/^\s+$/.test(part)) {
      if (buf) buf += part;
      continue;
    }
    const bare = part.replace(/^[^A-Za-zÀ-ỹ0-9]+|[^A-Za-zÀ-ỹ0-9]+$/g, '');
    if (!bare) {
      if (buf) buf += part;
      continue;
    }
    const lowerBare = bare.toLowerCase();
    const lang: 'vi' | 'en' = VI_DIACRITIC_RE.test(bare)
      ? 'vi'
      : looksLikeEnglishToken(bare)
      ? 'en'
      : bufLang === 'en' && /^\d+[A-Za-z]?$/i.test(bare)
      ? 'en'
      : bufLang === 'en' && /^[A-Za-z]+$/.test(bare) && !VI_PLAIN_WORDS.has(lowerBare)
      ? 'en'
      : 'vi';

    if (bufLang && bufLang !== lang) {
      flush();
    }
    bufLang = lang;
    buf += part;
  }
  flush();
  return out;
}

/**
 * Splits mixed Vietnamese & English sentences into sequential lang-tagged segments
 * so Vietnamese phrases use a vi-VN voice and English words/quotes use an en-US/en-GB voice.
 */
export function splitBilingualSegments(raw: string): BilingualSpeechSegment[] {
  const normalized = raw
    .replace(/→/g, ', ')
    .replace(/[·•|]/g, ', ')
    .replace(/S\s*\+\s*V\s*\+\s*O\/C/gi, 'Subject, Verb, Object or Complement')
    .replace(/(\d+):(\d+)/g, '$1:$2')
    .trim();
  if (!normalized) return [];

  const result: BilingualSpeechSegment[] = [];
  const quoteRe = /[“"]([^”"]+)[”"]|(?:^|(?<=[\s(\[:,;]))'([^']{2,})'(?=$|[\s)\]\.,;:!?])/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  const pushSeg = (seg: BilingualSpeechSegment) => {
    const clean = seg.text.trim();
    if (!clean) return;
    const prev = result[result.length - 1];
    if (prev && prev.lang === seg.lang) {
      prev.text = `${prev.text} ${clean}`;
    } else {
      result.push({ text: clean, lang: seg.lang });
    }
  };

  while ((match = quoteRe.exec(normalized)) !== null) {
    if (match.index > lastIdx) {
      const before = normalized.slice(lastIdx, match.index);
      for (const seg of classifyUnquotedChunk(before)) pushSeg(seg);
    }
    const quoted = (match[1] || match[2] || '').trim();
    if (quoted) {
      const lang: 'vi' | 'en' = VI_DIACRITIC_RE.test(quoted) ? 'vi' : 'en';
      pushSeg({ text: quoted, lang });
    }
    lastIdx = quoteRe.lastIndex;
  }

  if (lastIdx < normalized.length) {
    for (const seg of classifyUnquotedChunk(normalized.slice(lastIdx))) pushSeg(seg);
  }

  return result;
}

let cachedVoices: SpeechSynthesisVoice[] = [];
let pendingSpeech: { text: string; options?: { muted?: boolean; onStart?: () => void; onEnd?: () => void } } | null = null;
let gestureUnlocked = false;
let unlockListenerBound = false;
let speechGeneration = 0;

function refreshVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const next = window.speechSynthesis.getVoices();
  if (next.length > 0) cachedVoices = next;
  return cachedVoices.length > 0 ? cachedVoices : next;
}

function bindGestureUnlock(): void {
  if (unlockListenerBound || typeof window === 'undefined') return;
  unlockListenerBound = true;
  if ('speechSynthesis' in window) {
    refreshVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', () => {
      refreshVoices();
    });
  }
  const onFirstGesture = () => {
    gestureUnlocked = true;
    getAudioContext();
    if (pendingSpeech && !pendingSpeech.options?.muted) {
      const queued = pendingSpeech;
      pendingSpeech = null;
      speakVietnameseOrMixed(queued.text, queued.options);
    }
    window.removeEventListener('pointerdown', onFirstGesture);
    window.removeEventListener('keydown', onFirstGesture);
  };
  window.addEventListener('pointerdown', onFirstGesture, { passive: true });
  window.addEventListener('keydown', onFirstGesture, { passive: true });
}

function pickVietnameseVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  return (
    voices.find((v) => /google.*vi|hoaimy|namminh|linh/i.test(`${v.name} ${v.lang}`)) ||
    voices.find((v) => v.lang.toLowerCase().replace('_', '-').startsWith('vi-vn')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('vi'))
  );
}

function pickEnglishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  return (
    voices.find((v) => /google us english|samantha|aria|jenny|daniel|karen/i.test(v.name)) ||
    voices.find((v) => v.lang.toLowerCase().replace('_', '-').startsWith('en-us')) ||
    voices.find((v) => v.lang.toLowerCase().replace('_', '-').startsWith('en-gb')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en'))
  );
}

export function stopVietnameseSpeech(): void {
  speechGeneration += 1;
  pendingSpeech = null;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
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

  bindGestureUnlock();
  const segments = splitBilingualSegments(text);
  if (segments.length === 0) {
    options?.onEnd?.();
    return;
  }

  try {
    const synth = window.speechSynthesis;
    const myGen = ++speechGeneration;
    if (!gestureUnlocked) {
      pendingSpeech = { text, options };
    }
    synth.cancel();
    if (synth.paused) synth.resume();

    let started = false;
    let finished = false;
    const totalLength = segments.reduce((acc, s) => acc + s.text.length, 0);
    const finishAll = () => {
      if (finished || myGen !== speechGeneration) return;
      finished = true;
      window.clearTimeout(safetyTimer);
      options?.onEnd?.();
    };
    const safetyTimer = window.setTimeout(finishAll, Math.max(4000, totalLength * 125));

    const speakSegmentAt = (idx: number) => {
      if (finished || myGen !== speechGeneration) return;
      if (idx >= segments.length) {
        finishAll();
        return;
      }
      const seg = segments[idx];
      const voices = refreshVoices();
      const utterance = new SpeechSynthesisUtterance(seg.text);

      if (seg.lang === 'en') {
        const enVoice = pickEnglishVoice(voices);
        if (enVoice) {
          utterance.voice = enVoice;
          utterance.lang = enVoice.lang;
        } else {
          utterance.lang = 'en-US';
        }
        utterance.rate = 0.94;
        utterance.pitch = 1.0;
      } else {
        const viVoice = pickVietnameseVoice(voices);
        if (viVoice) {
          utterance.voice = viVoice;
          utterance.lang = viVoice.lang;
        } else {
          utterance.lang = 'vi-VN';
        }
        utterance.rate = 1.0;
        utterance.pitch = 1.04;
      }

      let segDone = false;
      const next = () => {
        if (segDone || myGen !== speechGeneration) return;
        segDone = true;
        window.clearTimeout(segTimer);
        speakSegmentAt(idx + 1);
      };
      const segTimer = window.setTimeout(next, Math.max(1800, seg.text.length * 115));

      utterance.onstart = () => {
        gestureUnlocked = true;
        pendingSpeech = null;
        if (!started) {
          started = true;
          options?.onStart?.();
        }
      };
      utterance.onend = next;
      utterance.onerror = next;
      synth.speak(utterance);
    };

    // Short delay after cancel() avoids Chrome silently swallowing the first utterance
    window.setTimeout(() => {
      speakSegmentAt(0);
    }, 45);
  } catch {
    options?.onEnd?.();
  }
}
