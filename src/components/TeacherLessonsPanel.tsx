import { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { BookOpen, Check, Copy, ExternalLink, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { VocabItem } from '../data/flyersDecks';
import {
  ClassGrammarTopic,
  FLYERS_GRAMMAR_TOPICS,
  applyLessonGrammarTag,
  buildGrammarNotesMarkdown,
  extractLessonGrammarTopicId,
  matchGrammarTopicForLessonText,
  mergeClassGrammarTopics,
  stripLessonGrammarTag,
} from '../data/flyersGrammarData';
import { STARTER_LESSONS, StarterLessonTemplate } from '../data/flyersStarterCurriculum';
import { copyToClipboard } from '../utils/clipboard';
import { sanitizeClassroomCopy } from '../utils/companion';
import { buildLessonUrl } from '../utils/deckCodec';
import {
  ClassLesson,
  Classroom,
  deleteClassLessonFromCloud,
  loadClassGrammarTopics,
  loadClassLessons,
  saveClassLessonToCloud,
} from '../utils/firestoreSync';

export type LessonPanelAction =
  | { type: 'create' }
  | { type: 'edit'; lessonId: string };

interface TeacherLessonsPanelProps {
  user: User;
  classes: Classroom[];
  selectedClassId: string;
  initialAction?: LessonPanelAction | null;
  onConsumeInitialAction?: () => void;
  onSelectClass: (classId: string) => void;
  onOpenLesson: (lesson: ClassLesson) => void;
  onCreateWorksheetForLesson?: (lesson: ClassLesson) => void;
  onCreateAssignmentForLesson?: (lesson: ClassLesson) => void;
  onGoToGrammar?: () => void;
  onLessonsChanged?: () => void;
  classroomEnabled?: boolean;
  onGoToClasses: () => void;
}

const SAMPLE_LESSON_CONTENT = `# Mục tiêu buổi học
- Nắm vững 10 từ vựng chủ đề Ngôi nhà & Đồ vật (Home & Furniture).
- Biết đặt câu hỏi và trả lời với cấu trúc "There is / There are" và giới từ chỉ vị trí (in, on, under, next to).

## Ghi chú ngữ pháp trọng tâm
- Dùng "There is + danh từ số ít" (VD: There is a fridge in the kitchen).
- Dùng "There are + danh từ số nhiều" (VD: There are two chairs near the window).

## Dặn dò sau buổi học
- Các con đọc to từ vựng theo loa mẫu 3 lần, sau đó hoàn thành Worksheet và Bài tập gõ từ của lớp.`;

const SAMPLE_VOCAB_LINES = `Phòng khách | living room | n | /ˈlɪvɪŋ ruːm/ | We watch TV in the living room. | Chúng tôi xem TV ở phòng khách.
Tủ lạnh | fridge | n | /frɪdʒ/ | The milk is in the fridge. | Sữa ở trong tủ lạnh.
Ban công | balcony | n | /ˈbælkəni/ | There are flowers on the balcony. | Có hoa ở ngoài ban công.`;

function parseVocabLines(
  raw: string,
  prefixId: string,
  existingItems: VocabItem[] = []
): VocabItem[] {
  const existingByEn = new Map<string, VocabItem>();
  for (const item of existingItems) {
    const key = item.en.trim().toLowerCase();
    if (key && !existingByEn.has(key)) {
      existingByEn.set(key, item);
    }
  }

  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .reduce<VocabItem[]>((acc, line, index) => {
      const parts = line.split('|').map((p) => p.trim());
      if (parts.length < 2 || !parts[0] || !parts[1]) return acc;
      const prev = existingByEn.get(parts[1].toLowerCase());
      acc.push({
        id: prev?.id || `${prefixId}-v-${index + 1}`,
        vi: parts[0],
        en: parts[1],
        pos: parts[2] || undefined,
        ipa: parts[3] || undefined,
        example: parts[4] || undefined,
        exampleVi: parts[5] || undefined,
        acceptedEn: prev?.acceptedEn,
        image: prev?.image,
      });
      return acc;
    }, []);
}

function serializeVocabLines(items: VocabItem[]): string {
  return items
    .map((item) => {
      const cols = [item.vi, item.en];
      if (item.pos || item.ipa || item.example || item.exampleVi) cols.push(item.pos || '');
      if (item.ipa || item.example || item.exampleVi) cols.push(item.ipa || '');
      if (item.example || item.exampleVi) cols.push(item.example || '');
      if (item.exampleVi) cols.push(item.exampleVi);
      return cols.join(' | ');
    })
    .join('\n');
}

function makeLessonSlug(title: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
  return `les-${base || 'bai'}-${Date.now().toString(36).slice(-4)}`;
}

export function TeacherLessonsPanel({
  user,
  classes,
  selectedClassId,
  initialAction = null,
  onConsumeInitialAction,
  onSelectClass,
  onOpenLesson,
  onCreateWorksheetForLesson,
  onCreateAssignmentForLesson,
  onGoToGrammar,
  onLessonsChanged,
  classroomEnabled = false,
  onGoToClasses,
}: TeacherLessonsPanelProps) {
  const activeClass = classes.find((c) => c.id === selectedClassId) || classes[0] || null;
  const [lessons, setLessons] = useState<ClassLesson[]>([]);
  const [classGrammarTopics, setClassGrammarTopics] = useState<ClassGrammarTopic[]>([]);
  const [loading, setLoading] = useState(false);

  const [mode, setMode] = useState<'list' | 'editor'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [unitLabel, setUnitLabel] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [selectedGrammarTopicId, setSelectedGrammarTopicId] = useState<string>('');
  const [vocabLines, setVocabLines] = useState('');
  const [editingVocabItems, setEditingVocabItems] = useState<VocabItem[]>([]);
  const [status, setStatus] = useState<'published' | 'draft'>('published');
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const effectiveGrammarTopics = useMemo(
    () => mergeClassGrammarTopics(FLYERS_GRAMMAR_TOPICS, classGrammarTopics, true),
    [classGrammarTopics]
  );

  const resolvedPreviewGrammar = useMemo(() => {
    if (selectedGrammarTopicId) {
      const explicit = effectiveGrammarTopics.find((t) => t.id === selectedGrammarTopicId);
      if (explicit) return explicit;
    }
    return matchGrammarTopicForLessonText(
      `${unitLabel} ${title} ${summary}\n${content}`,
      effectiveGrammarTopics
    );
  }, [selectedGrammarTopicId, effectiveGrammarTopics, unitLabel, title, summary, content]);

  const previewVocab = useMemo(
    () => parseVocabLines(vocabLines, editingId || 'preview', editingVocabItems),
    [vocabLines, editingId, editingVocabItems]
  );

  const refreshLessons = async (classId: string) => {
    setLoading(true);
    try {
      const [list, grammarRes] = await Promise.all([
        loadClassLessons(classId, true),
        loadClassGrammarTopics(classId, true).catch(() => ({
          topics: [] as ClassGrammarTopic[],
          fromLocalFallback: false,
        })),
      ]);
      setLessons(list);
      setClassGrammarTopics(grammarRes.topics);
    } catch (err) {
      console.error(err);
      setLessons([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setSeedMessage(null);
    if (activeClass) {
      void refreshLessons(activeClass.id);
    } else {
      setLessons([]);
      setClassGrammarTopics([]);
    }
  }, [activeClass?.id]);

  useEffect(() => {
    if (!initialAction || !activeClass || loading) return;
    if (initialAction.type === 'create') {
      startNewLesson();
      onConsumeInitialAction?.();
      return;
    }
    if (initialAction.type === 'edit') {
      const target = lessons.find((l) => l.id === initialAction.lessonId);
      if (target) {
        startEditLesson(target);
        onConsumeInitialAction?.();
      }
    }
  }, [initialAction, activeClass?.id, loading, lessons]);

  const copyLink = async (text: string, id: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((p) => (p === id ? null : p)), 1800);
    }
  };

  const applyStarterTemplate = (tpl: StarterLessonTemplate) => {
    setUnitLabel(tpl.unitLabel);
    setTitle(tpl.title);
    setSummary(tpl.summary);
    setContent(stripLessonGrammarTag(tpl.content));
    setSelectedGrammarTopicId(extractLessonGrammarTopicId(tpl.content) || '');
    setEditingVocabItems(tpl.vocabItems);
    setVocabLines(serializeVocabLines(tpl.vocabItems));
    setStatus('published');
    setFormError('');
  };

  const handleSeedStarterLessons = async () => {
    if (!activeClass) return;
    setSeeding(true);
    setSeedMessage(null);
    setFormError('');
    try {
      for (const tpl of STARTER_LESSONS) {
        await saveClassLessonToCloud(user, {
          id: tpl.id,
          classId: activeClass.id,
          unitLabel: tpl.unitLabel,
          title: tpl.title,
          summary: tpl.summary,
          content: tpl.content,
          vocabItems: tpl.vocabItems,
          status: 'published',
        });
      }
      await refreshLessons(activeClass.id);
      onLessonsChanged?.();
      setSeedMessage(
        `Đã tạo và đăng ${STARTER_LESSONS.length} bài học chuẩn Prepare 3 cho lớp ${activeClass.name}.`
      );
    } catch (err) {
      console.error(err);
      setFormError('Không thể nạp bộ bài học mẫu lúc này. Vui lòng thử lại.');
    } finally {
      setSeeding(false);
    }
  };

  const startNewLesson = () => {
    setEditingId(null);
    setUnitLabel('Unit 5 · Buổi 1');
    setTitle('');
    setSummary('');
    setContent(SAMPLE_LESSON_CONTENT);
    setSelectedGrammarTopicId('');
    setEditingVocabItems([]);
    setVocabLines(SAMPLE_VOCAB_LINES);
    setStatus('published');
    setFormError('');
    setMode('editor');
  };

  const startEditLesson = (lesson: ClassLesson) => {
    setEditingId(lesson.id);
    setUnitLabel(lesson.unitLabel);
    setTitle(lesson.title);
    setSummary(lesson.summary);
    setContent(stripLessonGrammarTag(lesson.content));
    setSelectedGrammarTopicId(extractLessonGrammarTopicId(lesson.content) || '');
    setEditingVocabItems(lesson.vocabItems);
    setVocabLines(serializeVocabLines(lesson.vocabItems));
    setStatus(lesson.status);
    setFormError('');
    setMode('editor');
  };

  const handleInsertGrammarIntoContent = () => {
    const snippet = buildGrammarNotesMarkdown(resolvedPreviewGrammar);
    setContent((prev) => {
      const cleanPrev = prev.trim();
      if (!cleanPrev) return snippet;
      if (cleanPrev.includes(resolvedPreviewGrammar.viTitle)) return prev;
      return `${cleanPrev}\n\n${snippet}`;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass) return;
    if (!title.trim() || !content.trim()) {
      setFormError('Vui lòng nhập tiêu đề và nội dung bài học.');
      return;
    }

    const lessonId = editingId || makeLessonSlug(title.trim());
    const vocabItems = parseVocabLines(vocabLines, lessonId, editingVocabItems);
    const taggedContent = applyLessonGrammarTag(content.trim(), selectedGrammarTopicId);
    setSaving(true);
    setFormError('');
    try {
      await saveClassLessonToCloud(user, {
        id: lessonId,
        classId: activeClass.id,
        unitLabel: unitLabel.trim(),
        title: title.trim(),
        summary: summary.trim(),
        content: taggedContent,
        vocabItems,
        status,
      });
      await refreshLessons(activeClass.id);
      onLessonsChanged?.();
      setMode('list');
    } catch (err) {
      console.error(err);
      setFormError('Không thể lưu bài học. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (lesson: ClassLesson) => {
    if (!activeClass) return;
    try {
      await saveClassLessonToCloud(user, {
        id: lesson.id,
        classId: activeClass.id,
        unitLabel: lesson.unitLabel,
        title: lesson.title,
        summary: lesson.summary,
        content: lesson.content,
        vocabItems: lesson.vocabItems,
        status: lesson.status === 'published' ? 'draft' : 'published',
      });
      await refreshLessons(activeClass.id);
      onLessonsChanged?.();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (lessonId: string) => {
    if (!activeClass) return;
    try {
      await deleteClassLessonFromCloud(activeClass.id, lessonId);
      await refreshLessons(activeClass.id);
      onLessonsChanged?.();
    } catch (err) {
      console.error(err);
    }
  };

  if (!activeClass) {
    return (
      <section className="bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-8 text-center">
        <BookOpen className="w-8 h-8 text-[#0284C7] mx-auto" />
        <h1 className="mt-3 font-display text-lg font-extrabold text-[#0F2744]">
          Cần tạo lớp học trước khi soạn bài
        </h1>
        <p className="mt-1 text-sm text-[#5A6577]">
          Nội dung bài học được gắn theo từng lớp để chỉ học sinh lớp đó xem được.
        </p>
        <button
          type="button"
          onClick={onGoToClasses}
          className="mt-4 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all"
        >
          Tạo lớp học ngay
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className="bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F2744]">
              Soạn nội dung bài học theo lớp
            </h1>
            <p className="mt-1 text-sm text-[#5A6577]">
              Đăng bài giảng, ngữ pháp và từ vựng trọng tâm cho từng buổi học của lớp đã chọn.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <label htmlFor="lesson-class-select" className="sr-only">
              Chọn lớp
            </label>
            <select
              id="lesson-class-select"
              value={activeClass.id}
              onChange={(e) => {
                onSelectClass(e.target.value);
                setMode('list');
              }}
              className="px-3 py-2 text-xs sm:text-sm font-semibold text-[#0F2744] bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  Lớp: {c.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void handleSeedStarterLessons()}
              disabled={seeding}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              <span>{seeding ? 'Đang nạp...' : 'Nạp 4 bài mẫu Prepare 3'}</span>
            </button>

            <button
              type="button"
              onClick={startNewLesson}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Soạn bài mới</span>
            </button>
          </div>
        </div>

        {seedMessage && (
          <p className="mt-4 text-xs sm:text-sm font-bold text-[#059669]">{seedMessage}</p>
        )}

        {mode === 'list' ? (
          <div className="mt-6">
            {loading ? (
              <p className="text-sm text-[#64748B] py-4">Đang tải danh sách bài học...</p>
            ) : lessons.length === 0 ? (
              <div className="border-2 border-dashed border-[#BFDBFE] bg-[#F8FBFF] rounded-2xl p-8 text-center">
                <p className="font-display text-sm font-extrabold text-[#0F2744]">
                  Lớp {activeClass.name} chưa có bài học nào
                </p>
                <p className="mt-1 text-xs text-[#5A6577]">
                  Bạn có thể tự soạn bài mới hoặc nạp ngay bộ 4 bài giảng Prepare 3 (Unit 4: My Place, At School, Writing Workshop) kèm từ vựng chuẩn.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleSeedStarterLessons()}
                    disabled={seeding}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all disabled:opacity-60"
                  >
                    <Sparkles className="w-4 h-4" />
                    {seeding ? 'Đang tạo 4 bài học...' : 'Nạp nhanh 4 bài học Prepare 3'}
                  </button>
                  <button
                    type="button"
                    onClick={startNewLesson}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Tự soạn bài mới
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-[#EFF6FF] border border-[#DCE7F5] bg-white rounded-2xl overflow-hidden">
                {lessons.map((lesson) => {
                  const url = buildLessonUrl(activeClass.id, lesson.id, true);
                  const isCopied = copiedId === lesson.id;
                  return (
                    <div
                      key={lesson.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F8FBFF]"
                    >
                      <div className="min-w-0">
                        <p className="text-xs text-[#64748B]">
                          {lesson.unitLabel || 'Bài học'} · {lesson.vocabItems.length} từ trọng tâm ·{' '}
                          <span className="font-bold text-[#0284C7]">
                            Ngữ pháp:{' '}
                            {
                              matchGrammarTopicForLessonText(
                                `${lesson.unitLabel || ''} ${lesson.title} ${lesson.summary || ''}\n${lesson.content}`,
                                effectiveGrammarTopics
                              ).viTitle
                            }
                          </span>{' '}
                          ·{' '}
                          <button
                            type="button"
                            onClick={() => void handleTogglePublish(lesson)}
                            className={`font-bold hover:underline ${
                              lesson.status === 'published' ? 'text-[#059669]' : 'text-[#B45309]'
                            }`}
                          >
                            {lesson.status === 'published'
                              ? 'Đã đăng cho lớp · Bấm để ẩn'
                              : 'Bản nháp · Bấm để đăng'}
                          </button>
                        </p>
                        <h2 className="mt-1 font-display text-base font-extrabold text-[#0F2744]">
                          {lesson.title}
                        </h2>
                        {lesson.summary && (
                          <p className="mt-0.5 text-xs text-[#5A6577] line-clamp-1">
                            {sanitizeClassroomCopy(lesson.summary, classroomEnabled)}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {onCreateWorksheetForLesson && (
                          <button
                            type="button"
                            onClick={() => onCreateWorksheetForLesson(lesson)}
                            className="px-2.5 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap"
                          >
                            + Worksheet
                          </button>
                        )}
                        {onCreateAssignmentForLesson && (
                          <button
                            type="button"
                            onClick={() => onCreateAssignmentForLesson(lesson)}
                            className="px-2.5 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap"
                          >
                            + Giao từ vựng
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => copyLink(url, lesson.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#059669]" />
                              Đã chép
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Link bài
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenLesson(lesson)}
                          title="Xem thử giáo án"
                          className="p-1.5 text-[#64748B] hover:text-[#0369A1] hover:bg-[#EFF6FF] rounded-lg transition-colors"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditLesson(lesson)}
                          title="Chỉnh sửa bài học"
                          className="p-1.5 text-[#64748B] hover:text-[#0369A1] hover:bg-[#EFF6FF] rounded-lg transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(lesson.id)}
                          title="Xóa bài học"
                          className="p-1.5 text-[#64748B] hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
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
          <form onSubmit={handleSave} className="mt-6 pt-6 border-t border-[#DCE7F5] space-y-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-extrabold text-[#0F2744]">
                {editingId ? 'Chỉnh sửa bài học' : `Soạn bài học cho ${activeClass.name}`}
              </h2>
              <button
                type="button"
                onClick={() => setMode('list')}
                className="text-xs font-bold text-[#0369A1] hover:underline"
              >
                Quay lại danh sách
              </button>
            </div>

            {!editingId && (
              <div className="bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl p-4 flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#334155] mr-1">
                  Điền nhanh từ mẫu:
                </span>
                {STARTER_LESSONS.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyStarterTemplate(tpl)}
                    className="px-3 py-1.5 text-xs font-bold text-[#0369A1] bg-white border border-[#BFDBFE] hover:border-[#0EA5E9] hover:bg-[#EFF6FF] rounded-xl transition-colors whitespace-nowrap"
                  >
                    {tpl.unitLabel}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="les-unit" className="block text-xs font-bold text-[#334155]">
                  Buổi học / Unit
                </label>
                <input
                  id="les-unit"
                  type="text"
                  value={unitLabel}
                  onChange={(e) => setUnitLabel(e.target.value)}
                  placeholder="Unit 5 · Buổi 10"
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="les-title" className="block text-xs font-bold text-[#334155]">
                  Tiêu đề bài học
                </label>
                <input
                  id="les-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Từ vựng & Ngữ pháp chủ đề My Home"
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="les-summary" className="block text-xs font-bold text-[#334155]">
                  Mục tiêu ngắn / Mô tả (tùy chọn)
                </label>
                <input
                  id="les-summary"
                  type="text"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Ví dụ: Ôn 10 từ đồ dùng trong nhà và mẫu câu There is / There are"
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                />
              </div>
              <div>
                <label htmlFor="les-status" className="block text-xs font-bold text-[#334155]">
                  Trạng thái hiển thị
                </label>
                <select
                  id="les-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'published' | 'draft')}
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                >
                  <option value="published">Đăng ngay cho học sinh lớp</option>
                  <option value="draft">Lưu nháp (ẩn với học sinh)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="les-content" className="block text-xs font-bold text-[#334155]">
                Nội dung bài giảng (dùng # cho tiêu đề, - cho gạch đầu dòng)
              </label>
              <textarea
                id="les-content"
                rows={9}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none leading-relaxed"
              />
            </div>

            {/* Dedicated Grammar Section inside Lesson Editor */}
            <div className="bg-[#F8FBFF] border border-[#BFDBFE] rounded-2xl p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-extrabold text-[#0F2744]">
                    Phần Ngữ pháp hiển thị trong Lesson này
                  </h3>
                  <p className="text-xs text-[#5A6577]">
                    Mỗi Lesson đều có riêng 1 mục Công thức &amp; Luyện tập Ngữ pháp cho học sinh ôn ngay trong bài.
                  </p>
                </div>
                {onGoToGrammar && (
                  <button
                    type="button"
                    onClick={onGoToGrammar}
                    className="text-xs font-bold text-[#0369A1] hover:underline self-start sm:self-auto whitespace-nowrap"
                  >
                    Quản lý / Sửa chủ điểm Ngữ pháp →
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1">
                  <label htmlFor="les-grammar-topic" className="block text-xs font-bold text-[#334155]">
                    Chủ điểm Ngữ pháp đính kèm
                  </label>
                  <select
                    id="les-grammar-topic"
                    value={selectedGrammarTopicId}
                    onChange={(e) => setSelectedGrammarTopicId(e.target.value)}
                    className="mt-1.5 w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                  >
                    <option value="">
                      Tự động gợi ý theo tên bài ({resolvedPreviewGrammar.viTitle})
                    </option>
                    {effectiveGrammarTopics.map((topic) => (
                      <option key={topic.id} value={topic.id}>
                        #{String(topic.order).padStart(2, '0')} · {topic.viTitle}
                        {topic.status === 'draft' ? ' (Đang ẩn)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleInsertGrammarIntoContent}
                  className="px-4 py-2.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  + Chèn công thức vào bài giảng
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {resolvedPreviewGrammar.formulas.slice(0, 3).map((card, idx) => (
                  <div
                    key={idx}
                    className="bg-white border border-[#DCE7F5] rounded-xl p-3 space-y-1 text-xs"
                  >
                    <p className="font-bold text-[#0284C7]">{card.label}</p>
                    <p className="font-mono text-[11px] text-[#0F2744]">{card.pattern}</p>
                    {card.exampleEn && (
                      <p className="text-[11px] text-[#5A6577] italic">{card.exampleEn}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="les-vocab" className="block text-xs font-bold text-[#334155]">
                  Từ vựng trọng tâm của bài (tùy chọn · Nghĩa | English | Từ loại | IPA | Ví dụ)
                </label>
                <span className="text-xs font-semibold text-[#64748B] tabular-nums">
                  {previewVocab.length} từ
                </span>
              </div>
              <textarea
                id="les-vocab"
                rows={5}
                value={vocabLines}
                onChange={(e) => setVocabLines(e.target.value)}
                placeholder={SAMPLE_VOCAB_LINES}
                className="mt-1.5 w-full px-3.5 py-2.5 text-xs sm:text-sm font-mono bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
              />
            </div>

            {formError && (
              <p role="alert" className="text-xs font-semibold text-rose-600">
                {formError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setMode('list')}
                className="px-4 py-2 text-xs sm:text-sm font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all disabled:opacity-60"
              >
                {saving ? 'Đang lưu...' : editingId ? 'Cập nhật bài học' : 'Lưu & Đăng bài học'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
