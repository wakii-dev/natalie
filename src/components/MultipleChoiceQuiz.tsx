import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, RotateCcw, Sparkles, Trophy, Volume2, XCircle } from 'lucide-react';
import { VocabItem } from '../data/flyersDecks';
import {
  ASSISTANT_COACH_COMMAND_EVENT,
  AssistantCoachCommandDetail,
  emitDeckCelebration,
  emitLiveActivityEvent,
} from '../utils/petBridge';
import { speakEnglish } from '../utils/speech';
import { buildProgressiveCoachCue } from '../utils/studyCoach';
import { AssistantCoachBar } from './AssistantCoachBar';
import { Direction } from './TypingQuiz';

interface MultipleChoiceQuizProps {
  items: VocabItem[];
  allPoolItems: VocabItem[];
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

function buildOptions(
  target: VocabItem,
  pool: VocabItem[],
  direction: Direction
): VocabItem[] {
  const seenPrimary = new Set<string>([
    (direction === 'vi-to-en' ? target.en : target.vi).toLowerCase(),
  ]);
  const seenOther = new Set<string>([
    (direction === 'vi-to-en' ? target.vi : target.en).toLowerCase(),
  ]);
  const distractors: VocabItem[] = [];

  const candidates = [...pool].sort(() => Math.random() - 0.5);

  for (const cand of candidates) {
    if (cand.id === target.id) continue;
    const primaryKey = (direction === 'vi-to-en' ? cand.en : cand.vi).toLowerCase();
    const otherKey = (direction === 'vi-to-en' ? cand.vi : cand.en).toLowerCase();
    if (!seenPrimary.has(primaryKey) && !seenOther.has(otherKey)) {
      seenPrimary.add(primaryKey);
      seenOther.add(otherKey);
      distractors.push(cand);
    }
    if (distractors.length === 3) break;
  }

  return [target, ...distractors].sort(() => Math.random() - 0.5);
}

export function MultipleChoiceQuiz({
  items,
  allPoolItems,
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
}: MultipleChoiceQuizProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [eliminatedIds, setEliminatedIds] = useState<string[]>([]);
  const [hintShown, setHintShown] = useState(false);
  const nextBtnRef = useRef<HTMLButtonElement>(null);
  const celebratedRunRef = useRef(false);

  const isCompleted = currentIndex >= items.length;
  const currentItem = !isCompleted ? items[currentIndex] : null;
  const activityTitle = `Trắc nghiệm · ${deckTitle}`;

  const options = useMemo(() => {
    if (!currentItem) return [];
    const pool = allPoolItems.length >= 4 ? allPoolItems : items;
    return buildOptions(currentItem, pool, direction);
  }, [currentItem?.id, direction, items, allPoolItems]);

  const coachCue = useMemo(() => {
    if (!currentItem) return null;
    return buildProgressiveCoachCue(currentItem, {
      mode: 'mc',
      direction,
      hintLevel: hintShown ? 1 : 0,
      wrongAttempts: selectedId && selectedId !== currentItem.id ? 1 : 0,
    });
  }, [currentItem, direction, hintShown, selectedId]);

  useEffect(() => {
    setSelectedId(null);
    setEliminatedIds([]);
    setHintShown(false);
    if (currentItem) {
      if (direction === 'en-to-vi' && autoSpeak) {
        speakEnglish(currentItem.en);
      }
      const cue = buildProgressiveCoachCue(currentItem, {
        mode: 'mc',
        direction,
        hintLevel: 0,
        wrongAttempts: 0,
      });
      emitLiveActivityEvent({
        activityKind: 'flashcards',
        title: activityTitle,
        phase: 'playing',
        outcome: 'info',
        emote: 'nod',
        silentSpeech: true,
        word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
        progressLabel: `Câu ${currentIndex + 1}/${items.length}`,
        hintText: cue.tip,
        canHint: true,
        assistLabel: 'Loại 2 câu sai (50/50)',
        assistKind: 'fifty-fifty',
        assistReady: true,
      });
    } else if (isCompleted && items.length > 0) {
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
            ? `Xuất sắc! Hoàn thành 100% (${score}/${items.length}) Trắc nghiệm từ vựng!`
            : `Chúc mừng! Hoàn thành ${score}/${items.length} từ (${accuracy}%) Trắc nghiệm từ vựng!`,
        });
      }
      emitLiveActivityEvent({
        activityKind: 'flashcards',
        title: activityTitle,
        phase: 'round_end',
        outcome: accuracy >= 80 ? 'great' : 'good',
        emote: accuracy >= 80 ? 'celebrate' : 'happy',
        score,
        progressLabel: `${score}/${items.length} (${accuracy}%)`,
        message: `Hoàn thành trắc nghiệm ${score}/${items.length} câu! Thử sang Đua Tốc Độ 60s cùng mình nhé!`,
      });
    }
    if (!isCompleted) {
      celebratedRunRef.current = false;
    }
  }, [currentIndex, currentItem?.id, direction, autoSpeak, isCompleted, items.length, score, activityTitle, deckTitle]);

  useEffect(() => {
    return () => {
      emitLiveActivityEvent({
        activityKind: 'flashcards',
        title: activityTitle,
        phase: 'exit',
      });
    };
  }, [activityTitle]);

  const handleEliminateTwo = useCallback(() => {
    if (!currentItem || selectedId !== null || eliminatedIds.length > 0) return;
    const wrongOptions = options
      .filter((opt) => opt.id !== currentItem.id)
      .sort(() => Math.random() - 0.5);
    const toRemove = wrongOptions
      .slice(0, Math.min(2, Math.max(0, wrongOptions.length - 1)))
      .map((o) => o.id);
    setEliminatedIds(toRemove);
    setHintShown(true);
    emitLiveActivityEvent({
      activityKind: 'flashcards',
      title: activityTitle,
      phase: 'playing',
      outcome: 'info',
      emote: 'talk',
      word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
      progressLabel: `Câu ${currentIndex + 1}/${items.length}`,
      message: 'Mình đã gạt bỏ 2 đáp án nhiễu rồi, giờ dễ chọn hẳn luôn!',
      canHint: true,
      assistKind: 'fifty-fifty',
      assistLabel: 'Đã dùng 50/50',
      assistReady: false,
    });
  }, [currentItem, selectedId, eliminatedIds.length, options, activityTitle, currentIndex, items.length]);

  const handleHint = useCallback(() => {
    if (!currentItem || selectedId !== null) return;
    setHintShown(true);
    const cue = buildProgressiveCoachCue(currentItem, {
      mode: 'mc',
      direction,
      hintLevel: 1,
      wrongAttempts: 0,
    });
    emitLiveActivityEvent({
      activityKind: 'flashcards',
      title: activityTitle,
      phase: 'playing',
      outcome: 'info',
      emote: 'think',
      word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
      progressLabel: `Câu ${currentIndex + 1}/${items.length}`,
      canHint: true,
      assistKind: 'fifty-fifty',
      assistLabel: eliminatedIds.length === 0 ? 'Loại 2 câu sai (50/50)' : 'Đã dùng 50/50',
      assistReady: eliminatedIds.length === 0,
      message: cue.tip,
    });
  }, [currentItem, selectedId, direction, activityTitle, currentIndex, items.length, eliminatedIds.length]);

  const handleSelect = (option: VocabItem) => {
    if (!currentItem || selectedId !== null || eliminatedIds.includes(option.id)) return;
    setSelectedId(option.id);

    const isCorrect = option.id === currentItem.id;
    if (answeredIds[currentItem.id] === undefined) {
      onResult(currentItem.id, isCorrect);
    }

    if (autoSpeak) {
      speakEnglish(currentItem.en);
    }

    emitLiveActivityEvent({
      activityKind: 'flashcards',
      title: activityTitle,
      phase: 'playing',
      outcome: isCorrect ? 'good' : 'miss',
      emote: isCorrect ? 'celebrate' : 'think',
      jumpSpin: isCorrect,
      moodDelta: isCorrect ? 4 : -1,
      word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
      progressLabel: `Câu ${currentIndex + 1}/${items.length}`,
      canHint: false,
      assistReady: false,
      message: isCorrect
        ? `Chuẩn không cần chỉnh! "${currentItem.en}" = "${currentItem.vi}"!`
        : `Đáp án đúng là "${direction === 'vi-to-en' ? currentItem.en : currentItem.vi}" nhé cậu ơi!`,
    });

    window.setTimeout(() => {
      nextBtnRef.current?.focus();
    }, 20);
  };

  useEffect(() => {
    const onCoachCmd = (ev: Event) => {
      const detail = (ev as CustomEvent<AssistantCoachCommandDetail>).detail;
      if (!detail || isCompleted || !currentItem) return;
      if (detail.command === 'powerup') {
        handleEliminateTwo();
      } else if (detail.command === 'hint') {
        handleHint();
      } else if (detail.command === 'speak-slow') {
        speakEnglish(currentItem.en, 0.7);
      } else if (detail.command === 'speak-normal') {
        speakEnglish(currentItem.en, 0.96);
      } else if (detail.command === 'next' && selectedId !== null) {
        onIndexChange(currentIndex + 1);
      }
    };
    window.addEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCmd);
    return () => window.removeEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCmd);
  }, [
    isCompleted,
    currentItem,
    selectedId,
    currentIndex,
    onIndexChange,
    handleEliminateTwo,
    handleHint,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isCompleted) return;
      if (selectedId !== null) {
        if (e.key === 'Enter' && document.activeElement !== nextBtnRef.current) {
          e.preventDefault();
          onIndexChange(currentIndex + 1);
        }
        return;
      }
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < options.length) {
        handleSelect(options[idx]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCompleted, selectedId, options, currentIndex, onIndexChange]);

  if (items.length === 0) {
    return (
      <div className="bg-white border-2 border-[#BFDBFE] rounded-3xl p-8 text-center shadow-sm">
        <p className="text-sm text-[#5A6577]">Chưa có từ vựng trong bộ này.</p>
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
            {isPerfect ? 'Hoàn thành xuất sắc 100%!' : 'Hoàn thành trắc nghiệm'}
          </h1>
          <p className="mt-2 text-[#5A6577]">
            {isPerfect
              ? 'Tuyệt vời! Bạn đã trả lời đúng toàn bộ 100% câu hỏi trắc nghiệm!'
              : 'Bạn đã trả lời xong toàn bộ câu hỏi trắc nghiệm.'}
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

  const promptText =
    direction === 'vi-to-en' ? currentItem?.vi ?? '' : currentItem?.en ?? '';
  const progressPercent = Math.round(((currentIndex + 1) / items.length) * 100);

  return (
    <section className="bg-white border-2 border-[#BFDBFE] rounded-3xl p-4 sm:p-8 shadow-sm">
      <div className="flex items-center justify-between gap-2.5 sm:gap-4">
        <div className="text-xs sm:text-sm text-[#5A6577] flex flex-wrap items-center gap-2">
          <span className="font-bold text-[#0F2744] tabular-nums">
            Câu {currentIndex + 1}/{items.length}
          </span>
          {currentItem?.pos && (
            <>
              <span aria-hidden="true">·</span>
              <span>{currentItem.pos}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>Trắc nghiệm 4 đáp án</span>
        </div>

        <button
          type="button"
          onClick={() => currentItem && speakEnglish(currentItem.en)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <Volume2 className="w-4 h-4 text-[#0284C7]" />
          Nghe phát âm
        </button>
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
              selectedId
                ? selectedId === currentItem?.id
                  ? 'Đúng rồi! Cậu phản xạ nhanh quá!'
                  : `Đáp án đúng là "${direction === 'vi-to-en' ? currentItem?.en : currentItem?.vi}" nhé!`
                : coachCue.headline
            }
            tip={
              selectedId && currentItem?.example
                ? `Ví dụ nhớ lâu: "${currentItem.example}"`
                : coachCue.tip
            }
            badgeText={coachCue.syllableHint || undefined}
            tone={
              selectedId
                ? selectedId === currentItem?.id
                  ? 'good'
                  : 'encourage'
                : 'coach'
            }
            word={currentItem}
            hintLabel="Gợi ý chữ"
            hintDisabled={selectedId !== null || hintShown}
            onHint={handleHint}
            assistButton={{
              label: eliminatedIds.length > 0 ? 'Đã loại 2 câu' : 'Loại 2 câu sai (50/50)',
              onClick: handleEliminateTwo,
              disabled: selectedId !== null || eliminatedIds.length > 0,
            }}
            quickGameId="blitz"
            quickGameLabel="Đua 60s ngay"
          />
        </div>
      )}

      <div className="mt-5 mb-5 sm:mt-8 sm:mb-8 text-center">
        {currentItem?.image && (direction === 'vi-to-en' || selectedId !== null) && (
          <img
            src={currentItem.image}
            alt={currentItem.vi}
            className="w-28 h-28 sm:w-36 sm:h-36 object-contain rounded-2xl border border-[#DCE7F5] bg-[#F8FBFF] p-1.5 mx-auto mb-3.5"
          />
        )}
        <p className="text-xs font-medium text-[#5A6577]">
          {direction === 'vi-to-en'
            ? 'Chọn từ tiếng Anh tương ứng'
            : 'Chọn nghĩa tiếng Việt tương ứng'}
        </p>
        <h1 className="mt-2 font-display text-2xl sm:text-4xl font-extrabold text-[#0F2744] [text-wrap:balance]">
          {promptText}
        </h1>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl mx-auto">
        {options.map((opt, idx) => {
          const isChosen = selectedId === opt.id;
          const isCorrectOpt = opt.id === currentItem?.id;
          const isEliminated = eliminatedIds.includes(opt.id);
          const showResult = selectedId !== null;

          let cardClass =
            'bg-[#F8FBFF] border-[#DCE7F5] text-[#0F2744] hover:border-[#0EA5E9] hover:bg-[#EFF6FF]';

          if (isEliminated && !showResult) {
            cardClass = 'bg-slate-100 border-slate-200 text-slate-400 opacity-45 line-through cursor-not-allowed';
          } else if (showResult) {
            if (isCorrectOpt) {
              cardClass = 'bg-emerald-50 border-emerald-500 text-emerald-950';
            } else if (isChosen) {
              cardClass = 'bg-rose-50 border-rose-500 text-rose-950';
            } else {
              cardClass = 'bg-slate-50 border-[#DCE7F5] text-slate-400';
            }
          }

          return (
            <button
              key={opt.id}
              type="button"
              disabled={selectedId !== null || isEliminated}
              onClick={() => handleSelect(opt)}
              className={`flex items-center justify-between gap-3 px-3.5 sm:px-4 py-3.5 sm:py-4 border rounded-2xl text-left transition-colors ${cardClass}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-7 h-7 flex items-center justify-center text-xs font-mono font-bold rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[#0369A1] shrink-0 tabular-nums">
                  {idx + 1}
                </span>
                <span className="font-bold text-sm sm:text-base leading-snug break-words">
                  {direction === 'vi-to-en' ? opt.en : opt.vi}
                </span>
              </div>

              {showResult && isCorrectOpt && (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              )}
              {showResult && isChosen && !isCorrectOpt && (
                <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      {selectedId !== null && (
        <div className="mt-5 sm:mt-6 flex justify-center">
          <button
            ref={nextBtnRef}
            type="button"
            onClick={() => onIndexChange(currentIndex + 1)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 sm:py-2.5 text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0"
          >
            Next
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      <p className="hidden sm:block mt-6 text-center text-xs text-slate-400">
        Nhấn phím <kbd className="font-mono px-1.5 py-0.5 bg-[#EFF6FF] border border-[#BFDBFE] text-[#0369A1] rounded">1</kbd>–
        <kbd className="font-mono px-1.5 py-0.5 bg-[#EFF6FF] border border-[#BFDBFE] text-[#0369A1] rounded">4</kbd> để chọn nhanh
      </p>
    </section>
  );
}
