import type { ClassLeaderboardEntry } from './firestoreSync';

export type LeaderboardMetric = 'xp' | 'streak';

export interface RankedLeaderboardEntry extends ClassLeaderboardEntry {
  rank: number;
  isTie: boolean;
}

export interface LeaderboardSummary {
  metric: LeaderboardMetric;
  ranked: RankedLeaderboardEntry[];
  totalParticipants: number;
  currentEntry: RankedLeaderboardEntry | null;
  gapToAbove: number | null;
  aboveStudentName: string | null;
}

function getPrimaryMetricValue(entry: ClassLeaderboardEntry, metric: LeaderboardMetric): number {
  return metric === 'streak' ? entry.streak : entry.xp;
}

export function compareLeaderboardEntries(
  a: ClassLeaderboardEntry,
  b: ClassLeaderboardEntry,
  metric: LeaderboardMetric
): number {
  if (metric === 'streak') {
    if (b.streak !== a.streak) return b.streak - a.streak;
    if (b.bestStreak !== a.bestStreak) return b.bestStreak - a.bestStreak;
    if (b.xp !== a.xp) return b.xp - a.xp;
  } else {
    if (b.xp !== a.xp) return b.xp - a.xp;
    if (b.streak !== a.streak) return b.streak - a.streak;
    if (b.bestStreak !== a.bestStreak) return b.bestStreak - a.bestStreak;
  }
  if (b.masteredWordsCount !== a.masteredWordsCount) {
    return b.masteredWordsCount - a.masteredWordsCount;
  }
  const byName = a.studentName.localeCompare(b.studentName, 'vi');
  if (byName !== 0) return byName;
  return a.studentId.localeCompare(b.studentId);
}

export function rankLeaderboardEntries(
  entries: ClassLeaderboardEntry[],
  metric: LeaderboardMetric
): RankedLeaderboardEntry[] {
  if (entries.length === 0) return [];
  const sorted = [...entries].sort((a, b) => compareLeaderboardEntries(a, b, metric));

  const counts = new Map<number, number>();
  for (const entry of sorted) {
    const val = getPrimaryMetricValue(entry, metric);
    counts.set(val, (counts.get(val) || 0) + 1);
  }

  let prevValue: number | null = null;
  let prevRank = 1;

  return sorted.map((entry, idx) => {
    const val = getPrimaryMetricValue(entry, metric);
    const rank = idx === 0 ? 1 : val === prevValue ? prevRank : idx + 1;
    prevValue = val;
    prevRank = rank;
    return {
      ...entry,
      rank,
      isTie: (counts.get(val) || 0) > 1,
    };
  });
}

export function buildLeaderboardSummary(
  entries: ClassLeaderboardEntry[],
  currentUid: string | undefined,
  metric: LeaderboardMetric
): LeaderboardSummary {
  const ranked = rankLeaderboardEntries(entries, metric);
  const currentIdx = currentUid
    ? ranked.findIndex((entry) => entry.studentId === currentUid)
    : -1;
  const currentEntry = currentIdx >= 0 ? ranked[currentIdx] : null;

  let gapToAbove: number | null = null;
  let aboveStudentName: string | null = null;

  if (currentEntry && currentIdx > 0) {
    const currentValue = getPrimaryMetricValue(currentEntry, metric);
    for (let i = currentIdx - 1; i >= 0; i -= 1) {
      const candidate = ranked[i];
      const candidateValue = getPrimaryMetricValue(candidate, metric);
      if (candidateValue > currentValue) {
        gapToAbove = candidateValue - currentValue;
        aboveStudentName = candidate.studentName;
        break;
      }
    }
  }

  return {
    metric,
    ranked,
    totalParticipants: ranked.length,
    currentEntry,
    gapToAbove,
    aboveStudentName,
  };
}
