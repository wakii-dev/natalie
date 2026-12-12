import { Flame, RotateCcw, Shuffle, Star, Volume2 } from 'lucide-react';
import { VocabDeck, VocabItem } from '../data/flyersDecks';
import { CloudCompanionState } from '../utils/firestoreSync';
import { getCompanionStage, getEffectiveStreakInfo } from '../utils/companion';
import { CompanionMascot } from './CompanionMascot';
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
  companion?: CloudCompanionState;
  availableDecks?: VocabDeck[];
  onSelectDeck?: (deck: VocabDeck) => void;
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
  companion,
  availableDecks,
  onSelectDeck,
  onDirectionChange,
  onToggleShuffle,
  onToggleAutoSpeak,
  onRestart,
  onJumpToIndex,
}: ControlSidebarProps) {
  const masteredInDeck = items.filter((item) => masteryMap[item.id]).length;
  const stageInfo = companion ? getCompanionStage(companion.xp) : null;
  const streakInfo = companion ? getEffectiveStreakInfo(companion) : null;

  const cheerLine = (() => {
    if (items.length > 0 && masteredInDeck >= items.length) {
      return 'Tuyệt vời! Bạn đã thuộc hết bộ từ này (+30 XP)!';
    }
    if (streak >= 5) {
      return `Chuỗi ${streak} câu đúng liên tiếp! Tiếp tục phát huy nhé!`;
    }
    if (streak >= 1) {
      return 'Làm tốt lắm! Mỗi từ thuộc thêm giúp mình thêm +5 XP.';
    }
    return 'Cùng luyện từ mới để tích XP và giữ chuỗi ngày học nhé!';
  })();

  return (
    <aside className="space-y-4 sm:space-y-5 lg:max-h-[calc(100vh-5.75rem)] lg:overflow-y-auto lg:pr-1">
      {companion && stageInfo && streakInfo && (
        <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-[#F5EFE2] border border-[#E6DEC8] flex items-center justify-center shrink-0">
              <CompanionMascot
                type={companion.companionType}
                level={stageInfo.stage.level}
                mood={streak >= 3 ? 'celebrating' : streak >= 1 ? 'happy' : 'reminding'}
                size="sm"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="font-display text-sm font-bold text-[#182945] truncate">
                  {companion.companionName}
                </p>
                <span className="text-[11px] font-semibold text-[#1769AA] whitespace-nowrap">
                  Cấp {stageInfo.stage.level}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-3 text-xs text-[#5A6577] tabular-nums">
                <span className="inline-flex items-center gap-1 font-semibold text-[#B45309]">
                  <Flame className="w-3.5 h-3.5 text-[#D97706]" />
                  {streakInfo.displayStreak} ngày
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#1769AA]">
                  <Star className="w-3.5 h-3.5 text-[#1769AA]" />
                  {companion.xp} XP
                </span>
              </div>
            </div>
          </div>
          <p className="mt-3 text-xs text-[#5A6577] leading-relaxed bg-[#FBF8F1] border border-[#E6DEC8] rounded-xl px-3 py-2">
            {cheerLine}
          </p>
        </div>
      )}

      <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold text-[#182945]">Thành tích lượt này</h2>
          <span className="text-xs text-[#5A6577] tabular-nums">
            Kỷ lục: {bestScore}/{items.length}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-[#E6DEC8] pt-4">
          <div>
            <p className="text-xs text-[#5A6577]">Điểm số</p>
            <p className="mt-0.5 text-xl font-bold text-[#1769AA] tabular-nums">{score}</p>
          </div>
          <div>
            <p className="text-xs text-[#5A6577]">Chuỗi đúng</p>
            <p className="mt-0.5 text-xl font-bold text-[#182945] tabular-nums">{streak}</p>
          </div>
          <div>
            <p className="text-xs text-[#5A6577]">Đã thuộc</p>
            <p className="mt-0.5 text-xl font-bold text-[#158D64] tabular-nums">
              {masteredInDeck}/{items.length}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-4 sm:p-5 space-y-4 sm:space-y-5">
        <div>
          <p className="text-xs font-medium text-[#5A6577]">Bộ từ vựng đang học</p>
          <h2 className="mt-1 font-display text-sm font-bold text-[#182945]">{activeDeck.title}</h2>
          {activeDeck.subtitle && (
            <p className="mt-1.5 text-xs text-[#5A6577] leading-relaxed">
              {activeDeck.subtitle}
            </p>
          )}
          {availableDecks && availableDecks.length > 1 && onSelectDeck && (
            <div className="mt-3">
              <label htmlFor="sidebar-deck-select" className="sr-only">
                Đổi bộ từ vựng
              </label>
              <select
                id="sidebar-deck-select"
                value={activeDeck.id}
                onChange={(e) => {
                  const next =
                    availableDecks.find((d) => d.id === e.target.value) || activeDeck;
                  if (next && next.id !== activeDeck.id) {
                    onSelectDeck(next);
                  }
                }}
                className="w-full px-3 py-2 text-xs font-semibold bg-[#FBF8F1] border border-[#D8CEB8] rounded-xl text-[#182945] focus:outline-none focus:border-[#1769AA] truncate"
              >
                {!availableDecks.some((d) => d.id === activeDeck.id) && (
                  <option value={activeDeck.id}>
                    {activeDeck.title} ({activeDeck.items.length} từ)
                  </option>
                )}
                {availableDecks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({d.items.length} từ)
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="border-t border-[#E6DEC8] pt-4">
          <p className="font-display text-sm font-bold text-[#182945]">Chiều luyện tập</p>
          <div className="mt-2 grid grid-cols-2 gap-1 p-1 bg-[#F5EFE2] rounded-xl">
            <button
              type="button"
              onClick={() => onDirectionChange('vi-to-en')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                direction === 'vi-to-en'
                  ? 'bg-[#FFFDF8] text-[#182945] shadow-xs'
                  : 'text-[#5A6577] hover:text-[#182945]'
              }`}
            >
              Việt → Anh
            </button>
            <button
              type="button"
              onClick={() => onDirectionChange('en-to-vi')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                direction === 'en-to-vi'
                  ? 'bg-[#FFFDF8] text-[#182945] shadow-xs'
                  : 'text-[#5A6577] hover:text-[#182945]'
              }`}
            >
              Anh → Việt
            </button>
          </div>
        </div>

        <div className="border-t border-[#E6DEC8] pt-4 space-y-2.5">
          <button
            type="button"
            onClick={onToggleShuffle}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-semibold rounded-xl border transition-colors ${
              shuffled
                ? 'bg-[#E8F3FC] border-[#1769AA]/35 text-[#1769AA]'
                : 'bg-[#FFFDF8] border-[#E6DEC8] text-[#182945] hover:bg-[#F5EFE2]'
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
            className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-semibold rounded-xl border transition-colors ${
              autoSpeak
                ? 'bg-[#E8F3FC] border-[#1769AA]/35 text-[#1769AA]'
                : 'bg-[#FFFDF8] border-[#E6DEC8] text-[#182945] hover:bg-[#F5EFE2]'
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
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-[#182945] bg-[#F5EFE2] hover:bg-[#EDE4D2] rounded-xl transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Làm lại lượt này
          </button>
        </div>
      </div>

      <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold text-[#182945]">Danh sách câu</h2>
          <span className="text-xs text-[#5A6577] tabular-nums">
            {Math.min(currentIndex + 1, items.length)}/{items.length}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-6 sm:grid-cols-8 lg:grid-cols-6 gap-1.5">
          {items.map((item, idx) => {
            const isCurrent = idx === currentIndex;
            const status = answeredIds[item.id];
            let btnClass =
              'bg-[#FBF8F1] text-[#5A6577] border-[#E6DEC8] hover:border-[#C9BEA4]';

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
                className={`h-9 sm:h-8 text-xs font-mono font-medium border rounded-lg transition-colors tabular-nums ${btnClass}`}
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
