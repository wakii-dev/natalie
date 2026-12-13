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
