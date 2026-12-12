import { VocabItem } from '../data/flyersDecks';
import { ClassLesson } from './firestoreSync';

export interface LessonUnitGroupInfo {
  key: string;
  label: string;
}

function slugifyUnitKey(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function extractLessonUnitGroup(
  lesson: Pick<ClassLesson, 'unitLabel' | 'title'>
): LessonUnitGroupInfo {
  const unitSrc = (lesson.unitLabel || '').trim();
  const titleSrc = (lesson.title || '').trim();

  const unitNumMatch =
    unitSrc.match(/^(unit\s*\d+)/i) || titleSrc.match(/^(unit\s*\d+)/i);
  if (unitNumMatch) {
    const num = unitNumMatch[1].replace(/\s+/g, ' ').trim();
    const label = num.charAt(0).toUpperCase() + num.slice(1).toLowerCase();
    return {
      key: slugifyUnitKey(label) || 'unit',
      label,
    };
  }

  if (unitSrc) {
    const prefix = unitSrc.split(/[·–—-]/)[0]?.trim() || unitSrc;
    const label = prefix.length > 32 ? `${prefix.slice(0, 32)}…` : prefix;
    return {
      key: slugifyUnitKey(prefix) || 'unit',
      label,
    };
  }

  if (titleSrc) {
    const prefix = titleSrc.split(/[:·–—-]/)[0]?.trim() || titleSrc;
    const label = prefix.length > 32 ? `${prefix.slice(0, 32)}…` : prefix;
    return {
      key: slugifyUnitKey(prefix) || 'general',
      label,
    };
  }

  return { key: 'general', label: 'Chung của lớp' };
}

export interface GeneratedVerbItem {
  id: string;
  v1: string;
  v2: string;
  v3?: string;
  vi: string;
  sourceLabel: string;
}

export interface GeneratedPairItem {
  id: string;
  left: string;
  relation: '~' | '=' | '><';
  relationLabel: string;
  prefix: string;
  answer: string;
  acceptAnswers?: string[];
  vi: string;
  sourceLabel: string;
}

export interface GeneratedBlankItem {
  id: string;
  before: string;
  after: string;
  answer: string;
  acceptAnswers?: string[];
  viHint: string;
  sourceLabel: string;
}

export interface GeneratedChoiceItem {
  id: string;
  question: string;
  options: string[];
  answer: string;
  explanation: string;
  sourceLabel: string;
}

export interface GeneratedSentenceItem {
  id: string;
  scrambled: string;
  endingMark: string;
  viHint: string;
  answer: string;
  sourceLabel: string;
}

export interface GeneratedTranslationItem {
  id: string;
  vi: string;
  starter: string;
  answer: string;
  acceptAnswers?: string[];
  sourceLabel: string;
}

export interface GeneratedClassPart2Data {
  verbs: GeneratedVerbItem[];
  pairs: GeneratedPairItem[];
  blanks: GeneratedBlankItem[];
  wordBank: string[];
  choices: GeneratedChoiceItem[];
  sentences: GeneratedSentenceItem[];
  translations: GeneratedTranslationItem[];
  totalQuestions: number;
}

const KNOWN_PAST_V2_SET = new Set<string>([
  'saw',
  'flew',
  'slept',
  'caught',
  'bought',
  'sold',
  'said',
  'went',
  'came',
  'had',
  'made',
  'took',
  'wrote',
  'ran',
  'ate',
  'drank',
  'met',
  'told',
  'knew',
  'thought',
  'wore',
  'won',
  'lost',
  'heard',
  'kept',
  'sat',
  'stood',
  'sent',
  'spent',
  'built',
  'drew',
  'drove',
  'swam',
  'sang',
  'woke',
  'grew',
  'hid',
  'bit',
  'chose',
  'fell',
  'spoke',
  'stole',
  'began',
  'begun',
  'broke',
  'broken',
  'brought',
  'felt',
  'found',
  'forgot',
  'gave',
  'left',
  'lent',
  'threw',
  'understood',
  'did',
  'was',
  'were',
]);

const FALLBACK_WORD_POOL = [
  'lantern',
  'compass',
  'backpack',
  'museum',
  'bridge',
  'castle',
  'dolphin',
  'timetable',
  'journey',
  'feather',
];

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isLikelyPastVerb(v1: string, candidate: string): boolean {
  const cleanV1 = v1.trim().toLowerCase();
  const cleanCand = candidate.trim().toLowerCase();
  if (!cleanV1 || !cleanCand || cleanV1 === cleanCand) return false;
  if (KNOWN_PAST_V2_SET.has(cleanCand)) return true;
  if (cleanCand.endsWith('ed') && cleanCand.startsWith(cleanV1.slice(0, Math.max(2, cleanV1.length - 1)))) {
    return true;
  }
  return false;
}

export function deterministicShuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = (i * 5 + 3) % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function splitExampleAroundWord(
  example: string,
  word: string
): { before: string; after: string } | null {
  const cleanWord = word.trim();
  if (!example || !cleanWord) return null;
  const regex = new RegExp(`\\b(${escapeRegExp(cleanWord)})\\b`, 'i');
  const match = regex.exec(example);
  if (!match || match.index === undefined) return null;
  return {
    before: example.slice(0, match.index),
    after: example.slice(match.index + match[0].length),
  };
}

export function scrambleSentenceWithoutPunctuation(sentence: string): {
  scrambled: string;
  endingMark: string;
} {
  const trimmed = sentence.trim().replace(/\s+/g, ' ');
  const markMatch = trimmed.match(/([.!?]+)$/);
  const endingMark = markMatch ? markMatch[1] : '';
  const body = endingMark ? trimmed.slice(0, -endingMark.length).trim() : trimmed;
  const words = body.split(/\s+/).filter(Boolean);
  if (words.length <= 2) {
    return { scrambled: words.join(' / '), endingMark };
  }
  const copy = [...words];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = (i * 3 + 1) % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  if (copy.join(' ') === words.join(' ')) {
    copy.reverse();
  }
  return { scrambled: copy.join(' / '), endingMark };
}

function buildSentenceStarter(sentence: string): string {
  const clean = sentence.trim().replace(/[.!?]+$/g, '');
  const tokens = clean.split(/\s+/).filter(Boolean);
  if (tokens.length <= 2) return '';
  return `${tokens.slice(0, 2).join(' ')}...`;
}

function extractVerbsAndPairsFromLessons(
  lessons: ClassLesson[],
  vocabItems: Array<VocabItem & { sourceLabel: string }>
): { verbs: GeneratedVerbItem[]; pairs: GeneratedPairItem[] } {
  const verbs: GeneratedVerbItem[] = [];
  const pairs: GeneratedPairItem[] = [];
  const seenVerbs = new Set<string>();
  const seenPairs = new Set<string>();

  for (const lesson of lessons) {
    const sourceLabel = lesson.unitLabel || lesson.title;
    const lines = lesson.content.split(/\r?\n/);

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      // Match verb patterns like: "- see → saw (nhìn thấy): ..." or "start - started, begin - began - begun"
      const verbRegex =
        /\b([a-z]{2,14})\s*(?:→|->|-)\s*([a-z]{2,16})(?:\s*(?:→|->|-)\s*([a-z]{2,16}))?(?:\s*\(([^)]+)\))?/gi;
      let verbMatch: RegExpExecArray | null;
      while ((verbMatch = verbRegex.exec(line)) !== null) {
        const v1 = verbMatch[1].toLowerCase();
        const v2 = verbMatch[2].toLowerCase();
        const v3 = verbMatch[3]?.toLowerCase();
        const parenVi = (verbMatch[4] || '').trim();
        if (!isLikelyPastVerb(v1, v2)) continue;
        if (seenVerbs.has(v1)) continue;
        seenVerbs.add(v1);

        const matchingVocab = vocabItems.find((v) => v.en.trim().toLowerCase() === v1);
        const vi = parenVi || matchingVocab?.vi || `quá khứ của ${v1}`;
        verbs.push({
          id: `cls-verb-${verbs.length + 1}`,
          v1,
          v2,
          v3,
          vi,
          sourceLabel,
        });
      }

      // Match synonym / antonym pairs like: "excellent ~ brilliant" or "weekend >< in the week"
      const pairRegex = /\b([a-z][a-z\s'-]{1,22}?)\s*(><|~|=)\s*([a-z][a-z\s'-]{1,24})\b/gi;
      let pairMatch: RegExpExecArray | null;
      while ((pairMatch = pairRegex.exec(line)) !== null) {
        const left = pairMatch[1].trim().toLowerCase();
        const relation = pairMatch[2] as '~' | '=' | '><';
        const answer = pairMatch[3].trim().toLowerCase();
        if (!left || !answer || left === answer) continue;
        if (left.split(' ').length > 3 || answer.split(' ').length > 3) continue;
        const pairKey = `${left}|${relation}|${answer}`;
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);

        const prefix = answer.length >= 2 ? answer.slice(0, 2) : answer.slice(0, 1);
        const matchingLeft = vocabItems.find((v) => v.en.trim().toLowerCase() === left);
        const matchingRight = vocabItems.find((v) => v.en.trim().toLowerCase() === answer);
        const viLabel =
          matchingLeft && matchingRight
            ? `${matchingLeft.vi} ${relation} ${matchingRight.vi}`
            : matchingRight?.vi || matchingLeft?.vi || '';

        pairs.push({
          id: `cls-pair-${pairs.length + 1}`,
          left,
          relation,
          relationLabel: relation === '><' ? 'trái nghĩa' : 'đồng nghĩa',
          prefix,
          answer,
          vi: viLabel || (relation === '><' ? 'cặp từ trái nghĩa' : 'cặp từ đồng nghĩa'),
          sourceLabel,
        });
      }
    }
  }

  return { verbs, pairs };
}

function buildLessonGrammarChoices(
  lessons: ClassLesson[],
  vocabItems: Array<VocabItem & { sourceLabel: string }>
): GeneratedChoiceItem[] {
  const choices: GeneratedChoiceItem[] = [];
  const seenQuestions = new Set<string>();

  const pushChoice = (item: GeneratedChoiceItem) => {
    const key = item.question.toLowerCase();
    if (seenQuestions.has(key)) return;
    seenQuestions.add(key);
    choices.push(item);
  };

  for (const lesson of lessons) {
    const sourceLabel = lesson.unitLabel || lesson.title;
    const lowerContent = lesson.content.toLowerCase();

    // 1. Article "a" vs "an" rule taught in lesson
    if (
      (lowerContent.includes('"a"') && lowerContent.includes('"an"')) ||
      lowerContent.includes('nguyên âm (u, e, o, a, i)')
    ) {
      const anNoun = vocabItems.find((v) =>
        /^[aeiou]/i.test(v.en.trim()) && (!v.pos || v.pos.toLowerCase().includes('n'))
      );
      if (anNoun) {
        pushChoice({
          id: `cls-gr-article-${choices.length + 1}`,
          question: `Choose the right article: We saw ____ ${anNoun.en.trim()} during our trip.`,
          options: ['an', 'a', 'many', 'two'],
          answer: 'an',
          explanation: `Dùng mạo từ "an" trước danh từ số ít bắt đầu bằng nguyên âm (an ${anNoun.en.trim()}).`,
          sourceLabel,
        });
      }
      const aNoun = vocabItems.find((v) =>
        /^[bcdfghjklmnpqrstvwxyz]/i.test(v.en.trim()) &&
        (!v.pos || v.pos.toLowerCase().includes('n'))
      );
      if (aNoun) {
        pushChoice({
          id: `cls-gr-article-a-${choices.length + 1}`,
          question: `Which sentence uses "a" or "an" correctly with "${aNoun.en.trim()}"?`,
          options: [
            `a ${aNoun.en.trim()}`,
            `an ${aNoun.en.trim()}`,
            `a ${aNoun.en.trim()}s`,
            `an ${aNoun.en.trim()}s`,
          ],
          answer: `a ${aNoun.en.trim()}`,
          explanation: `"${aNoun.en.trim()}" là danh từ số ít bắt đầu bằng phụ âm nên dùng "a ${aNoun.en.trim()}".`,
          sourceLabel,
        });
      }
    }

    // 2. "There is" vs "There are" rule taught in lesson
    if (lowerContent.includes('there is') && lowerContent.includes('there are')) {
      pushChoice({
        id: `cls-gr-there-${choices.length + 1}`,
        question: 'There ____ two comfortable armchairs in the living room.',
        options: ['are', 'is', 'am', 'be'],
        answer: 'are',
        explanation: 'Dùng "There are" với danh từ đếm được số nhiều (two armchairs).',
        sourceLabel,
      });
    }

    // 3. Past Simple tense usage question from lesson's verb list
    const pastLineMatch = lesson.content.match(
      /-\s*([a-z]+)\s*(?:→|->|-)\s*([a-z]+)\s*\(([^)]+)\):\s*([^\n]+)/i
    );
    if (pastLineMatch) {
      const v1 = pastLineMatch[1].trim().toLowerCase();
      const v2 = pastLineMatch[2].trim().toLowerCase();
      const sentence = pastLineMatch[4].trim();
      const split = splitExampleAroundWord(sentence, v2);
      if (split && isLikelyPastVerb(v1, v2)) {
        const opts = Array.from(
          new Set([v2, v1, `${v1}ing`, `${v1}s`])
        ).slice(0, 4);
        if (opts.length === 4) {
          pushChoice({
            id: `cls-gr-v2-${choices.length + 1}`,
            question: `Past Simple: ${split.before}____${split.after}`,
            options: deterministicShuffle(opts),
            answer: v2,
            explanation: `Thì quá khứ đơn: động từ "${v1}" chuyển thành "${v2}".`,
            sourceLabel,
          });
        }
      }
    }

    // 4. Clock / Time rule ("quarter past" / "half past") if taught
    if (lowerContent.includes('quarter past') && lowerContent.includes('half past')) {
      pushChoice({
        id: `cls-gr-time-${choices.length + 1}`,
        question: 'How do we say "7:15" in English?',
        options: ['quarter past seven', 'half past seven', 'quarter to seven', 'seven o’clock'],
        answer: 'quarter past seven',
        explanation: 'Giờ hơn 15 phút đọc là "quarter past + giờ".',
        sourceLabel,
      });
    }
  }

  return choices;
}

function isVowelInitial(word: string): boolean {
  return /^[aeiou]/i.test(word.trim());
}

export function buildClassPart2Exercises(
  vocabItems: Array<VocabItem & { sourceLabel: string }>,
  lessons: ClassLesson[] = []
): GeneratedClassPart2Data {
  const uniqueItems: Array<VocabItem & { sourceLabel: string }> = [];
  const seen = new Set<string>();
  for (const item of vocabItems) {
    const key = item.en.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    uniqueItems.push(item);
  }

  // 1. Verbs & Synonym/Antonym Pairs extracted from lesson notes
  const { verbs: extractedVerbs, pairs: extractedPairs } = extractVerbsAndPairsFromLessons(
    lessons,
    uniqueItems
  );
  const verbs = extractedVerbs.slice(0, 8);
  const pairs = extractedPairs.slice(0, 8);

  // 2. Contextual Fill-in-the-Blank with Word Bank (up to 6 items)
  const blanks: GeneratedBlankItem[] = [];
  const blankAnswersSet = new Set<string>();
  for (const item of uniqueItems) {
    if (blanks.length >= 6) break;
    if (!item.example) continue;
    const split = splitExampleAroundWord(item.example, item.en);
    if (!split) continue;
    const cleanAnswer = item.en.trim();
    blanks.push({
      id: `cls-blank-${item.id}`,
      before: split.before,
      after: split.after,
      answer: cleanAnswer,
      acceptAnswers: item.acceptedEn,
      viHint: item.vi,
      sourceLabel: item.sourceLabel,
    });
    blankAnswersSet.add(cleanAnswer.toLowerCase());
  }

  const wordBank = deterministicShuffle(blanks.map((b) => b.answer));

  // 3. Multiple Choice: Grammar from lesson notes + Contextual sentence cloze (never trivial dictionary-only when examples exist!)
  const grammarChoices = buildLessonGrammarChoices(lessons, uniqueItems);
  const choices: GeneratedChoiceItem[] = [...grammarChoices];

  // Prioritize items NOT already blanked in Section Blanks first, then fall back to remaining items
  const choiceCandidatePool = [
    ...uniqueItems.filter((item) => !blankAnswersSet.has(item.en.trim().toLowerCase())),
    ...uniqueItems,
  ];
  const seenChoiceWords = new Set<string>();

  for (const item of choiceCandidatePool) {
    if (choices.length >= 6) break;
    const cleanWord = item.en.trim();
    const lowerWord = cleanWord.toLowerCase();
    if (seenChoiceWords.has(lowerWord)) continue;
    seenChoiceWords.add(lowerWord);

    const split = item.example ? splitExampleAroundWord(item.example, cleanWord) : null;
    const beforeHasAn = split ? /\ban\s+$/i.test(split.before) : false;
    const beforeHasA = split ? /\ba\s+$/i.test(split.before) : false;

    const samePosOthers = uniqueItems.filter(
      (other) =>
        other.en.trim().toLowerCase() !== lowerWord &&
        (!item.pos || !other.pos || other.pos === item.pos)
    );
    const anyOthers = uniqueItems.filter(
      (other) => other.en.trim().toLowerCase() !== lowerWord
    );

    const candidateWords = [
      ...samePosOthers.map((o) => o.en.trim()),
      ...anyOthers.map((o) => o.en.trim()),
      ...FALLBACK_WORD_POOL,
    ];

    const distractors: string[] = [];
    for (const cand of candidateWords) {
      if (distractors.length >= 3) break;
      const lowerCand = cand.toLowerCase();
      if (lowerCand === lowerWord) continue;
      if (distractors.some((d) => d.toLowerCase() === lowerCand)) continue;
      // Avoid breaking "a / an" clue so only the target fits cleanly or at least matches phonetically
      if (beforeHasAn && !isVowelInitial(cand)) continue;
      if (beforeHasA && isVowelInitial(cand)) continue;
      distractors.push(cand);
    }

    // Backfill if strict a/an filtering left < 3 distractors
    if (distractors.length < 3) {
      for (const cand of candidateWords) {
        if (distractors.length >= 3) break;
        const lowerCand = cand.toLowerCase();
        if (lowerCand === lowerWord) continue;
        if (distractors.some((d) => d.toLowerCase() === lowerCand)) continue;
        distractors.push(cand);
      }
    }

    if (distractors.length < 3) continue;

    const shift = choices.length % 4;
    const baseOpts = [cleanWord, ...distractors];
    const rotatedOpts = [...baseOpts.slice(shift), ...baseOpts.slice(0, shift)];

    if (split) {
      choices.push({
        id: `cls-choice-${item.id}`,
        question: `${split.before}____${split.after} (${item.vi})`,
        options: rotatedOpts,
        answer: cleanWord,
        explanation: `"${cleanWord}" nghĩa là "${item.vi}". Câu đúng: ${item.example}`,
        sourceLabel: item.sourceLabel,
      });
    } else {
      choices.push({
        id: `cls-choice-${item.id}`,
        question: `Từ nào diễn tả đúng nghĩa "${item.vi}"${item.pos ? ` (${item.pos})` : ''}?`,
        options: rotatedOpts,
        answer: cleanWord,
        explanation: `"${cleanWord}" = "${item.vi}".`,
        sourceLabel: item.sourceLabel,
      });
    }
  }

  // 4. Sentence Ordering from lesson examples (without trailing punctuation glued to a word!)
  const sentences: GeneratedSentenceItem[] = [];
  const usedInSentenceOrder = new Set<string>();
  const sentencePool = [
    ...uniqueItems.filter((item) => !blankAnswersSet.has(item.en.trim().toLowerCase())),
    ...uniqueItems,
  ];

  for (const item of sentencePool) {
    if (sentences.length >= 4) break;
    if (!item.example || item.example.length > 140) continue;
    if (usedInSentenceOrder.has(item.example.trim().toLowerCase())) continue;
    const tokens = item.example.trim().split(/\s+/).filter(Boolean);
    if (tokens.length < 4 || tokens.length > 14) continue;

    usedInSentenceOrder.add(item.example.trim().toLowerCase());
    const { scrambled, endingMark } = scrambleSentenceWithoutPunctuation(item.example);
    sentences.push({
      id: `cls-sent-${item.id}`,
      scrambled,
      endingMark,
      viHint: item.exampleVi || item.vi,
      answer: item.example.trim(),
      sourceLabel: item.sourceLabel,
    });
  }

  // 5. Vietnamese-to-English Translation (pick distinct examples NOT already shown in Sentence Ordering!)
  const translations: GeneratedTranslationItem[] = [];
  const translationPool = [
    ...uniqueItems.filter(
      (item) => item.example && !usedInSentenceOrder.has(item.example.trim().toLowerCase())
    ),
    ...uniqueItems,
  ];
  const seenTranslationExamples = new Set<string>();

  for (const item of translationPool) {
    if (translations.length >= 3) break;
    if (!item.example || !item.exampleVi || item.example.length > 140) continue;
    const normEx = item.example.trim().toLowerCase();
    if (seenTranslationExamples.has(normEx)) continue;
    const tokens = item.example.trim().split(/\s+/).filter(Boolean);
    if (tokens.length < 3 || tokens.length > 15) continue;

    seenTranslationExamples.add(normEx);
    translations.push({
      id: `cls-trans-${item.id}`,
      vi: item.exampleVi,
      starter: buildSentenceStarter(item.example),
      answer: item.example.trim(),
      sourceLabel: item.sourceLabel,
    });
  }

  return {
    verbs,
    pairs,
    blanks,
    wordBank,
    choices,
    sentences,
    translations,
    totalQuestions:
      verbs.length +
      pairs.length +
      blanks.length +
      choices.length +
      sentences.length +
      translations.length,
  };
}
