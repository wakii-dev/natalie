import React from 'react';
import { Flame, CheckCircle2, Clock } from 'lucide-react';
import type { CompanionRingStats } from '../utils/companionRing';

interface StatusRingProps {
  stats: CompanionRingStats;
  compact?: boolean;
  className?: string;
}

export function StatusRing({ stats, compact = false, className = '' }: StatusRingProps) {
  const { streak, masteryPercent, dueCount } = stats;

  const size = 112;
  const center = size / 2;
  const radius = 44;
  const strokeWidth = 6.5;
  const circumference = 2 * Math.PI * radius;

  // 3 equal segments (102deg arc + 18deg gap = 120deg each)
  const sectorLength = circumference * (102 / 360);
  const gapDash = circumference - sectorLength;

  const streakRatio = streak <= 0 ? 0 : Math.min(1, Math.max(0.18, streak / 7));
  const masteryRatio =
    masteryPercent <= 0 ? 0 : Math.min(1, Math.max(0.08, masteryPercent / 100));
  const dueRatio = dueCount <= 0 ? 0 : Math.min(1, Math.max(0.18, dueCount / 12));

  const arcs = [
    {
      id: 'streak',
      rotation: -141,
      trackColor: 'rgba(15, 39, 68, 0.08)',
      fillColor: '#F59E0B',
      ratio: streakRatio,
    },
    {
      id: 'mastery',
      rotation: -21,
      trackColor: 'rgba(15, 39, 68, 0.08)',
      fillColor: '#10B981',
      ratio: masteryRatio,
    },
    {
      id: 'due',
      rotation: 99,
      trackColor: 'rgba(15, 39, 68, 0.08)',
      fillColor: '#0EA5E9',
      ratio: dueRatio,
    },
  ];

  const ringSvg = (
    <div
      className={`relative shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-105 ${
        compact ? 'w-[70px] h-[70px]' : 'w-28 h-28'
      }`}
    >
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full h-full drop-shadow-[0_2px_8px_rgba(14,165,233,0.18)]"
        aria-hidden="true"
      >
        {arcs.map((arc) => {
          const fillLength = sectorLength * arc.ratio;
          return (
            <g key={arc.id} transform={`rotate(${arc.rotation} ${center} ${center})`}>
              <circle
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke={arc.trackColor}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={`${sectorLength} ${gapDash}`}
              />
              {fillLength > 0 && (
                <circle
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="none"
                  stroke={arc.fillColor}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={`${fillLength} ${circumference}`}
                  className="transition-all duration-500 ease-out"
                />
              )}
            </g>
          );
        })}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
        <span
          className={`font-display font-extrabold text-[#0F2744] tabular-nums leading-none ${
            compact ? 'text-[15px]' : 'text-xl'
          }`}
        >
          {masteryPercent}%
        </span>
        <span className="mt-0.5 text-[9px] font-medium text-[#64748B] tracking-wide">
          Đã thuộc
        </span>
      </div>
    </div>
  );

  if (compact) {
    return (
      <div
        className={`flex items-center gap-3.5 ${className}`}
        aria-label={`Trạng thái học tập: chuỗi ${streak} ngày, thuộc ${masteryPercent} phần trăm, ${dueCount} từ cần ôn`}
      >
        {ringSvg}
        <div className="flex-1 min-w-0 divide-y divide-[#0F2744]/[0.07]">
          <div className="flex items-center justify-between gap-2 py-1 first:pt-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#334155] truncate">
              <Flame className="w-3.5 h-3.5 text-[#D97706] shrink-0 atelier-flame-flicker" />
              <span>Chuỗi ngày</span>
            </span>
            <span className="font-display text-xs font-extrabold text-[#0F2744] tabular-nums">
              {streak}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 py-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#475569] truncate">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] shrink-0" />
              <span>Thuộc từ</span>
            </span>
            <span className="font-display text-xs font-extrabold text-[#059669] tabular-nums">
              {masteryPercent}%
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 py-1 last:pb-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#475569] truncate">
              <Clock className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
              <span>Từ đến hạn</span>
            </span>
            <span
              className={`font-display text-xs font-extrabold tabular-nums ${
                dueCount > 0 ? 'text-[#DC2626]' : 'text-[#0F2744]'
              }`}
            >
              {dueCount}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`bg-white/46 hover:bg-white/58 backdrop-blur-md backdrop-saturate-150 border border-white/60 ring-1 ring-[#0F2744]/[0.05] rounded-[22px] p-3.5 sm:p-4 flex flex-col items-center gap-3 shadow-[inset_0_1px_1px_rgba(255,255,255,0.68),0_14px_36px_-10px_rgba(12,35,64,0.16)] transition-colors duration-200 ${className}`}
      aria-label={`Trạng thái học tập: chuỗi ${streak} ngày, thuộc ${masteryPercent} phần trăm, ${dueCount} từ cần ôn`}
    >
      {ringSvg}

      <div className="w-full grid grid-cols-3 divide-x divide-[#0F2744]/[0.07] text-center pt-1 border-t border-[#0F2744]/[0.07]">
        <div className="px-1.5 py-1">
          <div className="flex items-center justify-center gap-1 text-[#D97706]">
            <Flame className="w-3.5 h-3.5 shrink-0 atelier-flame-flicker" />
            <span className="font-display text-sm font-extrabold text-[#0F2744] tabular-nums">
              {streak}
            </span>
          </div>
          <p className="text-[10px] font-medium text-[#64748B] mt-0.5 truncate">Chuỗi ngày</p>
        </div>

        <div className="px-1.5 py-1">
          <div className="flex items-center justify-center gap-1 text-[#059669]">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span className="font-display text-sm font-extrabold tabular-nums">
              {masteryPercent}%
            </span>
          </div>
          <p className="text-[10px] font-medium text-[#64748B] mt-0.5 truncate">Thuộc từ</p>
        </div>

        <div className="px-1.5 py-1">
          <div className="flex items-center justify-center gap-1 text-[#0284C7]">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span className="font-display text-sm font-extrabold text-[#0F2744] tabular-nums">
              {dueCount}
            </span>
          </div>
          <p className="text-[10px] font-medium text-[#64748B] mt-0.5 truncate">Từ đến hạn</p>
        </div>
      </div>
    </div>
  );
}
