import { describe, expect, it } from 'vitest';
import {
  ALL_ASSISTANT_TRIGGERS,
  ASSISTANT_ACTION_TRIGGERS,
  isValidAssistantTrigger,
  validateLessonKit,
  validateToolGapRequest,
} from '../types/lessonKit';
import sn4MvpKit from '../../tools/lesson-kit/kits/sn4_unit4_careers_mvp.json';
import sn2ChalkKit from '../../tools/lesson-kit/kits/sn2_time_and_when_chalkboard.json';
import sampleToolGap from '../../tools/lesson-kit/schemas/tool-gap-request.example.json';

describe('assistant action triggers', () => {
  it('defines all 6 action groups with unique triggers including DRAW_WHITEBOARD_CLOCK', () => {
    expect(Object.keys(ASSISTANT_ACTION_TRIGGERS)).toEqual([
      'lego_and_diagnostic',
      'audio_and_video_lab',
      'whiteboard_and_speaking',
      'writing_and_retention',
      'assessment_and_toeic',
      'teacher_and_classroom',
    ]);
    expect(ALL_ASSISTANT_TRIGGERS.length).toBe(new Set(ALL_ASSISTANT_TRIGGERS).size);
    expect(isValidAssistantTrigger('WRITE_WHITEBOARD_STEP')).toBe(true);
    expect(isValidAssistantTrigger('DRAW_WHITEBOARD_CLOCK')).toBe(true);
    expect(isValidAssistantTrigger('GRADE_REWRITE_3_LAYERS')).toBe(true);
    expect(isValidAssistantTrigger('UNKNOWN_TRIGGER')).toBe(false);
  });
});

describe('validateLessonKit', () => {
  it('validates the Speak Now 4 Unit 4 MVP kit with zero errors', () => {
    const result = validateLessonKit(sn4MvpKit);
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(sn4MvpKit.board_steps).toHaveLength(5);
  });

  it('validates the Speak Now 2 clock & when-timeline kit with zero errors', () => {
    const result = validateLessonKit(sn2ChalkKit);
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(sn2ChalkKit.board_steps).toHaveLength(3);
  });

  it('rejects kits with more than 3 quick replies or invalid triggers', () => {
    const bad = {
      ...sn4MvpKit,
      board_steps: [
        {
          ...sn4MvpKit.board_steps[0],
          trigger: 'NOT_A_TRIGGER',
          assistant_turn: {
            ...sn4MvpKit.board_steps[0].assistant_turn,
            quick_replies: ['a', 'b', 'c', 'd'],
          },
        },
      ],
    };
    const result = validateLessonKit(bad);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('trigger'))).toBe(true);
    expect(result.errors.some((e) => e.includes('quick_replies'))).toBe(true);
  });
});

describe('validateToolGapRequest', () => {
  it('validates the sample ToolGapRequest payload', () => {
    const result = validateToolGapRequest(sampleToolGap);
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('rejects requests missing required QA gates or bad trigger format', () => {
    const result = validateToolGapRequest({
      ...sampleToolGap,
      proposed_trigger: 'open-sequence',
      requires_qa_gate: ['vitest'],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('UPPER_SNAKE_CASE'))).toBe(true);
    expect(result.errors.some((e) => e.includes('security_spec.md'))).toBe(true);
    expect(result.errors.some((e) => e.includes('firestore.rules'))).toBe(true);
  });
});
