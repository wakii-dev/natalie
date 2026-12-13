import { describe, expect, it } from 'vitest';
import type { ClassLeaderboardEntry } from './firestoreSync';
import { buildLeaderboardSummary, rankLeaderboardEntries } from './leaderboard';

const makeEntry = (overrides: Partial<ClassLeaderboardEntry>): ClassLeaderboardEntry => ({
  classId: 'cls-1',
  studentId: 'stu-1',
  studentName: 'Minh Anh',
  companionType: 'owl',
  companionName: 'Bubo',
  xp: 100,
  level: 2,
  streak: 3,
  bestStreak: 5,
  masteredWordsCount: 20,
  ...overrides,
});

describe('leaderboard ranking utilities', () => {
  it('ranks students by XP descending with tie-aware competition ranks', () => {
    const entries: ClassLeaderboardEntry[] = [
      makeEntry({ studentId: 's1', studentName: 'An', xp: 150, streak: 2 }),
      makeEntry({ studentId: 's2', studentName: 'Bình', xp: 300, streak: 4 }),
      makeEntry({ studentId: 's3', studentName: 'Chi', xp: 300, streak: 6 }),
      makeEntry({ studentId: 's4', studentName: 'Dũng', xp: 80, streak: 1 }),
    ];

    const ranked = rankLeaderboardEntries(entries, 'xp');
    expect(ranked.map((r) => [r.studentId, r.rank, r.isTie])).toEqual([
      ['s3', 1, true],
      ['s2', 1, true],
      ['s1', 3, false],
      ['s4', 4, false],
    ]);
  });

  it('ranks students by current streak, breaking ties with bestStreak then XP', () => {
    const entries: ClassLeaderboardEntry[] = [
      makeEntry({ studentId: 's1', studentName: 'An', xp: 500, streak: 4, bestStreak: 6 }),
      makeEntry({ studentId: 's2', studentName: 'Bình', xp: 120, streak: 7, bestStreak: 7 }),
      makeEntry({ studentId: 's3', studentName: 'Chi', xp: 200, streak: 4, bestStreak: 10 }),
    ];

    const ranked = rankLeaderboardEntries(entries, 'streak');
    expect(ranked.map((r) => [r.studentId, r.rank])).toEqual([
      ['s2', 1],
      ['s3', 2],
      ['s1', 2],
    ]);
  });

  it('computes current student standing and exact gap to nearest classmate strictly above', () => {
    const entries: ClassLeaderboardEntry[] = [
      makeEntry({ studentId: 's1', studentName: 'Khánh', xp: 420, streak: 9, bestStreak: 9 }),
      makeEntry({ studentId: 's2', studentName: 'Linh', xp: 280, streak: 5, bestStreak: 5 }),
      makeEntry({ studentId: 's3', studentName: 'Nam', xp: 280, streak: 4, bestStreak: 4 }),
      makeEntry({ studentId: 's4', studentName: 'Vy', xp: 190, streak: 3, bestStreak: 3 }),
    ];

    const xpSummary = buildLeaderboardSummary(entries, 's3', 'xp');
    expect(xpSummary.currentEntry?.rank).toBe(2);
    expect(xpSummary.totalParticipants).toBe(4);
    expect(xpSummary.gapToAbove).toBe(140);
    expect(xpSummary.aboveStudentName).toBe('Khánh');

    const topSummary = buildLeaderboardSummary(entries, 's1', 'streak');
    expect(topSummary.currentEntry?.rank).toBe(1);
    expect(topSummary.gapToAbove).toBeNull();
    expect(topSummary.aboveStudentName).toBeNull();
  });

  it('handles empty leaderboard safely', () => {
    const summary = buildLeaderboardSummary([], 's1', 'xp');
    expect(summary.ranked).toEqual([]);
    expect(summary.currentEntry).toBeNull();
    expect(summary.totalParticipants).toBe(0);
    expect(summary.gapToAbove).toBeNull();
  });
});
