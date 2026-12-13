import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, HelpCircle, RotateCcw, SkipForward, Sparkles, Trophy, Volume2, XCircle } from 'lucide-react';
import { VocabItem } from '../data/flyersDecks';
import { deriveTwoLetterPrefix } from '../utils/answerMatch';
import {
  ASSISTANT_COACH_COMMAND_EVENT,
  AssistantCoachCommandDetail,
  emitDeckCelebration,
  emitLiveActivityEvent,
} from '../utils/petBridge';
import { speakEnglish } from '../utils/speech';
import { buildProgressiveCoachCue } from '../utils/studyCoach';
import { AssistantCoachBar } from './AssistantCoachBar';
import { ExampleSentence } from './ExampleSentence';

export type Direction = 'vi-to-en' | 'en-to-vi';

interface TypingQuizProps {
  items: VocabItem[];
  deckTitle: string;
  currentIndex: number;
  direction: Direction;
  autoSpeak: boolean;
  dictationMode?: boolean;
  score: number;
  answeredIds: Record<string, 'correct' | 'wrong'>;
  onIndexChange: (index: number) => void;
  onResult: (itemId: string, isCorrect: boolean) => void;
  onRestart: () => void;
  onRetryMissed: (missedItems: VocabItem[]) => void;
}

function normalizeAnswer(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function stripParens(value: string): string {
  return value.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
}

function isMatch(input: string, item: VocabItem, direction: Direction): boolean {
  const cleanInput = normalizeAnswer(input);
  if (!cleanInput) return false;

  if (direction === 'vi-to-en') {
    const candidates = [
      item.en,
      item.en.replace(/\.\.\./g, '').trim(),
      ...(item.acceptedEn ?? []),
    ];
    return candidates.some((cand) => normalizeAnswer(cand) === cleanInput);
  }

  const strippedExpected = stripParens(item.vi);
  const variants = strippedExpected
    .split(/[/;,]/)
    .map((part) => normalizeAnswer(part))
    .filter(Boolean);

  return (
    cleanInput === normalizeAnswer(item.vi) ||
    cleanInput === normalizeAnswer(strippedExpected) ||
    variants.includes(cleanInput)
  );
}

function buildMaskedHint(target: string, revealCount: number): string {
  let lettersShown = 0;
  return target
    .split('')
    .map((char) => {
      if (char === ' ' || char === '/') return char;
      if (lettersShown < revealCount) {
        lettersShown += 1;
        return char;
      }
      return '_';
    })
    .join('');
}

export function TypingQuiz({
  items,
  deckTitle,
  currentIndex,
  direction,
  autoSpeak,
  dictationMode = false,
  score,
  answeredIds,
  onIndexChange,
  onResult,
  onRestart,
  onRetryMissed,
}: TypingQuizProps) {
  const [answer, setAnswer] = useState('');
  const [hintLevel, setHintLevel] = useState(0);
  const [wrongAttempts, setWrongAttempts] = useState(0);
  const [showMeaning, setShowMeaning] = useState(false);
  const [showTwoLetterPrefix, setShowTwoLetterPrefix] = useState(
    () => dictationMode || deckTitle.toLowerCase().includes('part 1')
  );
  const [feedback, setFeedback] = useState<{
    status: 'correct' | 'wrong' | 'skipped';
    message: string;
    expected: string;
  } | null>(null);

  useEffect(() => {
    setShowTwoLetterPrefix(dictationMode || deckTitle.toLowerCase().includes('part 1'));
  }, [dictationMode, deckTitle]);

  const inputRef = useRef<HTMLInputElement>(null);
  const nextBtnRef = useRef<HTMLButtonElement>(null);
  const celebratedRunRef = useRef(false);

  const isCompleted = currentIndex >= items.length;
  const currentItem = !isCompleted ? items[currentIndex] : null;
  const isLocked =
    feedback?.status === 'correct' || feedback?.status === 'skipped';

  const isPart1Deck = deckTitle.toLowerCase().includes('part 1');
  const activityKind = dictationMode ? 'review' : 'flashcards';
  const activityTitle = dictationMode
    ? `Nghe chính tả · ${deckTitle}`
    : `Luyện gõ từ · ${deckTitle}`;

  const coachCue = useMemo(() => {
    if (!currentItem) return null;
    return buildProgressiveCoachCue(currentItem, {
      mode: dictationMode ? 'dictation' : 'typing',
      direction: dictationMode ? 'vi-to-en' : direction,
      hintLevel,
      wrongAttempts,
    });
  }, [currentItem, dictationMode, direction, hintLevel, wrongAttempts]);

  useEffect(() => {
    setAnswer('');
    setHintLevel(0);
    setWrongAttempts(0);
    setShowMeaning(isPart1Deck);
    setFeedback(null);

    if (currentItem) {
      if (dictationMode || (direction === 'en-to-vi' && autoSpeak)) {
        speakEnglish(currentItem.en);
      }
      const cue = buildProgressiveCoachCue(currentItem, {
        mode: dictationMode ? 'dictation' : 'typing',
        direction: dictationMode ? 'vi-to-en' : direction,
        hintLevel: 0,
        wrongAttempts: 0,
      });
      emitLiveActivityEvent({
        activityKind,
        title: activityTitle,
        phase: 'playing',
        outcome: 'info',
        emote: 'nod',
        silentSpeech: true,
        word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
        progressLabel: `Câu ${currentIndex + 1}/${items.length}`,
        hintText: cue.tip,
        canHint: true,
        assistLabel: 'Gợi ý chữ cái',
        assistKind: 'hint',
        assistReady: true,
      });
    } else if (items.length > 0 && isCompleted) {
      const accuracy = Math.round((score / items.length) * 100);
      const isPerfect = score === items.length;
      if (!celebratedRunRef.current) {
        celebratedRunRef.current = true;
        emitDeckCelebration({
          deckTitle,
          score,
          total: items.length,
          isPerfect,
          headline: isPerfect ? 'Hoàn thành xuất sắc 100%!' : 'Hoàn thành bộ từ vựng!',
          subtitle: isPerfect
            ? dictationMode
              ? `Xuất sắc! Đạt 100% (${score}/${items.length}) Nghe & Viết!`
              : `Xuất sắc! Đạt 100% (${score}/${items.length}) Gõ từ vựng!`
            : dictationMode
            ? `Chúc mừng! Hoàn thành ${score}/${items.length} từ (${accuracy}%) Nghe & Viết!`
            : `Chúc mừng! Hoàn thành ${score}/${items.length} từ (${accuracy}%) Gõ từ vựng!`,
        });
      }
      emitLiveActivityEvent({
        activityKind,
        title: activityTitle,
        phase: 'round_end',
        outcome: accuracy >= 80 ? 'great' : 'good',
        emote: accuracy >= 80 ? 'celebrate' : 'happy',
        score,
        progressLabel: `${score}/${items.length} (${accuracy}%)`,
        message:
          accuracy >= 80
            ? `Xuất sắc ${score}/${items.length} câu! Chơi mini game ăn mừng cùng mình nhé!`
            : `Cậu đã hoàn thành ${score}/${items.length} câu! Ôn thêm một vòng game nhẹ nhàng nha.`,
      });
    }
    if (!isCompleted) {
      celebratedRunRef.current = false;
    }

    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);

    return () => window.clearTimeout(focusTimer);
  }, [
    currentIndex,
    items,
    direction,
    autoSpeak,
    dictationMode,
    isPart1Deck,
    isCompleted,
    score,
    activityKind,
    activityTitle,
    currentItem,
  ]);

  useEffect(() => {
    return () => {
      emitLiveActivityEvent({
        activityKind,
        title: activityTitle,
        phase: 'exit',
      });
    };
  }, [activityKind, activityTitle]);

  useEffect(() => {
    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || isCompleted) return;
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (isLocked) {
        if (target instanceof HTMLButtonElement && target !== nextBtnRef.current) {
          return;
        }
        e.preventDefault();
        onIndexChange(currentIndex + 1);
        return;
      }

      if (
        target === document.body ||
        target === null
      ) {
        e.preventDefault();
        handleCheck();
      }
    };

    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  });

  const effectiveDirection: Direction = dictationMode ? 'vi-to-en' : direction;

  const targetAnswer = currentItem
    ? effectiveDirection === 'vi-to-en'
      ? currentItem.en
      : currentItem.vi
    : '';

  const promptText = currentItem
    ? effectiveDirection === 'vi-to-en'
      ? currentItem.vi
      : currentItem.en
    : '';

  const advanceToNext = useCallback(() => {
    onIndexChange(currentIndex + 1);
  }, [currentIndex, onIndexChange]);

  const handleCheck = () => {
    if (!currentItem) return;
    if (isLocked) {
      advanceToNext();
      return;
    }
    if (!answer.trim()) {
      inputRef.current?.focus();
      return;
    }

    const prefixInfo =
      showTwoLetterPrefix && effectiveDirection === 'vi-to-en'
        ? deriveTwoLetterPrefix(currentItem.en)
        : null;

    const correct =
      isMatch(answer, currentItem, effectiveDirection) ||
      (prefixInfo !== null &&
        isMatch(`${prefixInfo.prefix}${answer}`, currentItem, effectiveDirection));

    if (correct) {
      const alreadyAnswered = answeredIds[currentItem.id] !== undefined;
      if (!alreadyAnswered) {
        onResult(currentItem.id, true);
      }
      if (autoSpeak || effectiveDirection === 'vi-to-en') {
        speakEnglish(currentItem.en);
      }
      setFeedback({
        status: 'correct',
        message: 'Tuyệt vời! Chính xác rồi!',
        expected: targetAnswer,
      });
      emitLiveActivityEvent({
        activityKind,
        title: activityTitle,
        phase: 'playing',
        outcome: 'good',
        emote: 'celebrate',
        jumpSpin: true,
        moodDelta: 4,
        word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
        progressLabel: `Câu ${currentIndex + 1}/${items.length}`,
        message: `Chính xác "${currentItem.en}"! Cậu nhớ rất chắc đấy!`,
        canHint: false,
        assistReady: false,
      });
      window.setTimeout(() => {
        nextBtnRef.current?.focus();
      }, 20);
    } else {
      if (answeredIds[currentItem.id] === undefined) {
        onResult(currentItem.id, false);
      }
      const nextWrong = wrongAttempts + 1;
      setWrongAttempts(nextWrong);
      const nextCue = buildProgressiveCoachCue(currentItem, {
        mode: dictationMode ? 'dictation' : 'typing',
        direction: effectiveDirection,
        hintLevel,
        wrongAttempts: nextWrong,
      });
      setFeedback({
        status: 'wrong',
        message: 'Suýt đúng rồi! Xem gợi ý của Bubo bên trên rồi thử lại nhé.',
        expected: targetAnswer,
      });
      emitLiveActivityEvent({
        activityKind,
        title: activityTitle,
        phase: 'playing',
        outcome: 'miss',
        emote: 'think',
        word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
        progressLabel: `Câu ${currentIndex + 1}/${items.length}`,
        hintText: nextCue.tip,
        canHint: true,
        assistLabel: 'Mở gợi ý chữ',
        assistKind: 'hint',
        assistReady: true,
        message: nextCue.tip,
      });
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 20);
    }
  };

  const handleSkip = () => {
    if (!currentItem || isLocked) return;
    if (answeredIds[currentItem.id] === undefined) {
      onResult(currentItem.id, false);
    }
    if (autoSpeak) {
      speakEnglish(currentItem.en);
    }
    setFeedback({
      status: 'skipped',
      message: 'Không sao, xem đáp án và nhớ cho lần sau nhé!',
      expected: targetAnswer,
    });
    emitLiveActivityEvent({
      activityKind,
      title: activityTitle,
      phase: 'playing',
      outcome: 'info',
      emote: 'nod',
      word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
      progressLabel: `Câu ${currentIndex + 1}/${items.length}`,
      canHint: false,
      assistReady: false,
      message: `Đáp án là "${targetAnswer}" (${currentItem.vi}). Đọc nhẩm 1 lần nào!`,
    });
    window.setTimeout(() => {
      nextBtnRef.current?.focus();
    }, 20);
  };

  const handleHint = useCallback(() => {
    if (!currentItem || isLocked) return;
    const letterCount = targetAnswer.replace(/[\s/]/g, '').length;
    const nextHint = Math.min(hintLevel + 1, Math.max(1, letterCount - 1));
    setHintLevel(nextHint);
    const nextCue = buildProgressiveCoachCue(currentItem, {
      mode: dictationMode ? 'dictation' : 'typing',
      direction: effectiveDirection,
      hintLevel: nextHint,
      wrongAttempts,
    });
    emitLiveActivityEvent({
      activityKind,
      title: activityTitle,
      phase: 'playing',
      outcome: 'info',
      emote: 'talk',
      word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
      progressLabel: `Câu ${currentIndex + 1}/${items.length}`,
      hintText: nextCue.tip,
      canHint: true,
      assistLabel: 'Thêm 1 chữ cái',
      assistKind: 'hint',
      assistReady: true,
      message: `Mình hé lộ gợi ý: ${buildMaskedHint(targetAnswer, nextHint)}`,
    });
    inputRef.current?.focus();
  }, [
    currentItem,
    isLocked,
    targetAnswer,
    hintLevel,
    dictationMode,
    effectiveDirection,
    wrongAttempts,
    activityKind,
    activityTitle,
    currentIndex,
    items.length,
  ]);

  useEffect(() => {
    const onCoachCmd = (ev: Event) => {
      const detail = (ev as CustomEvent<AssistantCoachCommandDetail>).detail;
      if (!detail || isCompleted || !currentItem) return;
      if (detail.command === 'hint' || detail.command === 'powerup') {
        handleHint();
      } else if (detail.command === 'speak-slow') {
        speakEnglish(currentItem.en, 0.7);
      } else if (detail.command === 'speak-normal') {
        speakEnglish(currentItem.en, 0.96);
      } else if (detail.command === 'next' && isLocked) {
        advanceToNext();
      }
    };
    window.addEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCmd);
    return () => window.removeEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCmd);
  }, [isCompleted, currentItem, isLocked, handleHint, advanceToNext]);

  if (items.length === 0) {
    return (
      <div className="bg-white border-2 border-[#BFDBFE] rounded-3xl p-8 text-center shadow-sm">
        <h2 className="font-display text-xl font-extrabold text-[#0F2744]">Bộ từ vựng đang trống</h2>
        <p className="mt-2 text-sm text-[#5A6577]">
          Hãy chọn một bộ từ khác hoặc tạo bộ từ mới để bắt đầu luyện tập.
        </p>
      </div>
    );
  }

  if (isCompleted) {
    const missedItems = items.filter((item) => answeredIds[item.id] !== 'correct');
    const accuracy = Math.round((score / items.length) * 100);
    const isPerfect = score === items.length;

    return (
      <section
        className={`rounded-3xl p-6 sm:p-10 shadow-sm border-2 ${
          isPerfect
            ? 'bg-gradient-to-br from-[#FFFBEB] via-[#FFFFFF] to-[#EFF6FF] border-[#FACC15]'
            : 'bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-[#BFDBFE]'
        }`}
      >
        <div className="max-w-lg mx-auto text-center">
          {isPerfect && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF3C7] border border-[#FCD34D] text-[#B45309] text-xs font-extrabold mb-3">
              <Trophy className="w-3.5 h-3.5 text-[#D97706]" />
              <span>100% Xuất sắc!</span>
              <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
            </div>
          )}
          <p className="text-sm font-bold text-[#0284C7]">{deckTitle}</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold text-[#0F2744]">
            {isPerfect ? 'Hoàn thành xuất sắc 100%!' : 'Hoàn thành lượt luyện tập'}
          </h1>
          <p className="mt-2 text-[#5A6577]">
            {isPerfect
              ? 'Tuyệt vời! Bạn đã đạt điểm tuyệt đối 100% toàn bộ bộ từ vựng!'
              : 'Bạn đã hoàn thành toàn bộ danh sách từ vựng trong chế độ gõ từ.'}
          </p>

          <div className="mt-8 grid grid-cols-3 gap-4 border-y border-[#DCE7F5] py-6">
            <div>
              <p className="text-xs font-medium text-[#5A6577]">Điểm số</p>
              <p className="mt-1 text-2xl font-extrabold text-[#0F2744] tabular-nums">
                {score}/{items.length}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#5A6577]">Độ chính xác</p>
              <p className="mt-1 text-2xl font-extrabold text-[#0284C7] tabular-nums">{accuracy}%</p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#5A6577]">Cần ôn lại</p>
              <p className="mt-1 text-2xl font-extrabold text-[#0F2744] tabular-nums">
                {missedItems.length}
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {missedItems.length > 0 && (
              <button
                type="button"
                onClick={() => onRetryMissed(missedItems)}
                className="px-5 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0"
              >
                Ôn lại {missedItems.length} từ chưa đúng
              </button>
            )}
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-[#0F2744] bg-[#EFF6FF] border border-[#BFDBFE] hover:bg-[#DBEAFE] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4 text-[#0284C7]" />
              Làm lại toàn bộ
            </button>
          </div>
        </div>
      </section>
    );
  }

  const maskedHint = hintLevel > 0 ? buildMaskedHint(targetAnswer, hintLevel) : null;
  const progressPercent = Math.round(((currentIndex + 1) / items.length) * 100);

  return (
    <section className="bg-white border-2 border-[#BFDBFE] rounded-3xl p-4 sm:p-8 shadow-sm">
      <div className="flex items-center justify-between gap-2.5 sm:gap-4">
        <div className="text-xs sm:text-sm text-[#5A6577] flex flex-wrap items-center gap-2">
          <span className="font-semibold text-[#0F2744] tabular-nums">
            Câu {currentIndex + 1}/{items.length}
          </span>
          {currentItem?.pos && (
            <>
              <span aria-hidden="true">·</span>
              <span>{currentItem.pos}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>
            {dictationMode
              ? 'Nghe chính tả'
              : direction === 'vi-to-en'
              ? 'Việt → Anh'
              : 'Anh → Việt'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {effectiveDirection === 'vi-to-en' && (
            <button
              type="button"
              onClick={() => {
                setShowTwoLetterPrefix((prev) => !prev);
                window.setTimeout(() => inputRef.current?.focus(), 20);
              }}
              aria-pressed={showTwoLetterPrefix}
              title="Hiện sẵn 2 chữ cái đầu như bài chính tả trên lớp"
              className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                showTwoLetterPrefix
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-white border-[#DCE7F5] text-[#475569] hover:border-[#7DD3FC] hover:text-[#0369A1]'
              }`}
            >
              Gợi ý 2 chữ đầu
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              if (e.detail > 0) {
                if (isLocked) nextBtnRef.current?.focus();
                else inputRef.current?.focus();
              }
              if (currentItem) speakEnglish(currentItem.en);
            }}
            title="Nghe phát âm tiếng Anh"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Volume2 className="w-4 h-4 text-[#0284C7]" />
            Nghe phát âm
          </button>
        </div>
      </div>

      <div className="mt-3 w-full h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] rounded-full transition-all duration-200"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {coachCue && (
        <div className="mt-4">
          <AssistantCoachBar
            headline={
              feedback?.status === 'correct'
                ? 'Chính xác rồi! Giỏi lắm!'
                : coachCue.headline
            }
            tip={
              feedback?.status === 'correct'
                ? `Cậu nắm rất chắc từ "${currentItem?.en}" rồi. Bấm Next để sang câu tiếp nhé!`
                : coachCue.tip
            }
            badgeText={coachCue.syllableHint || undefined}
            tone={
              feedback?.status === 'correct'
                ? 'good'
                : wrongAttempts > 0
                ? 'encourage'
                : 'coach'
            }
            word={currentItem}
            hintLabel="Mở 1 chữ"
            hintDisabled={isLocked}
            onHint={handleHint}
            quickGameId={dictationMode ? 'scramble' : 'boss'}
            quickGameLabel="Đấu Boss ôn từ"
          />
        </div>
      )}

      {dictationMode ? (
        <div className="mt-5 mb-5 sm:mt-8 sm:mb-6 text-center">
          <p className="text-xs font-medium text-[#5A6577]">
            Nghe phát âm và gõ lại chính xác từ tiếng Anh
          </p>
          <div className="mt-3.5 sm:mt-4 grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={(e) => {
                if (e.detail > 0) {
                  if (isLocked) nextBtnRef.current?.focus();
                  else inputRef.current?.focus();
                }
                if (currentItem) speakEnglish(currentItem.en, 0.95);
              }}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0"
            >
              <Volume2 className="w-5 h-5" />
              Nghe chuẩn (1.0x)
            </button>
            <button
              type="button"
              onClick={(e) => {
                if (e.detail > 0) {
                  if (isLocked) nextBtnRef.current?.focus();
                  else inputRef.current?.focus();
                }
                if (currentItem) speakEnglish(currentItem.en, 0.68);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-sm font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Volume2 className="w-4 h-4 text-[#0284C7] shrink-0" />
              Nghe chậm (0.7x)
            </button>
            <button
              type="button"
              onClick={(e) => {
                if (e.detail > 0) {
                  if (isLocked) nextBtnRef.current?.focus();
                  else inputRef.current?.focus();
                }
                setShowMeaning((prev) => !prev);
              }}
              className="inline-flex items-center justify-center px-3 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-sm font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              {showMeaning ? 'Ẩn nghĩa' : 'Xem nghĩa gợi ý'}
            </button>
          </div>
          {showMeaning && currentItem && (
            <div className="mt-3.5 flex flex-col items-center gap-2">
              {currentItem.image && (
                <img
                  src={currentItem.image}
                  alt={currentItem.vi}
                  referrerPolicy="no-referrer"
                  className="w-24 h-24 sm:w-28 sm:h-28 object-contain rounded-2xl border border-[#DCE7F5] bg-[#F8FBFF] p-1.5"
                />
              )}
              <p className="text-sm sm:text-base font-bold text-[#0F2744]">
                Nghĩa: {currentItem.vi}
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-5 mb-5 sm:mt-8 sm:mb-6 text-center">
          {direction === 'vi-to-en' && currentItem?.image && (
            <img
              src={currentItem.image}
              alt={currentItem.vi}
              className="w-28 h-28 sm:w-36 sm:h-36 object-contain rounded-2xl border border-[#DCE7F5] bg-[#F8FBFF] p-1.5 mx-auto mb-3.5"
            />
          )}
          <p className="text-xs font-medium text-[#5A6577]">
            {direction === 'vi-to-en' ? 'Nghĩa tiếng Việt' : 'Từ / Cụm từ tiếng Anh'}
          </p>
          <h1 className="mt-2 font-display text-2xl sm:text-4xl font-extrabold text-[#0F2744] tracking-tight [text-wrap:balance]">
            {promptText}
          </h1>
          {direction === 'en-to-vi' && currentItem?.ipa && (
            <p className="mt-2 text-sm font-mono text-[#0284C7]">{currentItem.ipa}</p>
          )}
        </div>
      )}

      {maskedHint && (
        <div className="mb-5 text-center">
          <span className="text-xs text-[#5A6577] mr-2">Gợi ý:</span>
          <span className="font-mono text-base font-bold tracking-widest text-[#0284C7]">
            {maskedHint}
          </span>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleCheck();
        }}
        className="max-w-xl mx-auto"
      >
        <label htmlFor="typing-answer-input" className="sr-only">
          {effectiveDirection === 'vi-to-en' ? 'Gõ từ tiếng Anh' : 'Gõ nghĩa tiếng Việt'}
        </label>
        {showTwoLetterPrefix && effectiveDirection === 'vi-to-en' && currentItem ? (
          <div className="flex items-center gap-2 bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl px-3.5 py-2 focus-within:bg-white focus-within:border-[#0EA5E9] focus-within:ring-2 focus-within:ring-[#0EA5E9]/20 transition-colors">
            <span className="px-2.5 py-1 rounded-lg bg-[#E0F2FE] text-[#0369A1] border border-[#7DD3FC] font-mono text-base sm:text-lg font-bold select-none shrink-0">
              {deriveTwoLetterPrefix(currentItem.en).prefix}
            </span>
            <input
              id="typing-answer-input"
              ref={inputRef}
              type="text"
              value={answer}
              disabled={isLocked}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Gõ phần chữ còn lại..."
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="flex-1 min-w-0 py-1.5 text-base sm:text-lg font-medium text-[#0F2744] bg-transparent outline-none"
            />
          </div>
        ) : (
          <input
            id="typing-answer-input"
            ref={inputRef}
            type="text"
            value={answer}
            disabled={isLocked}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder={
              dictationMode
                ? 'Nghe và gõ từ tiếng Anh...'
                : direction === 'vi-to-en'
                ? 'Gõ từ tiếng Anh...'
                : 'Gõ nghĩa tiếng Việt...'
            }
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="w-full px-3.5 sm:px-4 py-3 sm:py-3.5 text-base sm:text-lg text-center font-medium text-[#0F2744] bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none transition-colors"
          />
        )}

        <div className="mt-3.5 sm:mt-4 grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-center gap-2 sm:gap-3">
          <button
            type="submit"
            disabled={isLocked}
            className="col-span-2 sm:col-span-1 px-6 py-3 sm:py-2.5 text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs disabled:opacity-50 transition-all whitespace-nowrap shrink-0"
          >
            Kiểm tra
          </button>

          <button
            type="button"
            disabled={isLocked}
            onClick={handleHint}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <HelpCircle className="w-4 h-4 text-[#0284C7]" />
            Gợi ý
          </button>

          <button
            type="button"
            disabled={isLocked}
            onClick={handleSkip}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <SkipForward className="w-4 h-4" />
            Bỏ qua
          </button>
        </div>
      </form>

      <div className="mt-5 sm:mt-6 min-h-[76px] sm:min-h-[84px]">
        {feedback && (
          <div
            role="status"
            className={`max-w-xl mx-auto p-3.5 sm:p-4 rounded-xl border ${
              feedback.status === 'correct'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : feedback.status === 'wrong'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-slate-50 border-slate-200 text-slate-800'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                {feedback.status === 'correct' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                )}
                <div className="text-sm min-w-0">
                  <p className="font-semibold">{feedback.message}</p>
                  {feedback.status === 'wrong' ? (
                    currentItem?.ipa && (
                      <p className="mt-1">
                        Phiên âm:{' '}
                        <span className="font-mono font-semibold">
                          {currentItem.ipa}
                        </span>
                      </p>
                    )
                  ) : (
                    <>
                      <p className="mt-1">
                        Đáp án:{' '}
                        <span className="font-bold">{feedback.expected}</span>
                        {currentItem?.ipa && (
                          <span className="ml-2 font-mono text-xs opacity-75">
                            {currentItem.ipa}
                          </span>
                        )}
                      </p>
                      {dictationMode && currentItem && (
                        <p className="mt-1 text-xs font-medium">
                          Nghĩa: {currentItem.vi}
                        </p>
                      )}
                      {currentItem?.image && (dictationMode || direction === 'en-to-vi') && (
                        <img
                          src={currentItem.image}
                          alt={currentItem.en}
                          className="mt-2 w-16 h-16 sm:w-20 sm:h-20 object-contain rounded-lg border border-slate-200 bg-white p-1"
                        />
                      )}
                      {currentItem && <ExampleSentence item={currentItem} />}
                    </>
                  )}
                </div>
              </div>

              <button
                ref={nextBtnRef}
                type="button"
                onClick={advanceToNext}
                className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 text-sm sm:text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  feedback.status === 'correct'
                    ? 'text-white bg-emerald-600 hover:bg-emerald-700'
                    : 'text-slate-700 bg-white border border-slate-300 hover:bg-slate-50'
                }`}
              >
                Next
                <ArrowRight className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      <p className="hidden sm:block mt-4 text-center text-xs text-slate-400">
        Nhấn <kbd className="font-mono px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded">Enter</kbd> để kiểm tra nhanh
      </p>
    </section>
  );
}
