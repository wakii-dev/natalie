import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  Layers,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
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
  playFlipCardFx,
  playMatchPairFx,
  playMissLetterFx,
  playVictoryFx,
} from '../utils/soundFx';
import { pickSrsPrioritizedPool, recordSrsReview } from '../utils/vocabSrs';

interface MemoryMatchGameProps {
  uid?: string;
  items: VocabItem[];
  deckTitle: string;
}

type GameState = 'TITLE_MENU' | 'PLAYING' | 'VICTORY';
type MatchMode = 'flip' | 'open';
type PairSize = 4 | 6 | 8;

interface MemoryCard {
  uid: string;
  pairId: string;
  kind: 'en' | 'vi';
  item: VocabItem;
}

function shuffleList<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatDuration(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function MemoryMatchGame({ uid, items, deckTitle }: MemoryMatchGameProps) {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [matchMode, setMatchMode] = useState<MatchMode>('flip');
  const [pairSize, setPairSize] = useState<PairSize>(6);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  const [cards, setCards] = useState<MemoryCard[]>([]);
  const [roundItems, setRoundItems] = useState<VocabItem[]>([]);
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([]);
  const [mismatchUids, setMismatchUids] = useState<string[]>([]);
  const [peekUids, setPeekUids] = useState<string[]>([]);
  const [peekLeft, setPeekLeft] = useState<number>(1);

  const [moves, setMoves] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [combo, setCombo] = useState<number>(0);
  const [maxCombo, setMaxCombo] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [lastMatchedItem, setLastMatchedItem] = useState<VocabItem | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('');

  const lockTimeoutRef = useRef<number | null>(null);
  const peekTimeoutRef = useRef<number | null>(null);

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

  const clearPendingTimeout = () => {
    if (lockTimeoutRef.current !== null) {
      window.clearTimeout(lockTimeoutRef.current);
      lockTimeoutRef.current = null;
    }
    if (peekTimeoutRef.current !== null) {
      window.clearTimeout(peekTimeoutRef.current);
      peekTimeoutRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearPendingTimeout();
  }, []);

  useEffect(() => {
    if (gameState !== 'TITLE_MENU') return;
    emitLiveActivityEvent({
      activityKind: 'memory',
      title: 'Lật Thẻ Ghép Cặp',
      phase: 'menu',
      outcome: 'info',
      emote: 'wave',
      progressLabel: deckTitle,
      message: 'Chọn Lật thẻ hoặc Nối cặp siêu tốc rồi mình cùng ghép từ nha!',
    });
  }, [gameState, deckTitle]);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [gameState]);

  const startGame = (chosenMode: MatchMode = matchMode, chosenPairs: PairSize = pairSize) => {
    clearPendingTimeout();
    const targetPairs = Math.min(chosenPairs, uniquePool.length);
    const picked = pickSrsPrioritizedPool(uid, uniquePool, targetPairs);

    const deckCards: MemoryCard[] = shuffleList(
      picked.flatMap((item) => [
        {
          uid: `${item.id}-en`,
          pairId: item.id,
          kind: 'en' as const,
          item,
        },
        {
          uid: `${item.id}-vi`,
          pairId: item.id,
          kind: 'vi' as const,
          item,
        },
      ])
    );

    setMatchMode(chosenMode);
    setPairSize(chosenPairs);
    setRoundItems(picked);
    setCards(deckCards);
    setSelectedUids([]);
    setMatchedPairIds([]);
    setMismatchUids([]);
    setPeekUids([]);
    setPeekLeft(1);
    setMoves(0);
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setElapsedSec(0);
    setLastMatchedItem(null);
    setStatusMessage(
      chosenMode === 'flip'
        ? 'Lật 2 thẻ để tìm cặp Tiếng Anh và Tiếng Việt khớp nhau.'
        : 'Chạm liên tiếp 1 thẻ Tiếng Anh và 1 thẻ Tiếng Việt khớp nhau càng nhanh càng tốt!'
    );
    setGameState('PLAYING');
    emitLiveActivityEvent({
      activityKind: 'memory',
      title: 'Lật Thẻ Ghép Cặp',
      phase: 'playing',
      outcome: 'info',
      emote: 'wave',
      jumpSpin: true,
      score: 0,
      combo: 0,
      progressLabel: `0/${targetPairs} cặp`,
      assistKind: 'peek-pair',
      assistLabel: 'Bubo soi 1 cặp',
      assistReady: true,
      message:
        chosenMode === 'flip'
          ? 'Bắt đầu Lật Thẻ! Cậu có thể nhờ mình soi giúp 1 cặp thẻ bất kỳ lúc nào nha!'
          : 'Nối Cặp Siêu Tốc bắt đầu! Ghép thật nhanh nhé!',
    });
  };

  const handleBuboPeek = useCallback(() => {
    if (gameState !== 'PLAYING' || peekLeft <= 0 || peekUids.length > 0) return;
    const unmatchedItem = roundItems.find((item) => !matchedPairIds.includes(item.id));
    if (!unmatchedItem) return;
    const pairCards = cards.filter((c) => c.pairId === unmatchedItem.id).map((c) => c.uid);
    if (pairCards.length < 2) return;

    setPeekLeft((prev) => Math.max(0, prev - 1));
    setPeekUids(pairCards);
    setStatusMessage(
      `Bubo soi giúp cặp "${unmatchedItem.en}" = "${unmatchedItem.vi}" trong 1.8 giây!`
    );
    if (soundEnabled) {
      playFlipCardFx();
      speakEnglish(unmatchedItem.en);
    }
    emitLiveActivityEvent({
      activityKind: 'memory',
      title: 'Lật Thẻ Ghép Cặp',
      phase: 'playing',
      outcome: 'info',
      emote: 'happy',
      jumpSpin: true,
      word: { en: unmatchedItem.en, vi: unmatchedItem.vi, example: unmatchedItem.example },
      score,
      combo,
      progressLabel: `${matchedPairIds.length}/${roundItems.length} cặp`,
      assistKind: 'peek-pair',
      assistLabel: 'Đã dùng Soi cặp',
      assistReady: false,
      message: `Mình nhá sáng cặp "${unmatchedItem.en}" – "${unmatchedItem.vi}" rồi đó, bấm ghép ngay!`,
    });

    if (peekTimeoutRef.current !== null) {
      window.clearTimeout(peekTimeoutRef.current);
    }
    peekTimeoutRef.current = window.setTimeout(() => {
      setPeekUids([]);
      peekTimeoutRef.current = null;
    }, 1800);
  }, [gameState, peekLeft, peekUids.length, roundItems, matchedPairIds, cards, soundEnabled, score, combo]);

  useEffect(() => {
    const onCoachCmd = (ev: Event) => {
      const detail = (ev as CustomEvent<AssistantCoachCommandDetail>).detail;
      if (!detail || gameState !== 'PLAYING') return;
      if (detail.command === 'powerup' || detail.command === 'hint') {
        handleBuboPeek();
      } else if (detail.command === 'speak-slow' && lastMatchedItem) {
        speakEnglish(lastMatchedItem.en, 0.7);
      }
    };
    window.addEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCmd);
    return () => window.removeEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCmd);
  }, [gameState, handleBuboPeek, lastMatchedItem]);

  const handleCardClick = (card: MemoryCard) => {
    if (gameState !== 'PLAYING') return;
    if (mismatchUids.length > 0) return;
    if (matchedPairIds.includes(card.pairId)) return;
    if (selectedUids.includes(card.uid)) {
      if (matchMode === 'open' && selectedUids.length === 1) {
        setSelectedUids([]);
      }
      return;
    }

    if (soundEnabled) {
      playFlipCardFx();
      if (card.kind === 'en') {
        speakEnglish(card.item.en);
      }
    }

    if (selectedUids.length === 0) {
      setSelectedUids([card.uid]);
      emitLiveActivityEvent({
        activityKind: 'memory',
        title: 'Lật Thẻ Ghép Cặp',
        phase: 'playing',
        outcome: 'info',
        emote: 'think',
        word: { en: card.item.en, vi: card.item.vi, example: card.item.example },
        score,
        combo,
        progressLabel: `${matchedPairIds.length}/${roundItems.length} cặp`,
        message:
          card.kind === 'en'
            ? `Đang tìm nghĩa của "${card.item.en}"!`
            : `Đang tìm từ tiếng Anh cho "${card.item.vi}"!`,
      });
      return;
    }

    if (selectedUids.length === 1) {
      const firstCard = cards.find((c) => c.uid === selectedUids[0]);
      if (!firstCard) return;

      const pairSelection = [firstCard.uid, card.uid];
      setSelectedUids(pairSelection);
      const nextMoves = moves + 1;
      setMoves(nextMoves);

      if (firstCard.pairId === card.pairId && firstCard.kind !== card.kind) {
        const nextCombo = combo + 1;
        const gained = 100 + (nextCombo - 1) * 30;
        const nextScore = score + gained;
        const nextMaxCombo = Math.max(maxCombo, nextCombo);
        const nextMatched = [...matchedPairIds, card.pairId];

        recordVocabSignal(uid, card.item, true, 'choice');
        recordSrsReview(uid, card.item, nextCombo >= 2 ? 5 : 4);

        setMatchedPairIds(nextMatched);
        setSelectedUids([]);
        setCombo(nextCombo);
        setMaxCombo(nextMaxCombo);
        setScore(nextScore);
        setLastMatchedItem(card.item);
        setStatusMessage(
          `Ghép đúng "${card.item.en}" = "${card.item.vi}" (+${gained}đ)`
        );

        if (soundEnabled) {
          playMatchPairFx(nextCombo);
          if (card.kind === 'vi') {
            speakEnglish(card.item.en);
          }
        }

        if (nextMatched.length >= roundItems.length) {
          const speedBonus = Math.max(0, roundItems.length * 25 - elapsedSec * 2);
          const finalScore = nextScore + speedBonus;
          const accuracy =
            nextMoves > 0 ? Math.min(100, Math.round((roundItems.length / nextMoves) * 100)) : 100;
          setScore(finalScore);
          if (soundEnabled) playVictoryFx();
          clearPendingTimeout();
          lockTimeoutRef.current = window.setTimeout(() => {
            setGameState('VICTORY');
            emitLiveActivityEvent({
              activityKind: 'memory',
              title: 'Lật Thẻ Ghép Cặp',
              phase: 'win',
              outcome: 'great',
              emote: 'dance',
              jumpSpin: true,
              word: { en: card.item.en, vi: card.item.vi, example: card.item.example },
              score: finalScore,
              combo: nextMaxCombo,
              progressLabel: `${roundItems.length}/${roundItems.length} cặp · ${accuracy}%`,
              moodDelta: 14,
              satietyDelta: 6,
              xpReward: {
                amount: 15,
                taskId: `game-memory-${new Date().toISOString().slice(0, 10)}`,
              },
              careReward: {
                treats: 1,
                pats: 1,
                dances: 1,
                caption: 'Thắng Lật Thẻ Ghép Cặp! +1 Cho ăn, +1 Xoa đầu, +1 Nhảy!',
              },
              message: `Tuyệt đỉnh! Cậu ghép xong hết ${roundItems.length} cặp với ${finalScore} điểm!`,
            });
            lockTimeoutRef.current = null;
          }, 420);
        } else {
          emitLiveActivityEvent({
            activityKind: 'memory',
            title: 'Lật Thẻ Ghép Cặp',
            phase: 'playing',
            outcome: nextCombo >= 3 ? 'combo' : 'great',
            emote: nextCombo >= 3 ? 'dance' : 'celebrate',
            jumpSpin: true,
            word: { en: card.item.en, vi: card.item.vi, example: card.item.example },
            score: nextScore,
            combo: nextCombo,
            progressLabel: `${nextMatched.length}/${roundItems.length} cặp`,
            moodDelta: nextCombo >= 3 ? 6 : 3,
            message:
              nextCombo >= 3
                ? `Combo x${nextCombo}! Khớp "${card.item.en}" quá đỉnh!`
                : `Chuẩn luôn! "${card.item.en}" = "${card.item.vi}"`,
          });
        }
      } else {
        setCombo(0);
        setMismatchUids(pairSelection);
        recordVocabSignal(uid, firstCard.item, false, 'choice');
        recordSrsReview(uid, firstCard.item, 1);
        setStatusMessage('Chưa khớp! Hãy ghi nhớ vị trí thẻ và thử lại.');
        if (soundEnabled) playMissLetterFx();

        emitLiveActivityEvent({
          activityKind: 'memory',
          title: 'Lật Thẻ Ghép Cặp',
          phase: 'playing',
          outcome: 'miss',
          emote: 'shake_head',
          word: { en: firstCard.item.en, vi: firstCard.item.vi, example: firstCard.item.example },
          score,
          combo: 0,
          progressLabel: `${matchedPairIds.length}/${roundItems.length} cặp`,
          moodDelta: -2,
          message: 'Ối, chưa khớp rồi! Nhớ kỹ vị trí thẻ vừa lật nhé!',
        });

        clearPendingTimeout();
        lockTimeoutRef.current = window.setTimeout(
          () => {
            setSelectedUids([]);
            setMismatchUids([]);
            lockTimeoutRef.current = null;
          },
          matchMode === 'flip' ? 700 : 380
        );
      }
    }
  };

  if (uniquePool.length < 2) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <p className="text-sm text-slate-600">
          Bộ từ vựng cần ít nhất 2 từ khác nhau để chơi Lật Thẻ Ghép Cặp.
        </p>
      </div>
    );
  }

  if (gameState === 'TITLE_MENU') {
    return (
      <section className="bg-[#0B3B24] text-white border border-emerald-900 rounded-2xl p-5 sm:p-8 shadow-lg">
        <div className="max-w-xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-emerald-400/15 border border-emerald-400/30 text-emerald-200 text-xs font-bold">
            <Layers className="w-4 h-4" />
            Game #1 · Trí Nhớ & Phản Xạ Nhanh
          </div>

          <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight">
            Lật Thẻ Ghép Cặp Từ Vựng
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-emerald-100/85 leading-relaxed">
            Tìm cặp thẻ Tiếng Anh và Tiếng Việt tương ứng. Tạo chuỗi ghép đúng liên tiếp để nhân điểm Combo!
          </p>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
            <button
              type="button"
              onClick={() => setMatchMode('flip')}
              className={`p-3.5 rounded-xl border transition-colors text-left ${
                matchMode === 'flip'
                  ? 'bg-emerald-700/80 border-emerald-300 text-white'
                  : 'bg-emerald-950/60 border-emerald-800 text-emerald-100 hover:bg-emerald-900/60'
              }`}
            >
              <p className="text-xs sm:text-sm font-bold flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-emerald-300" />
                Lật thẻ trí nhớ
              </p>
              <p className="mt-1 text-[11px] text-emerald-100/80">
                Các thẻ úp xuống. Ghi nhớ vị trí và lật từng cặp trùng khớp.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMatchMode('open')}
              className={`p-3.5 rounded-xl border transition-colors text-left ${
                matchMode === 'open'
                  ? 'bg-emerald-700/80 border-emerald-300 text-white'
                  : 'bg-emerald-950/60 border-emerald-800 text-emerald-100 hover:bg-emerald-900/60'
              }`}
            >
              <p className="text-xs sm:text-sm font-bold flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-300" />
                Nối cặp siêu tốc
              </p>
              <p className="mt-1 text-[11px] text-emerald-100/80">
                Thẻ mở sẵn toàn bộ. Bấm ghép cặp thật nhanh để lấy thưởng tốc độ!
              </p>
            </button>
          </div>

          <div className="mt-5">
            <p className="text-xs font-semibold text-emerald-200/80 mb-2">Số cặp từ vựng</p>
            <div className="grid grid-cols-3 gap-2">
              {([4, 6, 8] as PairSize[]).map((size) => {
                const effective = Math.min(size, uniquePool.length);
                const selected = pairSize === size;
                const disabled = uniquePool.length < size && size !== 4;
                return (
                  <button
                    key={size}
                    type="button"
                    disabled={disabled}
                    onClick={() => setPairSize(size)}
                    className={`p-2.5 rounded-xl border text-center transition-colors disabled:opacity-40 ${
                      selected
                        ? 'bg-amber-400 border-amber-300 text-slate-950'
                        : 'bg-emerald-950/60 border-emerald-800 text-emerald-100 hover:bg-emerald-900/60'
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-extrabold tabular-nums">
                      {effective} cặp
                    </p>
                    <p
                      className={`mt-0.5 text-[11px] tabular-nums ${
                        selected ? 'text-slate-800 font-semibold' : 'text-emerald-200/75'
                      }`}
                    >
                      {effective * 2} thẻ bài
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => startGame(matchMode, pairSize)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 text-sm font-extrabold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              Bắt đầu chơi
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-emerald-100 bg-emerald-950/70 hover:bg-emerald-900 rounded-xl border border-emerald-800 transition-colors"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-300" />
              ) : (
                <VolumeX className="w-4 h-4 text-emerald-300" />
              )}
              {soundEnabled ? 'Âm thanh: Bật' : 'Âm thanh: Tắt'}
            </button>
          </div>
          <p className="mt-3 text-[11px] text-emerald-200/75">Bộ từ: {deckTitle}</p>
        </div>
      </section>
    );
  }

  if (gameState === 'VICTORY') {
    const accuracy = moves > 0 ? Math.min(100, Math.round((roundItems.length / moves) * 100)) : 100;

    return (
      <section className="bg-[#0B3B24] text-white border border-emerald-900 rounded-2xl p-5 sm:p-8 shadow-lg">
        <div className="max-w-lg mx-auto text-center">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-400/20 border border-amber-300/40 text-amber-300 flex items-center justify-center">
            <Trophy className="w-8 h-8" />
          </div>

          <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold">
            Hoàn thành bảng thẻ!
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-emerald-100/85">
            Bạn đã ghép chính xác toàn bộ {roundItems.length} cặp từ vựng trong {formatDuration(elapsedSec)}.
          </p>

          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-emerald-950/70 border border-emerald-800 rounded-xl p-4">
            <div>
              <p className="text-[11px] text-emerald-200/75">Tổng điểm</p>
              <p className="mt-0.5 text-xl font-extrabold text-amber-300 tabular-nums">{score}</p>
            </div>
            <div>
              <p className="text-[11px] text-emerald-200/75">Số lượt</p>
              <p className="mt-0.5 text-xl font-extrabold text-white tabular-nums">{moves}</p>
            </div>
            <div>
              <p className="text-[11px] text-emerald-200/75">Độ chính xác</p>
              <p className="mt-0.5 text-xl font-extrabold text-emerald-300 tabular-nums">{accuracy}%</p>
            </div>
            <div>
              <p className="text-[11px] text-emerald-200/75">Combo cao nhất</p>
              <p className="mt-0.5 text-xl font-extrabold text-sky-300 tabular-nums">x{maxCombo}</p>
            </div>
          </div>

          <div className="mt-5 text-left bg-emerald-950/60 border border-emerald-800 rounded-xl p-3.5 max-h-48 overflow-y-auto space-y-1.5">
            <p className="text-[11px] font-bold text-emerald-200">Từ vừa ôn tập:</p>
            {roundItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 text-xs py-1 border-b border-emerald-900/60 last:border-none"
              >
                <span className="font-bold text-white">{item.en}</span>
                <span className="text-emerald-200/90 text-right">{item.vi}</span>
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => startGame(matchMode, pairSize)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-extrabold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Chơi ván mới
            </button>
            <button
              type="button"
              onClick={() => setGameState('TITLE_MENU')}
              className="w-full sm:w-auto px-5 py-3 text-sm font-semibold text-emerald-100 bg-emerald-950 hover:bg-emerald-900 border border-emerald-800 rounded-xl transition-colors"
            >
              Đổi chế độ
            </button>
          </div>
        </div>
      </section>
    );
  }

  const gridColsClass =
    cards.length <= 8
      ? 'grid-cols-2 sm:grid-cols-4'
      : 'grid-cols-3 sm:grid-cols-4';

  return (
    <section className="bg-[#0B3B24] text-white border border-emerald-900 rounded-2xl p-3.5 sm:p-6 shadow-lg space-y-4">
      {/* Top HUD */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-emerald-950/75 border border-emerald-800 rounded-xl px-3.5 py-2.5">
        <div className="flex items-center gap-3 text-xs font-bold">
          <span className="text-amber-300 tabular-nums">{score} đ</span>
          <span className="text-emerald-200/80 tabular-nums">
            Đã ghép: {matchedPairIds.length}/{roundItems.length}
          </span>
          {combo > 1 && (
            <span className="inline-flex items-center gap-0.5 text-orange-300 tabular-nums">
              <Flame className="w-3.5 h-3.5" />
              Combo x{combo}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-emerald-100">
          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
            <Clock className="w-3.5 h-3.5 text-emerald-300" />
            {formatDuration(elapsedSec)}
          </span>
          <span aria-hidden="true" className="text-emerald-700">·</span>
          <span className="font-mono tabular-nums">Lượt: {moves}</span>
          <button
            type="button"
            disabled={peekLeft <= 0 || peekUids.length > 0}
            onClick={handleBuboPeek}
            title="Bubo soi giúp 1 cặp thẻ chưa ghép"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 font-bold transition-colors"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Bubo soi ({peekLeft})</span>
          </button>
          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            title={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
            className="p-1.5 rounded-lg bg-emerald-900 hover:bg-emerald-800 text-emerald-100 transition-colors"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => startGame(matchMode, pairSize)}
            title="Chơi lại ván mới"
            className="p-1.5 rounded-lg bg-emerald-900 hover:bg-emerald-800 text-emerald-100 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Status feedback banner */}
      <div className="flex items-center justify-between gap-2 bg-emerald-950/60 border border-emerald-800/80 rounded-lg px-3 py-1.5 text-xs text-emerald-100">
        <span className="truncate">{statusMessage}</span>
        {lastMatchedItem && (
          <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {lastMatchedItem.ipa || lastMatchedItem.en}
          </span>
        )}
      </div>

      {/* Card Grid */}
      <div className={`grid ${gridColsClass} gap-2 sm:gap-3`}>
        {cards.map((card) => {
          const isMatched = matchedPairIds.includes(card.pairId);
          const isSelected = selectedUids.includes(card.uid);
          const isMismatch = mismatchUids.includes(card.uid);
          const isPeeked = peekUids.includes(card.uid);
          const showFront = matchMode === 'open' || isMatched || isSelected || isPeeked;

          return (
            <motion.button
              key={card.uid}
              type="button"
              disabled={isMatched}
              onClick={() => handleCardClick(card)}
              whileTap={!isMatched ? { scale: 0.96 } : undefined}
              animate={
                isMismatch
                  ? { x: [-4, 4, -3, 3, 0] }
                  : showFront
                  ? { rotateY: 0, scale: isPeeked ? 1.03 : 1 }
                  : { rotateY: 0, scale: 1 }
              }
              transition={{ duration: 0.22 }}
              className={`min-h-[104px] sm:min-h-[120px] p-2.5 rounded-xl border-2 flex flex-col items-center justify-center text-center transition-colors select-none ${
                isMatched
                  ? 'bg-emerald-900/45 border-emerald-500/40 text-emerald-200/70 opacity-65 cursor-default'
                  : isPeeked
                  ? 'bg-amber-50 border-amber-400 text-slate-900 shadow-lg ring-2 ring-amber-300'
                  : isMismatch
                  ? 'bg-rose-50 border-rose-500 text-rose-900 shadow-md'
                  : isSelected
                  ? 'bg-amber-50 border-amber-400 text-slate-900 shadow-md ring-2 ring-amber-300/60'
                  : showFront
                  ? 'bg-white border-emerald-200 text-slate-900 hover:border-amber-300 shadow-sm'
                  : 'bg-[#145338] border-emerald-600/80 text-emerald-100 hover:bg-[#196645] hover:border-emerald-400 shadow-sm'
              }`}
            >
              {!showFront ? (
                <div className="flex flex-col items-center justify-center gap-1.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-950/50 border border-emerald-500/40 flex items-center justify-center text-emerald-200 font-extrabold text-sm">
                    ?
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-200/80">Lật thẻ</span>
                </div>
              ) : card.kind === 'en' ? (
                <div className="w-full space-y-1">
                  <div className="text-[10px] font-bold tracking-wide text-[#0284C7]">
                    ENGLISH{card.item.pos ? ` · ${card.item.pos}` : ''}
                  </div>
                  <p className="text-sm sm:text-base font-extrabold leading-snug break-words [text-wrap:balance]">
                    {card.item.en}
                  </p>
                  {card.item.ipa && (
                    <p className="text-[11px] font-mono text-slate-500 truncate">
                      {card.item.ipa}
                    </p>
                  )}
                </div>
              ) : (
                <div className="w-full space-y-1">
                  {card.item.image && (
                    <img
                      src={card.item.image}
                      alt={card.item.vi}
                      className="w-11 h-11 sm:w-12 sm:h-12 object-contain mx-auto rounded-lg border border-slate-200 bg-white p-0.5"
                    />
                  )}
                  <div className="text-[10px] font-bold tracking-wide text-emerald-700">
                    TIẾNG VIỆT
                  </div>
                  <p className="text-xs sm:text-sm font-bold leading-snug break-words [text-wrap:balance]">
                    {card.item.vi}
                  </p>
                </div>
              )}
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}
