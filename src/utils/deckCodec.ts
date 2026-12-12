import { VocabDeck, VocabItem } from '../data/flyersDecks';

interface CompactDeckPayload {
  t: string;
  s?: string;
  i: Array<[string, string, string?, string?, string?, string?]>;
}

export function encodeDeckPayload(deck: VocabDeck): string {
  const compact: CompactDeckPayload = {
    t: deck.title,
    s: deck.subtitle,
    i: deck.items.map((item) => [
      item.vi,
      item.en,
      item.pos || '',
      item.ipa || '',
      item.example || '',
      item.exampleVi || '',
    ]),
  };
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let idx = 0; idx < bytes.length; idx += 1) {
    binary += String.fromCharCode(bytes[idx]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function decodeDeckPayload(encoded: string, deckId: string): VocabDeck | null {
  try {
    const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let idx = 0; idx < binary.length; idx += 1) {
      bytes[idx] = binary.charCodeAt(idx);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as CompactDeckPayload;

    if (!parsed || typeof parsed.t !== 'string' || !Array.isArray(parsed.i)) {
      return null;
    }

    const items: VocabItem[] = parsed.i
      .filter((row) => Array.isArray(row) && row[0] && row[1])
      .map((row, index) => ({
        id: `${deckId}-${index + 1}`,
        vi: String(row[0]),
        en: String(row[1]),
        pos: row[2] ? String(row[2]) : undefined,
        ipa: row[3] ? String(row[3]) : undefined,
        example: row[4] ? String(row[4]) : undefined,
        exampleVi: row[5] ? String(row[5]) : undefined,
      }));

    if (items.length === 0) return null;

    return {
      id: deckId,
      title: parsed.t,
      subtitle: parsed.s || `Bộ từ vựng · ${items.length} từ`,
      isCustom: true,
      items,
    };
  } catch {
    return null;
  }
}

export function getBasePath(): string {
  return '/';
}

const PRACTICE_MODES = [
  'typing',
  'dictation',
  'choice',
  'flashcards',
  'wordbank',
  'video',
  'game',
] as const;

function parsePracticeMode(raw: string | null): LessonPracticeModeParam | undefined {
  return (PRACTICE_MODES as readonly string[]).includes(raw || '')
    ? (raw as LessonPracticeModeParam)
    : undefined;
}

function emptyRoute(): AppRoute {
  return {
    view: 'home',
    deckId: null,
    assignmentId: null,
    classId: null,
    lessonId: null,
    worksheetId: null,
    joinCode: null,
    encodedData: null,
  };
}

/** Encode a deck id that may contain slashes as path segments (encode each segment). */
function encodeDeckPath(id: string): string {
  return id.split('/').map(encodeURIComponent).join('/');
}

/** Inverse of encodeDeckPath for the /deck/[...deckPath] catch-all. */
function decodeDeckPath(segments: string[]): string {
  return segments.map(decodeURIComponent).join('/');
}

function prefixOrigin(absolute: boolean, path: string): string {
  if (!absolute || typeof window === 'undefined') return path;
  return `${getShareOrigin()}${path}`;
}

export function getShareOrigin(): string {
  if (typeof window === 'undefined') return '';
  const { origin, hostname, protocol, port } = window.location;
  if (hostname.startsWith('ais-dev-')) {
    return `${protocol}//ais-pre-${hostname.slice('ais-dev-'.length)}${port ? `:${port}` : ''}`;
  }
  return origin;
}

export function isPreviewDevHost(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname.startsWith('ais-dev-');
}

export function buildDeckUrl(deck: VocabDeck, absolute = true): string {
  const params = new URLSearchParams();
  if (deck.isCustom) {
    params.set('d', encodeDeckPayload(deck));
  }
  const qs = params.toString();
  return prefixOrigin(absolute, `/deck/${encodeDeckPath(deck.id)}${qs ? `?${qs}` : ''}`);
}

export function buildAssignmentUrl(assignmentId: string, absolute = true, classId?: string): string {
  const params = new URLSearchParams();
  if (classId && classId !== 'all') {
    params.set('class', classId);
  }
  const qs = params.toString();
  return prefixOrigin(absolute, `/assignment/${encodeURIComponent(assignmentId)}${qs ? `?${qs}` : ''}`);
}

export type LessonPracticeModeParam =
  | 'typing'
  | 'dictation'
  | 'choice'
  | 'flashcards'
  | 'wordbank'
  | 'video'
  | 'game';

export function buildLessonUrl(
  classId: string,
  lessonId: string,
  absolute = true,
  practiceMode?: LessonPracticeModeParam
): string {
  const params = new URLSearchParams();
  if (practiceMode) {
    params.set('mode', practiceMode);
  }
  const qs = params.toString();
  return prefixOrigin(
    absolute,
    `/class/${encodeURIComponent(classId)}/lesson/${encodeURIComponent(lessonId)}${qs ? `?${qs}` : ''}`
  );
}

export function buildWorksheetUrl(classId: string, worksheetId: string, absolute = true): string {
  return prefixOrigin(
    absolute,
    `/class/${encodeURIComponent(classId)}/worksheet/${encodeURIComponent(worksheetId)}`
  );
}

export function buildJoinClassUrl(joinCode: string, absolute = true): string {
  return prefixOrigin(absolute, `/join/${encodeURIComponent(joinCode.toUpperCase())}`);
}

export function buildHomeUrl(absolute = false): string {
  return prefixOrigin(absolute, '/');
}

export function buildAdminUrl(absolute = false): string {
  return prefixOrigin(absolute, '/admin');
}

export function buildReviewUrl(
  tab: 'full' | 'part1' | 'part2' | 'boards' = 'full',
  classLevel?: 'A' | 'B',
  absolute = false,
  classId?: string,
  unitKey?: string,
  lessonId?: string,
  studentView = false
): string {
  const params = new URLSearchParams();
  if (tab && tab !== 'full') {
    params.set('tab', tab);
  }
  if (classLevel) {
    params.set('level', classLevel);
  }
  if (classId) {
    params.set('class', classId);
  }
  if (unitKey && unitKey !== 'all') {
    params.set('unit', unitKey);
  }
  if (lessonId && lessonId !== 'all') {
    params.set('lesson', lessonId);
  }
  if (studentView) {
    params.set('view', 'user');
  }
  const qs = params.toString();
  return prefixOrigin(absolute, `/review${qs ? `?${qs}` : ''}`);
}

export function buildGrammarUrl(topicId?: string, absolute = false, classId?: string): string {
  const params = new URLSearchParams();
  if (topicId) {
    params.set('topic', topicId);
  }
  if (classId) {
    params.set('class', classId);
  }
  const qs = params.toString();
  return prefixOrigin(absolute, `/grammar${qs ? `?${qs}` : ''}`);
}

export interface AppRoute {
  view: 'home' | 'study' | 'lesson' | 'worksheet' | 'admin' | 'review' | 'grammar';
  deckId: string | null;
  assignmentId: string | null;
  classId: string | null;
  lessonId: string | null;
  lessonPracticeMode?: LessonPracticeModeParam;
  worksheetId: string | null;
  joinCode: string | null;
  encodedData: string | null;
  reviewTab?: 'full' | 'part1' | 'part2' | 'boards';
  reviewLevel?: 'A' | 'B';
  reviewUnit?: string | null;
  reviewLessonId?: string | null;
  reviewStudentView?: boolean;
  grammarTopicId?: string | null;
}

export function readAppRoute(): AppRoute {
  if (typeof window === 'undefined') {
    return emptyRoute();
  }
  const params = new URLSearchParams(window.location.search);
  const path = window.location.pathname.replace(/\/+$/, '');

  // --- path-based routes (canonical) ---
  if (path === '/admin') {
    return { ...emptyRoute(), view: 'admin' };
  }
  if (path === '/review') {
    return { ...reviewRouteFromParams(params) };
  }
  if (path === '/grammar') {
    return { ...grammarRouteFromParams(params) };
  }
  const joinMatch = path.match(/^\/join\/([^/]+)$/);
  if (joinMatch) {
    return {
      ...emptyRoute(),
      joinCode: decodeURIComponent(joinMatch[1]).trim().toUpperCase(),
    };
  }
  const lessonMatch = path.match(/^\/class\/([^/]+)\/lesson\/([^/]+)$/);
  if (lessonMatch) {
    const classId = decodeURIComponent(lessonMatch[1]);
    const lessonId = decodeURIComponent(lessonMatch[2]);
    const mode = parsePracticeMode(params.get('mode'));
    if (mode) {
      return {
        ...emptyRoute(),
        view: 'study',
        deckId: `lesson-${lessonId}`,
        classId,
        lessonId,
        lessonPracticeMode: mode,
      };
    }
    return { ...emptyRoute(), view: 'lesson', classId, lessonId };
  }
  const worksheetMatch = path.match(/^\/class\/([^/]+)\/worksheet\/([^/]+)$/);
  if (worksheetMatch) {
    return {
      ...emptyRoute(),
      view: 'worksheet',
      classId: decodeURIComponent(worksheetMatch[1]),
      worksheetId: decodeURIComponent(worksheetMatch[2]),
    };
  }
  const assignmentMatch = path.match(/^\/assignment\/([^/]+)$/);
  if (assignmentMatch) {
    return {
      ...emptyRoute(),
      view: 'study',
      assignmentId: decodeURIComponent(assignmentMatch[1]),
      classId: params.get('class'),
    };
  }
  if (path.startsWith('/deck/')) {
    const tail = path.slice('/deck/'.length);
    if (tail) {
      return {
        ...emptyRoute(),
        view: 'study',
        deckId: decodeDeckPath(tail.split('/')),
        encodedData: params.get('d'),
      };
    }
  }

  // --- legacy query-param routes (bookmarks / old shared links) ---
  const hasContentQuery = Boolean(
    params.get('deck') ||
      params.get('assignment') ||
      params.get('join') ||
      (params.get('class') && (params.get('lesson') || params.get('worksheet'))) ||
      params.get('page') === 'review' ||
      params.get('page') === 'grammar'
  );
  const isAdmin = params.get('page') === 'admin' || (!hasContentQuery && path.endsWith('/admin'));
  if (isAdmin) {
    return { ...emptyRoute(), view: 'admin' };
  }
  if (params.get('page') === 'grammar') {
    return grammarRouteFromParams(params);
  }
  if (params.get('page') === 'review') {
    return reviewRouteFromParams(params);
  }

  const classId = params.get('class');
  const lessonId = params.get('lesson');
  const worksheetId = params.get('worksheet');
  const assignmentId = params.get('assignment');
  const joinCode = params.get('join');
  const lessonPracticeMode = parsePracticeMode(params.get('mode'));

  if (classId && lessonId) {
    if (lessonPracticeMode) {
      return {
        ...emptyRoute(),
        view: 'study',
        deckId: `lesson-${lessonId}`,
        classId,
        lessonId,
        lessonPracticeMode,
      };
    }
    return { ...emptyRoute(), view: 'lesson', classId, lessonId };
  }
  if (classId && worksheetId) {
    return { ...emptyRoute(), view: 'worksheet', classId, worksheetId };
  }

  let deckId = params.get('deck');
  const deckSegIndex = path.indexOf('/deck/');
  if (!deckId && deckSegIndex !== -1) {
    deckId = decodeURIComponent(path.slice(deckSegIndex + '/deck/'.length)) || null;
  }

  if (!deckId && !assignmentId) {
    return {
      ...emptyRoute(),
      classId,
      joinCode: joinCode ? joinCode.trim().toUpperCase() : null,
    };
  }

  return {
    ...emptyRoute(),
    view: 'study',
    deckId,
    assignmentId,
    classId,
    lessonId: null,
    worksheetId: null,
    joinCode: null,
    encodedData: params.get('d'),
  };
}

function reviewRouteFromParams(params: URLSearchParams): AppRoute {
  const rawTab = params.get('tab');
  const reviewTab =
    rawTab === 'part1' || rawTab === 'part2' || rawTab === 'boards' ? rawTab : 'full';
  const rawLevel = params.get('level');
  const reviewLevel = rawLevel === 'A' || rawLevel === 'B' ? rawLevel : undefined;
  return {
    ...emptyRoute(),
    view: 'review',
    classId: params.get('class'),
    reviewTab,
    reviewLevel,
    reviewUnit: params.get('unit') ?? undefined,
    reviewLessonId: params.get('lesson') ?? undefined,
    reviewStudentView: params.get('view') === 'user' ? true : undefined,
  };
}

function grammarRouteFromParams(params: URLSearchParams): AppRoute {
  return {
    ...emptyRoute(),
    view: 'grammar',
    classId: params.get('class'),
    grammarTopicId: params.get('topic'),
  };
}
