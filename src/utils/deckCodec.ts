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
  if (typeof window === 'undefined') return '/';
  let path = window.location.pathname || '/';
  if (path.endsWith('/index.html')) {
    path = path.slice(0, -'index.html'.length) || '/';
  }
  const trimmed = path.replace(/\/+$/, '');
  if (trimmed.endsWith('/admin')) {
    return trimmed.slice(0, -'admin'.length) || '/';
  }
  const deckSegIndex = path.indexOf('/deck/');
  if (deckSegIndex !== -1) {
    return path.slice(0, deckSegIndex + 1) || '/';
  }
  return path.endsWith('/') ? path : `${path}/`;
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
  params.set('deck', deck.id);
  if (deck.isCustom) {
    params.set('d', encodeDeckPayload(deck));
  }
  const relative = `${getBasePath()}?${params.toString()}`;
  if (!absolute || typeof window === 'undefined') {
    return relative;
  }
  return `${getShareOrigin()}${relative}`;
}

export function buildAssignmentUrl(
  assignmentId: string,
  absolute = true,
  classId?: string
): string {
  const params = new URLSearchParams();
  if (classId && classId !== 'all') {
    params.set('class', classId);
  }
  params.set('assignment', assignmentId);
  const relative = `${getBasePath()}?${params.toString()}`;
  if (!absolute || typeof window === 'undefined') {
    return relative;
  }
  return `${getShareOrigin()}${relative}`;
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
  params.set('class', classId);
  params.set('lesson', lessonId);
  if (practiceMode) {
    params.set('mode', practiceMode);
  }
  const relative = `${getBasePath()}?${params.toString()}`;
  if (!absolute || typeof window === 'undefined') {
    return relative;
  }
  return `${getShareOrigin()}${relative}`;
}

export function buildWorksheetUrl(
  classId: string,
  worksheetId: string,
  absolute = true
): string {
  const params = new URLSearchParams();
  params.set('class', classId);
  params.set('worksheet', worksheetId);
  const relative = `${getBasePath()}?${params.toString()}`;
  if (!absolute || typeof window === 'undefined') {
    return relative;
  }
  return `${getShareOrigin()}${relative}`;
}

export function buildJoinClassUrl(joinCode: string, absolute = true): string {
  const params = new URLSearchParams();
  params.set('join', joinCode.toUpperCase());
  const relative = `${getBasePath()}?${params.toString()}`;
  if (!absolute || typeof window === 'undefined') {
    return relative;
  }
  return `${getShareOrigin()}${relative}`;
}

export function buildHomeUrl(absolute = false): string {
  const relative = getBasePath();
  if (!absolute || typeof window === 'undefined') {
    return relative;
  }
  return `${getShareOrigin()}${relative}`;
}

export function buildAdminUrl(absolute = false): string {
  const relative = `${getBasePath()}?page=admin`;
  if (!absolute || typeof window === 'undefined') {
    return relative;
  }
  return `${getShareOrigin()}${relative}`;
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
  params.set('page', 'review');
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
  const relative = `${getBasePath()}?${params.toString()}`;
  if (!absolute || typeof window === 'undefined') {
    return relative;
  }
  return `${getShareOrigin()}${relative}`;
}

export function buildGrammarUrl(
  topicId?: string,
  absolute = false,
  classId?: string
): string {
  const params = new URLSearchParams();
  params.set('page', 'grammar');
  if (topicId) {
    params.set('topic', topicId);
  }
  if (classId) {
    params.set('class', classId);
  }
  const relative = `${getBasePath()}?${params.toString()}`;
  if (!absolute || typeof window === 'undefined') {
    return relative;
  }
  return `${getShareOrigin()}${relative}`;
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
  const params = new URLSearchParams(window.location.search);
  const path = window.location.pathname.replace(/\/+$/, '');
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
    return {
      view: 'admin',
      deckId: null,
      assignmentId: null,
      classId: null,
      lessonId: null,
      worksheetId: null,
      joinCode: null,
      encodedData: null,
    };
  }

  if (params.get('page') === 'grammar') {
    return {
      view: 'grammar',
      deckId: null,
      assignmentId: null,
      classId: params.get('class'),
      lessonId: null,
      worksheetId: null,
      joinCode: null,
      encodedData: null,
      grammarTopicId: params.get('topic'),
    };
  }

  if (params.get('page') === 'review') {
    const rawTab = params.get('tab');
    const reviewTab =
      rawTab === 'part1' || rawTab === 'part2' || rawTab === 'boards' ? rawTab : 'full';
    const rawLevel = params.get('level');
    const reviewLevel = rawLevel === 'A' || rawLevel === 'B' ? rawLevel : undefined;
    const reviewClassId = params.get('class');
    const reviewUnit = params.get('unit');
    const reviewLessonId = params.get('lesson');
    const reviewStudentView = params.get('view') === 'user';
    return {
      view: 'review',
      deckId: null,
      assignmentId: null,
      classId: reviewClassId,
      lessonId: null,
      worksheetId: null,
      joinCode: null,
      encodedData: null,
      reviewTab,
      reviewLevel,
      reviewUnit,
      reviewLessonId,
      reviewStudentView,
    };
  }

  const classId = params.get('class');
  const lessonId = params.get('lesson');
  const worksheetId = params.get('worksheet');
  const assignmentId = params.get('assignment');
  const joinCode = params.get('join');
  const rawMode = params.get('mode');
  const lessonPracticeMode: LessonPracticeModeParam | undefined =
    rawMode === 'typing' ||
    rawMode === 'dictation' ||
    rawMode === 'choice' ||
    rawMode === 'flashcards' ||
    rawMode === 'wordbank' ||
    rawMode === 'video' ||
    rawMode === 'game'
      ? rawMode
      : undefined;

  if (classId && lessonId) {
    if (lessonPracticeMode) {
      return {
        view: 'study',
        deckId: `lesson-${lessonId}`,
        assignmentId: null,
        classId,
        lessonId,
        lessonPracticeMode,
        worksheetId: null,
        joinCode: null,
        encodedData: null,
      };
    }
    return {
      view: 'lesson',
      deckId: null,
      assignmentId: null,
      classId,
      lessonId,
      worksheetId: null,
      joinCode: null,
      encodedData: null,
    };
  }

  if (classId && worksheetId) {
    return {
      view: 'worksheet',
      deckId: null,
      assignmentId: null,
      classId,
      lessonId: null,
      worksheetId,
      joinCode: null,
      encodedData: null,
    };
  }

  let deckId = params.get('deck');
  const deckSegIndex = path.indexOf('/deck/');
  if (!deckId && deckSegIndex !== -1) {
    deckId = decodeURIComponent(path.slice(deckSegIndex + '/deck/'.length)) || null;
  }

  if (!deckId && !assignmentId) {
    return {
      view: 'home',
      deckId: null,
      assignmentId: null,
      classId,
      lessonId: null,
      worksheetId: null,
      joinCode: joinCode ? joinCode.trim().toUpperCase() : null,
      encodedData: null,
    };
  }

  return {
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
