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
    <aside className="atelier-sidebar-scroll space-y-4 sm:space-y-5 lg:max-h-[calc(100vh-5.75rem)] lg:overflow-y-auto lg:pr-2 pb-1">
      {companion && stageInfo && streakInfo && (
        <div className="bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-4 sm:p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center shrink-0">
              <CompanionMascot
                type={companion.companionType}
                level={stageInfo.stage.level}
                mood={streak >= 3 ? 'celebrating' : streak >= 1 ? 'happy' : 'reminding'}
                size="sm"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="font-display text-sm font-extrabold text-[#0F2744] truncate">
                  {companion.companionName}
                </p>
                <span className="text-[11px] font-bold text-[#0284C7] whitespace-nowrap">
                  Cấp {stageInfo.stage.level}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-3 text-xs text-[#5A6577] tabular-nums">
                <span className="inline-flex items-center gap-1 font-bold text-[#B45309]">
                  <Flame className="w-3.5 h-3.5 text-[#D97706]" />
                  {streakInfo.displayStreak} ngày
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-bold text-[#0284C7]">
                  <Star className="w-3.5 h-3.5 text-[#0284C7]" />
                  {companion.xp} XP
                </span>
              </div>
            </div>
          </div>
          <p className="mt-3 text-xs text-[#5A6577] leading-relaxed bg-white/90 border border-[#DCE7F5] rounded-2xl px-3 py-2">
            {cheerLine}
          </p>
        </div>
      )}

      <div className="bg-white border border-[#DCE7F5] rounded-3xl p-4 sm:p-5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-extrabold text-[#0F2744]">Thành tích lượt này</h2>
          <span className="text-xs text-[#5A6577] tabular-nums font-semibold">
            Kỷ lục: {bestScore}/{items.length}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-[#DCE7F5] pt-4">
          <div>
            <p className="text-xs text-[#5A6577]">Điểm số</p>
            <p className="mt-0.5 text-xl font-extrabold text-[#0284C7] tabular-nums">{score}</p>
          </div>
          <div>
            <p className="text-xs text-[#5A6577]">Chuỗi đúng</p>
            <p className="mt-0.5 text-xl font-extrabold text-[#0F2744] tabular-nums">{streak}</p>
          </div>
          <div>
            <p className="text-xs text-[#5A6577]">Đã thuộc</p>
            <p className="mt-0.5 text-xl font-extrabold text-[#059669] tabular-nums">
              {masteredInDeck}/{items.length}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#DCE7F5] rounded-3xl p-4 sm:p-5 space-y-4 sm:space-y-5 shadow-xs">
        <div>
          <p className="text-xs font-bold text-[#64748B]">Bộ từ vựng đang học</p>
          <h2 className="mt-1 font-display text-sm font-extrabold text-[#0F2744]">{activeDeck.title}</h2>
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
                className="w-full px-3 py-2 text-xs font-bold bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl text-[#0F2744] focus:outline-none focus:border-[#0EA5E9] truncate"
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

        <div className="border-t border-[#DCE7F5] pt-4">
          <p className="font-display text-sm font-extrabold text-[#0F2744]">Chiều luyện tập</p>
          <div className="mt-2 grid grid-cols-2 gap-1 p-1 bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl">
            <button
              type="button"
              onClick={() => onDirectionChange('vi-to-en')}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                direction === 'vi-to-en'
                  ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                  : 'text-[#334155] hover:text-[#0369A1]'
              }`}
            >
              Việt → Anh
            </button>
            <button
              type="button"
              onClick={() => onDirectionChange('en-to-vi')}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                direction === 'en-to-vi'
                  ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                  : 'text-[#334155] hover:text-[#0369A1]'
              }`}
            >
              Anh → Việt
            </button>
          </div>
        </div>

        <div className="border-t border-[#DCE7F5] pt-4 space-y-2.5">
          <button
            type="button"
            onClick={onToggleShuffle}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-bold rounded-xl border transition-colors ${
              shuffled
                ? 'bg-[#E0F2FE] border-[#7DD3FC] text-[#0369A1]'
                : 'bg-[#F8FBFF] border-[#DCE7F5] text-[#0F2744] hover:border-[#BFDBFE]'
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
            className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-bold rounded-xl border transition-colors ${
              autoSpeak
                ? 'bg-[#E0F2FE] border-[#7DD3FC] text-[#0369A1]'
                : 'bg-[#F8FBFF] border-[#DCE7F5] text-[#0F2744] hover:border-[#BFDBFE]'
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
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Làm lại lượt này
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#DCE7F5] rounded-3xl p-4 sm:p-5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-extrabold text-[#0F2744]">Danh sách câu</h2>
          <span className="text-xs text-[#5A6577] tabular-nums font-semibold">
            {Math.min(currentIndex + 1, items.length)}/{items.length}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-6 sm:grid-cols-8 lg:grid-cols-6 gap-1.5">
          {items.map((item, idx) => {
            const isCurrent = idx === currentIndex;
            const status = answeredIds[item.id];
            let btnClass =
              'bg-[#F8FBFF] text-[#5A6577] border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1]';

            if (status === 'correct') {
              btnClass = 'bg-emerald-50 text-emerald-800 border-emerald-200';
            } else if (status === 'wrong') {
              btnClass = 'bg-rose-50 text-rose-800 border-rose-200';
            }

            if (isCurrent) {
              btnClass = 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white border-transparent shadow-xs';
            }

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onJumpToIndex(idx)}
                title={`${idx + 1}. ${item.vi} — ${item.en}`}
                className={`h-9 sm:h-8 text-xs font-mono font-bold border rounded-lg transition-all tabular-nums ${btnClass}`}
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
