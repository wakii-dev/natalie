import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Flame,
  Heart,
  HelpCircle,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Swords,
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
  playAttackBossFx,
  playBossHitPlayerFx,
  playHitLetterFx,
  playMissLetterFx,
  playVictoryFx,
} from '../utils/soundFx';
import { pickSrsPrioritizedPool, recordSrsReview } from '../utils/vocabSrs';

interface WordBossGameProps {
  uid?: string;
  items: VocabItem[];
  deckTitle: string;
}

type GameState = 'TITLE_MENU' | 'PLAYING' | 'ROUND_RESULT' | 'VICTORY' | 'GAME_OVER';
type Difficulty = 'easy' | 'medium' | 'hard';

const DIFFICULTY_CONFIG: Record<
  Difficulty,
  { label: string; rounds: number; bossHp: number; maxShields: number; bossName: string }
> = {
  easy: {
    label: 'Dễ',
    rounds: 5,
    bossHp: 5,
    maxShields: 6,
    bossName: 'Goblin Từ Vựng',
  },
  medium: {
    label: 'Trung bình',
    rounds: 8,
    bossHp: 9,
    maxShields: 5,
    bossName: 'Hiệp Sĩ Bóng Đêm',
  },
  hard: {
    label: 'Thử thách',
    rounds: 12,
    bossHp: 14,
    maxShields: 4,
    bossName: 'Rồng Chính Tả',
  },
};

const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
];

const MAX_PLAYER_HEARTS = 3;

function shuffleList<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getPuzzleTarget(en: string): string {
  const primary = en.split('/')[0].replace(/\.\.\./g, '').replace(/\s+/g, ' ').trim();
  return primary || en.trim();
}

function isAsciiLetter(char: string): boolean {
  return /^[a-z]$/i.test(char);
}

function maskTargetInSentence(sentence: string, target: string): string {
  const clean = target.trim();
  if (!clean) return sentence;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return sentence.replace(new RegExp(escaped, 'gi'), '_____');
}

export function WordBossGame({ uid, items, deckTitle }: WordBossGameProps) {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  const [roundItems, setRoundItems] = useState<VocabItem[]>([]);
  const [roundIndex, setRoundIndex] = useState<number>(0);

  const [bossHp, setBossHp] = useState<number>(9);
  const [bossMaxHp, setBossMaxHp] = useState<number>(9);
  const [playerHearts, setPlayerHearts] = useState<number>(MAX_PLAYER_HEARTS);
  const [shields, setShields] = useState<number>(5);

  const [guessedLetters, setGuessedLetters] = useState<string[]>([]);
  const [showExampleHint, setShowExampleHint] = useState<boolean>(false);
  const [usedLetterHint, setUsedLetterHint] = useState<boolean>(false);
  const [buboAssistLeft, setBuboAssistLeft] = useState<number>(1);
  const [bossHitPulse, setBossHitPulse] = useState<number>(0);

  const [score, setScore] = useState<number>(0);
  const [combo, setCombo] = useState<number>(0);
  const [maxCombo, setMaxCombo] = useState<number>(0);
  const [solvedCount, setSolvedCount] = useState<number>(0);
  const [failedCount, setFailedCount] = useState<number>(0);

  const [battleBanner, setBattleBanner] = useState<string>('');
  const [roundOutcome, setRoundOutcome] = useState<{
    won: boolean;
    damage: number;
    isCrit: boolean;
    targetWord: string;
  } | null>(null);

  const config = DIFFICULTY_CONFIG[difficulty];
  const currentItem = roundItems[roundIndex] ?? null;

  const targetWord = useMemo(
    () => (currentItem ? getPuzzleTarget(currentItem.en) : ''),
    [currentItem]
  );

  const requiredLetters = useMemo(() => {
    const set = new Set<string>();
    for (const ch of targetWord.toUpperCase()) {
      if (isAsciiLetter(ch)) set.add(ch);
    }
    return set;
  }, [targetWord]);

  useEffect(() => {
    if (gameState !== 'TITLE_MENU') return;
    emitLiveActivityEvent({
      activityKind: 'boss',
      title: 'Đấu Boss Đoán Chữ',
      phase: 'menu',
      outcome: 'info',
      emote: 'wave',
      progressLabel: deckTitle,
      message: 'Chọn độ khó rồi cùng mình giải mã từ vựng hạ gục Boss nha!',
    });
  }, [gameState, deckTitle]);

  const startGame = (selectedDifficulty: Difficulty = difficulty) => {
    const cfg = DIFFICULTY_CONFIG[selectedDifficulty];
    const guessablePool = items.filter((item) => /[a-z]/i.test(getPuzzleTarget(item.en)));
    const rawPool = guessablePool.length > 0 ? guessablePool : items;
    const pool = pickSrsPrioritizedPool(uid, rawPool, Math.min(cfg.rounds, rawPool.length));
    const chosen: VocabItem[] = [];
    while (chosen.length < Math.min(cfg.rounds, pool.length)) {
      chosen.push(pool[chosen.length]);
    }
    while (chosen.length < cfg.rounds && pool.length > 0) {
      chosen.push(pool[chosen.length % pool.length]);
    }

    const totalHp = Math.min(cfg.bossHp, Math.max(chosen.length, 1));

    setDifficulty(selectedDifficulty);
    setRoundItems(chosen);
    setRoundIndex(0);
    setBossHp(totalHp);
    setBossMaxHp(totalHp);
    setPlayerHearts(MAX_PLAYER_HEARTS);
    setShields(cfg.maxShields);
    setGuessedLetters([]);
    setShowExampleHint(false);
    setUsedLetterHint(false);
    setBuboAssistLeft(1);
    setBossHitPulse(0);
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setSolvedCount(0);
    setFailedCount(0);
    setBattleBanner(`${cfg.bossName} xuất hiện! Đoán từ để tấn công.`);
    setRoundOutcome(null);
    setGameState('PLAYING');
    const firstItem = chosen[0];
    emitLiveActivityEvent({
      activityKind: 'boss',
      title: 'Đấu Boss Đoán Chữ',
      phase: 'playing',
      outcome: 'info',
      emote: 'wave',
      jumpSpin: true,
      word: firstItem ? { en: firstItem.en, vi: firstItem.vi, example: firstItem.example } : null,
      score: 0,
      combo: 0,
      progressLabel: `Boss ${totalHp}/${totalHp} HP · ${MAX_PLAYER_HEARTS} tim`,
      assistKind: 'boss-assist',
      assistLabel: 'Bubo mở chữ + hồi khiên',
      assistReady: true,
      message: firstItem
        ? `${cfg.bossName} xuất hiện! Nghĩa là "${firstItem.vi}", đoán chữ đi cậu!`
        : `${cfg.bossName} xuất hiện rồi! Cố lên cậu ơi!`,
    });
  };

  const handleGuessLetter = (rawLetter: string) => {
    if (gameState !== 'PLAYING' || !currentItem) return;
    const letter = rawLetter.toUpperCase();
    if (!isAsciiLetter(letter) || guessedLetters.includes(letter)) return;

    const nextGuessed = [...guessedLetters, letter];
    setGuessedLetters(nextGuessed);

    const isHit = requiredLetters.has(letter);

    if (isHit) {
      if (soundEnabled) playHitLetterFx();
      const allSolved = Array.from(requiredLetters).every((req) =>
        nextGuessed.includes(req)
      );

      if (allSolved) {
        const mistakesInRound = nextGuessed.filter((l) => !requiredLetters.has(l)).length;
        const isCrit = mistakesInRound === 0 && !usedLetterHint;
        const damage = isCrit ? 2 : 1;
        const nextBossHp = Math.max(0, bossHp - damage);
        const nextCombo = combo + 1;
        const earned = (100 + nextCombo * 25 + (isCrit ? 50 : 0));

        recordVocabSignal(uid, currentItem, true, 'typing');
        recordSrsReview(uid, currentItem, isCrit ? 5 : 4);

        setBossHp(nextBossHp);
        setBossHitPulse((prev) => prev + 1);
        setCombo(nextCombo);
        setMaxCombo((prev) => Math.max(prev, nextCombo));
        setScore((prev) => prev + earned);
        setSolvedCount((prev) => prev + 1);
        setRoundOutcome({
          won: true,
          damage,
          isCrit,
          targetWord,
        });
        setBattleBanner(
          isCrit
            ? `Đòn CHÍ MẠNG! Gây -${damage} HP lên Boss (+${earned} điểm)`
            : `Chính xác! Tấn công Boss -${damage} HP (+${earned} điểm)`
        );

        speakEnglish(currentItem.en);

        if (nextBossHp <= 0) {
          if (soundEnabled) playVictoryFx();
          setGameState('VICTORY');
          emitLiveActivityEvent({
            activityKind: 'boss',
            title: 'Đấu Boss Đoán Chữ',
            phase: 'win',
            outcome: 'great',
            emote: 'dance',
            jumpSpin: true,
            word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
            score: score + earned,
            combo: nextCombo,
            progressLabel: `Hạ ${config.bossName} · ${score + earned}đ`,
            moodDelta: 15,
            satietyDelta: 6,
            xpReward: {
              amount: 20,
              taskId: `game-boss-${new Date().toISOString().slice(0, 10)}`,
            },
            careReward: {
              treats: 1,
              pats: 2,
              dances: 1,
              caption: `Hạ gục ${config.bossName}! +1 Cho ăn, +2 Xoa đầu, +1 Nhảy!`,
            },
            message: `Chiến thắng! Cậu đã hạ gục ${config.bossName} với ${score + earned} điểm!`,
          });
        } else {
          if (soundEnabled) playAttackBossFx(isCrit);
          setGameState('ROUND_RESULT');
          emitLiveActivityEvent({
            activityKind: 'boss',
            title: 'Đấu Boss Đoán Chữ',
            phase: 'round_end',
            outcome: isCrit ? 'combo' : 'great',
            emote: isCrit ? 'dance' : 'celebrate',
            jumpSpin: true,
            word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
            score: score + earned,
            combo: nextCombo,
            progressLabel: `Boss ${nextBossHp}/${bossMaxHp} HP`,
            moodDelta: isCrit ? 7 : 4,
            message: isCrit
              ? `Đòn CHÍ MẠNG -2 HP! Giải "${currentItem.en}" quá xuất sắc!`
              : `Chuẩn! Tung đòn -${damage} HP lên Boss với từ "${currentItem.en}"!`,
          });
        }
      } else {
        const nextScore = score + 15;
        setScore(nextScore);
        setBattleBanner(`Mở khóa chữ "${letter}"! Tiếp tục nào.`);
        emitLiveActivityEvent({
          activityKind: 'boss',
          title: 'Đấu Boss Đoán Chữ',
          phase: 'playing',
          outcome: 'good',
          emote: 'happy',
          word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
          score: nextScore,
          combo,
          progressLabel: `Boss ${bossHp}/${bossMaxHp} HP · ${shields} khiên`,
          assistKind: 'boss-assist',
          assistLabel: buboAssistLeft > 0 ? 'Bubo mở chữ + hồi khiên' : 'Đã dùng Bubo trợ chiến',
          assistReady: buboAssistLeft > 0,
          message: `Đúng chữ "${letter}" cho từ "${currentItem.vi}" rồi! Tiếp nào!`,
        });
      }
    } else {
      const nextShields = shields - 1;
      setShields(nextShields);

      if (nextShields <= 0) {
        if (soundEnabled) playBossHitPlayerFx();
        const nextHearts = Math.max(0, playerHearts - 1);
        recordVocabSignal(uid, currentItem, false, 'typing');
        recordSrsReview(uid, currentItem, 1);
        setPlayerHearts(nextHearts);
        setCombo(0);
        setFailedCount((prev) => prev + 1);
        setRoundOutcome({
          won: false,
          damage: 0,
          isCrit: false,
          targetWord,
        });
        setBattleBanner('Hết khiên! Boss phản đòn khiến bạn mất 1 Tim.');
        speakEnglish(currentItem.en);

        if (nextHearts <= 0) {
          setGameState('GAME_OVER');
          emitLiveActivityEvent({
            activityKind: 'boss',
            title: 'Đấu Boss Đoán Chữ',
            phase: 'lose',
            outcome: 'danger',
            emote: 'sad',
            word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
            score,
            combo: 0,
            progressLabel: `Hết Tim · Boss còn ${bossHp}/${bossMaxHp} HP`,
            moodDelta: -6,
            message: `Hết tim mất rồi! Đáp án là "${currentItem.en}" — chơi lại phục thù Boss nhé!`,
          });
        } else {
          setGameState('ROUND_RESULT');
          emitLiveActivityEvent({
            activityKind: 'boss',
            title: 'Đấu Boss Đoán Chữ',
            phase: 'round_end',
            outcome: 'danger',
            emote: 'sulky',
            word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
            score,
            combo: 0,
            progressLabel: `Còn ${nextHearts} Tim · Boss ${bossHp}/${bossMaxHp} HP`,
            moodDelta: -5,
            message: `Hết khiên mất 1 tim rồi! Từ đúng là "${currentItem.en}".`,
          });
        }
      } else {
        if (soundEnabled) playMissLetterFx();
        setBattleBanner(`Chữ "${letter}" không có trong từ! Còn ${nextShields} khiên.`);
        emitLiveActivityEvent({
          activityKind: 'boss',
          title: 'Đấu Boss Đoán Chữ',
          phase: 'playing',
          outcome: 'miss',
          emote: 'shake_head',
          word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
          score,
          combo,
          progressLabel: `Còn ${nextShields} khiên · Boss ${bossHp}/${bossMaxHp} HP`,
          moodDelta: -2,
          message: `Chữ "${letter}" chưa có! Cẩn thận còn ${nextShields} khiên nhé!`,
        });
      }
    }
  };

  const handleRevealOneLetter = () => {
    if (gameState !== 'PLAYING' || usedLetterHint) return;
    const remaining = Array.from(requiredLetters).filter(
      (l) => !guessedLetters.includes(l)
    );
    if (remaining.length === 0) return;
    const pick = remaining[Math.floor(Math.random() * remaining.length)];
    setUsedLetterHint(true);
    setScore((prev) => Math.max(0, prev - 30));
    handleGuessLetter(pick);
  };

  const handleBuboCoopStrike = useCallback(() => {
    if (gameState !== 'PLAYING' || buboAssistLeft <= 0 || !currentItem) return;
    const remaining = Array.from(requiredLetters).filter(
      (l) => !guessedLetters.includes(l)
    );
    setBuboAssistLeft((prev) => Math.max(0, prev - 1));
    setShields((prev) => Math.min(config.maxShields, prev + 1));
    if (remaining.length > 0) {
      const pick = remaining[Math.floor(Math.random() * remaining.length)];
      setBattleBanner(`Bubo trợ chiến! Hồi +1 khiên và mở giúp chữ "${pick}"!`);
      handleGuessLetter(pick);
    } else {
      setBattleBanner('Bubo trợ chiến! Đã hồi +1 khiên bảo vệ!');
    }
    if (remaining.length !== 1) {
      emitLiveActivityEvent({
        activityKind: 'boss',
        title: 'Đấu Boss Đoán Chữ',
        phase: 'playing',
        outcome: 'great',
        emote: 'celebrate',
        jumpSpin: true,
        word: { en: currentItem.en, vi: currentItem.vi, example: currentItem.example },
        score,
        combo,
        progressLabel: `Boss ${bossHp}/${bossMaxHp} HP`,
        assistKind: 'boss-assist',
        assistLabel: 'Đã dùng Bubo trợ chiến',
        assistReady: false,
        message: 'Mình vừa hồi thêm khiên và mở sẵn 1 chữ cái giúp cậu đánh Boss rồi nè!',
      });
    }
  }, [
    gameState,
    buboAssistLeft,
    currentItem,
    requiredLetters,
    guessedLetters,
    config.maxShields,
    score,
    combo,
    bossHp,
    bossMaxHp,
  ]);

  useEffect(() => {
    const onCoachCmd = (ev: Event) => {
      const detail = (ev as CustomEvent<AssistantCoachCommandDetail>).detail;
      if (!detail) return;
      if (gameState === 'PLAYING' && (detail.command === 'powerup' || detail.command === 'hint')) {
        handleBuboCoopStrike();
      } else if (gameState === 'PLAYING' && detail.command === 'speak-slow' && currentItem) {
        speakEnglish(currentItem.en, 0.7);
      } else if (gameState === 'ROUND_RESULT' && detail.command === 'next') {
        handleNextRound();
      }
    };
    window.addEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCmd);
    return () => window.removeEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCmd);
  });

  const handleNextRound = () => {
    if (roundIndex + 1 >= roundItems.length) {
      // If all deck rounds finished and boss somehow still has HP, decide win/loss cleanly
      if (bossHp <= 0) {
        if (soundEnabled) playVictoryFx();
        setGameState('VICTORY');
        emitLiveActivityEvent({
          activityKind: 'boss',
          title: 'Đấu Boss Đoán Chữ',
          phase: 'win',
          outcome: 'great',
          emote: 'dance',
          jumpSpin: true,
          score,
          combo,
          progressLabel: `Hạ ${config.bossName}`,
          xpReward: {
            amount: 20,
            taskId: `game-boss-${new Date().toISOString().slice(0, 10)}`,
          },
          careReward: {
            treats: 1,
            pats: 2,
            dances: 1,
            caption: `Hạ gục ${config.bossName}! +1 Cho ăn, +2 Xoa đầu, +1 Nhảy!`,
          },
          message: `Chiến thắng! Hạ gục ${config.bossName} với ${score} điểm!`,
        });
      } else {
        // Sudden death: keep cycling remaining pool until Boss HP hits 0 or Hearts hit 0
        const extra = shuffleList(roundItems)[0];
        if (extra) {
          setRoundItems((prev) => [...prev, extra]);
          setRoundIndex((prev) => prev + 1);
          setShields(config.maxShields);
          setGuessedLetters([]);
          setShowExampleHint(false);
          setUsedLetterHint(false);
          setRoundOutcome(null);
          setBattleBanner(`Hiệp phụ! Boss chỉ còn ${bossHp} HP!`);
          setGameState('PLAYING');
          emitLiveActivityEvent({
            activityKind: 'boss',
            title: 'Đấu Boss Đoán Chữ',
            phase: 'playing',
            outcome: 'info',
            emote: 'think',
            word: { en: extra.en, vi: extra.vi, example: extra.example },
            score,
            combo,
            progressLabel: `Hiệp phụ · Boss ${bossHp}/${bossMaxHp} HP`,
            message: `Hiệp phụ kịch tính! Boss chỉ còn ${bossHp} HP — nghĩa "${extra.vi}"!`,
          });
        } else {
          setGameState('GAME_OVER');
        }
      }
      return;
    }

    const nextIdx = roundIndex + 1;
    const nextItem = roundItems[nextIdx];
    setRoundIndex(nextIdx);
    setShields(config.maxShields);
    setGuessedLetters([]);
    setShowExampleHint(false);
    setUsedLetterHint(false);
    setRoundOutcome(null);
    setBattleBanner('Lượt mới! Đoán chữ bí ẩn để tấn công Boss.');
    setGameState('PLAYING');
    emitLiveActivityEvent({
      activityKind: 'boss',
      title: 'Đấu Boss Đoán Chữ',
      phase: 'playing',
      outcome: 'info',
      emote: 'think',
      word: nextItem ? { en: nextItem.en, vi: nextItem.vi, example: nextItem.example } : null,
      score,
      combo,
      progressLabel: `Lượt ${nextIdx + 1}/${roundItems.length} · Boss ${bossHp}/${bossMaxHp} HP`,
      assistKind: 'boss-assist',
      assistLabel: buboAssistLeft > 0 ? 'Bubo mở chữ + hồi khiên' : 'Đã dùng Bubo trợ chiến',
      assistReady: buboAssistLeft > 0,
      message: nextItem
        ? `Lượt mới! Boss còn ${bossHp} HP · Nghĩa: "${nextItem.vi}"`
        : 'Lượt mới! Tấn công Boss tiếp nào!',
    });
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

      if (gameState === 'PLAYING' && /^[a-z]$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        handleGuessLetter(e.key);
      } else if (gameState === 'ROUND_RESULT' && e.key === 'Enter') {
        e.preventDefault();
        handleNextRound();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (items.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <p className="text-sm text-slate-600">Chưa có từ vựng để chơi game.</p>
      </div>
    );
  }

  if (gameState === 'TITLE_MENU') {
    return (
      <section className="bg-[#0F172A] text-white border border-slate-800 rounded-2xl p-5 sm:p-8 shadow-lg">
        <div className="max-w-xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-amber-400/15 border border-amber-400/30 text-amber-300 text-xs font-bold">
            <Swords className="w-4 h-4" />
            Boss Battle × Đoán Chữ Bí Ẩn
          </div>

          <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight">
            Đấu Boss Giải Mã Từ Vựng
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
            Dựa vào nghĩa tiếng Việt và phiên âm IPA để đoán từng chữ cái. Đoán đúng toàn bộ từ để tung đòn hạ gục Boss!
          </p>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3">
              <p className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                <Shield className="w-4 h-4" />
                Khiên bảo vệ
              </p>
              <p className="mt-1 text-[11px] text-slate-300">
                Đoán sai chữ cái sẽ mất 1 khiên. Hết khiên bị mất 1 Tim.
              </p>
            </div>
            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3">
              <p className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                Đòn chí mạng
              </p>
              <p className="mt-1 text-[11px] text-slate-300">
                Giải từ không sai chữ nào gây gấp đôi sát thương (-2 HP).
              </p>
            </div>
            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3">
              <p className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                <Flame className="w-4 h-4" />
                Chuỗi Combo
              </p>
              <p className="mt-1 text-[11px] text-slate-300">
                Giải liên tiếp để nhân điểm thưởng và đánh bại Boss nhanh hơn.
              </p>
            </div>
          </div>

          <div className="mt-6">
            <p className="text-xs font-semibold text-slate-400 mb-2">Chọn độ khó</p>
            <div className="grid grid-cols-3 gap-2">
              {(['easy', 'medium', 'hard'] as Difficulty[]).map((level) => {
                const cfg = DIFFICULTY_CONFIG[level];
                const selected = difficulty === level;
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setDifficulty(level)}
                    className={`p-2.5 sm:p-3 rounded-xl border text-center transition-colors ${
                      selected
                        ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] border-sky-400 text-white'
                        : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-bold">{cfg.label}</p>
                    <p className="mt-0.5 text-[11px] text-sky-200/80 tabular-nums">
                      Boss {cfg.bossHp} HP · {cfg.maxShields} khiên
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => startGame(difficulty)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 text-sm font-extrabold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors"
            >
              <Swords className="w-4 h-4" />
              Bắt đầu đấu Boss
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-xl transition-colors"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-sky-400" /> : <VolumeX className="w-4 h-4" />}
              {soundEnabled ? 'Hiệu ứng âm thanh: Bật' : 'Hiệu ứng âm thanh: Tắt'}
            </button>
          </div>
          <p className="mt-3 text-[11px] text-slate-400">Bộ từ: {deckTitle}</p>
        </div>
      </section>
    );
  }

  if (gameState === 'VICTORY' || gameState === 'GAME_OVER') {
    const isWin = gameState === 'VICTORY';
    const totalPlayed = solvedCount + failedCount;
    const accuracy = totalPlayed > 0 ? Math.round((solvedCount / totalPlayed) * 100) : 0;

    return (
      <section className="bg-[#0F172A] text-white border border-slate-800 rounded-2xl p-5 sm:p-8 shadow-lg">
        <div className="max-w-lg mx-auto text-center">
          <div
            className={`w-16 h-16 mx-auto rounded-2xl flex items-center justify-center ${
              isWin
                ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
                : 'bg-rose-500/20 border border-rose-400/40 text-rose-300'
            }`}
          >
            {isWin ? <Trophy className="w-8 h-8" /> : <Skull className="w-8 h-8" />}
          </div>

          <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold">
            {isWin ? `Chiến thắng! Đã hạ ${config.bossName}` : 'Hết Tim! Boss đã thắng lượt này'}
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-300">
            {isWin
              ? 'Khả năng ghi nhớ từ vựng và chính tả của bạn rất ấn tượng!'
              : `${config.bossName} chỉ còn ${bossHp}/${bossMaxHp} HP. Hãy thử lại nhé!`}
          </p>

          <div className="mt-6 grid grid-cols-3 gap-2.5 bg-slate-800/70 border border-slate-700 rounded-xl p-4">
            <div>
              <p className="text-[11px] text-slate-400">Tổng điểm</p>
              <p className="mt-0.5 text-xl font-extrabold text-amber-300 tabular-nums">{score}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Từ giải đúng</p>
              <p className="mt-0.5 text-xl font-extrabold text-emerald-300 tabular-nums">
                {solvedCount}/{totalPlayed} ({accuracy}%)
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Combo cao nhất</p>
              <p className="mt-0.5 text-xl font-extrabold text-sky-300 tabular-nums">x{maxCombo}</p>
            </div>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => startGame(difficulty)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-extrabold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Chơi lại
            </button>
            <button
              type="button"
              onClick={() => setGameState('TITLE_MENU')}
              className="w-full sm:w-auto px-5 py-3 text-sm font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-xl transition-colors"
            >
              Đổi độ khó
            </button>
          </div>
        </div>
      </section>
    );
  }

  const bossHpPercent = Math.round((bossHp / Math.max(bossMaxHp, 1)) * 100);
  const maskedSentence =
    currentItem?.example ? maskTargetInSentence(currentItem.example, targetWord) : '';

  return (
    <section className="bg-[#0F172A] text-white border border-slate-800 rounded-2xl p-3.5 sm:p-6 shadow-lg space-y-4">
      {/* Top Battle HUD */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center bg-slate-900/90 border border-slate-800 rounded-xl p-3">
        {/* Player HUD */}
        <div className="flex items-center justify-between sm:justify-start gap-3">
          <div className="flex items-center gap-1" aria-label={`Còn ${playerHearts} tim`}>
            {Array.from({ length: MAX_PLAYER_HEARTS }).map((_, idx) => (
              <Heart
                key={idx}
                className={`w-5 h-5 transition-transform ${
                  idx < playerHearts
                    ? 'text-rose-500 fill-rose-500 scale-100'
                    : 'text-slate-700 scale-90'
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="text-amber-300 tabular-nums">{score} đ</span>
            {combo > 0 && (
              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-orange-500/20 text-orange-300 tabular-nums">
                <Flame className="w-3.5 h-3.5" />x{combo}
              </span>
            )}
          </div>
        </div>

        {/* Center round + mute */}
        <div className="flex items-center justify-between sm:justify-center gap-2 text-xs text-slate-300">
          <span className="font-mono font-semibold tabular-nums">
            Lượt {roundIndex + 1}/{roundItems.length}
          </span>
          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            title={soundEnabled ? 'Tắt âm thanh game' : 'Bật âm thanh game'}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-sky-400" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Boss HP Bar + Animated Boss Avatar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <motion.span
                key={bossHitPulse}
                initial={bossHitPulse > 0 ? { x: [-4, 4, -3, 3, 0], scale: 1.15 } : false}
                animate={{ x: 0, scale: 1 }}
                transition={{ duration: 0.25 }}
                className="w-7 h-7 rounded-lg bg-rose-500/20 border border-rose-400/50 text-rose-300 flex items-center justify-center shrink-0"
              >
                <Skull className="w-4 h-4" />
              </motion.span>
              <span className="font-bold text-rose-300 truncate">{config.bossName}</span>
            </div>
            <span className="font-mono text-rose-200 tabular-nums shrink-0">
              HP: {bossHp}/{bossMaxHp}
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden border border-slate-700">
            <motion.div
              className="h-full bg-gradient-to-r from-rose-600 to-amber-500 rounded-full"
              initial={false}
              animate={{ width: `${bossHpPercent}%` }}
              transition={{ duration: 0.3 }}
            />
          </div>
        </div>
      </div>

      {/* Battle status banner */}
      <div className="text-center text-xs font-medium text-sky-200 bg-slate-800/70 border border-slate-700/80 rounded-lg px-3 py-1.5">
        {battleBanner}
      </div>

      {/* Clue Card */}
      {currentItem && (
        <div className="bg-white text-slate-900 rounded-xl p-4 sm:p-5 text-center space-y-2.5">
          {currentItem.image && (
            <img
              src={currentItem.image}
              alt={currentItem.vi}
              className="w-24 h-24 sm:w-28 sm:h-28 object-contain rounded-xl border border-slate-200 bg-white p-1.5 mx-auto"
            />
          )}

          <div className="flex items-center justify-center gap-2 flex-wrap text-xs text-slate-500">
            <span>Nghĩa tiếng Việt</span>
            {currentItem.pos && (
              <>
                <span aria-hidden="true">·</span>
                <span>{currentItem.pos}</span>
              </>
            )}
            {currentItem.ipa && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#0284C7] font-semibold">
                  {currentItem.ipa}
                </span>
              </>
            )}
          </div>

          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 [text-wrap:balance]">
            {currentItem.vi}
          </h2>

          {/* Shield & Hints row */}
          <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
            <div
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700"
              aria-label={`Khiên còn ${shields}`}
            >
              <span>Khiên:</span>
              <div className="flex items-center gap-0.5">
                {Array.from({ length: config.maxShields }).map((_, idx) => (
                  <Shield
                    key={idx}
                    className={`w-3.5 h-3.5 ${
                      idx < shields ? 'text-[#0284C7] fill-[#0284C7]/20' : 'text-slate-300'
                    }`}
                  />
                ))}
              </div>
              <span className="font-mono tabular-nums ml-1">
                {shields}/{config.maxShields}
              </span>
            </div>

            {gameState === 'PLAYING' && (
              <>
                <button
                  type="button"
                  onClick={() => speakEnglish(currentItem.en)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#0284C7]" />
                  Nghe từ
                </button>

                {currentItem.example && (
                  <button
                    type="button"
                    onClick={() => setShowExampleHint((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-amber-600" />
                    {showExampleHint ? 'Ẩn câu mẫu' : 'Gợi ý câu mẫu'}
                  </button>
                )}

                <button
                  type="button"
                  disabled={usedLetterHint}
                  onClick={handleRevealOneLetter}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] disabled:opacity-45 rounded-lg transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Mở 1 chữ (-30đ)
                </button>

                <button
                  type="button"
                  disabled={buboAssistLeft <= 0}
                  onClick={handleBuboCoopStrike}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-amber-950 bg-amber-300 hover:bg-amber-200 disabled:opacity-45 rounded-lg transition-colors"
                >
                  <Swords className="w-3.5 h-3.5" />
                  Bubo trợ chiến ({buboAssistLeft})
                </button>
              </>
            )}
          </div>

          {showExampleHint && maskedSentence && gameState === 'PLAYING' && (
            <div className="mt-2 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-950">
              <p>{maskedSentence}</p>
              {currentItem.exampleVi && (
                <p className="mt-0.5 text-amber-800/80">{currentItem.exampleVi}</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Mystery Word Letter Slots */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 py-1 px-1">
        {targetWord.split('').map((char, idx) => {
          if (char === ' ') {
            return <div key={idx} className="w-3 sm:w-5" aria-hidden="true" />;
          }
          if (!isAsciiLetter(char)) {
            return (
              <span
                key={idx}
                className="px-1 text-lg sm:text-2xl font-mono font-bold text-sky-300"
              >
                {char}
              </span>
            );
          }

          const upper = char.toUpperCase();
          const revealed =
            guessedLetters.includes(upper) || gameState === 'ROUND_RESULT';
          const missedReveal =
            gameState === 'ROUND_RESULT' && !guessedLetters.includes(upper);

          return (
            <motion.div
              key={`${roundIndex}-${idx}`}
              initial={false}
              animate={revealed ? { scale: [0.85, 1.08, 1] } : { scale: 1 }}
              transition={{ duration: 0.18 }}
              className={`w-8 h-10 sm:w-10 sm:h-12 rounded-lg border-2 flex items-center justify-center font-mono text-lg sm:text-2xl font-extrabold transition-colors ${
                missedReveal
                  ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                  : revealed
                  ? 'bg-emerald-500/20 border-emerald-400 text-white'
                  : 'bg-slate-800/90 border-slate-600 text-transparent'
              }`}
            >
              {revealed ? char : '_'}
            </motion.div>
          );
        })}
      </div>

      {/* Interactive Keyboard or Round Summary */}
      {gameState === 'PLAYING' ? (
        <div className="space-y-1.5 pt-1 select-none">
          {KEYBOARD_ROWS.map((row, rowIdx) => (
            <div key={rowIdx} className="flex items-center justify-center gap-1 sm:gap-1.5">
              {row.map((letter) => {
                const alreadyGuessed = guessedLetters.includes(letter);
                const isHit = alreadyGuessed && requiredLetters.has(letter);
                const isMiss = alreadyGuessed && !requiredLetters.has(letter);

                return (
                  <button
                    key={letter}
                    type="button"
                    disabled={alreadyGuessed}
                    onClick={() => handleGuessLetter(letter)}
                    className={`h-11 sm:h-11 min-w-[30px] sm:min-w-[40px] flex-1 max-w-[44px] rounded-lg font-mono text-sm sm:text-base font-bold border transition-all ${
                      isHit
                        ? 'bg-emerald-600 border-emerald-400 text-white opacity-90'
                        : isMiss
                        ? 'bg-slate-800 border-slate-700 text-slate-500 opacity-45'
                        : 'bg-slate-700/90 border-slate-500 text-white hover:bg-[#0284C7] hover:border-sky-400 active:scale-95'
                    }`}
                  >
                    {letter}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      ) : (
        roundOutcome &&
        currentItem && (
          <div
            className={`rounded-xl p-4 border ${
              roundOutcome.won
                ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-50'
                : 'bg-rose-950/70 border-rose-500/50 text-rose-50'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold">
                  {roundOutcome.won
                    ? roundOutcome.isCrit
                      ? `Chí mạng! Boss mất ${roundOutcome.damage} HP`
                      : `Chính xác! Boss mất ${roundOutcome.damage} HP`
                    : `Đáp án đúng là: ${currentItem.en}`}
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
                Lượt tiếp theo
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )
      )}
    </section>
  );
}
