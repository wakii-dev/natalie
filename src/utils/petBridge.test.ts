import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DECK_COMPLETE_CELEBRATION_EVENT,
  DeckCelebrationDetail,
  emitDeckCelebration,
  resetDeckCelebrationCooldown,
} from './petBridge';
import * as assistantAudio from './assistantAudio';

describe('emitDeckCelebration', () => {
  beforeEach(() => {
    resetDeckCelebrationCooldown();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('phát âm thanh chúc mừng và bắn sự kiện pháo hoa cho bộ từ hoàn thành (kể cả chưa đạt 100%)', () => {
    const dispatched: CustomEvent<DeckCelebrationDetail>[] = [];
    const dispatchEvent = vi.fn((ev: Event) => {
      dispatched.push(ev as CustomEvent<DeckCelebrationDetail>);
      return true;
    });

    vi.stubGlobal('window', {
      dispatchEvent,
      localStorage: {
        getItem: () => null,
        setItem: () => {},
      },
    });
    vi.stubGlobal(
      'CustomEvent',
      class MockCustomEvent<T> {
        type: string;
        detail?: T;
        constructor(type: string, init?: { detail?: T }) {
          this.type = type;
          this.detail = init?.detail;
        }
      }
    );

    const chimeSpy = vi.spyOn(assistantAudio, 'playAssistantChime').mockImplementation(() => {});

    emitDeckCelebration({
      deckTitle: 'Unit 4 · School Trip',
      score: 7,
      total: 10,
      isPerfect: false,
      headline: 'Hoàn thành bộ từ vựng!',
      subtitle: 'Chúc mừng! Hoàn thành 7/10 từ (70%) Gõ từ vựng!',
    });

    expect(chimeSpy).toHaveBeenCalledTimes(1);
    expect(chimeSpy).toHaveBeenCalledWith('deck_complete');
    expect(dispatched).toHaveLength(1);
    expect(dispatched[0].type).toBe(DECK_COMPLETE_CELEBRATION_EVENT);
    expect(dispatched[0].detail?.deckTitle).toBe('Unit 4 · School Trip');
    expect(dispatched[0].detail?.score).toBe(7);
    expect(dispatched[0].detail?.total).toBe(10);
    expect(dispatched[0].detail?.isPerfect).toBe(false);
    expect(dispatched[0].detail?.headline).toBe('Hoàn thành bộ từ vựng!');
  });

  it('chống phát trùng lặp trong 1200ms khi nhiều luồng hoàn thành gọi sát nhau', () => {
    const dispatchEvent = vi.fn(() => true);
    vi.stubGlobal('window', { dispatchEvent });
    vi.stubGlobal(
      'CustomEvent',
      class MockCustomEvent<T> {
        type: string;
        detail?: T;
        constructor(type: string, init?: { detail?: T }) {
          this.type = type;
          this.detail = init?.detail;
        }
      }
    );

    const chimeSpy = vi.spyOn(assistantAudio, 'playAssistantChime').mockImplementation(() => {});

    emitDeckCelebration({ deckTitle: 'Deck A', score: 10, total: 10, isPerfect: true });
    emitDeckCelebration({ deckTitle: 'Deck A', score: 10, total: 10, isPerfect: true });

    expect(chimeSpy).toHaveBeenCalledTimes(1);
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
  });
});
