import { describe, expect, it } from 'vitest';
import {
  checkClozeAnswer,
  evaluateRewriteOffline,
  parseClozeLine,
  tokenizeSentence,
} from './passageCloze';
import { buildToolBuilderPrompt } from './studioStore';
import sampleToolGap from '../../tools/lesson-kit/schemas/tool-gap-request.example.json';
import type { ToolGapRequest } from '../types/lessonKit';

describe('passageCloze helpers', () => {
  it('parses numbered bracketed cloze lines accurately', () => {
    const segments = parseClozeLine(
      "Alex: No, actually I'm (1) [preparing] for a (2) [presentation]."
    );
    const blanks = segments.filter((s) => s.type === 'blank');
    expect(blanks).toHaveLength(2);
    expect(blanks[0].answer).toBe('preparing');
    expect(blanks[1].answer).toBe('presentation');
  });

  it('matches cloze answers case-insensitively and ignores trailing punctuation', () => {
    expect(checkClozeAnswer('  Entry-level job. ', 'entry-level job')).toBe(true);
    expect(checkClozeAnswer('dream job', 'entry-level job')).toBe(false);
  });

  it('tokenizes sentences for scramble exercises', () => {
    expect(tokenizeSentence('My long-term goal is clear.')).toEqual([
      'My',
      'long-term',
      'goal',
      'is',
      'clear',
    ]);
  });
});

describe('evaluateRewriteOffline (3-layer grader)', () => {
  it('flags missing capitalization, preposition -ing rule, and missing collocation with inline error_spans', () => {
    const fb = evaluateRewriteOffline('i am good at motivate people', 'short-term goal');
    expect(fb.layer1_validation.length).toBeGreaterThan(0);
    expect(fb.layer2_errors.some((e) => e.category === 'Giới từ')).toBe(true);
    expect(fb.layer2_errors.some((e) => e.category === 'Chính tả')).toBe(true);
    expect(fb.error_spans?.some((s) => s.category === 'Giới từ' && fb.sentence?.slice(s.start, s.end) === 'good at motivate')).toBe(true);
    expect(fb.layer3_natural_rewrite.length).toBeGreaterThan(10);
  });

  it('validates clean sentences using the target collocation', () => {
    const fb = evaluateRewriteOffline(
      'My short-term goal is to improve my speaking skills.',
      'short-term goal / long-term goal'
    );
    expect(fb.layer2_errors).toHaveLength(0);
    expect(fb.recurring_error_category).toBeNull();
  });
});

describe('buildToolBuilderPrompt', () => {
  it('formats a handoff prompt containing trigger and QA gates', () => {
    const prompt = buildToolBuilderPrompt(sampleToolGap as ToolGapRequest);
    expect(prompt).toContain('tool-builder');
    expect(prompt).toContain('OPEN_SEQUENCE_SORTER');
    expect(prompt).toContain('security_spec.md');
  });
});
