import {
  COMPANION_MEMORY_MAX_NICKNAME,
  COMPANION_MEMORY_MAX_PREF_LEN,
  COMPANION_MEMORY_MAX_PREFS,
  type CompanionMemory,
} from './companionMemory';

export interface AutoMemoryExtraction {
  nickname?: string;
  addedPreferences: string[];
  patch: Partial<CompanionMemory> | null;
}

const NICKNAME_PATTERNS: RegExp[] = [
  /(?:gọi\s+mình\s+là|hãy\s+gọi\s+mình\s+là|tên\s+mình\s+là|mình\s+tên\s+là|mình\s+tên|biệt\s+danh\s+(?:của\s+mình\s+)?là)\s+["'“”]?([\p{L}\p{N}_\- ]{2,30})["'“”]?/iu,
  /(?:call\s+me|my\s+name\s+is|i'm|i\s+am)\s+["'“”]?([A-Za-z0-9_\- ]{2,28})["'“”]?/i,
];

const PREFERENCE_PATTERNS: Array<{ regex: RegExp; prefix: string }> = [
  {
    regex: /(?:mình\s+(?:rất\s+)?thích|mình\s+(?:rất\s+)?mê|mình\s+thích\s+học\s+về)\s+([^.!?\n,;]{3,70})/iu,
    prefix: 'Thích',
  },
  {
    regex: /(?:mình\s+hay\s+quên|mình\s+hay\s+nhầm|mình\s+yếu\s+phần)\s+([^.!?\n,;]{3,65})/iu,
    prefix: 'Cần ôn kỹ',
  },
  {
    regex: /(?:mình\s+muốn\s+luyện|mình\s+muốn\s+ôn|cho\s+ví\s+dụ\s+về)\s+([^.!?\n,;]{3,65})/iu,
    prefix: 'Muốn luyện',
  },
  {
    regex: /(?:i\s+(?:really\s+)?like|i\s+love)\s+([a-z0-9 ,'-]{3,60})/i,
    prefix: 'Thích',
  },
];

const STOP_NICKNAMES = new Set([
  'bạn',
  'cậu',
  'mình',
  'bubo',
  'pip',
  'draco',
  'kiko',
  'finny',
  'kero',
  'học sinh',
  'student',
  'ok',
  'yes',
  'no',
]);

function cleanPhrase(raw: string, maxLen: number): string {
  return raw
    .replace(/\s+(?:nhé|nha|ạ|nè|đó|nào|với|nhiều|lắm)$/iu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function extractAutoMemoryFromMessage(
  message: string,
  currentMemory: CompanionMemory
): AutoMemoryExtraction {
  const trimmed = message.trim();
  if (!trimmed) {
    return { addedPreferences: [], patch: null };
  }

  let detectedNickname: string | undefined;
  for (const pattern of NICKNAME_PATTERNS) {
    const match = trimmed.match(pattern);
    if (match?.[1]) {
      const candidate = cleanPhrase(match[1], COMPANION_MEMORY_MAX_NICKNAME);
      if (
        candidate.length >= 2 &&
        candidate.split(/\s+/).length <= 4 &&
        !STOP_NICKNAMES.has(candidate.toLowerCase()) &&
        candidate !== currentMemory.nickname
      ) {
        detectedNickname = candidate;
        break;
      }
    }
  }

  const existingLower = new Set(currentMemory.preferences.map((p) => p.toLowerCase()));
  const addedPreferences: string[] = [];

  for (const { regex, prefix } of PREFERENCE_PATTERNS) {
    if (currentMemory.preferences.length + addedPreferences.length >= COMPANION_MEMORY_MAX_PREFS) {
      break;
    }
    const match = trimmed.match(regex);
    if (!match?.[1]) continue;
    const body = cleanPhrase(match[1], COMPANION_MEMORY_MAX_PREF_LEN - prefix.length - 2);
    if (body.length < 3) continue;
    const formatted = `${prefix} ${body}`.slice(0, COMPANION_MEMORY_MAX_PREF_LEN);
    const key = formatted.toLowerCase();
    if (existingLower.has(key)) continue;
    // Also skip if existing preference already contains this topic
    if ([...existingLower].some((existing) => existing.includes(body.toLowerCase()))) continue;
    existingLower.add(key);
    addedPreferences.push(formatted);
  }

  if (!detectedNickname && addedPreferences.length === 0) {
    return { addedPreferences: [], patch: null };
  }

  const patch: Partial<CompanionMemory> = {};
  if (detectedNickname) {
    patch.nickname = detectedNickname;
  }
  if (addedPreferences.length > 0) {
    patch.preferences = [...currentMemory.preferences, ...addedPreferences].slice(
      0,
      COMPANION_MEMORY_MAX_PREFS
    );
  }

  return {
    nickname: detectedNickname,
    addedPreferences,
    patch,
  };
}
