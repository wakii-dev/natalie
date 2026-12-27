import {
  type LessonKit,
  type ToolGapRequest,
  validateLessonKit,
  validateToolGapRequest,
} from '../types/lessonKit';
import sn4MvpKit from '../../tools/lesson-kit/kits/sn4_unit4_careers_mvp.json';
import sn2ChalkKit from '../../tools/lesson-kit/kits/sn2_time_and_when_chalkboard.json';
import sampleToolGap from '../../tools/lesson-kit/schemas/tool-gap-request.example.json';

export type CanDoStatus = 'very_well' | 'need_more_practice';

export interface CanDoRecord {
  kitId: string;
  stepId: string;
  status: CanDoStatus;
  updatedAt: string;
}

export interface RecurringErrorRecord {
  id: string;
  category: string;
  detail: string;
  sentence: string;
  kitId: string;
  createdAt: string;
}

export interface RewriteHistoryEntry {
  id: string;
  kitId: string;
  collocation: string;
  posNote: string;
  sourceSentence: string;
  learnerSentence: string;
  feedbackSummary: string;
  createdAt: string;
}

export interface ToolGapQueueItem {
  request: ToolGapRequest;
  status: 'pending' | 'queued_for_builder' | 'resolved';
  createdAt: string;
}

export interface DictationMistakeItem {
  id: string;
  expected: string;
  typed: string;
  kitId: string;
  attempts: number;
  updatedAt: string;
}

const KEYS = {
  canDo: 'natalie_studio_cando_v1',
  errors: 'natalie_studio_recurring_errors_v1',
  rewrites: 'natalie_studio_rewrites_v1',
  toolGaps: 'natalie_studio_tool_gaps_v1',
  customKits: 'natalie_studio_custom_kits_v1',
  mistakes: 'natalie_studio_dictation_mistakes_v1',
};

function safeRead<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function getBuiltInLessonKits(): LessonKit[] {
  return [sn4MvpKit as LessonKit, sn2ChalkKit as LessonKit];
}

export function loadCustomLessonKits(): LessonKit[] {
  return safeRead<LessonKit[]>(KEYS.customKits, []);
}

export function listAllLessonKits(): LessonKit[] {
  return [...getBuiltInLessonKits(), ...loadCustomLessonKits()];
}

export function findLessonKitById(kitId?: string | null): LessonKit {
  const all = listAllLessonKits();
  if (!kitId) return all[0];
  return all.find((k) => k.kit_id === kitId) || all[0];
}

export function saveCustomLessonKit(kit: LessonKit): { ok: boolean; errors: string[] } {
  const validation = validateLessonKit(kit);
  if (!validation.valid) {
    return { ok: false, errors: validation.errors };
  }
  const existing = loadCustomLessonKits().filter((k) => k.kit_id !== kit.kit_id);
  safeWrite(KEYS.customKits, [kit, ...existing]);
  return { ok: true, errors: [] };
}

export function loadCanDoRecords(): CanDoRecord[] {
  return safeRead<CanDoRecord[]>(KEYS.canDo, []);
}

export function saveCanDoRecord(kitId: string, stepId: string, status: CanDoStatus): CanDoRecord[] {
  const next: CanDoRecord = { kitId, stepId, status, updatedAt: new Date().toISOString() };
  const updated = [
    next,
    ...loadCanDoRecords().filter((r) => !(r.kitId === kitId && r.stepId === stepId)),
  ].slice(0, 100);
  safeWrite(KEYS.canDo, updated);
  return updated;
}

export function loadRecurringErrors(): RecurringErrorRecord[] {
  return safeRead<RecurringErrorRecord[]>(KEYS.errors, []);
}

export function logRecurringError(entry: {
  category: string;
  detail: string;
  sentence: string;
  kitId: string;
}): RecurringErrorRecord[] {
  const rec: RecurringErrorRecord = {
    id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    category: entry.category.trim() || 'Ngữ pháp',
    detail: entry.detail.trim().slice(0, 220),
    sentence: entry.sentence.trim().slice(0, 240),
    kitId: entry.kitId,
    createdAt: new Date().toISOString(),
  };
  const updated = [rec, ...loadRecurringErrors()].slice(0, 80);
  safeWrite(KEYS.errors, updated);
  return updated;
}

export function loadRewriteHistory(): RewriteHistoryEntry[] {
  return safeRead<RewriteHistoryEntry[]>(KEYS.rewrites, []);
}

export function saveRewriteEntry(entry: Omit<RewriteHistoryEntry, 'id' | 'createdAt'>): RewriteHistoryEntry[] {
  const rec: RewriteHistoryEntry = {
    ...entry,
    id: `rw_${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
  const updated = [rec, ...loadRewriteHistory()].slice(0, 50);
  safeWrite(KEYS.rewrites, updated);
  return updated;
}

export function loadToolGapQueue(): ToolGapQueueItem[] {
  const stored = safeRead<ToolGapQueueItem[] | null>(KEYS.toolGaps, null);
  if (stored && Array.isArray(stored)) return stored;
  const seeded: ToolGapQueueItem[] = [
    {
      request: sampleToolGap as ToolGapRequest,
      status: 'pending',
      createdAt: new Date().toISOString(),
    },
  ];
  safeWrite(KEYS.toolGaps, seeded);
  return seeded;
}

export function enqueueToolGapRequest(request: ToolGapRequest): {
  ok: boolean;
  errors: string[];
  queue: ToolGapQueueItem[];
} {
  const validation = validateToolGapRequest(request);
  const current = loadToolGapQueue();
  if (!validation.valid) {
    return { ok: false, errors: validation.errors, queue: current };
  }
  const deduped = current.filter((item) => item.request.request_id !== request.request_id);
  const next: ToolGapQueueItem[] = [
    { request, status: 'pending', createdAt: new Date().toISOString() },
    ...deduped,
  ];
  safeWrite(KEYS.toolGaps, next);
  return { ok: true, errors: [], queue: next };
}

export function updateToolGapStatus(
  requestId: string,
  status: ToolGapQueueItem['status']
): ToolGapQueueItem[] {
  const updated = loadToolGapQueue().map((item) =>
    item.request.request_id === requestId ? { ...item, status } : item
  );
  safeWrite(KEYS.toolGaps, updated);
  return updated;
}

export function buildToolBuilderPrompt(req: ToolGapRequest): string {
  return [
    `Use agent tool-builder (.claude/agents/tool-builder.md) to evaluate and implement ToolGapRequest ${req.request_id}:`,
    `- Lesson context: ${req.lesson_context}`,
    `- Detected need: ${req.detected_need}`,
    `- Why existing targets insufficient: ${req.why_existing_targets_insufficient}`,
    `- Proposed trigger: ${req.proposed_trigger}`,
    `- UI constraints: ${req.ui_constraints.join('; ')}`,
    `- Mandatory QA gates: ${req.requires_qa_gate.join(', ')}`,
  ].join('\n');
}

export function loadDictationMistakes(): DictationMistakeItem[] {
  return safeRead<DictationMistakeItem[]>(KEYS.mistakes, []);
}

export function recordDictationMistake(expected: string, typed: string, kitId: string): DictationMistakeItem[] {
  const key = expected.trim().toLowerCase();
  if (!key) return loadDictationMistakes();
  const current = loadDictationMistakes();
  const existing = current.find((m) => m.expected.toLowerCase() === key && m.kitId === kitId);
  const nextItem: DictationMistakeItem = existing
    ? { ...existing, typed, attempts: existing.attempts + 1, updatedAt: new Date().toISOString() }
    : {
        id: `dm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        expected: expected.trim(),
        typed: typed.trim(),
        kitId,
        attempts: 1,
        updatedAt: new Date().toISOString(),
      };
  const updated = [nextItem, ...current.filter((m) => m.id !== nextItem.id)].slice(0, 80);
  safeWrite(KEYS.mistakes, updated);
  return updated;
}
