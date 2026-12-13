import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { VocabItem } from '../data/flyersDecks';
import { splitExampleHighlights } from '../utils/highlightExample';
import { speakEnglishPromise, stopSpeaking } from '../utils/speech';
import { emitDeckCelebration, emitLiveActivityEvent } from '../utils/petBridge';

interface VocabVideoPlayerProps {
  items: VocabItem[];
  deckTitle: string;
  currentIndex: number;
  onIndexChange: (index: number) => void;
}

function waitMs(ms: number, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve(false);
      return;
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve(true);
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export function VocabVideoPlayer({
  items,
  deckTitle,
  currentIndex,
  onIndexChange,
}: VocabVideoPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [rate, setRate] = useState<number>(0.92);
  const [readExample, setReadExample] = useState<boolean>(true);
  const [stagePhase, setStagePhase] = useState<'idle' | 'word' | 'example' | 'ended'>('idle');

  const safeIndex = Math.min(Math.max(0, currentIndex), Math.max(0, items.length - 1));
  const currentItem = items[safeIndex];

  useEffect(() => {
    if (!isPlaying || !currentItem) {
      setStagePhase((prev) => (prev === 'ended' ? 'ended' : 'idle'));
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;

    const runSlide = async () => {
      setStagePhase('word');
      emitLiveActivityEvent({
        activityKind: 'video',
        title: `Video · ${deckTitle}`,
        phase: 'playing',
        outcome: 'info',
        emote: 'talk',
        word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
        progressLabel: `${safeIndex + 1}/${items.length}`,
        message: `Đang nghe từ "${currentItem.en}" (${currentItem.vi})!`,
      });
      await speakEnglishPromise(currentItem.en, rate, signal);
      if (signal.aborted) return;

      const okAfterWord = await waitMs(550, signal);
      if (!okAfterWord || signal.aborted) return;

      if (readExample && currentItem.example) {
        setStagePhase('example');
        emitLiveActivityEvent({
          activityKind: 'video',
          title: `Video · ${deckTitle}`,
          phase: 'playing',
          outcome: 'good',
          emote: 'happy',
          silentSpeech: true,
          word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
          progressLabel: `${safeIndex + 1}/${items.length} · Ví dụ`,
        });
        await speakEnglishPromise(currentItem.example, rate, signal);
        if (signal.aborted) return;

        const okAfterEx = await waitMs(850, signal);
        if (!okAfterEx || signal.aborted) return;
      } else {
        const okShort = await waitMs(1100, signal);
        if (!okShort || signal.aborted) return;
      }

      if (safeIndex + 1 < items.length) {
        onIndexChange(safeIndex + 1);
      } else {
        setIsPlaying(false);
        setStagePhase('ended');
        emitDeckCelebration({
          deckTitle,
          score: items.length,
          total: items.length,
          isPerfect: false,
          headline: 'Hoàn thành bộ từ vựng!',
          subtitle: `Đã xem trọn vẹn video ${items.length}/${items.length} từ vựng!`,
        });
        emitLiveActivityEvent({
          activityKind: 'video',
          title: `Video · ${deckTitle}`,
          phase: 'win',
          outcome: 'great',
          emote: 'celebrate',
          jumpSpin: true,
          moodDelta: 12,
          satietyDelta: 4,
          progressLabel: `${items.length}/${items.length} · Hoàn thành`,
          message: `Xem xong video "${deckTitle}" rồi! Thưởng +1 Xoa đầu cho mình nhé!`,
          careReward: {
            pats: 1,
            caption: `Xem xong Video "${deckTitle}"! +1 Xoa đầu!`,
          },
        });
      }
    };

    runSlide();

    return () => {
      controller.abort();
      stopSpeaking();
    };
  }, [isPlaying, safeIndex, currentItem, deckTitle, rate, readExample, items.length, onIndexChange]);

  useEffect(() => {
    if (!currentItem) return;
    emitLiveActivityEvent({
      activityKind: 'video',
      title: `Video · ${deckTitle}`,
      phase: isPlaying ? 'playing' : 'paused',
      outcome: 'info',
      emote: isPlaying ? 'talk' : 'idle',
      silentSpeech: true,
      word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
      progressLabel: `${safeIndex + 1}/${items.length}`,
    });
  }, [deckTitle, safeIndex, items.length, currentItem, isPlaying]);

  useEffect(() => {
    return () => {
      stopSpeaking();
      emitLiveActivityEvent({
        activityKind: 'video',
        title: `Video · ${deckTitle}`,
        phase: 'exit',
      });
    };
  }, [deckTitle]);

  if (!currentItem) {
    return (
      <div className="bg-white border-2 border-[#BFDBFE] rounded-3xl p-8 text-center shadow-sm">
        <p className="text-sm text-[#5A6577]">Chưa có từ vựng để trình chiếu video.</p>
      </div>
    );
  }

  const progressPercent = Math.round(((safeIndex + 1) / items.length) * 100);
  const exampleSegments = currentItem.example
    ? splitExampleHighlights(currentItem.example, currentItem)
    : [];

  const handleTogglePlay = () => {
    if (stagePhase === 'ended') {
      onIndexChange(0);
      setStagePhase('word');
      setIsPlaying(true);
      return;
    }
    if (isPlaying) {
      stopSpeaking();
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
    }
  };

  const handleJump = (nextIdx: number) => {
    stopSpeaking();
    setStagePhase('idle');
    onIndexChange(Math.min(Math.max(0, nextIdx), items.length - 1));
  };

  const handleReplaySlide = () => {
    stopSpeaking();
    setStagePhase('word');
    if (isPlaying) {
      setIsPlaying(false);
      window.setTimeout(() => setIsPlaying(true), 30);
    } else {
      speakEnglishPromise(currentItem.en, rate);
    }
  };

  return (
    <section className="bg-white border-2 border-[#BFDBFE] rounded-3xl p-3 sm:p-5 space-y-3.5 shadow-sm">
      <div className="relative w-full min-h-[340px] sm:aspect-video rounded-2xl overflow-hidden bg-gradient-to-br from-[#0F2744] via-[#1E40AF] to-[#0284C7] text-white shadow-md flex flex-col justify-between">
        {/* Subtle decorative background accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-20 w-72 h-72 rounded-full bg-sky-400/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-20 w-72 h-72 rounded-full bg-indigo-400/15 blur-3xl"
        />

        {/* Top video overlay header */}
        <div className="relative z-10 px-4 sm:px-6 pt-3.5 sm:pt-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2.5 py-1 rounded-md bg-white/15 backdrop-blur-xs text-[11px] sm:text-xs font-semibold text-sky-100 truncate">
              {deckTitle}
            </span>
            <span className="text-[11px] sm:text-xs font-mono text-sky-200 tabular-nums shrink-0">
              {safeIndex + 1}/{items.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setReadExample((prev) => !prev)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                readExample
                  ? 'bg-emerald-400/20 text-emerald-100 border border-emerald-300/30'
                  : 'bg-white/10 text-sky-100/80 border border-white/15'
              }`}
            >
              {readExample ? 'Đọc ví dụ: Bật' : 'Đọc ví dụ: Tắt'}
            </button>
          </div>
        </div>

        {/* Center animated stage */}
        <div className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-10 py-4 sm:py-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentItem.id}
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -14, scale: 0.97 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className={`w-full max-w-2xl flex flex-col ${
                currentItem.image ? 'sm:flex-row sm:text-left text-center' : 'text-center'
              } items-center justify-center gap-4 sm:gap-7`}
            >
              {currentItem.image && (
                <motion.div
                  initial={{ scale: 0.82, rotate: -3 }}
                  animate={{
                    scale: 1,
                    rotate: 0,
                    y: isPlaying ? [0, -5, 0] : 0,
                  }}
                  transition={{
                    scale: { type: 'spring', stiffness: 260, damping: 20 },
                    y: isPlaying
                      ? { repeat: Infinity, duration: 2.6, ease: 'easeInOut' }
                      : { duration: 0.2 },
                  }}
                  className="w-28 h-28 sm:w-44 sm:h-44 rounded-2xl bg-white p-2 sm:p-3 shadow-xl shrink-0 flex items-center justify-center"
                >
                  <img
                    src={currentItem.image}
                    alt={currentItem.en}
                    className="w-full h-full object-contain"
                  />
                </motion.div>
              )}

              <div className="min-w-0 flex-1">
                {currentItem.pos && (
                  <motion.span
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.08 }}
                    className="inline-block px-2 py-0.5 rounded-md bg-white/15 text-[11px] font-mono text-sky-100 mb-1.5"
                  >
                    {currentItem.pos}
                  </motion.span>
                )}

                <motion.h2
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.06, duration: 0.3 }}
                  className={`text-2xl sm:text-4xl font-extrabold tracking-tight [text-wrap:balance] ${
                    stagePhase === 'word' ? 'text-sky-100' : 'text-white'
                  }`}
                >
                  {currentItem.en}
                </motion.h2>

                {currentItem.ipa && (
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.14 }}
                    className="mt-1 font-mono text-xs sm:text-sm text-sky-200"
                  >
                    {currentItem.ipa}
                  </motion.p>
                )}

                <motion.p
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2, duration: 0.3 }}
                  className="mt-2 sm:mt-2.5 text-lg sm:text-2xl font-bold text-amber-300 [text-wrap:balance]"
                >
                  {currentItem.vi}
                </motion.p>

                {currentItem.example && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.32, duration: 0.35 }}
                    className={`mt-3 rounded-xl px-3.5 py-2.5 transition-colors ${
                      stagePhase === 'example'
                        ? 'bg-white/18 border border-amber-300/40'
                        : 'bg-white/10 border border-white/10'
                    }`}
                  >
                    <p className="text-xs sm:text-sm leading-relaxed text-sky-50">
                      {exampleSegments.map((seg, i) =>
                        seg.bold ? (
                          <strong key={i} className="font-bold text-amber-200">
                            {seg.text}
                          </strong>
                        ) : (
                          <span key={i}>{seg.text}</span>
                        )
                      )}
                    </p>
                    {currentItem.exampleVi && (
                      <p className="mt-1 text-[11px] sm:text-xs text-sky-200/90">
                        {currentItem.exampleVi}
                      </p>
                    )}
                  </motion.div>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Bottom stage progress bar */}
        <div className="relative z-10 px-4 sm:px-6 pb-3.5">
          <div className="flex items-center justify-between text-[11px] text-sky-200/90 mb-1.5">
            <span>
              {stagePhase === 'word'
                ? 'Đang đọc từ vựng...'
                : stagePhase === 'example'
                ? 'Đang đọc câu ví dụ...'
                : stagePhase === 'ended'
                ? 'Đã hoàn thành video bài học'
                : 'Bấm Phát video để tự động trình chiếu & đọc bài'}
            </span>
            <span className="font-mono tabular-nums">{progressPercent}%</span>
          </div>
          <div className="w-full h-1.5 bg-white/20 rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-amber-400 rounded-full"
              initial={false}
              animate={{ width: `${progressPercent}%` }}
              transition={{ duration: 0.3 }}
            />
          </div>
        </div>
      </div>

      {/* Transport Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 bg-slate-900 text-white rounded-xl px-3.5 py-2.5">
        <div className="flex items-center justify-center sm:justify-start gap-2">
          <button
            type="button"
            onClick={() => handleJump(safeIndex - 1)}
            disabled={safeIndex === 0}
            aria-label="Từ trước"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-35 transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={handleTogglePlay}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap"
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4 fill-current" />
                Tạm dừng
              </>
            ) : stagePhase === 'ended' ? (
              <>
                <RotateCcw className="w-4 h-4" />
                Phát lại từ đầu
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                Phát video
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleJump(safeIndex + 1)}
            disabled={safeIndex >= items.length - 1}
            aria-label="Từ tiếp theo"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-35 transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={handleReplaySlide}
            title="Nghe lại từ này"
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-200 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Volume2 className="w-4 h-4 text-sky-400" />
            <span className="hidden xs:inline">Nghe lại</span>
          </button>
        </div>

        <div className="flex items-center justify-center sm:justify-end gap-1.5">
          <span className="text-[11px] text-slate-400 mr-1">Tốc độ:</span>
          {[0.75, 0.92, 1.15].map((speedOpt) => {
            const label =
              speedOpt === 0.75 ? '0.8x' : speedOpt === 0.92 ? '1.0x' : '1.2x';
            const selected = rate === speedOpt;
            return (
              <button
                key={speedOpt}
                type="button"
                onClick={() => setRate(speedOpt)}
                className={`px-2.5 py-1 rounded-md text-xs font-mono font-semibold transition-colors ${
                  selected
                    ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              setIsPlaying(false);
              setStagePhase('idle');
              onIndexChange(0);
            }}
            title="Về câu đầu tiên"
            aria-label="Về câu đầu tiên"
            className="ml-1 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
