import type { VocabDeck } from '../data/flyersDecks';

export interface RingStatsInput {
  streak: number;
  masteryMap: Record<string, boolean>;
  scopedDecks: VocabDeck[];
  dueCount: number;
}

export interface RingStats {
  streak: number;
  masteryPercent: number;
  dueCount: number;
}

export type CompanionRingStats = RingStats;

export function computeRingStats(input: RingStatsInput): RingStats {
  const streak = Number.isFinite(input.streak) ? Math.max(0, Math.floor(input.streak)) : 0;
  const dueCount = Number.isFinite(input.dueCount) ? Math.max(0, Math.floor(input.dueCount)) : 0;

  const uniqueIds = new Set<string>();
  const masteredIds = new Set<string>();

  for (const deck of input.scopedDecks) {
    for (const item of deck.items) {
      if (!item?.id) continue;
      uniqueIds.add(item.id);
      if (input.masteryMap[item.id]) {
        masteredIds.add(item.id);
      }
    }
  }

  const masteryPercent =
    uniqueIds.size > 0 ? Math.min(100, Math.round((masteredIds.size / uniqueIds.size) * 100)) : 0;

  return {
    streak,
    masteryPercent,
    dueCount,
  };
}
