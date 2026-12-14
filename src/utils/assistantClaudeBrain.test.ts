import { describe, expect, it } from 'vitest';
import {
  sanitizeAssistantResources,
  shouldUseClaudeCodeBrain,
} from './assistantClaudeBrain';

describe('assistantClaudeBrain', () => {
  it('routes research, video, image, and explicit Claude Code requests to Claude Code brain', () => {
    expect(shouldUseClaudeCodeBrain({ message: 'Tìm video YouTube về solar system giúp mình' })).toBe(true);
    expect(shouldUseClaudeCodeBrain({ message: 'Tra cứu từ vựng và ảnh về chủ đề space' })).toBe(true);
    expect(shouldUseClaudeCodeBrain({ message: 'Dùng Claude Code giải thích bài học hôm nay' })).toBe(true);
    expect(shouldUseClaudeCodeBrain({ message: 'Chào Bubo', useClaudeCode: true })).toBe(true);
  });

  it('keeps casual greetings on fast path unless useClaudeCode is forced', () => {
    expect(shouldUseClaudeCodeBrain({ message: 'Chào Bubo nhé!' })).toBe(false);
    expect(shouldUseClaudeCodeBrain({ message: 'Hôm nay học gì đây?' })).toBe(false);
    expect(shouldUseClaudeCodeBrain({ message: 'Tìm video giúp mình', useClaudeCode: false })).toBe(false);
  });

  it('filters unsafe URLs and caps assistant resources to 4 unique entries', () => {
    const cleaned = sanitizeAssistantResources([
      { title: 'Wiki', url: 'https://en.wikipedia.org/wiki/Planet', kind: 'web' },
      { title: 'Duplicate Wiki', url: 'https://en.wikipedia.org/wiki/Planet', kind: 'web' },
      { title: 'XSS', url: 'javascript:alert(1)', kind: 'web' },
      { title: 'SSRF', url: 'http://127.0.0.1:8080/admin', kind: 'web' },
      { title: 'Dr Binocs', url: 'https://www.youtube.com/watch?v=w36yxLgwUOc', kind: 'video' },
      { title: 'Moon', url: 'https://upload.wikimedia.org/moon.jpg', kind: 'image' },
      { title: 'Pronunciation', url: 'https://upload.wikimedia.org/moon.ogg', kind: 'audio' },
      { title: 'Extra', url: 'https://example.com/extra', kind: 'web' },
    ]);

    expect(cleaned).toHaveLength(4);
    expect(cleaned.map((r) => r.kind)).toEqual(['web', 'video', 'image', 'audio']);
  });
});
