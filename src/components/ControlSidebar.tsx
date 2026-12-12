import { RotateCcw, Shuffle, Volume2 } from 'lucide-react';
import { VocabDeck, VocabItem } from '../data/flyersDecks';
import { Direction } from './TypingQuiz';

interface ControlSidebarProps {
  activeDeck: VocabDeck;
  items: VocabItem[];
  currentIndex: number;
  direction: Direction;
  shuffled: boolean;
  autoSpeak: boolean;
  score: number;
  streak: number;
  bestScore: number;
  answeredIds: Record<string, 'correct' | 'wrong'>;
  masteryMap: Record<string, boolean>;
  onDirectionChange: (dir: Direction) => void;
  onToggleShuffle: () => void;
  onToggleAutoSpeak: () => void;
  onRestart: () => void;
  onJumpToIndex: (idx: number) => void;
}

export function ControlSidebar({
  activeDeck,
  items,
  currentIndex,
  direction,
  shuffled,
  autoSpeak,
  score,
  streak,
  bestScore,
  answeredIds,
  masteryMap,
  onDirectionChange,
  onToggleShuffle,
  onToggleAutoSpeak,
  onRestart,
  onJumpToIndex,
}: ControlSidebarProps) {
  const masteredInDeck = items.filter((item) => masteryMap[item.id]).length;

  return (
    <aside className="space-y-4 sm:space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">Thành tích lượt này</h2>
          <span className="text-xs text-slate-500 tabular-nums">
            Kỷ lục: {bestScore}/{items.length}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4">
          <div>
            <p className="text-xs text-slate-500">Điểm số</p>
            <p className="mt-0.5 text-xl font-bold text-[#1769AA] tabular-nums">{score}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Chuỗi đúng</p>
            <p className="mt-0.5 text-xl font-bold text-slate-900 tabular-nums">{streak}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Đã thuộc</p>
            <p className="mt-0.5 text-xl font-bold text-emerald-700 tabular-nums">
              {masteredInDeck}/{items.length}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 sm:space-y-5">
        <div>
          <p className="text-xs font-medium text-slate-500">Bộ từ vựng đang học</p>
          <h2 className="mt-1 text-sm font-bold text-slate-900">{activeDeck.title}</h2>
          {activeDeck.subtitle && (
            <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
              {activeDeck.subtitle}
            </p>
          )}
        </div>

        <div className="border-t border-slate-100 pt-4">
          <p className="text-sm font-bold text-slate-900">Chiều luyện tập</p>
          <div className="mt-2 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => onDirectionChange('vi-to-en')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                direction === 'vi-to-en'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Việt → Anh
            </button>
            <button
              type="button"
              onClick={() => onDirectionChange('en-to-vi')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                direction === 'en-to-vi'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Anh → Việt
            </button>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4 space-y-2.5">
          <button
            type="button"
            onClick={onToggleShuffle}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium rounded-lg border transition-colors ${
              shuffled
                ? 'bg-[#1769AA]/10 border-[#1769AA]/30 text-[#1769AA]'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Shuffle className="w-4 h-4" />
              Xáo trộn thứ tự từ
            </span>
            <span>{shuffled ? 'Đang bật' : 'Đang tắt'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleAutoSpeak}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium rounded-lg border transition-colors ${
              autoSpeak
                ? 'bg-[#1769AA]/10 border-[#1769AA]/30 text-[#1769AA]'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Volume2 className="w-4 h-4" />
              Tự động đọc phát âm
            </span>
            <span>{autoSpeak ? 'Đang bật' : 'Đang tắt'}</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Làm lại lượt này
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">Danh sách câu</h2>
          <span className="text-xs text-slate-500 tabular-nums">
            {Math.min(currentIndex + 1, items.length)}/{items.length}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-6 sm:grid-cols-8 lg:grid-cols-6 gap-1.5">
          {items.map((item, idx) => {
            const isCurrent = idx === currentIndex;
            const status = answeredIds[item.id];
            let btnClass =
              'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300';

            if (status === 'correct') {
              btnClass = 'bg-emerald-50 text-emerald-800 border-emerald-200';
            } else if (status === 'wrong') {
              btnClass = 'bg-rose-50 text-rose-800 border-rose-200';
            }

            if (isCurrent) {
              btnClass = 'bg-[#1769AA] text-white border-[#1769AA]';
            }

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onJumpToIndex(idx)}
                title={`${idx + 1}. ${item.vi} — ${item.en}`}
                className={`h-9 sm:h-8 text-xs font-mono font-medium border rounded-md transition-colors tabular-nums ${btnClass}`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
