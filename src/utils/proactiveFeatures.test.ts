import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { evaluateFeynmanExplanation, pickFeynmanTarget } from './feynmanTeach';
import { extractAutoMemoryFromMessage } from './autoMemory';
import { DEFAULT_COMPANION_MEMORY } from './companionMemory';
import { advanceRoleplaySession, startRoleplaySession } from './roleplayMini';
import { buildSessionRecap } from './sessionRecap';
import {
  detectUnnotifiedSpeciesUnlock,
  markSpeciesUnlockNotified,
} from './companionUnlock';
import { getMoodPreset, readTodayLearnerMood, writeTodayLearnerMood } from './moodCheck';
import { createProactivityEngine } from './companionProactivity';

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

describe('proactive tutoring helpers', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', new MemoryStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('feynmanTeach picks and evaluates learner explanation', () => {
    const target = pickFeynmanTarget({
      currentItem: null,
      pool: [{ id: 'w1', en: 'backpack', vi: 'ba lô đeo vai', example: 'My backpack is blue.' }],
    });
    expect(target?.en).toBe('backpack');
    const pass = evaluateFeynmanExplanation({
      explanation: 'Từ backpack nghĩa là cái ba lô đeo vai đi học',
      target: target!,
    });
    expect(pass.passed).toBe(true);
    expect(pass.xpReward).toBe(15);

    const fail = evaluateFeynmanExplanation({
      explanation: 'chưa nhớ lắm',
      target: target!,
    });
    expect(fail.passed).toBe(false);
  });

  it('autoMemory extracts nickname and preferences without duplicates', () => {
    const res1 = extractAutoMemoryFromMessage(
      'Gọi mình là Sóc Nhỏ nhé, mình rất thích khủng long và vũ trụ',
      { ...DEFAULT_COMPANION_MEMORY, preferences: [] }
    );
    expect(res1.nickname).toBe('Sóc Nhỏ');
    expect(res1.addedPreferences).toEqual(['Thích khủng long và vũ trụ']);

    const res2 = extractAutoMemoryFromMessage(
      'mình thích khủng long',
      { ...DEFAULT_COMPANION_MEMORY, nickname: 'Sóc Nhỏ', preferences: ['Thích khủng long và vũ trụ'] }
    );
    expect(res2.patch).toBeNull();
  });

  it('roleplayMini advances 3 turns and rewards xp at completion', () => {
    let state = startRoleplaySession('airport');
    expect(state.turnIndex).toBe(0);
    const t1 = advanceRoleplaySession(state, 'I am flying to London today.');
    expect(t1.nextState.completed).toBe(false);
    expect(t1.nextAssistantEn).toContain('suitcases');

    const t2 = advanceRoleplaySession(t1.nextState, 'I have one suitcase.');
    expect(t2.nextState.completed).toBe(false);

    const t3 = advanceRoleplaySession(t2.nextState, 'Thank you very much!');
    expect(t3.nextState.completed).toBe(true);
    expect(t3.xpEarned).toBe(20);
  });

  it('sessionRecap recommends feynman-teach at Feynman session milestone', () => {
    const recap = buildSessionRecap({
      title: 'Unit 2 Vocab',
      score: 9,
      total: 10,
      vocabPool: [{ id: '1', en: 'airport', vi: 'sân bay' }],
      completedTutorSessions: 2, // 2 % 3 === 2 -> true
      srsDueCount: 4,
    });
    expect(recap.primaryAction).toBe('feynman-teach');
    expect(recap.headline).toContain('90%');
  });

  it('companionUnlock detects fox at 3 sessions and marks notified', () => {
    expect(detectUnnotifiedSpeciesUnlock(2)).toBeNull();
    const fox = detectUnnotifiedSpeciesUnlock(3);
    expect(fox?.species).toBe('fox');
    markSpeciesUnlockNotified('fox');
    expect(detectUnnotifiedSpeciesUnlock(3)).toBeNull();
    const dragon = detectUnnotifiedSpeciesUnlock(7);
    expect(dragon?.species).toBe('dragon');
  });

  it('moodCheck persists today mood and maps presets', () => {
    const now = new Date('2026-12-13T10:00:00');
    expect(readTodayLearnerMood(now)).toBeNull();
    writeTodayLearnerMood('tired', now);
    expect(readTodayLearnerMood(now)).toBe('tired');
    expect(getMoodPreset('tired').recommendedAction).toBe('break-celebration');
  });

  it('companionProactivity fires leaderboard-nudge when gapToAbove <= 60', async () => {
    const BASE = new Date('2026-12-13T20:00:00').getTime();
    const engine = createProactivityEngine({ getNow: () => BASE });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE);
    engine.setSnapshot({
      leaderboardNudge: {
        rank: 4,
        gapToAbove: 25,
        aboveStudentName: 'Minh Anh',
        metric: 'xp',
      },
    });
    const msg = await engine.evaluateScheduled(BASE);
    expect(msg?.trigger).toBe('leaderboard-nudge');
    expect(msg?.text).toContain('Minh Anh');
    expect(msg?.text).toContain('25 XP');
  });
});
