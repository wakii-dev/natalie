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
  const strokeWidth = 8;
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
      trackColor: '#FFEDD5',
      fillColor: '#F97316',
      ratio: streakRatio,
    },
    {
      id: 'mastery',
      rotation: -21,
      trackColor: '#DCFCE7',
      fillColor: '#10B981',
      ratio: masteryRatio,
    },
    {
      id: 'due',
      rotation: 99,
      trackColor: '#FEE2E2',
      fillColor: '#EF4444',
      ratio: dueRatio,
    },
  ];

  const ringSvg = (
    <div className={`relative shrink-0 ${compact ? 'w-20 h-20' : 'w-28 h-28'}`}>
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full" aria-hidden="true">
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
            compact ? 'text-base' : 'text-xl'
          }`}
        >
          {masteryPercent}%
        </span>
        <span className="mt-0.5 text-[9px] font-bold text-[#475569] uppercase tracking-wider">
          Đã thuộc
        </span>
      </div>
    </div>
  );

  if (compact) {
    return (
      <div
        className={`flex items-center gap-3 ${className}`}
        aria-label={`Trạng thái học tập: chuỗi ${streak} ngày, thuộc ${masteryPercent} phần trăm, ${dueCount} từ cần ôn`}
      >
        {ringSvg}
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FFF7ED] border border-[#FED7AA] px-2.5 py-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#9A3412] truncate">
              <Flame className="w-3.5 h-3.5 text-[#EA580C] fill-[#FB923C]/40 shrink-0" />
              <span>Chuỗi ngày</span>
            </span>
            <span className="font-display text-xs font-extrabold text-[#EA580C] tabular-nums">
              {streak}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#065F46] truncate">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] shrink-0" />
              <span>Thuộc từ</span>
            </span>
            <span className="font-display text-xs font-extrabold text-[#059669] tabular-nums">
              {masteryPercent}%
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-2.5 py-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#991B1B] truncate">
              <Clock className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
              <span>Từ đến hạn</span>
            </span>
            <span className="font-display text-xs font-extrabold text-[#DC2626] tabular-nums">
              {dueCount}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`bg-white/95 border-2 border-[#DBEAFE] rounded-2xl p-3.5 sm:p-4 flex flex-col items-center gap-3 shadow-xs ${className}`}
      aria-label={`Trạng thái học tập: chuỗi ${streak} ngày, thuộc ${masteryPercent} phần trăm, ${dueCount} từ cần ôn`}
    >
      {ringSvg}

      <div className="w-full grid grid-cols-3 gap-1.5 text-center">
        <div className="rounded-xl bg-[#FFF7ED] border border-[#FED7AA] px-1.5 py-1.5">
          <div className="flex items-center justify-center gap-1 text-[#EA580C]">
            <Flame className="w-3.5 h-3.5 fill-[#FB923C]/40 shrink-0" />
            <span className="font-display text-sm font-extrabold tabular-nums">{streak}</span>
          </div>
          <p className="text-[10px] font-bold text-[#9A3412] mt-0.5 truncate">Chuỗi ngày</p>
        </div>

        <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-1.5 py-1.5">
          <div className="flex items-center justify-center gap-1 text-[#059669]">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span className="font-display text-sm font-extrabold tabular-nums">
              {masteryPercent}%
            </span>
          </div>
          <p className="text-[10px] font-bold text-[#065F46] mt-0.5 truncate">Thuộc từ</p>
        </div>

        <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-1.5 py-1.5">
          <div className="flex items-center justify-center gap-1 text-[#DC2626]">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span className="font-display text-sm font-extrabold tabular-nums">{dueCount}</span>
          </div>
          <p className="text-[10px] font-bold text-[#991B1B] mt-0.5 truncate">Từ đến hạn</p>
        </div>
      </div>
    </div>
  );
}
