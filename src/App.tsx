import { useEffect, useMemo, useState } from 'react';
import { Shuffle, Volume2, VolumeX } from 'lucide-react';
import { DEFAULT_DECKS, VocabDeck, VocabItem } from './data/flyersDecks';
import { Header, PracticeMode } from './components/Header';
import { Direction, TypingQuiz } from './components/TypingQuiz';
import { MultipleChoiceQuiz } from './components/MultipleChoiceQuiz';
import { FlashcardDeck } from './components/FlashcardDeck';
import { WordBankView } from './components/WordBankView';
import { VocabVideoPlayer } from './components/VocabVideoPlayer';
import { GameHub } from './components/GameHub';
import { ControlSidebar } from './components/ControlSidebar';
import { AdminPage } from './components/AdminPage';
import {
  AppRoute,
  buildAdminUrl,
  buildDeckUrl,
  decodeDeckPayload,
  getBasePath,
  readAppRoute,
} from './utils/deckCodec';

const STORAGE_KEYS = {
  customDecks: 'flyers_custom_decks_v1',
  mastery: 'flyers_mastery_v1',
  bestScores: 'flyers_best_scores_v1',
  settings: 'flyers_settings_v3',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function shuffleArray<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => readAppRoute());

  const [customDecks, setCustomDecks] = useState<VocabDeck[]>(() =>
    readStorage<VocabDeck[]>(STORAGE_KEYS.customDecks, [])
  );
  const [masteryMap, setMasteryMap] = useState<Record<string, boolean>>(() =>
    readStorage<Record<string, boolean>>(STORAGE_KEYS.mastery, {})
  );
  const [bestScores, setBestScores] = useState<Record<string, number>>(() =>
    readStorage<Record<string, number>>(STORAGE_KEYS.bestScores, {})
  );

  const savedSettings = useMemo(
    () =>
      readStorage<{
        direction: Direction;
        autoSpeak: boolean;
      }>(STORAGE_KEYS.settings, {
        direction: 'vi-to-en',
        autoSpeak: true,
      }),
    []
  );

  const [mode, setMode] = useState<PracticeMode>('typing');
  const [direction, setDirection] = useState<Direction>(savedSettings.direction);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(savedSettings.autoSpeak);
  const [shuffled, setShuffled] = useState<boolean>(false);
  const [shuffleSeed, setShuffleSeed] = useState<number>(0);

  const [sessionItems, setSessionItems] = useState<VocabItem[] | null>(null);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [answeredIds, setAnsweredIds] = useState<Record<string, 'correct' | 'wrong'>>({});
  const [authRole, setAuthRole] = useState(
    () => sessionStorage.getItem('flyers_role') || ''
  );
  const [authInput, setAuthInput] = useState('');
  const [authError, setAuthError] = useState(false);

  useEffect(() => {
    const onPopState = () => {
      setRoute(readAppRoute());
      setSessionItems(null);
      setCurrentIndex(0);
      setScore(0);
      setStreak(0);
      setAnsweredIds({});
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const [resolvedDeckResult, setResolvedDeckResult] = useState<{
    deck: VocabDeck | null;
    notFound: boolean;
    decoding: boolean;
  }>(() => {
    if (!route.deckId) {
      return { deck: DEFAULT_DECKS[0], notFound: false, decoding: false };
    }

    const builtInMatch = DEFAULT_DECKS.find((d) => d.id === route.deckId);
    if (builtInMatch) {
      return { deck: builtInMatch, notFound: false, decoding: false };
    }

    if (route.encodedData) {
      return { deck: null, notFound: false, decoding: true };
    }

    const localMatch = customDecks.find((d) => d.id === route.deckId);
    if (localMatch) {
      return { deck: localMatch, notFound: false, decoding: false };
    }

    return { deck: null, notFound: true, decoding: false };
  });

  useEffect(() => {
    const deckId = route.deckId;
    if (!deckId) {
      setResolvedDeckResult({ deck: DEFAULT_DECKS[0], notFound: false, decoding: false });
      return;
    }

    const builtInMatch = DEFAULT_DECKS.find((d) => d.id === deckId);
    if (builtInMatch) {
      setResolvedDeckResult({ deck: builtInMatch, notFound: false, decoding: false });
      return;
    }

    let cancelled = false;
    const resolveAsync = async () => {
      let result: { deck: VocabDeck | null; notFound: boolean; decoding: boolean } = {
        deck: null,
        notFound: true,
        decoding: false,
      };
      if (route.encodedData) {
        const decoded = await decodeDeckPayload(route.encodedData, deckId);
        if (cancelled) return;
        if (decoded) {
          result = { deck: decoded, notFound: false, decoding: false };
        }
      }
      if (result.notFound) {
        const localMatch = customDecks.find((d) => d.id === deckId);
        if (localMatch) {
          result = { deck: localMatch, notFound: false, decoding: false };
        }
      }
      if (result.notFound) {
        try {
          const res = await fetch(`/api/decks/${encodeURIComponent(deckId)}`);
          if (res.ok) {
            const data = (await res.json()) as VocabDeck;
            if (data && typeof data.title === 'string' && Array.isArray(data.items) && data.items.length > 0) {
              result = { deck: { ...data, id: deckId, isCustom: true }, notFound: false, decoding: false };
            }
          }
        } catch {
          // offline or API unavailable — stays notFound
        }
      }
      if (!cancelled) {
        setResolvedDeckResult(result);
      }
    };

    if (route.encodedData) {
      setResolvedDeckResult({ deck: null, notFound: false, decoding: true });
    } else {
      setResolvedDeckResult({ deck: null, notFound: true, decoding: false });
    }
    void resolveAsync();
    return () => {
      cancelled = true;
    };
  }, [route.deckId, route.encodedData, customDecks]);

  const activeDeck = resolvedDeckResult.deck;

  const orderedItems = useMemo(() => {
    if (!activeDeck) return [];
    if (sessionItems) return sessionItems;
    return shuffled ? shuffleArray(activeDeck.items) : [...activeDeck.items];
  }, [activeDeck, shuffled, shuffleSeed, sessionItems]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.customDecks, JSON.stringify(customDecks));
    } catch {
      // ignore storage quota errors
    }
  }, [customDecks]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.mastery, JSON.stringify(masteryMap));
    } catch {
      // ignore
    }
  }, [masteryMap]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.bestScores, JSON.stringify(bestScores));
    } catch {
      // ignore
    }
  }, [bestScores]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.settings,
        JSON.stringify({ direction, autoSpeak })
      );
    } catch {
      // ignore
    }
  }, [direction, autoSpeak]);

  const resetSession = (customSubset: VocabItem[] | null = null) => {
    setSessionItems(customSubset);
    setShuffleSeed((prev) => prev + 1);
    setCurrentIndex(0);
    setScore(0);
    setStreak(0);
    setAnsweredIds({});
  };

  const navigateTo = (url: string) => {
    window.history.pushState({}, '', url);
    setRoute(readAppRoute());
    resetSession(null);
    setMode('typing');
  };

  const handleResult = (itemId: string, isCorrect: boolean) => {
    if (!activeDeck) return;
    setAnsweredIds((prev) => ({
      ...prev,
      [itemId]: isCorrect ? 'correct' : 'wrong',
    }));

    if (isCorrect) {
      const nextScore = score + 1;
      setScore(nextScore);
      setStreak((prev) => prev + 1);
      setMasteryMap((prev) => ({ ...prev, [itemId]: true }));
      setBestScores((prev) => {
        const currentBest = prev[activeDeck.id] || 0;
        if (nextScore > currentBest) {
          return { ...prev, [activeDeck.id]: nextScore };
        }
        return prev;
      });
    } else {
      setStreak(0);
    }
  };

  const handleMarkMastery = (itemId: string, mastered: boolean) => {
    setMasteryMap((prev) => ({ ...prev, [itemId]: mastered }));
  };

  const handleToggleMastery = (itemId: string) => {
    setMasteryMap((prev) => ({ ...prev, [itemId]: !prev[itemId] }));
  };

  const handleSaveCustomDeck = (deck: VocabDeck, isEdit: boolean) => {
    setCustomDecks((prev) => {
      if (isEdit) {
        return prev.map((d) => (d.id === deck.id ? deck : d));
      }
      return [deck, ...prev];
    });
  };

  const handleDeleteCustomDeck = (deckId: string) => {
    setCustomDecks((prev) => prev.filter((d) => d.id !== deckId));
  };

  const handlePracticeWordFromBank = (index: number) => {
    setSessionItems(null);
    setShuffled(false);
    setCurrentIndex(index);
    setMode('typing');
  };

  const needsAdminPass = route.view === 'admin' && authRole !== 'admin';
  if (!authRole || needsAdminPass) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] px-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (authInput === 'minhnhu2610') {
              sessionStorage.setItem('flyers_role', 'admin');
              setAuthRole('admin');
            } else if (authInput === 'MsNhuCambridge2610' && !needsAdminPass) {
              sessionStorage.setItem('flyers_role', 'user');
              setAuthRole('user');
            } else {
              setAuthError(true);
            }
          }}
          className="bg-white border border-slate-200 rounded-xl p-8 w-full max-w-sm shadow-sm"
        >
          <h1 className="text-xl font-bold text-slate-900">
            {needsAdminPass ? 'Đăng nhập Admin' : 'Đăng nhập'}
          </h1>
          <label
            className="block mt-4 text-sm font-medium text-slate-700"
            htmlFor="site-password"
          >
            Mật khẩu
          </label>
          <input
            id="site-password"
            type="password"
            value={authInput}
            onChange={(e) => {
              setAuthError(false);
              setAuthInput(e.target.value);
            }}
            autoFocus
            className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1769AA] focus:border-transparent"
          />
          {authError && (
            <p className="mt-1 text-sm text-red-600">Mật khẩu không đúng</p>
          )}
          <button
            type="submit"
            className="mt-4 w-full px-4 py-2 text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-lg transition-colors"
          >
            Đăng nhập
          </button>
        </form>
      </div>
    );
  }

  if (route.view === 'admin') {
    return (
      <AdminPage
        builtInDecks={DEFAULT_DECKS}
        customDecks={customDecks}
        onSaveCustomDeck={handleSaveCustomDeck}
        onDeleteCustomDeck={handleDeleteCustomDeck}
        onOpenDeckLink={(deck) => {
          void buildDeckUrl(deck, false).then(navigateTo);
        }}
      />
    );
  }

  if (resolvedDeckResult.decoding) {
    return <div className="min-h-screen bg-[#F8FAFC]" />;
  }

  if (resolvedDeckResult.notFound || !activeDeck) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
        <Header
          mode={mode}
          onModeChange={setMode}
          onRestart={() => navigateTo(getBasePath())}
        />
        <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-12">
          <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-xl p-8 text-center">
            <h1 className="text-xl font-bold text-slate-900">
              Không tìm thấy bộ từ vựng
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Đường dẫn bài học này không tồn tại hoặc thiếu dữ liệu bộ từ.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => navigateTo(getBasePath())}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-lg transition-colors"
              >
                Về bộ từ mặc định
              </button>
              <button
                type="button"
                onClick={() => navigateTo(buildAdminUrl(false))}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Mở trang Admin
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      <Header
        mode={mode}
        onModeChange={(nextMode) => setMode(nextMode)}
        onRestart={() => resetSession(null)}
      />

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-3 sm:px-6 py-3.5 sm:py-8">
        <div className="lg:hidden mb-3 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 truncate">{activeDeck.title}</p>
            <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
              Điểm <span className="font-semibold text-[#1769AA]">{score}</span> · Chuỗi{' '}
              <span className="font-semibold text-slate-800">{streak}</span>
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDirection(direction === 'vi-to-en' ? 'en-to-vi' : 'vi-to-en');
                resetSession(sessionItems);
              }}
              title="Đổi chiều luyện tập"
              className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              {direction === 'vi-to-en' ? 'Việt → Anh' : 'Anh → Việt'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShuffled((prev) => !prev);
                resetSession(null);
              }}
              title={shuffled ? 'Đang xáo trộn từ' : 'Xáo trộn thứ tự từ'}
              aria-label="Xáo trộn thứ tự từ"
              aria-pressed={shuffled}
              className={`p-1.5 rounded-lg border transition-colors ${
                shuffled
                  ? 'bg-[#1769AA]/10 border-[#1769AA]/30 text-[#1769AA]'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Shuffle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setAutoSpeak((prev) => !prev)}
              title={autoSpeak ? 'Tự động đọc phát âm: Bật' : 'Tự động đọc phát âm: Tắt'}
              aria-label="Tự động đọc phát âm"
              aria-pressed={autoSpeak}
              className={`p-1.5 rounded-lg border transition-colors ${
                autoSpeak
                  ? 'bg-[#1769AA]/10 border-[#1769AA]/30 text-[#1769AA]'
                  : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
              }`}
            >
              {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
          <div className="lg:col-span-8 min-w-0">
            {(mode === 'typing' || mode === 'dictation') && (
              <TypingQuiz
                items={orderedItems}
                deckTitle={activeDeck.title}
                currentIndex={currentIndex}
                direction={direction}
                autoSpeak={autoSpeak}
                dictationMode={mode === 'dictation'}
                score={score}
                answeredIds={answeredIds}
                onIndexChange={setCurrentIndex}
                onResult={handleResult}
                onRestart={() => resetSession(null)}
                onRetryMissed={(missed) => resetSession(missed)}
              />
            )}

            {mode === 'choice' && (
              <MultipleChoiceQuiz
                items={orderedItems}
                allPoolItems={activeDeck.items}
                deckTitle={activeDeck.title}
                currentIndex={currentIndex}
                direction={direction}
                autoSpeak={autoSpeak}
                score={score}
                answeredIds={answeredIds}
                onIndexChange={setCurrentIndex}
                onResult={handleResult}
                onRestart={() => resetSession(null)}
                onRetryMissed={(missed) => resetSession(missed)}
              />
            )}

            {mode === 'flashcards' && (
              <FlashcardDeck
                items={orderedItems}
                currentIndex={currentIndex}
                direction={direction}
                autoSpeak={autoSpeak}
                masteryMap={masteryMap}
                onIndexChange={setCurrentIndex}
                onMarkMastery={handleMarkMastery}
              />
            )}

            {mode === 'wordbank' && (
              <WordBankView
                deckTitle={activeDeck.title}
                items={activeDeck.items}
                masteryMap={masteryMap}
                onToggleMastery={handleToggleMastery}
                onPracticeWord={handlePracticeWordFromBank}
              />
            )}

            {mode === 'video' && (
              <VocabVideoPlayer
                items={orderedItems}
                deckTitle={activeDeck.title}
                currentIndex={currentIndex}
                onIndexChange={setCurrentIndex}
              />
            )}

            {mode === 'game' && (
              <GameHub
                items={activeDeck.items}
                deckTitle={activeDeck.title}
              />
            )}
          </div>

          <div className="lg:col-span-4">
            <ControlSidebar
              activeDeck={activeDeck}
              items={orderedItems}
              currentIndex={currentIndex}
              direction={direction}
              shuffled={shuffled}
              autoSpeak={autoSpeak}
              score={score}
              streak={streak}
              bestScore={bestScores[activeDeck.id] || 0}
              answeredIds={answeredIds}
              masteryMap={masteryMap}
              onDirectionChange={(dir) => {
                setDirection(dir);
                resetSession(sessionItems);
              }}
              onToggleShuffle={() => {
                setShuffled((prev) => !prev);
                resetSession(null);
              }}
              onToggleAutoSpeak={() => setAutoSpeak((prev) => !prev)}
              onRestart={() => resetSession(null)}
              onJumpToIndex={(idx) => {
                setCurrentIndex(idx);
                if (mode === 'wordbank') setMode('typing');
              }}
            />
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Luyện từ vựng Cambridge A2 Flyers</span>
          <a
            href={buildAdminUrl(false)}
            onClick={(e) => {
              e.preventDefault();
              navigateTo(buildAdminUrl(false));
            }}
            className="text-slate-500 hover:text-[#1769AA] transition-colors"
          >
            Quản trị bộ từ (Admin)
          </a>
        </div>
      </footer>
    </div>
  );
}
