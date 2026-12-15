import { ReactNode, useEffect, useRef, useState } from 'react';
import { Award, Flame, X } from 'lucide-react';
import { playStreakMilestoneFx } from '../utils/soundFx';
import { BrandLogo } from './BrandLogo';
import { StreakConfettiBurst } from './StreakConfettiBurst';

export type PracticeMode = 'typing' | 'dictation' | 'choice' | 'flashcards' | 'wordbank' | 'video' | 'game';

interface HeaderProps {
  mode: PracticeMode;
  streak?: number;
  onModeChange: (mode: PracticeMode) => void;
  onRestart: () => void;
  onGoHome?: () => void;
  homeLabel?: string;
}

interface NavItemConfig {
  id: PracticeMode;
  label: string;
  baseClass: string;
  hoverClass: string;
  activeClass: string;
  icon: ReactNode;
}

const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'typing',
    label: 'Gõ từ',
    baseClass: 'border-[#0878d1] bg-[#e4f5ff] text-[#07539b]',
    hoverClass:
      'hover:shadow-[0_5px_14px_rgba(8,120,209,0.24)] focus-visible:shadow-[0_5px_14px_rgba(8,120,209,0.24)]',
    activeClass:
      'shadow-[inset_0_0_0_1px_#0878d1,0_3px_10px_rgba(8,120,209,0.18)]',
        icon: (
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="w-4 h-4 shrink-0 stroke-current fill-none"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="4" width="18" height="15" rx="2" />
            <path d="M7 8h1M11 8h1M15 8h1M7 12h1M11 12h1M15 12h1M8 16h8" />
          </svg>
        ),
  },
  {
    id: 'dictation',
    label: 'Nghe chính tả',
    baseClass: 'border-[#ed2455] bg-[#fff0f4] text-[#a51439]',
    hoverClass:
      'hover:shadow-[0_3px_10px_rgba(237,36,85,0.22)] focus-visible:shadow-[0_3px_10px_rgba(237,36,85,0.22)]',
    activeClass:
      'shadow-[inset_0_0_0_1px_#ed2455,0_2px_8px_rgba(237,36,85,0.2)]',
    icon: (
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="w-4 h-4 shrink-0 stroke-current fill-none"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 13v-2a8 8 0 0 1 16 0v2" />
        <rect x="3" y="12" width="4" height="7" rx="2" />
        <rect x="17" y="12" width="4" height="7" rx="2" />
        <path d="M19 19c-.5 2-2 2.5-5 2.5" />
      </svg>
    ),
  },
  {
    id: 'choice',
    label: 'Trắc nghiệm',
    baseClass: 'border-[#e8a400] bg-[#fff8dc] text-[#805400]',
    hoverClass:
      'hover:shadow-[0_3px_10px_rgba(232,164,0,0.22)] focus-visible:shadow-[0_3px_10px_rgba(232,164,0,0.22)]',
    activeClass:
      'shadow-[inset_0_0_0_1px_#e8a400,0_2px_8px_rgba(232,164,0,0.2)]',
    icon: (
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="w-4 h-4 shrink-0 stroke-current fill-none"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M9 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9" />
        <path d="m7 12 4 4L22 5" />
      </svg>
    ),
  },
  {
    id: 'flashcards',
    label: 'Thẻ ghi nhớ',
    baseClass: 'border-[#25bd42] bg-[#edfff0] text-[#087526]',
    hoverClass:
      'hover:shadow-[0_3px_10px_rgba(37,189,66,0.22)] focus-visible:shadow-[0_3px_10px_rgba(37,189,66,0.22)]',
    activeClass:
      'shadow-[inset_0_0_0_1px_#25bd42,0_2px_8px_rgba(37,189,66,0.2)]',
    icon: (
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="w-4 h-4 shrink-0 stroke-current fill-none"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
      </svg>
    ),
  },
  {
    id: 'wordbank',
    label: 'Danh sách từ',
    baseClass: 'border-[#9635ed] bg-[#f6edff] text-[#53149a]',
    hoverClass:
      'hover:shadow-[0_3px_10px_rgba(150,53,237,0.22)] focus-visible:shadow-[0_3px_10px_rgba(150,53,237,0.22)]',
    activeClass:
      'shadow-[inset_0_0_0_1px_#9635ed,0_2px_8px_rgba(150,53,237,0.2)]',
    icon: (
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="w-4 h-4 shrink-0 stroke-current fill-none"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M9 6h12M9 12h12M9 18h12" />
        <path d="M3 6h.01M3 12h.01M3 18h.01" strokeWidth={3} />
      </svg>
    ),
  },
  {
    id: 'video',
    label: 'Video',
    baseClass: 'border-[#0891b2] bg-[#ecfeff] text-[#155e75]',
    hoverClass:
      'hover:shadow-[0_3px_10px_rgba(8,145,178,0.22)] focus-visible:shadow-[0_3px_10px_rgba(8,145,178,0.22)]',
    activeClass:
      'shadow-[inset_0_0_0_1px_#0891b2,0_2px_8px_rgba(8,145,178,0.2)]',
    icon: (
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="w-4 h-4 shrink-0 stroke-current fill-none"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="2" y="4" width="20" height="16" rx="3" />
        <path d="m10 9 5 3-5 3V9Z" />
      </svg>
    ),
  },
  {
    id: 'game',
    label: 'Game',
    baseClass: 'border-[#ea580c] bg-[#fff7ed] text-[#9a3412]',
    hoverClass:
      'hover:shadow-[0_3px_10px_rgba(234,88,12,0.22)] focus-visible:shadow-[0_3px_10px_rgba(234,88,12,0.22)]',
    activeClass:
      'shadow-[inset_0_0_0_1px_#ea580c,0_2px_8px_rgba(234,88,12,0.2)]',
    icon: (
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="w-3.5 h-3.5 xl:w-4 xl:h-4 shrink-0 stroke-current fill-none"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <line x1="6" y1="11" x2="10" y2="11" />
        <line x1="8" y1="9" x2="8" y2="13" />
        <line x1="15" y1="12" x2="15.01" y2="12" />
        <line x1="18" y1="10" x2="18.01" y2="10" />
        <path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z" />
      </svg>
    ),
  },
];

export function Header({
  mode,
  streak,
  onModeChange,
  onRestart,
  onGoHome,
  homeLabel = 'Trang chủ',
}: HeaderProps) {
  const hasStreak = typeof streak === 'number';
  const streakCount = hasStreak ? Math.max(0, streak) : 0;
  const isMilestone = hasStreak && streakCount >= 5;
  const badgeRef = useRef<HTMLDivElement | null>(null);
  const prevStreakRef = useRef<number>(streakCount);
  const isFirstMountRef = useRef<boolean>(true);
  const bannerTimerRef = useRef<number | null>(null);
  const confettiTimerRef = useRef<number | null>(null);
  const [pulseBurst, setPulseBurst] = useState<boolean>(false);
  const [showConfetti, setShowConfetti] = useState<boolean>(false);
  const [confettiOrigin, setConfettiOrigin] = useState<{ x: number; y: number } | null>(null);
  const [burstKey, setBurstKey] = useState<number>(0);
  const [showMilestoneBanner, setShowMilestoneBanner] = useState<boolean>(false);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
      if (confettiTimerRef.current !== null) {
        window.clearTimeout(confettiTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const prev = prevStreakRef.current;
    prevStreakRef.current = streakCount;

    if (!hasStreak || streakCount < 5) {
      setPulseBurst(false);
      setShowConfetti(false);
      setShowMilestoneBanner(false);
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = null;
      }
      if (confettiTimerRef.current !== null) {
        window.clearTimeout(confettiTimerRef.current);
        confettiTimerRef.current = null;
      }
      isFirstMountRef.current = false;
      return;
    }

    const crossedMilestone5 = !isFirstMountRef.current && prev < 5 && streakCount >= 5;
    const hitMilestone5 =
      (isFirstMountRef.current && streakCount >= 5) || crossedMilestone5;
    if (hitMilestone5) {
      if (crossedMilestone5) {
        playStreakMilestoneFx();
      }
      setShowMilestoneBanner(true);
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
      bannerTimerRef.current = window.setTimeout(() => {
        setShowMilestoneBanner(false);
        bannerTimerRef.current = null;
      }, 4000);
    }

    const shouldBurst = isFirstMountRef.current || streakCount > prev;
    isFirstMountRef.current = false;
    if (!shouldBurst) return;

    setPulseBurst(false);
    let timerId: number | undefined;
    const rafId = window.requestAnimationFrame(() => {
      const rect = badgeRef.current?.getBoundingClientRect();
      if (rect && (rect.width > 0 || rect.height > 0)) {
        setConfettiOrigin({
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        });
      }
      setBurstKey((k) => k + 1);
      setPulseBurst(true);
      setShowConfetti(true);

      timerId = window.setTimeout(() => {
        setPulseBurst(false);
      }, 950);

      if (confettiTimerRef.current !== null) {
        window.clearTimeout(confettiTimerRef.current);
      }
      confettiTimerRef.current = window.setTimeout(() => {
        setShowConfetti(false);
        confettiTimerRef.current = null;
      }, 1500);
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [hasStreak, streakCount]);

  return (
    <>
      {showConfetti && (
        <StreakConfettiBurst burstKey={burstKey} origin={confettiOrigin} />
      )}

      {showMilestoneBanner && (
        <div
          role="status"
          aria-live="polite"
          data-testid="streak-milestone-banner"
          className="fixed top-3 sm:top-4 inset-x-0 z-50 flex justify-center px-3 pointer-events-none"
        >
          <div className="atelier-banner-slide-in pointer-events-auto inline-flex items-center gap-2.5 sm:gap-3 px-3.5 sm:px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#FFFBEB] via-[#FEF3C7] to-[#FFEDD5] border-2 border-[#F59E0B] text-[#78350F] shadow-[0_14px_34px_-8px_rgba(245,158,11,0.45)] max-w-full">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#EA580C] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Award className="w-4 h-4" aria-hidden="true" />
            </span>
            <p className="font-display text-xs sm:text-sm font-extrabold tracking-tight">
              Streak Milestone 5! Fantastic job!
            </p>
            <button
              type="button"
              onClick={() => {
                setShowMilestoneBanner(false);
                if (bannerTimerRef.current !== null) {
                  window.clearTimeout(bannerTimerRef.current);
                  bannerTimerRef.current = null;
                }
              }}
              aria-label="Đóng thông báo cột mốc chuỗi"
              className="p-1 rounded-lg text-[#B45309] hover:text-[#78350F] hover:bg-[#FDE68A]/60 transition-colors shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-xs border-b border-[#DCE7F5]">
      <div className="max-w-[1200px] mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2 xl:gap-4">
        <button
          type="button"
          onClick={() => (onGoHome ? onGoHome() : onModeChange('typing'))}
          className="whitespace-nowrap shrink-0 text-left"
        >
          <BrandLogo size="sm" />
        </button>

        <nav
          aria-label="Điều hướng học từ vựng"
          className="hidden lg:flex items-center justify-center gap-1.5 xl:gap-2"
        >
          {NAV_ITEMS.map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={(e) => {
                  if (e.detail > 0) e.currentTarget.blur();
                  onModeChange(item.id);
                }}
                className={`inline-flex items-center justify-center gap-1 xl:gap-1.5 px-2.5 xl:px-3 py-1.5 border rounded-xl text-[11px] xl:text-xs font-bold whitespace-nowrap shrink-0 transition-all focus-visible:outline-none ${
                  item.baseClass
                } ${item.hoverClass} ${
                  active ? `${item.activeClass} -translate-y-px` : 'opacity-85 hover:opacity-100'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {hasStreak && (
            <div
              ref={badgeRef}
              role="status"
              aria-live="polite"
              data-testid="header-streak-badge"
              data-streak-milestone={isMilestone ? 'true' : 'false'}
              title={
                isMilestone
                  ? `Chuỗi ${streakCount} câu đúng liên tiếp — Đạt mốc xuất sắc!`
                  : `Chuỗi ${streakCount} câu đúng liên tiếp`
              }
              aria-label={`Chuỗi ${streakCount} câu đúng liên tiếp`}
              className={`relative inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 border rounded-xl text-xs xl:text-sm font-extrabold tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                isMilestone
                  ? 'bg-gradient-to-r from-[#FEF3C7] to-[#FFEDD5] border-[#F59E0B] text-[#B45309]'
                  : streakCount > 0
                  ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
                  : 'bg-[#F8FBFF] border-[#DCE7F5] text-[#64748B]'
              } ${
                pulseBurst
                  ? 'atelier-streak-bounce-pulse'
                  : isMilestone
                  ? 'atelier-streak-milestone-pulse'
                  : ''
              }`}
            >
              <Flame
                aria-hidden="true"
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                  isMilestone
                    ? 'text-[#EA580C] fill-[#F59E0B]/40 atelier-flame-flicker'
                    : streakCount > 0
                    ? 'text-[#D97706] fill-[#F59E0B]/20'
                    : 'text-[#94A3B8]'
                }`}
              />
              <span>{streakCount}</span>
            </div>
          )}
          {onGoHome && (
            <button
              type="button"
              onClick={onGoHome}
              className="px-2 sm:px-2.5 xl:px-3 py-1.5 text-[11px] sm:text-xs xl:text-sm font-bold text-[#334155] bg-white border border-[#DCE7F5] rounded-xl hover:border-[#7DD3FC] hover:text-[#0369A1] transition-colors whitespace-nowrap shrink-0"
            >
              {homeLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onRestart}
            className="px-2 sm:px-2.5 xl:px-3.5 py-1.5 text-[11px] sm:text-xs xl:text-sm font-bold text-[#0369A1] bg-[#E0F2FE] border border-[#7DD3FC] rounded-xl hover:bg-[#BAE6FD] transition-colors whitespace-nowrap shrink-0"
          >
            Làm lại từ đầu
          </button>
        </div>
      </div>

      <nav
        aria-label="Điều hướng học từ vựng trên di động"
        className="lg:hidden border-t border-[#DCE7F5] bg-[#F8FBFF]/95 px-3 sm:px-6 py-1.5 flex items-center justify-start sm:justify-center gap-1.5 overflow-x-auto"
      >
        {NAV_ITEMS.map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onModeChange(item.id);
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 border rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all focus-visible:outline-none ${
                item.baseClass
              } ${item.hoverClass} ${
                active ? item.activeClass : 'opacity-85 hover:opacity-100'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </header>
    </>
  );
}

