import { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  BookOpen,
  Check,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FileText,
  Layers,
  Pencil,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react';
import { seedStarterCurriculumForClass } from '../data/flyersStarterCurriculum';
import { buildAssignmentUrl, buildJoinClassUrl, buildLessonUrl } from '../utils/deckCodec';
import {
  ClassLesson,
  ClassMembership,
  ClassWorksheet,
  Classroom,
  TeacherAssignment,
  loadClassLessons,
  loadClassMemberships,
  loadClassWorksheets,
  saveClassLessonToCloud,
} from '../utils/firestoreSync';

interface TeacherCurriculumFlowPanelProps {
  user: User;
  classes: Classroom[];
  selectedClassId: string;
  assignments: TeacherAssignment[];
  refreshSignal?: number;
  onSelectClass: (classId: string) => void;
  onRefreshTeacherData: (classesOverride?: Classroom[]) => Promise<void>;
  onGoToClasses: () => void;
  onCreateLesson: () => void;
  onEditLesson: (lesson: ClassLesson) => void;
  onPreviewLesson: (lesson: ClassLesson) => void;
  onCreateWorksheetForLesson: (lesson?: ClassLesson) => void;
  onReviewWorksheet: (worksheet: ClassWorksheet) => void;
  onEditWorksheet: (worksheet: ClassWorksheet) => void;
  onCreateAssignmentForLesson: (lesson?: ClassLesson) => void;
  onInspectAssignment: (assignment: TeacherAssignment) => void;
  onEditAssignment: (assignment: TeacherAssignment) => void;
}

const TEACHING_STAGES = [
  {
    step: '01',
    title: 'Mở lớp & Ghi danh',
    detail: 'Cấp mã lớp hoặc gửi link mời cho học viên',
  },
  {
    step: '02',
    title: 'Soạn Giáo án Lesson',
    detail: 'Mục tiêu buổi học, ngữ pháp & từ vựng chuẩn',
  },
  {
    step: '03',
    title: 'Gắn Phiếu Worksheet',
    detail: 'Bài tập hiểu bài trắc nghiệm, điền từ, viết câu',
  },
  {
    step: '04',
    title: 'Giao Luyện từ vựng',
    detail: 'Chuyển từ vựng buổi học thành bài gõ & nghe',
  },
  {
    step: '05',
    title: 'Chấm & Nhận xét',
    detail: 'Theo dõi kết quả từng học viên theo lớp',
  },
];

export function TeacherCurriculumFlowPanel({
  user,
  classes,
  selectedClassId,
  assignments,
  refreshSignal = 0,
  onSelectClass,
  onRefreshTeacherData,
  onGoToClasses,
  onCreateLesson,
  onEditLesson,
  onPreviewLesson,
  onCreateWorksheetForLesson,
  onReviewWorksheet,
  onEditWorksheet,
  onCreateAssignmentForLesson,
  onInspectAssignment,
  onEditAssignment,
}: TeacherCurriculumFlowPanelProps) {
  const activeClass = classes.find((c) => c.id === selectedClassId) || classes[0] || null;
  const [lessons, setLessons] = useState<ClassLesson[]>([]);
  const [worksheets, setWorksheets] = useState<ClassWorksheet[]>([]);
  const [memberships, setMemberships] = useState<ClassMembership[]>([]);
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadFlowData = async (classId: string) => {
    setLoading(true);
    try {
      const [les, ws, members] = await Promise.all([
        loadClassLessons(classId, true),
        loadClassWorksheets(classId, true),
        loadClassMemberships(classId),
      ]);
      setLessons(les);
      setWorksheets(ws);
      setMemberships(members);
    } catch (err) {
      console.error(err);
      setLessons([]);
      setWorksheets([]);
      setMemberships([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setNotice(null);
    if (activeClass) {
      void loadFlowData(activeClass.id);
    } else {
      setLessons([]);
      setWorksheets([]);
      setMemberships([]);
    }
  }, [activeClass?.id, refreshSignal]);

  const classAssignments = useMemo(() => {
    if (!activeClass) return [];
    return assignments.filter((a) => a.classId === activeClass.id);
  }, [assignments, activeClass]);

  const activeStudentsCount = useMemo(
    () => memberships.filter((m) => m.status === 'active').length,
    [memberships]
  );

  const publishedLessonsCount = useMemo(
    () => lessons.filter((l) => l.status === 'published').length,
    [lessons]
  );

  const lessonIdsSet = useMemo(() => new Set(lessons.map((l) => l.id)), [lessons]);

  const unlinkedWorksheets = useMemo(
    () => worksheets.filter((w) => !w.lessonId || !lessonIdsSet.has(w.lessonId)),
    [worksheets, lessonIdsSet]
  );

  const unlinkedAssignments = useMemo(
    () => classAssignments.filter((a) => !a.lessonId || !lessonIdsSet.has(a.lessonId)),
    [classAssignments, lessonIdsSet]
  );

  const copyText = async (text: string, key: string) => {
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
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  };

  const handleSeedCurriculum = async () => {
    if (!activeClass) return;
    setSeeding(true);
    setNotice(null);
    try {
      await seedStarterCurriculumForClass(user, activeClass);
      await loadFlowData(activeClass.id);
      await onRefreshTeacherData();
      setNotice(
        `Đã khởi tạo trọn bộ giáo trình Prepare 3 (4 Lesson, 4 Worksheet và 2 Bài tập từ vựng) cho lớp ${activeClass.name}.`
      );
    } catch (err) {
      console.error(err);
      setNotice('Không thể nạp giáo trình mẫu lúc này. Vui lòng thử lại.');
    } finally {
      setSeeding(false);
    }
  };

  const handleToggleLessonPublish = async (lesson: ClassLesson) => {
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
      await loadFlowData(activeClass.id);
    } catch (err) {
      console.error(err);
    }
  };

  if (!activeClass) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <Users className="w-8 h-8 text-slate-400 mx-auto" />
        <h1 className="mt-3 text-lg font-bold text-slate-900">
          Chưa có lớp học nào trong trung tâm
        </h1>
        <p className="mt-1 text-sm text-slate-600 max-w-md mx-auto">
          Bắt đầu bằng việc tạo lớp học đầu tiên để thiết lập mã tham gia, lộ trình Lesson, Worksheet và bài tập cho học viên.
        </p>
        <button
          type="button"
          onClick={onGoToClasses}
          className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Tạo lớp học đầu tiên</span>
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Active Class Header + Quick Invite */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-[#1769AA]">
                {activeClass.gradeLevel || 'Cambridge Flyers · Prepare 3'}
              </span>
              <span className="text-slate-300">·</span>
              <span
                className={
                  activeClass.status === 'active'
                    ? 'font-semibold text-emerald-700'
                    : 'font-semibold text-slate-500'
                }
              >
                {activeClass.status === 'active' ? 'Đang giảng dạy' : 'Tạm lưu trữ'}
              </span>
              <span className="text-slate-300">·</span>
              <span className="font-mono font-semibold text-slate-700">
                Mã lớp: {activeClass.joinCode}
              </span>
            </div>
            <h1 className="mt-1.5 text-xl font-bold text-slate-900 tracking-tight">
              {activeClass.name}
            </h1>
            {activeClass.description && (
              <p className="mt-1 text-xs sm:text-sm text-slate-600">{activeClass.description}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {classes.length > 1 && (
              <select
                aria-label="Chuyển lớp đang quản lý"
                value={activeClass.id}
                onChange={(e) => onSelectClass(e.target.value)}
                className="px-3 py-2 text-xs sm:text-sm font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:border-[#1769AA] outline-none"
              >
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    Lớp: {cls.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() =>
                copyText(buildJoinClassUrl(activeClass.joinCode, true), `inv-${activeClass.id}`)
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {copiedKey === `inv-${activeClass.id}` ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Đã chép link mời</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Chép link mời lớp</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onCreateLesson}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Soạn Lesson mới</span>
            </button>
          </div>
        </div>

        {/* 4-column Center Operations KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-slate-100">
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
            <p className="text-xs font-medium text-slate-500">Học viên đang học</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {activeStudentsCount}
              <span className="text-xs font-normal text-slate-500 ml-1">
                / {memberships.length} ghi danh
              </span>
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
            <p className="text-xs font-medium text-slate-500">Giáo án Lesson</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {lessons.length}
              <span className="text-xs font-normal text-slate-500 ml-1">
                ({publishedLessonsCount} đã đăng)
              </span>
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
            <p className="text-xs font-medium text-slate-500">Phiếu Worksheet</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {worksheets.length}
              <span className="text-xs font-normal text-slate-500 ml-1">
                phiếu bài tập
              </span>
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
            <p className="text-xs font-medium text-slate-500">Bài tập Từ vựng</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {classAssignments.length}
              <span className="text-xs font-normal text-slate-500 ml-1">
                bài giao lớp
              </span>
            </p>
          </div>
        </div>
      </section>

      {/* 5-step Center Teaching Pipeline Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <h2 className="text-sm font-bold text-slate-900">
            Quy trình vận hành lớp học chuẩn Trung tâm
          </h2>
          <button
            type="button"
            onClick={onGoToClasses}
            className="text-xs font-semibold text-[#1769AA] hover:underline self-start sm:self-auto whitespace-nowrap"
          >
            Quản lý danh sách học viên →
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {TEACHING_STAGES.map((stage) => (
            <div
              key={stage.step}
              className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-3"
            >
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-[#1769AA] tabular-nums">
                  {stage.step}
                </span>
                <p className="text-xs font-bold text-slate-900">{stage.title}</p>
              </div>
              <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">{stage.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {notice && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-xs sm:text-sm font-medium text-emerald-900"
        >
          {notice}
        </div>
      )}

      {/* Main Curriculum Flow: Lesson -> Linked Worksheet -> Linked Vocab Assignment */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Lộ trình từng buổi học (Lesson & Bài tập đi kèm)
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-600">
              Mỗi Lesson kết nối trực tiếp với Phiếu Worksheet kiểm tra hiểu bài và Bài luyện từ vựng của buổi học đó.
            </p>
          </div>
          {lessons.length > 0 && (
            <button
              type="button"
              onClick={() => void handleSeedCurriculum()}
              disabled={seeding}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1769AA] bg-[#1769AA]/10 hover:bg-[#1769AA]/15 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{seeding ? 'Đang nạp...' : 'Đồng bộ bộ mẫu Prepare 3'}</span>
            </button>
          )}
        </div>

        {loading ? (
          <p className="text-sm text-slate-500 py-4">Đang tải lộ trình buổi học...</p>
        ) : lessons.length === 0 ? (
          <div className="border border-dashed border-slate-200 rounded-xl p-8 text-center">
            <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
            <h3 className="mt-3 text-base font-bold text-slate-900">
              Lớp {activeClass.name} chưa có giáo án Lesson nào
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 max-w-lg mx-auto">
              Cô giáo có thể soạn buổi học mới hoặc nạp ngay trọn bộ 4 Lesson, 4 Worksheet và 2 Bài tập từ vựng chuẩn Prepare 3 để bắt đầu giảng dạy ngay.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleSeedCurriculum()}
                disabled={seeding}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                <span>{seeding ? 'Đang tạo giáo trình...' : 'Nạp giáo trình mẫu Prepare 3 (4 buổi)'}</span>
              </button>
              <button
                type="button"
                onClick={onCreateLesson}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Tự soạn Lesson mới</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {lessons.map((lesson, index) => {
              const linkedWs = worksheets.filter((w) => w.lessonId === lesson.id);
              const linkedAsg = classAssignments.filter((a) => a.lessonId === lesson.id);
              const lessonUrl = buildLessonUrl(activeClass.id, lesson.id, true);

              return (
                <article
                  key={lesson.id}
                  className="border border-slate-200 rounded-xl overflow-hidden bg-white"
                >
                  {/* Lesson Header Bar */}
                  <div className="bg-slate-50 px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="mt-0.5 px-2 py-0.5 font-mono text-xs font-bold text-[#1769AA] bg-white border border-slate-200 rounded-md tabular-nums shrink-0">
                        Buổi {String(index + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-slate-700">
                            {lesson.unitLabel || 'Giáo án'}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-500 tabular-nums">
                            {lesson.vocabItems.length} từ trọng tâm
                          </span>
                          <span className="text-slate-300">·</span>
                          <button
                            type="button"
                            onClick={() => void handleToggleLessonPublish(lesson)}
                            className={`font-semibold hover:underline ${
                              lesson.status === 'published'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {lesson.status === 'published'
                              ? 'Đã đăng cho lớp'
                              : 'Bản nháp (bấm để đăng)'}
                          </button>
                        </div>
                        <h3 className="mt-0.5 text-sm sm:text-base font-bold text-slate-900">
                          {lesson.title}
                        </h3>
                        {lesson.summary && (
                          <p className="mt-0.5 text-xs text-slate-600 line-clamp-1">
                            {lesson.summary}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditLesson(lesson)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Sửa Lesson</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onPreviewLesson(lesson)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Xem giáo án</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(lessonUrl, `les-${lesson.id}`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                      >
                        {copiedKey === `les-${lesson.id}` ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Link</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Linked Practice Column Split (No double-card clutter: simple 2-column grid divided by border) */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                    {/* Column 1: Linked Worksheets */}
                    <div className="p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                          <FileText className="w-3.5 h-3.5 text-[#1769AA]" />
                          <span>Phiếu Worksheet đi kèm ({linkedWs.length})</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onCreateWorksheetForLesson(lesson)}
                          className="text-xs font-semibold text-[#1769AA] hover:underline whitespace-nowrap"
                        >
                          + Thêm Worksheet
                        </button>
                      </div>

                      {linkedWs.length === 0 ? (
                        <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
                          <span>Chưa có Worksheet gắn với buổi học này.</span>
                          <button
                            type="button"
                            onClick={() => onCreateWorksheetForLesson(lesson)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-[#1769AA] bg-[#1769AA]/10 hover:bg-[#1769AA]/15 rounded-md transition-colors whitespace-nowrap self-start sm:self-auto"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Tạo Worksheet cho Lesson</span>
                          </button>
                        </div>
                      ) : (
                        <ul className="divide-y divide-slate-100">
                          {linkedWs.map((ws) => (
                            <li
                              key={ws.id}
                              className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                                  {ws.title}
                                </p>
                                <p className="text-[11px] text-slate-500 tabular-nums">
                                  {ws.questions.length} câu · {ws.totalPoints} điểm
                                  {ws.dueDate ? ` · Hạn ${ws.dueDate}` : ''} ·{' '}
                                  <span
                                    className={
                                      ws.status === 'published'
                                        ? 'text-emerald-700 font-semibold'
                                        : 'text-amber-700 font-semibold'
                                    }
                                  >
                                    {ws.status === 'published' ? 'Đã giao' : 'Bản nháp'}
                                  </span>
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onReviewWorksheet(ws)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#1769AA] bg-[#1769AA]/10 hover:bg-[#1769AA]/15 rounded-md transition-colors whitespace-nowrap"
                                >
                                  <ClipboardCheck className="w-3.5 h-3.5" />
                                  <span>Chấm bài</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onEditWorksheet(ws)}
                                  title="Sửa Worksheet"
                                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Column 2: Linked Vocab Assignments */}
                    <div className="p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                          <Layers className="w-3.5 h-3.5 text-[#1769AA]" />
                          <span>Bài luyện từ vựng đi kèm ({linkedAsg.length})</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onCreateAssignmentForLesson(lesson)}
                          className="text-xs font-semibold text-[#1769AA] hover:underline whitespace-nowrap"
                        >
                          + Giao từ vựng
                        </button>
                      </div>

                      {linkedAsg.length === 0 ? (
                        <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
                          <span>Chưa có bài luyện từ vựng gắn với Lesson này.</span>
                          <button
                            type="button"
                            onClick={() => onCreateAssignmentForLesson(lesson)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-[#1769AA] bg-[#1769AA]/10 hover:bg-[#1769AA]/15 rounded-md transition-colors whitespace-nowrap self-start sm:self-auto"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>
                              {lesson.vocabItems.length > 0
                                ? `Giao ${lesson.vocabItems.length} từ từ Lesson`
                                : 'Tạo bài từ vựng'}
                            </span>
                          </button>
                        </div>
                      ) : (
                        <ul className="divide-y divide-slate-100">
                          {linkedAsg.map((asg) => {
                            const asgUrl = buildAssignmentUrl(asg.id, true, asg.classId);
                            return (
                              <li
                                key={asg.id}
                                className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                                    {asg.title}
                                  </p>
                                  <p className="text-[11px] text-slate-500 tabular-nums">
                                    {asg.items.length} từ
                                    {asg.dueDate ? ` · Hạn ${asg.dueDate}` : ''} ·{' '}
                                    <span
                                      className={
                                        asg.status === 'open'
                                          ? 'text-emerald-700 font-semibold'
                                          : 'text-slate-500 font-semibold'
                                      }
                                    >
                                      {asg.status === 'open' ? 'Đang mở' : 'Đã đóng'}
                                    </span>
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => onInspectAssignment(asg)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#1769AA] bg-[#1769AA]/10 hover:bg-[#1769AA]/15 rounded-md transition-colors whitespace-nowrap"
                                  >
                                    <Users className="w-3.5 h-3.5" />
                                    <span>Kết quả</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => copyText(asgUrl, `asg-${asg.id}`)}
                                    title="Chép link bài tập"
                                    className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                                  >
                                    {copiedKey === `asg-${asg.id}` ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onEditAssignment(asg)}
                                    title="Sửa bài tập từ vựng"
                                    className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Unlinked Class Worksheets / Assignments (if any) */}
      {(unlinkedWorksheets.length > 0 || unlinkedAssignments.length > 0) && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Bài tập độc lập chưa gắn vào buổi học
              </h2>
              <p className="text-xs text-slate-500">
                Cô giáo có thể bấm Sửa để gắn các bài tập này vào đúng Lesson tương ứng.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {unlinkedWorksheets.length > 0 && (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                {unlinkedWorksheets.map((ws) => (
                  <div
                    key={ws.id}
                    className="px-4 py-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{ws.title}</p>
                      <p className="text-slate-500 tabular-nums">
                        Worksheet · {ws.questions.length} câu · {ws.totalPoints} điểm
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onReviewWorksheet(ws)}
                        className="px-2.5 py-1 font-semibold text-[#1769AA] bg-[#1769AA]/10 hover:bg-[#1769AA]/15 rounded-md whitespace-nowrap"
                      >
                        Chấm bài
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditWorksheet(ws)}
                        className="px-2.5 py-1 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                      >
                        Gắn Lesson
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {unlinkedAssignments.length > 0 && (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                {unlinkedAssignments.map((asg) => (
                  <div
                    key={asg.id}
                    className="px-4 py-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{asg.title}</p>
                      <p className="text-slate-500 tabular-nums">
                        Từ vựng · {asg.items.length} từ
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onInspectAssignment(asg)}
                        className="px-2.5 py-1 font-semibold text-[#1769AA] bg-[#1769AA]/10 hover:bg-[#1769AA]/15 rounded-md whitespace-nowrap"
                      >
                        Kết quả
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditAssignment(asg)}
                        className="px-2.5 py-1 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                      >
                        Gắn Lesson
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
