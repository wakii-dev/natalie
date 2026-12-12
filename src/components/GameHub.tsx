import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Gamepad2,
  Layers,
  Play,
  Puzzle,
  ShieldAlert,
  Swords,
  Zap,
} from 'lucide-react';
import { VocabItem } from '../data/flyersDecks';
import { emitLiveActivityEvent } from '../utils/petBridge';
import { MemoryMatchGame } from './MemoryMatchGame';
import { WordBlitzGame } from './WordBlitzGame';
import { WordBossGame } from './WordBossGame';
import { WordRainGame } from './WordRainGame';
import { WordScrambleGame } from './WordScrambleGame';

interface GameHubProps {
  items: VocabItem[];
  deckTitle: string;
}

type SelectedGame = 'memory' | 'boss' | 'blitz' | 'rain' | 'scramble' | null;

const GAME_OPTIONS = [
  {
    id: 'memory' as const,
    numberLabel: 'Game 01',
    title: 'Lật Thẻ Ghép Cặp',
    subtitle: 'Memory Flip & Nối cặp siêu tốc',
    description:
      'Tìm và ghép đôi thẻ Tiếng Anh – Tiếng Việt (kèm hình minh họa) để rèn trí nhớ và tạo chuỗi Combo.',
    accentBg: 'bg-emerald-50 border-emerald-200 hover:border-emerald-400',
    iconBg: 'bg-emerald-600 text-white',
    btnClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    tabActiveClass: 'bg-white text-emerald-700 shadow-sm',
    icon: Layers,
  },
  {
    id: 'boss' as const,
    numberLabel: 'Game 02',
    title: 'Đấu Boss Đoán Chữ',
    subtitle: 'Boss Battle × Đoán chữ bí ẩn',
    description:
      'Dựa vào nghĩa tiếng Việt và IPA để mở khóa từng chữ cái, tung đòn chí mạng hạ gục Boss.',
    accentBg: 'bg-orange-50 border-orange-200 hover:border-orange-400',
    iconBg: 'bg-orange-600 text-white',
    btnClass: 'bg-orange-600 hover:bg-orange-700 text-white',
    tabActiveClass: 'bg-white text-orange-700 shadow-sm',
    icon: Swords,
  },
  {
    id: 'blitz' as const,
    numberLabel: 'Game 03',
    title: 'Đua Tốc Độ 60s',
    subtitle: 'Word Blitz Arcade · Fever x3',
    description:
      'Phản xạ nhanh trong thời gian giới hạn, tích chuỗi đúng để bật Fever nhân điểm và nhận thêm giây thưởng.',
    accentBg: 'bg-indigo-50 border-indigo-200 hover:border-indigo-400',
    iconBg: 'bg-indigo-600 text-white',
    btnClass: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    tabActiveClass: 'bg-white text-indigo-700 shadow-sm',
    icon: Zap,
  },
  {
    id: 'rain' as const,
    numberLabel: 'Game 04',
    title: 'Mưa Từ Vựng',
    subtitle: 'Phòng Thủ Căn Cứ · Đóng băng',
    description:
      'Chặn đứng các viên từ tiếng Anh đang rơi xuống lá chắn theo đúng nghĩa tiếng Việt trước khi chạm đất.',
    accentBg: 'bg-sky-50 border-sky-200 hover:border-sky-400',
    iconBg: 'bg-sky-600 text-white',
    btnClass: 'bg-sky-600 hover:bg-sky-700 text-white',
    tabActiveClass: 'bg-white text-sky-700 shadow-sm',
    icon: ShieldAlert,
  },
  {
    id: 'scramble' as const,
    numberLabel: 'Game 05',
    title: 'Xếp Chữ Thần Tốc',
    subtitle: 'Word Scramble · Ghép chữ & cụm từ',
    description:
      'Sắp xếp lại các chữ cái hoặc cụm từ bị xáo trộn để rèn trí nhớ chính tả và cấu trúc câu.',
    accentBg: 'bg-purple-50 border-purple-200 hover:border-purple-400',
    iconBg: 'bg-purple-600 text-white',
    btnClass: 'bg-purple-600 hover:bg-purple-700 text-white',
    tabActiveClass: 'bg-white text-purple-700 shadow-sm',
    icon: Puzzle,
  },
];

export function GameHub({ items, deckTitle }: GameHubProps) {
  const [selectedGame, setSelectedGame] = useState<SelectedGame>(null);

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
    return (
      <section className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-5 sm:p-7">
        <div className="max-w-3xl mx-auto">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#1769AA]">
              <Gamepad2 className="w-4 h-4" />
              <span>Khu vực trò chơi</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#5A6577]">{items.length} từ</span>
            </div>
            <h1 className="mt-1 font-display text-xl sm:text-2xl font-extrabold text-[#182945]">
              Chọn trò chơi ôn tập từ vựng
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#5A6577]">
              Bộ từ hiện tại: <span className="font-semibold text-[#182945]">{deckTitle}</span>
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {GAME_OPTIONS.map((game, idx) => {
              const Icon = game.icon;
              const isOddLast = idx === GAME_OPTIONS.length - 1 && GAME_OPTIONS.length % 2 === 1;

              return (
                <div
                  key={game.id}
                  className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between transition-colors ${
                    game.accentBg
                  } ${isOddLast ? 'sm:col-span-2' : ''}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${game.iconBg}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold text-slate-500 tabular-nums">
                        {game.numberLabel}
                      </span>
                    </div>

                    <h2 className="mt-3.5 text-base sm:text-lg font-extrabold text-slate-900">
                      {game.title}
                    </h2>
                    <p className="mt-0.5 text-xs font-semibold text-slate-600">
                      {game.subtitle}
                    </p>
                    <p className="mt-2 text-xs sm:text-sm text-slate-700 leading-relaxed">
                      {game.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedGame(game.id)}
                    className={`mt-4 w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-colors whitespace-nowrap ${game.btnClass}`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Chơi ngay
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-3">
      <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setSelectedGame(null)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#182945] bg-[#F5EFE2] hover:bg-[#EDE4D2] rounded-xl transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Danh sách game
        </button>

        <div
          role="tablist"
          aria-label="Chọn game đang chơi"
          className="flex flex-wrap items-center gap-1 p-1 bg-[#F5EFE2] rounded-xl"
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
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold rounded-md transition-colors whitespace-nowrap ${
                  active ? game.tabActiveClass : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {game.title}
              </button>
            );
          })}
        </div>
      </div>

      {selectedGame === 'memory' ? (
        <MemoryMatchGame items={items} deckTitle={deckTitle} />
      ) : selectedGame === 'boss' ? (
        <WordBossGame items={items} deckTitle={deckTitle} />
      ) : selectedGame === 'blitz' ? (
        <WordBlitzGame items={items} deckTitle={deckTitle} />
      ) : selectedGame === 'rain' ? (
        <WordRainGame items={items} deckTitle={deckTitle} />
      ) : (
        <WordScrambleGame items={items} deckTitle={deckTitle} />
      )}
    </div>
  );
}
