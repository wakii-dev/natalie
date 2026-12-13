import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  Flame,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
  Zap,
} from 'lucide-react';
import { VocabItem } from '../data/flyersDecks';
import { recordVocabSignal } from '../utils/companion';
import {
  ASSISTANT_COACH_COMMAND_EVENT,
  AssistantCoachCommandDetail,
  emitLiveActivityEvent,
} from '../utils/petBridge';
import { speakEnglish } from '../utils/speech';
import {
  playBlitzCorrectFx,
  playFeverUpFx,
  playMissLetterFx,
  playVictoryFx,
} from '../utils/soundFx';
import { pickSrsPrioritizedPool, recordSrsReview } from '../utils/vocabSrs';

interface WordBlitzGameProps {
  uid?: string;
  items: VocabItem[];
  deckTitle: string;
}

type GameState = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';
type BlitzDirection = 'mixed' | 'vi-to-en' | 'en-to-vi';
type BlitzDuration = 45 | 60 | 90;

interface BlitzQuestion {
  item: VocabItem;
  askEn: boolean; // true = prompt EN, choose VI; false = prompt VI, choose EN
  options: { id: string; label: string; isCorrect: boolean }[];
}

function shuffleList<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildQuestion(
  pool: VocabItem[],
  target: VocabItem,
  dir: BlitzDirection
): BlitzQuestion {
  const askEn = dir === 'en-to-vi' ? true : dir === 'vi-to-en' ? false : Math.random() < 0.5;
  const correctLabel = askEn ? target.vi : target.en;
  const correctEn = target.en.trim().toLowerCase();
  const correctVi = target.vi.trim().toLowerCase();

  const seenEn = new Set<string>([correctEn]);
  const seenVi = new Set<string>([correctVi]);
  const distractors: VocabItem[] = [];

  for (const candidate of shuffleList(pool)) {
    if (candidate.id === target.id) continue;
    const cEn = candidate.en.trim().toLowerCase();
    const cVi = candidate.vi.trim().toLowerCase();
    if (!cEn || !cVi) continue;
    if (seenEn.has(cEn) || seenVi.has(cVi)) continue;
    seenEn.add(cEn);
    seenVi.add(cVi);
    distractors.push(candidate);
    if (distractors.length >= 3) break;
  }

  const options = shuffleList([
    { id: target.id, label: correctLabel, isCorrect: true },
    ...distractors.map((d) => ({
      id: d.id,
      label: askEn ? d.vi : d.en,
      isCorrect: false,
    })),
  ]);

  return { item: target, askEn, options };
}

export function WordBlitzGame({ uid, items, deckTitle }: WordBlitzGameProps) {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [blitzDir, setBlitzDir] = useState<BlitzDirection>('mixed');
  const [durationSec, setDurationSec] = useState<BlitzDuration>(60);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  const [timeLeft, setTimeLeft] = useState<number>(60);
  const [question, setQuestion] = useState<BlitzQuestion | null>(null);
  const [eliminatedIds, setEliminatedIds] = useState<string[]>([]);
  const [fiftyFiftyLeft, setFiftyFiftyLeft] = useState<number>(1);
  const [buboBoostLeft, setBuboBoostLeft] = useState<number>(1);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);

  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [maxStreak, setMaxStreak] = useState<number>(0);
  const [correctCount, setCorrectCount] = useState<number>(0);
  const [totalAnswered, setTotalAnswered] = useState<number>(0);
  const [missedItems, setMissedItems] = useState<VocabItem[]>([]);
  const [feedbackBanner, setFeedbackBanner] = useState<string>('');

  const queueRef = useRef<VocabItem[]>([]);
  const nextTimerRef = useRef<number | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const uniquePool = useMemo(() => {
    const seenEn = new Set<string>();
    const seenVi = new Set<string>();
    const list: VocabItem[] = [];
    for (const item of items) {
      const enKey = item.en.trim().toLowerCase();
      const viKey = item.vi.trim().toLowerCase();
      if (!enKey || !viKey) continue;
      if (seenEn.has(enKey) || seenVi.has(viKey)) continue;
      seenEn.add(enKey);
      seenVi.add(viKey);
      list.push(item);
    }
    return list;
  }, [items]);

  const clearNextTimer = () => {
    if (nextTimerRef.current !== null) {
      window.clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearNextTimer();
  }, []);

  const pullNextItem = useCallback(
    (avoidId?: string): VocabItem | null => {
      if (uniquePool.length === 0) return null;
      if (queueRef.current.length === 0) {
        const fresh = pickSrsPrioritizedPool(uid, uniquePool, uniquePool.length);
        if (fresh.length > 1 && avoidId && fresh[0].id === avoidId) {
          const lastIdx = fresh.length - 1;
          [fresh[0], fresh[lastIdx]] = [fresh[lastIdx], fresh[0]];
        }
        queueRef.current = fresh;
      }
      return queueRef.current.shift() ?? uniquePool[0];
    },
    [uniquePool, uid]
  );

  const loadQuestion = useCallback(
    (dir: BlitzDirection, avoidId?: string) => {
      const nextItem = pullNextItem(avoidId);
      if (!nextItem) return;
      const q = buildQuestion(uniquePool, nextItem, dir);
      setQuestion(q);
      setSelectedOptionId(null);
      setEliminatedIds([]);
      if (q.askEn && soundEnabledRef.current) {
        speakEnglish(q.item.en);
      }
    },
    [pullNextItem, uniquePool]
  );

  useEffect(() => {
    if (gameState !== 'TITLE_MENU') return;
    emitLiveActivityEvent({
      activityKind: 'blitz',
      title: 'Đua Tốc Độ 60s',
      phase: 'menu',
      outcome: 'info',
      emote: 'wave',
      progressLabel: deckTitle,
      message: 'Chọn chiều thử thách & thời gian rồi cùng Đua Tốc Độ nha!',
    });
  }, [gameState, deckTitle]);

  useEffect(() => {
    if (gameState !== 'GAME_OVER') return;
    const isStrongRun = correctCount >= 5;
    const accuracy = totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;
    emitLiveActivityEvent({
      activityKind: 'blitz',
      title: 'Đua Tốc Độ 60s',
      phase: isStrongRun ? 'win' : 'lose',
      outcome: isStrongRun ? 'great' : 'info',
      emote: isStrongRun ? 'dance' : 'nod',
      jumpSpin: isStrongRun,
      score,
      combo: maxStreak,
      progressLabel: `${correctCount}/${totalAnswered} đúng (${accuracy}%)`,
      moodDelta: isStrongRun ? 12 : 4,
      satietyDelta: isStrongRun ? 5 : 0,
      xpReward: isStrongRun
        ? {
            amount: 15,
            taskId: `game-blitz-${new Date().toISOString().slice(0, 10)}`,
          }
        : undefined,
      careReward: isStrongRun
        ? {
            treats: 1,
            pats: 1,
            dances: correctCount >= 10 ? 1 : 0,
            caption: `Xong Đua Tốc Độ (${correctCount} từ)! +1 Cho ăn, +1 Xoa đầu${
              correctCount >= 10 ? ', +1 Nhảy' : ''
            }!`,
          }
        : undefined,
      message: isStrongRun
        ? `Hết giờ! Cậu đúng ${correctCount}/${totalAnswered} câu với ${score} điểm siêu đỉnh!`
        : `Hết giờ rồi! Cậu đúng ${correctCount}/${totalAnswered} câu, chơi thêm ván nữa nha!`,
    });
  }, [gameState, correctCount, totalAnswered, score, maxStreak]);

  const startGame = (chosenDir: BlitzDirection = blitzDir, chosenDur: BlitzDuration = durationSec) => {
    clearNextTimer();
    queueRef.current = pickSrsPrioritizedPool(uid, uniquePool, uniquePool.length);
    setBlitzDir(chosenDir);
    setDurationSec(chosenDur);
    setTimeLeft(chosenDur);
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setCorrectCount(0);
    setTotalAnswered(0);
    setMissedItems([]);
    setFiftyFiftyLeft(1);
    setBuboBoostLeft(1);
    setFeedbackBanner('Chọn nhanh đáp án đúng hoặc nhấn phím 1 - 4!');
    setGameState('PLAYING');
    loadQuestion(chosenDir);
    emitLiveActivityEvent({
      activityKind: 'blitz',
      title: 'Đua Tốc Độ 60s',
      phase: 'playing',
      outcome: 'info',
      emote: 'wave',
      jumpSpin: true,
      score: 0,
      combo: 0,
      progressLabel: `${chosenDur}s · 0 đ`,
      assistKind: 'fifty-fifty',
      assistLabel: 'Bubo 50/50 +8s',
      assistReady: true,
      message: 'Đua Tốc Độ bắt đầu! Bấm nhanh đáp án đúng hoặc gọi mình trợ giúp 50/50 +8s nhé!',
    });
  };

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearNextTimer();
          if (soundEnabledRef.current) playVictoryFx();
          setGameState('GAME_OVER');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [gameState]);

  useEffect(() => {
    if (gameState === 'PLAYING' && timeLeft === 10) {
      emitLiveActivityEvent({
        activityKind: 'blitz',
        title: 'Đua Tốc Độ 60s',
        phase: 'playing',
        outcome: 'danger',
        emote: 'think',
        word: question
          ? { en: question.item.en, vi: question.item.vi, example: question.item.example }
          : null,
        score,
        combo: streak,
        progressLabel: `Còn 10s · ${score} đ`,
        message: 'Chỉ còn 10 giây cuối thôi! Tăng tốc lên cậu ơi!',
      });
    }
  }, [gameState, timeLeft, question, score, streak]);

  const handleSelectOption = (optionId: string) => {
    if (gameState !== 'PLAYING' || !question || selectedOptionId !== null) return;
    if (eliminatedIds.includes(optionId)) return;

    const chosen = question.options.find((opt) => opt.id === optionId);
    if (!chosen) return;

    setSelectedOptionId(optionId);
    setTotalAnswered((prev) => prev + 1);

    if (chosen.isCorrect) {
      const nextStreak = streak + 1;
      const multiplier = nextStreak >= 6 ? 3 : nextStreak >= 3 ? 2 : 1;
      const gained = 100 * multiplier;
      const timeBonus = nextStreak > 0 && nextStreak % 5 === 0 ? 3 : 0;

      recordVocabSignal(uid, question.item, true, 'choice');
      recordSrsReview(uid, question.item, multiplier >= 2 ? 5 : 4);

      setStreak(nextStreak);
      setMaxStreak((prev) => Math.max(prev, nextStreak));
      setCorrectCount((prev) => prev + 1);
      setScore((prev) => prev + gained);
      if (timeBonus > 0) {
        setTimeLeft((prev) => prev + timeBonus);
      }
      if (nextStreak > 0 && nextStreak % 8 === 0) {
        setFiftyFiftyLeft((prev) => prev + 1);
      }

      if (soundEnabled) {
        if (nextStreak === 3 || nextStreak === 6 || timeBonus > 0) {
          playFeverUpFx();
        } else {
          playBlitzCorrectFx(multiplier);
        }
      }

      setFeedbackBanner(
        timeBonus > 0
          ? `Chuỗi ${nextStreak}! +${gained}đ · Thưởng +${timeBonus} giây!`
          : multiplier > 1
          ? `FEVER x${multiplier}! +${gained} điểm`
          : `Chính xác! +${gained} điểm`
      );

      const isFever = multiplier > 1 || timeBonus > 0;
      emitLiveActivityEvent({
        activityKind: 'blitz',
        title: 'Đua Tốc Độ 60s',
        phase: 'playing',
        outcome: isFever ? 'combo' : 'great',
        emote: isFever ? 'dance' : 'celebrate',
        jumpSpin: true,
        word: { en: question.item.en, vi: question.item.vi, example: question.item.example },
        score: score + gained,
        combo: nextStreak,
        progressLabel: `${timeLeft + timeBonus}s · ${score + gained}đ${
          multiplier > 1 ? ` · FEVER x${multiplier}` : ''
        }`,
        moodDelta: isFever ? 5 : 2,
        message:
          timeBonus > 0
            ? `Chuỗi ${nextStreak}! Thưởng +${timeBonus}s quá xịn!`
            : multiplier > 1
            ? `FEVER x${multiplier}! "${question.item.en}" siêu nhanh!`
            : `Chuẩn! "${question.item.en}" = "${question.item.vi}" (+${gained}đ)`,
      });

      clearNextTimer();
      nextTimerRef.current = window.setTimeout(() => {
        loadQuestion(blitzDir, question.item.id);
        nextTimerRef.current = null;
      }, 280);
    } else {
      setStreak(0);
      recordVocabSignal(uid, question.item, false, 'choice');
      recordSrsReview(uid, question.item, 1);
      if (soundEnabled) playMissLetterFx();
      setMissedItems((prev) =>
        prev.some((m) => m.id === question.item.id) ? prev : [...prev, question.item]
      );
      setFeedbackBanner(`Chưa đúng! Đáp án: ${question.askEn ? question.item.vi : question.item.en}`);

      emitLiveActivityEvent({
        activityKind: 'blitz',
        title: 'Đua Tốc Độ 60s',
        phase: 'playing',
        outcome: 'miss',
        emote: 'shake_head',
        word: { en: question.item.en, vi: question.item.vi, example: question.item.example },
        score,
        combo: 0,
        progressLabel: `${timeLeft}s · ${score}đ`,
        moodDelta: -2,
        message: `Nhầm rồi! "${question.item.en}" nghĩa là "${question.item.vi}".`,
      });

      clearNextTimer();
      nextTimerRef.current = window.setTimeout(() => {
        loadQuestion(blitzDir, question.item.id);
        nextTimerRef.current = null;
      }, 620);
    }
  };

  const handleUseFiftyFifty = () => {
    if (gameState !== 'PLAYING' || !question || fiftyFiftyLeft <= 0 || selectedOptionId !== null) {
      return;
    }
    const wrongOpts = question.options.filter(
      (opt) => !opt.isCorrect && !eliminatedIds.includes(opt.id)
    );
    const toRemove = shuffleList(wrongOpts).slice(0, 2).map((opt) => opt.id);
    if (toRemove.length === 0) return;
    setEliminatedIds((prev) => [...prev, ...toRemove]);
    setFiftyFiftyLeft((prev) => prev - 1);
    setFeedbackBanner('Đã loại bỏ 2 đáp án sai (50/50)!');
    emitLiveActivityEvent({
      activityKind: 'blitz',
      title: 'Đua Tốc Độ 60s',
      phase: 'playing',
      outcome: 'info',
      emote: 'nod',
      word: { en: question.item.en, vi: question.item.vi, example: question.item.example },
      score,
      combo: streak,
      progressLabel: `${timeLeft}s · ${score}đ`,
      assistKind: 'fifty-fifty',
      assistLabel: buboBoostLeft > 0 ? 'Bubo +8s' : 'Đã dùng trợ giúp',
      assistReady: buboBoostLeft > 0,
      message: 'Đã bật 50/50 gạch 2 đáp án sai cho cậu rồi nè!',
    });
  };

  const handleBuboTimeBoost = () => {
    if (gameState !== 'PLAYING' || buboBoostLeft <= 0) return;
    setBuboBoostLeft(0);
    setTimeLeft((prev) => prev + 8);
    if (question && eliminatedIds.length === 0 && selectedOptionId === null) {
      const wrongOpts = question.options.filter((opt) => !opt.isCorrect);
      setEliminatedIds(shuffleList(wrongOpts).slice(0, 2).map((o) => o.id));
    }
    if (soundEnabled) playFeverUpFx();
    setFeedbackBanner('Bubo tiếp sức +8 giây và loại bớt đáp án sai!');
    emitLiveActivityEvent({
      activityKind: 'blitz',
      title: 'Đua Tốc Độ 60s',
      phase: 'playing',
      outcome: 'great',
      emote: 'celebrate',
      jumpSpin: true,
      word: question
        ? { en: question.item.en, vi: question.item.vi, example: question.item.example }
        : null,
      score,
      combo: streak,
      progressLabel: `${timeLeft + 8}s · ${score}đ`,
      assistKind: 'fifty-fifty',
      assistLabel: 'Đã tiếp sức +8s',
      assistReady: false,
      message: 'Tăng tốc! Mình vừa tiếp thêm +8 giây cho cậu rồi đó!',
    });
  };

  useEffect(() => {
    const onCoachCmd = (ev: Event) => {
      const detail = (ev as CustomEvent<AssistantCoachCommandDetail>).detail;
      if (!detail || gameState !== 'PLAYING') return;
      if (detail.command === 'powerup') {
        if (buboBoostLeft > 0) handleBuboTimeBoost();
        else handleUseFiftyFifty();
      } else if (detail.command === 'hint') {
        if (fiftyFiftyLeft > 0) handleUseFiftyFifty();
        else if (buboBoostLeft > 0) handleBuboTimeBoost();
      } else if (detail.command === 'speak-slow' && question) {
        speakEnglish(question.item.en, 0.7);
      }
    };
    window.addEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCmd);
    return () => window.removeEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCmd);
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gameState !== 'PLAYING' || !question || selectedOptionId !== null) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const keyNum = Number(e.key);
      if (keyNum >= 1 && keyNum <= question.options.length) {
        e.preventDefault();
        handleSelectOption(question.options[keyNum - 1].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (uniquePool.length < 4) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <p className="text-sm text-slate-600">
          Bộ từ vựng cần ít nhất 4 từ khác nhau để chơi Đua Tốc Độ 60s.
        </p>
      </div>
    );
  }

  if (gameState === 'TITLE_MENU') {
    return (
      <section className="bg-[#1E1B4B] text-white border border-indigo-900 rounded-2xl p-5 sm:p-8 shadow-lg">
        <div className="max-w-xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-indigo-400/15 border border-indigo-400/30 text-indigo-200 text-xs font-bold">
            <Zap className="w-4 h-4 text-amber-300" />
            Game 03 · Phản Xạ Arcade
          </div>

          <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight">
            Đua Tốc Độ Từ Vựng
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-indigo-100/85 leading-relaxed">
            Trả lời thật nhanh trước khi hết giờ! Đạt chuỗi 3 và 6 câu đúng liên tiếp để kích hoạt chế độ Fever x2 / x3 điểm và nhận thêm giây thưởng.
          </p>

          <div className="mt-5">
            <p className="text-xs font-semibold text-indigo-200/80 mb-2">Chọn chiều thử thách</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'mixed', label: 'Hỗn hợp (Anh ↔ Việt)', desc: 'Đảo chiều liên tục' },
                  { id: 'vi-to-en', label: 'Việt → Anh', desc: 'Nhìn nghĩa chọn từ' },
                  { id: 'en-to-vi', label: 'Anh → Việt', desc: 'Nghe & chọn nghĩa' },
                ] as const
              ).map((opt) => {
                const active = blitzDir === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBlitzDir(opt.id)}
                    className={`p-2.5 rounded-xl border text-center transition-colors ${
                      active
                        ? 'bg-indigo-600 border-indigo-300 text-white'
                        : 'bg-indigo-950/60 border-indigo-800 text-indigo-100 hover:bg-indigo-900/60'
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-bold">{opt.label}</p>
                    <p className="mt-0.5 text-[11px] text-indigo-200/80">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4">
            <p className="text-xs font-semibold text-indigo-200/80 mb-2">Thời gian đếm ngược</p>
            <div className="grid grid-cols-3 gap-2">
              {([45, 60, 90] as BlitzDuration[]).map((dur) => {
                const active = durationSec === dur;
                return (
                  <button
                    key={dur}
                    type="button"
                    onClick={() => setDurationSec(dur)}
                    className={`p-2.5 rounded-xl border text-center transition-colors ${
                      active
                        ? 'bg-amber-400 border-amber-300 text-slate-950'
                        : 'bg-indigo-950/60 border-indigo-800 text-indigo-100 hover:bg-indigo-900/60'
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-extrabold tabular-nums">{dur} giây</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => startGame(blitzDir, durationSec)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 text-sm font-extrabold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors"
            >
              <Zap className="w-4 h-4" />
              Bắt đầu đua tốc độ
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-indigo-100 bg-indigo-950/70 hover:bg-indigo-900 rounded-xl border border-indigo-800 transition-colors"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-indigo-300" />
              ) : (
                <VolumeX className="w-4 h-4 text-indigo-300" />
              )}
              {soundEnabled ? 'Âm thanh: Bật' : 'Âm thanh: Tắt'}
            </button>
          </div>
          <p className="mt-3 text-[11px] text-indigo-200/75">Bộ từ: {deckTitle}</p>
        </div>
      </section>
    );
  }

  if (gameState === 'GAME_OVER') {
    const accuracy =
      totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;

    return (
      <section className="bg-[#1E1B4B] text-white border border-indigo-900 rounded-2xl p-5 sm:p-8 shadow-lg">
        <div className="max-w-lg mx-auto text-center">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-400/20 border border-amber-300/40 text-amber-300 flex items-center justify-center">
            <Trophy className="w-8 h-8" />
          </div>

          <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold">Hết giờ!</h1>
          <p className="mt-1.5 text-xs sm:text-sm text-indigo-100/85">
            Bạn đã trả lời đúng {correctCount}/{totalAnswered} từ trong {durationSec} giây.
          </p>

          <div className="mt-6 grid grid-cols-3 gap-2.5 bg-indigo-950/70 border border-indigo-800 rounded-xl p-4">
            <div>
              <p className="text-[11px] text-indigo-200/75">Tổng điểm</p>
              <p className="mt-0.5 text-xl font-extrabold text-amber-300 tabular-nums">{score}</p>
            </div>
            <div>
              <p className="text-[11px] text-indigo-200/75">Độ chính xác</p>
              <p className="mt-0.5 text-xl font-extrabold text-emerald-300 tabular-nums">
                {accuracy}%
              </p>
            </div>
            <div>
              <p className="text-[11px] text-indigo-200/75">Chuỗi cao nhất</p>
              <p className="mt-0.5 text-xl font-extrabold text-sky-300 tabular-nums">
                x{maxStreak}
              </p>
            </div>
          </div>

          {missedItems.length > 0 && (
            <div className="mt-5 text-left bg-indigo-950/60 border border-indigo-800 rounded-xl p-3.5 max-h-48 overflow-y-auto space-y-1.5">
              <p className="text-[11px] font-bold text-rose-300">
                Từ cần xem lại ({missedItems.length}):
              </p>
              {missedItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 text-xs py-1 border-b border-indigo-900/60 last:border-none"
                >
                  <button
                    type="button"
                    onClick={() => speakEnglish(item.en)}
                    className="inline-flex items-center gap-1.5 font-bold text-white hover:text-amber-300 text-left"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                    <span>{item.en}</span>
                  </button>
                  <span className="text-indigo-200/90 text-right">{item.vi}</span>
                </div>
              ))}
            </div>
          )}

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => startGame(blitzDir, durationSec)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-extrabold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Chơi lại
            </button>
            <button
              type="button"
              onClick={() => setGameState('TITLE_MENU')}
              className="w-full sm:w-auto px-5 py-3 text-sm font-semibold text-indigo-100 bg-indigo-950 hover:bg-indigo-900 border border-indigo-800 rounded-xl transition-colors"
            >
              Đổi chế độ
            </button>
          </div>
        </div>
      </section>
    );
  }

  const multiplier = streak >= 6 ? 3 : streak >= 3 ? 2 : 1;
  const timePercent = Math.min(100, Math.round((timeLeft / Math.max(durationSec, 1)) * 100));
  const isLowTime = timeLeft <= 10;

  return (
    <section className="bg-[#1E1B4B] text-white border border-indigo-900 rounded-2xl p-3.5 sm:p-6 shadow-lg space-y-4">
      {/* Top Arcade HUD */}
      <div className="bg-indigo-950/80 border border-indigo-800 rounded-xl p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-xs font-bold">
            <span className="text-amber-300 text-sm sm:text-base tabular-nums">{score} đ</span>
            {streak > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-500/20 text-orange-300 tabular-nums">
                <Flame className="w-3.5 h-3.5" />
                {streak} chuỗi
              </span>
            )}
            {multiplier > 1 && (
              <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 font-extrabold tabular-nums">
                FEVER x{multiplier}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1 font-mono font-extrabold text-sm tabular-nums ${
                isLowTime ? 'text-rose-300' : 'text-indigo-100'
              }`}
            >
              <Clock className="w-4 h-4" />
              {timeLeft}s
            </span>

            <button
              type="button"
              disabled={fiftyFiftyLeft <= 0 || selectedOptionId !== null}
              onClick={handleUseFiftyFifty}
              title="Loại 2 đáp án sai"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-800 hover:bg-indigo-700 disabled:opacity-40 text-xs font-bold text-amber-200 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              50/50 ({fiftyFiftyLeft})
            </button>

            <button
              type="button"
              disabled={buboBoostLeft <= 0}
              onClick={handleBuboTimeBoost}
              title="Bubo tiếp sức +8 giây"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-xs font-extrabold text-slate-950 transition-colors"
            >
              <Zap className="w-3.5 h-3.5" />
              Bubo +8s ({buboBoostLeft})
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              title={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
              className="p-1.5 rounded-lg bg-indigo-900 hover:bg-indigo-800 text-indigo-100 transition-colors"
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => startGame(blitzDir, durationSec)}
              title="Chơi lại"
              className="p-1.5 rounded-lg bg-indigo-900 hover:bg-indigo-800 text-indigo-100 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Countdown bar */}
        <div className="w-full h-2 bg-indigo-950 rounded-full overflow-hidden border border-indigo-800">
          <motion.div
            className={`h-full rounded-full ${
              isLowTime ? 'bg-rose-500' : 'bg-gradient-to-r from-sky-400 to-amber-400'
            }`}
            initial={false}
            animate={{ width: `${timePercent}%` }}
            transition={{ duration: 0.35 }}
          />
        </div>
      </div>

      {/* Feedback banner */}
      <div className="text-center text-xs font-medium text-indigo-100 bg-indigo-950/60 border border-indigo-800/80 rounded-lg px-3 py-1.5">
        {feedbackBanner}
      </div>

      {/* Prompt Card */}
      {question && (
        <div className="bg-white text-slate-900 rounded-xl p-4 sm:p-5 text-center space-y-2">
          {question.item.image && (
            <img
              src={question.item.image}
              alt={question.item.vi}
              className="w-24 h-24 sm:w-28 sm:h-28 object-contain rounded-xl border border-slate-200 bg-white p-1.5 mx-auto"
            />
          )}

          <div className="flex items-center justify-center gap-2 flex-wrap text-xs text-slate-500">
            <span>
              {question.askEn ? 'Chọn nghĩa Tiếng Việt đúng' : 'Chọn từ Tiếng Anh đúng'}
            </span>
            {question.item.pos && (
              <>
                <span aria-hidden="true">·</span>
                <span>{question.item.pos}</span>
              </>
            )}
            {question.askEn && question.item.ipa && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-semibold text-[#0284C7]">
                  {question.item.ipa}
                </span>
              </>
            )}
          </div>

          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 [text-wrap:balance]">
            {question.askEn ? question.item.en : question.item.vi}
          </h2>

          {question.askEn && (
            <button
              type="button"
              onClick={() => speakEnglish(question.item.en)}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-lg transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5" />
              Nghe lại
            </button>
          )}
        </div>
      )}

      {/* 4 Arcade Options */}
      {question && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
          {question.options.map((opt, idx) => {
            const isEliminated = eliminatedIds.includes(opt.id);
            const isChosen = selectedOptionId === opt.id;
            const revealed = selectedOptionId !== null;

            let cardStyle =
              'bg-indigo-900/75 border-indigo-600 text-white hover:bg-indigo-800 hover:border-amber-300';
            if (isEliminated) {
              cardStyle =
                'bg-indigo-950/40 border-indigo-900/60 text-indigo-500/40 opacity-35 cursor-not-allowed';
            } else if (revealed) {
              if (opt.isCorrect) {
                cardStyle = 'bg-emerald-600 border-emerald-300 text-white';
              } else if (isChosen) {
                cardStyle = 'bg-rose-600 border-rose-300 text-white';
              } else {
                cardStyle = 'bg-indigo-950/60 border-indigo-800 text-indigo-300/60';
              }
            }

            return (
              <motion.button
                key={opt.id}
                type="button"
                disabled={isEliminated || revealed}
                whileTap={!isEliminated && !revealed ? { scale: 0.97 } : undefined}
                onClick={() => handleSelectOption(opt.id)}
                className={`min-h-[60px] px-4 py-3 rounded-xl border-2 flex items-center justify-between gap-3 text-left transition-colors ${cardStyle}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-black/25 border border-white/20 flex items-center justify-center font-mono text-xs font-extrabold shrink-0 tabular-nums">
                    {idx + 1}
                  </span>
                  <span className="text-sm sm:text-base font-bold leading-snug break-words">
                    {opt.label}
                  </span>
                </div>

                {revealed && opt.isCorrect && (
                  <CheckCircle2 className="w-5 h-5 text-white shrink-0" />
                )}
                {revealed && isChosen && !opt.isCorrect && (
                  <XCircle className="w-5 h-5 text-white shrink-0" />
                )}
              </motion.button>
            );
          })}
        </div>
      )}
    </section>
  );
}
