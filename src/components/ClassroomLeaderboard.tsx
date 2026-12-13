import { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Crown,
  Flame,
  Medal,
  RefreshCw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type {
  ClassLeaderboardEntry,
  CloudCompanionState,
} from '../utils/firestoreSync';
import {
  COMPANION_CATALOG,
  getCompanionStage,
  getEffectiveStreakInfo,
} from '../utils/companion';
import {
  LeaderboardMetric,
  RankedLeaderboardEntry,
  buildLeaderboardSummary,
} from '../utils/leaderboard';
import { CompanionMascot } from './CompanionMascot';

interface ClassroomLeaderboardProps {
  classId: string;
  className: string;
  entries: ClassLeaderboardEntry[];
  loading: boolean;
  permissionDenied?: boolean;
  currentUserUid?: string;
  currentStudentFallback?: {
    studentName: string;
    companion: CloudCompanionState;
    masteredWordsCount: number;
  } | null;
  onRefresh?: () => void;
}

function getPodiumTheme(rank: number) {
  if (rank === 1) {
    return {
      card: 'bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7]/75 to-[#FFFDF7] border-[#F59E0B]',
      badge: 'bg-[#F59E0B] text-white',
      accentText: 'text-[#B45309]',
      label: 'Hạng 1',
      Icon: Crown,
    };
  }
  if (rank === 2) {
    return {
      card: 'bg-gradient-to-br from-[#F8FAFC] via-[#F1F5F9] to-[#FFFFFF] border-[#94A3B8]',
      badge: 'bg-[#64748B] text-white',
      accentText: 'text-[#475569]',
      label: 'Hạng 2',
      Icon: Medal,
    };
  }
  return {
    card: 'bg-gradient-to-br from-[#FFF7ED] via-[#FFEDD5]/70 to-[#FFFDF9] border-[#FB923C]',
    badge: 'bg-[#EA580C] text-white',
    accentText: 'text-[#C2410C]',
    label: 'Hạng 3',
    Icon: Award,
  };
}

export function ClassroomLeaderboard({
  classId,
  className,
  entries,
  loading,
  permissionDenied = false,
  currentUserUid,
  currentStudentFallback,
  onRefresh,
}: ClassroomLeaderboardProps) {
  const [metric, setMetric] = useState<LeaderboardMetric>('xp');

  const mergedEntries = useMemo(() => {
    const map = new Map<string, ClassLeaderboardEntry>();
    for (const entry of entries) {
      map.set(entry.studentId, entry);
    }

    if (currentUserUid && currentStudentFallback) {
      const comp = currentStudentFallback.companion;
      const stage = getCompanionStage(comp.xp).stage;
      const streakInfo = getEffectiveStreakInfo(comp);
      const existing = map.get(currentUserUid);
      const liveEntry: ClassLeaderboardEntry = {
        classId,
        studentId: currentUserUid,
        studentName: currentStudentFallback.studentName || existing?.studentName || 'Bạn',
        companionType: comp.companionType,
        companionName: comp.companionName || 'Bubo',
        xp: Math.max(comp.xp, existing?.xp || 0),
        level: Math.max(stage.level, existing?.level || 1),
        streak: Math.max(streakInfo.displayStreak, existing?.streak || 0),
        bestStreak: Math.max(comp.bestStreak, streakInfo.displayStreak, existing?.bestStreak || 0),
        masteredWordsCount: Math.max(
          currentStudentFallback.masteredWordsCount,
          existing?.masteredWordsCount || 0
        ),
        updatedAt: existing?.updatedAt,
      };
      map.set(currentUserUid, liveEntry);
    }

    return Array.from(map.values());
  }, [entries, currentUserUid, currentStudentFallback, classId]);

  const summary = useMemo(
    () => buildLeaderboardSummary(mergedEntries, currentUserUid, metric),
    [mergedEntries, currentUserUid, metric]
  );

  const podiumEntries = summary.ranked.slice(0, 3);

  const renderPrimaryStat = (entry: RankedLeaderboardEntry) => {
    if (metric === 'streak') {
      return (
        <span className="inline-flex items-center gap-1 font-display font-extrabold text-[#D97706] tabular-nums">
          <Flame className="w-4 h-4 shrink-0" />
          <span>{entry.streak} ngày</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 font-display font-extrabold text-[#0284C7] tabular-nums">
        <Sparkles className="w-4 h-4 shrink-0" />
        <span>{entry.xp.toLocaleString('vi-VN')} XP</span>
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="font-display text-lg font-extrabold text-[#0F2744] flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#D97706]" />
            <span>Bảng xếp hạng lớp {className}</span>
          </h4>
          <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
            {summary.totalParticipants > 0
              ? `${summary.totalParticipants} bạn đang tham gia thi đua trong lớp`
              : 'Học bài và giữ chuỗi mỗi ngày để ghi danh lên bảng xếp hạng lớp'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Tiêu chí xếp hạng"
            className="inline-flex items-center gap-1 p-1 bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl"
          >
            <button
              type="button"
              onClick={() => setMetric('xp')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                metric === 'xp'
                  ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                  : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Điểm XP</span>
            </button>
            <button
              type="button"
              onClick={() => setMetric('streak')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                metric === 'streak'
                  ? 'bg-gradient-to-r from-[#F59E0B] to-[#D97706] text-white shadow-xs'
                  : 'text-[#334155] hover:text-[#B45309] hover:bg-white/75'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Chuỗi ngày</span>
            </button>
          </div>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label="Làm mới bảng xếp hạng"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#0F2744] bg-white hover:bg-[#F8FBFF] border border-[#DCE7F5] hover:border-[#7DD3FC] rounded-xl transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          )}
        </div>
      </div>

      {permissionDenied && (
        <div className="rounded-2xl border border-[#FCD34D] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E]">
          Bảng xếp hạng giữa các bạn cần cập nhật quy tắc bảo mật Firestore mới để hiển thị đầy đủ danh sách lớp. Điểm của riêng bạn vẫn đang được cập nhật trên màn hình này.
        </div>
      )}

      {/* Personal Standing Banner */}
      {summary.currentEntry && (
        <div className="rounded-2xl border-2 border-[#7DD3FC] bg-gradient-to-r from-[#EFF8FF] via-[#FFFFFF] to-[#FFFBEB] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-white border border-[#BFDBFE] flex items-center justify-center shrink-0">
              <CompanionMascot
                type={summary.currentEntry.companionType}
                level={summary.currentEntry.level}
                mood={summary.currentEntry.rank === 1 ? 'celebrating' : 'happy'}
                size="sm"
                className="!w-11 !h-11"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#0284C7] uppercase tracking-wide">
                Vị trí của bạn · Hạng #{summary.currentEntry.rank}/{summary.totalParticipants}
              </p>
              <p className="font-display text-sm sm:text-base font-extrabold text-[#0F2744] truncate">
                {summary.currentEntry.rank === 1
                  ? 'Bạn đang dẫn đầu lớp! Giữ vững phong độ nhé!'
                  : summary.gapToAbove !== null && summary.aboveStudentName
                  ? metric === 'streak'
                    ? `Còn thiếu ${summary.gapToAbove} ngày để vượt ${summary.aboveStudentName}!`
                    : `Còn thiếu ${summary.gapToAbove.toLocaleString('vi-VN')} XP để vượt ${summary.aboveStudentName}!`
                  : 'Tiếp tục luyện tập để bứt phá lên top đầu lớp!'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0 text-xs tabular-nums bg-white/90 border border-[#DCE7F5] rounded-xl px-3.5 py-2">
            <div>
              <span className="block text-[11px] text-[#64748B] font-semibold">Điểm</span>
              <span className="font-display text-sm font-extrabold text-[#0284C7]">
                {summary.currentEntry.xp.toLocaleString('vi-VN')} XP
              </span>
            </div>
            <div className="h-6 w-px bg-[#DCE7F5]" />
            <div>
              <span className="block text-[11px] text-[#64748B] font-semibold">Chuỗi</span>
              <span className="font-display text-sm font-extrabold text-[#D97706]">
                {summary.currentEntry.streak} ngày
              </span>
            </div>
            <div className="h-6 w-px bg-[#DCE7F5]" />
            <div>
              <span className="block text-[11px] text-[#64748B] font-semibold">Đã thuộc</span>
              <span className="font-display text-sm font-extrabold text-[#059669]">
                {summary.currentEntry.masteredWordsCount} từ
              </span>
            </div>
          </div>
        </div>
      )}

      {loading && summary.ranked.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE7F5] bg-white p-8 text-center text-sm text-[#64748B]">
          Đang tải bảng xếp hạng lớp học...
        </div>
      ) : summary.ranked.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE7F5] bg-white p-8 text-center space-y-2">
          <Trophy className="w-8 h-8 text-[#D97706] mx-auto" />
          <p className="font-display text-base font-extrabold text-[#0F2744]">
            Chưa có dữ liệu xếp hạng trong lớp
          </p>
          <p className="text-xs text-[#64748B] max-w-md mx-auto">
            Khi các bạn trong lớp đăng nhập và hoàn thành bài học hoặc luyện từ vựng, điểm XP và chuỗi ngày học sẽ xuất hiện tại đây.
          </p>
        </div>
      ) : (
        <>
          {/* Top 3 Podium Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {podiumEntries.map((entry) => {
              const theme = getPodiumTheme(entry.rank);
              const PodiumIcon = theme.Icon;
              const isMe = Boolean(currentUserUid && entry.studentId === currentUserUid);
              const speciesMeta = COMPANION_CATALOG[entry.companionType] || COMPANION_CATALOG.owl;

              return (
                <div
                  key={entry.studentId}
                  className={`relative rounded-2xl border-2 p-4 flex flex-col gap-3 shadow-xs transition-transform duration-150 hover:-translate-y-0.5 ${theme.card}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-extrabold ${theme.badge}`}
                    >
                      <PodiumIcon className="w-3.5 h-3.5" />
                      <span>#{entry.rank}</span>
                    </span>
                    <span className="text-[11px] font-bold text-[#64748B] tabular-nums">
                      Cấp {entry.level}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-14 h-14 rounded-2xl bg-white/90 border border-[#DCE7F5] flex items-center justify-center shrink-0">
                      <CompanionMascot
                        type={entry.companionType}
                        level={entry.level}
                        mood={entry.rank === 1 ? 'celebrating' : 'happy'}
                        size="sm"
                        className="!w-12 !h-12"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-sm sm:text-base font-extrabold text-[#0F2744] truncate">
                        {entry.studentName}
                        {isMe ? ' (Bạn)' : ''}
                      </p>
                      <p className="text-xs text-[#5A6577] truncate">
                        {entry.companionName} · {speciesMeta.speciesLabel}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-black/10 flex items-center justify-between gap-2 text-xs tabular-nums">
                    {renderPrimaryStat(entry)}
                    <span className="text-[#475569] font-semibold">
                      {metric === 'streak'
                        ? `${entry.xp.toLocaleString('vi-VN')} XP · Kỷ lục ${entry.bestStreak}`
                        : `${entry.streak} ngày · ${entry.masteredWordsCount} từ`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Full Class Roster Ranking List */}
          <div className="rounded-2xl border border-[#DCE7F5] bg-white overflow-hidden shadow-2xs">
            <div className="px-4 py-3 bg-[#F8FBFF] border-b border-[#DCE7F5] flex items-center justify-between gap-2">
              <span className="font-display text-xs font-extrabold uppercase tracking-wide text-[#475569]">
                Bảng thành tích chi tiết
              </span>
              <span className="text-[11px] font-semibold text-[#64748B]">
                Sắp xếp theo {metric === 'streak' ? 'Chuỗi ngày học' : 'Điểm XP'}
              </span>
            </div>

            <div className="divide-y divide-[#EEF2F6]">
              {summary.ranked.map((entry) => {
                const isMe = Boolean(currentUserUid && entry.studentId === currentUserUid);
                const speciesMeta = COMPANION_CATALOG[entry.companionType] || COMPANION_CATALOG.owl;

                return (
                  <div
                    key={entry.studentId}
                    className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors ${
                      isMe ? 'bg-[#EFF8FF]' : 'hover:bg-[#F8FBFF]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center font-display text-xs font-extrabold tabular-nums shrink-0 ${
                          entry.rank === 1
                            ? 'bg-[#FEF3C7] text-[#B45309] border border-[#FCD34D]'
                            : entry.rank === 2
                            ? 'bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]'
                            : entry.rank === 3
                            ? 'bg-[#FFEDD5] text-[#C2410C] border border-[#FDBA74]'
                            : 'bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0]'
                        }`}
                      >
                        #{entry.rank}
                      </span>

                      <div className="w-10 h-10 rounded-xl bg-white border border-[#DCE7F5] flex items-center justify-center shrink-0">
                        <CompanionMascot
                          type={entry.companionType}
                          level={entry.level}
                          mood="happy"
                          size="sm"
                          className="!w-9 !h-9"
                        />
                      </div>

                      <div className="min-w-0">
                        <p className="font-display text-sm font-extrabold text-[#0F2744] truncate">
                          {entry.studentName}
                          {isMe && (
                            <span className="ml-1.5 inline-block px-1.5 py-0.5 text-[10px] font-extrabold text-[#0369A1] bg-[#DBEAFE] rounded-md align-middle">
                              Bạn
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-[#64748B] truncate">
                          {entry.companionName} ({speciesMeta.speciesLabel}) · Cấp {entry.level}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-5 pl-11 sm:pl-0 text-xs tabular-nums shrink-0">
                      <span
                        className="inline-flex items-center gap-1 font-semibold text-[#059669]"
                        title="Số từ đã thuộc"
                      >
                        <BookOpen className="w-3.5 h-3.5 shrink-0" />
                        <span>{entry.masteredWordsCount} từ</span>
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          metric === 'streak' ? 'text-[#D97706] text-sm' : 'text-[#B45309]'
                        }`}
                        title={`Chuỗi hiện tại ${entry.streak} ngày · Kỷ lục ${entry.bestStreak} ngày`}
                      >
                        <Flame className="w-3.5 h-3.5 shrink-0" />
                        <span>{entry.streak} ngày</span>
                        <span className="text-[11px] font-normal text-[#64748B] hidden md:inline">
                          (max {entry.bestStreak})
                        </span>
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 font-display font-extrabold min-w-[78px] justify-end ${
                          metric === 'xp' ? 'text-[#0284C7] text-sm' : 'text-[#0F2744]'
                        }`}
                      >
                        <span>{entry.xp.toLocaleString('vi-VN')} XP</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
