import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class MemoryStorage {
  private store = new Map<string, string>();
  getItem(k: string) { return this.store.get(k) ?? null; }
  setItem(k: string, v: string) { this.store.set(k, v); }
  removeItem(k: string) { this.store.delete(k); }
  clear() { this.store.clear(); }
}

describe('companionErrorMemory', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', new MemoryStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('ghi nhầm từ: 2 lần chọn garden cho backyard → context nêu confusion', async () => {
    const { recordErrorMiss, buildErrorPatternContext } = await import('./companionErrorMemory');
    recordErrorMiss('backyard', 'garden');
    expect(buildErrorPatternContext()).toEqual([]); // 1 lần = nhiễu, chưa nêu
    recordErrorMiss('backyard', 'Garden '); // normalize: trim + lowercase
    const lines = buildErrorPatternContext();
    expect(lines).toEqual(['backyard: hay nhầm với garden (2 lần)']);
  });

  it('trống không chọn → quên nghĩa, 2 lần mới nêu', async () => {
    const { recordErrorMiss, buildErrorPatternContext } = await import('./companionErrorMemory');
    recordErrorMiss('hedgehog');
    recordErrorMiss('hedgehog', '');
    const lines = buildErrorPatternContext();
    expect(lines).toEqual(['hedgehog: hay quên nghĩa (2 lần)']);
  });

  it('sắp theo missCount giảm dần, nêu cả confusion lẫn quên nghĩa', async () => {
    const { recordErrorMiss, buildErrorPatternContext } = await import('./companionErrorMemory');
    recordErrorMiss('garden', 'backyard');
    recordErrorMiss('garden', 'backyard');
    recordErrorMiss('garden', 'park');
    recordErrorMiss('garden', 'park');
    recordErrorMiss('garden', 'park');
    recordErrorMiss('hedgehog');
    recordErrorMiss('hedgehog');
    recordErrorMiss('hedgehog');
    const lines = buildErrorPatternContext();
    expect(lines[0]).toContain('garden: hay nhầm với park (3 lần)'); // garden 5 miss > hedgehog 3
    expect(lines[1]).toContain('garden: hay nhầm với backyard (2 lần)');
    expect(lines[2]).toContain('hedgehog: hay quên nghĩa (3 lần)');
    expect(lines).toHaveLength(3);
  });

  it('cap 30 từ: từ ít miss nhất bị đuổi khi tràn', async () => {
    const { recordErrorMiss, readErrorPatternMemory } = await import('./companionErrorMemory');
    for (let i = 0; i < 31; i += 1) {
      recordErrorMiss(`word${i}`, `wrong${i}`);
      recordErrorMiss(`word${i}`, `wrong${i}`);
    }
    const mem = readErrorPatternMemory();
    const keys = Object.keys(mem.entries);
    expect(keys).toHaveLength(30);
    expect(mem.entries['word0']).toBeUndefined(); // ít miss nhất, cũ nhất → đuổi
    expect(mem.entries['word30']).toBeDefined();
  });

  it('topErrorPatternBoosts: missCount ≥2, sắp giảm dần, cap mặc định 3', async () => {
    const { recordErrorMiss, topErrorPatternBoosts } = await import('./companionErrorMemory');
    for (let i = 0; i < 3; i += 1) recordErrorMiss('garden', 'park');
    for (let i = 0; i < 2; i += 1) recordErrorMiss('backyard', 'garden');
    recordErrorMiss('kitchen', 'chicken'); // 1 lần = nhiễu → không boost
    for (let i = 0; i < 2; i += 1) recordErrorMiss('hedgehog');
    for (let i = 0; i < 2; i += 1) recordErrorMiss('umbrella');
    for (let i = 0; i < 2; i += 1) recordErrorMiss('lizard');
    for (let i = 0; i < 2; i += 1) recordErrorMiss('castle');
    const boosts = topErrorPatternBoosts();
    expect(boosts).toHaveLength(3); // cap 3
    expect(boosts[0]).toEqual({ wordKey: 'garden', missCount: 3 });
    expect(boosts.some((b) => b.wordKey === 'kitchen')).toBe(false);
    expect(topErrorPatternBoosts(2)).toHaveLength(2); // cap truyền vào
  });

  it('topErrorPatternBoosts: storage rỗng/hỏng → []', async () => {
    const { topErrorPatternBoosts } = await import('./companionErrorMemory');
    expect(topErrorPatternBoosts()).toEqual([]);
    const localStorageMock = {
      getItem: () => { throw new Error('quota'); },
      setItem: () => { throw new Error('quota'); },
    };
    vi.stubGlobal('localStorage', localStorageMock);
    expect(topErrorPatternBoosts()).toEqual([]);
  });

  it('localStorage hỏng → default, không crash', async () => {
    const localStorageMock = {
      getItem: () => { throw new Error('quota'); },
      setItem: () => { throw new Error('quota'); },
    };
    vi.stubGlobal('localStorage', localStorageMock);
    const { recordErrorMiss, buildErrorPatternContext } = await import('./companionErrorMemory');
    recordErrorMiss('backyard', 'garden');
    expect(buildErrorPatternContext()).toEqual([]);
  });
});

describe('topErrorPatternBoosts decay 14 ngày', () => {
  const DAY = 86_400_000;
  let mod: typeof import('./companionErrorMemory');

  beforeEach(async () => {
    vi.stubGlobal('localStorage', new MemoryStorage());
    mod = await import('./companionErrorMemory');
    mod.recordErrorMiss('apple', 'banana');
    mod.recordErrorMiss('apple', 'cherry');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('miss mới hơn 14 ngày → còn vào boost', () => {
    expect(mod.topErrorPatternBoosts(3, Date.now() - 13 * DAY)).toHaveLength(1);
  });

  it('miss cũ hơn 14 ngày → bị bỏ qua (không xoá entry)', () => {
    expect(mod.topErrorPatternBoosts(3, Date.now() + 15 * DAY)).toHaveLength(0);
    // entry vẫn nằm trong memory — chỉ lọc lúc lấy boost
    expect(Object.keys(mod.readErrorPatternMemory().entries)).toContain('apple');
  });

  it('đúng 14 ngày → còn vào boost, quá 1ms → bỏ (biên <=)', () => {
    const lastMissAt = mod.readErrorPatternMemory().entries['apple'].lastMissAt;
    expect(mod.topErrorPatternBoosts(3, lastMissAt + 14 * DAY)).toHaveLength(1);
    expect(mod.topErrorPatternBoosts(3, lastMissAt + 14 * DAY + 1)).toHaveLength(0);
  });
});
