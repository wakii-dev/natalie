import { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  BookCheck,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  FileText,
  GraduationCap,
  Layers,
  LayoutGrid,
  Lock,
  LogOut,
  Pencil,
  Plus,
  Printer,
  Settings,
  ShieldCheck,
  Trash2,
  Users,
  Wrench,
} from 'lucide-react';
import { VocabDeck, VocabItem } from '../data/flyersDecks';
import { copyToClipboard } from '../utils/clipboard';
import {
  buildAssignmentUrl,
  buildDeckUrl,
  buildJoinClassUrl,
  isPreviewDevHost,
} from '../utils/deckCodec';
import {
  AssignmentMode,
  AssignmentSubmission,
  BOOTSTRAP_TEACHER_EMAILS,
  ClassLesson,
  ClassWorksheet,
  Classroom,
  TeacherAssignment,
  TeacherMember,
  UserRole,
  addTeacherMember,
  loadAssignmentSubmissions,
  loadClassLessons,
  loadTeacherClasses,
  loadTeacherMembers,
  removeTeacherMember,
} from '../utils/firestoreSync';
import { TeacherClassesPanel } from './TeacherClassesPanel';
import { TeacherCurriculumFlowPanel } from './TeacherCurriculumFlowPanel';
import { TeacherGrammarPanel } from './TeacherGrammarPanel';
import { LessonPanelAction, TeacherLessonsPanel } from './TeacherLessonsPanel';
import { TeacherWorksheetsPanel, WorksheetPanelAction } from './TeacherWorksheetsPanel';
import { GoogleClassroomHub } from './GoogleClassroomHub';
import { GoogleSignInButton } from './GoogleSignInButton';
import { TeacherStudioLabPanel } from './TeacherStudioLabPanel';

type AdminTab =
  | 'overview'
  | 'classes'
  | 'classroom'
  | 'lessons'
  | 'grammar'
  | 'worksheets'
  | 'assignments'
  | 'studio_lab'
  | 'roles'
  | 'settings';

interface AdminPageProps {
  builtInDecks: VocabDeck[];
  assignments: TeacherAssignment[];
  user: User | null;
  role: UserRole;
  authReady: boolean;
  authLoading: boolean;
  authError?: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onSaveAssignment: (payload: {
    id: string;
    classId: string;
    className: string;
    lessonId?: string;
    title: string;
    subtitle: string;
    recommendedMode: AssignmentMode;
    dueDate: string;
    status: 'open' | 'closed';
    items: VocabItem[];
  }) => Promise<void>;
  onDeleteAssignment: (assignment: TeacherAssignment) => Promise<void>;
  onRefreshTeacherData: (classesOverride?: Classroom[]) => Promise<void>;
  onOpenDeck?: (deck: VocabDeck) => void;
  onOpenAssignment: (assignment: TeacherAssignment) => void;
  onOpenLesson: (lesson: ClassLesson) => void;
  onOpenWorksheet: (worksheet: ClassWorksheet) => void;
  onOpenReview?: (
    tab?: 'full' | 'part1' | 'part2' | 'boards',
    classLevel?: 'A' | 'B',
    classId?: string
  ) => void;
  onOpenGrammar?: (topicId?: string, classId?: string) => void;
  onGrammarChanged?: (classId?: string) => void;
  onGoHome: () => void;
  classroomEnabled?: boolean;
  onToggleClassroomEnabled?: (enabled: boolean) => Promise<void>;
}

const SAMPLE_PAIRS = `Phòng khách | living room | n | /ˈlɪvɪŋ ruːm/ | My family watches TV in the living room. | Gia đình tôi xem TV trong phòng khách.
Ban công | balcony
Tủ lạnh | fridge`;

const MODE_LABELS: Record<AssignmentMode, string> = {
  typing: 'Gõ từ',
  dictation: 'Nghe chính tả',
  choice: 'Trắc nghiệm',
  flashcards: 'Thẻ ghi nhớ',
};

const TAB_META: Record<AdminTab, { label: string; title: string; subtitle: string }> = {
  overview: {
    label: 'Lộ trình Giảng dạy',
    title: 'Lộ trình Giảng dạy & Quản lý Lesson',
    subtitle: 'Điều phối lớp học, giáo án buổi học, worksheet và bài tập từ vựng theo chuẩn Trung tâm.',
  },
  classes: {
    label: 'Lớp học & Học viên',
    title: 'Quản lý Lớp học & Sĩ số Học viên',
    subtitle: 'Mở lớp mới, cấp mã mời học viên và theo dõi trạng thái ghi danh từng lớp.',
  },
  classroom: {
    label: 'Google Classroom',
    title: 'Đồng bộ & Quản lý Google Classroom',
    subtitle: 'Quản lý lớp Google Classroom, giao bài tập từ vựng kèm link luyện tập, đăng thông báo và chấm bài.',
  },
  lessons: {
    label: 'Giáo án Lesson',
    title: 'Thư viện Giáo án Lesson theo lớp',
    subtitle: 'Soạn nội dung giảng dạy, phần ngữ pháp trọng tâm và danh sách từ vựng từng buổi.',
  },
  grammar: {
    label: 'Ngữ pháp Flyers',
    title: 'Quản lý Chủ điểm & Bài tập Ngữ pháp Flyers',
    subtitle: 'Tùy chỉnh công thức, bảng biến hình câu, lỗi hay sai, ẩn/mở chủ điểm và tạo nhanh Worksheet ngữ pháp.',
  },
  worksheets: {
    label: 'Phiếu Worksheet',
    title: 'Soạn & Chấm Phiếu Worksheet',
    subtitle: 'Quản lý phiếu bài tập gắn theo buổi học, xem bài nộp và gửi nhận xét cho học viên.',
  },
  assignments: {
    label: 'Bài tập Từ vựng',
    title: 'Giao & Theo dõi Bài tập Từ vựng',
    subtitle: 'Giao bài gõ từ, nghe chính tả theo từng Lesson và xem kết quả luyện tập của cả lớp.',
  },
  studio_lab: {
    label: 'Studio Lab & OCR',
    title: 'Studio Lab, OCR & Hàng đợi Self-Building',
    subtitle: 'Quét ảnh bảng lớp thành LessonKit, bóc băng audio kèm mốc thời gian và điều phối ToolGapRequest cho wakii-cc-driver.',
  },
  roles: {
    label: 'Phân quyền Trợ giảng',
    title: 'Phân quyền Giáo viên & Trợ giảng',
    subtitle: 'Cấp quyền quản lý lớp học cho giáo viên phụ trách hoặc trợ giảng trung tâm.',
  },
  settings: {
    label: 'Cài đặt',
    title: 'Cài đặt & Tích hợp hệ thống',
    subtitle: 'Bật hoặc tắt kết nối Google Classroom trên toàn Cổng Giáo viên và Cổng Học viên.',
  },
};

function parseDeckLines(
  raw: string,
  deckId: string,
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
      if (parts.length < 2 || !parts[0] || !parts[1]) {
        return acc;
      }
      const prev = existingByEn.get(parts[1].toLowerCase());
      acc.push({
        id: prev?.id || `${deckId}-${index + 1}`,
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

function serializeDeckLines(items: VocabItem[]): string {
  return items
    .map((item) => {
      const cols = [item.vi, item.en];
      if (item.pos || item.ipa || item.example || item.exampleVi) {
        cols.push(item.pos || '');
      }
      if (item.ipa || item.example || item.exampleVi) {
        cols.push(item.ipa || '');
      }
      if (item.example || item.exampleVi) {
        cols.push(item.example || '');
      }
      if (item.exampleVi) {
        cols.push(item.exampleVi);
      }
      return cols.join(' | ');
    })
    .join('\n');
}

function slugifyId(text: string): string {
  const base = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  return `${base || 'bai-tap'}-${Date.now().toString(36).slice(-4)}`;
}

export function AdminPage({
  builtInDecks,
  assignments,
  user,
  role,
  authReady,
  authLoading,
  authError,
  onSignIn,
  onSignOut,
  onSaveAssignment,
  onDeleteAssignment,
  onRefreshTeacherData,
  onOpenDeck,
  onOpenAssignment,
  onOpenLesson,
  onOpenWorksheet,
  onOpenReview,
  onOpenGrammar,
  onGrammarChanged,
  onGoHome,
  classroomEnabled = false,
  onToggleClassroomEnabled,
}: AdminPageProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [classes, setClasses] = useState<Classroom[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [flowRefreshSignal, setFlowRefreshSignal] = useState(0);

  const [lessonPanelAction, setLessonPanelAction] = useState<LessonPanelAction | null>(null);
  const [worksheetPanelAction, setWorksheetPanelAction] =
    useState<WorksheetPanelAction | null>(null);
  const [prefillClassroomAssignment, setPrefillClassroomAssignment] =
    useState<TeacherAssignment | null>(null);
  const [prefillClassroomBundle, setPrefillClassroomBundle] = useState<{
    classId: string;
    lessonId: string;
  } | null>(null);

  const [assignmentView, setAssignmentView] = useState<'list' | 'editor'>('list');
  const [assignmentClassFilter, setAssignmentClassFilter] = useState<string>('selected');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [targetClassId, setTargetClassId] = useState<string>('all');
  const [targetLessonId, setTargetLessonId] = useState<string>('');
  const [editorClassLessons, setEditorClassLessons] = useState<ClassLesson[]>([]);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [recommendedMode, setRecommendedMode] = useState<AssignmentMode>('typing');
  const [dueDate, setDueDate] = useState('');
  const [status, setStatus] = useState<'open' | 'closed'>('open');
  const [rawLines, setRawLines] = useState(SAMPLE_PAIRS);
  const [sourceVocabItems, setSourceVocabItems] = useState<VocabItem[]>([]);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyFailedId, setCopyFailedId] = useState<string | null>(null);
  const [expandedLinkItem, setExpandedLinkItem] = useState<{ id: string; url: string } | null>(null);
  const [lastSavedAssignment, setLastSavedAssignment] = useState<{
    id: string;
    classId: string;
    title: string;
  } | null>(null);

  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);

  const [coTeachers, setCoTeachers] = useState<TeacherMember[]>([]);
  const [coTeacherUid, setCoTeacherUid] = useState('');
  const [coTeacherName, setCoTeacherName] = useState('');
  const [roleFeedback, setRoleFeedback] = useState<string | null>(null);
  const [roleBusy, setRoleBusy] = useState(false);
  const [togglingClassroom, setTogglingClassroom] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);

  const activeClass = classes.find((c) => c.id === selectedClassId) || classes[0] || null;

  const refreshClasses = async () => {
    try {
      const list = await loadTeacherClasses();
      setClasses(list);
      setSelectedClassId((prev) => {
        if (prev && list.some((c) => c.id === prev)) return prev;
        return list[0]?.id || '';
      });
      setFlowRefreshSignal((n) => n + 1);
      await onRefreshTeacherData(list);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (user && role === 'teacher') {
      void loadTeacherClasses()
        .then((list) => {
          setClasses(list);
          setSelectedClassId((prev) =>
            prev && list.some((c) => c.id === prev) ? prev : list[0]?.id || ''
          );
        })
        .catch((err) => console.error(err));
    }
  }, [user, role]);

  useEffect(() => {
    if (user && role === 'teacher' && activeTab === 'roles') {
      void loadTeacherMembers()
        .then(setCoTeachers)
        .catch((err) => console.error(err));
    }
  }, [user, role, activeTab]);

  useEffect(() => {
    if (!classroomEnabled && activeTab === 'classroom') {
      setActiveTab('overview');
    }
  }, [classroomEnabled, activeTab]);

  useEffect(() => {
    if (
      user &&
      role === 'teacher' &&
      activeTab === 'assignments' &&
      assignmentView === 'editor' &&
      targetClassId &&
      targetClassId !== 'all'
    ) {
      void loadClassLessons(targetClassId, true)
        .then(setEditorClassLessons)
        .catch(() => setEditorClassLessons([]));
    } else {
      setEditorClassLessons([]);
    }
  }, [user, role, activeTab, assignmentView, targetClassId]);

  const previewItems = useMemo(
    () => parseDeckLines(rawLines, editingId || 'preview', sourceVocabItems),
    [rawLines, editingId, sourceVocabItems]
  );

  const selectedAssignment = useMemo(
    () => assignments.find((a) => a.id === selectedAssignmentId) || null,
    [assignments, selectedAssignmentId]
  );

  const filteredAssignments = useMemo(() => {
    if (assignmentClassFilter === 'all-filter') return assignments;
    if (assignmentClassFilter === 'general') {
      return assignments.filter((a) => !a.classId || a.classId === 'all');
    }
    if (assignmentClassFilter === 'selected') {
      if (!selectedClassId) return assignments;
      return assignments.filter((a) => a.classId === selectedClassId);
    }
    return assignments.filter((a) => a.classId === assignmentClassFilter);
  }, [assignments, assignmentClassFilter, selectedClassId]);

  const copyText = async (text: string, id: string, alwaysReveal = false) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopyFailedId((prev) => (prev === id ? null : prev));
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
      if (alwaysReveal) {
        setExpandedLinkItem({ id, url: text });
      }
      return;
    }

    setCopiedId((prev) => (prev === id ? null : prev));
    setCopyFailedId(id);
    setExpandedLinkItem({ id, url: text });
    window.setTimeout(() => {
      setCopyFailedId((prev) => (prev === id ? null : prev));
    }, 3500);
  };

  const startNewAssignment = () => {
    setEditingId(null);
    setTargetClassId(selectedClassId || 'all');
    setTargetLessonId('');
    setTitle('');
    setSubtitle('');
    setRecommendedMode('typing');
    setDueDate('');
    setStatus('open');
    setSourceVocabItems([]);
    setRawLines(SAMPLE_PAIRS);
    setFormError('');
    setActiveTab('assignments');
    setAssignmentView('editor');
  };

  const startAssignmentFromLesson = (lesson?: ClassLesson) => {
    setEditingId(null);
    setTargetClassId(lesson?.classId || selectedClassId || 'all');
    setTargetLessonId(lesson?.id || '');
    setTitle(
      lesson
        ? `Luyện từ vựng · ${lesson.unitLabel ? `${lesson.unitLabel} — ` : ''}${lesson.title}`
        : ''
    );
    setSubtitle(
      lesson
        ? `Ôn tập từ vựng trọng tâm của buổi học ${lesson.unitLabel || lesson.title}`
        : ''
    );
    setRecommendedMode('typing');
    setDueDate('');
    setStatus('open');
    setSourceVocabItems(lesson && lesson.vocabItems.length > 0 ? lesson.vocabItems : []);
    setRawLines(
      lesson && lesson.vocabItems.length > 0
        ? serializeDeckLines(lesson.vocabItems)
        : SAMPLE_PAIRS
    );
    setFormError('');
    setActiveTab('assignments');
    setAssignmentView('editor');
  };

  const startEditAssignment = (assignment: TeacherAssignment) => {
    setEditingId(assignment.id);
    setTargetClassId(assignment.classId || 'all');
    setTargetLessonId(assignment.lessonId || '');
    setTitle(assignment.title);
    setSubtitle(assignment.subtitle);
    setRecommendedMode(assignment.recommendedMode);
    setDueDate(assignment.dueDate);
    setStatus(assignment.status);
    setSourceVocabItems(assignment.items);
    setRawLines(serializeDeckLines(assignment.items));
    setFormError('');
    setActiveTab('assignments');
    setAssignmentView('editor');
  };

  const cloneBuiltInToAssignment = (deck: VocabDeck) => {
    setEditingId(null);
    setTargetClassId(selectedClassId || 'all');
    setTargetLessonId('');
    setTitle(`Bài tập: ${deck.title}`);
    setSubtitle(deck.subtitle);
    setRecommendedMode('typing');
    setDueDate('');
    setStatus('open');
    setSourceVocabItems(deck.items);
    setRawLines(serializeDeckLines(deck.items));
    setFormError('');
    setActiveTab('assignments');
    setAssignmentView('editor');
  };

  const handleInspectSubmissions = async (assignment: TeacherAssignment) => {
    setSelectedAssignmentId(assignment.id);
    setSubmissionsLoading(true);
    try {
      const list = await loadAssignmentSubmissions(assignment.id, assignment.classId);
      setSubmissions(list);
    } catch (err) {
      console.error(err);
      setSubmissions([]);
    } finally {
      setSubmissionsLoading(false);
    }
  };

  const handleToggleStatus = async (assignment: TeacherAssignment) => {
    try {
      await onSaveAssignment({
        id: assignment.id,
        classId: assignment.classId || 'all',
        className: assignment.className || 'Tất cả học sinh',
        lessonId: assignment.lessonId || '',
        title: assignment.title,
        subtitle: assignment.subtitle,
        recommendedMode: assignment.recommendedMode,
        dueDate: assignment.dueDate,
        status: assignment.status === 'open' ? 'closed' : 'open',
        items: assignment.items,
      });
      setFlowRefreshSignal((n) => n + 1);
    } catch (err) {
      console.error(err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Vui lòng nhập tên bài tập.');
      return;
    }

    const assignmentId = editingId || slugifyId(cleanTitle);
    const items = parseDeckLines(rawLines, assignmentId, sourceVocabItems);

    if (items.length === 0) {
      setFormError('Cần ít nhất 1 cặp từ đúng định dạng: Nghĩa tiếng Việt | English');
      return;
    }

    const matchedClass = classes.find((c) => c.id === targetClassId);
    const className =
      targetClassId === 'all' ? 'Tất cả học sinh' : matchedClass?.name || 'Lớp học';

    setSaving(true);
    setFormError('');
    try {
      await onSaveAssignment({
        id: assignmentId,
        classId: targetClassId,
        className,
        lessonId: targetClassId === 'all' ? '' : targetLessonId,
        title: cleanTitle,
        subtitle: subtitle.trim() || `Bài tập từ vựng · ${items.length} từ`,
        recommendedMode,
        dueDate: dueDate.trim(),
        status,
        items,
      });
      setLastSavedAssignment({
        id: assignmentId,
        classId: targetClassId,
        title: cleanTitle,
      });
      setFlowRefreshSignal((n) => n + 1);
      setAssignmentView('list');
    } catch (err) {
      console.error(err);
      setFormError('Không thể lưu bài tập lên hệ thống. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddCoTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setRoleBusy(true);
    setRoleFeedback(null);
    try {
      await addTeacherMember(user, coTeacherUid, coTeacherName);
      setCoTeacherUid('');
      setCoTeacherName('');
      const updated = await loadTeacherMembers();
      setCoTeachers(updated);
      setRoleFeedback('Đã cấp quyền Cô giáo thành công.');
    } catch (err) {
      setRoleFeedback(
        err instanceof Error ? err.message : 'Không thể cấp quyền. Vui lòng kiểm tra lại UID.'
      );
    } finally {
      setRoleBusy(false);
    }
  };

  const handleRemoveCoTeacher = async (uid: string) => {
    setRoleBusy(true);
    setRoleFeedback(null);
    try {
      await removeTeacherMember(uid);
      const updated = await loadTeacherMembers();
      setCoTeachers(updated);
      setRoleFeedback('Đã thu hồi quyền Cô giáo.');
    } catch {
      setRoleFeedback('Không thể thu hồi quyền lúc này.');
    } finally {
      setRoleBusy(false);
    }
  };

  const handleJumpCreateWorksheetForLesson = (lesson?: ClassLesson) => {
    if (lesson && lesson.classId !== selectedClassId) {
      setSelectedClassId(lesson.classId);
    }
    setWorksheetPanelAction({
      type: 'create',
      lessonId: lesson?.id,
      defaultTitle: lesson
        ? `Worksheet · ${lesson.unitLabel ? `${lesson.unitLabel} — ` : ''}${lesson.title}`
        : '',
    });
    setActiveTab('worksheets');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#182945] atelier-paper-dots flex items-center justify-center p-4">
        <div className="bg-white border-2 border-[#BFDBFE] rounded-3xl shadow-sm px-6 py-5 text-sm font-medium text-[#5A6577]">
          Đang kiểm tra quyền tài khoản...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#182945] atelier-paper-dots">
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-xs border-b border-[#DCE7F5]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-8">
            <span className="font-display text-lg font-extrabold tracking-tight text-[#0F2744] whitespace-nowrap shrink-0">
              Cổng Quản lý Giáo viên · Prepare 3
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href="/studio"
                className="px-3.5 py-2 text-xs sm:text-sm font-bold text-[#3730A3] bg-[#EEF2FF] hover:bg-[#E0E7FF] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                Mở Studio 3D
              </a>
              <button
                type="button"
                onClick={onGoHome}
                className="px-3.5 py-2 text-xs sm:text-sm font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                Về Cổng Học viên
              </button>
            </div>
          </div>
        </header>
        <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-12">
          <div className="max-w-lg mx-auto bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-8 text-center">
            <Lock className="w-9 h-9 text-[#0284C7] mx-auto" />
            <h1 className="mt-3 font-display text-xl font-extrabold text-[#0F2744]">
              Đăng nhập tài khoản Giáo viên
            </h1>
            <p className="mt-2 text-sm text-[#5A6577] leading-relaxed">
              Vui lòng đăng nhập bằng tài khoản Google của giáo viên hoặc trợ giảng trung tâm để quản lý lớp học, giáo án Lesson, phiếu Worksheet và chấm bài.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <GoogleSignInButton
                onClick={onSignIn}
                disabled={authLoading}
                label={authLoading ? 'Đang kết nối...' : 'Sign in with Google'}
              />
              <button
                type="button"
                onClick={onGoHome}
                className="px-4 py-2.5 text-sm font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors"
              >
                Về Cổng Học viên
              </button>
            </div>
            {authError && (
              <p className="mt-4 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                {authError}
              </p>
            )}
          </div>
        </main>
      </div>
    );
  }

  if (role !== 'teacher') {
    return (
      <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#182945] atelier-paper-dots">
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-xs border-b border-[#DCE7F5]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-8">
            <span className="font-display text-lg font-extrabold tracking-tight text-[#0F2744] whitespace-nowrap shrink-0">
              Prepare 3 · Trung tâm Anh ngữ
            </span>
            <button
              type="button"
              onClick={onGoHome}
              className="px-3.5 py-2 text-xs sm:text-sm font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              Về Cổng Học viên
            </button>
          </div>
        </header>
        <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-12">
          <div className="max-w-lg mx-auto bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-8 text-center">
            <ShieldCheck className="w-9 h-9 text-[#0284C7] mx-auto" />
            <h1 className="mt-3 font-display text-xl font-extrabold text-[#0F2744]">
              Khu vực dành riêng cho Giáo viên
            </h1>
            <p className="mt-2 text-sm text-[#5A6577] leading-relaxed">
              Tài khoản <span className="font-bold text-[#0F2744]">{user.email}</span> hiện có quyền <span className="font-bold text-[#0F2744]">Học viên</span>. Chỉ tài khoản Giáo viên trung tâm mới có quyền truy cập hệ thống quản lý lớp và giáo án.
            </p>
            <div className="mt-4 bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl p-3.5 text-left">
              <p className="text-xs text-[#64748B]">
                Mã UID của bạn (gửi cho giáo viên quản lý để thêm vào lớp hoặc cấp quyền trợ giảng):
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <code className="text-xs font-mono text-[#0F2744] truncate">{user.uid}</code>
                <button
                  type="button"
                  onClick={() => copyText(user.uid, 'my-uid')}
                  className="px-2.5 py-1 text-xs font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-lg shrink-0 transition-colors"
                >
                  {copiedId === 'my-uid' ? 'Đã chép' : 'Chép UID'}
                </button>
              </div>
            </div>
            <div className="mt-6">
              <button
                type="button"
                onClick={onGoHome}
                className="px-5 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all"
              >
                Về trang học của học viên
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutGrid }> = [
    { id: 'overview', label: 'Lộ trình Giảng dạy', icon: LayoutGrid },
    { id: 'classes', label: 'Lớp học & Học viên', icon: Users },
    ...(classroomEnabled
      ? [{ id: 'classroom' as const, label: 'Google Classroom', icon: GraduationCap }]
      : []),
    { id: 'lessons', label: 'Giáo án Lesson', icon: BookOpen },
    { id: 'grammar', label: 'Ngữ pháp Flyers', icon: BookCheck },
    { id: 'worksheets', label: 'Phiếu Worksheet', icon: FileText },
    { id: 'assignments', label: 'Bài tập Từ vựng', icon: Layers },
    { id: 'studio_lab', label: 'Studio Lab & OCR', icon: Wrench },
    { id: 'roles', label: 'Phân quyền Trợ giảng', icon: ShieldCheck },
    { id: 'settings', label: 'Cài đặt', icon: Settings },
  ];

  const handleSelectTab = (tab: AdminTab) => {
    setActiveTab(tab);
    if (tab === 'assignments') {
      setAssignmentView('list');
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#182945] atelier-paper-dots">
      {/* Desktop Left Sidebar — Strictly English Center / Teacher Portal */}
      <aside className="hidden lg:flex lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:w-64 xl:w-[272px] shrink-0 bg-white/95 border-r border-[#DCE7F5] flex-col justify-between z-20">
        <div className="p-5 space-y-6">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0284C7]">
              Trung tâm Anh ngữ
            </p>
            <p className="mt-0.5 font-display text-lg font-extrabold tracking-tight text-[#0F2744]">
              Cổng Quản lý Giáo viên
            </p>
          </div>

          {/* Active Class Switcher in Sidebar */}
          <div className="bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="sidebar-class-select"
                className="text-[11px] font-bold text-[#64748B]"
              >
                Lớp đang giảng dạy
              </label>
              {activeClass && (
                <span className="font-mono text-[11px] font-bold text-[#0284C7]">
                  {activeClass.joinCode}
                </span>
              )}
            </div>

            {classes.length === 0 ? (
              <button
                type="button"
                onClick={() => handleSelectTab('classes')}
                className="w-full px-3 py-2 text-xs font-bold text-[#0369A1] bg-white border border-[#BFDBFE] hover:border-[#0EA5E9] rounded-xl transition-colors text-left"
              >
                + Mở lớp học đầu tiên
              </button>
            ) : (
              <>
                <select
                  id="sidebar-class-select"
                  value={activeClass?.id || ''}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-bold text-[#0F2744] bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] outline-none"
                >
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
                {activeClass && (
                  <button
                    type="button"
                    onClick={() =>
                      copyText(buildJoinClassUrl(activeClass.joinCode, true), 'sidebar-invite')
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap"
                  >
                    {copiedId === 'sidebar-invite' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#059669]" />
                        <span>Đã chép link mời lớp</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Chép link mời học viên</span>
                      </>
                    )}
                  </button>
                )}
              </>
            )}
          </div>

          <a
            href="/studio"
            className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-[#0F2744] to-[#1D4ED8] hover:from-[#1E3A5F] hover:to-[#2563EB] rounded-xl transition-colors whitespace-nowrap shadow-xs"
          >
            <span>Mở Studio 3D</span>
            <ExternalLink className="w-4 h-4 shrink-0" />
          </a>

          <nav aria-label="Điều hướng giáo viên" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm rounded-xl transition-all whitespace-nowrap text-left ${
                    isActive
                      ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white font-bold shadow-xs'
                      : 'text-[#334155] font-semibold hover:bg-[#EFF6FF] hover:text-[#0369A1]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {onOpenReview && (
            <div className="pt-3 border-t border-[#DCE7F5] space-y-1.5">
              <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Học liệu {activeClass ? activeClass.name : 'Part 1–2'}
              </p>
              <button
                type="button"
                onClick={() => onOpenReview('full', undefined, activeClass?.id)}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-semibold text-[#334155] hover:bg-[#EFF6FF] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap text-left"
              >
                <Printer className="w-4 h-4 shrink-0 text-[#0284C7]" />
                <span>Phiếu Part 1–2 &amp; In A4</span>
              </button>
            </div>
          )}
        </div>

        {/* Teacher Account Footer */}
        <div className="p-4 border-t border-[#DCE7F5] space-y-3">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-[#0F2744] truncate">
              {user.displayName || 'Giáo viên'}
            </p>
            <p className="text-[11px] text-[#64748B] truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Header & Scrollable Nav */}
        <header className="lg:hidden sticky top-0 z-30 bg-white/90 backdrop-blur-xs border-b border-[#DCE7F5]">
          <div className="px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#0284C7]">
                Trung tâm Anh ngữ · Giáo viên
              </p>
              <p className="font-display text-sm font-extrabold text-[#0F2744] truncate">
                {activeClass ? activeClass.name : 'Cổng Quản lý Giáo viên'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href="/studio"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#0F2744] hover:bg-[#1E3A5F] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <span>Studio 3D</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đăng xuất</span>
              </button>
            </div>
          </div>

          <nav
            aria-label="Điều hướng giáo viên trên di động"
            className="border-t border-[#DBEAFE] px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                      : 'bg-[#EFF6FF] text-[#334155] hover:text-[#0369A1]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </header>

        {/* Desktop Contextual Header Bar */}
        <header className="hidden lg:flex sticky top-0 z-30 bg-white/90 backdrop-blur-xs border-b border-[#DCE7F5] px-8 py-4 items-center justify-between gap-6">
          <div className="min-w-0">
            <h2 className="font-display text-base font-extrabold text-[#0F2744] truncate">
              {TAB_META[activeTab].title}
            </h2>
            <p className="text-xs text-[#5A6577] truncate">{TAB_META[activeTab].subtitle}</p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {onOpenReview && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenReview('full', undefined, activeClass?.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Phiếu Part 1–2 &amp; In A4</span>
                </button>
              </div>
            )}
            <div className="text-right">
              <p className="text-xs font-bold text-[#0F2744]">
                {user.displayName || 'Giáo viên'}
              </p>
              <p className="text-[11px] text-[#64748B]">Quản lý giảng dạy</p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
          {activeTab === 'overview' && (
            <TeacherCurriculumFlowPanel
              user={user}
              classes={classes}
              selectedClassId={selectedClassId}
              assignments={assignments}
              refreshSignal={flowRefreshSignal}
              onSelectClass={setSelectedClassId}
              onRefreshTeacherData={async (classesOverride) => {
                if (classesOverride) {
                  setClasses(classesOverride);
                  await onRefreshTeacherData(classesOverride);
                } else {
                  await refreshClasses();
                }
              }}
              onGoToClasses={() => setActiveTab('classes')}
              onCreateLesson={() => {
                setLessonPanelAction({ type: 'create' });
                setActiveTab('lessons');
              }}
              onEditLesson={(lesson) => {
                setSelectedClassId(lesson.classId);
                setLessonPanelAction({ type: 'edit', lessonId: lesson.id });
                setActiveTab('lessons');
              }}
              onPreviewLesson={onOpenLesson}
              onCreateWorksheetForLesson={handleJumpCreateWorksheetForLesson}
              onReviewWorksheet={(ws) => {
                setSelectedClassId(ws.classId);
                setWorksheetPanelAction({ type: 'review', worksheetId: ws.id });
                setActiveTab('worksheets');
              }}
              onEditWorksheet={(ws) => {
                setSelectedClassId(ws.classId);
                setWorksheetPanelAction({ type: 'edit', worksheetId: ws.id });
                setActiveTab('worksheets');
              }}
              onCreateAssignmentForLesson={startAssignmentFromLesson}
              onInspectAssignment={(asg) => {
                setAssignmentClassFilter(asg.classId || 'selected');
                setActiveTab('assignments');
                setAssignmentView('list');
                void handleInspectSubmissions(asg);
              }}
              onEditAssignment={startEditAssignment}
              onOpenReview={onOpenReview}
              onGoToGrammar={() => setActiveTab('grammar')}
              classroomEnabled={classroomEnabled}
              onPushLessonToClassroom={
                classroomEnabled
                  ? (lesson) => {
                      setSelectedClassId(lesson.classId);
                      setPrefillClassroomBundle({ classId: lesson.classId, lessonId: lesson.id });
                      setActiveTab('classroom');
                    }
                  : undefined
              }
            />
          )}

          {activeTab === 'classes' && (
            <TeacherClassesPanel
              user={user}
              classes={classes}
              selectedClassId={selectedClassId}
              onSelectClass={setSelectedClassId}
              onRefreshClasses={refreshClasses}
              classroomEnabled={classroomEnabled}
              onJumpToTab={(tab) => {
                if (tab === 'assignments') {
                  setAssignmentClassFilter('selected');
                  setAssignmentView('list');
                }
                setActiveTab(tab);
              }}
            />
          )}

          {activeTab === 'classroom' && classroomEnabled && (
            <GoogleClassroomHub
              variant="teacher"
              user={user}
              builtInDecks={builtInDecks}
              appAssignments={assignments}
              appClasses={classes}
              selectedAppClassId={selectedClassId}
              onRefreshAppClasses={refreshClasses}
              prefillAssignment={prefillClassroomAssignment}
              onConsumePrefillAssignment={() => setPrefillClassroomAssignment(null)}
              prefillLessonBundle={prefillClassroomBundle}
              onConsumePrefillLessonBundle={() => setPrefillClassroomBundle(null)}
            />
          )}

          {activeTab === 'lessons' && (
            <TeacherLessonsPanel
              user={user}
              classes={classes}
              selectedClassId={selectedClassId}
              initialAction={lessonPanelAction}
              onConsumeInitialAction={() => setLessonPanelAction(null)}
              onSelectClass={setSelectedClassId}
              onOpenLesson={onOpenLesson}
              onCreateWorksheetForLesson={handleJumpCreateWorksheetForLesson}
              onCreateAssignmentForLesson={startAssignmentFromLesson}
              onGoToGrammar={() => setActiveTab('grammar')}
              onLessonsChanged={() => setFlowRefreshSignal((n) => n + 1)}
              classroomEnabled={classroomEnabled}
              onGoToClasses={() => setActiveTab('classes')}
            />
          )}

          {activeTab === 'grammar' && (
            <TeacherGrammarPanel
              user={user}
              classes={classes}
              selectedClassId={selectedClassId}
              onSelectClass={setSelectedClassId}
              onOpenGrammar={onOpenGrammar}
              onGrammarChanged={() => {
                setFlowRefreshSignal((n) => n + 1);
                onGrammarChanged?.(selectedClassId || activeClass?.id);
              }}
              onWorksheetCreatedFromGrammar={(wsId) => {
                setFlowRefreshSignal((n) => n + 1);
                setWorksheetPanelAction({ type: 'edit', worksheetId: wsId });
                setActiveTab('worksheets');
              }}
              onGoToClasses={() => setActiveTab('classes')}
            />
          )}

          {activeTab === 'worksheets' && (
            <TeacherWorksheetsPanel
              user={user}
              classes={classes}
              selectedClassId={selectedClassId}
              initialAction={worksheetPanelAction}
              onConsumeInitialAction={() => setWorksheetPanelAction(null)}
              onWorksheetsChanged={() => setFlowRefreshSignal((n) => n + 1)}
              onSelectClass={setSelectedClassId}
              onOpenWorksheet={onOpenWorksheet}
              onGoToClasses={() => setActiveTab('classes')}
            />
          )}

          {activeTab === 'assignments' && lastSavedAssignment && (
            <div
              role="status"
              className="bg-[#ECFDF5] border border-[#6EE7B7] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="text-sm text-[#065F46]">
                <p className="font-bold">
                  Đã lưu bài tập "{lastSavedAssignment.title}" và đồng bộ cho lớp
                </p>
                <p className="mt-1 font-mono text-xs text-[#047857] break-all">
                  {buildAssignmentUrl(lastSavedAssignment.id, true, lastSavedAssignment.classId)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        buildAssignmentUrl(lastSavedAssignment.id, true, lastSavedAssignment.classId),
                        lastSavedAssignment.id
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#065F46] bg-white border border-[#6EE7B7] rounded-xl hover:bg-[#D1FAE5] transition-colors whitespace-nowrap"
                  >
                    {copiedId === lastSavedAssignment.id ? (
                      <>
                        <Check className="w-4 h-4" />
                        Đã sao chép
                      </>
                    ) : copyFailedId === lastSavedAssignment.id ? (
                      <>
                        <Copy className="w-4 h-4" />
                        Chọn link ở trên để chép
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        Chép link giao bài
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

          {activeTab === 'assignments' && assignmentView === 'list' && (
            <div className="space-y-6">
              <section className="bg-white border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-6 sm:p-8">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h1 className="font-display text-xl font-extrabold text-[#0F2744]">
                      Bài tập từ vựng giao theo lớp
                    </h1>
                    <p className="mt-1 text-sm text-[#5A6577]">
                      Bài tập giao cho lớp nào thì chỉ học viên thuộc lớp đó nhìn thấy và nộp kết quả về cho giáo viên.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <select
                      aria-label="Lọc bài tập theo lớp"
                      value={assignmentClassFilter}
                      onChange={(e) => setAssignmentClassFilter(e.target.value)}
                      className="px-3.5 py-2 text-xs sm:text-sm font-bold text-[#0F2744] bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] outline-none"
                    >
                      <option value="all-filter">Tất cả bài tập ({assignments.length})</option>
                      {selectedClassId && (
                        <option value="selected">
                          Lớp đang chọn ({classes.find((c) => c.id === selectedClassId)?.name || 'Lớp'})
                        </option>
                      )}
                      <option value="general">Giao chung toàn hệ thống</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          Lớp: {c.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={startNewAssignment}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Giao bài từ vựng mới</span>
                    </button>
                  </div>
                </div>

                {filteredAssignments.length === 0 ? (
                  <div className="mt-6 border-2 border-dashed border-[#BFDBFE] bg-[#F8FBFF] rounded-2xl p-8 text-center">
                    <p className="font-display text-sm font-bold text-[#0F2744]">
                      Chưa có bài tập từ vựng nào trong bộ lọc này
                    </p>
                    <p className="mt-1 text-xs text-[#5A6577]">
                      Bấm "Giao bài từ vựng mới", hoặc vào tab Lộ trình Giảng dạy để chuyển từ vựng của một Lesson thành bài tập.
                    </p>
                    <button
                      type="button"
                      onClick={startNewAssignment}
                      className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all"
                    >
                      <Plus className="w-4 h-4" />
                      Tạo bài tập đầu tiên
                    </button>
                  </div>
                ) : (
                  <div className="mt-6 overflow-x-auto border border-[#DCE7F5] rounded-2xl">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#EFF6FF] border-b border-[#DCE7F5] text-xs font-bold text-[#334155]">
                          <th className="py-3 px-4">Tên bài tập & Lớp</th>
                          <th className="py-3 px-4">Chế độ & Trạng thái</th>
                          <th className="py-3 px-4">Số từ</th>
                          <th className="py-3 px-4 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFF6FF] text-sm">
                        {filteredAssignments.map((assignment) => {
                          const shareUrl = buildAssignmentUrl(
                            assignment.id,
                            true,
                            assignment.classId
                          );
                          const showPreviewHint = isPreviewDevHost();
                          const isCopied = copiedId === assignment.id;
                          const isCopyFailed = copyFailedId === assignment.id;
                          const isExpanded = expandedLinkItem?.id === assignment.id;
                          const isSelected = selectedAssignmentId === assignment.id;

                          return (
                            <tr
                              key={`${assignment.classId}-${assignment.id}`}
                              className="hover:bg-[#F8FBFF] transition-colors"
                            >
                              <td className="py-4 px-4 align-top">
                                <div className="text-xs font-bold text-[#0284C7]">
                                  {assignment.classId === 'all'
                                    ? 'Mở chung tất cả học viên'
                                    : assignment.className}
                                  {assignment.lessonId ? ' · Đã gắn Lesson' : ''}
                                </div>
                                <div className="mt-0.5 font-display font-extrabold text-[#0F2744]">
                                  {assignment.title}
                                </div>
                                <div className="mt-0.5 text-xs text-[#64748B]">
                                  {assignment.subtitle}
                                  {assignment.dueDate ? ` · Hạn: ${assignment.dueDate}` : ''}
                                </div>
                                {isExpanded && (
                                  <div className="mt-2.5 p-2.5 bg-[#F8FBFF] border border-[#DCE7F5] rounded-xl space-y-1.5 max-w-md">
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="text"
                                        readOnly
                                        value={shareUrl}
                                        aria-label={`Link bài ${assignment.title}`}
                                        onFocus={(e) => e.target.select()}
                                        onClick={(e) => e.currentTarget.select()}
                                        className="flex-1 min-w-0 px-2.5 py-1 text-[11px] font-mono bg-white border border-[#BFDBFE] rounded-lg select-all outline-none focus:border-[#0EA5E9]"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => onOpenAssignment(assignment)}
                                        className="px-2.5 py-1 text-[11px] font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-lg whitespace-nowrap"
                                      >
                                        Mở bài
                                      </button>
                                    </div>
                                    {showPreviewHint && (
                                      <p className="text-[11px] text-[#64748B] leading-snug">
                                        Link công khai (<span className="font-mono">ais-pre</span>) hoạt động cho học sinh sau khi bấm <strong>Publish</strong>; bấm <strong>Mở bài</strong> để xem thử ngay tại đây.
                                      </p>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="py-4 px-4 align-top text-xs whitespace-nowrap">
                                <div className="font-semibold text-[#334155]">
                                  {MODE_LABELS[assignment.recommendedMode]}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleToggleStatus(assignment)}
                                  className={`mt-1 text-xs font-bold hover:underline ${
                                    assignment.status === 'open'
                                      ? 'text-[#059669]'
                                      : 'text-[#64748B]'
                                  }`}
                                >
                                  {assignment.status === 'open'
                                    ? 'Đang mở · Bấm để đóng'
                                    : 'Đã đóng · Bấm để mở'}
                                </button>
                              </td>
                              <td className="py-4 px-4 align-top font-mono text-xs text-[#334155] tabular-nums whitespace-nowrap">
                                {assignment.items.length} từ
                              </td>
                              <td className="py-4 px-4 align-top">
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => void handleInspectSubmissions(assignment)}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                                      isSelected
                                        ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                                        : 'bg-[#E0F2FE] text-[#0369A1] hover:bg-[#BAE6FD]'
                                    }`}
                                  >
                                    <Users className="w-3.5 h-3.5" />
                                    Kết quả lớp
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isExpanded && !isCopyFailed) {
                                        setExpandedLinkItem(null);
                                        return;
                                      }
                                      void copyText(shareUrl, assignment.id, true);
                                    }}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                                      isCopied
                                        ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#065F46]'
                                        : isCopyFailed
                                        ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                                        : 'bg-white border-[#DCE7F5] text-[#334155] hover:border-[#7DD3FC] hover:text-[#0369A1]'
                                    }`}
                                  >
                                    {isCopied ? (
                                      <>
                                        <Check className="w-3.5 h-3.5" />
                                        Đã chép
                                      </>
                                    ) : isCopyFailed ? (
                                      'Bấm Ctrl+C'
                                    ) : (
                                      <>
                                        <Copy className="w-3.5 h-3.5" />
                                        Link bài
                                      </>
                                    )}
                                  </button>

                                  {classroomEnabled && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setPrefillClassroomAssignment(assignment);
                                        setActiveTab('classroom');
                                      }}
                                      title="Đăng bài tập này lên Google Classroom"
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#065F46] bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#6EE7B7] rounded-xl transition-colors whitespace-nowrap shrink-0"
                                    >
                                      <GraduationCap className="w-3.5 h-3.5" />
                                      Classroom
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => onOpenAssignment(assignment)}
                                    title="Xem thử bài tập"
                                    className="p-1.5 text-[#64748B] hover:text-[#0369A1] hover:bg-[#EFF6FF] rounded-lg transition-colors"
                                  >
                                    <ExternalLink className="w-4 h-4" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => startEditAssignment(assignment)}
                                    title="Chỉnh sửa bài tập"
                                    className="p-1.5 text-[#64748B] hover:text-[#0369A1] hover:bg-[#EFF6FF] rounded-lg transition-colors"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      void onDeleteAssignment(assignment).then(() =>
                                        setFlowRefreshSignal((n) => n + 1)
                                      );
                                    }}
                                    title="Xóa bài tập"
                                    className="p-1.5 text-[#64748B] hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {selectedAssignment && (
                <section className="bg-white border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-6 sm:p-8">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-[#0284C7]">
                        Bảng tiến độ học viên · {selectedAssignment.className}
                      </p>
                      <h2 className="mt-0.5 font-display text-lg font-extrabold text-[#0F2744]">
                        {selectedAssignment.title}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleInspectSubmissions(selectedAssignment)}
                      className="px-3.5 py-2 text-xs font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors self-start sm:self-auto"
                    >
                      Làm mới kết quả
                    </button>
                  </div>

                  {submissionsLoading ? (
                    <p className="mt-4 text-sm text-[#64748B]">Đang tải bài làm của học viên...</p>
                  ) : submissions.length === 0 ? (
                    <p className="mt-4 text-sm text-[#64748B]">
                      Chưa có học viên nào nộp tiến độ cho bài tập này.
                    </p>
                  ) : (
                    <div className="mt-5 overflow-x-auto border border-[#DCE7F5] rounded-2xl">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-[#EFF6FF] border-b border-[#DCE7F5] text-xs font-bold text-[#334155]">
                            <th className="py-3 px-4">Học viên</th>
                            <th className="py-3 px-4">Từ đã thuộc</th>
                            <th className="py-3 px-4">Kỷ lục điểm</th>
                            <th className="py-3 px-4">Trạng thái</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFF6FF] text-sm">
                          {submissions.map((sub) => (
                            <tr key={sub.studentId} className="hover:bg-[#F8FBFF]">
                              <td className="py-3 px-4 font-bold text-[#0F2744]">
                                {sub.studentName}
                              </td>
                              <td className="py-3 px-4 font-mono text-xs text-[#334155] tabular-nums">
                                {sub.masteredCount} / {sub.totalItems}
                              </td>
                              <td className="py-3 px-4 font-mono text-xs text-[#334155] tabular-nums">
                                {sub.bestScore}
                              </td>
                              <td className="py-3 px-4 text-xs font-bold">
                                <span
                                  className={
                                    sub.completed ? 'text-[#059669]' : 'text-[#B45309]'
                                  }
                                >
                                  {sub.completed ? 'Hoàn thành' : 'Đang luyện tập'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}

              <section className="bg-white border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-6 sm:p-8">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-[#0F2744]">
                    Ngân hàng bộ từ mẫu Prepare 3 / Flyers
                  </h2>
                  <p className="mt-1 text-sm text-[#5A6577]">
                    Chọn nhanh một bộ từ mẫu để mở học thử ngay, giao thành bài tập cho lớp hoặc chép link giao bài.
                  </p>
                </div>

                <div className="mt-5 divide-y divide-[#EFF6FF] border border-[#DCE7F5] rounded-2xl overflow-hidden">
                  {builtInDecks.map((deck) => {
                    const relativeDeckUrl = buildDeckUrl(deck, false);
                    const deckUrl = buildDeckUrl(deck, true);
                    const showPreviewHint = isPreviewDevHost();
                    const isCopied = copiedId === deck.id;
                    const isCopyFailed = copyFailedId === deck.id;
                    const isExpanded = expandedLinkItem?.id === deck.id;
                    const handleOpenDeck = () => {
                      if (onOpenDeck) {
                        onOpenDeck(deck);
                      } else {
                        window.location.assign(relativeDeckUrl);
                      }
                    };

                    return (
                      <div key={deck.id} className="p-4 space-y-2.5 hover:bg-[#F8FBFF] transition-colors">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={handleOpenDeck}
                              className="text-left font-display text-sm font-extrabold text-[#0F2744] hover:text-[#0284C7] transition-colors"
                            >
                              {deck.title}
                            </button>
                            <p className="text-xs text-[#64748B] mt-0.5 truncate">
                              {deck.items.length} từ · {deck.subtitle}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={handleOpenDeck}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-xl transition-colors whitespace-nowrap"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Mở học thử
                            </button>
                            <button
                              type="button"
                              onClick={() => cloneBuiltInToAssignment(deck)}
                              className="px-3.5 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap"
                            >
                              Giao cho lớp
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (isExpanded && !isCopyFailed) {
                                  setExpandedLinkItem(null);
                                  return;
                                }
                                void copyText(deckUrl, deck.id, true);
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap ${
                                isCopied
                                  ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#065F46]'
                                  : isCopyFailed
                                  ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                                  : 'bg-white border-[#DCE7F5] text-[#334155] hover:border-[#7DD3FC] hover:text-[#0369A1]'
                              }`}
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  Đã chép
                                </>
                              ) : isCopyFailed ? (
                                'Bấm Ctrl+C để chép'
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  Chép link
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="bg-[#F8FBFF] border border-[#DCE7F5] rounded-xl p-3 space-y-2">
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                              <input
                                type="text"
                                readOnly
                                value={deckUrl}
                                aria-label={`Link bộ từ ${deck.title}`}
                                onFocus={(e) => e.target.select()}
                                onClick={(e) => e.currentTarget.select()}
                                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono text-[#0F2744] bg-white border border-[#BFDBFE] rounded-lg select-all outline-none focus:border-[#0EA5E9]"
                              />
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void copyText(deckUrl, deck.id, true)}
                                  className="px-2.5 py-1.5 text-xs font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-lg whitespace-nowrap transition-colors"
                                >
                                  {isCopied ? 'Đã chép' : 'Chép lại'}
                                </button>
                                <a
                                  href={relativeDeckUrl}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    handleOpenDeck();
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-lg whitespace-nowrap"
                                >
                                  Mở link
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              </div>
                            </div>

                            {showPreviewHint && (
                              <p className="text-[11px] text-[#64748B]">
                                Link chia sẻ dùng tên miền công khai (<span className="font-mono">ais-pre</span>) — hoạt động bên ngoài sau khi bấm <strong>Publish</strong>; bấm <strong>Mở link</strong> để xem thử ngay tại đây.
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {activeTab === 'assignments' && assignmentView === 'editor' && (
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleSubmit}
                className="lg:col-span-7 bg-white border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-6 sm:p-8 space-y-5"
              >
                <div className="flex items-center justify-between gap-4">
                  <h1 className="font-display text-xl font-extrabold text-[#0F2744]">
                    {editingId ? 'Chỉnh sửa bài tập từ vựng' : 'Soạn bài tập từ vựng mới'}
                  </h1>
                  <button
                    type="button"
                    onClick={() => setAssignmentView('list')}
                    className="text-xs font-bold text-[#0369A1] hover:underline"
                  >
                    Quay lại danh sách
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="assignment-class"
                      className="block text-sm font-bold text-[#0F2744]"
                    >
                      Giao cho lớp
                    </label>
                    <select
                      id="assignment-class"
                      value={targetClassId}
                      disabled={Boolean(editingId)}
                      onChange={(e) => {
                        setTargetClassId(e.target.value);
                        setTargetLessonId('');
                      }}
                      className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none disabled:bg-[#F1F5F9]"
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          Lớp riêng: {c.name}
                        </option>
                      ))}
                      <option value="all">Mở chung cho tất cả học viên</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="assignment-lesson"
                      className="block text-sm font-bold text-[#0F2744]"
                    >
                      Gắn với Giáo án Lesson (tùy chọn)
                    </label>
                    <select
                      id="assignment-lesson"
                      value={targetLessonId}
                      disabled={targetClassId === 'all'}
                      onChange={(e) => setTargetLessonId(e.target.value)}
                      className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none disabled:bg-[#F1F5F9]"
                    >
                      <option value="">Không gắn Lesson cụ thể</option>
                      {editorClassLessons.map((les) => (
                        <option key={les.id} value={les.id}>
                          {les.unitLabel ? `${les.unitLabel} — ` : ''}
                          {les.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {editingId && (
                  <p className="text-[11px] text-[#64748B] -mt-2">
                    Lớp nhận bài được giữ cố định sau khi tạo để bảo toàn kết quả học viên đã nộp.
                  </p>
                )}

                <div>
                  <label
                    htmlFor="assignment-title"
                    className="block text-sm font-bold text-[#0F2744]"
                  >
                    Tên bài tập
                  </label>
                  <input
                    id="assignment-title"
                    type="text"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      setFormError('');
                    }}
                    placeholder="Ví dụ: Bài tập về nhà Unit 5 · Thứ Tư"
                    className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="assignment-subtitle"
                    className="block text-sm font-bold text-[#0F2744]"
                  >
                    Hướng dẫn cho học viên (không bắt buộc)
                  </label>
                  <input
                    id="assignment-subtitle"
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="Ví dụ: Các con hoàn thành Nghe chính tả trước thứ Sáu nhé"
                    className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="assignment-mode"
                      className="block text-xs font-bold text-[#334155]"
                    >
                      Chế độ đề xuất
                    </label>
                    <select
                      id="assignment-mode"
                      value={recommendedMode}
                      onChange={(e) => setRecommendedMode(e.target.value as AssignmentMode)}
                      className="mt-1.5 w-full px-3 py-2 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                    >
                      <option value="typing">Gõ từ</option>
                      <option value="dictation">Nghe chính tả</option>
                      <option value="choice">Trắc nghiệm</option>
                      <option value="flashcards">Thẻ ghi nhớ</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="assignment-due"
                      className="block text-xs font-bold text-[#334155]"
                    >
                      Hạn nộp (tùy chọn)
                    </label>
                    <input
                      id="assignment-due"
                      type="text"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      placeholder="VD: 18/12"
                      className="mt-1.5 w-full px-3 py-2 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="assignment-status"
                      className="block text-xs font-bold text-[#334155]"
                    >
                      Trạng thái
                    </label>
                    <select
                      id="assignment-status"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as 'open' | 'closed')}
                      className="mt-1.5 w-full px-3 py-2 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                    >
                      <option value="open">Đang mở cho học viên</option>
                      <option value="closed">Tạm đóng</option>
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="assignment-lines"
                      className="block text-sm font-bold text-[#0F2744]"
                    >
                      Danh sách từ vựng (mỗi dòng 1 cặp)
                    </label>
                    <span className="text-xs font-semibold text-[#0284C7] tabular-nums">
                      Hợp lệ: {previewItems.length} từ
                    </span>
                  </div>
                  <textarea
                    id="assignment-lines"
                    rows={10}
                    value={rawLines}
                    onChange={(e) => {
                      setRawLines(e.target.value);
                      setFormError('');
                    }}
                    placeholder={SAMPLE_PAIRS}
                    className="mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                  />
                  <p className="mt-1.5 text-xs text-[#64748B] leading-relaxed">
                    Định dạng: <code className="font-mono">Nghĩa tiếng Việt | English</code> (có thể thêm{' '}
                    <code className="font-mono">| từ loại | IPA | câu ví dụ | nghĩa câu ví dụ</code>).
                  </p>
                </div>

                {formError && (
                  <p role="alert" className="text-xs font-semibold text-rose-600">
                    {formError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setAssignmentView('list')}
                    className="px-4 py-2.5 text-sm font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all disabled:opacity-60"
                  >
                    {saving
                      ? 'Đang lưu...'
                      : editingId
                      ? 'Cập nhật bài tập'
                      : 'Lưu & Giao bài'}
                  </button>
                </div>
              </form>

              <div className="lg:col-span-5 bg-white border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-6">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-extrabold text-[#0F2744]">Xem trước danh sách từ</h2>
                  <span className="text-xs font-semibold text-[#0284C7] tabular-nums">
                    {previewItems.length} từ
                  </span>
                </div>

                {previewItems.length === 0 ? (
                  <p className="mt-4 text-xs text-[#64748B]">
                    Chưa có dòng nào đúng định dạng Nghĩa tiếng Việt | English.
                  </p>
                ) : (
                  <div className="mt-4 divide-y divide-[#EFF6FF] max-h-[460px] overflow-y-auto">
                    {previewItems.map((item, idx) => (
                      <div
                        key={item.id}
                        className="py-2.5 flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          <span className="font-mono text-[#64748B] tabular-nums">
                            {idx + 1}.
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-2 flex-wrap">
                              <p className="font-bold text-[#0F2744]">{item.en}</p>
                              {item.ipa && (
                                <span className="font-mono text-[11px] text-[#64748B]">
                                  {item.ipa}
                                </span>
                              )}
                            </div>
                            <p className="text-[#5A6577]">{item.vi}</p>
                            {item.example && (
                              <p className="mt-1 text-[11px] text-[#64748B]">{item.example}</p>
                            )}
                            {item.exampleVi && (
                              <p className="text-[11px] text-[#94A3B8]">{item.exampleVi}</p>
                            )}
                          </div>
                        </div>
                        {item.pos && (
                          <span className="text-[11px] font-semibold text-[#0369A1] shrink-0">{item.pos}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {activeTab === 'roles' && (
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-6 bg-white border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-6 sm:p-8 space-y-5">
                <div>
                  <h1 className="font-display text-xl font-extrabold text-[#0F2744]">Phân quyền lớp học</h1>
                  <p className="mt-1 text-sm text-[#5A6577]">
                    Quyền Giáo viên, Học viên và phạm vi từng lớp được kiểm tra trực tiếp trên máy chủ Firestore.
                  </p>
                </div>

                <div className="divide-y divide-[#EFF6FF] border border-[#DCE7F5] rounded-2xl overflow-hidden bg-[#F8FBFF]">
                  <div className="p-4">
                    <p className="text-sm font-bold text-[#0F2744]">Giáo viên & Trợ giảng</p>
                    <p className="mt-1 text-xs text-[#5A6577] leading-relaxed">
                      Quản lý các lớp học, thêm/tạm nghỉ học viên, soạn giáo án Lesson, thiết kế Worksheet, giao bài tập từ vựng và chấm điểm cả lớp.
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-sm font-bold text-[#0F2744]">Học viên (Student)</p>
                    <p className="mt-1 text-xs text-[#5A6577] leading-relaxed">
                      Thuộc lớp nào chỉ được xem nội dung bài học, Worksheet và bài tập của đúng lớp đó. Không truy cập được khu vực quản lý của giáo viên.
                    </p>
                  </div>
                </div>

                <div className="border-t border-[#EFF6FF] pt-4">
                  <p className="text-xs font-bold text-[#64748B]">
                    Tài khoản Giáo viên mặc định ({BOOTSTRAP_TEACHER_EMAILS.length})
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {BOOTSTRAP_TEACHER_EMAILS.map((email) => (
                      <li key={email} className="text-sm font-bold text-[#0F2744]">
                        {email.toLowerCase()}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="lg:col-span-6 bg-white border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-6 sm:p-8 space-y-5">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-[#0F2744]">Thêm giáo viên trợ giảng</h2>
                  <p className="mt-1 text-xs text-[#5A6577]">
                    Nhập mã UID và tên hiển thị để cấp quyền Giáo viên quản lý trung tâm.
                  </p>
                </div>

                <form onSubmit={handleAddCoTeacher} className="space-y-3">
                  <div>
                    <label
                      htmlFor="co-teacher-uid"
                      className="block text-xs font-bold text-[#334155]"
                    >
                      Firebase UID
                    </label>
                    <input
                      id="co-teacher-uid"
                      type="text"
                      value={coTeacherUid}
                      onChange={(e) => setCoTeacherUid(e.target.value)}
                      placeholder="Dán mã UID của giáo viên trợ giảng"
                      className="mt-1 w-full px-3 py-2 text-sm font-mono bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="co-teacher-name"
                      className="block text-xs font-bold text-[#334155]"
                    >
                      Tên hiển thị
                    </label>
                    <input
                      id="co-teacher-name"
                      type="text"
                      value={coTeacherName}
                      onChange={(e) => setCoTeacherName(e.target.value)}
                      placeholder="Ví dụ: Cô Lan (Trợ giảng)"
                      className="mt-1 w-full px-3 py-2 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                    />
                  </div>

                  {roleFeedback && (
                    <p className="text-xs font-bold text-[#0284C7]">{roleFeedback}</p>
                  )}

                  <button
                    type="submit"
                    disabled={roleBusy || !coTeacherUid.trim()}
                    className="px-4 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all disabled:opacity-50"
                  >
                    {roleBusy ? 'Đang xử lý...' : 'Cấp quyền Giáo viên'}
                  </button>
                </form>

                <div className="border-t border-[#EFF6FF] pt-4">
                  <h3 className="text-xs font-bold text-[#64748B]">
                    Danh sách giáo viên được cấp thêm ({coTeachers.length})
                  </h3>
                  {coTeachers.length === 0 ? (
                    <p className="mt-2 text-xs text-[#64748B]">
                      Chưa có giáo viên nào được thêm.
                    </p>
                  ) : (
                    <ul className="mt-2 divide-y divide-[#EFF6FF] border border-[#DCE7F5] rounded-2xl overflow-hidden">
                      {coTeachers.map((member) => (
                        <li
                          key={member.uid}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-[#F8FBFF]"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-[#0F2744]">{member.displayName}</p>
                            <p className="font-mono text-[11px] text-[#64748B] truncate">
                              {member.uid}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleRemoveCoTeacher(member.uid)}
                            disabled={roleBusy}
                            className="px-2.5 py-1 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors shrink-0"
                          >
                            Thu hồi
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          )}

          {activeTab === 'studio_lab' && (
            <section className="max-w-4xl">
              <TeacherStudioLabPanel />
            </section>
          )}

          {activeTab === 'settings' && (
            <section className="max-w-3xl space-y-6">
              <div className="bg-white border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-6 sm:p-8 space-y-6">
                <div>
                  <h1 className="font-display text-xl font-extrabold text-[#0F2744]">
                    Cài đặt Tích hợp Hệ thống
                  </h1>
                  <p className="mt-1 text-sm text-[#5A6577]">
                    Bật hoặc tắt các kênh đồng bộ bên ngoài để phù hợp với quy trình giảng dạy của lớp.
                  </p>
                </div>

                <div className="border border-[#DCE7F5] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#F8FBFF]">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2.5">
                      <GraduationCap className="w-5 h-5 text-[#0284C7] shrink-0" />
                      <h2 className="font-display text-base font-extrabold text-[#0F2744]">
                        Tích hợp Google Classroom
                      </h2>
                      <span
                        className={`px-2.5 py-0.5 text-[11px] font-bold rounded-lg ${
                          classroomEnabled
                            ? 'bg-[#ECFDF5] text-[#065F46] border border-[#6EE7B7]'
                            : 'bg-[#F1F5F9] text-[#475569] border border-[#DCE7F5]'
                        }`}
                      >
                        {classroomEnabled ? 'Đang bật' : 'Đang tắt'}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#5A6577] leading-relaxed">
                      {classroomEnabled
                        ? 'Hiển thị tab Google Classroom, nút đẩy bài tập từ Lesson và nút đồng bộ bài tự động ở trang học viên.'
                        : 'Ẩn toàn bộ phần Google Classroom khỏi Cổng Giáo viên và Cổng Học viên. Lớp học hoạt động độc lập hoàn toàn trong ứng dụng.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={classroomEnabled}
                    aria-label="Bật hoặc tắt tích hợp Google Classroom"
                    disabled={togglingClassroom || !onToggleClassroomEnabled}
                    onClick={() => {
                      if (!onToggleClassroomEnabled) return;
                      const nextValue = !classroomEnabled;
                      setTogglingClassroom(true);
                      setSettingsNotice(null);
                      void onToggleClassroomEnabled(nextValue)
                        .then(() => {
                          setSettingsNotice(
                            nextValue
                              ? 'Đã bật tích hợp Google Classroom trên toàn hệ thống.'
                              : 'Đã tắt tích hợp Google Classroom. Toàn bộ tính năng Classroom đã được ẩn.'
                          );
                        })
                        .catch((err) => {
                          console.error(err);
                          setSettingsNotice('Không thể lưu cài đặt lúc này. Vui lòng thử lại.');
                        })
                        .finally(() => setTogglingClassroom(false));
                    }}
                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#0EA5E9] focus:ring-offset-2 disabled:opacity-60 ${
                      classroomEnabled ? 'bg-[#0EA5E9]' : 'bg-[#CBD5E1]'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        classroomEnabled ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                {settingsNotice && (
                  <p
                    role="status"
                    className="bg-[#ECFDF5] border border-[#6EE7B7] text-[#065F46] rounded-2xl px-4 py-3 text-xs sm:text-sm font-semibold"
                  >
                    {settingsNotice}
                  </p>
                )}

                <div className="border-t border-[#EFF6FF] pt-4 text-xs text-[#64748B] leading-relaxed space-y-1">
                  <p>
                    • Khi tắt Google Classroom, các lớp học, giáo án Lesson, phiếu Worksheet và dữ liệu đã liên kết trước đó vẫn được giữ nguyên.
                  </p>
                  <p>
                    • Có thể bật lại bất cứ lúc nào khi tài khoản Google Classroom sẵn sàng sử dụng.
                  </p>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
