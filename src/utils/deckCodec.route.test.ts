import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  readAppRoute,
  buildDeckUrl,
  buildReviewUrl,
  buildGrammarUrl,
  buildLessonUrl,
  buildWorksheetUrl,
  buildAssignmentUrl,
  buildJoinClassUrl,
  buildAdminUrl,
  buildHomeUrl,
  type AppRoute,
} from './deckCodec';

function atUrl(url: string) {
  const u = new URL(url, 'https://app.test');
  vi.stubGlobal('window', {
    location: { pathname: u.pathname, search: u.search, origin: u.origin },
  });
}

beforeEach(() => {
  vi.unstubAllGlobals();
});

const base = {
  deckId: null,
  assignmentId: null,
  classId: null,
  lessonId: null,
  worksheetId: null,
  joinCode: null,
  encodedData: null,
};

describe('readAppRoute — new path URLs', () => {
  it('parses home', () => {
    atUrl('/');
    expect(readAppRoute()).toEqual({ ...base, view: 'home' });
  });

  it('parses join code path', () => {
    atUrl('/join/abc12');
    expect(readAppRoute()).toEqual({ ...base, view: 'home', joinCode: 'ABC12' });
  });

  it('parses deck path with slash-containing id', () => {
    atUrl('/deck/a/b?d=PAYLOAD');
    expect(readAppRoute()).toEqual({
      ...base,
      view: 'study',
      deckId: 'a/b',
      encodedData: 'PAYLOAD',
    });
  });

  it('parses assignment path with class', () => {
    atUrl('/assignment/AS1?class=C1');
    expect(readAppRoute()).toEqual({
      ...base,
      view: 'study',
      assignmentId: 'AS1',
      classId: 'C1',
    });
  });

  it('parses lesson path with practice mode', () => {
    atUrl('/class/C1/lesson/L1?mode=flashcards');
    expect(readAppRoute()).toEqual({
      ...base,
      view: 'study',
      deckId: 'lesson-L1',
      classId: 'C1',
      lessonId: 'L1',
      lessonPracticeMode: 'flashcards',
    });
  });

  it('parses lesson path without mode as lesson view', () => {
    atUrl('/class/C1/lesson/L1');
    expect(readAppRoute()).toEqual({ ...base, view: 'lesson', classId: 'C1', lessonId: 'L1' });
  });

  it('parses worksheet path', () => {
    atUrl('/class/C1/worksheet/W1');
    expect(readAppRoute()).toEqual({
      ...base,
      view: 'worksheet',
      classId: 'C1',
      worksheetId: 'W1',
    });
  });

  it('parses review path with tab/level/unit/lesson/student view', () => {
    atUrl('/review?tab=part1&level=A&class=C1&unit=U1&lesson=L1&view=user');
    expect(readAppRoute()).toEqual({
      ...base,
      view: 'review',
      classId: 'C1',
      reviewTab: 'part1',
      reviewLevel: 'A',
      reviewUnit: 'U1',
      reviewLessonId: 'L1',
      reviewStudentView: true,
    });
  });

  it('parses grammar path with topic and class', () => {
    atUrl('/grammar?topic=T1&class=C1');
    expect(readAppRoute()).toEqual({
      ...base,
      view: 'grammar',
      classId: 'C1',
      grammarTopicId: 'T1',
    });
  });

  it('parses admin path', () => {
    atUrl('/admin');
    expect(readAppRoute()).toEqual({ ...base, view: 'admin' });
  });
});

describe('readAppRoute — legacy query URLs parse identically', () => {
  const cases: Array<[string, AppRoute]> = [
    ['/?page=review&tab=part2', { ...base, view: 'review', reviewTab: 'part2' }],
    ['/?page=grammar&topic=T1', { ...base, view: 'grammar', grammarTopicId: 'T1' }],
    ['/?page=admin', { ...base, view: 'admin' }],
    ['/?join=abc12', { ...base, view: 'home', joinCode: 'ABC12' }],
    ['/?deck=D1&d=PAY', { ...base, view: 'study', deckId: 'D1', encodedData: 'PAY' }],
    ['/?assignment=A1', { ...base, view: 'study', assignmentId: 'A1' }],
    [
      '/?class=C1&lesson=L1&mode=dictation',
      {
        ...base,
        view: 'study',
        deckId: 'lesson-L1',
        classId: 'C1',
        lessonId: 'L1',
        lessonPracticeMode: 'dictation',
      },
    ],
    ['/?class=C1&lesson=L1', { ...base, view: 'lesson', classId: 'C1', lessonId: 'L1' }],
    ['/?class=C1&worksheet=W1', { ...base, view: 'worksheet', classId: 'C1', worksheetId: 'W1' }],
  ];
  for (const [url, expected] of cases) {
    it(`parses ${url}`, () => {
      atUrl(url);
      expect(readAppRoute()).toEqual(expected);
    });
  }
});

describe('builders emit canonical path URLs', () => {
  it('deck url', () => {
    expect(
      buildDeckUrl(
        {
          id: 'D1',
          title: 't',
          subtitle: 's',
          isCustom: false,
          items: [],
        },
        false
      )
    ).toBe('/deck/D1');
  });

  it('assignment url drops class=all', () => {
    expect(buildAssignmentUrl('A1', false, 'all')).toBe('/assignment/A1');
    expect(buildAssignmentUrl('A1', false, 'C1')).toBe('/assignment/A1?class=C1');
  });

  it('lesson url with mode', () => {
    expect(buildLessonUrl('C1', 'L1', false, 'game')).toBe('/class/C1/lesson/L1?mode=game');
    expect(buildLessonUrl('C1', 'L1', false)).toBe('/class/C1/lesson/L1');
  });

  it('worksheet url', () => {
    expect(buildWorksheetUrl('C1', 'W1', false)).toBe('/class/C1/worksheet/W1');
  });

  it('review url omits defaults', () => {
    expect(buildReviewUrl('full', undefined, false)).toBe('/review');
    expect(buildReviewUrl('boards', 'B', false, 'C1', 'all', 'L9', true)).toBe(
      '/review?tab=boards&level=B&class=C1&lesson=L9&view=user'
    );
  });

  it('grammar url', () => {
    expect(buildGrammarUrl(undefined, false)).toBe('/grammar');
    expect(buildGrammarUrl('T1', false, 'C1')).toBe('/grammar?topic=T1&class=C1');
  });

  it('join + admin + home urls', () => {
    expect(buildJoinClassUrl('ab1', false)).toBe('/join/AB1');
    expect(buildAdminUrl(false)).toBe('/admin');
    expect(buildHomeUrl(false)).toBe('/');
  });
});
