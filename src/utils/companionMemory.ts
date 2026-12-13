export const COMPANION_MEMORY_KEY = 'flyers_companion_memory_v1';
export const MEMORY_NOTE_MAX = 120;

const MEMORY_PREFERENCES_CAP = 5;
const MEMORY_DIGEST_CAP = 12;
const TURN_LOG_CAP = 24;
const TURN_LINE_MAX = 80;
const SESSION_EXCERPT_LINES = 12;

export interface CompanionMemory {
  version: 1;
  nickname: string;
  preferences: string[];
  chatDigest: string[];
  lastSession: { endedAt: number; excerpt: string };
  updatedAt: number;
}

export function defaultCompanionMemory(): CompanionMemory {
  return {
    version: 1,
    nickname: '',
    preferences: [],
    chatDigest: [],
    lastSession: { endedAt: 0, excerpt: '' },
    updatedAt: 0,
  };
}

function isValidMemory(value: unknown): value is CompanionMemory {
  return isValidCompanionMemory(value);
}

export function isValidCompanionMemory(value: unknown): value is CompanionMemory {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<CompanionMemory>;
  return (
    v.version === 1 &&
    typeof v.nickname === 'string' &&
    Array.isArray(v.preferences) &&
    Array.isArray(v.chatDigest) &&
    !!v.lastSession && typeof v.lastSession.endedAt === 'number' && typeof v.lastSession.excerpt === 'string'
  );
}

function clampMemory(m: CompanionMemory): CompanionMemory {
  return {
    version: 1,
    nickname: m.nickname.slice(0, 40),
    preferences: m.preferences.slice(0, MEMORY_PREFERENCES_CAP),
    chatDigest: m.chatDigest.slice(-MEMORY_DIGEST_CAP),
    lastSession: { endedAt: m.lastSession.endedAt, excerpt: m.lastSession.excerpt },
    updatedAt: m.updatedAt,
  };
}

// Dữ liệu cloud/lưu trữ ngoài → CompanionMemory an toàn hoặc null (không throw).
export function sanitizeCompanionMemory(value: unknown): CompanionMemory | null {
  return isValidCompanionMemory(value) ? clampMemory(value) : null;
}

// Gộp memory local + cloud cho sync đa thiết bị: phía nào updatedAt mới hơn thắng toàn bộ;
// bằng nhau thì gộp từng trường (nickname ưu tiên giá trị không rỗng, union preferences/digest).
export function mergeCompanionMemory(
  local: CompanionMemory,
  cloud: CompanionMemory | null
): CompanionMemory {
  if (!cloud) return clampMemory(local);
  if (cloud.updatedAt > local.updatedAt) return clampMemory(cloud);
  if (local.updatedAt > cloud.updatedAt) return clampMemory(local);

  const nick = (cloud.nickname.trim() ? cloud.nickname : local.nickname).slice(0, 40);
  const seen = new Set<string>();
  const prefs: string[] = [];
  for (const p of [...local.preferences, ...cloud.preferences]) {
    const key = p.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    prefs.push(p);
    if (prefs.length >= MEMORY_PREFERENCES_CAP) break;
  }
  const digestSeen = new Set<string>();
  const digest: string[] = [];
  for (const line of [...local.chatDigest, ...cloud.chatDigest]) {
    if (digestSeen.has(line)) continue;
    digestSeen.add(line);
    digest.push(line);
  }
  const lastSession =
    cloud.lastSession.endedAt > local.lastSession.endedAt ? cloud.lastSession : local.lastSession;
  return clampMemory({
    ...local,
    nickname: nick,
    preferences: prefs,
    chatDigest: digest.slice(-MEMORY_DIGEST_CAP),
    lastSession,
    updatedAt: Math.max(local.updatedAt, cloud.updatedAt),
  });
}

export function readCompanionMemory(): CompanionMemory {
  try {
    const raw = localStorage.getItem(COMPANION_MEMORY_KEY);
    if (!raw) return defaultCompanionMemory();
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidMemory(parsed)) return defaultCompanionMemory();
    return {
      ...parsed,
      nickname: parsed.nickname.slice(0, 40),
      preferences: parsed.preferences.slice(0, MEMORY_PREFERENCES_CAP),
      chatDigest: parsed.chatDigest.slice(-MEMORY_DIGEST_CAP),
    };
  } catch {
    return defaultCompanionMemory();
  }
}

export function writeCompanionMemory(
  partial: Partial<Omit<CompanionMemory, 'version' | 'updatedAt'>>
): CompanionMemory {
  const current = readCompanionMemory();
  const next: CompanionMemory = {
    ...current,
    ...partial,
    nickname: (partial.nickname ?? current.nickname).slice(0, 40),
    preferences: (partial.preferences ?? current.preferences)
      .slice(0, MEMORY_PREFERENCES_CAP),
    chatDigest: (partial.chatDigest ?? current.chatDigest)
      .slice(-MEMORY_DIGEST_CAP),
    version: 1,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(COMPANION_MEMORY_KEY, JSON.stringify(next));
  } catch {
    // storage đầy/hỏng — bỏ qua, không crash
  }
  syncMemoryToCloudFireAndForget(next);
  return next;
}

// Push-fire-and-forget lên Firestore per-uid (users/{uid}/companion/memory).
// Dynamic import để tránh circular import tĩnh (firestoreSync import module này).
// Lỗi sync không bao giờ crash app — localStorage vẫn là nguồn sự thật.
function syncMemoryToCloudFireAndForget(memory: CompanionMemory): void {
  if (typeof window === 'undefined') return;
  void (async () => {
    try {
      const { auth } = await import('../firebase');
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      const { syncCompanionMemoryToCloud } = await import('./firestoreSync');
      await syncCompanionMemoryToCloud(uid, memory);
    } catch (error) {
      console.warn('Companion memory cloud sync failed (local kept):', error);
    }
  })();
}

const NAME_GROUP = '[\\p{L}\\d][\\p{L}\\d\\s]{0,29}';
const NICKNAME_PATTERNS = [
  new RegExp(`gọi\\s+(?:mình|tôi|ta|em|anh|chị)\\s+là\\s+["“']?(${NAME_GROUP})["”']?`, 'iu'),
  new RegExp(`tên\\s+(?:mình|tôi|ta|em|anh|chị)\\s+là\\s+["“']?(${NAME_GROUP})["”']?`, 'iu'),
];

// hạt đuôi tiếng Việt — bỏ khỏi nickname bắt được ("Nam nhé" → "Nam")
const TRAILING_PARTICLES = /(?:\s+(?:nhé|nha|nhá|đi|nào|ơi|nhỉ|à|há|thôi|cơ))+$/iu;
// preference chỉ nhận khi note mang đại từ ngôi 1 (fact của user, không phải mệnh lệnh)
const PREFERENCE_HINT = /(?<![\p{L}])(?:mình|tôi|tớ|em|anh|chị|con|bé)(?![\p{L}])/iu;

export function extractNickname(text: string): string {
  const t = text.trim();
  for (const re of NICKNAME_PATTERNS) {
    const m = t.match(re);
    if (m?.[1]) {
      return m[1]
        .trim()
        .replace(/\s+/g, ' ')
        .replace(TRAILING_PARTICLES, '')
        .slice(0, 40);
    }
  }
  return '';
}

export function applyMemoryNote(memory: CompanionMemory, note: string): CompanionMemory {
  const clean = note.trim().slice(0, MEMORY_NOTE_MAX);
  if (!clean) return memory;
  const nick = extractNickname(clean);
  if (nick) return writeCompanionMemory({ nickname: nick });
  if (!PREFERENCE_HINT.test(clean)) return memory;
  const exists = memory.preferences.some((p) => p.toLowerCase() === clean.toLowerCase());
  if (exists) return memory;
  return writeCompanionMemory({ preferences: [...memory.preferences, clean] });
}

export function applyUserMessageMemory(memory: CompanionMemory, userText: string): CompanionMemory {
  const nick = extractNickname(userText);
  if (nick && nick !== memory.nickname) return writeCompanionMemory({ nickname: nick });
  return memory;
}

// Tên để gọi user: nickname đã học ưu tiên, fallback displayName tài khoản đăng nhập.
export function resolveNickname(memoryNickname: string, authDisplayName?: string | null): string | undefined {
  const fromMemory = memoryNickname.trim();
  if (fromMemory) return fromMemory.slice(0, 40);
  const fromAuth = (authDisplayName ?? '').trim();
  if (fromAuth) return fromAuth.slice(0, 40);
  return undefined;
}

// Nhật ký hội thoại nén — module-level, không persistent (digest mới persistent)
let chatTurnLog: string[] = [];

function compressLine(text: string): string {
  const firstSentence = text.trim().split(/(?<=[.!?。])\s/)[0] || text.trim();
  return firstSentence.slice(0, TURN_LINE_MAX);
}

export function pushChatTurn(userText: string, assistantText: string): void {
  chatTurnLog.push(`Người dùng: ${compressLine(userText)}`);
  chatTurnLog.push(`Bubo: ${compressLine(assistantText)}`);
  if (chatTurnLog.length > TURN_LOG_CAP) {
    const overflow = chatTurnLog.slice(0, chatTurnLog.length - TURN_LOG_CAP);
    chatTurnLog = chatTurnLog.slice(chatTurnLog.length - TURN_LOG_CAP);
    const memory = readCompanionMemory();
    writeCompanionMemory({ chatDigest: [...memory.chatDigest, ...overflow].slice(-MEMORY_DIGEST_CAP) });
  }
}

export function endChatSession(): void {
  const excerpt = chatTurnLog.slice(-SESSION_EXCERPT_LINES).join(' | ');
  writeCompanionMemory({ lastSession: { endedAt: Date.now(), excerpt } });
  chatTurnLog = [];
}

export function resetChatTurnLog(): void {
  chatTurnLog = [];
}

export function peekChatTurnLog(): string[] {
  return chatTurnLog;
}
