import { beforeEach, describe, expect, it } from 'vitest';
import {
  COMPANION_MEMORY_MAX_NICKNAME,
  COMPANION_MEMORY_MAX_PREFS,
  mergeCompanionMemory,
  readCompanionMemory,
  resolveNickname,
  sanitizeCompanionMemory,
  writeCompanionMemory,
} from './companionMemory';

function createMemoryStorageMock() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe('companionMemory', () => {
  beforeEach(() => {
    (globalThis as { localStorage?: unknown }).localStorage = createMemoryStorageMock();
  });

  it('sanitizes and clamps nickname to 40 chars and preferences to 5 deduped entries', () => {
    const longName = 'A'.repeat(60);
    const cleaned = sanitizeCompanionMemory({
      nickname: `  ${longName}  `,
      preferences: [
        '  thích nghe chính tả  ',
        'Thích nghe chính tả',
        '',
        'mục 2',
        'mục 3',
        'mục 4',
        'mục 5',
        'mục 6 bị cắt',
      ],
      chatTurns: -4,
    });

    expect(cleaned.nickname).toHaveLength(COMPANION_MEMORY_MAX_NICKNAME);
    expect(cleaned.preferences).toHaveLength(COMPANION_MEMORY_MAX_PREFS);
    expect(cleaned.preferences).toEqual([
      'thích nghe chính tả',
      'mục 2',
      'mục 3',
      'mục 4',
      'mục 5',
    ]);
    expect(cleaned.chatTurns).toBe(0);
  });

  it('reads defaults and persists per-uid memory to localStorage via writeCompanionMemory', () => {
    expect(readCompanionMemory('user-1')).toEqual({
      nickname: '',
      preferences: [],
      chatTurns: 0,
      updatedAt: 0,
    });

    const written = writeCompanionMemory(
      {
        nickname: 'Minh Anh',
        preferences: ['Thích Flashcard', 'Ôn từ động vật'],
        chatTurns: 3,
      },
      { uid: 'user-1', skipCloudSync: true }
    );

    expect(written.nickname).toBe('Minh Anh');
    expect(written.preferences).toEqual(['Thích Flashcard', 'Ôn từ động vật']);
    expect(written.chatTurns).toBe(3);
    expect(readCompanionMemory('user-1')).toEqual(written);
    expect(readCompanionMemory('user-2').nickname).toBe('');
  });

  it('resolves nickname with account displayName fallback', () => {
    expect(
      resolveNickname(
        { nickname: 'Bé Bông' },
        { displayName: 'Nguyen Minh Anh', email: 'minhanh@example.com' }
      )
    ).toBe('Bé Bông');

    expect(
      resolveNickname(
        { nickname: '' },
        { displayName: 'Nguyen Minh Anh', email: 'minhanh@example.com' }
      )
    ).toBe('Nguyen Minh Anh');

    expect(
      resolveNickname(
        { nickname: '' },
        { displayName: '', email: 'minhanh@example.com' }
      )
    ).toBe('minhanh');

    expect(resolveNickname({ nickname: '' }, null)).toBe('bạn nhỏ');
  });

  it('merges local and cloud memory keeping newer fields without losing preferences', () => {
    const merged = mergeCompanionMemory(
      {
        nickname: 'Local Nick',
        preferences: ['Nghe chính tả'],
        chatTurns: 4,
        updatedAt: 200,
      },
      {
        nickname: 'Cloud Nick',
        preferences: ['Mini game'],
        chatTurns: 2,
        updatedAt: 100,
      }
    );

    expect(merged.nickname).toBe('Local Nick');
    expect(merged.chatTurns).toBe(4);
    expect(merged.preferences).toEqual(['Nghe chính tả', 'Mini game']);
  });
});
