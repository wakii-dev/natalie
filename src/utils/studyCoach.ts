import { VocabItem } from '../data/flyersDecks';

export interface ProgressiveCoachCue {
  stage: number;
  headline: string;
  tip: string;
  syllableHint: string;
}

export function extractFirstLetterUpper(word: string): string {
  const cleaned = word.trim().replace(/^[^a-zA-Z]+/, '');
  return cleaned ? cleaned[0].toUpperCase() : '';
}

export function buildPatternPreview(word: string, revealChars = 1): string {
  let shown = 0;
  return word
    .trim()
    .split('')
    .map((ch) => {
      if (ch === ' ' || ch === '-' || ch === '/') return ch;
      if (shown < revealChars) {
        shown += 1;
        return ch;
      }
      return '•';
    })
    .join('');
}

export function buildProgressiveCoachCue(
  item: VocabItem,
  options: {
    mode: 'typing' | 'dictation' | 'mc' | 'flashcards';
    direction: 'vi-to-en' | 'en-to-vi';
    hintLevel: number;
    wrongAttempts: number;
    companionName?: string;
  }
): ProgressiveCoachCue {
  const name = options.companionName || 'Bubo';
  const cleanEn = item.en.trim();
  const lettersOnly = cleanEn.replace(/[^a-zA-Z]/g, '');
  const wordCount = cleanEn.split(/\s+/).filter(Boolean).length;
  const firstLetter = extractFirstLetterUpper(cleanEn);

  if (options.mode === 'dictation') {
    if (options.wrongAttempts >= 2 || options.hintLevel >= 2) {
      return {
        stage: 3,
        headline: `${name} bật mí cấu trúc từ nhé`,
        tip: `Từ có ${lettersOnly.length} chữ cái (${wordCount} tiếng)${item.ipa ? `, đọc là ${item.ipa}` : ''}. Gõ từng âm một cùng mình nào!`,
        syllableHint: `${buildPatternPreview(cleanEn, 2)} · Nghĩa: ${item.vi}`,
      };
    }
    if (options.wrongAttempts === 1 || options.hintLevel === 1) {
      return {
        stage: 2,
        headline: `${name} đọc chậm lại giúp cậu nè`,
        tip: `Nghe kỹ âm đầu "${firstLetter || '...'}" và độ dài ${lettersOnly.length} chữ cái nhé!`,
        syllableHint: buildPatternPreview(cleanEn, 1),
      };
    }
    return {
      stage: 1,
      headline: `${name} đang đọc chính tả cho cậu`,
      tip: 'Nghe thật kỹ, thiếu chữ nào bấm "Nghe chậm" hoặc "Gợi ý" để mình nhắc nhẹ nha!',
      syllableHint: `${wordCount > 1 ? `${wordCount} từ · ` : ''}${lettersOnly.length} chữ cái`,
    };
  }

  if (options.mode === 'mc') {
    if (options.wrongAttempts >= 1 || options.hintLevel >= 1) {
      return {
        stage: 2,
        headline: `${name} gợi ý nhanh nè`,
        tip:
          options.direction === 'vi-to-en'
            ? `Đáp án bắt đầu bằng chữ "${firstLetter}" (${lettersOnly.length} chữ cái)${item.pos ? `, loại từ: ${item.pos}` : ''}.`
            : `Nghĩa này gắn với từ "${item.en}"${item.pos ? ` (${item.pos})` : ''}${item.example ? ` — thử nhớ câu "${item.example}"` : ''}.`,
        syllableHint:
          options.direction === 'vi-to-en'
            ? buildPatternPreview(cleanEn, 2)
            : item.ipa || item.pos || '',
      };
    }
    return {
      stage: 1,
      headline: `${name} cùng cậu chọn đáp án`,
      tip: 'Cậu có thể bấm phím 1–4 hoặc nhờ mình loại bớt 2 đáp án nhiễu (50/50) bất cứ lúc nào!',
      syllableHint: item.pos ? `Từ loại: ${item.pos}` : 'Nghe phát âm để nhớ chắc hơn',
    };
  }

  if (options.mode === 'flashcards') {
    return {
      stage: 1,
      headline: `${name} hướng dẫn ôn thẻ`,
      tip: item.example
        ? `Thử đặt câu nhẩm theo ví dụ rồi lật thẻ kiểm tra nhé!`
        : `Đọc to "${item.en}" cùng mình để nhớ cả mặt chữ lẫn phát âm nha!`,
      syllableHint: item.ipa || `${lettersOnly.length} chữ cái`,
    };
  }

  // Default: typing mode
  if (options.wrongAttempts >= 2 || options.hintLevel >= 2) {
    return {
      stage: 3,
      headline: `${name} chỉ đường từng chữ nha`,
      tip:
        options.direction === 'vi-to-en'
          ? `Khung chữ: ${buildPatternPreview(cleanEn, 2)}${item.ipa ? ` · Phát âm ${item.ipa}` : ''}. Bấm Gợi ý để mở thêm chữ cái!`
          : `Gợi ý nghĩa: liên quan tới "${item.en}"${item.example ? ` (VD: ${item.example})` : ''}.`,
      syllableHint:
        options.direction === 'vi-to-en' ? buildPatternPreview(cleanEn, 2) : item.ipa || '',
    };
  }

  if (options.wrongAttempts === 1 || options.hintLevel === 1) {
    return {
      stage: 2,
      headline: `Gần đúng rồi! ${name} nhắc nhẹ nhé`,
      tip:
        options.direction === 'vi-to-en'
          ? `Bắt đầu bằng "${firstLetter}" và gồm ${lettersOnly.length} chữ cái${item.pos ? ` (${item.pos})` : ''}.`
          : `Thử nghe lại phát âm của "${item.en}" để nhớ nghĩa tiếng Việt nhé!`,
      syllableHint:
        options.direction === 'vi-to-en' ? buildPatternPreview(cleanEn, 1) : item.ipa || '',
    };
  }

  return {
    stage: 1,
    headline: `${name} đang học cùng cậu`,
    tip:
      options.direction === 'vi-to-en'
        ? `Từ này có ${lettersOnly.length} chữ cái${item.pos ? ` (${item.pos})` : ''}. Chưa nhớ rõ cứ nhờ mình gợi ý từng bước!`
        : `Nghe phát âm rồi đoán nghĩa tự nhiên, sai không sao mình sửa cùng nhau nhé!`,
    syllableHint: `${wordCount > 1 ? `${wordCount} từ · ` : ''}${lettersOnly.length} chữ cái`,
  };
}
