import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Gamepad2,
  Layers,
  Play,
  Puzzle,
  ShieldAlert,
  Sparkles,
  Swords,
  Zap,
} from 'lucide-react';
import { VocabItem } from '../data/flyersDecks';
import {
  MINIGAME_SELECT_EVENT,
  SelectedMinigameId,
  emitLiveActivityEvent,
  openAssistantPanel,
} from '../utils/petBridge';
import { MemoryMatchGame } from './MemoryMatchGame';
import { WordBlitzGame } from './WordBlitzGame';
import { WordBossGame } from './WordBossGame';
import { WordRainGame } from './WordRainGame';
import { WordScrambleGame } from './WordScrambleGame';
import { assetUrl } from '../utils/assetUrl';
import memoryCardsArtAsset from '../assets/images/game_memory_cards_1797083899481.jpg';
import wordBossArtAsset from '../assets/images/game_word_boss_1797083900033.jpg';
import wordBlitzArtAsset from '../assets/images/game_word_blitz_1797083900214.jpg';
import wordRainArtAsset from '../assets/images/game_word_rain_1797083899396.jpg';
import wordScrambleArtAsset from '../assets/images/game_word_scramble_1797083900925.jpg';

const memoryCardsArt = assetUrl(memoryCardsArtAsset);
const wordBossArt = assetUrl(wordBossArtAsset);
const wordBlitzArt = assetUrl(wordBlitzArtAsset);
const wordRainArt = assetUrl(wordRainArtAsset);
const wordScrambleArt = assetUrl(wordScrambleArtAsset);

interface GameHubProps {
  items: VocabItem[];
  deckTitle: string;
  uid?: string;
  initialGame?: SelectedMinigameId | null;
  launchNonce?: number;
}

type SelectedGame = SelectedMinigameId | null;

interface GameTheme {
  cardClass: string;
  dividerClass: string;
  indexClass: string;
  genreClass: string;
  titleClass: string;
  subtitleClass: string;
  noteClass: string;
  buttonClass: string;
  tabActiveClass: string;
  fallbackIconClass: string;
}

interface GameOption {
  id: Exclude<SelectedGame, null>;
  indexLabel: string;
  genreLabel: string;
  title: string;
  subtitle: string;
  description: string;
  mechanicNote: string;
  imageSrc: string;
  imageAlt: string;
  fallbackGradient: string;
  theme: GameTheme;
  icon: typeof Layers;
}

const GAME_OPTIONS: GameOption[] = [
  {
    id: 'memory',
    indexLabel: '01',
    genreLabel: 'Memory Flip · Combo',
    title: 'Lật Thẻ Ghép Cặp',
    subtitle: 'Ghép đôi thẻ Tiếng Anh – Tiếng Việt siêu tốc',
    description:
      'Tìm và ghép đôi thẻ Tiếng Anh – Tiếng Việt (kèm hình minh họa) để rèn trí nhớ và tạo chuỗi Combo.',
    mechanicNote: 'Hình ảnh & phát âm',
    imageSrc: memoryCardsArt,
    imageAlt: 'Minh họa trò chơi Lật Thẻ Ghép Cặp',
    fallbackGradient: 'from-[#E0F2FE] via-[#F0F9FF] to-white',
    theme: {
      cardClass:
        'bg-gradient-to-br from-[#E0F2FE] via-[#F0F9FF] to-white border-2 border-[#7DD3FC] hover:border-[#0284C7]',
      dividerClass: 'border-[#BAE6FD]',
      indexClass: 'text-[#0284C7]',
      genreClass: 'text-[#0369A1]',
      titleClass: 'text-[#0C4A6E]',
      subtitleClass: 'text-[#0369A1]',
      noteClass: 'text-[#0369A1]',
      buttonClass:
        'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 text-white shadow-xs',
      tabActiveClass: 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs',
      fallbackIconClass: 'text-[#0284C7]',
    },
    icon: Layers,
  },
  {
    id: 'boss',
    indexLabel: '02',
    genreLabel: 'Boss Battle',
    title: 'Đấu Boss Đoán Chữ',
    subtitle: 'Đoán chữ bí ẩn qua nghĩa & IPA',
    description:
      'Dựa vào nghĩa tiếng Việt và IPA để mở khóa từng chữ cái, tung đòn chí mạng hạ gục Boss.',
    mechanicNote: 'Mở khóa từng chữ cái',
    imageSrc: wordBossArt,
    imageAlt: 'Minh họa trò chơi Đấu Boss Đoán Chữ',
    fallbackGradient: 'from-[#FFE4E6] via-[#FFF1F2] to-white',
    theme: {
      cardClass:
        'bg-gradient-to-br from-[#FFE4E6] via-[#FFF1F2] to-white border-2 border-[#FDA4AF] hover:border-[#E11D48]',
      dividerClass: 'border-[#FECDD3]',
      indexClass: 'text-[#E11D48]',
      genreClass: 'text-[#BE123C]',
      titleClass: 'text-[#881337]',
      subtitleClass: 'text-[#BE123C]',
      noteClass: 'text-[#BE123C]',
      buttonClass:
        'bg-gradient-to-r from-[#F43F5E] to-[#E11D48] hover:brightness-105 text-white shadow-xs',
      tabActiveClass: 'bg-gradient-to-r from-[#F43F5E] to-[#E11D48] text-white shadow-xs',
      fallbackIconClass: 'text-[#E11D48]',
    },
    icon: Swords,
  },
  {
    id: 'blitz',
    indexLabel: '03',
    genreLabel: 'Fever x3',
    title: 'Đua Tốc Độ 60s',
    subtitle: 'Word Blitz Arcade phản xạ nhanh',
    description:
      'Phản xạ nhanh trong thời gian giới hạn, tích chuỗi đúng để bật Fever nhân điểm và nhận thêm giây thưởng.',
    mechanicNote: '60 giây phản xạ',
    imageSrc: wordBlitzArt,
    imageAlt: 'Minh họa trò chơi Đua Tốc Độ 60s',
    fallbackGradient: 'from-[#FEF3C7] via-[#FFFBEB] to-white',
    theme: {
      cardClass:
        'bg-gradient-to-br from-[#FEF3C7] via-[#FFFBEB] to-white border-2 border-[#FCD34D] hover:border-[#D97706]',
      dividerClass: 'border-[#FDE68A]',
      indexClass: 'text-[#D97706]',
      genreClass: 'text-[#B45309]',
      titleClass: 'text-[#78350F]',
      subtitleClass: 'text-[#B45309]',
      noteClass: 'text-[#B45309]',
      buttonClass:
        'bg-gradient-to-r from-[#F59E0B] to-[#EA580C] hover:brightness-105 text-white shadow-xs',
      tabActiveClass: 'bg-gradient-to-r from-[#F59E0B] to-[#EA580C] text-white shadow-xs',
      fallbackIconClass: 'text-[#D97706]',
    },
    icon: Zap,
  },
  {
    id: 'rain',
    indexLabel: '04',
    genreLabel: 'Phòng thủ căn cứ',
    title: 'Mưa Từ Vựng',
    subtitle: 'Chặn từ đang rơi · Đóng băng thời gian',
    description:
      'Chặn đứng các viên từ tiếng Anh đang rơi xuống lá chắn theo đúng nghĩa tiếng Việt trước khi chạm đất.',
    mechanicNote: 'Bảo vệ lá chắn',
    imageSrc: wordRainArt,
    imageAlt: 'Minh họa trò chơi Mưa Từ Vựng',
    fallbackGradient: 'from-[#D1FAE5] via-[#ECFDF5] to-white',
    theme: {
      cardClass:
        'bg-gradient-to-br from-[#D1FAE5] via-[#ECFDF5] to-white border-2 border-[#6EE7B7] hover:border-[#059669]',
      dividerClass: 'border-[#A7F3D0]',
      indexClass: 'text-[#059669]',
      genreClass: 'text-[#047857]',
      titleClass: 'text-[#064E3B]',
      subtitleClass: 'text-[#047857]',
      noteClass: 'text-[#047857]',
      buttonClass:
        'bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-105 text-white shadow-xs',
      tabActiveClass: 'bg-gradient-to-r from-[#10B981] to-[#059669] text-white shadow-xs',
      fallbackIconClass: 'text-[#059669]',
    },
    icon: ShieldAlert,
  },
  {
    id: 'scramble',
    indexLabel: '05',
    genreLabel: 'Word Scramble',
    title: 'Xếp Chữ Thần Tốc',
    subtitle: 'Ghép chữ cái & cấu trúc cụm từ',
    description:
      'Sắp xếp lại các chữ cái hoặc cụm từ bị xáo trộn để rèn trí nhớ chính tả và cấu trúc câu.',
    mechanicNote: 'Rèn trí nhớ chính tả',
    imageSrc: wordScrambleArt,
    imageAlt: 'Minh họa trò chơi Xếp Chữ Thần Tốc',
    fallbackGradient: 'from-[#F3E8FF] via-[#FAF5FF] to-white',
    theme: {
      cardClass:
        'bg-gradient-to-br from-[#F3E8FF] via-[#FAF5FF] to-white border-2 border-[#D8B4FE] hover:border-[#7C3AED]',
      dividerClass: 'border-[#E9D5FF]',
      indexClass: 'text-[#7C3AED]',
      genreClass: 'text-[#6D28D9]',
      titleClass: 'text-[#4C1D95]',
      subtitleClass: 'text-[#6D28D9]',
      noteClass: 'text-[#6D28D9]',
      buttonClass:
        'bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9] hover:brightness-105 text-white shadow-xs',
      tabActiveClass: 'bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9] text-white shadow-xs',
      fallbackIconClass: 'text-[#7C3AED]',
    },
    icon: Puzzle,
  },
];

function GameArtwork({
  game,
  className,
}: {
  game: GameOption;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const Icon = game.icon;

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br ${game.fallbackGradient} ${game.theme.fallbackIconClass} ${className || ''}`}
      >
        <Icon className="w-8 h-8" />
        <span className={`mt-1 text-[11px] font-bold px-2 text-center line-clamp-1 ${game.theme.titleClass}`}>
          {game.title}
        </span>
      </div>
    );
  }

  return (
    <img
      src={game.imageSrc}
      alt={game.imageAlt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function GameHub({
  items,
  deckTitle,
  uid,
  initialGame = null,
  launchNonce,
}: GameHubProps) {
  const [selectedGame, setSelectedGame] = useState<SelectedGame>(initialGame);

  useEffect(() => {
    if (initialGame && launchNonce) {
      setSelectedGame(initialGame);
    }
  }, [initialGame, launchNonce]);

  useEffect(() => {
    const onSelectGame = (ev: Event) => {
      const detail = (ev as CustomEvent<{ gameId?: SelectedMinigameId }>).detail;
      if (detail?.gameId) {
        setSelectedGame(detail.gameId);
      }
    };
    window.addEventListener(MINIGAME_SELECT_EVENT, onSelectGame);
    return () => window.removeEventListener(MINIGAME_SELECT_EVENT, onSelectGame);
  }, []);

  useEffect(() => {
    if (selectedGame === null) {
      emitLiveActivityEvent({
        activityKind: 'game-hub',
        title: 'Khu vực trò chơi',
        phase: 'menu',
        outcome: 'info',
        emote: 'wave',
        progressLabel: `${items.length} từ · ${deckTitle}`,
        message: 'Chọn 1 trong 5 Mini Game để mình vào chơi cùng cậu nhé!',
      });
    }
  }, [selectedGame, items.length, deckTitle]);

  useEffect(() => {
    return () => {
      emitLiveActivityEvent({
        activityKind: 'game-hub',
        title: 'Khu vực trò chơi',
        phase: 'exit',
      });
    };
  }, []);

  if (selectedGame === null) {
    const featuredGame = GAME_OPTIONS[0];
    const secondaryGames = GAME_OPTIONS.slice(1);

    return (
      <section className="bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-5 sm:p-7 shadow-sm space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[#DCE7F5]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0284C7]">
              <Gamepad2 className="w-4 h-4 shrink-0" />
              <span>Khu vực trò chơi</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#5A6577] tabular-nums">{items.length} từ vựng</span>
            </div>
            <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold text-[#0F2744] text-balance">
              Chọn trò chơi ôn tập từ vựng
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-[#5A6577]">
              Bộ từ hiện tại:{' '}
              <span className="font-bold text-[#0F2744]">{deckTitle}</span>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-semibold text-[#0369A1] tabular-nums">
              5 chế độ luyện tập
            </span>
            <button
              type="button"
              onClick={() => openAssistantPanel('play')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] border border-[#7DD3FC] hover:bg-[#BAE6FD] rounded-xl transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Chơi cùng Bubo</span>
            </button>
          </div>
        </header>

        {/* Featured Spotlight Game (Sky Azure HomePage theme) */}
        <article
          className={`${featuredGame.theme.cardClass} rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch shadow-sm transition-all duration-200 hover:-translate-y-0.5`}
        >
          <div className="md:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div>
              <div className={`flex items-center gap-2 text-xs font-bold tabular-nums ${featuredGame.theme.indexClass}`}>
                <span>{featuredGame.indexLabel}</span>
                <span aria-hidden="true">·</span>
                <span>Nổi bật</span>
                <span aria-hidden="true">·</span>
                <span className={featuredGame.theme.genreClass}>{featuredGame.genreLabel}</span>
              </div>

              <h2 className={`mt-2 font-display text-xl sm:text-2xl font-extrabold text-balance ${featuredGame.theme.titleClass}`}>
                {featuredGame.title}
              </h2>
              <p className={`mt-0.5 text-xs sm:text-sm font-bold ${featuredGame.theme.subtitleClass}`}>
                {featuredGame.subtitle}
              </p>
              <p className="mt-2.5 text-xs sm:text-sm text-[#334155] leading-relaxed">
                {featuredGame.description}
              </p>
            </div>

            <div className={`flex flex-wrap items-center justify-between gap-3 pt-4 border-t ${featuredGame.theme.dividerClass}`}>
              <div className={`flex items-center gap-2 text-xs font-semibold ${featuredGame.theme.noteClass}`}>
                <span>{featuredGame.mechanicNote}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{items.length} từ sẵn sàng</span>
              </div>

              <button
                type="button"
                onClick={() => setSelectedGame(featuredGame.id)}
                className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold rounded-xl transition-all whitespace-nowrap shrink-0 ${featuredGame.theme.buttonClass}`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Chơi ngay</span>
              </button>
            </div>
          </div>

          <div className={`md:col-span-5 relative min-h-[190px] bg-white/60 border-t md:border-t-0 md:border-l ${featuredGame.theme.dividerClass}`}>
            <GameArtwork
              game={featuredGame}
              className="w-full h-full object-cover aspect-[4/3] md:aspect-auto"
            />
          </div>
        </article>

        {/* Balanced 2x2 Arcade Grid for Games 02–05 with Student HomePage Colors */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {secondaryGames.map((game) => (
            <article
              key={game.id}
              className={`group ${game.theme.cardClass} rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-sm transition-all duration-200 hover:-translate-y-0.5`}
            >
              <div>
                <div className="flex items-start gap-3.5">
                  <div className="w-20 h-20 rounded-2xl overflow-hidden border-2 border-white shadow-xs bg-white shrink-0">
                    <GameArtwork
                      game={game}
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className={`flex items-center gap-1.5 text-xs font-bold tabular-nums ${game.theme.indexClass}`}>
                      <span>{game.indexLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`truncate ${game.theme.genreClass}`}>{game.genreLabel}</span>
                    </div>
                    <h2 className={`mt-1 font-display text-base sm:text-lg font-extrabold leading-snug ${game.theme.titleClass}`}>
                      {game.title}
                    </h2>
                    <p className={`mt-0.5 text-xs font-semibold truncate ${game.theme.subtitleClass}`}>
                      {game.subtitle}
                    </p>
                  </div>
                </div>

                <p className="mt-3 text-xs sm:text-sm text-[#334155] leading-relaxed">
                  {game.description}
                </p>
              </div>

              <div className={`mt-4 pt-3 border-t ${game.theme.dividerClass} flex items-center justify-between gap-3`}>
                <span className={`text-xs font-semibold truncate ${game.theme.noteClass}`}>
                  {game.mechanicNote}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedGame(game.id)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 ${game.theme.buttonClass}`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Chơi ngay</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-3">
      <div className="bg-gradient-to-r from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-2xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 shadow-xs">
        <button
          type="button"
          onClick={() => setSelectedGame(null)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0C4A6E] bg-[#E0F2FE] border border-[#7DD3FC] hover:bg-[#BAE6FD] rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#0284C7]" />
          <span>Danh sách game</span>
        </button>

        <div
          role="tablist"
          aria-label="Chọn game đang chơi"
          className="flex flex-wrap items-center gap-1 p-1 bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl"
        >
          {GAME_OPTIONS.map((game) => {
            const Icon = game.icon;
            const active = selectedGame === game.id;
            return (
              <button
                key={game.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedGame(game.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                  active
                    ? game.theme.tabActiveClass
                    : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/80'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{game.title}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => openAssistantPanel('play')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] border border-[#7DD3FC] hover:bg-[#BAE6FD] rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Trợ giúp Bubo</span>
        </button>
      </div>

      {selectedGame === 'memory' ? (
        <MemoryMatchGame items={items} deckTitle={deckTitle} uid={uid} />
      ) : selectedGame === 'boss' ? (
        <WordBossGame items={items} deckTitle={deckTitle} uid={uid} />
      ) : selectedGame === 'blitz' ? (
        <WordBlitzGame items={items} deckTitle={deckTitle} uid={uid} />
      ) : selectedGame === 'rain' ? (
        <WordRainGame items={items} deckTitle={deckTitle} uid={uid} />
      ) : (
        <WordScrambleGame items={items} deckTitle={deckTitle} uid={uid} />
      )}
    </div>
  );
}
