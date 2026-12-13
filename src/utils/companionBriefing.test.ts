import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildBriefing, markBriefingSpoken, shouldSpeakBriefing } from './companionBriefing';

describe('buildBriefing', () => {
  it('dueCount > 0 → tone due, CTA review, nhắc số từ đến hạn', () => {
    const b = buildBriefing({ dueCount: 4, streak: 0 });
    expect(b.tone).toBe('due');
    expect(b.cta).toBe('review');
    expect(b.line).toContain('4');
    expect(b.line).toContain('ôn');
  });

  it('due tone có nickname → chèn tên vào đầu câu', () => {
    const b = buildBriefing({ nickname: 'Bơ', dueCount: 2, streak: 0 });
    expect(b.line.startsWith('Bơ ơi')).toBe(true);
  });

  it('không due, có patternTop → tone weak, nhắc từ hay sai, CTA null', () => {
    const b = buildBriefing({
      dueCount: 0,
      patternTop: { wordKey: 'apple', missCount: 3 },
      streak: 0,
    });
    expect(b.tone).toBe('weak');
    expect(b.cta).toBeNull();
    expect(b.line).toContain('apple');
  });

  it('không due/không pattern, streak >= 2 → tone streak, khen streak, CTA null', () => {
    const b = buildBriefing({ dueCount: 0, streak: 5 });
    expect(b.tone).toBe('streak');
    expect(b.cta).toBeNull();
    expect(b.line).toContain('5');
  });

  it('rỗng hoàn toàn → tone fresh, chào nhẹ, CTA null', () => {
    const b = buildBriefing({ dueCount: 0, streak: 0 });
    expect(b.tone).toBe('fresh');
    expect(b.cta).toBeNull();
    expect(b.line.length).toBeGreaterThan(0);
  });

  it('due ưu tiên hơn weak/streak dù có đủ dữ kiện', () => {
    const b = buildBriefing({
      dueCount: 1,
      patternTop: { wordKey: 'apple', missCount: 3 },
      streak: 5,
    });
    expect(b.tone).toBe('due');
  });
});

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
}

describe('speak-once/ngày', () => {
  const MORNING = new Date('2026-12-13T09:00:00').getTime();

  beforeEach(() => {
    vi.stubGlobal('localStorage', new MemoryStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('chưa nói hôm nay + voice on → true', () => {
    expect(shouldSpeakBriefing(MORNING)).toBe(true);
  });

  it('đã nói hôm nay → false', () => {
    markBriefingSpoken(MORNING);
    expect(shouldSpeakBriefing(MORNING)).toBe(false);
  });

  it('ngày khác → true lại', () => {
    markBriefingSpoken(MORNING);
    expect(shouldSpeakBriefing(MORNING + 86_400_000)).toBe(true);
  });

  it('muted → false (nhưng mark vẫn lưu timestamp)', () => {
    localStorage.setItem(
      'flyers_3d_assistant_prefs_v2',
      JSON.stringify({ muted: true, voiceReply: true })
    );
    expect(shouldSpeakBriefing(MORNING)).toBe(false);
    markBriefingSpoken(MORNING);
    expect(localStorage.getItem('flyers_last_briefing_at')).not.toBeNull();
  });

  it('voiceReply off → false', () => {
    localStorage.setItem(
      'flyers_3d_assistant_prefs_v2',
      JSON.stringify({ muted: false, voiceReply: false })
    );
    expect(shouldSpeakBriefing(MORNING)).toBe(false);
  });

  it('prefs hỏng/voiceReply thiếu → coi như voice on', () => {
    localStorage.setItem('flyers_3d_assistant_prefs_v2', 'not-json{');
    expect(shouldSpeakBriefing(MORNING)).toBe(true);
  });
});
