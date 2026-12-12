import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Flame, Pencil, Plus, Shield, Sparkles, Star } from 'lucide-react';
import {
  COMPANION_CATALOG,
  COMPANION_STAGES,
  CompanionGuidance,
  diffDaysBetweenKeys,
  getCompanionStage,
  getEffectiveStreakInfo,
  getLocalDateKey,
} from '../utils/companion';
import { CloudCompanionState, CompanionType, UserRole } from '../utils/firestoreSync';
import { CompanionMascot } from './CompanionMascot';
import heroStudentImg from '../assets/images/hero_student_atelier_1797048595404.jpg';

interface CompanionHabitatSectionProps {
  companion: CloudCompanionState;
  guidance: CompanionGuidance;
  activeClassName?: string;
  role: UserRole;
  authLoading: boolean;
  syncing: boolean;
  onUpdateCompanionProfile: (type: CompanionType, name: string) => void;
  onPrimaryAction: () => void;
  onOpenAdmin: () => void;
}

const WEEKDAY_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function buildLastSevenDays(
  lastActiveDate: string,
  displayStreak: number,
  activeToday: boolean
): Array<{ key: string; label: string; isToday: boolean; lit: boolean }> {
  const today = new Date();
  const todayKey = getLocalDateKey(today);
  const days: Array<{ key: string; label: string; isToday: boolean; lit: boolean }> = [];

  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const key = getLocalDateKey(d);
    const isToday = offset === 0;
    let lit = false;

    if (displayStreak > 0 && lastActiveDate) {
      if (activeToday) {
        lit = offset < displayStreak;
      } else {
        const gapFromToday = diffDaysBetweenKeys(lastActiveDate, todayKey);
        if (gapFromToday >= 1) {
          lit = offset >= gapFromToday && offset < gapFromToday + displayStreak;
        }
      }
    }

    days.push({
      key,
      label: isToday ? 'Nay' : WEEKDAY_VI[d.getDay()],
      isToday,
      lit,
    });
  }

  return days;
}

const PET_CHEER_QUOTES: Record<CompanionType, string[]> = {
  owl: [
    'Mỗi trang sách mới giúp mình mọc thêm lông cánh trí tuệ!',
    'Cậu đọc bài giảng kỹ lắm, mình nhớ hết từ mới rồi nè!',
    'Cùng giữ chuỗi ngày học để mở khóa áo choàng học giả nha!',
  ],
  fox: [
    'Nghe chính tả siêu nhanh nào! Mình chạy theo cổ vũ cậu nè!',
    'Gõ chuẩn từng chữ cái là cách lên cấp nhanh nhất đó!',
    'Đừng quên làm 1 bài mỗi ngày để thắp sáng ngọn lửa chuỗi ngày!',
  ],
  dragon: [
    'Mỗi Worksheet hoàn thành cho mình thêm sức mạnh rồng Flyers!',
    'Chuỗi 5 ngày liên tiếp sẽ tặng thêm 1 Khiên bảo vệ đấy!',
    'Bay cùng nhau tới danh hiệu Đại sứ Cambridge nào!',
  ],
};

export function CompanionHabitatSection({
  companion,
  guidance,
  activeClassName,
  role,
  authLoading,
  syncing,
  onUpdateCompanionProfile,
  onPrimaryAction,
  onOpenAdmin,
}: CompanionHabitatSectionProps) {
  const [editingBuddy, setEditingBuddy] = useState(false);
  const [draftBuddyType, setDraftBuddyType] = useState<CompanionType>(companion.companionType);
  const [draftBuddyName, setDraftBuddyName] = useState<string>(companion.companionName);
  const [petBounceIndex, setPetBounceIndex] = useState<number | null>(null);

  const companionStage = useMemo(() => getCompanionStage(companion.xp), [companion.xp]);
  const streakInfo = useMemo(() => getEffectiveStreakInfo(companion), [companion]);
  const companionMeta = COMPANION_CATALOG[companion.companionType];

  const sevenDays = useMemo(
    () =>
      buildLastSevenDays(
        companion.lastActiveDate,
        streakInfo.displayStreak,
        streakInfo.activeToday
      ),
    [companion.lastActiveDate, streakInfo.displayStreak, streakInfo.activeToday]
  );

  const handleOpenBuddyEditor = () => {
    setDraftBuddyType(companion.companionType);
    setDraftBuddyName(companion.companionName);
    setEditingBuddy((prev) => !prev);
  };

  const handleSaveBuddy = (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackName = COMPANION_CATALOG[draftBuddyType].defaultName;
    onUpdateCompanionProfile(draftBuddyType, draftBuddyName.trim() || fallbackName);
    setEditingBuddy(false);
  };

  const handlePetMascot = () => {
    setPetBounceIndex((prev) => (prev === null ? 0 : prev + 1));
  };

  const quotes = PET_CHEER_QUOTES[companion.companionType];
  const petCheerText =
    petBounceIndex !== null ? quotes[petBounceIndex % quotes.length] : null;

  const ringRadius = 32;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (companionStage.progressPercent / 100) * ringCircumference;

  return (
    <section
      id="companion-hub"
      aria-label="Ngôi nhà bạn đồng hành và lộ trình hôm nay"
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
    >
      {/* Left: Visual Companion Habitat & Evolution Ladder */}
      <div className="lg:col-span-7 relative overflow-hidden bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl flex flex-col justify-between shadow-xs">
        {/* Soft watercolor studio habitat backdrop */}
        <div className="relative overflow-hidden p-6 sm:p-8 flex-1 flex flex-col justify-between gap-6">
          <img
            src={heroStudentImg}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-22"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#FFFDF8]/95 via-[#FFFDF8]/88 to-[#F5EFE2]/78"
          />

          <div className="relative z-10 flex items-center justify-between gap-3">
            <p className="text-xs font-semibold text-[#1769AA]">
              {companion.companionName} · {companionMeta.speciesLabel} · Cấp{' '}
              {companionStage.stage.level} ({companionStage.stage.title})
            </p>
            <button
              type="button"
              onClick={handleOpenBuddyEditor}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#182945] bg-[#FFFDF8]/90 border border-[#E6DEC8] hover:border-[#1769AA]/45 hover:text-[#1769AA] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>{editingBuddy ? 'Đóng' : 'Đổi bạn đồng hành'}</span>
            </button>
          </div>

          {editingBuddy ? (
            <form onSubmit={handleSaveBuddy} className="relative z-10 space-y-4 py-1">
              <div>
                <p className="text-xs font-semibold text-[#475569] mb-2">
                  Chọn bạn đồng hành cùng học tiếng Anh
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(['owl', 'fox', 'dragon'] as CompanionType[]).map((typeKey) => {
                    const info = COMPANION_CATALOG[typeKey];
                    const selected = draftBuddyType === typeKey;
                    return (
                      <button
                        key={typeKey}
                        type="button"
                        onClick={() => {
                          setDraftBuddyType(typeKey);
                          if (
                            draftBuddyName === COMPANION_CATALOG[draftBuddyType].defaultName ||
                            !draftBuddyName.trim()
                          ) {
                            setDraftBuddyName(info.defaultName);
                          }
                        }}
                        className={`p-3.5 rounded-2xl border text-left flex sm:flex-col items-center sm:items-start gap-3 transition-colors ${
                          selected
                            ? `${info.softBgClass} border-[#1769AA] text-[#182945]`
                            : 'bg-[#FFFDF8] border-[#E6DEC8] hover:border-[#1769AA]/40'
                        }`}
                      >
                        <CompanionMascot
                          type={typeKey}
                          level={companionStage.stage.level}
                          mood="happy"
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="font-display text-sm font-bold text-[#182945]">
                            {info.speciesLabel}
                          </p>
                          <p className="text-[11px] text-[#475569] leading-snug mt-0.5">
                            {info.specialty}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end gap-3 pt-1">
                <div className="flex-1">
                  <label
                    htmlFor="companion-name-input"
                    className="block text-xs font-semibold text-[#475569] mb-1"
                  >
                    Đặt tên riêng cho bạn đồng hành
                  </label>
                  <input
                    id="companion-name-input"
                    type="text"
                    maxLength={40}
                    value={draftBuddyName}
                    onChange={(e) => setDraftBuddyName(e.target.value)}
                    placeholder="VD: Bubo, Miu, Bo..."
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FFFDF8] border border-[#D8CEB8] rounded-xl focus:border-[#1769AA] outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  Lưu bạn đồng hành
                </button>
              </div>
            </form>
          ) : (
            <div className="relative z-10 flex flex-col sm:flex-row items-center sm:items-stretch gap-5">
              {/* Interactive Mascot Stage Podium */}
              <div className="flex flex-col items-center justify-center shrink-0">
                <button
                  type="button"
                  onClick={handlePetMascot}
                  title={`Nhấn để trò chuyện với ${companion.companionName}`}
                  className="group relative w-36 h-36 sm:w-40 sm:h-40 rounded-3xl bg-[#FFFDF8]/95 border border-[#E6DEC8] shadow-xs flex flex-col items-center justify-center transition-transform duration-200 hover:-translate-y-1 hover:border-[#1769AA]/45 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769AA]/40"
                >
                  {/* Decorative habitat sky/hill backdrop inside podium */}
                  <svg
                    viewBox="0 0 160 160"
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full rounded-3xl pointer-events-none"
                  >
                    <rect width="160" height="160" rx="24" fill="#FBF8F1" />
                    <circle
                      cx="128"
                      cy="30"
                      r="14"
                      fill="#FEF3DE"
                      className="atelier-twinkle"
                    />
                    <path
                      d="M18 36c6-5 14-5 20 0h-20Z"
                      fill="#E8F3FC"
                      className="atelier-float"
                    />
                    <circle
                      cx="32"
                      cy="50"
                      r="2.5"
                      fill="#F59E0B"
                      className="atelier-twinkle-delayed"
                    />
                    <path
                      d="m132 54 1.6 3.2 3.5.5-2.5 2.4.6 3.5-3.2-1.7-3.2 1.7.6-3.5-2.5-2.4 3.5-.5L132 54Z"
                      fill="#FBBF24"
                      className="origin-[132px_58px] atelier-twinkle"
                    />
                    <path
                      d="M0 124c32-12 68-14 160 0v36H0v-36Z"
                      fill="#EAE2CF"
                      opacity="0.7"
                    />
                  </svg>

                  {/* Celebration Burst Particles on Click */}
                  {petBounceIndex !== null && (
                    <div
                      key={petBounceIndex}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-5 z-20"
                    >
                      <span className="atelier-pop-burst absolute left-1/2 top-0 text-xs font-extrabold text-[#D97706] bg-[#FFFDF8] border border-[#F59E0B]/40 px-2 py-0.5 rounded-lg shadow-xs whitespace-nowrap">
                        ★ Vui quá!
                      </span>
                      <span
                        className="atelier-pop-burst absolute left-[28%] top-3 text-sm font-bold text-[#1769AA]"
                        style={{ animationDelay: '70ms' }}
                      >
                        ✦
                      </span>
                      <span
                        className="atelier-pop-burst absolute left-[72%] top-2 text-sm font-bold text-[#158D64]"
                        style={{ animationDelay: '120ms' }}
                      >
                        ★
                      </span>
                    </div>
                  )}

                  <div className="relative z-10">
                    <CompanionMascot
                      type={companion.companionType}
                      level={companionStage.stage.level}
                      mood={petBounceIndex !== null ? 'celebrating' : guidance.mood}
                      size="lg"
                    />
                  </div>
                  <span className="relative z-10 -mt-2 text-[11px] font-semibold text-[#5A6577] group-hover:text-[#1769AA] transition-colors">
                    Chạm để cổ vũ
                  </span>
                </button>
                {syncing && (
                  <span className="mt-1.5 text-[11px] text-[#64748B]">Đang đồng bộ...</span>
                )}
              </div>

              {/* Storybook Speech Bubble from Companion */}
              <div className="relative flex-1 min-w-0 bg-[#FFFDF8]/95 border border-[#E6DEC8] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-xs">
                {/* Desktop left pointer arrow */}
                <span
                  aria-hidden="true"
                  className="hidden sm:block absolute -left-2 top-10 w-3.5 h-3.5 rotate-45 bg-[#FFFDF8] border-l border-b border-[#E6DEC8]"
                />

                <div>
                  <h1
                    className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[#182945] leading-snug"
                    style={{ textWrap: 'balance' }}
                  >
                    {guidance.headline}
                  </h1>
                  <p className="mt-2 text-sm text-[#334155] leading-relaxed">
                    {petCheerText || guidance.message}
                  </p>
                  <p className="mt-2.5 text-xs font-medium text-[#64748B] tabular-nums">
                    Thưởng chặng này: +{guidance.rewardXpHint} XP
                    {activeClassName ? ` · Lớp ${activeClassName}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onPrimaryAction}
                    disabled={authLoading}
                    className="atelier-btn-shimmer group inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    <span>{guidance.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </button>

                  <a
                    href="#my-classroom"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#182945] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="w-4 h-4 text-[#1769AA]" />
                    <span>Bản đồ lớp</span>
                  </a>

                  {role === 'teacher' && (
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      className="inline-flex items-center gap-1 px-2 py-2 text-xs font-semibold text-[#1769AA] hover:underline whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Góc Cô giáo</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Visual 5-Stage Evolution Ladder */}
          <div className="relative z-10 pt-4 border-t border-[#E6DEC8]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <p className="text-xs font-semibold text-[#182945] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />
                <span>Hành trình tiến hóa của {companion.companionName}</span>
              </p>
              <span className="text-[11px] text-[#5A6577] tabular-nums">
                Cấp {companionStage.stage.level} / 5
              </span>
            </div>

            <div className="relative grid grid-cols-5 gap-1.5 sm:gap-2 items-start">
              {COMPANION_STAGES.map((stage) => {
                const unlocked = companion.xp >= stage.minXp;
                const isCurrent = companionStage.stage.level === stage.level;
                return (
                  <div
                    key={stage.level}
                    className={`flex flex-col items-center text-center p-1.5 sm:p-2 rounded-2xl border transition-all duration-200 hover:-translate-y-1 ${
                      isCurrent
                        ? 'bg-[#FFFDF8] border-[#1769AA] shadow-xs ring-2 ring-[#1769AA]/15'
                        : unlocked
                        ? 'bg-[#F5EFE2]/80 border-[#D8CEB4] hover:border-[#1769AA]/45'
                        : 'bg-[#FBF8F1]/60 border-[#E6DEC8]/70 opacity-60'
                    }`}
                  >
                    <div className="scale-75 -my-2">
                      <CompanionMascot
                        type={companion.companionType}
                        level={stage.level}
                        mood={isCurrent ? 'happy' : unlocked ? 'celebrating' : 'sleepy'}
                        size="sm"
                      />
                    </div>
                    <p className="mt-1 text-[10px] sm:text-[11px] font-bold text-[#182945] leading-tight">
                      Cấp {stage.level}
                    </p>
                    <p className="hidden sm:block text-[10px] text-[#5A6577] truncate max-w-full">
                      {stage.title}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Right: Visual XP Donut, 7-Day Flame Trail, Shield Shelf & Daily Goal */}
      <div className="lg:col-span-5 bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-5 shadow-xs">
        {/* Visual XP Ring + Progress */}
        <div className="flex items-center gap-4">
          <div className="relative w-20 h-20 shrink-0">
            <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90" aria-hidden="true">
              <circle
                cx="40"
                cy="40"
                r={ringRadius}
                fill="none"
                stroke="#EFE8D8"
                strokeWidth="7"
              />
              <circle
                cx="40"
                cy="40"
                r={ringRadius}
                fill="none"
                stroke="#1769AA"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-[stroke-dashoffset] duration-700 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-sm font-extrabold text-[#182945] tabular-nums">
                {companionStage.progressPercent}%
              </span>
              <span className="text-[10px] font-semibold text-[#5A6577]">
                Cấp {companionStage.stage.level}
              </span>
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#D97706]">
                Nuôi {companion.companionName} mỗi ngày
              </p>
              <span className="text-xs font-medium text-[#64748B] tabular-nums">
                Kỷ lục {companion.bestStreak} ngày
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <Star className="w-4 h-4 text-[#F59E0B] self-center shrink-0" />
              <span className="font-display text-2xl sm:text-3xl font-extrabold text-[#182945] tabular-nums">
                {companion.xp}
              </span>
              <span className="text-xs font-semibold text-[#64748B]">XP</span>
            </div>
            <p className="mt-0.5 text-xs text-[#1769AA] font-semibold tabular-nums">
              {companionStage.stage.nextXp !== null
                ? `Còn ${companionStage.xpForNextLevel} XP lên cấp ${companionStage.stage.level + 1}`
                : 'Đã đạt cấp tối đa'}
            </p>
          </div>
        </div>

        {/* Visual 7-Day Streak Trail */}
        <div className="pt-4 border-t border-[#EAE2CF]">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <p className="text-sm font-bold text-[#182945]">Lịch chuỗi 7 ngày</p>
              <p className="text-xs text-[#64748B]">
                {streakInfo.activeToday
                  ? 'Hôm nay đã thắp sáng ngọn lửa chuỗi ngày!'
                  : streakInfo.atRiskToday
                  ? 'Làm 1 bài hôm nay để giữ ngọn lửa nhé'
                  : 'Hoàn thành 1 hoạt động để thắp lửa hôm nay'}
              </p>
            </div>
            <span className="font-display text-lg font-extrabold text-[#D97706] tabular-nums shrink-0">
              {streakInfo.displayStreak} ngày
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {sevenDays.map((day) => (
              <div
                key={day.key}
                className={`flex flex-col items-center justify-center py-2 rounded-xl border transition-transform duration-200 hover:-translate-y-0.5 ${
                  day.lit
                    ? 'bg-[#FEF3DE] border-[#D97706]/40 text-[#B45309]'
                    : day.isToday
                    ? 'bg-[#FFFDF8] border-dashed border-[#1769AA] text-[#1769AA]'
                    : 'bg-[#FBF8F1] border-[#E6DEC8] text-[#94A3B8]'
                }`}
              >
                <Flame
                  className={`w-4 h-4 ${
                    day.lit
                      ? 'text-[#D97706] fill-[#F59E0B] atelier-flame-flicker'
                      : day.isToday
                      ? 'text-[#1769AA] atelier-float'
                      : 'text-[#CBD5E1]'
                  }`}
                />
                <span className="mt-1 text-[10px] font-bold tabular-nums">{day.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Visual Shield Shelf + 3 Daily Quest Slots */}
        <div className="pt-4 border-t border-[#EAE2CF] grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-[#FBF8F1] border border-[#E6DEC8] rounded-2xl p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#182945]">Khiên bảo vệ</p>
              <span className="text-xs font-bold text-[#1769AA] tabular-nums">
                {companion.shields}/5
              </span>
            </div>
            <div className="mt-2.5 flex items-center gap-1.5" aria-label={`${companion.shields} trên 5 khiên bảo vệ`}>
              {[0, 1, 2, 3, 4].map((slot) => {
                const hasShield = slot < companion.shields;
                return (
                  <div
                    key={slot}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center border ${
                      hasShield
                        ? 'bg-[#E8F3FC] border-[#1769AA]/35 text-[#1769AA]'
                        : 'bg-[#FFFDF8] border-dashed border-[#D8CEB4] text-[#CBD5E1]'
                    }`}
                  >
                    <Shield className={`w-4 h-4 ${hasShield ? 'fill-[#1769AA]/20' : ''}`} />
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-[#64748B]">Tự cứu nếu lỡ nghỉ 1 ngày</p>
          </div>

          <div className="bg-[#FBF8F1] border border-[#E6DEC8] rounded-2xl p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#182945]">Mục tiêu hôm nay</p>
              <span className="text-xs font-bold text-[#158D64] tabular-nums">
                {guidance.dailyGoalDone}/{guidance.dailyGoalTarget}
              </span>
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              {[0, 1, 2].map((slot) => {
                const done = slot < guidance.dailyGoalDone;
                return (
                  <div
                    key={slot}
                    className={`flex-1 h-7 rounded-lg border flex items-center justify-center text-xs font-bold tabular-nums ${
                      done
                        ? 'bg-[#E7F7EF] border-[#158D64]/40 text-[#158D64]'
                        : 'bg-[#FFFDF8] border-dashed border-[#D8CEB4] text-[#94A3B8]'
                    }`}
                  >
                    {done ? '★' : slot + 1}
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-[#64748B]">Đọc bài, Worksheet hoặc ôn từ</p>
          </div>
        </div>
      </div>
    </section>
  );
}
