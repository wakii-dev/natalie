import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, RotateCw, Volume2, X } from 'lucide-react';
import { VocabItem } from '../data/flyersDecks';
import { speakEnglish } from '../utils/speech';
import {
  ASSISTANT_COACH_COMMAND_EVENT,
  AssistantCoachCommandDetail,
  emitDeckCelebration,
  emitLiveActivityEvent,
} from '../utils/petBridge';
import { buildProgressiveCoachCue } from '../utils/studyCoach';
import { AssistantCoachBar } from './AssistantCoachBar';
import { Direction } from './TypingQuiz';
import { ExampleSentence } from './ExampleSentence';

interface FlashcardDeckProps {
  deckTitle?: string;
  items: VocabItem[];
  currentIndex: number;
  direction: Direction;
  autoSpeak: boolean;
  masteryMap: Record<string, boolean>;
  onIndexChange: (index: number) => void;
  onMarkMastery: (itemId: string, mastered: boolean) => void;
}

export function FlashcardDeck({
  deckTitle,
  items,
  currentIndex,
  direction,
  autoSpeak,
  masteryMap,
  onIndexChange,
  onMarkMastery,
}: FlashcardDeckProps) {
  const [flipped, setFlipped] = useState(false);
  const visitedIndicesRef = useRef<Set<number>>(new Set());

  const safeIndex = Math.min(Math.max(0, currentIndex), Math.max(0, items.length - 1));
  const currentItem = items[safeIndex];

  useEffect(() => {
    visitedIndicesRef.current.clear();
  }, [deckTitle, items]);

  useEffect(() => {
    setFlipped(false);
    if (currentItem) {
      emitLiveActivityEvent({
        activityKind: 'flashcards',
        title: 'Thẻ ghi nhớ',
        phase: 'playing',
        outcome: 'info',
        emote: 'idle',
        silentSpeech: true,
        word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
        progressLabel: `Thẻ ${safeIndex + 1}/${items.length}`,
      });
    }
    if (currentItem && autoSpeak && direction === 'en-to-vi') {
      speakEnglish(currentItem.en);
    }
  }, [safeIndex, items.length, currentItem, autoSpeak, direction]);

  useEffect(() => {
    return () => {
      emitLiveActivityEvent({
        activityKind: 'flashcards',
        title: 'Thẻ ghi nhớ',
        phase: 'exit',
      });
    };
  }, []);

  const advanceCard = useCallback(
    (markedMastered?: boolean) => {
      if (items.length === 0 || !currentItem) return;

      visitedIndicesRef.current.add(safeIndex);

      const wasAllMastered = items.every((item) => Boolean(masteryMap[item.id]));
      const nextMasteredCount = items.filter((item) => {
        if (item.id === currentItem.id && typeof markedMastered === 'boolean') {
          return markedMastered;
        }
        return Boolean(masteryMap[item.id]);
      }).length;
      const isNowAllMastered = nextMasteredCount === items.length;
      const reachedDeckEnd =
        safeIndex === items.length - 1 &&
        (items.length === 1 ||
          visitedIndicesRef.current.size >= Math.min(items.length, 2) ||
          typeof markedMastered === 'boolean');
      const finishedFullPass = visitedIndicesRef.current.size >= items.length;

      if ((markedMastered === true && isNowAllMastered && !wasAllMastered) || reachedDeckEnd || finishedFullPass) {
        const isPerfect = isNowAllMastered;
        emitDeckCelebration({
          deckTitle,
          score: nextMasteredCount,
          total: items.length,
          isPerfect,
          headline: isPerfect ? 'Hoàn thành xuất sắc 100%!' : 'Hoàn thành bộ từ vựng!',
          subtitle: isPerfect
            ? `Xuất sắc! Đã thuộc 100% (${items.length}/${items.length}) thẻ từ vựng!`
            : `Chúc mừng! Đã hoàn thành lượt học ${items.length} thẻ ghi nhớ!`,
        });
        visitedIndicesRef.current.clear();
      }

      onIndexChange((safeIndex + 1) % items.length);
    },
    [items, currentItem, safeIndex, masteryMap, deckTitle, onIndexChange]
  );

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((prev) => {
          const next = !prev;
          if (next && currentItem && autoSpeak) {
            speakEnglish(currentItem.en);
          }
          return next;
        });
      } else if (e.key === 'ArrowRight') {
        advanceCard();
      } else if (e.key === 'ArrowLeft') {
        onIndexChange((safeIndex - 1 + items.length) % items.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [safeIndex, items.length, currentItem, autoSpeak, onIndexChange, advanceCard]);

  const coachCue = useMemo(
    () =>
      currentItem
        ? buildProgressiveCoachCue(currentItem, {
            mode: 'flashcards',
            direction,
            hintLevel: flipped ? 1 : 0,
            wrongAttempts: 0,
          })
        : null,
    [currentItem, direction, flipped]
  );

  useEffect(() => {
    const onCoachCmd = (ev: Event) => {
      const detail = (ev as CustomEvent<AssistantCoachCommandDetail>).detail;
      if (!detail || !currentItem) return;
      if (detail.command === 'hint' || detail.command === 'powerup') {
        setFlipped(true);
      } else if (detail.command === 'speak-slow') {
        speakEnglish(currentItem.en, 0.7);
      } else if (detail.command === 'speak-normal') {
        speakEnglish(currentItem.en, 0.96);
      } else if (detail.command === 'next') {
        advanceCard();
      }
    };
    window.addEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCmd);
    return () => window.removeEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCmd);
  }, [currentItem, advanceCard]);

  if (!currentItem || !coachCue) {
    return (
      <div className="bg-white border-2 border-[#BFDBFE] rounded-3xl p-8 text-center shadow-sm">
        <p className="text-sm text-[#5A6577]">Chưa có thẻ ghi nhớ nào.</p>
      </div>
    );
  }

  const isMastered = Boolean(masteryMap[currentItem.id]);
  const frontText = direction === 'vi-to-en' ? currentItem.vi : currentItem.en;
  const backText = direction === 'vi-to-en' ? currentItem.en : currentItem.vi;

  const toggleFlip = () => {
    const next = !flipped;
    setFlipped(next);
    emitLiveActivityEvent({
      activityKind: 'flashcards',
      title: 'Thẻ ghi nhớ',
      phase: 'playing',
      outcome: 'info',
      emote: 'nod',
      silentSpeech: true,
      word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
      progressLabel: `Thẻ ${safeIndex + 1}/${items.length} · ${next ? 'Đã lật' : 'Mặt trước'}`,
    });
    if (next && autoSpeak) {
      speakEnglish(currentItem.en);
    }
  };

  return (
    <section className="bg-white border-2 border-[#BFDBFE] rounded-3xl p-4 sm:p-8 shadow-sm">
      <div className="flex items-center justify-between gap-2.5 sm:gap-4">
        <div className="text-xs sm:text-sm text-[#5A6577] flex items-center gap-2">
          <span className="font-bold text-[#0F2744] tabular-nums">
            Thẻ {safeIndex + 1}/{items.length}
          </span>
          {currentItem.pos && (
            <>
              <span aria-hidden="true">·</span>
              <span>{currentItem.pos}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className={isMastered ? 'text-[#059669] font-bold' : 'text-[#5A6577]'}>
            {isMastered ? 'Đã thuộc' : 'Đang học'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => speakEnglish(currentItem.en)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <Volume2 className="w-4 h-4 text-[#0284C7]" />
          Phát âm
        </button>
      </div>

      <div className="mt-4">
        <AssistantCoachBar
          headline={coachCue.headline}
          tip={coachCue.tip}
          badgeText={coachCue.syllableHint || undefined}
          tone={isMastered ? 'good' : 'coach'}
          word={currentItem}
          hintLabel={flipped ? 'Đang mở thẻ' : 'Lật xem đáp án'}
          hintDisabled={flipped}
          onHint={() => setFlipped(true)}
          quickGameId="memory"
          quickGameLabel="Ghép thẻ vui"
        />
      </div>

      <div
        role="button"
        tabIndex={0}
        onClick={toggleFlip}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            toggleFlip();
          }
        }}
        className={`mt-4 sm:mt-6 min-h-[210px] sm:min-h-[260px] flex flex-col items-center justify-center p-5 sm:p-8 rounded-3xl border-2 transition-colors text-center select-none cursor-pointer ${
          flipped
            ? 'bg-gradient-to-br from-[#EFF6FF] via-[#F4FAFF] to-[#FFFDF4] border-[#7DD3FC]'
            : 'bg-gradient-to-br from-[#F8FBFF] to-[#FFFFFF] border-[#DCE7F5] hover:border-[#7DD3FC]'
        }`}
      >
        <p className="text-xs font-medium text-[#5A6577]">
          {flipped
            ? direction === 'vi-to-en'
              ? 'Tiếng Anh'
              : 'Nghĩa tiếng Việt'
            : direction === 'vi-to-en'
            ? 'Nghĩa tiếng Việt (nhấn để lật)'
            : 'Tiếng Anh (nhấn để lật)'}
        </p>

        <h2 className="mt-3 font-display text-2xl sm:text-4xl font-extrabold text-[#0F2744] [text-wrap:balance]">
          {flipped ? backText : frontText}
        </h2>

        {currentItem.image && (direction === 'vi-to-en' || flipped) && (
          <img
            src={currentItem.image}
            alt={currentItem.vi}
            referrerPolicy="no-referrer"
            className="mt-3.5 w-28 h-28 sm:w-36 sm:h-36 object-contain rounded-2xl border border-[#DCE7F5] bg-white p-1.5"
          />
        )}

        {flipped && currentItem.ipa && (
          <p className="mt-2.5 text-sm font-mono font-semibold text-[#0284C7]">{currentItem.ipa}</p>
        )}

        {flipped && (
          <ExampleSentence
            item={currentItem}
            centered
            className="mt-4 max-w-md text-[#5A6577]"
          />
        )}

        <div className="mt-5 sm:mt-6 inline-flex items-center gap-1.5 text-xs text-slate-400">
          <RotateCw className="w-3.5 h-3.5" />
          <span className="sm:hidden">Nhấn vào thẻ để lật</span>
          <span className="hidden sm:inline">Nhấn thẻ hoặc phím Space để lật</span>
        </div>
      </div>

      <div className="mt-4 sm:mt-6 grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-between gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => onIndexChange((safeIndex - 1 + items.length) % items.length)}
          className="order-3 sm:order-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
          Thẻ trước
        </button>

        <button
          type="button"
          onClick={() => {
            emitLiveActivityEvent({
              activityKind: 'flashcards',
              title: 'Thẻ ghi nhớ',
              phase: 'playing',
              outcome: 'miss',
              emote: 'think',
              word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
              progressLabel: `Thẻ ${safeIndex + 1}/${items.length}`,
              message: `Đánh dấu ôn lại "${currentItem.en}" — nhớ nghĩa "${currentItem.vi}" nha!`,
            });
            advanceCard(false);
            onMarkMastery(currentItem.id, false);
          }}
          className="order-1 sm:order-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <X className="w-4 h-4" />
          Cần ôn lại
        </button>

        <button
          type="button"
          onClick={() => {
            emitLiveActivityEvent({
              activityKind: 'flashcards',
              title: 'Thẻ ghi nhớ',
              phase: 'playing',
              outcome: 'good',
              emote: 'celebrate',
              jumpSpin: true,
              moodDelta: 6,
              satietyDelta: 2,
              word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
              progressLabel: `Thẻ ${safeIndex + 1}/${items.length}`,
              message: `Tuyệt! Đã thuộc "${currentItem.en}" (${currentItem.vi}) rồi!`,
            });
            advanceCard(true);
            onMarkMastery(currentItem.id, true);
          }}
          className="order-2 sm:order-3 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0"
        >
          <Check className="w-4 h-4" />
          Đã thuộc
        </button>

        <button
          type="button"
          onClick={() => advanceCard()}
          className="order-4 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          Thẻ tiếp
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
}
