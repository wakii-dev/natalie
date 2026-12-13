import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  Delete,
  Flame,
  Lightbulb,
  Puzzle,
  RotateCcw,
  Shuffle,
  SkipForward,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { VocabItem } from '../data/flyersDecks';
import { recordVocabSignal } from '../utils/companion';
import {
  ASSISTANT_COACH_COMMAND_EVENT,
  AssistantCoachCommandDetail,
  emitLiveActivityEvent,
} from '../utils/petBridge';
import { speakEnglish } from '../utils/speech';
import { ExampleSentence } from './ExampleSentence';
import {
  playBlitzCorrectFx,
  playFlipCardFx,
  playMissLetterFx,
  playVictoryFx,
} from '../utils/soundFx';
import { pickSrsPrioritizedPool, recordSrsReview } from '../utils/vocabSrs';

interface WordScrambleGameProps {
  uid?: string;
  items: VocabItem[];
  deckTitle: string;
}

type GameState = 'TITLE_MENU' | 'PLAYING' | 'ROUND_SOLVED' | 'VICTORY';
type RoundCountOption = 5 | 8 | 12;

interface ScrambleTile {
  uid: string;
  text: string;
}

interface ScrambleChallenge {
  mode: 'letters' | 'words';
  targetTokens: string[];
  answerDisplay: string;
}

function shuffleList<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function scrambleNonIdentical(tokens: string[]): ScrambleTile[] {
  const tiles = tokens.map((text, idx) => ({ uid: `${idx}-${text}`, text }));
  if (tiles.length <= 1) return tiles;

  let shuffled = shuffleList(tiles);
  let attempts = 0;
  while (
    attempts < 8 &&
    shuffled.every((t, idx) => t.text.toLowerCase() === tokens[idx].toLowerCase())
  ) {
    shuffled = shuffleList(tiles);
    attempts += 1;
  }
  return shuffled;
}

function buildScrambleChallenge(rawEn: string): ScrambleChallenge {
  const primary = rawEn.split('/')[0].replace(/\.\.\./g, '').replace(/\s+/g, ' ').trim();
  const clean = primary || rawEn.trim();
  const wordTokens = clean.split(' ').filter(Boolean);

  // Use letter scramble for single words or short 2-word phrases; word-order scramble for longer phrases/sentences
  const lettersOnly = clean.replace(/[^a-zA-Z]/g, '');
  if (wordTokens.length <= 2 && lettersOnly.length > 0 && lettersOnly.length <= 14) {
    const targetLetters = lettersOnly.split('');
    return {
      mode: 'letters',
      targetTokens: targetLetters,
      answerDisplay: clean,
    };
  }

  return {
    mode: 'words',
    targetTokens: wordTokens,
    answerDisplay: clean,
  };
}

export function WordScrambleGame({ uid, items, deckTitle }: WordScrambleGameProps) {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [roundOption, setRoundOption] = useState<RoundCountOption>(8);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  const [roundItems, setRoundItems] = useState<VocabItem[]>([]);
  const [roundIndex, setRoundIndex] = useState<number>(0);

  const [trayTiles, setTrayTiles] = useState<ScrambleTile[]>([]);
  const [placedTileUids, setPlacedTileUids] = useState<(string | null)[]>([]);
  const [lockedIndices, setLockedIndices] = useState<number[]>([]);
  const [wrongShake, setWrongShake] = useState<boolean>(false);
  const [hadMistakeThisRound, setHadMistakeThisRound] = useState<boolean>(false);
  const [buboAssistLeft, setBuboAssistLeft] = useState<number>(1);

  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [maxStreak, setMaxStreak] = useState<number>(0);
  const [cleanSolves, setCleanSolves] = useState<number>(0);
  const [solvedTotal, setSolvedTotal] = useState<number>(0);
  const [statusBanner, setStatusBanner] = useState<string>('');

  const usablePool = useMemo(
    () =>
      items.filter((item) => {
        const ch = buildScrambleChallenge(item.en);
        return ch.targetTokens.length >= 2;
      }),
    [items]
  );

  const currentItem = roundItems[roundIndex] ?? null;
  const challenge = useMemo(
    () => (currentItem ? buildScrambleChallenge(currentItem.en) : null),
    [currentItem]
  );

  useEffect(() => {
    if (gameState !== 'TITLE_MENU') return;
    emitLiveActivityEvent({
      activityKind: 'scramble',
      title: 'Xếp Chữ Thần Tốc',
      phase: 'menu',
      outcome: 'info',
      emote: 'wave',
      progressLabel: deckTitle,
      message: 'Chọn số câu rồi cùng mình xếp chữ thần tốc nhé!',
    });
  }, [gameState, deckTitle]);

  const setupRound = (list: VocabItem[], idx: number, hasBuboAssist = buboAssistLeft > 0) => {
    const item = list[idx];
    if (!item) return;
    const ch = buildScrambleChallenge(item.en);
    const scrambled = scrambleNonIdentical(ch.targetTokens);

    setRoundIndex(idx);
    setTrayTiles(scrambled);
    setPlacedTileUids(Array(ch.targetTokens.length).fill(null));
    setLockedIndices([]);
    setWrongShake(false);
    setHadMistakeThisRound(false);
    setStatusBanner(
      ch.mode === 'letters'
        ? 'Chạm hoặc gõ các chữ cái theo đúng thứ tự.'
        : 'Sắp xếp các từ theo đúng thứ tự câu/cụm từ.'
    );
    emitLiveActivityEvent({
      activityKind: 'scramble',
      title: 'Xếp Chữ Thần Tốc',
      phase: 'playing',
      outcome: 'info',
      emote: idx === 0 ? 'wave' : 'think',
      jumpSpin: idx === 0,
      word: { en: item.en, vi: item.vi, example: item.example },
      progressLabel: `Câu ${idx + 1}/${list.length}`,
      assistKind: 'reveal-tile',
      assistLabel: hasBuboAssist ? 'Bubo xếp giúp 1 ô' : 'Đã dùng trợ giúp',
      assistReady: hasBuboAssist,
      message:
        idx === 0
          ? `Bắt đầu! Xếp tiếng Anh cho nghĩa "${item.vi}" nào!`
          : `Câu ${idx + 1}: Ghép từ cho nghĩa "${item.vi}" nhé!`,
    });
  };

  const startGame = (count: RoundCountOption = roundOption) => {
    const rawPool = usablePool.length > 0 ? usablePool : items;
    const targetLen = Math.min(count, rawPool.length);
    const chosen = pickSrsPrioritizedPool(uid, rawPool, targetLen);

    setRoundOption(count);
    setRoundItems(chosen);
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setCleanSolves(0);
    setSolvedTotal(0);
    setBuboAssistLeft(1);
    setGameState('PLAYING');
    setupRound(chosen, 0, true);
  };

  const evaluatePlacement = (
    nextPlaced: (string | null)[],
    tiles: ScrambleTile[],
    ch: ScrambleChallenge,
    item: VocabItem,
    mistakeFlag: boolean
  ) => {
    if (nextPlaced.some((uid) => uid === null)) return;

    const assembled = nextPlaced
      .map((uid) => tiles.find((t) => t.uid === uid)?.text ?? '')
      .join(ch.mode === 'letters' ? '' : ' ')
      .toLowerCase();
    const expected = ch.targetTokens
      .join(ch.mode === 'letters' ? '' : ' ')
      .toLowerCase();

    if (assembled === expected) {
      const nextStreak = streak + 1;
      const bonus = mistakeFlag ? 0 : 40;
      const gained = 100 + (nextStreak - 1) * 20 + bonus;
      const nextScore = score + gained;

      recordVocabSignal(uid, item, !mistakeFlag, 'typing');
      recordSrsReview(uid, item, mistakeFlag ? 3 : 5);

      setStreak(nextStreak);
      setMaxStreak((prev) => Math.max(prev, nextStreak));
      setScore(nextScore);
      setSolvedTotal((prev) => prev + 1);
      if (!mistakeFlag) setCleanSolves((prev) => prev + 1);

      setStatusBanner(
        mistakeFlag
          ? `Chính xác! (+${gained} điểm)`
          : `Hoàn hảo ngay lần đầu! (+${gained} điểm)`
      );
      if (soundEnabled) {
        playBlitzCorrectFx(nextStreak >= 3 ? 2 : 1);
        speakEnglish(item.en);
      }
      setGameState('ROUND_SOLVED');
      emitLiveActivityEvent({
        activityKind: 'scramble',
        title: 'Xếp Chữ Thần Tốc',
        phase: 'round_end',
        outcome: nextStreak >= 3 ? 'combo' : 'great',
        emote: nextStreak >= 3 ? 'dance' : 'celebrate',
        jumpSpin: true,
        word: { en: item.en, vi: item.vi, example: item.example },
        score: nextScore,
        combo: nextStreak,
        progressLabel: `Câu ${roundIndex + 1}/${roundItems.length} · ${nextScore}đ`,
        moodDelta: nextStreak >= 3 ? 6 : 4,
        message: mistakeFlag
          ? `Đúng rồi! "${item.en}" (+${gained}đ)`
          : `Siêu đỉnh! Giải "${item.en}" chuẩn ngay lần đầu!`,
      });
    } else {
      setHadMistakeThisRound(true);
      setStreak(0);
      setWrongShake(true);
      setStatusBanner('Thứ tự chưa đúng! Hãy bấm vào ô chữ để đổi lại vị trí.');
      if (soundEnabled) playMissLetterFx();
      emitLiveActivityEvent({
        activityKind: 'scramble',
        title: 'Xếp Chữ Thần Tốc',
        phase: 'playing',
        outcome: 'miss',
        emote: 'shake_head',
        word: { en: item.en, vi: item.vi, example: item.example },
        score,
        combo: 0,
        progressLabel: `Câu ${roundIndex + 1}/${roundItems.length}`,
        moodDelta: -2,
        message: 'Thứ tự chưa đúng rồi, bấm vào ô để sắp lại vị trí chữ nhé!',
      });
      window.setTimeout(() => setWrongShake(false), 360);
    }
  };

  const handlePickTile = (tile: ScrambleTile) => {
    if (gameState !== 'PLAYING' || !challenge || !currentItem) return;
    if (placedTileUids.includes(tile.uid)) return;

    const nextEmptyIdx = placedTileUids.findIndex((uid) => uid === null);
    if (nextEmptyIdx === -1) return;

    if (soundEnabled) playFlipCardFx();
    const nextPlaced = [...placedTileUids];
    nextPlaced[nextEmptyIdx] = tile.uid;
    setPlacedTileUids(nextPlaced);
    if (nextPlaced.some((uid) => uid === null)) {
      emitLiveActivityEvent({
        activityKind: 'scramble',
        title: 'Xếp Chữ Thần Tốc',
        phase: 'playing',
        outcome: 'info',
        emote: 'nod',
        silentSpeech: true,
        word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
        score,
        combo: streak,
        progressLabel: `Câu ${roundIndex + 1}/${roundItems.length}`,
      });
    }
    evaluatePlacement(nextPlaced, trayTiles, challenge, currentItem, hadMistakeThisRound);
  };

  const handleRemoveSlot = (slotIdx: number) => {
    if (gameState !== 'PLAYING') return;
    if (lockedIndices.includes(slotIdx)) return;
    if (placedTileUids[slotIdx] === null) return;

    const nextPlaced = [...placedTileUids];
    nextPlaced[slotIdx] = null;
    setPlacedTileUids(nextPlaced);
  };

  const handleClearUnlocked = () => {
    if (gameState !== 'PLAYING') return;
    setPlacedTileUids((prev) =>
      prev.map((uid, idx) => (lockedIndices.includes(idx) ? uid : null))
    );
  };

  const handleReshuffleTray = () => {
    if (gameState !== 'PLAYING') return;
    setTrayTiles((prev) => shuffleList(prev));
  };

  const handleHintOneSlot = useCallback((freeByBubo = false) => {
    if (gameState !== 'PLAYING' || !challenge || !currentItem) return;
    if (freeByBubo && buboAssistLeft <= 0) return;

    const targetIdx = challenge.targetTokens.findIndex((expectedText, idx) => {
      const uidVal = placedTileUids[idx];
      const currentTile = trayTiles.find((t) => t.uid === uidVal);
      return !currentTile || currentTile.text.toLowerCase() !== expectedText.toLowerCase();
    });
    if (targetIdx === -1) return;

    const expectedText = challenge.targetTokens[targetIdx];
    const matchingTile = trayTiles.find((t) => {
      if (t.text.toLowerCase() !== expectedText.toLowerCase()) return false;
      const existingSlot = placedTileUids.indexOf(t.uid);
      return existingSlot === -1 || !lockedIndices.includes(existingSlot);
    });
    if (!matchingTile) return;

    const nextPlaced = [...placedTileUids];
    const prevSlot = nextPlaced.indexOf(matchingTile.uid);
    if (prevSlot !== -1) {
      nextPlaced[prevSlot] = null;
    }
    nextPlaced[targetIdx] = matchingTile.uid;

    if (freeByBubo) {
      setBuboAssistLeft((prev) => Math.max(0, prev - 1));
      setStatusBanner(`Bubo vừa xếp giúp ô số ${targetIdx + 1} miễn phí!`);
    } else {
      setScore((prev) => Math.max(0, prev - 25));
      setHadMistakeThisRound(true);
    }
    setLockedIndices((prev) => (prev.includes(targetIdx) ? prev : [...prev, targetIdx]));
    setPlacedTileUids(nextPlaced);
    if (soundEnabled) playFlipCardFx();

    evaluatePlacement(
      nextPlaced,
      trayTiles,
      challenge,
      currentItem,
      freeByBubo ? hadMistakeThisRound : true
    );
  }, [
    gameState,
    challenge,
    currentItem,
    buboAssistLeft,
    placedTileUids,
    trayTiles,
    lockedIndices,
    soundEnabled,
    hadMistakeThisRound,
  ]);

  useEffect(() => {
    const onCoachCmd = (ev: Event) => {
      const detail = (ev as CustomEvent<AssistantCoachCommandDetail>).detail;
      if (!detail) return;
      if (gameState === 'PLAYING' && (detail.command === 'powerup' || detail.command === 'hint')) {
        if (buboAssistLeft > 0) handleHintOneSlot(true);
        else handleHintOneSlot(false);
      } else if (gameState === 'PLAYING' && detail.command === 'speak-slow' && currentItem) {
        speakEnglish(currentItem.en, 0.7);
      } else if (gameState === 'ROUND_SOLVED' && detail.command === 'next') {
        handleNextRound();
      }
    };
    window.addEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCmd);
    return () => window.removeEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCmd);
  });

  const handleSkipRound = () => {
    if (gameState !== 'PLAYING' || !challenge || !currentItem) return;
    setStreak(0);
    setHadMistakeThisRound(true);
    recordVocabSignal(uid, currentItem, false, 'typing');
    recordSrsReview(uid, currentItem, 1);
    const taken = new Set<string>();
    const orderedUids = challenge.targetTokens.map((token) => {
      const expected = token.toLowerCase();
      const match = trayTiles.find(
        (t) => !taken.has(t.uid) && t.text.toLowerCase() === expected
      );
      if (match) taken.add(match.uid);
      return match?.uid ?? null;
    });
    setPlacedTileUids(orderedUids);
    setStatusBanner(`Đáp án đúng là: ${challenge.answerDisplay}`);
    if (soundEnabled) speakEnglish(currentItem.en);
    setGameState('ROUND_SOLVED');
    emitLiveActivityEvent({
      activityKind: 'scramble',
      title: 'Xếp Chữ Thần Tốc',
      phase: 'round_end',
      outcome: 'miss',
      emote: 'think',
      word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
      score,
      combo: 0,
      progressLabel: `Đã xem đáp án · Câu ${roundIndex + 1}/${roundItems.length}`,
      message: `Đáp án là "${challenge.answerDisplay}". Sang câu sau nhé!`,
    });
  };

  const handleNextRound = () => {
    if (roundIndex + 1 >= roundItems.length) {
      if (soundEnabled) playVictoryFx();
      setGameState('VICTORY');
      emitLiveActivityEvent({
        activityKind: 'scramble',
        title: 'Xếp Chữ Thần Tốc',
        phase: 'win',
        outcome: 'great',
        emote: 'dance',
        jumpSpin: true,
        score,
        combo: maxStreak,
        progressLabel: `${roundItems.length}/${roundItems.length} từ · ${score}đ`,
        moodDelta: 14,
        satietyDelta: 6,
        xpReward: {
          amount: 15,
          taskId: `game-scramble-${new Date().toISOString().slice(0, 10)}`,
        },
        careReward: {
          treats: 1,
          pats: 1,
          dances: 1,
          caption: 'Hoàn thành Xếp Chữ Thần Tốc! +1 Cho ăn, +1 Xoa đầu, +1 Nhảy!',
        },
        message: `Hoàn thành Xếp Chữ! Cậu giải xong ${roundItems.length} từ với ${score} điểm!`,
      });
      return;
    }
    setGameState('PLAYING');
    setupRound(roundItems, roundIndex + 1, buboAssistLeft > 0);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (gameState === 'ROUND_SOLVED' && e.key === 'Enter') {
        e.preventDefault();
        handleNextRound();
        return;
      }

      if (gameState !== 'PLAYING' || !challenge) return;

      if (e.key === 'Backspace') {
        e.preventDefault();
        for (let i = placedTileUids.length - 1; i >= 0; i -= 1) {
          if (placedTileUids[i] !== null && !lockedIndices.includes(i)) {
            handleRemoveSlot(i);
            break;
          }
        }
        return;
      }

      if (
        challenge.mode === 'letters' &&
        /^[a-z]$/i.test(e.key) &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        const keyLower = e.key.toLowerCase();
        const availableTile = trayTiles.find(
          (t) => t.text.toLowerCase() === keyLower && !placedTileUids.includes(t.uid)
        );
        if (availableTile) {
          e.preventDefault();
          handlePickTile(availableTile);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (usablePool.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <p className="text-sm text-slate-600">
          Bộ từ vựng chưa đủ dữ liệu chữ cái để chơi Xếp Chữ Thần Tốc.
        </p>
      </div>
    );
  }

  if (gameState === 'TITLE_MENU') {
    return (
      <section className="bg-[#2E1065] text-white border border-purple-900 rounded-2xl p-5 sm:p-8 shadow-lg">
        <div className="max-w-xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-purple-400/15 border border-purple-400/30 text-purple-200 text-xs font-bold">
            <Puzzle className="w-4 h-4 text-amber-300" />
            Game 05 · Sắp Xếp Chữ & Cụm Từ
          </div>

          <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight">
            Xếp Chữ Thần Tốc
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-purple-100/85 leading-relaxed">
            Các chữ cái (hoặc cụm từ) đã bị xáo trộn! Dựa vào nghĩa tiếng Việt và phiên âm IPA để ghép lại thành từ Tiếng Anh hoàn chỉnh.
          </p>

          <div className="mt-5">
            <p className="text-xs font-semibold text-purple-200/80 mb-2">Chọn số câu chơi</p>
            <div className="grid grid-cols-3 gap-2">
              {([5, 8, 12] as RoundCountOption[]).map((count) => {
                const effective = Math.min(count, usablePool.length);
                const active = roundOption === count;
                return (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setRoundOption(count)}
                    className={`p-2.5 sm:p-3 rounded-xl border text-center transition-colors ${
                      active
                        ? 'bg-amber-400 border-amber-300 text-slate-950'
                        : 'bg-purple-950/70 border-purple-800 text-purple-100 hover:bg-purple-900/70'
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-extrabold tabular-nums">
                      {effective} từ
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => startGame(roundOption)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 text-sm font-extrabold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors"
            >
              <Puzzle className="w-4 h-4" />
              Bắt đầu xếp chữ
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-purple-100 bg-purple-950/80 hover:bg-purple-900 rounded-xl border border-purple-800 transition-colors"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-purple-300" />
              ) : (
                <VolumeX className="w-4 h-4 text-purple-300" />
              )}
              {soundEnabled ? 'Âm thanh: Bật' : 'Âm thanh: Tắt'}
            </button>
          </div>
          <p className="mt-3 text-[11px] text-purple-200/75">Bộ từ: {deckTitle}</p>
        </div>
      </section>
    );
  }

  if (gameState === 'VICTORY') {
    return (
      <section className="bg-[#2E1065] text-white border border-purple-900 rounded-2xl p-5 sm:p-8 shadow-lg">
        <div className="max-w-lg mx-auto text-center">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-400/20 border border-amber-300/40 text-amber-300 flex items-center justify-center">
            <Trophy className="w-8 h-8" />
          </div>

          <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold">
            Hoàn thành thử thách xếp chữ!
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-purple-100/85">
            Bạn đã giải xong {roundItems.length} từ trong bộ {deckTitle}.
          </p>

          <div className="mt-6 grid grid-cols-3 gap-2.5 bg-purple-950/75 border border-purple-800 rounded-xl p-4">
            <div>
              <p className="text-[11px] text-purple-200/75">Tổng điểm</p>
              <p className="mt-0.5 text-xl font-extrabold text-amber-300 tabular-nums">{score}</p>
            </div>
            <div>
              <p className="text-[11px] text-purple-200/75">Đúng ngay lần đầu</p>
              <p className="mt-0.5 text-xl font-extrabold text-emerald-300 tabular-nums">
                {cleanSolves}/{solvedTotal}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-purple-200/75">Chuỗi cao nhất</p>
              <p className="mt-0.5 text-xl font-extrabold text-sky-300 tabular-nums">
                x{maxStreak}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => startGame(roundOption)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-extrabold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Chơi lại
            </button>
            <button
              type="button"
              onClick={() => setGameState('TITLE_MENU')}
              className="w-full sm:w-auto px-5 py-3 text-sm font-semibold text-purple-100 bg-purple-950 hover:bg-purple-900 border border-purple-800 rounded-xl transition-colors"
            >
              Đổi số câu
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-[#2E1065] text-white border border-purple-900 rounded-2xl p-3.5 sm:p-6 shadow-lg space-y-4">
      {/* Top HUD */}
      <div className="bg-purple-950/80 border border-purple-800 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs font-bold">
          <span className="text-amber-300 text-sm sm:text-base tabular-nums">{score} đ</span>
          <span className="text-purple-200/80 tabular-nums">
            Câu {roundIndex + 1}/{roundItems.length}
          </span>
          {streak > 0 && (
            <span className="inline-flex items-center gap-0.5 text-orange-300 tabular-nums">
              <Flame className="w-3.5 h-3.5" />x{streak}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            title={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
            className="p-1.5 rounded-lg bg-purple-900 hover:bg-purple-800 text-purple-100 transition-colors"
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => startGame(roundOption)}
            title="Chơi lại"
            className="p-1.5 rounded-lg bg-purple-900 hover:bg-purple-800 text-purple-100 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Status banner */}
      <div className="text-center text-xs font-medium text-purple-100 bg-purple-950/60 border border-purple-800/80 rounded-lg px-3 py-1.5">
        {statusBanner}
      </div>

      {/* Clue Card */}
      {currentItem && (
        <div className="bg-white text-slate-900 rounded-xl p-4 sm:p-5 text-center space-y-2">
          {currentItem.image && (
            <img
              src={currentItem.image}
              alt={currentItem.vi}
              className="w-24 h-24 sm:w-28 sm:h-28 object-contain rounded-xl border border-slate-200 bg-white p-1.5 mx-auto"
            />
          )}

          <div className="flex items-center justify-center gap-2 flex-wrap text-xs text-slate-500">
            <span>
              {challenge?.mode === 'letters' ? 'Ghép chữ cái thành từ' : 'Sắp xếp thứ tự cụm từ'}
            </span>
            {currentItem.pos && (
              <>
                <span aria-hidden="true">·</span>
                <span>{currentItem.pos}</span>
              </>
            )}
            {currentItem.ipa && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-semibold text-[#0284C7]">{currentItem.ipa}</span>
              </>
            )}
          </div>

          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 [text-wrap:balance]">
            {currentItem.vi}
          </h2>

          <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => speakEnglish(currentItem.en)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5 text-[#0284C7]" />
              Nghe từ
            </button>

            {gameState === 'PLAYING' && (
              <>
                <button
                  type="button"
                  onClick={() => handleHintOneSlot(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-amber-800 bg-amber-100 hover:bg-amber-200 rounded-lg transition-colors"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  Gợi ý 1 ô (-25đ)
                </button>
                <button
                  type="button"
                  disabled={buboAssistLeft <= 0}
                  onClick={() => handleHintOneSlot(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-slate-950 bg-amber-300 hover:bg-amber-200 disabled:opacity-45 rounded-lg transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Bubo xếp giúp ({buboAssistLeft})
                </button>
                <button
                  type="button"
                  onClick={handleReshuffleTray}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Xáo lại
                </button>
                <button
                  type="button"
                  onClick={handleClearUnlocked}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  <Delete className="w-3.5 h-3.5" />
                  Xóa hết
                </button>
                <button
                  type="button"
                  onClick={handleSkipRound}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-500 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Bỏ qua
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Target Answer Slots */}
      {challenge && (
        <motion.div
          animate={wrongShake ? { x: [-5, 5, -4, 4, 0] } : { x: 0 }}
          transition={{ duration: 0.25 }}
          className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 py-1"
        >
          {placedTileUids.map((uid, idx) => {
            const tile = trayTiles.find((t) => t.uid === uid);
            const isLocked = lockedIndices.includes(idx);
            const isSolved = gameState === 'ROUND_SOLVED';

            return (
              <button
                key={idx}
                type="button"
                disabled={!tile || isLocked || isSolved}
                onClick={() => handleRemoveSlot(idx)}
                className={`${
                  challenge.mode === 'letters'
                    ? 'w-9 h-11 sm:w-11 sm:h-12 text-lg sm:text-xl font-mono'
                    : 'min-h-[44px] px-3 py-2 text-sm sm:text-base font-sans'
                } rounded-xl border-2 font-extrabold flex items-center justify-center transition-colors ${
                  isSolved
                    ? 'bg-emerald-500/25 border-emerald-400 text-white'
                    : isLocked
                    ? 'bg-amber-400/20 border-amber-300 text-amber-200'
                    : tile
                    ? 'bg-white border-purple-300 text-slate-900 hover:bg-rose-50 hover:border-rose-400'
                    : 'bg-purple-950/70 border-purple-700 text-purple-400/50'
                }`}
              >
                {tile ? tile.text : challenge.mode === 'letters' ? '_' : `Ô ${idx + 1}`}
              </button>
            );
          })}
        </motion.div>
      )}

      {/* Scrambled Tile Tray OR Solved Summary */}
      {gameState === 'PLAYING' && challenge ? (
        <div className="bg-purple-950/55 border border-purple-800/80 rounded-xl p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {trayTiles.map((tile) => {
              const used = placedTileUids.includes(tile.uid);
              return (
                <button
                  key={tile.uid}
                  type="button"
                  disabled={used}
                  onClick={() => handlePickTile(tile)}
                  className={`${
                    challenge.mode === 'letters'
                      ? 'w-10 h-11 sm:w-12 sm:h-12 text-lg sm:text-xl font-mono'
                      : 'min-h-[44px] px-3.5 py-2 text-sm sm:text-base font-sans'
                  } rounded-xl border-2 font-extrabold transition-all select-none ${
                    used
                      ? 'bg-purple-950/40 border-purple-900 text-purple-500/30 opacity-30 cursor-default'
                      : 'bg-amber-400 border-amber-200 text-slate-950 hover:bg-amber-300 active:scale-95 shadow-sm'
                  }`}
                >
                  {tile.text}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        currentItem && (
          <div className="rounded-xl p-4 border bg-emerald-950/75 border-emerald-500/50 text-emerald-50">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                  Đáp án: {currentItem.en}
                </p>
                <div className="mt-1 text-slate-100">
                  <ExampleSentence item={currentItem} className="text-slate-100" />
                </div>
              </div>

              <button
                type="button"
                onClick={handleNextRound}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                {roundIndex + 1 >= roundItems.length ? 'Xem kết quả' : 'Câu tiếp theo'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )
      )}
    </section>
  );
}
