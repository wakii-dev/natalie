import { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Wand2,
} from 'lucide-react';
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
  WorksheetQuestion,
  deleteClassLessonFromCloud,
  loadClassGrammarTopics,
  loadClassLessons,
  saveClassLessonToCloud,
  saveClassWorksheetToCloud,
} from '../utils/firestoreSync';
import type { GeneratedLessonBundle, LessonSourceRef } from '../utils/lessonMedia';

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

  // AI Lesson Designer (GLM + Claude Code + Internet Research Skill)
  const [showAiDesigner, setShowAiDesigner] = useState(false);
  const [aiTopic, setAiTopic] = useState('');
  const [aiUnitLabel, setAiUnitLabel] = useState('');
  const [aiVocabCount, setAiVocabCount] = useState(8);
  const [aiIncludeWeb, setAiIncludeWeb] = useState(true);
  const [aiIncludeImages, setAiIncludeImages] = useState(true);
  const [aiIncludeAudio, setAiIncludeAudio] = useState(true);
  const [aiIncludeVideo, setAiIncludeVideo] = useState(true);
  const [aiIncludeWorksheet, setAiIncludeWorksheet] = useState(true);
  const [aiExtraNotes, setAiExtraNotes] = useState('');
  const [aiRunning, setAiRunning] = useState(false);
  const [aiPhaseMessage, setAiPhaseMessage] = useState('');
  const [aiLogs, setAiLogs] = useState<string[]>([]);
  const [aiError, setAiError] = useState('');
  const [aiSources, setAiSources] = useState<LessonSourceRef[]>([]);
  const [pendingWorksheet, setPendingWorksheet] = useState<{
    title: string;
    instructions: string;
    questions: WorksheetQuestion[];
  } | null>(null);
  const [saveLinkedWorksheet, setSaveLinkedWorksheet] = useState(true);
  const [checkingGlm, setCheckingGlm] = useState(false);
  const [glmCheckResult, setGlmCheckResult] = useState<{
    ok: boolean;
    hasToken: boolean;
    hasClaudeCli: boolean;
    hasLessonSkill: boolean;
    hasResearchKit: boolean;
    claudeVersion?: string;
    baseUrl: string;
    model: string;
    diagnostics?: string[];
    error?: string;
  } | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      aiAbortRef.current?.abort();
    };
  }, []);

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
  const vocabWithImagesCount = useMemo(
    () => previewVocab.filter((item) => Boolean(item.image)).length,
    [previewVocab]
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
    setAiSources([]);
    setPendingWorksheet(null);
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
    setAiSources([]);
    setPendingWorksheet(null);
    setFormError('');
    setMode('editor');
  };

  const handleStopAiDesigner = () => {
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    setAiRunning(false);
    setAiPhaseMessage('');
  };

  const handleRunAiDesigner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass || aiRunning) return;
    const cleanTopic = aiTopic.trim();
    if (cleanTopic.length < 2) {
      setAiError('Vui lòng nhập chủ đề hoặc yêu cầu bài học để AI tự thiết kế.');
      return;
    }

    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;

    setAiRunning(true);
    setAiError('');
    setAiPhaseMessage('Đang kết nối GLM + Claude Code...');
    setAiLogs([]);

    try {
      const res = await fetch('/api/lessons/auto-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          topic: cleanTopic,
          unitLabel: aiUnitLabel.trim(),
          className: activeClass.name,
          gradeLevel: 'Cambridge Flyers · Prepare 3',
          vocabCount: aiVocabCount,
          includeWeb: aiIncludeWeb,
          includeImages: aiIncludeImages,
          includeAudio: aiIncludeAudio,
          includeVideo: aiIncludeVideo,
          includeWorksheet: aiIncludeWorksheet,
          extraNotes: aiExtraNotes.trim(),
        }),
      });

      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || `Lỗi máy chủ (${res.status}).`);
      }
      if (!res.body) {
        throw new Error('Máy chủ không hỗ trợ luồng phản hồi trực tiếp.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalBundle: GeneratedLessonBundle | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() || '';

        for (const frame of frames) {
          const lines = frame.split('\n');
          let eventName = 'message';
          const dataLines: string[] = [];
          for (const line of lines) {
            if (line.startsWith(':')) continue;
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trim());
            }
          }
          if (dataLines.length === 0) continue;
          const payload = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;

          if (eventName === 'status') {
            setAiPhaseMessage(String(payload.message || 'Đang xử lý...'));
          } else if (eventName === 'tool') {
            const summaryLine = String(payload.summary || payload.tool || '');
            if (summaryLine) {
              setAiLogs((prev) => [...prev.slice(-5), summaryLine]);
            }
          } else if (eventName === 'thought') {
            const text = String(payload.text || '').trim();
            if (text) {
              setAiLogs((prev) => [...prev.slice(-5), text]);
            }
          } else if (eventName === 'error') {
            throw new Error(String(payload.error || 'Không thể tạo bài học.'));
          } else if (eventName === 'result') {
            finalBundle = payload.bundle as GeneratedLessonBundle;
          }
        }
      }

      if (!finalBundle) {
        throw new Error('Quá trình thiết kế kết thúc trước khi tạo xong giáo án.');
      }

      setEditingId(null);
      setUnitLabel(finalBundle.unitLabel);
      setTitle(finalBundle.title);
      setSummary(finalBundle.summary || '');
      setContent(stripLessonGrammarTag(finalBundle.content));
      setSelectedGrammarTopicId(finalBundle.grammarTopicId || '');
      setEditingVocabItems(finalBundle.vocabItems || []);
      setVocabLines(serializeVocabLines(finalBundle.vocabItems || []));
      setStatus('draft');
      setAiSources(finalBundle.sources || []);
      if (finalBundle.worksheetQuestions && finalBundle.worksheetQuestions.length > 0) {
        setPendingWorksheet({
          title: finalBundle.worksheetTitle || `Worksheet: ${finalBundle.title}`,
          instructions:
            finalBundle.worksheetInstructions ||
            'Hoàn thành bài tập ôn luyện dựa trên bài giảng và video.',
          questions: finalBundle.worksheetQuestions,
        });
        setSaveLinkedWorksheet(true);
      } else {
        setPendingWorksheet(null);
      }
      setFormError('');
      setShowAiDesigner(false);
      setMode('editor');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setAiError('Đã dừng quá trình thiết kế bài học.');
      } else {
        setAiError(err instanceof Error ? err.message : 'Không thể thiết kế bài học lúc này.');
      }
    } finally {
      aiAbortRef.current = null;
      setAiRunning(false);
    }
  };

  const handleCheckGlmConnection = async () => {
    setCheckingGlm(true);
    try {
      const res = await fetch('/api/lessons/check-glm', { method: 'POST' });
      const data = (await res.json()) as NonNullable<typeof glmCheckResult>;
      setGlmCheckResult(data);
    } catch {
      setGlmCheckResult({
        ok: false,
        hasToken: false,
        hasClaudeCli: false,
        hasLessonSkill: false,
        hasResearchKit: false,
        baseUrl: 'https://api.z.ai/api/anthropic',
        model: 'glm-4.6',
        error: 'Không gọi được endpoint kiểm tra kết nối máy chủ.',
      });
    } finally {
      setCheckingGlm(false);
    }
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

      let savedWsCount = 0;
      if (pendingWorksheet && saveLinkedWorksheet && pendingWorksheet.questions.length > 0) {
        await saveClassWorksheetToCloud(user, {
          id: `ws-${lessonId}`.slice(0, 64),
          classId: activeClass.id,
          lessonId,
          title: pendingWorksheet.title,
          instructions: pendingWorksheet.instructions,
          dueDate: '',
          questions: pendingWorksheet.questions,
          status: 'draft',
        });
        savedWsCount = pendingWorksheet.questions.length;
      }

      setPendingWorksheet(null);
      setAiSources([]);
      await refreshLessons(activeClass.id);
      onLessonsChanged?.();
      if (savedWsCount > 0) {
        setSeedMessage(
          `Đã lưu bài học và tự động tạo kèm Worksheet nháp (${savedWsCount} câu hỏi).`
        );
      }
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
              onClick={() => setShowAiDesigner((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold text-[#0F2744] bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#F59E0B]/50 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Wand2 className="w-4 h-4 text-[#D97706]" />
              <span>AI Thiết kế bài học</span>
            </button>

            <button
              type="button"
              onClick={startNewLesson}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Soạn bài mới</span>
            </button>
          </div>
        </div>

        {showAiDesigner && (
          <form
            onSubmit={handleRunAiDesigner}
            className="mt-6 pt-6 border-t border-[#DCE7F5] space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F2744] flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#0284C7]" />
                  <span>Tự động tìm tài liệu Internet &amp; thiết kế bài giảng</span>
                </h2>
                <p className="mt-0.5 text-xs text-[#5A6577]">
                  GLM qua Claude Code sẽ tra cứu kiến thức thực tế, ảnh minh họa, phát âm chuẩn và video YouTube giáo dục rồi điền sẵn bản nháp để cô giáo duyệt.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAiDesigner(false)}
                disabled={aiRunning}
                className="text-xs font-bold text-[#64748B] hover:text-[#0F2744] self-start sm:self-auto whitespace-nowrap disabled:opacity-50"
              >
                Đóng bảng AI
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="ai-les-topic" className="block text-xs font-bold text-[#334155]">
                  Chủ đề hoặc yêu cầu bài học
                </label>
                <input
                  id="ai-les-topic"
                  type="text"
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="Ví dụ: Solar System & 8 Planets, hoặc Space Travel & Past Simple"
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                />
              </div>
              <div>
                <label htmlFor="ai-les-unit" className="block text-xs font-bold text-[#334155]">
                  Tên Unit (tùy chọn)
                </label>
                <input
                  id="ai-les-unit"
                  type="text"
                  value={aiUnitLabel}
                  onChange={(e) => setAiUnitLabel(e.target.value)}
                  placeholder="Unit 6 · Buổi 1"
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                />
              </div>
              <div>
                <label htmlFor="ai-les-count" className="block text-xs font-bold text-[#334155]">
                  Số từ vựng
                </label>
                <select
                  id="ai-les-count"
                  value={aiVocabCount}
                  onChange={(e) => setAiVocabCount(Number(e.target.value))}
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                >
                  <option value={6}>6 từ trọng tâm</option>
                  <option value={8}>8 từ trọng tâm</option>
                  <option value={10}>10 từ trọng tâm</option>
                  <option value={12}>12 từ trọng tâm</option>
                  <option value={15}>15 từ trọng tâm</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl p-3.5 space-y-2">
                <p className="text-xs font-bold text-[#334155]">Nguồn tài nguyên tự động thu thập</p>
                <div className="grid grid-cols-2 gap-2 text-xs text-[#334155]">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aiIncludeWeb}
                      onChange={(e) => setAiIncludeWeb(e.target.checked)}
                      className="rounded border-[#94A3B8]"
                    />
                    <span>Kiến thức Internet</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aiIncludeImages}
                      onChange={(e) => setAiIncludeImages(e.target.checked)}
                      className="rounded border-[#94A3B8]"
                    />
                    <span>Ảnh minh họa từ vựng</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aiIncludeAudio}
                      onChange={(e) => setAiIncludeAudio(e.target.checked)}
                      className="rounded border-[#94A3B8]"
                    />
                    <span>Audio phát âm &amp; IPA</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aiIncludeVideo}
                      onChange={(e) => setAiIncludeVideo(e.target.checked)}
                      className="rounded border-[#94A3B8]"
                    />
                    <span>Video YouTube giáo dục</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer col-span-2 pt-1 border-t border-[#DCE7F5]">
                    <input
                      type="checkbox"
                      checked={aiIncludeWorksheet}
                      onChange={(e) => setAiIncludeWorksheet(e.target.checked)}
                      className="rounded border-[#94A3B8]"
                    />
                    <span className="font-semibold text-[#0369A1]">
                      Tạo kèm Worksheet kiểm tra đọc hiểu / xem video (bản nháp)
                    </span>
                  </label>
                </div>
              </div>

              <div>
                <label htmlFor="ai-les-notes" className="block text-xs font-bold text-[#334155]">
                  Yêu cầu sư phạm thêm (tùy chọn)
                </label>
                <textarea
                  id="ai-les-notes"
                  rows={4}
                  value={aiExtraNotes}
                  onChange={(e) => setAiExtraNotes(e.target.value)}
                  placeholder="Ví dụ: Thiết kế theo dạng kể chuyện, lồng ghép so sánh hơn, có câu hỏi thảo luận cuối bài..."
                  className="mt-1.5 w-full px-3.5 py-2 text-xs sm:text-sm bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                />
              </div>
            </div>

            {aiRunning && (
              <div
                role="status"
                className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#0369A1]">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>{aiPhaseMessage || 'Đang xử lý...'}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleStopAiDesigner}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-rose-700 bg-white border border-rose-200 hover:bg-rose-50 rounded-xl transition-colors whitespace-nowrap"
                  >
                    <Square className="w-3 h-3" />
                    <span>Dừng tạo</span>
                  </button>
                </div>
                {aiLogs.length > 0 && (
                  <ul className="space-y-1 text-xs text-[#475569] pl-6 list-disc">
                    {aiLogs.map((log, i) => (
                      <li key={i}>{log}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {aiError && (
              <p role="alert" className="text-xs font-semibold text-rose-600">
                {aiError}
              </p>
            )}

            {glmCheckResult && (
              <div
                role="status"
                className={`rounded-2xl border p-3.5 text-xs space-y-1.5 ${
                  glmCheckResult.ok
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50/80 border-amber-200 text-amber-950'
                }`}
              >
                <p className="font-bold">
                  {glmCheckResult.ok
                    ? 'Kết nối GLM + Claude Code đã sẵn sàng hoạt động'
                    : 'Claude Code đã cài nhưng chưa kết nối được GLM'}
                </p>
                <p className="text-[11px] opacity-90">
                  {glmCheckResult.hasClaudeCli
                    ? `Claude CLI${glmCheckResult.claudeVersion ? ` v${glmCheckResult.claudeVersion}` : ''}`
                    : 'Thiếu Claude CLI'}
                  {' · '}
                  {glmCheckResult.hasLessonSkill ? 'Skill lesson-architect' : 'Thiếu Skill'}
                  {' · '}
                  {glmCheckResult.hasResearchKit ? 'Bộ tìm nguồn research.mjs' : 'Thiếu research.mjs'}
                  {' · '}
                  {`${glmCheckResult.model} (${glmCheckResult.baseUrl})`}
                </p>
                {glmCheckResult.error && (
                  <p className="font-semibold text-rose-700 pt-0.5">{glmCheckResult.error}</p>
                )}
                {glmCheckResult.diagnostics && glmCheckResult.diagnostics.length > 0 && !glmCheckResult.ok && (
                  <ul className="pt-1 space-y-0.5 text-[11px] text-[#475569] list-disc pl-4">
                    {glmCheckResult.diagnostics.map((line, idx) => (
                      <li key={idx}>{line}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => void handleCheckGlmConnection()}
                disabled={aiRunning || checkingGlm}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0F2744] bg-white hover:bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {checkingGlm ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0284C7]" />
                    <span>Đang thử kết nối GLM...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0284C7]" />
                    <span>Kiểm tra kết nối GLM + Claude Code</span>
                  </>
                )}
              </button>

              <button
                type="submit"
                disabled={aiRunning}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all disabled:opacity-60 whitespace-nowrap"
              >
                {aiRunning ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang tìm nguồn &amp; soạn bài...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    <span>Bắt đầu tự động thiết kế bài học</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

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

            {aiSources.length > 0 && (
              <div className="bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl p-4 space-y-2">
                <p className="text-xs font-bold text-[#0369A1]">
                  Nguồn Internet &amp; học liệu đã kiểm chứng được nhúng trong bản nháp
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[#5A6577]">
                  {aiSources.map((src, idx) => (
                    <a
                      key={idx}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[#0369A1] hover:underline"
                    >
                      {src.title}
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label htmlFor="les-content" className="block text-xs font-bold text-[#334155]">
                Nội dung bài giảng (# tiêu đề, - gạch đầu dòng, ![mô tả](url), [audio:tên](url), [video:tên](youtube_url))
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
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="les-vocab" className="block text-xs font-bold text-[#334155]">
                  Từ vựng trọng tâm của bài (tùy chọn · Nghĩa | English | Từ loại | IPA | Ví dụ)
                </label>
                <span className="text-xs font-semibold text-[#64748B] tabular-nums">
                  {previewVocab.length} từ
                  {vocabWithImagesCount > 0 ? ` · ${vocabWithImagesCount} ảnh minh họa` : ''}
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

            {pendingWorksheet && pendingWorksheet.questions.length > 0 && (
              <label className="flex items-start gap-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-4 text-xs text-[#334155] cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveLinkedWorksheet}
                  onChange={(e) => setSaveLinkedWorksheet(e.target.checked)}
                  className="mt-0.5 rounded border-[#D97706]"
                />
                <span>
                  <strong className="text-[#B45309]">
                    Lưu kèm Worksheet "{pendingWorksheet.title}" ({pendingWorksheet.questions.length} câu hỏi · trạng thái Nháp)
                  </strong>{' '}
                  — cô giáo có thể chỉnh sửa thêm trong tab Worksheet trước khi mở cho học sinh làm.
                </span>
              </label>
            )}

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
                {saving
                  ? 'Đang lưu...'
                  : editingId
                  ? status === 'draft'
                    ? 'Cập nhật bản nháp'
                    : 'Cập nhật & Đăng bài'
                  : status === 'draft'
                  ? 'Lưu bản nháp'
                  : 'Lưu & Đăng bài học'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
