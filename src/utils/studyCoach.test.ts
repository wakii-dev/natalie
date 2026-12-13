import { describe, expect, it } from 'vitest';
import type { VocabItem } from '../data/flyersDecks';
import {
  buildPatternPreview,
  buildProgressiveCoachCue,
  extractFirstLetterUpper,
} from './studyCoach';
import { VocabSrsCard, sortItemsBySrsPriority } from './vocabSrs';

const sampleItem: VocabItem = {
  id: 'w-backpack',
  en: 'backpack',
  vi: 'ba lô',
  pos: 'n',
  ipa: '/ˈbækpæk/',
  example: 'I put my books in my backpack.',
};

describe('studyCoach helpers', () => {
  it('extracts uppercase initial letter skipping leading punctuation', () => {
    expect(extractFirstLetterUpper('  "hello')).toBe('H');
    expect(extractFirstLetterUpper('backpack')).toBe('B');
    expect(extractFirstLetterUpper('---')).toBe('');
  });

  it('builds progressive pattern preview keeping spaces and hyphens', () => {
    expect(buildPatternPreview('ice cream', 2)).toBe('ic• •••••');
    expect(buildPatternPreview('backpack', 1)).toBe('b•••••••');
    expect(buildPatternPreview('backpack', 3)).toBe('bac•••••');
  });

  it('progresses cue stages in typing mode from stage 1 to stage 3', () => {
    const stage1 = buildProgressiveCoachCue(sampleItem, {
      mode: 'typing',
      direction: 'vi-to-en',
      hintLevel: 0,
      wrongAttempts: 0,
      companionName: 'Bubo',
    });
    const stage2 = buildProgressiveCoachCue(sampleItem, {
      mode: 'typing',
      direction: 'vi-to-en',
      hintLevel: 1,
      wrongAttempts: 0,
      companionName: 'Bubo',
    });
    const stage3 = buildProgressiveCoachCue(sampleItem, {
      mode: 'typing',
      direction: 'vi-to-en',
      hintLevel: 0,
      wrongAttempts: 2,
      companionName: 'Bubo',
    });

    expect(stage1.stage).toBe(1);
    expect(stage2.stage).toBe(2);
    expect(stage2.syllableHint).toBe('b•••••••');
    expect(stage3.stage).toBe(3);
    expect(stage3.syllableHint).toBe('ba••••••');
  });

  it('supports dictation, mc, and flashcards cues', () => {
    const dict = buildProgressiveCoachCue(sampleItem, {
      mode: 'dictation',
      direction: 'vi-to-en',
      hintLevel: 2,
      wrongAttempts: 0,
    });
    const mc = buildProgressiveCoachCue(sampleItem, {
      mode: 'mc',
      direction: 'vi-to-en',
      hintLevel: 1,
      wrongAttempts: 0,
    });
    const flash = buildProgressiveCoachCue(sampleItem, {
      mode: 'flashcards',
      direction: 'vi-to-en',
      hintLevel: 0,
      wrongAttempts: 0,
    });

    expect(dict.stage).toBe(3);
    expect(dict.syllableHint).toContain('ba lô');
    expect(mc.stage).toBe(2);
    expect(mc.tip).toContain('B');
    expect(flash.stage).toBe(1);
    expect(flash.syllableHint).toBe('/ˈbækpæk/');
  });
});

describe('sortItemsBySrsPriority', () => {
  it('ranks overdue/high-lapse words ahead of unseen words and strong mastered words', () => {
    const now = 1_700_000_000_000;
    const dueItem: VocabItem = { id: '1', en: 'astronaut', vi: 'phi hành gia' };
    const unseenItem: VocabItem = { id: '2', en: 'lantern', vi: 'đèn lồng' };
    const strongItem: VocabItem = { id: '3', en: 'suitcase', vi: 'va li' };

    const srsMap: Record<string, VocabSrsCard> = {
      astronaut: {
        wordKey: 'astronaut',
        item: dueItem,
        easeFactor: 1.8,
        intervalDays: 1,
        repetitions: 0,
        lapses: 3,
        totalReviews: 4,
        lastQuality: 1,
        lastReviewedAt: now - 3 * 24 * 60 * 60 * 1000,
        nextReviewAt: now - 2 * 24 * 60 * 60 * 1000,
      },
      suitcase: {
        wordKey: 'suitcase',
        item: strongItem,
        easeFactor: 2.6,
        intervalDays: 14,
        repetitions: 5,
        lapses: 0,
        totalReviews: 5,
        lastQuality: 5,
        lastReviewedAt: now - 60 * 60 * 1000,
        nextReviewAt: now + 14 * 24 * 60 * 60 * 1000,
      },
    };

    const ranked = sortItemsBySrsPriority([strongItem, unseenItem, dueItem], srsMap, now);
    expect(ranked.map((r) => r.item.en)).toEqual(['astronaut', 'lantern', 'suitcase']);
    expect(ranked[0].isDue).toBe(true);
    expect(ranked[2].isDue).toBe(false);
  });
});
