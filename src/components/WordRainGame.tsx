import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Flame,
  Heart,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Snowflake,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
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
  playBossHitPlayerFx,
  playFreezeFx,
  playLaserCatchFx,
  playMissLetterFx,
  playVictoryFx,
} from '../utils/soundFx';
import { pickSrsPrioritizedPool, recordSrsReview } from '../utils/vocabSrs';

interface WordRainGameProps {
  uid?: string;
  items: VocabItem[];
  deckTitle: string;
}

type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'VICTORY' | 'GAME_OVER';
type RainSpeed = 'chill' | 'normal' | 'turbo';

interface RainCapsule {
  id: string;
  label: string;
  isCorrect: boolean;
  laneOffsetPct: number;
}

interface RainWave {
  target: VocabItem;
  capsules: RainCapsule[];
}

const SPEED_CONFIG: Record<
  RainSpeed,
  { label: string; fallSeconds: number; totalWaves: number; desc: string }
> = {
  chill: {
    label: 'Thư giãn',
    fallSeconds: 11.5,
    totalWaves: 8,
    desc: 'Rơi chậm · 8 đợt',
  },
  normal: {
    label: 'Tiêu chuẩn',
    fallSeconds: 8.5,
    totalWaves: 10,
    desc: 'Vừa phải · 10 đợt',
  },
  turbo: {
    label: 'Siêu tốc',
    fallSeconds: 6.5,
    totalWaves: 12,
    desc: 'Rơi nhanh · 12 đợt',
  },
};

const MAX_HEARTS = 3;
const FREEZE_DURATION_MS = 4000;

function shuffleList<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildWave(pool: VocabItem[], target: VocabItem): RainWave {
  const seenEn = new Set<string>([target.en.trim().toLowerCase()]);
  const seenVi = new Set<string>([target.vi.trim().toLowerCase()]);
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

  const offsets = [0, 7, 3, 9];
  const rawCapsules = shuffleList([
    { id: target.id, label: target.en, isCorrect: true },
    ...distractors.map((d) => ({ id: d.id, label: d.en, isCorrect: false })),
  ]).map((cap, idx) => ({
    ...cap,
    laneOffsetPct: offsets[idx % offsets.length],
  }));

  return { target, capsules: rawCapsules };
}

export function WordRainGame({ uid, items, deckTitle }: WordRainGameProps) {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [speedMode, setSpeedMode] = useState<RainSpeed>('normal');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  const [waveList, setWaveList] = useState<VocabItem[]>([]);
  const [waveIndex, setWaveIndex] = useState<number>(0);
  const [currentWave, setCurrentWave] = useState<RainWave | null>(null);

  const [fallProgress, setFallProgress] = useState<number>(0);
  const [hearts, setHearts] = useState<number>(MAX_HEARTS);
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [maxStreak, setMaxStreak] = useState<number>(0);
  const [freezeCharges, setFreezeCharges] = useState<number>(2);
  const [buboFreezeLeft, setBuboFreezeLeft] = useState<number>(1);
  const [isFrozen, setIsFrozen] = useState<boolean>(false);

  const [crackedIds, setCrackedIds] = useState<string[]>([]);
  const [caughtId, setCaughtId] = useState<string | null>(null);
  const [waveFailed, setWaveFailed] = useState<boolean>(false);
  const [missedItems, setMissedItems] = useState<VocabItem[]>([]);
  const [statusBanner, setStatusBanner] = useState<string>('');

  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const fallProgressRef = useRef<number>(0);
  const frozenUntilRef = useRef<number>(0);
  const transitionTimerRef = useRef<number | null>(null);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const heartsRef = useRef<number>(hearts);
  heartsRef.current = hearts;
  const scoreRef = useRef<number>(score);
  scoreRef.current = score;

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

  const stopLoops = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopLoops();
  }, [stopLoops]);

  useEffect(() => {
    if (gameState !== 'TITLE_MENU') return;
    emitLiveActivityEvent({
      activityKind: 'rain',
      title: 'Mưa Từ Vựng',
      phase: 'menu',
      outcome: 'info',
      emote: 'wave',
      progressLabel: deckTitle,
      message: 'Chọn tốc độ rơi rồi cùng mình bảo vệ căn cứ nhé!',
    });
  }, [gameState, deckTitle]);

  useEffect(() => {
    if (gameState !== 'VICTORY' && gameState !== 'GAME_OVER') return;
    const isWin = gameState === 'VICTORY';
    const cleared = isWin ? waveList.length : waveIndex;
    emitLiveActivityEvent({
      activityKind: 'rain',
      title: 'Mưa Từ Vựng',
      phase: isWin ? 'win' : 'lose',
      outcome: isWin ? 'great' : 'danger',
      emote: isWin ? 'dance' : 'sad',
      jumpSpin: isWin,
      score,
      combo: maxStreak,
      progressLabel: `${cleared}/${waveList.length} đợt · ${score}đ`,
      moodDelta: isWin ? 14 : -5,
      satietyDelta: isWin ? 6 : 0,
      xpReward: isWin
        ? {
            amount: 20,
            taskId: `game-rain-${new Date().toISOString().slice(0, 10)}`,
          }
        : undefined,
      careReward: isWin
        ? {
            treats: 1,
            pats: 2,
            dances: 1,
            caption: 'Bảo vệ căn cứ thành công! +1 Cho ăn, +2 Xoa đầu, +1 Nhảy!',
          }
        : undefined,
      message: isWin
        ? `Xuất sắc! Chặn sạch ${waveList.length} đợt mưa từ với ${score} điểm!`
        : `Lá chắn vỡ rồi! Cậu vượt qua ${cleared}/${waveList.length} đợt, chơi lại nha!`,
    });
  }, [gameState, waveList.length, waveIndex, score, maxStreak]);

  const setupWave = useCallback(
    (list: VocabItem[], idx: number) => {
      const target = list[idx];
      if (!target) return;
      const wave = buildWave(uniquePool, target);
      setWaveIndex(idx);
      setCurrentWave(wave);
      fallProgressRef.current = 0;
      setFallProgress(0);
      setCrackedIds([]);
      setCaughtId(null);
      setWaveFailed(false);
      frozenUntilRef.current = 0;
      setIsFrozen(false);
      setStatusBanner(`Đợt ${idx + 1}/${list.length}: Chặn viên từ tiếng Anh đúng trước khi chạm lá chắn!`);
      if (idx > 0) {
        emitLiveActivityEvent({
          activityKind: 'rain',
          title: 'Mưa Từ Vựng',
          phase: 'playing',
          outcome: 'info',
          emote: 'think',
          silentSpeech: true,
          word: { en: target.en, vi: target.vi, example: target.example },
          progressLabel: `Đợt ${idx + 1}/${list.length}`,
          message: `Đợt ${idx + 1}: Chặn từ "${target.vi}"!`,
        });
      }
    },
    [uniquePool]
  );

  const startGame = (chosenSpeed: RainSpeed = speedMode) => {
    stopLoops();
    const cfg = SPEED_CONFIG[chosenSpeed];
    const prioritized = pickSrsPrioritizedPool(uid, uniquePool, cfg.totalWaves);
    const chosen: VocabItem[] = [];
    for (let i = 0; i < cfg.totalWaves; i += 1) {
      chosen.push(prioritized[i % prioritized.length]);
    }

    setSpeedMode(chosenSpeed);
    setWaveList(chosen);
    setHearts(MAX_HEARTS);
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setFreezeCharges(2);
    setBuboFreezeLeft(1);
    setMissedItems([]);
    setGameState('PLAYING');
    setupWave(chosen, 0);
    const first = chosen[0];
    emitLiveActivityEvent({
      activityKind: 'rain',
      title: 'Mưa Từ Vựng',
      phase: 'playing',
      outcome: 'info',
      emote: 'wave',
      jumpSpin: true,
      word: first ? { en: first.en, vi: first.vi, example: first.example } : null,
      score: 0,
      combo: 0,
      progressLabel: `Đợt 1/${chosen.length} · ${MAX_HEARTS} tim`,
      assistKind: 'freeze',
      assistLabel: 'Bubo đóng băng 4s',
      assistReady: true,
      message: first
        ? `Phòng thủ bắt đầu! Chặn ngay từ "${first.vi}" đang rơi xuống kìa!`
        : 'Phòng thủ căn cứ bắt đầu nào!',
    });
  };

  const advanceAfterWave = useCallback(
    (nextHearts: number, currentWaveIdx: number, list: VocabItem[]) => {
      if (nextHearts <= 0) {
        setGameState('GAME_OVER');
        return;
      }
      if (currentWaveIdx + 1 >= list.length) {
        if (soundEnabledRef.current) playVictoryFx();
        setGameState('VICTORY');
        return;
      }
      setupWave(list, currentWaveIdx + 1);
    },
    [setupWave]
  );

  useEffect(() => {
    if (gameState !== 'PLAYING' || !currentWave || caughtId !== null || waveFailed) {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    const cfg = SPEED_CONFIG[speedMode];
    // Speed gets slightly brisker on later waves while staying readable
    const waveSpeedFactor = 1 + waveIndex * 0.04;
    const effectiveFallSec = Math.max(4.2, cfg.fallSeconds / waveSpeedFactor);

    lastFrameRef.current = performance.now();

    const tick = (now: number) => {
      const dtSec = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;

      if (now < frozenUntilRef.current) {
        setIsFrozen(true);
      } else {
        setIsFrozen(false);
        const nextProgress = fallProgressRef.current + (dtSec / effectiveFallSec) * 100;
        fallProgressRef.current = nextProgress;
        setFallProgress(Math.min(100, nextProgress));

        if (nextProgress >= 100) {
          setWaveFailed(true);
          setStreak(0);
          recordVocabSignal(uid, currentWave.target, false, 'choice');
          recordSrsReview(uid, currentWave.target, 1);
          const nextHearts = Math.max(0, heartsRef.current - 1);
          setHearts(nextHearts);
          setMissedItems((prev) =>
            prev.some((m) => m.id === currentWave.target.id)
              ? prev
              : [...prev, currentWave.target]
          );
          setStatusBanner(`Từ "${currentWave.target.en}" đã chạm lá chắn! Mất 1 Tim.`);
          if (soundEnabledRef.current) {
            playBossHitPlayerFx();
          }
          emitLiveActivityEvent({
            activityKind: 'rain',
            title: 'Mưa Từ Vựng',
            phase: 'playing',
            outcome: 'danger',
            emote: 'sulky',
            word: {
              en: currentWave.target.en,
              vi: currentWave.target.vi,
              example: currentWave.target.example,
            },
            score: scoreRef.current,
            combo: 0,
            progressLabel: `Chạm lá chắn · Còn ${nextHearts} tim`,
            moodDelta: -5,
            message: `Ôi! Từ "${currentWave.target.en}" chạm lá chắn mất 1 tim rồi!`,
          });

          transitionTimerRef.current = window.setTimeout(() => {
            advanceAfterWave(nextHearts, waveIndex, waveList);
            transitionTimerRef.current = null;
          }, 820);
          return;
        }
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [
    gameState,
    currentWave,
    caughtId,
    waveFailed,
    speedMode,
    waveIndex,
    waveList,
    advanceAfterWave,
    uid,
  ]);

  const handleSelectCapsule = (capsule: RainCapsule) => {
    if (gameState !== 'PLAYING' || !currentWave || caughtId !== null || waveFailed) return;
    if (crackedIds.includes(capsule.id)) return;

    if (capsule.isCorrect) {
      const nextStreak = streak + 1;
      const heightBonus = Math.max(10, Math.round((100 - fallProgressRef.current) * 1.1));
      const gained = 100 + (nextStreak - 1) * 20 + heightBonus;

      recordVocabSignal(uid, currentWave.target, true, 'choice');
      recordSrsReview(uid, currentWave.target, nextStreak >= 3 ? 5 : 4);

      const nextScore = score + gained;
      setCaughtId(capsule.id);
      setStreak(nextStreak);
      setMaxStreak((prev) => Math.max(prev, nextStreak));
      setScore(nextScore);
      if (nextStreak > 0 && nextStreak % 4 === 0) {
        setFreezeCharges((prev) => prev + 1);
      }

      setStatusBanner(`Chặn thành công "${currentWave.target.en}"! (+${gained}đ)`);
      if (soundEnabled) {
        playLaserCatchFx();
        speakEnglish(currentWave.target.en);
      }
      emitLiveActivityEvent({
        activityKind: 'rain',
        title: 'Mưa Từ Vựng',
        phase: 'playing',
        outcome: nextStreak >= 3 ? 'combo' : 'great',
        emote: nextStreak >= 4 ? 'dance' : 'celebrate',
        jumpSpin: true,
        word: {
          en: currentWave.target.en,
          vi: currentWave.target.vi,
          example: currentWave.target.example,
        },
        score: nextScore,
        combo: nextStreak,
        progressLabel: `Đợt ${waveIndex + 1}/${waveList.length} · ${nextScore}đ`,
        moodDelta: nextStreak >= 4 ? 6 : 3,
        assistKind: 'freeze',
        assistLabel: 'Bubo đóng băng 4s',
        assistReady: freezeCharges > 0 || buboFreezeLeft > 0,
        message:
          nextStreak >= 3
            ? `Bắn trúng "${currentWave.target.en}"! Chuỗi x${nextStreak} quá đỉnh!`
            : `Chặn chuẩn "${currentWave.target.en}"! (+${gained}đ)`,
      });

      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
      transitionTimerRef.current = window.setTimeout(() => {
        advanceAfterWave(heartsRef.current, waveIndex, waveList);
        transitionTimerRef.current = null;
      }, 420);
    } else {
      const nextCracked = [...crackedIds, capsule.id];
      const nextHearts = Math.max(0, hearts - 1);
      recordVocabSignal(uid, currentWave.target, false, 'choice');
      recordSrsReview(uid, currentWave.target, 1);
      setCrackedIds(nextCracked);
      setHearts(nextHearts);
      setStreak(0);
      setMissedItems((prev) =>
        prev.some((m) => m.id === currentWave.target.id)
          ? prev
          : [...prev, currentWave.target]
      );
      setStatusBanner(`Chạm nhầm "${capsule.label}"! Còn ${nextHearts} Tim.`);
      if (soundEnabled) playMissLetterFx();
      emitLiveActivityEvent({
        activityKind: 'rain',
        title: 'Mưa Từ Vựng',
        phase: 'playing',
        outcome: 'miss',
        emote: 'shake_head',
        word: {
          en: currentWave.target.en,
          vi: currentWave.target.vi,
          example: currentWave.target.example,
        },
        score,
        combo: 0,
        progressLabel: `Còn ${nextHearts} tim · ${score}đ`,
        moodDelta: -3,
        message: `Chạm nhầm "${capsule.label}" rồi! Cẩn thận còn ${nextHearts} tim nhé!`,
      });

      if (nextHearts <= 0) {
        stopLoops();
        setGameState('GAME_OVER');
      }
    }
  };

  const handleFreeze = (fromBubo = false) => {
    const canUse = fromBubo ? buboFreezeLeft > 0 : freezeCharges > 0;
    if (gameState !== 'PLAYING' || !canUse || isFrozen || caughtId !== null || waveFailed) {
      return;
    }
    frozenUntilRef.current = performance.now() + FREEZE_DURATION_MS;
    setIsFrozen(true);
    if (fromBubo) {
      setBuboFreezeLeft((prev) => Math.max(0, prev - 1));
    } else {
      setFreezeCharges((prev) => prev - 1);
    }
    setStatusBanner(
      fromBubo
        ? 'Bubo đóng băng bầu trời 4 giây miễn phí! Chọn đáp án ngay!'
        : 'Đã kích hoạt Đóng Băng 4 giây! Chọn đáp án chính xác nào.'
    );
    if (soundEnabled) playFreezeFx();
    emitLiveActivityEvent({
      activityKind: 'rain',
      title: 'Mưa Từ Vựng',
      phase: 'playing',
      outcome: 'info',
      emote: 'happy',
      jumpSpin: true,
      word: currentWave
        ? {
            en: currentWave.target.en,
            vi: currentWave.target.vi,
            example: currentWave.target.example,
          }
        : null,
      score,
      combo: streak,
      progressLabel: `ĐÓNG BĂNG 4s · Đợt ${waveIndex + 1}/${waveList.length}`,
      assistKind: 'freeze',
      assistLabel: 'Bubo đóng băng 4s',
      assistReady: (fromBubo ? 0 : buboFreezeLeft) > 0 || (fromBubo ? freezeCharges : freezeCharges - 1) > 0,
      message: 'Đóng băng mưa từ 4 giây! Chớp cơ hội chọn từ đúng ngay nào!',
    });
  };

  useEffect(() => {
    const onCoachCmd = (ev: Event) => {
      const detail = (ev as CustomEvent<AssistantCoachCommandDetail>).detail;
      if (!detail || gameState !== 'PLAYING') return;
      if (detail.command === 'powerup' || detail.command === 'hint') {
        if (buboFreezeLeft > 0) handleFreeze(true);
        else handleFreeze(false);
      } else if (detail.command === 'speak-slow' && currentWave) {
        speakEnglish(currentWave.target.en, 0.7);
      }
    };
    window.addEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCmd);
    return () => window.removeEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCmd);
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gameState !== 'PLAYING' || !currentWave || caughtId !== null || waveFailed) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const keyNum = Number(e.key);
      if (keyNum >= 1 && keyNum <= currentWave.capsules.length) {
        e.preventDefault();
        handleSelectCapsule(currentWave.capsules[keyNum - 1]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (uniquePool.length < 4) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <p className="text-sm text-slate-600">
          Bộ từ vựng cần ít nhất 4 từ khác nhau để chơi Mưa Từ Vựng.
        </p>
      </div>
    );
  }

  if (gameState === 'TITLE_MENU') {
    return (
      <section className="bg-[#09152B] text-white border border-sky-900 rounded-2xl p-5 sm:p-8 shadow-lg">
        <div className="max-w-xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-sky-400/15 border border-sky-400/30 text-sky-200 text-xs font-bold">
            <ShieldAlert className="w-4 h-4 text-sky-300" />
            Game 04 · Phòng Thủ Căn Cứ
          </div>

          <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight">
            Mưa Từ Vựng · Bảo Vệ Căn Cứ
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-sky-100/85 leading-relaxed">
            Các viên từ tiếng Anh đang rơi xuống lá chắn! Hãy đọc nghĩa tiếng Việt ở trạm chỉ huy và bấm chặn đúng từ trước khi chúng chạm đất.
          </p>

          <div className="mt-5">
            <p className="text-xs font-semibold text-sky-200/80 mb-2">Chọn tốc độ rơi</p>
            <div className="grid grid-cols-3 gap-2">
              {(['chill', 'normal', 'turbo'] as RainSpeed[]).map((spd) => {
                const cfg = SPEED_CONFIG[spd];
                const active = speedMode === spd;
                return (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setSpeedMode(spd)}
                    className={`p-2.5 sm:p-3 rounded-xl border text-center transition-colors ${
                      active
                        ? 'bg-sky-500 border-sky-300 text-slate-950'
                        : 'bg-slate-900/70 border-sky-900 text-sky-100 hover:bg-slate-800'
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-extrabold">{cfg.label}</p>
                    <p
                      className={`mt-0.5 text-[11px] tabular-nums ${
                        active ? 'text-slate-900 font-semibold' : 'text-sky-200/75'
                      }`}
                    >
                      {cfg.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => startGame(speedMode)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 text-sm font-extrabold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              Bắt đầu phòng thủ
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-sky-100 bg-slate-900/80 hover:bg-slate-800 rounded-xl border border-sky-900 transition-colors"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-sky-300" />
              ) : (
                <VolumeX className="w-4 h-4 text-sky-300" />
              )}
              {soundEnabled ? 'Âm thanh: Bật' : 'Âm thanh: Tắt'}
            </button>
          </div>
          <p className="mt-3 text-[11px] text-sky-200/75">Bộ từ: {deckTitle}</p>
        </div>
      </section>
    );
  }

  if (gameState === 'VICTORY' || gameState === 'GAME_OVER') {
    const isWin = gameState === 'VICTORY';
    const cleared = isWin ? waveList.length : waveIndex;

    return (
      <section className="bg-[#09152B] text-white border border-sky-900 rounded-2xl p-5 sm:p-8 shadow-lg">
        <div className="max-w-lg mx-auto text-center">
          <div
            className={`w-16 h-16 mx-auto rounded-2xl flex items-center justify-center ${
              isWin
                ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
                : 'bg-rose-500/20 border border-rose-400/40 text-rose-300'
            }`}
          >
            {isWin ? <Trophy className="w-8 h-8" /> : <ShieldAlert className="w-8 h-8" />}
          </div>

          <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold">
            {isWin ? 'Bảo vệ căn cứ thành công!' : 'Lá chắn đã vỡ!'}
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-sky-100/85">
            {isWin
              ? `Bạn đã chặn đứng toàn bộ ${waveList.length} đợt mưa từ vựng!`
              : `Bạn đã vượt qua ${cleared}/${waveList.length} đợt. Thử lại để phá kỷ lục nhé!`}
          </p>

          <div className="mt-6 grid grid-cols-3 gap-2.5 bg-slate-900/80 border border-sky-900 rounded-xl p-4">
            <div>
              <p className="text-[11px] text-sky-200/75">Tổng điểm</p>
              <p className="mt-0.5 text-xl font-extrabold text-amber-300 tabular-nums">{score}</p>
            </div>
            <div>
              <p className="text-[11px] text-sky-200/75">Số đợt vượt qua</p>
              <p className="mt-0.5 text-xl font-extrabold text-emerald-300 tabular-nums">
                {cleared}/{waveList.length}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-sky-200/75">Chuỗi cao nhất</p>
              <p className="mt-0.5 text-xl font-extrabold text-sky-300 tabular-nums">
                x{maxStreak}
              </p>
            </div>
          </div>

          {missedItems.length > 0 && (
            <div className="mt-5 text-left bg-slate-900/70 border border-sky-900 rounded-xl p-3.5 max-h-48 overflow-y-auto space-y-1.5">
              <p className="text-[11px] font-bold text-rose-300">
                Từ bị lọt qua ({missedItems.length}):
              </p>
              {missedItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 text-xs py-1 border-b border-sky-950 last:border-none"
                >
                  <button
                    type="button"
                    onClick={() => speakEnglish(item.en)}
                    className="inline-flex items-center gap-1.5 font-bold text-white hover:text-amber-300 text-left"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    <span>{item.en}</span>
                  </button>
                  <span className="text-sky-200/90 text-right">{item.vi}</span>
                </div>
              ))}
            </div>
          )}

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => startGame(speedMode)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-extrabold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Chơi lại
            </button>
            <button
              type="button"
              onClick={() => setGameState('TITLE_MENU')}
              className="w-full sm:w-auto px-5 py-3 text-sm font-semibold text-sky-100 bg-slate-900 hover:bg-slate-800 border border-sky-900 rounded-xl transition-colors"
            >
              Đổi tốc độ
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-[#09152B] text-white border border-sky-900 rounded-2xl p-3.5 sm:p-6 shadow-lg space-y-3.5">
      {/* Top Defense HUD */}
      <div className="bg-slate-900/90 border border-sky-900 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1" aria-label={`Còn ${hearts} tim`}>
            {Array.from({ length: MAX_HEARTS }).map((_, idx) => (
              <Heart
                key={idx}
                className={`w-4 h-4 sm:w-5 sm:h-5 ${
                  idx < hearts ? 'text-rose-500 fill-rose-500' : 'text-slate-700'
                }`}
              />
            ))}
          </div>
          <span className="text-amber-300 text-xs sm:text-sm font-extrabold tabular-nums">
            {score} đ
          </span>
          {streak > 1 && (
            <span className="inline-flex items-center gap-0.5 text-xs font-bold text-orange-300 tabular-nums">
              <Flame className="w-3.5 h-3.5" />x{streak}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="font-mono font-bold text-sky-200 tabular-nums">
            Đợt {waveIndex + 1}/{waveList.length}
          </span>

          <button
            type="button"
            disabled={freezeCharges <= 0 || isFrozen || gameState === 'PAUSED'}
            onClick={() => handleFreeze(false)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 hover:bg-sky-500/30 disabled:opacity-40 text-sky-200 font-bold transition-colors"
          >
            <Snowflake className="w-3.5 h-3.5" />
            Đóng băng ({freezeCharges})
          </button>

          <button
            type="button"
            disabled={buboFreezeLeft <= 0 || isFrozen || gameState === 'PAUSED'}
            onClick={() => handleFreeze(true)}
            title="Bubo đóng băng miễn phí 4 giây"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-extrabold transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Bubo băng ({buboFreezeLeft})
          </button>

          <button
            type="button"
            onClick={() => {
              const nextState = gameState === 'PAUSED' ? 'PLAYING' : 'PAUSED';
              setGameState(nextState);
              emitLiveActivityEvent({
                activityKind: 'rain',
                title: 'Mưa Từ Vựng',
                phase: nextState === 'PAUSED' ? 'paused' : 'playing',
                outcome: 'info',
                emote: nextState === 'PAUSED' ? 'idle' : 'nod',
                word: currentWave
                  ? {
                      en: currentWave.target.en,
                      vi: currentWave.target.vi,
                      example: currentWave.target.example,
                    }
                  : null,
                score,
                combo: streak,
                message:
                  nextState === 'PAUSED'
                    ? 'Đã tạm dừng! Nghỉ tay chút rồi phòng thủ tiếp nhé.'
                    : 'Tiếp tục chặn mưa từ nào!',
              });
            }}
            title={gameState === 'PAUSED' ? 'Tiếp tục' : 'Tạm dừng'}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-100 transition-colors"
          >
            {gameState === 'PAUSED' ? (
              <Play className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Pause className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            title={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-100 transition-colors"
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Status banner */}
      <div className="text-center text-xs font-medium text-sky-100 bg-slate-900/75 border border-sky-900/80 rounded-lg px-3 py-1.5">
        {isFrozen ? 'Thời gian đang ĐÓNG BĂNG — Chọn viên từ đúng ngay!' : statusBanner}
      </div>

      {/* Sky Defense Arena */}
      <div
        className={`relative h-[270px] sm:h-[310px] rounded-2xl border overflow-hidden transition-colors ${
          isFrozen
            ? 'bg-gradient-to-b from-sky-950 via-cyan-950/80 to-slate-900 border-cyan-400/60'
            : 'bg-gradient-to-b from-[#071022] via-[#0B1D3A] to-[#10284B] border-sky-800'
        }`}
      >
        {/* Subtle lane dividers */}
        <div className="absolute inset-0 grid grid-cols-4 pointer-events-none">
          <div className="border-r border-sky-400/10" />
          <div className="border-r border-sky-400/10" />
          <div className="border-r border-sky-400/10" />
          <div />
        </div>

        {/* Falling Word Capsules in 4 lanes */}
        {currentWave && (
          <div className="relative z-10 h-full grid grid-cols-4 gap-1 sm:gap-3 px-1.5 sm:px-3 pt-2">
            {currentWave.capsules.map((capsule, idx) => {
              const isCracked = crackedIds.includes(capsule.id);
              const isCaught = caughtId === capsule.id;
              const effectiveTopPct = Math.min(
                74,
                (fallProgress * 0.74) + (capsule.laneOffsetPct * 0.65)
              );

              return (
                <div key={capsule.id} className="relative h-full">
                  <button
                    type="button"
                    disabled={isCracked || caughtId !== null || waveFailed || gameState === 'PAUSED'}
                    onClick={() => handleSelectCapsule(capsule)}
                    style={{ top: `${effectiveTopPct}%` }}
                    className={`absolute left-0 right-0 px-1.5 sm:px-2.5 py-2 sm:py-2.5 rounded-xl border-2 text-center shadow-md transition-colors select-none ${
                      isCaught
                        ? 'bg-emerald-500 border-emerald-200 text-white scale-105'
                        : isCracked
                        ? 'bg-rose-950/70 border-rose-700/60 text-rose-300/45 opacity-40 cursor-not-allowed'
                        : waveFailed && capsule.isCorrect
                        ? 'bg-amber-400 border-amber-200 text-slate-950'
                        : isFrozen
                        ? 'bg-cyan-50 border-cyan-300 text-slate-900 hover:bg-white'
                        : 'bg-white border-sky-300 text-slate-900 hover:border-amber-400 hover:bg-amber-50 active:scale-95'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1 mb-0.5">
                      <span className="text-[10px] font-mono font-extrabold text-[#0284C7] tabular-nums">
                        [{idx + 1}]
                      </span>
                      {isCaught && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                      {isCracked && <XCircle className="w-3.5 h-3.5 text-rose-400" />}
                    </div>
                    <p className="text-[11px] sm:text-sm font-extrabold leading-tight break-words">
                      {capsule.label}
                    </p>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Base Shield Line */}
        <div
          className={`absolute bottom-0 inset-x-0 h-3 border-t-2 transition-colors ${
            waveFailed
              ? 'bg-rose-500/50 border-rose-400'
              : 'bg-sky-500/25 border-sky-400/70'
          }`}
        />

        {/* Pause Overlay */}
        {gameState === 'PAUSED' && (
          <div className="absolute inset-0 z-20 bg-slate-950/80 backdrop-blur-xs flex flex-col items-center justify-center gap-3 p-4 text-center">
            <p className="text-lg font-extrabold text-white">Trò chơi đang tạm dừng</p>
            <button
              type="button"
              onClick={() => setGameState('PLAYING')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-extrabold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              Tiếp tục chơi
            </button>
          </div>
        )}
      </div>

      {/* Bottom Target Command Deck */}
      {currentWave && (
        <motion.div
          key={currentWave.target.id}
          initial={{ opacity: 0.7, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="bg-white text-slate-900 rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            {currentWave.target.image && (
              <img
                src={currentWave.target.image}
                alt={currentWave.target.vi}
                className="w-14 h-14 sm:w-16 sm:h-16 object-contain rounded-lg border border-slate-200 bg-white p-1 shrink-0"
              />
            )}
            <div className="min-w-0 text-center sm:text-left">
              <div className="flex items-center justify-center sm:justify-start gap-2 text-xs text-slate-500">
                <span>Mục tiêu cần chặn</span>
                {currentWave.target.pos && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{currentWave.target.pos}</span>
                  </>
                )}
                {currentWave.target.ipa && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-semibold text-[#0284C7]">
                      {currentWave.target.ipa}
                    </span>
                  </>
                )}
              </div>
              <h2 className="mt-0.5 text-lg sm:text-xl font-extrabold text-slate-900 [text-wrap:balance]">
                {currentWave.target.vi}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => speakEnglish(currentWave.target.en)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Volume2 className="w-4 h-4" />
            Nghe phát âm gợi ý
          </button>
        </motion.div>
      )}
    </section>
  );
}
