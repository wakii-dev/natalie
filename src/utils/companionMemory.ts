export const COMPANION_MEMORY_MAX_NICKNAME = 40;
export const COMPANION_MEMORY_MAX_PREFS = 5;
export const COMPANION_MEMORY_MAX_PREF_LEN = 80;
export const COMPANION_MEMORY_UPDATED_EVENT = 'flyers_companion_memory_updated_v1';

const MEMORY_STORAGE_PREFIX = 'flyers_companion_memory_v1_';

export interface CompanionMemory {
  nickname: string;
  preferences: string[];
  chatTurns: number;
  updatedAt: number;
}

export const DEFAULT_COMPANION_MEMORY: CompanionMemory = {
  nickname: '',
  preferences: [],
  chatTurns: 0,
  updatedAt: 0,
};

function memoryStorageKey(uid?: string | null): string {
  return `${MEMORY_STORAGE_PREFIX}${uid || 'guest'}`;
}

function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function sanitizeCompanionMemory(raw: unknown): CompanionMemory {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_COMPANION_MEMORY, preferences: [] };
  }
  const obj = raw as Record<string, unknown>;
  const nickname = clampString(obj.nickname, COMPANION_MEMORY_MAX_NICKNAME);

  const rawPrefs = Array.isArray(obj.preferences) ? obj.preferences : [];
  const seen = new Set<string>();
  const preferences: string[] = [];
  for (const entry of rawPrefs) {
    const clean = clampString(entry, COMPANION_MEMORY_MAX_PREF_LEN);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    preferences.push(clean);
    if (preferences.length >= COMPANION_MEMORY_MAX_PREFS) break;
  }

  const chatTurns =
    typeof obj.chatTurns === 'number' && Number.isFinite(obj.chatTurns)
      ? Math.max(0, Math.min(100000, Math.floor(obj.chatTurns)))
      : 0;
  const updatedAt =
    typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) && obj.updatedAt >= 0
      ? Math.floor(obj.updatedAt)
      : 0;

  return {
    nickname,
    preferences,
    chatTurns,
    updatedAt,
  };
}

export function readCompanionMemory(uid?: string | null): CompanionMemory {
  try {
    const storage = globalThis.localStorage;
    if (!storage) return { ...DEFAULT_COMPANION_MEMORY, preferences: [] };
    const raw = storage.getItem(memoryStorageKey(uid));
    if (!raw) return { ...DEFAULT_COMPANION_MEMORY, preferences: [] };
    return sanitizeCompanionMemory(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_COMPANION_MEMORY, preferences: [] };
  }
}

export function writeCompanionMemory(
  patch: Partial<CompanionMemory>,
  options?: { uid?: string | null; skipCloudSync?: boolean }
): CompanionMemory {
  const uid = options?.uid || null;
  const prev = readCompanionMemory(uid);
  const next = sanitizeCompanionMemory({
    nickname: patch.nickname !== undefined ? patch.nickname : prev.nickname,
    preferences: patch.preferences !== undefined ? patch.preferences : prev.preferences,
    chatTurns: patch.chatTurns !== undefined ? patch.chatTurns : prev.chatTurns,
    updatedAt: patch.updatedAt !== undefined ? patch.updatedAt : Date.now(),
  });

  try {
    globalThis.localStorage?.setItem(memoryStorageKey(uid), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(COMPANION_MEMORY_UPDATED_EVENT, {
        detail: { uid: uid || 'guest', memory: next },
      })
    );
  }

  if (uid && !options?.skipCloudSync && typeof window !== 'undefined') {
    void import('./firestoreSync')
      .then(({ syncCompanionMemoryToCloud }) => syncCompanionMemoryToCloud(uid, next))
      .catch((err) => {
        console.warn('Companion memory cloud sync skipped:', err);
      });
  }

  return next;
}

export function resolveNickname(
  memory: Pick<CompanionMemory, 'nickname'>,
  user?: { displayName?: string | null; email?: string | null } | null
): string {
  const custom = clampString(memory.nickname, COMPANION_MEMORY_MAX_NICKNAME);
  if (custom) return custom;
  const displayName = clampString(user?.displayName, COMPANION_MEMORY_MAX_NICKNAME);
  if (displayName) return displayName;
  const email = typeof user?.email === 'string' ? user.email.trim() : '';
  if (email.includes('@')) {
    const prefix = email.split('@')[0]?.trim().slice(0, COMPANION_MEMORY_MAX_NICKNAME);
    if (prefix) return prefix;
  }
  return 'bạn nhỏ';
}

export function mergeCompanionMemory(
  local: CompanionMemory,
  cloud: CompanionMemory | null
): CompanionMemory {
  if (!cloud) return sanitizeCompanionMemory(local);
  const primary = cloud.updatedAt > local.updatedAt ? cloud : local;
  const secondary = cloud.updatedAt > local.updatedAt ? local : cloud;

  const mergedPrefs = [...primary.preferences, ...secondary.preferences];
  return sanitizeCompanionMemory({
    nickname: primary.nickname || secondary.nickname,
    preferences: mergedPrefs,
    chatTurns: Math.max(local.chatTurns, cloud.chatTurns),
    updatedAt: Math.max(local.updatedAt, cloud.updatedAt),
  });
}
