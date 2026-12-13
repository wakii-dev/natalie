import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class MemoryStorage {
  private store = new Map<string, string>();
  getItem(k: string) { return this.store.get(k) ?? null; }
  setItem(k: string, v: string) { this.store.set(k, v); }
  removeItem(k: string) { this.store.delete(k); }
  clear() { this.store.clear(); }
}

describe('companionMemory', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', new MemoryStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('round-trip write/read', async () => {
    const { writeCompanionMemory, readCompanionMemory } = await import('./companionMemory');
    writeCompanionMemory({ nickname: 'Nam', preferences: ['thích game Word Rain'] });
    const m = readCompanionMemory();
    expect(m.nickname).toBe('Nam');
    expect(m.preferences).toEqual(['thích game Word Rain']);
    expect(m.version).toBe(1);
  });

  it('cap preferences 5 / digest 12, không trùng', async () => {
    const { writeCompanionMemory, readCompanionMemory } = await import('./companionMemory');
    writeCompanionMemory({
      preferences: ['a', 'b', 'c', 'd', 'e', 'f'],
      chatDigest: Array.from({ length: 15 }, (_, i) => `d${i}`),
    });
    const m = readCompanionMemory();
    expect(m.preferences).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(m.chatDigest).toHaveLength(12);
    expect(m.chatDigest[11]).toBe('d14'); // giữ mới nhất
  });

  it('parse memoryNote: "gọi mình là X" → nickname; khác → preference', async () => {
    const { applyMemoryNote, readCompanionMemory } = await import('./companionMemory');
    applyMemoryNote(readCompanionMemory(), 'Gọi mình là Nam nhé');
    expect(readCompanionMemory().nickname).toBe('Nam');
    applyMemoryNote(readCompanionMemory(), 'Em thích rồng');
    expect(readCompanionMemory().preferences).toContain('Em thích rồng');
  });

  it('memoryNote rỗng/không khớp → không đổi gì', async () => {
    const { applyMemoryNote, readCompanionMemory } = await import('./companionMemory');
    applyMemoryNote(readCompanionMemory(), '');
    applyMemoryNote(readCompanionMemory(), 'học tiếp đi');
    const m = readCompanionMemory();
    expect(m.nickname).toBe('');
    expect(m.preferences).toEqual([]);
  });

  it('fallback regex client: "tên mình là Bảo"', async () => {
    const { applyUserMessageMemory, readCompanionMemory } = await import('./companionMemory');
    applyUserMessageMemory(readCompanionMemory(), 'tên mình là Bảo nha');
    expect(readCompanionMemory().nickname).toBe('Bảo');
  });

  it('storage hỏng → default không crash', async () => {
    const { readCompanionMemory } = await import('./companionMemory');
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('boom'); },
      setItem: () => { throw new Error('boom'); },
      removeItem: () => {},
    });
    const m = readCompanionMemory();
    expect(m.nickname).toBe('');
    expect(m.preferences).toEqual([]);
  });

  it('pushChatTurn: nén nửa cũ khi quá 24 dòng → chatDigest', async () => {
    const { pushChatTurn, readCompanionMemory } = await import('./companionMemory');
    for (let i = 0; i < 13; i += 1) {
      pushChatTurn(`câu hỏi ${i}`, `trả lời ${i}`);
    }
    // 13 lượt = 26 dòng > 24 → nén 12 dòng đầu vào chatDigest (cap 12 → giữ 12, trừ 1 cũ nhất)
    const m = readCompanionMemory();
    expect(m.chatDigest.length).toBeGreaterThan(0);
    expect(m.chatDigest[0]).toContain('câu hỏi 0');
  });

  it('endChatSession: excerpt 12 dòng cuối nối " | " + reset log', async () => {
    const { pushChatTurn, endChatSession, peekChatTurnLog, readCompanionMemory } = await import('./companionMemory');
    for (let i = 0; i < 10; i += 1) {
      pushChatTurn(`q${i}`, `a${i}`);
    }
    endChatSession();
    expect(peekChatTurnLog()).toHaveLength(0);
    const m = readCompanionMemory();
    expect(m.lastSession.endedAt).toBeGreaterThan(0);
    expect(m.lastSession.excerpt).toContain('q9');
    expect(m.lastSession.excerpt.split(' | ').length).toBeLessThanOrEqual(12);
  });

  it('mỗi dòng turn ≤80 ký tự, câu đầu mỗi bên', async () => {
    const { pushChatTurn, peekChatTurnLog } = await import('./companionMemory');
    pushChatTurn('Một. Hai. Ba.', 'First sentence. Second one.');
    const log = peekChatTurnLog();
    expect(log[0]).toBe('Người dùng: Một.');
    expect(log[1]).toBe('Bubo: First sentence.');
    expect(log.every((l) => l.length <= 80 + 'Người dùng: '.length)).toBe(true);
  });

  describe('resolveNickname — user đăng nhập cung cấp tên', () => {
    it('nickname trong memory ưu tiên hơn displayName', async () => {
      const { resolveNickname } = await import('./companionMemory');
      expect(resolveNickname('Bơ', 'Vu Khac Hoi')).toBe('Bơ');
    });

    it('memory trống → dùng displayName tài khoản đăng nhập', async () => {
      const { resolveNickname } = await import('./companionMemory');
      expect(resolveNickname('', 'Vu Khac Hoi')).toBe('Vu Khac Hoi');
    });

    it('cả hai trống → undefined (LLM hỏi tên)', async () => {
      const { resolveNickname } = await import('./companionMemory');
      expect(resolveNickname('', undefined)).toBeUndefined();
      expect(resolveNickname('', '')).toBeUndefined();
    });

    it('displayName chỉ toàn khoảng trắng → undefined', async () => {
      const { resolveNickname } = await import('./companionMemory');
      expect(resolveNickname('', '   ')).toBeUndefined();
    });

    it('displayName quá 40 ký tự → cắt còn 40', async () => {
      const { resolveNickname } = await import('./companionMemory');
      expect(resolveNickname('', 'x'.repeat(50))).toHaveLength(40);
    });
  });
});
