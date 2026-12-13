import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompanionMemory } from './companionMemory';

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

  describe('mergeCompanionMemory — merge local + cloud', () => {
    const mk = (over: Partial<CompanionMemory> = {}): CompanionMemory => ({
      version: 1,
      nickname: '',
      preferences: [],
      chatDigest: [],
      lastSession: { endedAt: 0, excerpt: '' },
      updatedAt: 0,
      ...over,
    });

    it('cloud null → local nguyên vẹn', async () => {
      const { mergeCompanionMemory } = await import('./companionMemory');
      const local = mk({ nickname: 'Nam', preferences: ['p1'], updatedAt: 100 });
      expect(mergeCompanionMemory(local, null)).toEqual(local);
    });

    it('cloud mới hơn → cloud thắng toàn bộ (kể cả lastSession)', async () => {
      const { mergeCompanionMemory } = await import('./companionMemory');
      const local = mk({ nickname: 'Cũ', updatedAt: 100, lastSession: { endedAt: 1, excerpt: 'cũ' } });
      const cloud = mk({
        nickname: 'Mới',
        preferences: ['thích rồng'],
        chatDigest: ['d1'],
        lastSession: { endedAt: 2, excerpt: 'mới' },
        updatedAt: 200,
      });
      const merged = mergeCompanionMemory(local, cloud);
      expect(merged.nickname).toBe('Mới');
      expect(merged.preferences).toEqual(['thích rồng']);
      expect(merged.chatDigest).toEqual(['d1']);
      expect(merged.lastSession).toEqual({ endedAt: 2, excerpt: 'mới' });
      expect(merged.updatedAt).toBe(200);
      expect(merged.version).toBe(1);
    });

    it('local mới hơn → local thắng', async () => {
      const { mergeCompanionMemory } = await import('./companionMemory');
      const local = mk({ nickname: 'Local', preferences: ['p1'], updatedAt: 300 });
      const cloud = mk({ nickname: 'Cloud', preferences: ['p2'], updatedAt: 200 });
      const merged = mergeCompanionMemory(local, cloud);
      expect(merged.nickname).toBe('Local');
      expect(merged.preferences).toEqual(['p1']);
      expect(merged.updatedAt).toBe(300);
    });

    it('bằng updatedAt → nickname ưu tiên giá trị không rỗng (cloud); preferences union dedupe cap 5', async () => {
      const { mergeCompanionMemory } = await import('./companionMemory');
      const local = mk({
        nickname: '',
        preferences: ['thích rồng', 'thích game'],
        updatedAt: 100,
      });
      const cloud = mk({
        nickname: 'Bảo',
        preferences: ['Thích Rồng', 'thích mèo', 'a', 'b', 'c', 'd'],
        updatedAt: 100,
      });
      const merged = mergeCompanionMemory(local, cloud);
      expect(merged.nickname).toBe('Bảo');
      // 'Thích Rồng' trùng 'thích rồng' (không phân biệt hoa thường) → bỏ; giữ 5 đầu
      expect(merged.preferences).toEqual(['thích rồng', 'thích game', 'thích mèo', 'a', 'b']);
    });

    it('tie → chatDigest union dedupe giữ mới nhất cap 12; lastSession theo endedAt lớn hơn', async () => {
      const { mergeCompanionMemory } = await import('./companionMemory');
      const local = mk({
        chatDigest: [...Array.from({ length: 10 }, (_, i) => `l${i}`), 'shared'],
        lastSession: { endedAt: 50, excerpt: 'local-session' },
        updatedAt: 100,
      });
      const cloud = mk({
        chatDigest: ['shared', 'c1', 'c2', 'c3', 'c4'],
        lastSession: { endedAt: 60, excerpt: 'cloud-session' },
        updatedAt: 100,
      });
      const merged = mergeCompanionMemory(local, cloud);
      expect(merged.chatDigest).toHaveLength(12);
      expect(merged.chatDigest[11]).toBe('c4'); // giữ mới nhất
      expect(merged.lastSession).toEqual({ endedAt: 60, excerpt: 'cloud-session' });
    });

    it('tie → local nickname không rỗng thì giữ local', async () => {
      const { mergeCompanionMemory } = await import('./companionMemory');
      const local = mk({ nickname: 'Nam', updatedAt: 100 });
      const cloud = mk({ nickname: '', updatedAt: 100 });
      expect(mergeCompanionMemory(local, cloud).nickname).toBe('Nam');
    });

    it('merge output luôn clamp: nickname ≤40, preferences ≤5, digest ≤12', async () => {
      const { mergeCompanionMemory } = await import('./companionMemory');
      const local = mk({ updatedAt: 1 });
      const cloud = mk({
        nickname: 'y'.repeat(60),
        preferences: ['1', '2', '3', '4', '5', '6', '7'],
        chatDigest: Array.from({ length: 20 }, (_, i) => `d${i}`),
        updatedAt: 999,
      });
      const merged = mergeCompanionMemory(local, cloud);
      expect(merged.nickname).toHaveLength(40);
      expect(merged.preferences).toHaveLength(5);
      expect(merged.chatDigest).toHaveLength(12);
      expect(merged.chatDigest[11]).toBe('d19');
    });
  });

  describe('isValidCompanionMemory', () => {
    it('sanitizeCompanionMemory: hợp lệ → clamp; rác → null', async () => {
      const { sanitizeCompanionMemory } = await import('./companionMemory');
      expect(sanitizeCompanionMemory(null)).toBeNull();
      expect(sanitizeCompanionMemory('garbage')).toBeNull();
      const clamped = sanitizeCompanionMemory({
        version: 1,
        nickname: 'x'.repeat(50),
        preferences: ['1', '2', '3', '4', '5', '6'],
        chatDigest: [],
        lastSession: { endedAt: 0, excerpt: '' },
        updatedAt: 5,
      });
      expect(clamped?.nickname).toHaveLength(40);
      expect(clamped?.preferences).toHaveLength(5);
      expect(clamped?.updatedAt).toBe(5);
    });

    it('hợp lệ khi đủ trường đúng kiểu', async () => {
      const { isValidCompanionMemory, defaultCompanionMemory } = await import('./companionMemory');
      expect(isValidCompanionMemory(defaultCompanionMemory())).toBe(true);
    });

    it('sai kiểu / thiếu trường → false', async () => {
      const { isValidCompanionMemory } = await import('./companionMemory');
      expect(isValidCompanionMemory(null)).toBe(false);
      expect(isValidCompanionMemory({})).toBe(false);
      expect(isValidCompanionMemory({ version: 2 })).toBe(false);
      expect(
        isValidCompanionMemory({
          version: 1,
          nickname: 5,
          preferences: [],
          chatDigest: [],
          lastSession: { endedAt: 0, excerpt: '' },
        })
      ).toBe(false);
      expect(
        isValidCompanionMemory({
          version: 1,
          nickname: 'a',
          preferences: 'no',
          chatDigest: [],
          lastSession: { endedAt: 0, excerpt: '' },
        })
      ).toBe(false);
      expect(
        isValidCompanionMemory({
          version: 1,
          nickname: 'a',
          preferences: [],
          chatDigest: [],
          lastSession: null,
        })
      ).toBe(false);
    });
  });
});
