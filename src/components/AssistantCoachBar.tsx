import { Gamepad2, HelpCircle, MessageCircleHeart, Sparkles, Volume2 } from 'lucide-react';
import { VocabItem } from '../data/flyersDecks';
import {
  SelectedMinigameId,
  launchMinigame,
  openAssistantPanel,
} from '../utils/petBridge';
import { speakEnglish } from '../utils/speech';

interface AssistantCoachBarProps {
  companionName?: string;
  headline: string;
  tip: string;
  badgeText?: string;
  tone?: 'coach' | 'good' | 'encourage';
  word?: VocabItem | null;
  hintLabel?: string;
  hintDisabled?: boolean;
  onHint?: () => void;
  assistButton?: {
    label: string;
    onClick: () => void;
    disabled?: boolean;
  };
  quickGameId?: SelectedMinigameId;
  quickGameLabel?: string;
}

export function AssistantCoachBar({
  companionName = 'Bubo',
  headline,
  tip,
  badgeText,
  tone = 'coach',
  word,
  hintLabel = 'Gợi ý bước tiếp',
  hintDisabled = false,
  onHint,
  assistButton,
  quickGameId,
  quickGameLabel,
}: AssistantCoachBarProps) {
  const containerClass =
    tone === 'good'
      ? 'bg-gradient-to-r from-[#ECFDF5] via-[#F0FDF4] to-[#EFF8FF] border-[#86EFAC]'
      : tone === 'encourage'
      ? 'bg-gradient-to-r from-[#FFFBEB] via-[#FEF3C7]/60 to-[#EFF8FF] border-[#FCD34D]'
      : 'bg-gradient-to-r from-[#EFF8FF] via-[#F8FBFF] to-[#FFFDF4] border-[#BAE6FD]';

  const handleAskBubo = () => {
    const prompt = word
      ? `${companionName} ơi, giải thích giúp mình cách nhớ từ "${word.en}" (nghĩa "${word.vi}") và đặt một câu Flyers ngắn nhé!`
      : `${companionName} ơi, hướng dẫn giúp mình bài này với!`;
    openAssistantPanel('chat', prompt);
  };

  return (
    <div
      role="region"
      aria-label={`Trợ lý ${companionName} hướng dẫn`}
      className={`rounded-2xl border px-3.5 py-3 sm:px-4 sm:py-3.5 transition-colors ${containerClass}`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#0EA5E9] to-[#2563EB] text-white flex items-center justify-center shrink-0 shadow-xs">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-xs sm:text-sm font-extrabold text-[#0F2744]">
                {headline}
              </span>
              {badgeText && (
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-lg bg-white/90 border border-[#BFDBFE] text-[#0369A1]">
                  {badgeText}
                </span>
              )}
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">{tip}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {word && (
            <button
              type="button"
              onClick={() => speakEnglish(word.en, 0.72)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-[#0369A1] bg-white hover:bg-[#E0F2FE] border border-[#BAE6FD] rounded-xl transition-colors whitespace-nowrap"
              title="Nghe chậm 0.7x cùng trợ lý"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Nghe chậm</span>
            </button>
          )}

          {onHint && (
            <button
              type="button"
              disabled={hintDisabled}
              onClick={onHint}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-[#B45309] bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#FCD34D] rounded-xl transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>{hintLabel}</span>
            </button>
          )}

          {assistButton && (
            <button
              type="button"
              disabled={assistButton.disabled}
              onClick={assistButton.onClick}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-2xs transition-all disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{assistButton.label}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleAskBubo}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-[#4C1D95] bg-[#F5F3FF] hover:bg-[#EDE9FE] border border-[#DDD6FE] rounded-xl transition-colors whitespace-nowrap"
          >
            <MessageCircleHeart className="w-3.5 h-3.5 text-[#7C3AED]" />
            <span>Hỏi {companionName}</span>
          </button>

          {quickGameId && (
            <button
              type="button"
              onClick={() => launchMinigame(quickGameId)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-[#065F46] bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#6EE7B7] rounded-xl transition-colors whitespace-nowrap"
            >
              <Gamepad2 className="w-3.5 h-3.5 text-[#059669]" />
              <span>{quickGameLabel || 'Đổi sang Game'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
