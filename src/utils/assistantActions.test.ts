import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VocabItem } from '../data/flyersDecks';
import { buildChatMiniQuiz } from './chatMiniQuiz';
import { getErrorDrillItems, recordErrorMiss } from './companionErrorMemory';
import { evaluatePronunciationMatch } from './pronunciationCheck';
import { bookmarkWordIntoSrs, readVocabSrsMap } from './vocabSrs';

class MemoryStorage {
  private store = new Map<string, string>();
  getItem(k: string) {
    return this.store.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.store.set(k, v);
  }
  removeItem(k: string) {
    this.store.delete(k);
  }
  clear() {
    this.store.clear();
  }
}

const SAMPLE_POOL: VocabItem[] = [
  { id: 'w1', en: 'backpack', vi: 'ba lô' },
  { id: 'w2', en: 'butterfly', vi: 'con bướm' },
  { id: 'w3', en: 'hedgehog', vi: 'con nhím' },
  { id: 'w4', en: 'desert', vi: 'sa mạc' },
];

describe('assistant action helpers', () => {
  beforeEach(() => {
    const storage = new MemoryStorage();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('window', {
      localStorage: storage,
      dispatchEvent: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('evaluates pronunciation match accurately with fuzzy tolerance', () => {
    expect(evaluatePronunciationMatch('Butterfly!', 'butterfly').matched).toBe(true);
    expect(evaluatePronunciationMatch('backpak', 'backpack').matched).toBe(true);
    expect(evaluatePronunciationMatch('It is a sunny day today', 'sunny day').matched).toBe(true);
    expect(evaluatePronunciationMatch('elephant', 'butterfly').matched).toBe(false);
    expect(evaluatePronunciationMatch('', 'butterfly').matched).toBe(false);
  });

  it('builds a 3-option inline chat mini-quiz for a target word', () => {
    const quiz = buildChatMiniQuiz({ targetItem: SAMPLE_POOL[1], pool: SAMPLE_POOL });
    expect(quiz).not.toBeNull();
    expect(quiz?.targetEn).toBe('butterfly');
    expect(quiz?.options).toHaveLength(3);
    expect(quiz?.options.filter((o) => o.isCorrect)).toHaveLength(1);

    const tooSmall = buildChatMiniQuiz({ targetItem: SAMPLE_POOL[0], pool: SAMPLE_POOL.slice(0, 2) });
    expect(tooSmall).toBeNull();
  });

  it('returns ranked error drill items matching candidate vocabulary', () => {
    recordErrorMiss('desert', 'dessert');
    recordErrorMiss('desert', 'dessert');
    recordErrorMiss('hedgehog');

    const drills = getErrorDrillItems(SAMPLE_POOL, 5);
    expect(drills).toHaveLength(2);
    expect(drills[0].item.en).toBe('desert');
    expect(drills[0].missCount).toBe(2);
    expect(drills[0].topConfusion).toBe('dessert');
    expect(drills[1].item.en).toBe('hedgehog');
    expect(drills[1].blankCount).toBe(1);
  });

  it('bookmarks words into SRS and prioritizes existing cards when re-bookmarked', () => {
    const now = 1_700_000_000_000;
    const first = bookmarkWordIntoSrs('u1', { en: 'Astronaut', vi: 'phi hành gia' }, now);
    expect(first.added).toBe(true);
    expect(first.card?.wordKey).toBe('astronaut');
    expect(first.card?.nextReviewAt).toBe(now);

    const map = readVocabSrsMap('u1');
    expect(map.astronaut.item.vi).toBe('phi hành gia');

    const second = bookmarkWordIntoSrs('u1', { en: 'astronaut', example: 'An astronaut goes to space.' }, now + 1000);
    expect(second.added).toBe(false);
    expect(second.card?.item.example).toBe('An astronaut goes to space.');
  });
});
