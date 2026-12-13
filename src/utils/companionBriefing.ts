export interface BriefingInput {
  nickname?: string;
  dueCount: number;
  patternTop?: { wordKey: string; missCount: number };
  streak: number;
}

export interface Briefing {
  line: string;
  tone: 'due' | 'weak' | 'streak' | 'fresh';
  cta: 'review' | null;
}

// Hero Briefing: 1 câu chào + việc cần làm hôm nay. Ưu tiên due > weak > streak > fresh.
export function buildBriefing(input: BriefingInput): Briefing {
  const hi = input.nickname ? `${input.nickname} ơi, ` : '';
  if (input.dueCount > 0) {
    return {
      line: `${hi}có ${input.dueCount} từ đến hạn ôn hôm nay rồi đó — bấm ôn ngay nha!`,
      tone: 'due',
      cta: 'review',
    };
  }
  if (input.patternTop) {
    return {
      line: `${hi}hôm nay không có từ đến hạn, nhưng '${input.patternTop.wordKey}' cứ hay sai với cậu — nhớ để ý từ đó nha.`,
      tone: 'weak',
      cta: null,
    };
  }
  if (input.streak >= 2) {
    return {
      line: `${hi}chuỗi ${input.streak} ngày học liên tiếp rồi, giỏi lắm! Hôm nay học tiếp để giữ chuỗi nha.`,
      tone: 'streak',
      cta: null,
    };
  }
  return { line: `${hi}hôm nay học từ mới hay ôn bài đều được nè — bắt đầu khi cậu sẵn sàng nha!`, tone: 'fresh', cta: null };
}

const LAST_BRIEFING_KEY = 'flyers_last_briefing_at';
const ASSISTANT_PREFS_KEY = 'flyers_3d_assistant_prefs_v2';

interface AssistantPrefs {
  muted: boolean;
  voiceReply: boolean;
}

function readAssistantPrefs(): AssistantPrefs {
  try {
    const raw = localStorage.getItem(ASSISTANT_PREFS_KEY);
    if (!raw) return { muted: false, voiceReply: true };
    const parsed = JSON.parse(raw) as Partial<AssistantPrefs>;
    return {
      muted: Boolean(parsed.muted),
      voiceReply: parsed.voiceReply === undefined ? true : Boolean(parsed.voiceReply),
    };
  } catch {
    return { muted: false, voiceReply: true };
  }
}

// Chỉ đọc to briefing 1 lần/ngày + tôn trọng muted/voiceReply của pill VA3D.
export function shouldSpeakBriefing(now: number): boolean {
  try {
    const prefs = readAssistantPrefs();
    if (prefs.muted || !prefs.voiceReply) return false;
    const raw = localStorage.getItem(LAST_BRIEFING_KEY);
    if (raw && new Date(Number(raw)).toDateString() === new Date(now).toDateString()) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

// Vẫn lưu timestamp dù muted — banner vẫn hiện, chỉ bỏ đọc to.
export function markBriefingSpoken(now: number): void {
  try {
    localStorage.setItem(LAST_BRIEFING_KEY, String(now));
  } catch {
    // storage unavailable (private mode) — bỏ qua
  }
}
