import { describe, expect, it } from 'vitest';
import type { VocabDeck } from '../data/flyersDecks';
import { computeRingStats } from './companionRing';

function makeDeck(id: string, itemIds: string[]): VocabDeck {
  return {
    id,
    title: `Deck ${id}`,
    subtitle: '',
    items: itemIds.map((itemId) => ({
      id: itemId,
      en: itemId,
      vi: itemId,
    })),
  };
}

describe('computeRingStats', () => {
  it('returns 0 masteryPercent and clamped non-negative counts when scopedDecks is empty', () => {
    expect(
      computeRingStats({
        streak: -2,
        masteryMap: { a: true, b: true },
        scopedDecks: [],
        dueCount: -1,
      })
    ).toEqual({
      streak: 0,
      masteryPercent: 0,
      dueCount: 0,
    });
  });

  it('returns 0 masteryPercent when decks exist but have no items', () => {
    expect(
      computeRingStats({
        streak: 3,
        masteryMap: { a: true },
        scopedDecks: [makeDeck('empty', [])],
        dueCount: 2,
      })
    ).toEqual({
      streak: 3,
      masteryPercent: 0,
      dueCount: 2,
    });
  });

  it('computes rounded masteryPercent across multiple decks without double-counting duplicate item IDs', () => {
    const deckA = makeDeck('a', ['w1', 'w2', 'w3']);
    const deckB = makeDeck('b', ['w2', 'w3', 'w4']); // unique items: w1, w2, w3, w4 (4 total)
    expect(
      computeRingStats({
        streak: 5,
        masteryMap: { w1: true, w2: true, unrelated: true },
        scopedDecks: [deckA, deckB],
        dueCount: 4,
      })
    ).toEqual({
      streak: 5,
      masteryPercent: 50,
      dueCount: 4,
    });
  });

  it('returns 100 masteryPercent when all unique items across scopedDecks are mastered', () => {
    const deck = makeDeck('full', ['w1', 'w2', 'w3']);
    expect(
      computeRingStats({
        streak: 7,
        masteryMap: { w1: true, w2: true, w3: true },
        scopedDecks: [deck],
        dueCount: 0,
      })
    ).toEqual({
      streak: 7,
      masteryPercent: 100,
      dueCount: 0,
    });
  });
});
