import { describe, expect, it } from 'vitest';
import { buildBriefing } from './companionBriefing';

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
