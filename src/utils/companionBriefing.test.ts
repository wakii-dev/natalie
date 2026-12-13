import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildBriefing, markBriefingSpoken, shouldSpeakBriefing } from './companionBriefing';
import type { CompanionGuidance } from './companion';
import type { CompanionMemory } from './companionMemory';
import type { CloudCompanionState } from './firestoreSync';

function makeCompanion(overrides: Partial<CloudCompanionState> = {}): CloudCompanionState {
  return {
    companionType: 'owl',
    companionName: 'Bubo',
    xp: 40,
    streak: 0,
    bestStreak: 0,
    shields: 0,
    lastActiveDate: '',
    readLessonIds: [],
    rewardedTaskIds: [],
    dailyTasksDone: 0,
    ...overrides,
  };
}

function makeMemory(overrides: Partial<CompanionMemory> = {}): CompanionMemory {
  return {
    nickname: '',
    preferences: [],
    chatTurns: 0,
    updatedAt: 0,
    ...overrides,
  };
}

function makeGuidance(overrides: Partial<CompanionGuidance> = {}): CompanionGuidance {
  return {
    mood: 'happy',
    headline: 'Ôn Unit 4',
    message: 'Học tiếp Unit 4 nhé!',
    ctaLabel: 'Bắt đầu',
    actionKind: 'lesson',
    rewardXpHint: 20,
    dailyGoalDone: 0,
    dailyGoalTarget: 3,
    ...overrides,
  };
}

describe('buildBriefing', () => {
  it('chào bằng nickname khi có trong memory', () => {
    const b = buildBriefing({
      companion: makeCompanion(),
      guidance: makeGuidance(),
      memory: makeMemory({ nickname: 'Bơ' }),
    });
    expect(b.headline).toContain('Bơ');
    expect(b.line).toContain('Bubo');
    expect(b.spokenLine).toContain('Bơ');
  });

  it('ưu tiên nhắc signin khi chưa đăng nhập', () => {
    const b = buildBriefing({
      companion: makeCompanion(),
      guidance: makeGuidance({ actionKind: 'signin' }),
      memory: makeMemory(),
    });
    expect(b.line).toContain('Đăng nhập Google');
    expect(b.spokenLine).toContain('Sign in');
  });

  it('ưu tiên nhắc urgentNote khi có nhiệm vụ gấp', () => {
    const b = buildBriefing({
      companion: makeCompanion(),
      guidance: makeGuidance({
        urgentNote: 'Hạn hôm nay',
        headline: 'Nộp Worksheet Unit 3',
        rewardXpHint: 35,
      }),
      memory: makeMemory(),
    });
    expect(b.line).toContain('Hạn hôm nay');
    expect(b.line).toContain('+35 XP');
  });

  it('nhắc ôn khi có >= 4 từ SRS đến hạn', () => {
    const b = buildBriefing({
      companion: makeCompanion(),
      guidance: makeGuidance({
        srsSummary: {
          trackedCount: 10,
          dueCount: 5,
          soonCount: 0,
          learningCount: 5,
          strongCount: 0,
          averageRecallPercent: 60,
          nextDueAt: Date.now(),
          nextDueLabel: 'Hôm nay',
          dueEntries: [],
          upcomingEntries: [],
          allEntries: [],
          dueItems: [],
        },
      }),
      memory: makeMemory(),
    });
    expect(b.line).toContain('5 từ sắp quên');
    expect(b.spokenLine).toContain('5 words');
  });

  it('hiển thị gợi ý mặc định kèm sở thích nếu có', () => {
    const b = buildBriefing({
      companion: makeCompanion(),
      guidance: makeGuidance({ headline: 'Luyện chính tả Unit 2' }),
      memory: makeMemory({ preferences: ['thích game'] }),
    });
    expect(b.line).toContain('Luyện chính tả Unit 2');
    expect(b.line).toContain('thích game');
  });
});

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, String(v));
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  clear() {
    this.map.clear();
  }
}

describe('speak-once/ngày', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', new MemoryStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('chưa nói hôm nay → true', () => {
    expect(shouldSpeakBriefing('u1', '2026-12-13')).toBe(true);
  });

  it('đã nói hôm nay → false', () => {
    markBriefingSpoken('u1', '2026-12-13');
    expect(shouldSpeakBriefing('u1', '2026-12-13')).toBe(false);
  });

  it('ngày khác → true lại', () => {
    markBriefingSpoken('u1', '2026-12-13');
    expect(shouldSpeakBriefing('u1', '2026-12-14')).toBe(true);
  });
});
