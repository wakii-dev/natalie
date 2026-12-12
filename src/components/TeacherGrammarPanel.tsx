import { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  FilePlus2,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  ClassGrammarTopic,
  FLYERS_GRAMMAR_TOPICS,
  GrammarExercise,
  GrammarExerciseType,
  GrammarFormulaCard,
  GrammarMistakePair,
  GrammarSignalNote,
  GrammarTopicStatus,
  GrammarTransformCell,
  mergeClassGrammarTopics,
} from '../data/flyersGrammarData';
import { copyToClipboard } from '../utils/clipboard';
import { buildGrammarUrl } from '../utils/deckCodec';
import {
  Classroom,
  buildGrammarWorksheetQuestions,
  deleteClassGrammarTopicFromCloud,
  loadClassGrammarTopics,
  saveClassGrammarTopicToCloud,
  saveClassWorksheetToCloud,
  seedBuiltInGrammarTopicsForClass,
} from '../utils/firestoreSync';

interface TeacherGrammarPanelProps {
  user: User;
  classes: Classroom[];
  selectedClassId: string;
  onSelectClass: (classId: string) => void;
  onOpenGrammar?: (topicId?: string, classId?: string) => void;
  onGrammarChanged?: () => void;
  onWorksheetCreatedFromGrammar?: (worksheetId: string) => void;
  onGoToClasses: () => void;
}

type EditorSection = 'info' | 'transformer' | 'notes' | 'exercises';
type ListFilter = 'all' | 'customized' | 'draft';

function makeTopicSlug(title: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 22);
  return `gram-${base || 'topic'}-${Date.now().toString(36).slice(-4)}`;
}

function makeWorksheetSlug(title: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
  return `ws-gram-${base || 'ngu-phap'}-${Date.now().toString(36).slice(-4)}`;
}

function createDefaultFormulas(): GrammarFormulaCard[] {
  return [
    {
      form: 'affirmative',
      label: 'Khẳng định (+)',
      pattern: 'S + V...',
      exampleEn: 'We study English every Tuesday.',
      exampleVi: 'Chúng mình học tiếng Anh vào mỗi thứ Ba.',
    },
    {
      form: 'negative',
      label: 'Phủ định (-)',
      pattern: "S + don't / doesn't + V...",
      exampleEn: "He doesn't watch TV before homework.",
      exampleVi: 'Bạn ấy không xem TV trước khi làm bài tập.',
    },
    {
      form: 'question',
      label: 'Câu hỏi (?)',
      pattern: 'Do / Does + S + V...?',
      exampleEn: 'Do you play chess after school?',
      exampleVi: 'Cậu có chơi cờ vua sau giờ học không?',
    },
  ];
}

function createDefaultTransformRow(): GrammarTransformCell {
  return {
    subjectLabel: 'He / She / It',
    subjectExample: 'She',
    affirmative: {
      sentence: 'She reads English stories every night.',
      highlight: 'reads',
      vi: 'Bạn ấy đọc truyện tiếng Anh mỗi tối.',
    },
    negative: {
      sentence: "She doesn't read comic books in class.",
      highlight: "doesn't read",
      vi: 'Bạn ấy không đọc truyện tranh trong giờ học.',
    },
    question: {
      sentence: 'Does she read aloud with her teacher?',
      highlight: 'Does ... read',
      vi: 'Bạn ấy có đọc to cùng cô giáo không?',
    },
  };
}

function createBlankExercise(type: GrammarExerciseType, idx: number): GrammarExercise {
  const id = `q-${Date.now().toString(36).slice(-3)}-${idx + 1}`;
  if (type === 'choice') {
    return {
      id,
      type: 'choice',
      prompt: 'My sister ______ to the library every Saturday morning.',
      options: ['go', 'goes', 'going', 'is go'],
      correctAnswer: 'goes',
      explanation: 'Chủ ngữ số ít "My sister" ở hiện tại đơn → thêm -es thành "goes".',
    };
  }
  if (type === 'order') {
    return {
      id,
      type: 'order',
      prompt: 'Sắp xếp các từ thành câu hoàn chỉnh:',
      words: ['always', 'We', 'listen', 'to our teacher.'],
      correctAnswer: 'We always listen to our teacher.',
      explanation: 'Trạng từ tần suất "always" đứng trước động từ thường "listen".',
    };
  }
  return {
    id,
    type: 'fill',
    prompt: 'Điền dạng đúng của động từ: Tom ______ (play) football after school.',
    hint: 'Chủ ngữ số ít Tom',
    correctAnswer: 'plays',
    acceptedAnswers: ['plays'],
    explanation: 'Chủ ngữ số ít "Tom" + động từ thêm -s → "plays".',
  };
}

export function TeacherGrammarPanel({
  user,
  classes,
  selectedClassId,
  onSelectClass,
  onOpenGrammar,
  onGrammarChanged,
  onWorksheetCreatedFromGrammar,
  onGoToClasses,
}: TeacherGrammarPanelProps) {
  const activeClass = classes.find((c) => c.id === selectedClassId) || classes[0] || null;
  const [classTopics, setClassTopics] = useState<ClassGrammarTopic[]>([]);
  const [loading, setLoading] = useState(false);
  const [localFallbackNotice, setLocalFallbackNotice] = useState(false);

  const [mode, setMode] = useState<'list' | 'editor'>('list');
  const [listFilter, setListFilter] = useState<ListFilter>('all');
  const [editorSection, setEditorSection] = useState<EditorSection>('info');

  // Editor form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sourceBuiltInId, setSourceBuiltInId] = useState<string>('');
  const [order, setOrder] = useState<number>(8);
  const [unitTag, setUnitTag] = useState<string>('');
  const [levelLabel, setLevelLabel] = useState<string>('Chuẩn Flyers');
  const [viTitle, setViTitle] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [summary, setSummary] = useState<string>('');
  const [xpReward, setXpReward] = useState<number>(30);
  const [status, setStatus] = useState<GrammarTopicStatus>('published');
  const [formulas, setFormulas] = useState<GrammarFormulaCard[]>(createDefaultFormulas());
  const [transformerTitle, setTransformerTitle] = useState<string>('Bảng biến hình mẫu câu');
  const [transformerHint, setTransformerHint] = useState<string>(
    'Chọn chủ ngữ và dạng câu (+ / - / ?) để quan sát cấu trúc.'
  );
  const [transformerRows, setTransformerRows] = useState<GrammarTransformCell[]>([
    createDefaultTransformRow(),
  ]);
  const [signalWords, setSignalWords] = useState<GrammarSignalNote[]>([]);
  const [watchOut, setWatchOut] = useState<GrammarMistakePair[]>([]);
  const [exercises, setExercises] = useState<GrammarExercise[]>([]);

  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [busyTopicId, setBusyTopicId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [createdWorksheetInfo, setCreatedWorksheetInfo] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [formError, setFormError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const refreshTopics = async (classId: string) => {
    setLoading(true);
    try {
      const res = await loadClassGrammarTopics(classId, true);
      setClassTopics(res.topics);
      setLocalFallbackNotice(res.fromLocalFallback);
    } catch (err) {
      console.error(err);
      setClassTopics([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setFeedback(null);
    setCreatedWorksheetInfo(null);
    if (activeClass) {
      void refreshTopics(activeClass.id);
    } else {
      setClassTopics([]);
    }
  }, [activeClass?.id]);

  const mergedTopics = useMemo(
    () => mergeClassGrammarTopics(FLYERS_GRAMMAR_TOPICS, classTopics, true),
    [classTopics]
  );

  const classOverrideIds = useMemo(
    () => new Set(classTopics.map((t) => t.id)),
    [classTopics]
  );

  const filteredTopics = useMemo(() => {
    if (listFilter === 'customized') {
      return mergedTopics.filter((t) => classOverrideIds.has(t.id));
    }
    if (listFilter === 'draft') {
      return mergedTopics.filter((t) => t.status === 'draft');
    }
    return mergedTopics;
  }, [mergedTopics, listFilter, classOverrideIds]);

  const copyLink = async (text: string, id: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    }
  };

  const startNewTopic = () => {
    setEditingId(null);
    setSourceBuiltInId('');
    setOrder(mergedTopics.length + 1);
    setUnitTag('Unit mới · Prepare 3');
    setLevelLabel('Chuẩn Flyers');
    setViTitle('');
    setTitle('');
    setSummary('');
    setXpReward(30);
    setStatus('published');
    setFormulas(createDefaultFormulas());
    setTransformerTitle('Bảng biến hình mẫu câu');
    setTransformerHint('Chạm chọn chủ ngữ và dạng câu (+ / - / ?) để quan sát sự thay đổi.');
    setTransformerRows([createDefaultTransformRow()]);
    setSignalWords([{ word: 'every day / usually', meaning: 'thói quen lặp lại' }]);
    setWatchOut([
      {
        wrong: 'She go to school by bus.',
        right: 'She goes to school by bus.',
        reason: 'Chủ ngữ số ít She cần chia động từ thêm -es.',
      },
    ]);
    setExercises([createBlankExercise('choice', 0), createBlankExercise('fill', 1)]);
    setFormError('');
    setEditorSection('info');
    setMode('editor');
  };

  const startEditTopic = (topic: ClassGrammarTopic) => {
    setEditingId(topic.id);
    setSourceBuiltInId(topic.sourceBuiltInId || '');
    setOrder(topic.order);
    setUnitTag(topic.unitTag);
    setLevelLabel(topic.levelLabel);
    setViTitle(topic.viTitle);
    setTitle(topic.title);
    setSummary(topic.summary);
    setXpReward(topic.xpReward);
    setStatus(topic.status);
    setFormulas(
      topic.formulas.length > 0
        ? topic.formulas.map((f) => ({ ...f }))
        : createDefaultFormulas()
    );
    setTransformerTitle(topic.transformerTitle);
    setTransformerHint(topic.transformerHint);
    setTransformerRows(
      topic.transformerRows.map((r) => ({
        subjectLabel: r.subjectLabel,
        subjectExample: r.subjectExample,
        affirmative: { ...r.affirmative },
        negative: { ...r.negative },
        question: { ...r.question },
      }))
    );
    setSignalWords(topic.signalWords.map((s) => ({ ...s })));
    setWatchOut(topic.watchOut.map((w) => ({ ...w })));
    setExercises(
      topic.exercises.map((ex) => ({
        ...ex,
        options: ex.options ? [...ex.options] : undefined,
        words: ex.words ? [...ex.words] : undefined,
        acceptedAnswers: ex.acceptedAnswers ? [...ex.acceptedAnswers] : undefined,
      }))
    );
    setFormError('');
    setEditorSection('info');
    setMode('editor');
  };

  const handleSeedBuiltIn = async () => {
    if (!activeClass) return;
    setSeeding(true);
    setFeedback(null);
    setFormError('');
    try {
      const res = await seedBuiltInGrammarTopicsForClass(user, activeClass.id);
      await refreshTopics(activeClass.id);
      onGrammarChanged?.();
      setLocalFallbackNotice(res.savedLocallyOnly);
      setFeedback(
        res.savedLocallyOnly
          ? `Đã nạp ${res.count} chủ điểm Ngữ pháp Flyers vào lớp ${activeClass.name} (lưu trên máy do quyền Firestore chưa mở).`
          : `Đã nạp và đồng bộ ${res.count} chủ điểm Ngữ pháp Flyers cho lớp ${activeClass.name}.`
      );
    } catch (err) {
      console.error(err);
      setFeedback('Không thể nạp chủ điểm ngữ pháp lúc này.');
    } finally {
      setSeeding(false);
    }
  };

  const handleToggleStatus = async (topic: ClassGrammarTopic) => {
    if (!activeClass) return;
    setBusyTopicId(topic.id);
    setFeedback(null);
    const nextStatus: GrammarTopicStatus = topic.status === 'published' ? 'draft' : 'published';
    try {
      const res = await saveClassGrammarTopicToCloud(user, activeClass.id, {
        id: topic.id,
        sourceBuiltInId: topic.sourceBuiltInId || '',
        order: topic.order,
        unitTag: topic.unitTag,
        title: topic.title,
        viTitle: topic.viTitle,
        levelLabel: topic.levelLabel,
        summary: topic.summary,
        xpReward: topic.xpReward,
        formulas: topic.formulas,
        transformerTitle: topic.transformerTitle,
        transformerHint: topic.transformerHint,
        transformerRows: topic.transformerRows,
        signalWords: topic.signalWords,
        watchOut: topic.watchOut,
        exercises: topic.exercises,
        status: nextStatus,
      });
      await refreshTopics(activeClass.id);
      onGrammarChanged?.();
      setLocalFallbackNotice(res.savedLocallyOnly);
      setFeedback(
        nextStatus === 'published'
          ? `Đã mở chủ điểm "${topic.viTitle}" cho học viên lớp ${activeClass.name}.`
          : `Đã ẩn chủ điểm "${topic.viTitle}" (chuyển về nháp).`
      );
    } catch (err) {
      console.error(err);
    } finally {
      setBusyTopicId(null);
    }
  };

  const handleDeleteOrRevert = async (topic: ClassGrammarTopic) => {
    if (!activeClass) return;
    setBusyTopicId(topic.id);
    setFeedback(null);
    try {
      await deleteClassGrammarTopicFromCloud(activeClass.id, topic.id);
      await refreshTopics(activeClass.id);
      onGrammarChanged?.();
      setFeedback(
        topic.sourceBuiltInId
          ? `Đã khôi phục "${topic.viTitle}" về bản chuẩn Flyers.`
          : `Đã xóa chủ điểm "${topic.viTitle}".`
      );
    } catch (err) {
      console.error(err);
    } finally {
      setBusyTopicId(null);
    }
  };

  const handleCreateWorksheetFromTopic = async (topic: ClassGrammarTopic) => {
    if (!activeClass) return;
    setBusyTopicId(topic.id);
    setFeedback(null);
    setCreatedWorksheetInfo(null);
    try {
      const questions = buildGrammarWorksheetQuestions(topic);
      if (questions.length === 0) {
        setFeedback('Chủ điểm này chưa có bài tập hợp lệ để chuyển thành Worksheet.');
        return;
      }
      const wsId = makeWorksheetSlug(topic.viTitle);
      const wsTitle = `Worksheet Ngữ pháp · ${topic.viTitle}`;
      await saveClassWorksheetToCloud(user, {
        id: wsId,
        classId: activeClass.id,
        lessonId: '',
        title: wsTitle,
        instructions: `Ôn tập và kiểm tra chủ điểm: ${topic.viTitle} (${topic.title}).`,
        dueDate: '',
        questions,
        status: 'published',
      });
      setCreatedWorksheetInfo({ id: wsId, title: wsTitle });
      setFeedback(
        `Đã tạo & đăng "${wsTitle}" (${questions.length} câu · ${questions.length * 2} điểm) cho lớp ${activeClass.name}.`
      );
    } catch (err) {
      console.error(err);
      setFeedback('Không thể tạo Worksheet từ chủ điểm này. Vui lòng thử lại.');
    } finally {
      setBusyTopicId(null);
    }
  };

  const handleSaveTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass) return;
    if (!viTitle.trim() || !title.trim()) {
      setFormError('Vui lòng nhập đầy đủ Tên tiếng Việt và Tên tiếng Anh của chủ điểm.');
      setEditorSection('info');
      return;
    }

    const validExercises = exercises.filter((ex) => ex.prompt.trim() && ex.correctAnswer.trim());
    if (validExercises.length === 0) {
      setFormError('Cần ít nhất 1 bài tập có đầy đủ đề bài và đáp án đúng.');
      setEditorSection('exercises');
      return;
    }

    const topicId = editingId || makeTopicSlug(viTitle.trim());
    setSaving(true);
    setFormError('');
    try {
      const res = await saveClassGrammarTopicToCloud(user, activeClass.id, {
        id: topicId,
        sourceBuiltInId,
        order,
        unitTag: unitTag.trim(),
        title: title.trim(),
        viTitle: viTitle.trim(),
        levelLabel: levelLabel.trim() || 'Ngữ pháp Flyers',
        summary: summary.trim(),
        xpReward,
        formulas,
        transformerTitle: transformerTitle.trim() || 'Bảng biến hình mẫu câu',
        transformerHint: transformerHint.trim(),
        transformerRows,
        signalWords,
        watchOut,
        exercises: validExercises,
        status,
      });
      await refreshTopics(activeClass.id);
      onGrammarChanged?.();
      setLocalFallbackNotice(res.savedLocallyOnly);
      setFeedback(
        res.savedLocallyOnly
          ? `Đã lưu "${viTitle.trim()}" trên trình duyệt (cần deploy firestore.rules để đồng bộ đám mây).`
          : `Đã lưu chủ điểm "${viTitle.trim()}" lên hệ thống lớp ${activeClass.name}.`
      );
      setMode('list');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu chủ điểm ngữ pháp.');
    } finally {
      setSaving(false);
    }
  };

  const updateFormula = (idx: number, patch: Partial<GrammarFormulaCard>) => {
    setFormulas((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  };

  const updateTransformRow = (idx: number, nextRow: GrammarTransformCell) => {
    setTransformerRows((prev) => prev.map((row, i) => (i === idx ? nextRow : row)));
  };

  const updateExercise = (idx: number, patch: Partial<GrammarExercise>) => {
    setExercises((prev) => prev.map((ex, i) => (i === idx ? { ...ex, ...patch } : ex)));
  };

  const moveExercise = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= exercises.length) return;
    const next = [...exercises];
    const [removed] = next.splice(idx, 1);
    next.splice(target, 0, removed);
    setExercises(next);
  };

  if (!activeClass) {
    return (
      <section className="bg-white border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-8 text-center">
        <BookOpen className="w-9 h-9 text-[#0284C7] mx-auto" />
        <h1 className="mt-3 font-display text-lg font-extrabold text-[#0F2744]">
          Cần tạo lớp học trước khi quản lý Ngữ pháp
        </h1>
        <p className="mt-1 text-sm text-[#5A6577]">
          Chủ điểm ngữ pháp, bài tập và trạng thái ẩn/hiện được cấu hình riêng theo từng lớp học.
        </p>
        <button
          type="button"
          onClick={onGoToClasses}
          className="mt-4 px-5 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all"
        >
          Tạo lớp học ngay
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className="bg-white border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-extrabold text-[#0F2744]">
              Quản lý Chủ điểm &amp; Bài tập Ngữ pháp Flyers
            </h1>
            <p className="mt-1 text-sm text-[#5A6577]">
              Tùy chỉnh công thức, bảng biến hình câu, lỗi hay sai, ẩn/hiện chủ điểm theo tiến độ lớp và tạo nhanh Worksheet chấm điểm.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <label htmlFor="grammar-class-select" className="sr-only">
              Chọn lớp
            </label>
            <select
              id="grammar-class-select"
              value={activeClass.id}
              onChange={(e) => {
                onSelectClass(e.target.value);
                setMode('list');
              }}
              className="px-3.5 py-2 text-xs sm:text-sm font-bold text-[#0F2744] bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] outline-none"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  Lớp: {c.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void handleSeedBuiltIn()}
              disabled={seeding}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              <span>{seeding ? 'Đang nạp...' : 'Nạp 7 chủ điểm chuẩn vào lớp'}</span>
            </button>

            <button
              type="button"
              onClick={startNewTopic}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo chủ điểm mới</span>
            </button>
          </div>
        </div>

        {localFallbackNotice && (
          <div className="mt-4 bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl px-4 py-3 flex items-start gap-2.5 text-xs text-[#92400E]">
            <AlertCircle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                Chỉnh sửa Ngữ pháp đang được lưu an toàn trên trình duyệt máy này
              </p>
              <p className="mt-0.5 text-[#92400E]">
                Collection <code className="font-mono">grammarTopics</code> mới trong{' '}
                <code className="font-mono">firestore.rules</code> cần được chủ dự án Firebase triển khai (Publish Rules) trong Firebase Console để đồng bộ đa thiết bị. Nút{' '}
                <strong>+ Giao Worksheet</strong> vẫn đồng bộ đám mây ngay lập tức!
              </p>
            </div>
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className="mt-4 bg-[#ECFDF5] border border-[#6EE7B7] rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-[#065F46]"
          >
            <span>{feedback}</span>
            {createdWorksheetInfo && onWorksheetCreatedFromGrammar && (
              <button
                type="button"
                onClick={() => onWorksheetCreatedFromGrammar(createdWorksheetInfo.id)}
                className="px-3 py-1.5 text-xs font-bold text-[#065F46] bg-white border border-[#6EE7B7] hover:bg-[#D1FAE5] rounded-xl whitespace-nowrap self-start sm:self-auto transition-colors"
              >
                Mở trong Phiếu Worksheet →
              </button>
            )}
          </div>
        )}

        {mode === 'list' ? (
          <div className="mt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE]">
                {(
                  [
                    { id: 'all', label: `Tất cả (${mergedTopics.length})` },
                    {
                      id: 'customized',
                      label: `Đã tùy chỉnh/Tạo mới (${classOverrideIds.size})`,
                    },
                    {
                      id: 'draft',
                      label: `Đang ẩn (${mergedTopics.filter((t) => t.status === 'draft').length})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setListFilter(tab.id)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all ${
                      listFilter === tab.id
                        ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                        : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <span className="text-xs font-medium text-[#64748B]">
                Học viên lớp {activeClass.name} chỉ thấy các chủ điểm đang bật Xuất bản.
              </span>
            </div>

            {loading ? (
              <p className="text-sm text-[#64748B] py-4">Đang tải danh sách ngữ pháp lớp...</p>
            ) : filteredTopics.length === 0 ? (
              <div className="border-2 border-dashed border-[#BFDBFE] bg-[#F8FBFF] rounded-2xl p-8 text-center">
                <p className="font-display text-sm font-bold text-[#0F2744]">
                  Không có chủ điểm ngữ pháp nào trong bộ lọc này
                </p>
                <p className="mt-1 text-xs text-[#5A6577]">
                  Bấm &quot;Tạo chủ điểm mới&quot; hoặc chuyển sang tab Tất cả để sửa các chủ điểm chuẩn Flyers.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#EFF6FF] border border-[#DCE7F5] rounded-2xl overflow-hidden">
                {filteredTopics.map((topic) => {
                  const isCustomized = classOverrideIds.has(topic.id);
                  const isCustomOnly = isCustomized && !FLYERS_GRAMMAR_TOPICS.some((b) => b.id === (topic.sourceBuiltInId || topic.id));
                  const shareUrl = buildGrammarUrl(topic.id, true, activeClass.id);
                  const isBusy = busyTopicId === topic.id;
                  const isCopied = copiedId === topic.id;

                  return (
                    <div
                      key={topic.id}
                      className={`p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                        topic.status === 'draft' ? 'bg-[#F8FBFF]' : 'bg-white hover:bg-[#F8FBFF]'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-[#0284C7]">
                            #{String(topic.order).padStart(2, '0')}
                          </span>
                          <span className="text-[#64748B] font-semibold">{topic.unitTag}</span>
                          <span className="text-[#CBD5E1]">·</span>
                          <span
                            className={`font-bold ${
                              topic.status === 'published' ? 'text-[#059669]' : 'text-[#B45309]'
                            }`}
                          >
                            {topic.status === 'published' ? 'Đang mở cho lớp' : 'Đang ẩn (Nháp)'}
                          </span>
                          {isCustomized && (
                            <span className="text-[11px] font-bold text-[#0369A1] bg-[#E0F2FE] px-2 py-0.5 rounded-lg">
                              {isCustomOnly ? 'Tự soạn cho lớp' : 'Đã tùy chỉnh'}
                            </span>
                          )}
                        </div>

                        <h2 className="font-display text-base font-extrabold text-[#0F2744]">
                          {topic.viTitle}{' '}
                          <span className="text-xs font-semibold text-[#64748B]">({topic.title})</span>
                        </h2>

                        <p className="text-xs text-[#5A6577] line-clamp-1">{topic.summary}</p>

                        <p className="text-[11px] font-medium text-[#64748B] tabular-nums">
                          {topic.formulas.length} công thức · {topic.transformerRows.length} mẫu biến hình ·{' '}
                          {topic.exercises.length} câu luyện tập · +{topic.xpReward} XP
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleStatus(topic)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-xl transition-colors whitespace-nowrap disabled:opacity-50 ${
                            topic.status === 'published'
                              ? 'text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0]'
                              : 'text-[#065F46] bg-[#ECFDF5] border border-[#6EE7B7] hover:bg-[#D1FAE5]'
                          }`}
                        >
                          {topic.status === 'published' ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Ẩn</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>Mở cho lớp</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => startEditTopic(topic)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-xl transition-colors whitespace-nowrap"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Sửa nội dung &amp; bài tập</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleCreateWorksheetFromTopic(topic)}
                          title="Chuyển toàn bộ câu hỏi của chủ điểm này thành Phiếu Worksheet có chấm điểm"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#B45309] bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#FDE68A] rounded-xl transition-colors whitespace-nowrap disabled:opacity-50"
                        >
                          <FilePlus2 className="w-3.5 h-3.5" />
                          <span>+ Giao Worksheet</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => copyLink(shareUrl, topic.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#059669]" />
                              <span>Đã chép</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Link học</span>
                            </>
                          )}
                        </button>

                        {onOpenGrammar && (
                          <button
                            type="button"
                            onClick={() => onOpenGrammar(topic.id, activeClass.id)}
                            title="Xem thử giao diện Phòng Ngữ pháp của học sinh"
                            className="p-1.5 text-[#64748B] hover:text-[#0369A1] hover:bg-[#EFF6FF] rounded-lg transition-colors"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </button>
                        )}

                        {isCustomized && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteOrRevert(topic)}
                            title={isCustomOnly ? 'Xóa chủ điểm tự tạo' : 'Khôi phục về bản chuẩn'}
                            className="p-1.5 text-[#64748B] hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                          >
                            {isCustomOnly ? (
                              <Trash2 className="w-4 h-4" />
                            ) : (
                              <RotateCcw className="w-4 h-4" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSaveTopic} className="mt-6 pt-6 border-t border-[#DCE7F5] space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-extrabold text-[#0F2744]">
                  {editingId
                    ? `Chỉnh sửa chủ điểm: ${viTitle || title}`
                    : `Tạo chủ điểm Ngữ pháp mới cho ${activeClass.name}`}
                </h2>
                <p className="text-xs text-[#64748B]">
                  Mọi chỉnh sửa công thức, bảng biến hình và bài tập sẽ cập nhật ngay trong Phòng Ngữ pháp và Lesson của lớp.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMode('list')}
                className="text-xs font-bold text-[#0369A1] hover:underline self-start sm:self-auto"
              >
                ← Quay lại danh sách
              </button>
            </div>

            {/* Editor Sub-tabs */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE]">
              {(
                [
                  { id: 'info', label: `1. Thông tin & Công thức (${formulas.length})` },
                  {
                    id: 'transformer',
                    label: `2. Bảng biến hình câu (${transformerRows.length})`,
                  },
                  {
                    id: 'notes',
                    label: `3. Dấu hiệu & Lỗi hay sai (${signalWords.length + watchOut.length})`,
                  },
                  { id: 'exercises', label: `4. Ngân hàng bài tập (${exercises.length})` },
                ] as const
              ).map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setEditorSection(sec.id)}
                  className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                    editorSection === sec.id
                      ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                      : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
                  }`}
                >
                  {sec.label}
                </button>
              ))}
            </div>

            {editorSection === 'info' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="gram-order" className="block text-xs font-bold text-[#334155]">
                      Thứ tự hiển thị
                    </label>
                    <input
                      id="gram-order"
                      type="number"
                      min={1}
                      max={100}
                      value={order}
                      onChange={(e) => setOrder(Math.max(1, Number(e.target.value) || 1))}
                      className="mt-1.5 w-full px-3.5 py-2 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="gram-unit" className="block text-xs font-bold text-[#334155]">
                      Nhãn Unit / Giáo trình
                    </label>
                    <input
                      id="gram-unit"
                      type="text"
                      value={unitTag}
                      onChange={(e) => setUnitTag(e.target.value)}
                      placeholder="Unit 1 · Prepare 3"
                      className="mt-1.5 w-full px-3.5 py-2 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="gram-xp" className="block text-xs font-bold text-[#334155]">
                      Thưởng XP khi đạt ≥ 60%
                    </label>
                    <input
                      id="gram-xp"
                      type="number"
                      min={5}
                      max={200}
                      value={xpReward}
                      onChange={(e) => setXpReward(Math.max(5, Number(e.target.value) || 30))}
                      className="mt-1.5 w-full px-3.5 py-2 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="gram-status" className="block text-xs font-bold text-[#334155]">
                      Trạng thái
                    </label>
                    <select
                      id="gram-status"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as GrammarTopicStatus)}
                      className="mt-1.5 w-full px-3.5 py-2 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                    >
                      <option value="published">Xuất bản cho lớp</option>
                      <option value="draft">Ẩn (Bản nháp)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="gram-vi-title" className="block text-xs font-bold text-[#334155]">
                      Tên chủ điểm (Tiếng Việt)
                    </label>
                    <input
                      id="gram-vi-title"
                      type="text"
                      value={viTitle}
                      onChange={(e) => setViTitle(e.target.value)}
                      placeholder="VD: Thì Hiện tại đơn & Trạng từ tần suất"
                      className="mt-1.5 w-full px-3.5 py-2 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="gram-en-title" className="block text-xs font-bold text-[#334155]">
                      Tên chủ điểm (Tiếng Anh)
                    </label>
                    <input
                      id="gram-en-title"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="VD: Present Simple & Adverbs of Frequency"
                      className="mt-1.5 w-full px-3.5 py-2 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="gram-summary" className="block text-xs font-bold text-[#334155]">
                      Mô tả ngắn &amp; Mục tiêu nắm vững
                    </label>
                    <input
                      id="gram-summary"
                      type="text"
                      value={summary}
                      onChange={(e) => setSummary(e.target.value)}
                      placeholder="Diễn tả thói quen hằng ngày, thời khóa biểu ở trường..."
                      className="mt-1.5 w-full px-3.5 py-2 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="gram-level" className="block text-xs font-bold text-[#334155]">
                      Nhãn cấp độ
                    </label>
                    <input
                      id="gram-level"
                      type="text"
                      value={levelLabel}
                      onChange={(e) => setLevelLabel(e.target.value)}
                      placeholder="Cốt lõi Flyers"
                      className="mt-1.5 w-full px-3.5 py-2 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-extrabold text-[#0F2744]">
                      Thẻ công thức trọng tâm (+ / - / ?)
                    </h3>
                    {formulas.length < 5 && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormulas((prev) => [
                            ...prev,
                            {
                              form: 'affirmative',
                              label: 'Lưu ý thêm',
                              pattern: '',
                              exampleEn: '',
                              exampleVi: '',
                            },
                          ])
                        }
                        className="px-3 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-xl transition-colors"
                      >
                        + Thêm thẻ công thức
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {formulas.map((card, idx) => (
                      <div
                        key={idx}
                        className="bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <select
                            aria-label="Loại công thức"
                            value={card.form}
                            onChange={(e) =>
                              updateFormula(idx, {
                                form: e.target.value as GrammarFormulaCard['form'],
                              })
                            }
                            className="px-2.5 py-1 text-xs font-bold text-[#334155] bg-white border border-[#BFDBFE] rounded-lg focus:border-[#0EA5E9] outline-none"
                          >
                            <option value="affirmative">Khẳng định (+)</option>
                            <option value="negative">Phủ định (-)</option>
                            <option value="question">Câu hỏi (?)</option>
                          </select>
                          {formulas.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setFormulas((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="text-xs font-semibold text-[#64748B] hover:text-rose-600"
                            >
                              Xóa
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={card.label}
                          onChange={(e) => updateFormula(idx, { label: e.target.value })}
                          placeholder="Tiêu đề thẻ"
                          className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] outline-none"
                        />
                        <input
                          type="text"
                          value={card.pattern}
                          onChange={(e) => updateFormula(idx, { pattern: e.target.value })}
                          placeholder="Công thức (VD: S + V(s/es))"
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] outline-none"
                        />
                        <input
                          type="text"
                          value={card.exampleEn}
                          onChange={(e) => updateFormula(idx, { exampleEn: e.target.value })}
                          placeholder="Câu ví dụ tiếng Anh"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] outline-none"
                        />
                        <input
                          type="text"
                          value={card.exampleVi}
                          onChange={(e) => updateFormula(idx, { exampleVi: e.target.value })}
                          placeholder="Nghĩa tiếng Việt"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {editorSection === 'transformer' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="trans-title"
                      className="block text-xs font-bold text-[#334155]"
                    >
                      Tiêu đề bảng biến hình
                    </label>
                    <input
                      id="trans-title"
                      type="text"
                      value={transformerTitle}
                      onChange={(e) => setTransformerTitle(e.target.value)}
                      className="mt-1.5 w-full px-3.5 py-2 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="trans-hint"
                      className="block text-xs font-bold text-[#334155]"
                    >
                      Hướng dẫn học viên
                    </label>
                    <input
                      id="trans-hint"
                      type="text"
                      value={transformerHint}
                      onChange={(e) => setTransformerHint(e.target.value)}
                      className="mt-1.5 w-full px-3.5 py-2 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  {transformerRows.map((row, rIdx) => (
                    <div
                      key={rIdx}
                      className="bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 flex-1">
                          <input
                            type="text"
                            value={row.subjectLabel}
                            onChange={(e) =>
                              updateTransformRow(rIdx, { ...row, subjectLabel: e.target.value })
                            }
                            placeholder="Nhóm chủ ngữ (VD: He / She / It)"
                            className="px-2.5 py-1.5 text-xs font-bold bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] outline-none min-w-[200px]"
                          />
                          <input
                            type="text"
                            value={row.subjectExample}
                            onChange={(e) =>
                              updateTransformRow(rIdx, { ...row, subjectExample: e.target.value })
                            }
                            placeholder="Ví dụ ngắn"
                            className="px-2.5 py-1.5 text-xs bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] outline-none w-40"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setTransformerRows((prev) => prev.filter((_, i) => i !== rIdx))
                          }
                          className="text-xs font-semibold text-rose-600 hover:underline"
                        >
                          Xóa dòng này
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        {(['affirmative', 'negative', 'question'] as const).map((formKey) => {
                          const cell = row[formKey];
                          const formTitle =
                            formKey === 'affirmative'
                              ? 'Khẳng định (+)'
                              : formKey === 'negative'
                              ? 'Phủ định (-)'
                              : 'Câu hỏi (?)';
                          return (
                            <div
                              key={formKey}
                              className="bg-white border border-[#DCE7F5] rounded-xl p-2.5 space-y-1.5"
                            >
                              <p className="text-[11px] font-bold text-[#334155]">{formTitle}</p>
                              <input
                                type="text"
                                value={cell.sentence}
                                onChange={(e) =>
                                  updateTransformRow(rIdx, {
                                    ...row,
                                    [formKey]: { ...cell, sentence: e.target.value },
                                  })
                                }
                                placeholder="Câu mẫu tiếng Anh"
                                className="w-full px-2.5 py-1 text-xs border border-[#BFDBFE] rounded-lg focus:border-[#0EA5E9] outline-none"
                              />
                              <input
                                type="text"
                                value={cell.highlight}
                                onChange={(e) =>
                                  updateTransformRow(rIdx, {
                                    ...row,
                                    [formKey]: { ...cell, highlight: e.target.value },
                                  })
                                }
                                placeholder="Từ tô sáng (VD: goes)"
                                className="w-full px-2.5 py-1 text-xs font-mono border border-[#BFDBFE] rounded-lg focus:border-[#0EA5E9] outline-none"
                              />
                              <input
                                type="text"
                                value={cell.vi}
                                onChange={(e) =>
                                  updateTransformRow(rIdx, {
                                    ...row,
                                    [formKey]: { ...cell, vi: e.target.value },
                                  })
                                }
                                placeholder="Giải thích / Nghĩa tiếng Việt"
                                className="w-full px-2.5 py-1 text-xs border border-[#BFDBFE] rounded-lg focus:border-[#0EA5E9] outline-none"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                {transformerRows.length < 12 && (
                  <button
                    type="button"
                    onClick={() =>
                      setTransformerRows((prev) => [...prev, createDefaultTransformRow()])
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-xl transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm dòng biến hình câu</span>
                  </button>
                )}
              </div>
            )}

            {editorSection === 'notes' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#0F2744]">Dấu hiệu nhận biết</h3>
                    {signalWords.length < 20 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSignalWords((prev) => [...prev, { word: '', meaning: '' }])
                        }
                        className="px-3 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-xl transition-colors"
                      >
                        + Thêm dấu hiệu
                      </button>
                    )}
                  </div>
                  {signalWords.length === 0 ? (
                    <p className="text-xs text-[#64748B]">Chưa có dấu hiệu nhận biết.</p>
                  ) : (
                    signalWords.map((sw, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={sw.word}
                          onChange={(e) =>
                            setSignalWords((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, word: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Từ khóa (VD: yesterday)"
                          className="w-1/2 px-2.5 py-1.5 text-xs font-mono bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                        />
                        <input
                          type="text"
                          value={sw.meaning}
                          onChange={(e) =>
                            setSignalWords((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, meaning: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Nghĩa / Giải thích"
                          className="w-1/2 px-2.5 py-1.5 text-xs bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setSignalWords((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1.5 text-[#64748B] hover:text-rose-600 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div className="bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#0F2744]">Lỗi học sinh hay sai</h3>
                    {watchOut.length < 15 && (
                      <button
                        type="button"
                        onClick={() =>
                          setWatchOut((prev) => [...prev, { wrong: '', right: '', reason: '' }])
                        }
                        className="px-3 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-xl transition-colors"
                      >
                        + Thêm lỗi thường gặp
                      </button>
                    )}
                  </div>
                  {watchOut.length === 0 ? (
                    <p className="text-xs text-[#64748B]">Chưa có mục lỗi thường gặp.</p>
                  ) : (
                    watchOut.map((pair, idx) => (
                      <div
                        key={idx}
                        className="bg-white border border-[#DCE7F5] rounded-xl p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-[#64748B]">
                            Cặp đối chiếu #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setWatchOut((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-xs font-semibold text-rose-600 hover:underline"
                          >
                            Xóa
                          </button>
                        </div>
                        <input
                          type="text"
                          value={pair.wrong}
                          onChange={(e) =>
                            setWatchOut((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, wrong: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Câu hay viết sai"
                          className="w-full px-2.5 py-1.5 text-xs bg-rose-50/70 border border-rose-200 rounded-lg focus:border-rose-400 outline-none"
                        />
                        <input
                          type="text"
                          value={pair.right}
                          onChange={(e) =>
                            setWatchOut((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, right: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Câu đúng chuẩn"
                          className="w-full px-2.5 py-1.5 text-xs bg-[#ECFDF5] border border-[#6EE7B7] rounded-lg focus:border-[#10B981] outline-none"
                        />
                        <input
                          type="text"
                          value={pair.reason}
                          onChange={(e) =>
                            setWatchOut((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, reason: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Giải thích lý do"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#BFDBFE] rounded-lg focus:border-[#0EA5E9] outline-none"
                        />
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {editorSection === 'exercises' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-[#5A6577]">
                    Học viên làm đúng ≥ 60% số câu sẽ hoàn thành chủ điểm và nhận +{xpReward} XP.
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExercises((prev) => [
                          ...prev,
                          createBlankExercise('choice', prev.length),
                        ])
                      }
                      className="px-3 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-xl transition-colors"
                    >
                      + Trắc nghiệm
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setExercises((prev) => [...prev, createBlankExercise('fill', prev.length)])
                      }
                      className="px-3 py-1.5 text-xs font-bold text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] hover:bg-amber-100 rounded-xl transition-colors"
                    >
                      + Điền từ
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setExercises((prev) => [
                          ...prev,
                          createBlankExercise('order', prev.length),
                        ])
                      }
                      className="px-3 py-1.5 text-xs font-bold text-[#065F46] bg-[#ECFDF5] border border-[#6EE7B7] hover:bg-emerald-100 rounded-xl transition-colors"
                    >
                      + Sắp xếp câu
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {exercises.map((ex, idx) => (
                    <div
                      key={ex.id || idx}
                      className="bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#0284C7]">
                            Câu {idx + 1}
                          </span>
                          <select
                            aria-label={`Dạng câu hỏi ${idx + 1}`}
                            value={ex.type}
                            onChange={(e) => {
                              const nextType = e.target.value as GrammarExerciseType;
                              updateExercise(idx, {
                                type: nextType,
                                options:
                                  nextType === 'choice'
                                    ? ex.options?.length
                                      ? ex.options
                                      : ['A', 'B', 'C', 'D']
                                    : undefined,
                                words:
                                  nextType === 'order'
                                    ? ex.words?.length
                                      ? ex.words
                                      : ex.correctAnswer.split(/\s+/).filter(Boolean)
                                    : undefined,
                              });
                            }}
                            className="px-2.5 py-1 text-xs font-semibold bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] outline-none"
                          >
                            <option value="choice">Trắc nghiệm chọn đáp án</option>
                            <option value="fill">Điền từ / Chia động từ</option>
                            <option value="order">Ghép từ thành câu</option>
                          </select>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveExercise(idx, -1)}
                            disabled={idx === 0}
                            className="p-1.5 text-[#64748B] hover:text-[#0F2744] rounded-lg disabled:opacity-30 transition-colors"
                            title="Chuyển lên"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveExercise(idx, 1)}
                            disabled={idx === exercises.length - 1}
                            className="p-1.5 text-[#64748B] hover:text-[#0F2744] rounded-lg disabled:opacity-30 transition-colors"
                            title="Chuyển xuống"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setExercises((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1.5 text-[#64748B] hover:text-rose-600 rounded-lg transition-colors"
                            title="Xóa câu"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-[#334155]">
                          Đề bài / Câu hỏi
                        </label>
                        <input
                          type="text"
                          value={ex.prompt}
                          onChange={(e) => updateExercise(idx, { prompt: e.target.value })}
                          className="mt-1 w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                        />
                      </div>

                      {ex.type === 'choice' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-[#334155]">
                              Các lựa chọn (ngăn cách bằng dấu | )
                            </label>
                            <input
                              type="text"
                              value={(ex.options || []).join(' | ')}
                              onChange={(e) =>
                                updateExercise(idx, {
                                  options: e.target.value
                                    .split('|')
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                })
                              }
                              placeholder="go | goes | going | went"
                              className="mt-1 w-full px-3 py-2 text-xs bg-white border border-[#BFDBFE] rounded-xl font-mono focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-[#334155]">
                              Đáp án đúng (khớp 1 lựa chọn)
                            </label>
                            <input
                              type="text"
                              value={ex.correctAnswer}
                              onChange={(e) => updateExercise(idx, { correctAnswer: e.target.value })}
                              className="mt-1 w-full px-3 py-2 text-xs bg-white border border-[#BFDBFE] rounded-xl font-semibold focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                            />
                          </div>
                        </div>
                      )}

                      {ex.type === 'fill' && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-[#334155]">
                              Đáp án chuẩn
                            </label>
                            <input
                              type="text"
                              value={ex.correctAnswer}
                              onChange={(e) => updateExercise(idx, { correctAnswer: e.target.value })}
                              className="mt-1 w-full px-3 py-2 text-xs bg-white border border-[#BFDBFE] rounded-xl font-semibold focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-[#334155]">
                              Đáp án chấp nhận thêm (cách bằng | )
                            </label>
                            <input
                              type="text"
                              value={(ex.acceptedAnswers || []).join(' | ')}
                              onChange={(e) =>
                                updateExercise(idx, {
                                  acceptedAnswers: e.target.value
                                    .split('|')
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                })
                              }
                              placeholder="doesn't | does not"
                              className="mt-1 w-full px-3 py-2 text-xs bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-[#334155]">
                              Gợi ý (tùy chọn)
                            </label>
                            <input
                              type="text"
                              value={ex.hint || ''}
                              onChange={(e) => updateExercise(idx, { hint: e.target.value })}
                              className="mt-1 w-full px-3 py-2 text-xs bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                            />
                          </div>
                        </div>
                      )}

                      {ex.type === 'order' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-[#334155]">
                              Các cụm từ xáo trộn (ngăn cách bằng dấu | )
                            </label>
                            <input
                              type="text"
                              value={(ex.words || []).join(' | ')}
                              onChange={(e) =>
                                updateExercise(idx, {
                                  words: e.target.value
                                    .split('|')
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                })
                              }
                              placeholder="always | We | listen | to our teacher."
                              className="mt-1 w-full px-3 py-2 text-xs bg-white border border-[#BFDBFE] rounded-xl font-mono focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-[#334155]">
                              Câu đúng hoàn chỉnh
                            </label>
                            <input
                              type="text"
                              value={ex.correctAnswer}
                              onChange={(e) => updateExercise(idx, { correctAnswer: e.target.value })}
                              className="mt-1 w-full px-3 py-2 text-xs bg-white border border-[#BFDBFE] rounded-xl font-semibold focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                            />
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block text-[11px] font-bold text-[#334155]">
                          Giải thích đáp án bằng tiếng Việt
                        </label>
                        <input
                          type="text"
                          value={ex.explanation}
                          onChange={(e) => updateExercise(idx, { explanation: e.target.value })}
                          className="mt-1 w-full px-3 py-2 text-xs bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {formError && (
              <p role="alert" className="text-xs font-semibold text-rose-600">
                {formError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#EFF6FF]">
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
                {saving ? 'Đang lưu...' : editingId ? 'Lưu cập nhật chủ điểm' : 'Lưu & Xuất bản'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
