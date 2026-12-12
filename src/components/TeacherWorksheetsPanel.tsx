import { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { STARTER_WORKSHEETS } from '../data/flyersStarterCurriculum';
import { buildWorksheetUrl } from '../utils/deckCodec';
import {
  ClassLesson,
  ClassWorksheet,
  Classroom,
  WorksheetQuestion,
  WorksheetQuestionType,
  WorksheetSubmission,
  deleteClassWorksheetFromCloud,
  gradeWorksheetSubmission,
  loadClassLessons,
  loadClassWorksheets,
  loadWorksheetSubmissions,
  saveClassWorksheetToCloud,
} from '../utils/firestoreSync';

export type WorksheetPanelAction =
  | { type: 'create'; lessonId?: string; defaultTitle?: string }
  | { type: 'edit'; worksheetId: string }
  | { type: 'review'; worksheetId: string };

interface TeacherWorksheetsPanelProps {
  user: User;
  classes: Classroom[];
  selectedClassId: string;
  initialAction?: WorksheetPanelAction | null;
  onConsumeInitialAction?: () => void;
  onWorksheetsChanged?: () => void;
  onSelectClass: (classId: string) => void;
  onOpenWorksheet: (worksheet: ClassWorksheet) => void;
  onGoToClasses: () => void;
}

const QUESTION_TYPE_LABELS: Record<WorksheetQuestionType, string> = {
  mcq: 'Trắc nghiệm 4 chọn 1',
  fill: 'Điền từ vào chỗ trống',
  sentence: 'Sắp xếp / Viết câu',
};

function makeEmptyQuestion(index: number, type: WorksheetQuestionType = 'mcq'): WorksheetQuestion {
  if (type === 'fill') {
    return {
      id: `q-${Date.now().toString(36)}-${index}`,
      type: 'fill',
      prompt: 'There ___ two armchairs in the living room.',
      correctAnswer: 'are',
      hint: 'Dùng động từ to be số nhiều',
      explanation: 'Two armchairs là danh từ số nhiều nên dùng are.',
      points: 2,
    };
  }
  if (type === 'sentence') {
    return {
      id: `q-${Date.now().toString(36)}-${index}`,
      type: 'sentence',
      prompt: 'Sắp xếp từ thành câu đúng: usually / goes / by bus / She / to school / .',
      correctAnswer: 'She usually goes to school by bus.',
      hint: 'Chủ ngữ + trạng từ tần suất + động từ...',
      explanation: 'Trạng từ tần suất usually đứng trước động từ thường goes.',
      points: 3,
    };
  }
  return {
    id: `q-${Date.now().toString(36)}-${index}`,
    type: 'mcq',
    prompt: 'Where do we keep cold milk and fruit?',
    options: ['fridge', 'balcony', 'blanket', 'pillow'],
    correctAnswer: 'fridge',
    explanation: 'Fridge là tủ lạnh dùng để bảo quản đồ ăn lạnh.',
    points: 2,
  };
}

function makeWorksheetSlug(title: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
  return `ws-${base || 'phieu'}-${Date.now().toString(36).slice(-4)}`;
}

export function TeacherWorksheetsPanel({
  user,
  classes,
  selectedClassId,
  initialAction = null,
  onConsumeInitialAction,
  onWorksheetsChanged,
  onSelectClass,
  onOpenWorksheet,
  onGoToClasses,
}: TeacherWorksheetsPanelProps) {
  const activeClass = classes.find((c) => c.id === selectedClassId) || classes[0] || null;
  const [worksheets, setWorksheets] = useState<ClassWorksheet[]>([]);
  const [classLessons, setClassLessons] = useState<ClassLesson[]>([]);
  const [loading, setLoading] = useState(false);

  const [mode, setMode] = useState<'list' | 'editor'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [lessonId, setLessonId] = useState('');
  const [instructions, setInstructions] = useState(
    'Hoàn thành tất cả các câu bên dưới và bấm Nộp bài để cô giáo chấm điểm.'
  );
  const [dueDate, setDueDate] = useState('');
  const [status, setStatus] = useState<'published' | 'draft'>('published');
  const [questions, setQuestions] = useState<WorksheetQuestion[]>(() => [
    makeEmptyQuestion(1, 'mcq'),
  ]);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [reviewWorksheet, setReviewWorksheet] = useState<ClassWorksheet | null>(null);
  const [submissions, setSubmissions] = useState<WorksheetSubmission[]>([]);
  const [subsLoading, setSubsLoading] = useState(false);
  const [selectedSub, setSelectedSub] = useState<WorksheetSubmission | null>(null);
  const [gradeScore, setGradeScore] = useState<number>(0);
  const [gradeFeedback, setGradeFeedback] = useState('');
  const [gradingBusy, setGradingBusy] = useState(false);
  const [gradeNotice, setGradeNotice] = useState<string | null>(null);

  const totalPoints = useMemo(
    () => questions.reduce((sum, q) => sum + Math.max(1, Number(q.points) || 1), 0),
    [questions]
  );

  const refreshData = async (classId: string) => {
    setLoading(true);
    try {
      const [wsList, lesList] = await Promise.all([
        loadClassWorksheets(classId, true),
        loadClassLessons(classId, true),
      ]);
      setWorksheets(wsList);
      setClassLessons(lesList);
    } catch (err) {
      console.error(err);
      setWorksheets([]);
      setClassLessons([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setReviewWorksheet(null);
    setSelectedSub(null);
    setSeedMessage(null);
    if (activeClass) {
      void refreshData(activeClass.id);
    } else {
      setWorksheets([]);
      setClassLessons([]);
    }
  }, [activeClass?.id]);

  useEffect(() => {
    if (!initialAction || !activeClass || loading) return;
    if (initialAction.type === 'create') {
      startNewWorksheet(initialAction.lessonId || '', initialAction.defaultTitle || '');
      onConsumeInitialAction?.();
      return;
    }
    if (initialAction.type === 'edit') {
      const target = worksheets.find((w) => w.id === initialAction.worksheetId);
      if (target) {
        startEditWorksheet(target);
        onConsumeInitialAction?.();
      }
      return;
    }
    if (initialAction.type === 'review') {
      const target = worksheets.find((w) => w.id === initialAction.worksheetId);
      if (target) {
        setMode('list');
        void handleInspectSubmissions(target);
        onConsumeInitialAction?.();
      }
    }
  }, [initialAction, activeClass?.id, loading, worksheets]);

  const handleSeedStarterWorksheets = async () => {
    if (!activeClass) return;
    setSeeding(true);
    setSeedMessage(null);
    setFormError('');
    try {
      const existingLessonIds = new Set(classLessons.map((l) => l.id));
      for (const tpl of STARTER_WORKSHEETS) {
        await saveClassWorksheetToCloud(user, {
          id: tpl.id,
          classId: activeClass.id,
          lessonId: existingLessonIds.has(tpl.lessonId) ? tpl.lessonId : '',
          title: tpl.title,
          instructions: tpl.instructions,
          dueDate: tpl.dueDate,
          questions: tpl.questions,
          status: 'published',
        });
      }
      await refreshData(activeClass.id);
      setSeedMessage(
        `Đã tạo và giao ${STARTER_WORKSHEETS.length} Worksheet Prepare 3 cho lớp ${activeClass.name}.`
      );
    } catch (err) {
      console.error(err);
      setFormError('Không thể nạp bộ Worksheet mẫu lúc này.');
    } finally {
      setSeeding(false);
    }
  };

  const copyLink = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((p) => (p === id ? null : p)), 1800);
  };

  const startNewWorksheet = (presetLessonId = '', presetTitle = '') => {
    setEditingId(null);
    setTitle(presetTitle);
    setLessonId(presetLessonId);
    setInstructions('Hoàn thành tất cả các câu bên dưới và bấm Nộp bài để cô giáo chấm điểm.');
    setDueDate('');
    setStatus('published');
    setQuestions([
      makeEmptyQuestion(1, 'mcq'),
      makeEmptyQuestion(2, 'fill'),
      makeEmptyQuestion(3, 'sentence'),
    ]);
    setFormError('');
    setMode('editor');
  };

  const startEditWorksheet = (ws: ClassWorksheet) => {
    setEditingId(ws.id);
    setTitle(ws.title);
    setLessonId(ws.lessonId);
    setInstructions(ws.instructions);
    setDueDate(ws.dueDate);
    setStatus(ws.status);
    setQuestions(ws.questions.map((q) => ({ ...q, options: q.options ? [...q.options] : undefined })));
    setFormError('');
    setMode('editor');
  };

  const updateQuestion = (index: number, patch: Partial<WorksheetQuestion>) => {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === index ? { ...q, ...patch } : q))
    );
  };

  const changeQuestionType = (index: number, nextType: WorksheetQuestionType) => {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== index) return q;
        if (nextType === 'mcq') {
          const opts =
            q.options && q.options.length >= 2
              ? q.options
              : [q.correctAnswer || 'Đáp án A', 'Đáp án B', 'Đáp án C', 'Đáp án D'];
          return { ...q, type: 'mcq', options: opts, correctAnswer: opts[0] };
        }
        return { ...q, type: nextType, options: undefined };
      })
    );
  };

  const addQuestion = (type: WorksheetQuestionType) => {
    if (questions.length >= 50) return;
    setQuestions((prev) => [...prev, makeEmptyQuestion(prev.length + 1, type)]);
  };

  const removeQuestion = (index: number) => {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass) return;
    if (!title.trim()) {
      setFormError('Vui lòng nhập tiêu đề Worksheet.');
      return;
    }

    const validQuestions = questions.filter((q) => q.prompt.trim() && q.correctAnswer.trim());
    if (validQuestions.length === 0) {
      setFormError('Cần ít nhất 1 câu hỏi đầy đủ đề bài và đáp án đúng.');
      return;
    }

    const worksheetId = editingId || makeWorksheetSlug(title.trim());
    setSaving(true);
    setFormError('');
    try {
      await saveClassWorksheetToCloud(user, {
        id: worksheetId,
        classId: activeClass.id,
        lessonId,
        title: title.trim(),
        instructions: instructions.trim(),
        dueDate: dueDate.trim(),
        questions: validQuestions,
        status,
      });
      await refreshData(activeClass.id);
      onWorksheetsChanged?.();
      setMode('list');
    } catch (err) {
      console.error(err);
      setFormError('Không thể lưu Worksheet. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (ws: ClassWorksheet) => {
    if (!activeClass) return;
    try {
      await saveClassWorksheetToCloud(user, {
        id: ws.id,
        classId: activeClass.id,
        lessonId: ws.lessonId,
        title: ws.title,
        instructions: ws.instructions,
        dueDate: ws.dueDate,
        questions: ws.questions,
        status: ws.status === 'published' ? 'draft' : 'published',
      });
      await refreshData(activeClass.id);
      onWorksheetsChanged?.();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (worksheetId: string) => {
    if (!activeClass) return;
    try {
      await deleteClassWorksheetFromCloud(activeClass.id, worksheetId);
      if (reviewWorksheet?.id === worksheetId) {
        setReviewWorksheet(null);
      }
      await refreshData(activeClass.id);
      onWorksheetsChanged?.();
    } catch (err) {
      console.error(err);
    }
  };

  const handleInspectSubmissions = async (ws: ClassWorksheet) => {
    if (!activeClass) return;
    setReviewWorksheet(ws);
    setSelectedSub(null);
    setGradeNotice(null);
    setSubsLoading(true);
    try {
      const list = await loadWorksheetSubmissions(activeClass.id, ws.id);
      setSubmissions(list);
    } catch (err) {
      console.error(err);
      setSubmissions([]);
    } finally {
      setSubsLoading(false);
    }
  };

  const handleSaveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass || !reviewWorksheet || !selectedSub) return;
    setGradingBusy(true);
    setGradeNotice(null);
    try {
      await gradeWorksheetSubmission(
        activeClass.id,
        reviewWorksheet.id,
        selectedSub.studentId,
        gradeScore,
        reviewWorksheet.totalPoints,
        gradeFeedback
      );
      const refreshed = await loadWorksheetSubmissions(activeClass.id, reviewWorksheet.id);
      setSubmissions(refreshed);
      const updated = refreshed.find((s) => s.studentId === selectedSub.studentId) || null;
      setSelectedSub(updated);
      setGradeNotice('Đã lưu điểm và nhận xét cho học sinh.');
    } catch (err) {
      console.error(err);
      setGradeNotice('Không thể lưu nhận xét lúc này.');
    } finally {
      setGradingBusy(false);
    }
  };

  if (!activeClass) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <FileText className="w-8 h-8 text-slate-400 mx-auto" />
        <h1 className="mt-3 text-lg font-bold text-slate-900">
          Cần tạo lớp học trước khi soạn Worksheet
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Mỗi Worksheet được giao cho một lớp học cụ thể để học sinh trong lớp làm và nộp bài.
        </p>
        <button
          type="button"
          onClick={onGoToClasses}
          className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-lg transition-colors"
        >
          Tạo lớp học ngay
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Soạn & Chấm Worksheet theo lớp</h1>
            <p className="mt-1 text-sm text-slate-600">
              Tạo phiếu bài tập trắc nghiệm, điền từ hoặc viết câu; hệ thống tự chấm và cô giáo gửi nhận xét từng em.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <label htmlFor="ws-class-select" className="sr-only">
              Chọn lớp
            </label>
            <select
              id="ws-class-select"
              value={activeClass.id}
              onChange={(e) => {
                onSelectClass(e.target.value);
                setMode('list');
              }}
              className="px-3 py-2 text-xs sm:text-sm font-medium bg-slate-50 border border-slate-200 rounded-lg focus:border-[#1769AA] outline-none"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  Lớp: {c.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void handleSeedStarterWorksheets()}
              disabled={seeding}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#1769AA] bg-[#1769AA]/10 hover:bg-[#1769AA]/15 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              <span>{seeding ? 'Đang tạo...' : 'Nạp 4 Worksheet Prepare 3'}</span>
            </button>

            <button
              type="button"
              onClick={() => startNewWorksheet()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo Worksheet mới</span>
            </button>
          </div>
        </div>

        {seedMessage && (
          <p className="mt-4 text-xs sm:text-sm font-medium text-emerald-700">{seedMessage}</p>
        )}

        {mode === 'list' ? (
          <div className="mt-6">
            {loading ? (
              <p className="text-sm text-slate-500 py-4">Đang tải danh sách Worksheet...</p>
            ) : worksheets.length === 0 ? (
              <div className="border border-dashed border-slate-200 rounded-xl p-8 text-center">
                <p className="text-sm font-semibold text-slate-900">
                  Lớp {activeClass.name} chưa có Worksheet nào
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Tạo phiếu bài tập mới hoặc nạp ngay bộ 4 Worksheet Prepare 3 đi kèm các bài học mẫu.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleSeedStarterWorksheets()}
                    disabled={seeding}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-lg transition-colors disabled:opacity-60"
                  >
                    <Sparkles className="w-4 h-4" />
                    {seeding ? 'Đang tạo 4 Worksheet...' : 'Nạp nhanh 4 Worksheet Prepare 3'}
                  </button>
                  <button
                    type="button"
                    onClick={() => startNewWorksheet()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Tự tạo Worksheet mới
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {worksheets.map((ws) => {
                  const url = buildWorksheetUrl(activeClass.id, ws.id, true);
                  const isCopied = copiedId === ws.id;
                  const isReviewing = reviewWorksheet?.id === ws.id;
                  return (
                    <div
                      key={ws.id}
                      className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70"
                    >
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500 tabular-nums">
                          {ws.questions.length} câu · Tổng {ws.totalPoints} điểm
                          {ws.dueDate ? ` · Hạn ${ws.dueDate}` : ''} ·{' '}
                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(ws)}
                            className={`font-semibold hover:underline ${
                              ws.status === 'published' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {ws.status === 'published' ? 'Đã giao cho lớp' : 'Bản nháp'}
                          </button>
                        </p>
                        <h2 className="mt-1 text-base font-bold text-slate-900">{ws.title}</h2>
                        {ws.instructions && (
                          <p className="mt-0.5 text-xs text-slate-600 line-clamp-1">
                            {ws.instructions}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleInspectSubmissions(ws)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                            isReviewing
                              ? 'bg-[#1769AA] text-white'
                              : 'bg-[#1769AA]/10 text-[#1769AA] hover:bg-[#1769AA]/15'
                          }`}
                        >
                          <Users className="w-3.5 h-3.5" />
                          Chấm & Xem bài nộp
                        </button>
                        <button
                          type="button"
                          onClick={() => copyLink(url, ws.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              Đã chép
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Link phiếu
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenWorksheet(ws)}
                          title="Mở thử Worksheet"
                          className="p-1.5 text-slate-500 hover:text-[#1769AA] hover:bg-slate-100 rounded-md"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditWorksheet(ws)}
                          title="Chỉnh sửa Worksheet"
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(ws.id)}
                          title="Xóa Worksheet"
                          className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSave} className="mt-6 pt-6 border-t border-slate-200 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editingId ? 'Chỉnh sửa Worksheet' : `Tạo Worksheet cho ${activeClass.name}`}
              </h2>
              <button
                type="button"
                onClick={() => setMode('list')}
                className="text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Quay lại danh sách
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ws-title" className="block text-xs font-medium text-slate-700">
                  Tiêu đề Worksheet
                </label>
                <input
                  id="ws-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Worksheet Unit 5 · There is / There are"
                  className="mt-1 w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#1769AA] outline-none"
                />
              </div>

              <div>
                <label htmlFor="ws-lesson" className="block text-xs font-medium text-slate-700">
                  Gắn với bài học (tùy chọn)
                </label>
                <select
                  id="ws-lesson"
                  value={lessonId}
                  onChange={(e) => setLessonId(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#1769AA] outline-none"
                >
                  <option value="">Không gắn bài học cụ thể</option>
                  {classLessons.map((les) => (
                    <option key={les.id} value={les.id}>
                      {les.unitLabel ? `${les.unitLabel} — ` : ''}
                      {les.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="ws-inst" className="block text-xs font-medium text-slate-700">
                  Hướng dẫn làm bài
                </label>
                <input
                  id="ws-inst"
                  type="text"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#1769AA] outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="ws-due" className="block text-xs font-medium text-slate-700">
                    Hạn nộp
                  </label>
                  <input
                    id="ws-due"
                    type="text"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    placeholder="20/12"
                    className="mt-1 w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#1769AA] outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ws-status" className="block text-xs font-medium text-slate-700">
                    Trạng thái
                  </label>
                  <select
                    id="ws-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'published' | 'draft')}
                    className="mt-1 w-full px-2.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#1769AA] outline-none"
                  >
                    <option value="published">Giao lớp</option>
                    <option value="draft">Nháp</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-sm font-bold text-slate-900 tabular-nums">
                  Danh sách câu hỏi ({questions.length} câu · Tổng {totalPoints} điểm)
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => addQuestion('mcq')}
                    className="px-2.5 py-1.5 text-xs font-semibold text-[#1769AA] bg-[#1769AA]/10 hover:bg-[#1769AA]/15 rounded-md transition-colors"
                  >
                    + Trắc nghiệm
                  </button>
                  <button
                    type="button"
                    onClick={() => addQuestion('fill')}
                    className="px-2.5 py-1.5 text-xs font-semibold text-[#1769AA] bg-[#1769AA]/10 hover:bg-[#1769AA]/15 rounded-md transition-colors"
                  >
                    + Điền từ
                  </button>
                  <button
                    type="button"
                    onClick={() => addQuestion('sentence')}
                    className="px-2.5 py-1.5 text-xs font-semibold text-[#1769AA] bg-[#1769AA]/10 hover:bg-[#1769AA]/15 rounded-md transition-colors"
                  >
                    + Viết câu
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                {questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 tabular-nums">
                        Câu {idx + 1} · {QUESTION_TYPE_LABELS[q.type]}
                      </span>
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Loại câu hỏi ${idx + 1}`}
                          value={q.type}
                          onChange={(e) =>
                            changeQuestionType(idx, e.target.value as WorksheetQuestionType)
                          }
                          className="px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-md"
                        >
                          <option value="mcq">Trắc nghiệm</option>
                          <option value="fill">Điền từ</option>
                          <option value="sentence">Viết / Sắp xếp câu</option>
                        </select>
                        <label className="text-xs text-slate-600 flex items-center gap-1">
                          Điểm:
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={q.points}
                            onChange={(e) =>
                              updateQuestion(idx, {
                                points: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                              })
                            }
                            className="w-14 px-2 py-1 text-xs font-mono bg-white border border-slate-200 rounded-md"
                          />
                        </label>
                        {questions.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeQuestion(idx)}
                            title="Xóa câu hỏi"
                            className="p-1 text-slate-500 hover:text-rose-600 rounded"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Đề bài / Câu hỏi
                      </label>
                      <input
                        type="text"
                        value={q.prompt}
                        onChange={(e) => updateQuestion(idx, { prompt: e.target.value })}
                        className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:border-[#1769AA] outline-none"
                      />
                    </div>

                    {q.type === 'mcq' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {[0, 1, 2, 3].map((optIdx) => {
                          const opts = q.options || ['', '', '', ''];
                          const val = opts[optIdx] || '';
                          return (
                            <div key={optIdx}>
                              <label className="block text-[11px] font-medium text-slate-500">
                                Lựa chọn {String.fromCharCode(65 + optIdx)}
                              </label>
                              <input
                                type="text"
                                value={val}
                                onChange={(e) => {
                                  const nextOpts = [...opts];
                                  nextOpts[optIdx] = e.target.value;
                                  updateQuestion(idx, { options: nextOpts });
                                }}
                                className="mt-0.5 w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:border-[#1769AA] outline-none"
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          {q.type === 'mcq'
                            ? 'Đáp án đúng (chính xác như 1 lựa chọn trên)'
                            : 'Đáp án đúng (có thể ngăn cách nhiều đáp án bằng /)'}
                        </label>
                        <input
                          type="text"
                          value={q.correctAnswer}
                          onChange={(e) => updateQuestion(idx, { correctAnswer: e.target.value })}
                          className="mt-1 w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:border-[#1769AA] outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          Giải thích đáp án sau khi nộp (tùy chọn)
                        </label>
                        <input
                          type="text"
                          value={q.explanation || ''}
                          onChange={(e) => updateQuestion(idx, { explanation: e.target.value })}
                          placeholder="Ví dụ: Số nhiều dùng are..."
                          className="mt-1 w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:border-[#1769AA] outline-none"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-xs font-medium text-rose-600">
                {formError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setMode('list')}
                className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-lg transition-colors disabled:opacity-60"
              >
                {saving ? 'Đang lưu...' : editingId ? 'Cập nhật Worksheet' : 'Lưu & Giao Worksheet'}
              </button>
            </div>
          </form>
        )}
      </section>

      {reviewWorksheet && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#1769AA]">Bài nộp Worksheet của lớp</p>
              <h2 className="mt-0.5 text-lg font-bold text-slate-900">{reviewWorksheet.title}</h2>
            </div>
            <button
              type="button"
              onClick={() => void handleInspectSubmissions(reviewWorksheet)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors self-start sm:self-auto"
            >
              Làm mới bài nộp
            </button>
          </div>

          {subsLoading ? (
            <p className="text-sm text-slate-500">Đang tải bài làm Worksheet...</p>
          ) : submissions.length === 0 ? (
            <p className="text-sm text-slate-500">
              Chưa có học sinh nào nộp Worksheet này.
            </p>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-2.5 px-3.5">Học sinh</th>
                      <th className="py-2.5 px-3.5">Điểm</th>
                      <th className="py-2.5 px-3.5">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {submissions.map((sub) => {
                      const active = selectedSub?.studentId === sub.studentId;
                      return (
                        <tr
                          key={sub.studentId}
                          onClick={() => {
                            setSelectedSub(sub);
                            setGradeScore(sub.score);
                            setGradeFeedback(sub.teacherFeedback);
                            setGradeNotice(null);
                          }}
                          className={`cursor-pointer transition-colors ${
                            active ? 'bg-[#1769AA]/10' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-3 px-3.5 font-semibold text-slate-900">
                            {sub.studentName}
                          </td>
                          <td className="py-3 px-3.5 font-mono text-xs text-slate-700 tabular-nums">
                            {sub.score} / {sub.maxScore}
                          </td>
                          <td className="py-3 px-3.5 text-xs font-semibold">
                            <span
                              className={
                                sub.status === 'reviewed' ? 'text-emerald-700' : 'text-amber-700'
                              }
                            >
                              {sub.status === 'reviewed' ? 'Đã chấm' : 'Chờ nhận xét'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="lg:col-span-7">
                {!selectedSub ? (
                  <div className="border border-dashed border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
                    Chọn tên một học sinh ở bảng bên trái để xem chi tiết câu trả lời, chỉnh điểm và gửi nhận xét.
                  </div>
                ) : (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">
                        Bài làm của {selectedSub.studentName}
                      </h3>
                      <span className="font-mono text-xs font-semibold text-[#1769AA] tabular-nums">
                        {selectedSub.score} / {selectedSub.maxScore} điểm
                      </span>
                    </div>

                    <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                      {reviewWorksheet.questions.map((q, idx) => {
                        const ans = selectedSub.answers[q.id] || '(Chưa trả lời)';
                        return (
                          <div
                            key={q.id}
                            className="bg-white border border-slate-200 rounded-lg p-3 text-xs space-y-1"
                          >
                            <p className="font-semibold text-slate-900">
                              Câu {idx + 1}: {q.prompt}
                            </p>
                            <p className="text-slate-700">
                              Học sinh trả lời: <span className="font-semibold">{ans}</span>
                            </p>
                            <p className="text-emerald-700">Đáp án chuẩn: {q.correctAnswer}</p>
                          </div>
                        );
                      })}
                    </div>

                    <form onSubmit={handleSaveGrade} className="pt-3 border-t border-slate-200 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Điểm chấm (tối đa {reviewWorksheet.totalPoints})
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={reviewWorksheet.totalPoints}
                            value={gradeScore}
                            onChange={(e) => setGradeScore(Number(e.target.value) || 0)}
                            className="mt-1 w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:border-[#1769AA] outline-none"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-slate-700">
                            Nhận xét của cô giáo
                          </label>
                          <input
                            type="text"
                            value={gradeFeedback}
                            onChange={(e) => setGradeFeedback(e.target.value)}
                            placeholder="Ví dụ: Con làm rất tốt phần trắc nghiệm, chú ý thì hiện tại đơn ở câu 3 nhé."
                            className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:border-[#1769AA] outline-none"
                          />
                        </div>
                      </div>

                      {gradeNotice && (
                        <p className="text-xs font-medium text-emerald-700">{gradeNotice}</p>
                      )}

                      <button
                        type="submit"
                        disabled={gradingBusy}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-lg transition-colors disabled:opacity-60"
                      >
                        {gradingBusy ? 'Đang lưu...' : 'Lưu điểm & Nhận xét'}
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
