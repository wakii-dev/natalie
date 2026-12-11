import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, HelpCircle, RotateCcw, SkipForward, Volume2, XCircle } from 'lucide-react';
import { VocabItem } from '../data/flyersDecks';
import { speakEnglish } from '../utils/speech';

export type Direction = 'vi-to-en' | 'en-to-vi';

interface TypingQuizProps {
  items: VocabItem[];
  deckTitle: string;
  currentIndex: number;
  direction: Direction;
  autoSpeak: boolean;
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
  score,
  answeredIds,
  onIndexChange,
  onResult,
  onRestart,
  onRetryMissed,
}: TypingQuizProps) {
  const [answer, setAnswer] = useState('');
  const [hintLevel, setHintLevel] = useState(0);
  const [feedback, setFeedback] = useState<{
    status: 'correct' | 'wrong' | 'skipped';
    message: string;
    expected: string;
  } | null>(null);
  const [isAdvancing, setIsAdvancing] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<number | null>(null);

  const isCompleted = currentIndex >= items.length;
  const currentItem = !isCompleted ? items[currentIndex] : null;

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setAnswer('');
    setHintLevel(0);
    setFeedback(null);
    setIsAdvancing(false);

    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (currentItem && direction === 'en-to-vi' && autoSpeak) {
      speakEnglish(currentItem.en);
    }

    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);

    return () => window.clearTimeout(focusTimer);
  }, [currentIndex, items, direction, autoSpeak]);

  const targetAnswer = currentItem
    ? direction === 'vi-to-en'
      ? currentItem.en
      : currentItem.vi
    : '';

  const promptText = currentItem
    ? direction === 'vi-to-en'
      ? currentItem.vi
      : currentItem.en
    : '';

  const advanceToNext = () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    onIndexChange(currentIndex + 1);
  };

  const handleCheck = () => {
    if (!currentItem || isAdvancing) return;
    if (!answer.trim()) {
      inputRef.current?.focus();
      return;
    }

    const correct = isMatch(answer, currentItem, direction);

    if (correct) {
      const alreadyAnswered = answeredIds[currentItem.id] !== undefined;
      if (!alreadyAnswered) {
        onResult(currentItem.id, true);
      }
      if (autoSpeak || direction === 'vi-to-en') {
        speakEnglish(currentItem.en);
      }
      setFeedback({
        status: 'correct',
        message: 'Chính xác!',
        expected: targetAnswer,
      });
      setIsAdvancing(true);
      timerRef.current = window.setTimeout(() => {
        onIndexChange(currentIndex + 1);
      }, 950);
    } else {
      if (answeredIds[currentItem.id] === undefined) {
        onResult(currentItem.id, false);
      }
      setFeedback({
        status: 'wrong',
        message: 'Chưa đúng. Hãy gõ lại đáp án đúng hoặc chuyển câu tiếp theo.',
        expected: targetAnswer,
      });
    }
  };

  const handleSkip = () => {
    if (!currentItem || isAdvancing) return;
    if (answeredIds[currentItem.id] === undefined) {
      onResult(currentItem.id, false);
    }
    if (autoSpeak) {
      speakEnglish(currentItem.en);
    }
    setFeedback({
      status: 'skipped',
      message: 'Đã bỏ qua câu này.',
      expected: targetAnswer,
    });
    setIsAdvancing(true);
    timerRef.current = window.setTimeout(() => {
      onIndexChange(currentIndex + 1);
    }, 1250);
  };

  const handleHint = () => {
    if (!currentItem || isAdvancing) return;
    const letterCount = targetAnswer.replace(/[\s/]/g, '').length;
    setHintLevel((prev) => Math.min(prev + 1, Math.max(1, letterCount - 1)));
    inputRef.current?.focus();
  };

  if (items.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <h2 className="text-xl font-semibold text-slate-900">Bộ từ vựng đang trống</h2>
        <p className="mt-2 text-sm text-slate-600">
          Hãy chọn một bộ từ khác hoặc tạo bộ từ mới để bắt đầu luyện tập.
        </p>
      </div>
    );
  }

  if (isCompleted) {
    const missedItems = items.filter((item) => answeredIds[item.id] !== 'correct');
    const accuracy = Math.round((score / items.length) * 100);

    return (
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10">
        <div className="max-w-lg mx-auto text-center">
          <p className="text-sm font-medium text-[#1769AA]">{deckTitle}</p>
          <h1 className="mt-2 text-3xl font-bold text-slate-900">Hoàn thành lượt luyện tập</h1>
          <p className="mt-2 text-slate-600">
            Bạn đã hoàn thành toàn bộ danh sách từ vựng trong chế độ gõ từ.
          </p>

          <div className="mt-8 grid grid-cols-3 gap-4 border-y border-slate-200 py-6">
            <div>
              <p className="text-xs font-medium text-slate-500">Điểm số</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {score}/{items.length}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Độ chính xác</p>
              <p className="mt-1 text-2xl font-bold text-[#1769AA] tabular-nums">{accuracy}%</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Cần ôn lại</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {missedItems.length}
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {missedItems.length > 0 && (
              <button
                type="button"
                onClick={() => onRetryMissed(missedItems)}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1769AA] rounded-lg hover:bg-[#12558B] transition-colors whitespace-nowrap shrink-0"
              >
                Ôn lại {missedItems.length} từ chưa đúng
              </button>
            )}
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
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
    <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
      <div className="flex items-center justify-between gap-4">
        <div className="text-xs sm:text-sm text-slate-500 flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-700 tabular-nums">
            Câu {currentIndex + 1}/{items.length}
          </span>
          {currentItem?.pos && (
            <>
              <span aria-hidden="true">·</span>
              <span>{currentItem.pos}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>{direction === 'vi-to-en' ? 'Việt → Anh' : 'Anh → Việt'}</span>
        </div>

        <button
          type="button"
          onClick={() => currentItem && speakEnglish(currentItem.en)}
          title="Nghe phát âm tiếng Anh"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Volume2 className="w-4 h-4 text-[#1769AA]" />
          Nghe phát âm
        </button>
      </div>

      <div className="mt-3 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div
          className="h-full bg-[#1769AA] transition-all duration-200"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <div className="mt-8 mb-6 text-center">
        <p className="text-xs font-medium text-slate-500">
          {direction === 'vi-to-en' ? 'Nghĩa tiếng Việt' : 'Từ / Cụm từ tiếng Anh'}
        </p>
        <h1 className="mt-2 text-2xl sm:text-4xl font-bold text-slate-900 tracking-tight [text-wrap:balance]">
          {promptText}
        </h1>
        {direction === 'en-to-vi' && currentItem?.ipa && (
          <p className="mt-2 text-sm font-mono text-slate-500">{currentItem.ipa}</p>
        )}
      </div>

      {maskedHint && (
        <div className="mb-5 text-center">
          <span className="text-xs text-slate-500 mr-2">Gợi ý:</span>
          <span className="font-mono text-base font-semibold tracking-widest text-[#1769AA]">
            {maskedHint}
          </span>
        </div>
      )}

      <div className="max-w-xl mx-auto">
        <label htmlFor="typing-answer-input" className="sr-only">
          {direction === 'vi-to-en' ? 'Gõ từ tiếng Anh' : 'Gõ nghĩa tiếng Việt'}
        </label>
        <input
          id="typing-answer-input"
          ref={inputRef}
          type="text"
          value={answer}
          disabled={isAdvancing}
          onChange={(e) => setAnswer(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleCheck();
            }
          }}
          placeholder={
            direction === 'vi-to-en' ? 'Gõ từ tiếng Anh...' : 'Gõ nghĩa tiếng Việt...'
          }
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className="w-full px-4 py-3.5 text-lg text-center font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-[#1769AA] focus:ring-2 focus:ring-[#1769AA]/20 outline-none transition-colors"
        />

        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={isAdvancing}
            onClick={handleCheck}
            className="px-6 py-2.5 text-sm font-semibold text-white bg-[#1769AA] rounded-lg hover:bg-[#12558B] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            Kiểm tra
          </button>

          <button
            type="button"
            disabled={isAdvancing}
            onClick={handleHint}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <HelpCircle className="w-4 h-4" />
            Gợi ý
          </button>

          <button
            type="button"
            disabled={isAdvancing}
            onClick={handleSkip}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <SkipForward className="w-4 h-4" />
            Bỏ qua
          </button>
        </div>
      </div>

      <div className="mt-6 min-h-[84px]">
        {feedback && (
          <div
            role="status"
            className={`max-w-xl mx-auto p-4 rounded-xl border ${
              feedback.status === 'correct'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : feedback.status === 'wrong'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-slate-50 border-slate-200 text-slate-800'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                {feedback.status === 'correct' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                )}
                <div className="text-sm">
                  <p className="font-semibold">{feedback.message}</p>
                  <p className="mt-1">
                    Đáp án:{' '}
                    <span className="font-bold">{feedback.expected}</span>
                    {currentItem?.ipa && (
                      <span className="ml-2 font-mono text-xs opacity-75">
                        {currentItem.ipa}
                      </span>
                    )}
                  </p>
                  {currentItem?.example && (
                    <p className="mt-1 text-xs opacity-85">
                      Ví dụ: {currentItem.example}
                    </p>
                  )}
                </div>
              </div>

              {feedback.status === 'wrong' && (
                <button
                  type="button"
                  onClick={advanceToNext}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  Câu tiếp
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <p className="mt-4 text-center text-xs text-slate-400">
        Nhấn <kbd className="font-mono px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded">Enter</kbd> để kiểm tra nhanh
      </p>
    </section>
  );
}
