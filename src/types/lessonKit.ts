export const ASSISTANT_ACTION_TRIGGERS = {
  lego_and_diagnostic: [
    'OPEN_LEGO_DECODER',
    'LAUNCH_AFFIX_DRILL',
    'OPEN_COLLOCATION_MATCH',
    'RUN_STUDY_GUIDE_DIAGNOSTIC',
  ],
  audio_and_video_lab: [
    'OPEN_DICTATION',
    'TRIM_AUDIO_SEGMENT',
    'OPEN_READALOUD',
    'LAUNCH_VIDEO_CLOZE',
    'SWITCH_CONVERSATION_DRILL',
  ],
  whiteboard_and_speaking: [
    'WRITE_WHITEBOARD_STEP',
    'HIGHLIGHT_WHITEBOARD_LEGO',
    'DRAW_WHITEBOARD_TIMELINE',
    'DRAW_WHITEBOARD_CLOCK',
    'START_ROLEPLAY_3D',
    'OPEN_CONFIDENCE_BOOSTER',
    'TRIGGER_SELF_ASSESSMENT',
    'OPEN_LANGUAGE_BOOSTER',
  ],
  writing_and_retention: [
    'OPEN_REWRITE_NOTEBOOK',
    'GRADE_REWRITE_3_LAYERS',
    'LOG_RECURRING_ERROR',
  ],
  assessment_and_toeic: [
    'LAUNCH_UNIT_QUIZ',
    'START_STANDARDIZED_MOCK',
  ],
  teacher_and_classroom: [
    'SCAN_WHITEBOARD_OCR',
    'GENERATE_LESSON_KIT',
    'EXPORT_WORKSHEET_PRINT',
  ],
} as const;

export type AssistantActionTrigger =
  (typeof ASSISTANT_ACTION_TRIGGERS)[keyof typeof ASSISTANT_ACTION_TRIGGERS][number];

export const ALL_ASSISTANT_TRIGGERS: readonly AssistantActionTrigger[] = Object.values(
  ASSISTANT_ACTION_TRIGGERS
).flat();

const TRIGGER_SET = new Set<string>(ALL_ASSISTANT_TRIGGERS);

export const COMPANION_EVENTS = [
  'IDLE_ON_LESSON',
  'AUDIO_REPLAYED_MULTIPLE',
  'REPEATED_ERROR_2X',
  'DIALOGUE_TURN_1_DONE',
  'REWRITE_SUBMITTED',
  'NEED_MORE_PRACTICE_SELECTED',
] as const;

export type CompanionEvent = (typeof COMPANION_EVENTS)[number];

export const LESSON_STEP_KEYS = [
  '1_vocabulary_and_lego',
  '2_conversation_variants',
  '3_language_booster_and_grammar',
  '4_listening_pronunciation_lab',
  '5_confidence_rewrite_cando',
] as const;

export type LessonStepKey = (typeof LESSON_STEP_KEYS)[number];

export interface LegoSegments {
  sentence: string;
  S: string;
  V: string;
  O?: string;
  C?: string;
  modifier_note?: string;
  modifiers?: Array<{ label: string; text: string; color?: 'sky' | 'amber' | 'violet' }>;
}

export interface BoardCueCard {
  written: string;
  spoken_cue: string;
  note: string;
  audio_text?: string;
}

export interface ClockCue {
  hour: number;
  minute: number;
  mode: 'after' | 'to';
  phrase: string;
  board_cue: string;
  display_time: string;
}

export interface RephrasingHint {
  term: string;
  english_clue: string;
}

export interface QaPair {
  ask: string;
  answer: string;
}

export interface JustInTimeGrammar {
  source: string;
  example_from_story: string;
  lego_rule: string;
}

export interface RewritePrompt {
  target_collocation: string;
  table_4_rows: string[];
}

export interface BoardDisplay {
  headline: string;
  target_vocabulary?: string[];
  rephrasing_hints?: RephrasingHint[];
  lego_segments?: LegoSegments;
  timeline_mode?: 'career_goals' | 'when_interruption';
  clock_cue?: ClockCue;
  board_cues?: string[];
  board_cue_cards?: BoardCueCard[];
  dialogue_base?: string[];
  substitution_slots?: string[];
  dialogue_additions?: string[];
  qa_pairs?: QaPair[];
  just_in_time_grammar?: JustInTimeGrammar;
  preview_guesses?: string[];
  audio_script_source?: string;
  trimmed_segment_for_dictation?: string;
  cloze_snippet?: string[];
  rewrite_prompt?: RewritePrompt;
  can_do_statements?: string[];
}

export interface AssistantTurnSpec {
  speech: string;
  mood: string;
  quick_replies?: string[];
  safety_net_on_2x_error?: {
    trigger: AssistantActionTrigger;
    hint_speech: string;
  };
  on_need_more_practice?: {
    trigger?: AssistantActionTrigger;
    triggers?: AssistantActionTrigger[];
    target_unit?: string;
  };
  on_audio_replayed_multiple?: {
    triggers: AssistantActionTrigger[];
  };
  on_rewrite_submitted?: {
    trigger: AssistantActionTrigger;
  };
}

export interface BoardStep {
  step_id: string;
  lesson_step: LessonStepKey;
  trigger: AssistantActionTrigger;
  asset_priority: 1 | 2 | 3;
  asset_path?: string;
  board_display: BoardDisplay;
  assistant_turn: AssistantTurnSpec;
}

export interface LessonKit {
  kit_id: string;
  title: string;
  target_level: string;
  ui_mode: 'minimal_assistant_first';
  lessons_covered: string[];
  board_steps: BoardStep[];
}

export const QA_GATE_CHECKS = [
  'vitest',
  'lint',
  'build',
  'security_spec.md',
  'firestore.rules',
] as const;

export type QaGateCheck = (typeof QA_GATE_CHECKS)[number];

export interface ToolGapRequest {
  request_id: string;
  lesson_context: string;
  detected_need: string;
  why_existing_targets_insufficient: string;
  proposed_trigger: string;
  ui_constraints: string[];
  requires_qa_gate: QaGateCheck[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function isValidAssistantTrigger(value: string): value is AssistantActionTrigger {
  return TRIGGER_SET.has(value);
}

export function validateLessonKit(input: unknown): ValidationResult {
  const errors: string[] = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, errors: ['LessonKit phải là một JSON object.'] };
  }
  const kit = input as Partial<LessonKit>;
  if (!kit.kit_id || typeof kit.kit_id !== 'string') errors.push('Thiếu kit_id.');
  if (!kit.title || typeof kit.title !== 'string') errors.push('Thiếu title.');
  if (kit.ui_mode !== 'minimal_assistant_first') {
    errors.push('ui_mode phải là "minimal_assistant_first".');
  }
  if (!Array.isArray(kit.lessons_covered) || kit.lessons_covered.length === 0) {
    errors.push('lessons_covered phải là mảng khác rỗng.');
  }
  if (!Array.isArray(kit.board_steps) || kit.board_steps.length === 0) {
    errors.push('board_steps phải là mảng khác rỗng.');
    return { valid: false, errors };
  }

  const seenIds = new Set<string>();
  const validStepKeys = new Set<string>(LESSON_STEP_KEYS);

  for (const [idx, step] of kit.board_steps.entries()) {
    const label = `board_steps[${idx}]`;
    if (!step?.step_id || typeof step.step_id !== 'string') {
      errors.push(`${label}: thiếu step_id.`);
    } else if (seenIds.has(step.step_id)) {
      errors.push(`${label}: trùng step_id "${step.step_id}".`);
    } else {
      seenIds.add(step.step_id);
    }

    if (!validStepKeys.has(step?.lesson_step)) {
      errors.push(`${label}: lesson_step không hợp lệ (${String(step?.lesson_step)}).`);
    }
    if (!isValidAssistantTrigger(String(step?.trigger || ''))) {
      errors.push(`${label}: trigger không hợp lệ (${String(step?.trigger)}).`);
    }
    if (![1, 2, 3].includes(step?.asset_priority)) {
      errors.push(`${label}: asset_priority phải là 1, 2 hoặc 3.`);
    }
    if (step?.asset_path && !step.asset_path.startsWith('public/assets/lessons/')) {
      errors.push(`${label}: asset_path phải nằm trong public/assets/lessons/.`);
    }
    if (!step?.board_display?.headline) {
      errors.push(`${label}: thiếu board_display.headline.`);
    }
    if (!step?.assistant_turn?.speech) {
      errors.push(`${label}: thiếu assistant_turn.speech.`);
    }
    if (
      Array.isArray(step?.assistant_turn?.quick_replies) &&
      step.assistant_turn.quick_replies.length > 3
    ) {
      errors.push(`${label}: quick_replies tối đa 3 nút theo chuẩn Minimal UI.`);
    }

    const safety = step?.assistant_turn?.safety_net_on_2x_error;
    if (safety && !isValidAssistantTrigger(safety.trigger)) {
      errors.push(`${label}: safety_net trigger không hợp lệ (${safety.trigger}).`);
    }
    const needMore = step?.assistant_turn?.on_need_more_practice;
    if (needMore?.trigger && !isValidAssistantTrigger(needMore.trigger)) {
      errors.push(`${label}: on_need_more_practice.trigger không hợp lệ.`);
    }
    if (needMore?.triggers) {
      for (const t of needMore.triggers) {
        if (!isValidAssistantTrigger(t)) {
          errors.push(`${label}: on_need_more_practice.triggers chứa "${t}" không hợp lệ.`);
        }
      }
    }
    const replayed = step?.assistant_turn?.on_audio_replayed_multiple;
    if (replayed?.triggers) {
      for (const t of replayed.triggers) {
        if (!isValidAssistantTrigger(t)) {
          errors.push(`${label}: on_audio_replayed_multiple.triggers chứa "${t}" không hợp lệ.`);
        }
      }
    }
    const rewriteSub = step?.assistant_turn?.on_rewrite_submitted;
    if (rewriteSub && !isValidAssistantTrigger(rewriteSub.trigger)) {
      errors.push(`${label}: on_rewrite_submitted.trigger không hợp lệ.`);
    }
  }

  return { valid: errors.length === 0, errors };
}

export function validateToolGapRequest(input: unknown): ValidationResult {
  const errors: string[] = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, errors: ['ToolGapRequest phải là một JSON object.'] };
  }
  const req = input as Partial<ToolGapRequest>;
  if (!req.request_id || !/^tgr_[a-zA-Z0-9_]+$/.test(req.request_id)) {
    errors.push('request_id phải bắt đầu bằng "tgr_".');
  }
  if (!req.lesson_context || typeof req.lesson_context !== 'string') {
    errors.push('Thiếu lesson_context.');
  }
  if (!req.detected_need || typeof req.detected_need !== 'string') {
    errors.push('Thiếu detected_need.');
  }
  if (
    !req.why_existing_targets_insufficient ||
    typeof req.why_existing_targets_insufficient !== 'string'
  ) {
    errors.push('Thiếu why_existing_targets_insufficient.');
  }
  if (!req.proposed_trigger || !/^[A-Z][A-Z0-9_]{3,63}$/.test(req.proposed_trigger)) {
    errors.push('proposed_trigger phải viết HOA theo định dạng UPPER_SNAKE_CASE.');
  }
  if (!Array.isArray(req.ui_constraints) || req.ui_constraints.length === 0) {
    errors.push('ui_constraints phải là mảng khác rỗng.');
  }
  if (!Array.isArray(req.requires_qa_gate)) {
    errors.push('requires_qa_gate phải là mảng.');
  } else {
    for (const requiredCheck of QA_GATE_CHECKS) {
      if (!req.requires_qa_gate.includes(requiredCheck)) {
        errors.push(`requires_qa_gate thiếu cổng kiểm định bắt buộc "${requiredCheck}".`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
