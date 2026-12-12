import { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  BookOpen,
  Check,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FileText,
  GraduationCap,
  Layers,
  Link2,
  Pencil,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  ClassGrammarTopic,
  FLYERS_GRAMMAR_TOPICS,
  matchGrammarTopicForLessonText,
  mergeClassGrammarTopics,
} from '../data/flyersGrammarData';
import {
  createDemoClassWithUnit,
  seedDemoUnitForClass,
  seedPart1FromLessonsForClass,
  seedPart1ReviewAssignmentForClass,
  seedPart2FromLessonsForClass,
  seedPart2ReviewWorksheetForClass,
  seedStarterCurriculumForClass,
} from '../data/flyersStarterCurriculum';
import { DICTATION_PACKS } from '../data/flyersReviewData';
import { copyToClipboard } from '../utils/clipboard';
import { sanitizeClassroomCopy } from '../utils/companion';
import {
  buildAssignmentUrl,
  buildGrammarUrl,
  buildJoinClassUrl,
  buildLessonUrl,
  buildReviewUrl,
  buildWorksheetUrl,
} from '../utils/deckCodec';
import { extractLessonUnitGroup } from '../utils/part2Generator';
import {
  AssignmentSubmission,
  ClassLesson,
  ClassMembership,
  ClassWorksheet,
  Classroom,
  TeacherAssignment,
  WorksheetSubmission,
  loadAssignmentSubmissions,
  loadClassGrammarTopics,
  loadClassLessons,
  loadClassMemberships,
  loadClassWorksheets,
  loadWorksheetSubmissions,
  saveAssignmentToCloud,
  saveClassLessonToCloud,
  saveClassWorksheetToCloud,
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
  onOpenReview?: (
    tab?: 'full' | 'part1' | 'part2' | 'boards',
    classLevel?: 'A' | 'B',
    classId?: string
  ) => void;
  onGoToGrammar?: () => void;
  classroomEnabled?: boolean;
  onPushLessonToClassroom?: (lesson: ClassLesson) => void;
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
  onOpenReview,
  onGoToGrammar,
  classroomEnabled = false,
  onPushLessonToClassroom,
}: TeacherCurriculumFlowPanelProps) {
  const activeClass = classes.find((c) => c.id === selectedClassId) || classes[0] || null;
  const [lessons, setLessons] = useState<ClassLesson[]>([]);
  const [classGrammarTopics, setClassGrammarTopics] = useState<ClassGrammarTopic[]>([]);
  const [worksheets, setWorksheets] = useState<ClassWorksheet[]>([]);
  const [memberships, setMemberships] = useState<ClassMembership[]>([]);
  const [worksheetSubsMap, setWorksheetSubsMap] = useState<Record<string, WorksheetSubmission[]>>({});
  const [assignmentSubsMap, setAssignmentSubsMap] = useState<Record<string, AssignmentSubmission[]>>({});
  const [selectedPart1Source, setSelectedPart1Source] = useState<string>('lesson:all');
  const [selectedPart2Source, setSelectedPart2Source] = useState<string>('lesson:all');
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [deployingExam, setDeployingExam] = useState<'part1' | 'part2' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const effectiveGrammarTopics = useMemo(
    () => mergeClassGrammarTopics(FLYERS_GRAMMAR_TOPICS, classGrammarTopics, true),
    [classGrammarTopics]
  );

  const publishedGrammarCount = useMemo(
    () => effectiveGrammarTopics.filter((t) => t.status === 'published').length,
    [effectiveGrammarTopics]
  );

  const classAssignments = useMemo(() => {
    if (!activeClass) return [];
    return assignments.filter((a) => a.classId === activeClass.id);
  }, [assignments, activeClass]);

  const loadFlowData = async (classId: string, currentAssignments: TeacherAssignment[]) => {
    setLoading(true);
    try {
      const [les, ws, members, gramRes] = await Promise.all([
        loadClassLessons(classId, true),
        loadClassWorksheets(classId, true),
        loadClassMemberships(classId),
        loadClassGrammarTopics(classId, true).catch(() => ({
          topics: [] as ClassGrammarTopic[],
          fromLocalFallback: false,
        })),
      ]);
      setLessons(les);
      setWorksheets(ws);
      setMemberships(members);
      setClassGrammarTopics(gramRes.topics);

      const wsEntries = await Promise.all(
        ws.slice(0, 20).map(async (item) => {
          try {
            const subs = await loadWorksheetSubmissions(classId, item.id);
            return [item.id, subs] as const;
          } catch {
            return [item.id, [] as WorksheetSubmission[]] as const;
          }
        })
      );
      setWorksheetSubsMap(Object.fromEntries(wsEntries));

      const asgEntries = await Promise.all(
        currentAssignments.slice(0, 20).map(async (item) => {
          try {
            const subs = await loadAssignmentSubmissions(item.id, classId);
            return [item.id, subs] as const;
          } catch {
            return [item.id, [] as AssignmentSubmission[]] as const;
          }
        })
      );
      setAssignmentSubsMap(Object.fromEntries(asgEntries));
    } catch (err) {
      console.error(err);
      setLessons([]);
      setClassGrammarTopics([]);
      setWorksheets([]);
      setMemberships([]);
      setWorksheetSubsMap({});
      setAssignmentSubsMap({});
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setNotice(null);
    if (activeClass) {
      const scopedAssignments = assignments.filter((a) => a.classId === activeClass.id);
      void loadFlowData(activeClass.id, scopedAssignments);
    } else {
      setLessons([]);
      setClassGrammarTopics([]);
      setWorksheets([]);
      setMemberships([]);
      setWorksheetSubsMap({});
      setAssignmentSubsMap({});
    }
  }, [activeClass?.id, assignments, refreshSignal]);

  const activeStudents = useMemo(
    () => memberships.filter((m) => m.status === 'active'),
    [memberships]
  );

  const activeStudentsCount = activeStudents.length;

  const publishedLessonsCount = useMemo(
    () => lessons.filter((l) => l.status === 'published').length,
    [lessons]
  );

  const publishedWorksheets = useMemo(
    () => worksheets.filter((w) => w.status === 'published'),
    [worksheets]
  );

  const openAssignments = useMemo(
    () => classAssignments.filter((a) => a.status === 'open'),
    [classAssignments]
  );

  const pendingReviewCount = useMemo(() => {
    let count = 0;
    for (const subs of Object.values(worksheetSubsMap)) {
      for (const s of subs) {
        if (s.status === 'submitted') count += 1;
      }
    }
    return count;
  }, [worksheetSubsMap]);

  const studentControlRows = useMemo(() => {
    return activeStudents.map((member) => {
      let wsSubmitted = 0;
      let wsPendingGrade = 0;
      let earnedPts = 0;
      let maxPts = 0;
      let latestPendingWs: ClassWorksheet | null = null;

      for (const ws of publishedWorksheets) {
        const subs = worksheetSubsMap[ws.id] || [];
        const mine = subs.find((s) => s.studentId === member.studentId);
        if (mine) {
          wsSubmitted += 1;
          earnedPts += mine.score;
          maxPts += mine.maxScore;
          if (mine.status === 'submitted') {
            wsPendingGrade += 1;
            if (!latestPendingWs) latestPendingWs = ws;
          }
        }
      }

      let asgDone = 0;
      for (const asg of openAssignments) {
        const subs = assignmentSubsMap[asg.id] || [];
        const mine = subs.find((s) => s.studentId === member.studentId);
        if (mine?.completed) {
          asgDone += 1;
        }
      }

      const missingCount =
        Math.max(0, publishedWorksheets.length - wsSubmitted) +
        Math.max(0, openAssignments.length - asgDone);

      return {
        member,
        wsSubmitted,
        wsTotal: publishedWorksheets.length,
        wsPendingGrade,
        latestPendingWs,
        wsScorePct: maxPts > 0 ? Math.round((earnedPts / maxPts) * 100) : null,
        asgDone,
        asgTotal: openAssignments.length,
        missingCount,
      };
    });
  }, [activeStudents, publishedWorksheets, openAssignments, worksheetSubsMap, assignmentSubsMap]);

  const lessonsWithVocab = useMemo(
    () => lessons.filter((l) => l.vocabItems.length > 0),
    [lessons]
  );

  const uniqueLessonVocabCount = useMemo(() => {
    const words = new Set<string>();
    for (const les of lessonsWithVocab) {
      for (const item of les.vocabItems) {
        const w = item.en.trim().toLowerCase();
        if (w) words.add(w);
      }
    }
    return words.size;
  }, [lessonsWithVocab]);

  useEffect(() => {
    if (lessonsWithVocab.length > 0) {
      setSelectedPart1Source('lesson:all');
      setSelectedPart2Source('lesson:all');
    } else {
      setSelectedPart1Source('pack:dec6-both');
      setSelectedPart2Source('review:B');
    }
  }, [activeClass?.id, lessonsWithVocab.length]);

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
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } else {
      setNotice(`Trình duyệt chặn chép tự động — bạn hãy chép thủ công link này: ${text}`);
    }
  };

  const handleSeedCurriculum = async () => {
    if (!activeClass) return;
    setSeeding(true);
    setNotice(null);
    try {
      await seedStarterCurriculumForClass(user, activeClass);
      await loadFlowData(activeClass.id, classAssignments);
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

  const handleSeedDemoUnit = async () => {
    setSeedingDemo(true);
    setNotice(null);
    try {
      if (activeClass) {
        await seedDemoUnitForClass(user, activeClass);
        localStorage.setItem('auto_seeded_demo_unit_v1', 'true');
        await loadFlowData(activeClass.id, classAssignments);
        await onRefreshTeacherData();
        setNotice(
          `Đã tạo Unit Demo (Wildlife Adventure: 1 Lesson có 8 từ có tranh, 1 Worksheet chấm tự động và 1 Bài luyện từ) trong lớp ${activeClass.name}.`
        );
      } else {
        const createdClass = await createDemoClassWithUnit(user);
        localStorage.setItem('auto_seeded_demo_unit_v1', 'true');
        await onRefreshTeacherData();
        onSelectClass(createdClass.id);
      }
    } catch (err) {
      console.error(err);
      setNotice('Không thể tạo Unit Demo lúc này. Vui lòng thử lại.');
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleDeployPart1Exam = async () => {
    if (!activeClass) return;
    if (selectedPart1Source === 'custom') {
      onCreateAssignmentForLesson();
      return;
    }
    setDeployingExam('part1');
    setNotice(null);
    try {
      let title = '';
      if (selectedPart1Source.startsWith('pack:')) {
        const packId = selectedPart1Source.slice('pack:'.length);
        title = await seedPart1ReviewAssignmentForClass(user, activeClass, packId);
      } else {
        const lessonTarget = selectedPart1Source.startsWith('lesson:')
          ? selectedPart1Source.slice('lesson:'.length)
          : 'all';
        title = await seedPart1FromLessonsForClass(
          user,
          activeClass,
          lessonsWithVocab,
          lessonTarget
        );
      }
      await onRefreshTeacherData();
      await loadFlowData(activeClass.id, classAssignments);
      setNotice(`Đã giao "${title}" (nghe chính tả gợi ý 2 chữ đầu) vào lớp ${activeClass.name}.`);
    } catch (err) {
      console.error(err);
      setNotice(
        err instanceof Error
          ? err.message
          : 'Không thể giao bài kiểm tra Part 1 lúc này. Vui lòng thử lại.'
      );
    } finally {
      setDeployingExam(null);
    }
  };

  const handleDeployPart2Exam = async () => {
    if (!activeClass) return;
    if (selectedPart2Source === 'custom') {
      onCreateWorksheetForLesson();
      return;
    }
    setDeployingExam('part2');
    setNotice(null);
    try {
      let title = '';
      if (selectedPart2Source.startsWith('review:')) {
        const level = selectedPart2Source.slice('review:'.length) === 'A' ? 'A' : 'B';
        title = await seedPart2ReviewWorksheetForClass(user, activeClass, level);
      } else {
        const lessonTarget = selectedPart2Source.startsWith('lesson:')
          ? selectedPart2Source.slice('lesson:'.length)
          : 'all';
        title = await seedPart2FromLessonsForClass(
          user,
          activeClass,
          lessonsWithVocab,
          lessonTarget
        );
      }
      await loadFlowData(activeClass.id, classAssignments);
      await onRefreshTeacherData();
      setNotice(`Đã tạo và giao phiếu "${title}" cho lớp ${activeClass.name}.`);
    } catch (err) {
      console.error(err);
      setNotice(
        err instanceof Error
          ? err.message
          : 'Không thể giao phiếu kiểm tra Part 2 lúc này. Vui lòng thử lại.'
      );
    } finally {
      setDeployingExam(null);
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
      await loadFlowData(activeClass.id, classAssignments);
    } catch (err) {
      console.error(err);
    }
  };

  const handleToggleWorksheetPublish = async (ws: ClassWorksheet) => {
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
      await loadFlowData(activeClass.id, classAssignments);
    } catch (err) {
      console.error(err);
    }
  };

  const handleToggleAssignmentOpen = async (asg: TeacherAssignment) => {
    if (!activeClass) return;
    try {
      await saveAssignmentToCloud(user, {
        id: asg.id,
        classId: asg.classId,
        className: asg.className || activeClass.name,
        lessonId: asg.lessonId,
        title: asg.title,
        subtitle: asg.subtitle,
        recommendedMode: asg.recommendedMode,
        dueDate: asg.dueDate,
        status: asg.status === 'open' ? 'closed' : 'open',
        items: asg.items,
      });
      await onRefreshTeacherData();
    } catch (err) {
      console.error(err);
    }
  };

  if (!activeClass) {
    return (
      <section className="bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-8 text-center">
        <Users className="w-8 h-8 text-[#0284C7] mx-auto" />
        <h1 className="mt-3 font-display text-lg font-extrabold text-[#0F2744]">
          Chưa có lớp học nào trong trung tâm
        </h1>
        <p className="mt-1 text-sm text-[#5A6577] max-w-md mx-auto">
          Bắt đầu bằng việc tạo lớp học đầu tiên để thiết lập mã tham gia, lộ trình Lesson, Worksheet và bài tập cho học viên.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onGoToClasses}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo lớp học đầu tiên</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSeedDemoUnit()}
            disabled={seedingDemo}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" />
            <span>{seedingDemo ? 'Đang tạo Unit Demo...' : 'Tạo lớp & Unit Demo ngay'}</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Active Class Header + Quick Invite */}
      <section className="bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-[#0284C7]">
                {activeClass.gradeLevel || 'Cambridge Flyers · Prepare 3'}
              </span>
              <span className="text-[#CBD5E1]">·</span>
              <span
                className={
                  activeClass.status === 'active'
                    ? 'font-bold text-[#059669]'
                    : 'font-bold text-[#64748B]'
                }
              >
                {activeClass.status === 'active' ? 'Đang giảng dạy' : 'Tạm lưu trữ'}
              </span>
              <span className="text-[#CBD5E1]">·</span>
              <span className="font-mono font-bold text-[#334155]">
                Mã lớp: {activeClass.joinCode}
              </span>
            </div>
            <h1 className="mt-1.5 font-display text-xl sm:text-2xl font-extrabold text-[#0F2744] tracking-tight">
              {activeClass.name}
            </h1>
            {activeClass.description && (
              <p className="mt-1 text-xs sm:text-sm text-[#5A6577]">{activeClass.description}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {classes.length > 1 && (
              <select
                aria-label="Chuyển lớp đang quản lý"
                value={activeClass.id}
                onChange={(e) => onSelectClass(e.target.value)}
                className="px-3 py-2 text-xs sm:text-sm font-semibold text-[#0F2744] bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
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
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              {copiedKey === `inv-${activeClass.id}` ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#059669]" />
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Soạn Lesson mới</span>
            </button>
            {onGoToGrammar && (
              <button
                type="button"
                onClick={onGoToGrammar}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>Quản lý Ngữ pháp</span>
              </button>
            )}
          </div>
        </div>

        {/* 5-column Center Operations KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 pt-4 border-t border-[#DCE7F5]">
          <div className="bg-white border border-[#DCE7F5] rounded-2xl px-4 py-3">
            <p className="text-xs font-semibold text-[#5A6577]">Học viên đang học</p>
            <p className="mt-1 font-display text-xl font-extrabold text-[#0F2744] tabular-nums">
              {activeStudentsCount}
              <span className="font-sans text-xs font-normal text-[#64748B] ml-1">
                / {memberships.length} ghi danh
              </span>
            </p>
          </div>
          <div className="bg-white border border-[#DCE7F5] rounded-2xl px-4 py-3">
            <p className="text-xs font-semibold text-[#5A6577]">Giáo án Lesson</p>
            <p className="mt-1 font-display text-xl font-extrabold text-[#0F2744] tabular-nums">
              {lessons.length}
              <span className="font-sans text-xs font-normal text-[#64748B] ml-1">
                ({publishedLessonsCount} đã đăng)
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToGrammar}
            className="text-left bg-[#EFF6FF] hover:bg-[#E0F2FE] border border-[#BFDBFE] hover:border-[#0EA5E9] rounded-2xl px-4 py-3 transition-colors"
          >
            <p className="text-xs font-semibold text-[#0369A1]">Ngữ pháp Flyers</p>
            <p className="mt-1 font-display text-xl font-extrabold text-[#0284C7] tabular-nums">
              {publishedGrammarCount}
              <span className="font-sans text-xs font-normal text-[#5A6577] ml-1">
                / {effectiveGrammarTopics.length} chủ điểm mở
              </span>
            </p>
          </button>
          <div className="bg-white border border-[#DCE7F5] rounded-2xl px-4 py-3">
            <p className="text-xs font-semibold text-[#5A6577]">Bài tập &amp; Worksheet</p>
            <p className="mt-1 font-display text-xl font-extrabold text-[#0F2744] tabular-nums">
              {worksheets.length + classAssignments.length}
              <span className="font-sans text-xs font-normal text-[#64748B] ml-1">
                ({publishedWorksheets.length} phiếu · {openAssignments.length} từ vựng)
              </span>
            </p>
          </div>
          <div
            className={`col-span-2 lg:col-span-1 border rounded-2xl px-4 py-3 ${
              pendingReviewCount > 0
                ? 'bg-[#FFFBEB] border-[#FDE68A]'
                : 'bg-white border-[#DCE7F5]'
            }`}
          >
            <p className="text-xs font-semibold text-[#5A6577]">Bài nộp chờ cô chấm</p>
            <p
              className={`mt-1 font-display text-xl font-extrabold tabular-nums ${
                pendingReviewCount > 0 ? 'text-[#B45309]' : 'text-[#0F2744]'
              }`}
            >
              {pendingReviewCount}
              <span className="font-sans text-xs font-normal text-[#64748B] ml-1">
                {pendingReviewCount > 0 ? 'bài mới nộp' : 'đã chấm hết'}
              </span>
            </p>
          </div>
        </div>
      </section>

      {/* Quick Exam Deployment — Class Lessons or Standard Prepare 3 Packs */}
      <section className="bg-white border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm sm:text-base font-extrabold text-[#0F2744]">
              Tạo Kiểm tra Part 1 &amp; Part 2 cho lớp {activeClass.name}
            </h2>
            <p className="mt-0.5 text-xs text-[#5A6577]">
              Giao ngay bài nghe chính tả 2 chữ đầu (Part 1) và đề tổng hợp (Part 2) từ giáo án của lớp hoặc từ bộ đề chuẩn Prepare 3.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#0F2744]">Part 1 · Nghe chính tả 2 chữ đầu</p>
              <select
                aria-label="Chọn nguồn từ vựng cho Part 1"
                value={selectedPart1Source}
                onChange={(e) => setSelectedPart1Source(e.target.value)}
                className="mt-1.5 w-full px-2.5 py-1.5 text-xs bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
              >
                {lessonsWithVocab.length > 0 && (
                  <optgroup label={`Giáo án của lớp ${activeClass.name}`}>
                    <option value="lesson:all">
                      Tổng hợp tất cả Lesson của lớp ({uniqueLessonVocabCount} từ)
                    </option>
                    {lessonsWithVocab.map((les) => (
                      <option key={les.id} value={`lesson:${les.id}`}>
                        {les.unitLabel ? `${les.unitLabel} — ` : ''}
                        {les.title} ({les.vocabItems.length} từ)
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Bộ đề ôn tập chuẩn Prepare 3 (Có sẵn)">
                  {DICTATION_PACKS.map((pack) => (
                    <option key={pack.id} value={`pack:${pack.id}`}>
                      {pack.title} ({pack.items.length} từ)
                    </option>
                  ))}
                </optgroup>
                <option value="custom">Tự nhập danh sách từ mới (Soạn tay)...</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => void handleDeployPart1Exam()}
              disabled={deployingExam !== null}
              className="px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {selectedPart1Source === 'custom'
                ? 'Mở trình soạn từ'
                : deployingExam === 'part1'
                ? 'Đang giao...'
                : 'Giao Part 1 vào lớp'}
            </button>
          </div>

          <div className="bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#0F2744]">
                Part 2 · Bài tập vận dụng (V2, Word Bank, Trắc nghiệm &amp; Câu)
              </p>
              <select
                aria-label="Chọn nguồn đề cho Part 2"
                value={selectedPart2Source}
                onChange={(e) => setSelectedPart2Source(e.target.value)}
                className="mt-1.5 w-full px-2.5 py-1.5 text-xs bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
              >
                {lessonsWithVocab.length > 0 && (
                  <optgroup label={`Giáo án của lớp ${activeClass.name}`}>
                    <option value="lesson:all">
                      Tổng hợp tất cả Lesson của lớp ({uniqueLessonVocabCount} từ)
                    </option>
                    {lessonsWithVocab.map((les) => (
                      <option key={les.id} value={`lesson:${les.id}`}>
                        {les.unitLabel ? `${les.unitLabel} — ` : ''}
                        {les.title} ({les.vocabItems.length} từ)
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Phiếu Part 2 chuẩn 5 dạng (A–E)">
                  <option value="review:B">
                    Đề chuẩn Lớp B · Unit 1, 2 &amp; 4 (5 dạng A–E)
                  </option>
                  <option value="review:A">
                    Đề chuẩn Lớp A · Unit 1–2 (5 dạng A–E)
                  </option>
                </optgroup>
                <option value="custom">Tự soạn phiếu Worksheet mới...</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => void handleDeployPart2Exam()}
              disabled={deployingExam !== null}
              className="px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {selectedPart2Source === 'custom'
                ? 'Mở trình soạn phiếu'
                : deployingExam === 'part2'
                ? 'Đang tạo...'
                : 'Giao Part 2 vào lớp'}
            </button>
          </div>
        </div>
      </section>

      {/* Class Student Control Board */}
      <section className="bg-white border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm sm:text-base font-extrabold text-[#0F2744]">
              Bảng kiểm soát tiến độ học viên ({activeStudents.length} học viên)
            </h2>
            <p className="mt-0.5 text-xs text-[#5A6577]">
              Theo dõi em nào đã hoàn thành Worksheet, luyện từ vựng và em nào còn thiếu bài để nhắc nhở.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToClasses}
            className="text-xs font-bold text-[#0284C7] hover:underline self-start sm:self-auto whitespace-nowrap"
          >
            Quản lý sĩ số &amp; mã mời →
          </button>
        </div>

        {activeStudents.length === 0 ? (
          <div className="bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl p-5 text-xs sm:text-sm text-[#5A6577] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>
              Chưa có học viên nào tham gia lớp {activeClass.name}. Gửi mã mời{' '}
              <strong className="font-mono text-[#0F2744]">{activeClass.joinCode}</strong> cho học sinh để vào lớp.
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#DCE7F5] rounded-2xl">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#EFF6FF] border-b border-[#DCE7F5] text-xs font-bold text-[#334155]">
                  <th className="py-2.5 px-3.5">Học viên</th>
                  <th className="py-2.5 px-3.5">Phiếu Worksheet</th>
                  <th className="py-2.5 px-3.5">Điểm TB</th>
                  <th className="py-2.5 px-3.5">Luyện từ / Part 1</th>
                  <th className="py-2.5 px-3.5">Tình trạng</th>
                  <th className="py-2.5 px-3.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF6FF]">
                {studentControlRows.map((row) => (
                  <tr key={row.member.id} className="hover:bg-[#F8FBFF]">
                    <td className="py-2.5 px-3.5">
                      <p className="font-bold text-[#0F2744]">{row.member.studentName}</p>
                      {row.member.nickname && (
                        <p className="text-[11px] text-[#64748B]">{row.member.nickname}</p>
                      )}
                    </td>
                    <td className="py-2.5 px-3.5 tabular-nums text-[#334155]">
                      {row.wsSubmitted}/{row.wsTotal} phiếu
                    </td>
                    <td className="py-2.5 px-3.5 tabular-nums font-bold text-[#0F2744]">
                      {row.wsScorePct !== null ? `${row.wsScorePct}%` : '—'}
                    </td>
                    <td className="py-2.5 px-3.5 tabular-nums text-[#334155]">
                      {row.asgDone}/{row.asgTotal} bài xong
                    </td>
                    <td className="py-2.5 px-3.5">
                      {row.wsPendingGrade > 0 ? (
                        <span className="font-bold text-[#B45309]">
                          {row.wsPendingGrade} bài chờ chấm
                        </span>
                      ) : row.missingCount === 0 && (row.wsTotal > 0 || row.asgTotal > 0) ? (
                        <span className="font-bold text-[#059669]">Hoàn thành đủ</span>
                      ) : row.missingCount > 0 ? (
                        <span className="font-semibold text-[#5A6577]">
                          Còn {row.missingCount} bài chưa xong
                        </span>
                      ) : (
                        <span className="text-[#64748B]">Chưa có bài giao</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3.5 text-right">
                      {row.latestPendingWs ? (
                        <button
                          type="button"
                          onClick={() => onReviewWorksheet(row.latestPendingWs!)}
                          className="text-xs font-bold text-[#0284C7] hover:underline whitespace-nowrap"
                        >
                          Chấm ngay
                        </button>
                      ) : (
                        <span className="text-xs text-[#64748B]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 5-step Center Teaching Pipeline Strip */}
      <section className="bg-white border border-[#DCE7F5] rounded-2xl shadow-xs p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <h2 className="font-display text-sm font-extrabold text-[#0F2744]">
            Quy trình vận hành lớp học chuẩn Trung tâm
          </h2>
          <span className="text-xs text-[#64748B]">
            Giảng dạy → Luyện tập → Kiểm tra → Theo dõi
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {TEACHING_STAGES.map((stage) => (
            <div
              key={stage.step}
              className="bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl px-3.5 py-3"
            >
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-[#0284C7] tabular-nums">
                  {stage.step}
                </span>
                <p className="text-xs font-bold text-[#0F2744]">{stage.title}</p>
              </div>
              <p className="mt-1 text-[11px] text-[#5A6577] leading-relaxed">{stage.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {notice && (
        <div
          role="status"
          className="bg-[#ECFDF5] border border-[#6EE7B7] rounded-2xl px-4 py-3 text-xs sm:text-sm font-semibold text-[#065F46]"
        >
          {notice}
        </div>
      )}

      {/* Main Curriculum Flow: Lesson -> Linked Worksheet -> Linked Vocab Assignment */}
      <section className="bg-white border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F2744]">
              Lộ trình từng buổi học (Lesson & Bài tập đi kèm)
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-[#5A6577]">
              Mỗi Lesson kết nối trực tiếp với Phiếu Worksheet kiểm tra hiểu bài và Bài luyện từ vựng của buổi học đó.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => void handleSeedDemoUnit()}
              disabled={seedingDemo}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#065F46] bg-[#ECFDF5] border border-[#6EE7B7] hover:bg-[#D1FAE5] rounded-xl transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{seedingDemo ? 'Đang tạo Demo...' : 'Tạo Unit Demo'}</span>
            </button>
            {lessons.length > 0 && (
              <button
                type="button"
                onClick={() => void handleSeedCurriculum()}
                disabled={seeding}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{seeding ? 'Đang nạp...' : 'Đồng bộ bộ mẫu Prepare 3'}</span>
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-[#64748B] py-4">Đang tải lộ trình buổi học...</p>
        ) : lessons.length === 0 ? (
          <div className="border-2 border-dashed border-[#BFDBFE] bg-[#F8FBFF] rounded-2xl p-8 text-center">
            <BookOpen className="w-8 h-8 text-[#0284C7] mx-auto" />
            <h3 className="mt-3 font-display text-base font-extrabold text-[#0F2744]">
              Lớp {activeClass.name} chưa có giáo án Lesson nào
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-[#5A6577] max-w-lg mx-auto">
              Cô giáo có thể soạn buổi học mới hoặc nạp ngay trọn bộ 4 Lesson, 4 Worksheet và 2 Bài tập từ vựng chuẩn Prepare 3 để bắt đầu giảng dạy ngay.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onCreateLesson}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Tự soạn Lesson mới</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSeedCurriculum()}
                disabled={seeding}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                <span>{seeding ? 'Đang tạo giáo trình...' : 'Nạp giáo trình mẫu Prepare 3 (4 buổi)'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {lessons.map((lesson, index) => {
              const linkedWs = worksheets.filter((w) => w.lessonId === lesson.id);
              const linkedAsg = classAssignments.filter((a) => a.lessonId === lesson.id);
              const lessonUrl = buildLessonUrl(activeClass.id, lesson.id, true);
              const matchedGrammar = matchGrammarTopicForLessonText(
                `${lesson.unitLabel || ''} ${lesson.title} ${lesson.summary || ''}\n${lesson.content}`,
                effectiveGrammarTopics
              );
              const unitGroup = extractLessonUnitGroup(lesson);

              const unitShareLinks: Array<{
                key: string;
                partLabel: string;
                title: string;
                url: string;
                badgeClass: string;
              }> = [
                {
                  key: `link-les-${lesson.id}`,
                  partLabel: '1. Bài học',
                  title: 'Giáo án & Từ vựng trên lớp',
                  url: lessonUrl,
                  badgeClass: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]',
                },
              ];

              if (lesson.vocabItems.length > 0) {
                unitShareLinks.push(
                  {
                    key: `link-typ-${lesson.id}`,
                    partLabel: '2. Gõ từ',
                    title: `Luyện gõ từ (${lesson.vocabItems.length} từ)`,
                    url: buildLessonUrl(activeClass.id, lesson.id, true, 'typing'),
                    badgeClass: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
                  },
                  {
                    key: `link-dic-${lesson.id}`,
                    partLabel: '2. Nghe chép',
                    title: `Nghe chép chính tả (${lesson.vocabItems.length} từ)`,
                    url: buildLessonUrl(activeClass.id, lesson.id, true, 'dictation'),
                    badgeClass: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
                  }
                );
              }

              if (matchedGrammar) {
                unitShareLinks.push({
                  key: `link-gram-${lesson.id}-${matchedGrammar.id}`,
                  partLabel: '2. Ngữ pháp',
                  title: matchedGrammar.viTitle,
                  url: buildGrammarUrl(matchedGrammar.id, true, activeClass.id),
                  badgeClass: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
                });
              }

              for (const ws of linkedWs) {
                unitShareLinks.push({
                  key: `link-ws-${ws.id}`,
                  partLabel: '3. Worksheet',
                  title: ws.title,
                  url: buildWorksheetUrl(activeClass.id, ws.id, true),
                  badgeClass: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
                });
              }

              for (const asg of linkedAsg) {
                unitShareLinks.push({
                  key: `link-asg-${asg.id}`,
                  partLabel: '3. Bài giao',
                  title: asg.title,
                  url: buildAssignmentUrl(asg.id, true, asg.classId),
                  badgeClass: 'bg-[#EDE9FE] text-[#6D28D9] border-[#DDD6FE]',
                });
              }

              if (lesson.vocabItems.length > 0) {
                unitShareLinks.push(
                  {
                    key: `link-p1-${lesson.id}`,
                    partLabel: '3. Ôn Part 1',
                    title: `Chính tả 2 chữ đầu (${unitGroup.label})`,
                    url: buildReviewUrl(
                      'part1',
                      undefined,
                      true,
                      activeClass.id,
                      unitGroup.key,
                      lesson.id,
                      true
                    ),
                    badgeClass: 'bg-[#F3E8FF] text-[#7C3AED] border-[#E9D5FF]',
                  },
                  {
                    key: `link-p2-${lesson.id}`,
                    partLabel: '3. Ôn Part 2',
                    title: `Bài tập vận dụng (${unitGroup.label})`,
                    url: buildReviewUrl(
                      'part2',
                      undefined,
                      true,
                      activeClass.id,
                      unitGroup.key,
                      lesson.id,
                      true
                    ),
                    badgeClass: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]',
                  }
                );
              }

              const unitBundleText = [
                `${lesson.unitLabel ? `${lesson.unitLabel} — ` : ''}${lesson.title}`,
                ...unitShareLinks.map((item) => `- ${item.partLabel} (${item.title}): ${item.url}`),
              ].join('\n');

              return (
                <article
                  key={lesson.id}
                  className="border border-[#DCE7F5] rounded-2xl overflow-hidden bg-white shadow-xs"
                >
                  {/* Lesson Header Bar */}
                  <div className="bg-[#F8FBFF] px-4 sm:px-5 py-3.5 border-b border-[#DCE7F5] flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="mt-0.5 px-2.5 py-0.5 font-mono text-xs font-bold text-[#0369A1] bg-[#E0F2FE] border border-[#7DD3FC] rounded-lg tabular-nums shrink-0">
                        Buổi {String(index + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-[#334155]">
                            {lesson.unitLabel || 'Giáo án'}
                          </span>
                          <span className="text-[#CBD5E1]">·</span>
                          <span className="text-[#64748B] tabular-nums">
                            {lesson.vocabItems.length} từ trọng tâm
                          </span>
                          <span className="text-[#CBD5E1]">·</span>
                          <button
                            type="button"
                            onClick={() => void handleToggleLessonPublish(lesson)}
                            className={`font-bold hover:underline ${
                              lesson.status === 'published'
                                ? 'text-[#059669]'
                                : 'text-[#B45309]'
                            }`}
                          >
                            {lesson.status === 'published'
                              ? 'Đã đăng cho lớp'
                              : 'Bản nháp (bấm để đăng)'}
                          </button>
                        </div>
                        <h3 className="mt-0.5 font-display text-sm sm:text-base font-extrabold text-[#0F2744]">
                          {lesson.title}
                        </h3>
                        <p className="mt-0.5 text-xs text-[#5A6577] line-clamp-1">
                          <span className="font-bold text-[#0284C7]">
                            Ngữ pháp:{' '}
                            {
                              matchGrammarTopicForLessonText(
                                `${lesson.unitLabel || ''} ${lesson.title} ${lesson.summary || ''}\n${lesson.content}`,
                                effectiveGrammarTopics
                              ).viTitle
                            }
                          </span>
                          {lesson.summary
                            ? ` · ${sanitizeClassroomCopy(lesson.summary, classroomEnabled)}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditLesson(lesson)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Sửa Lesson</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onPreviewLesson(lesson)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Xem giáo án</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(lessonUrl, `les-${lesson.id}`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap"
                      >
                        {copiedKey === `les-${lesson.id}` ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#059669]" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Link</span>
                          </>
                        )}
                      </button>
                      {onPushLessonToClassroom && (
                        <button
                          type="button"
                          onClick={() => onPushLessonToClassroom(lesson)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-xl transition-colors whitespace-nowrap ${
                            lesson.classroomTopicId
                              ? 'text-[#065F46] bg-[#ECFDF5] border border-[#6EE7B7] hover:bg-[#D1FAE5]'
                              : 'text-[#0369A1] bg-[#E0F2FE] border border-[#7DD3FC] hover:bg-[#BAE6FD]'
                          }`}
                        >
                          <Layers className="w-3.5 h-3.5" />
                          <span>{lesson.classroomTopicId ? 'Đẩy lại Classroom' : 'Đẩy Classroom'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Linked Practice Column Split */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#DCE7F5]">
                    {/* Column 1: Linked Worksheets */}
                    <div className="p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F2744]">
                          <FileText className="w-3.5 h-3.5 text-[#0284C7]" />
                          <span>Phiếu Worksheet đi kèm ({linkedWs.length})</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onCreateWorksheetForLesson(lesson)}
                          className="text-xs font-bold text-[#0284C7] hover:underline whitespace-nowrap"
                        >
                          + Thêm Worksheet
                        </button>
                      </div>

                      {linkedWs.length === 0 ? (
                        <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#64748B]">
                          <span>Chưa có Worksheet gắn với buổi học này.</span>
                          <button
                            type="button"
                            onClick={() => onCreateWorksheetForLesson(lesson)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Tạo Worksheet cho Lesson</span>
                          </button>
                        </div>
                      ) : (
                        <ul className="divide-y divide-[#EFF6FF]">
                          {linkedWs.map((ws) => {
                            const subs = worksheetSubsMap[ws.id] || [];
                            const pending = subs.filter((s) => s.status === 'submitted').length;
                            return (
                              <li
                                key={ws.id}
                                className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs sm:text-sm font-bold text-[#0F2744] truncate">
                                    {ws.title}
                                  </p>
                                  <p className="text-[11px] text-[#64748B] tabular-nums">
                                    {ws.questions.length} câu · {ws.totalPoints} điểm ·{' '}
                                    {subs.length} nộp
                                    {pending > 0 ? ` (${pending} chờ chấm)` : ''} ·{' '}
                                    <button
                                      type="button"
                                      onClick={() => void handleToggleWorksheetPublish(ws)}
                                      className={`font-bold hover:underline ${
                                        ws.status === 'published'
                                          ? 'text-[#059669]'
                                          : 'text-[#B45309]'
                                      }`}
                                    >
                                      {ws.status === 'published' ? 'Đã giao' : 'Bản nháp'}
                                    </button>
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => onReviewWorksheet(ws)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap"
                                  >
                                    <ClipboardCheck className="w-3.5 h-3.5" />
                                    <span>Chấm bài{pending > 0 ? ` (${pending})` : ''}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      copyText(
                                        buildWorksheetUrl(activeClass.id, ws.id, true),
                                        `ws-row-${ws.id}`
                                      )
                                    }
                                    title="Chép link Worksheet"
                                    className="p-1.5 text-[#64748B] hover:text-[#0369A1] hover:bg-[#EFF6FF] rounded-lg"
                                  >
                                    {copiedKey === `ws-row-${ws.id}` ? (
                                      <Check className="w-3.5 h-3.5 text-[#059669]" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onEditWorksheet(ws)}
                                    title="Sửa Worksheet"
                                    className="p-1.5 text-[#64748B] hover:text-[#0369A1] hover:bg-[#EFF6FF] rounded-lg"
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

                    {/* Column 2: Linked Vocab Assignments */}
                    <div className="p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F2744]">
                          <Layers className="w-3.5 h-3.5 text-[#0284C7]" />
                          <span>Bài luyện từ vựng đi kèm ({linkedAsg.length})</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onCreateAssignmentForLesson(lesson)}
                          className="text-xs font-bold text-[#0284C7] hover:underline whitespace-nowrap"
                        >
                          + Giao từ vựng
                        </button>
                      </div>

                      {linkedAsg.length === 0 ? (
                        <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#64748B]">
                          <span>Chưa có bài luyện từ vựng gắn với Lesson này.</span>
                          <button
                            type="button"
                            onClick={() => onCreateAssignmentForLesson(lesson)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto"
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
                        <ul className="divide-y divide-[#EFF6FF]">
                          {linkedAsg.map((asg) => {
                            const asgUrl = buildAssignmentUrl(asg.id, true, asg.classId);
                            const subs = assignmentSubsMap[asg.id] || [];
                            const doneCount = subs.filter((s) => s.completed).length;
                            return (
                              <li
                                key={asg.id}
                                className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs sm:text-sm font-bold text-[#0F2744] truncate">
                                    {asg.title}
                                  </p>
                                  <p className="text-[11px] text-[#64748B] tabular-nums">
                                    {asg.items.length} từ · {doneCount}/{activeStudentsCount} xong ·{' '}
                                    <button
                                      type="button"
                                      onClick={() => void handleToggleAssignmentOpen(asg)}
                                      className={`font-bold hover:underline ${
                                        asg.status === 'open'
                                          ? 'text-[#059669]'
                                          : 'text-[#64748B]'
                                      }`}
                                    >
                                      {asg.status === 'open' ? 'Đang mở' : 'Đã đóng'}
                                    </button>
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => onInspectAssignment(asg)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap"
                                  >
                                    <Users className="w-3.5 h-3.5" />
                                    <span>Kết quả ({subs.length})</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => copyText(asgUrl, `asg-${asg.id}`)}
                                    title="Chép link bài tập"
                                    className="p-1.5 text-[#64748B] hover:text-[#0369A1] hover:bg-[#EFF6FF] rounded-lg"
                                  >
                                    {copiedKey === `asg-${asg.id}` ? (
                                      <Check className="w-3.5 h-3.5 text-[#059669]" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onEditAssignment(asg)}
                                    title="Sửa bài tập từ vựng"
                                    className="p-1.5 text-[#64748B] hover:text-[#0369A1] hover:bg-[#EFF6FF] rounded-lg"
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

                  {/* Per-Part Shareable Student Links for This Unit */}
                  <div className="border-t border-[#DCE7F5] bg-[#F8FBFF]/80 px-4 sm:px-5 py-3.5 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0F2744]">
                        <Link2 className="w-3.5 h-3.5 text-[#0284C7]" />
                        <span>
                          Link gửi học sinh theo từng phần ({unitShareLinks.length} phần)
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(unitBundleText, `bundle-${lesson.id}`)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold text-[#0369A1] bg-white hover:bg-[#E0F2FE] border border-[#BFDBFE] rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto"
                      >
                        {copiedKey === `bundle-${lesson.id}` ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#059669]" />
                            <span>Đã chép trọn bộ Unit</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Chép tất cả link Unit</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {unitShareLinks.map((linkItem) => (
                        <div
                          key={linkItem.key}
                          className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 bg-white border border-[#DCE7F5] rounded-xl px-2.5 py-1.5"
                        >
                          <div className="flex items-center gap-2 min-w-0 sm:w-[270px] shrink-0">
                            <span
                              className={`px-2 py-0.5 text-[11px] font-bold border rounded-md whitespace-nowrap shrink-0 ${linkItem.badgeClass}`}
                            >
                              {linkItem.partLabel}
                            </span>
                            <span
                              title={linkItem.title}
                              className="text-xs font-semibold text-[#0F2744] truncate"
                            >
                              {linkItem.title}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 flex-1 min-w-0">
                            <input
                              type="text"
                              readOnly
                              value={linkItem.url}
                              onClick={(e) => e.currentTarget.select()}
                              aria-label={`Link ${linkItem.partLabel} - ${linkItem.title}`}
                              className="flex-1 min-w-0 px-2 py-1 text-[11px] font-mono text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:border-[#0EA5E9] outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => copyText(linkItem.url, linkItem.key)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-lg transition-colors whitespace-nowrap shrink-0"
                            >
                              {copiedKey === linkItem.key ? (
                                <>
                                  <Check className="w-3 h-3 text-[#059669]" />
                                  <span>Đã chép</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Chép</span>
                                </>
                              )}
                            </button>
                            <a
                              href={linkItem.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Mở link ở tab mới"
                              className="p-1.5 text-[#64748B] hover:text-[#0369A1] hover:bg-[#EFF6FF] rounded-lg shrink-0"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Unlinked Class Worksheets / Assignments */}
      {(unlinkedWorksheets.length > 0 || unlinkedAssignments.length > 0) && (
        <section className="bg-white border-2 border-[#BFDBFE] rounded-3xl shadow-sm p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm sm:text-base font-extrabold text-[#0F2744]">
                Bài kiểm tra &amp; Worksheet tổng hợp của lớp
              </h2>
              <p className="text-xs text-[#5A6577]">
                Bao gồm phiếu Part 1–2 đã giao cho cả lớp hoặc các bài tập chưa gắn vào từng buổi học.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {unlinkedWorksheets.length > 0 && (
              <div className="border border-[#DCE7F5] rounded-2xl divide-y divide-[#EFF6FF] overflow-hidden">
                {unlinkedWorksheets.map((ws) => {
                  const subs = worksheetSubsMap[ws.id] || [];
                  const pending = subs.filter((s) => s.status === 'submitted').length;
                  const wsUrl = buildWorksheetUrl(activeClass.id, ws.id, true);
                  return (
                    <div
                      key={ws.id}
                      className="px-4 py-3 space-y-2 text-xs hover:bg-[#F8FBFF]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-[#0F2744] truncate">{ws.title}</p>
                          <p className="text-[#64748B] tabular-nums">
                            {ws.questions.length} câu · {subs.length} nộp
                            {pending > 0 ? ` (${pending} chờ chấm)` : ''} ·{' '}
                            <button
                              type="button"
                              onClick={() => void handleToggleWorksheetPublish(ws)}
                              className={`font-bold hover:underline ${
                                ws.status === 'published' ? 'text-[#059669]' : 'text-[#B45309]'
                              }`}
                            >
                              {ws.status === 'published' ? 'Đã giao' : 'Bản nháp'}
                            </button>
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onReviewWorksheet(ws)}
                            className="px-2.5 py-1 font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl whitespace-nowrap"
                          >
                            Chấm bài{pending > 0 ? ` (${pending})` : ''}
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditWorksheet(ws)}
                            className="px-2.5 py-1 font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl whitespace-nowrap"
                          >
                            Sửa
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          readOnly
                          value={wsUrl}
                          onClick={(e) => e.currentTarget.select()}
                          aria-label={`Link ${ws.title}`}
                          className="flex-1 min-w-0 px-2 py-1 text-[11px] font-mono text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:border-[#0EA5E9] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => copyText(wsUrl, `unlinked-ws-${ws.id}`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-lg whitespace-nowrap shrink-0"
                        >
                          {copiedKey === `unlinked-ws-${ws.id}` ? (
                            <>
                              <Check className="w-3 h-3 text-[#059669]" />
                              <span>Đã chép</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Chép link</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {unlinkedAssignments.length > 0 && (
              <div className="border border-[#DCE7F5] rounded-2xl divide-y divide-[#EFF6FF] overflow-hidden">
                {unlinkedAssignments.map((asg) => {
                  const subs = assignmentSubsMap[asg.id] || [];
                  const doneCount = subs.filter((s) => s.completed).length;
                  const asgUrl = buildAssignmentUrl(asg.id, true, asg.classId);
                  return (
                    <div
                      key={asg.id}
                      className="px-4 py-3 space-y-2 text-xs hover:bg-[#F8FBFF]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-[#0F2744] truncate">{asg.title}</p>
                          <p className="text-[#64748B] tabular-nums">
                            {asg.items.length} từ · {doneCount}/{activeStudentsCount} xong ·{' '}
                            <button
                              type="button"
                              onClick={() => void handleToggleAssignmentOpen(asg)}
                              className={`font-bold hover:underline ${
                                asg.status === 'open' ? 'text-[#059669]' : 'text-[#64748B]'
                              }`}
                            >
                              {asg.status === 'open' ? 'Đang mở' : 'Đã đóng'}
                            </button>
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onInspectAssignment(asg)}
                            className="px-2.5 py-1 font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl whitespace-nowrap"
                          >
                            Kết quả ({subs.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditAssignment(asg)}
                            className="px-2.5 py-1 font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl whitespace-nowrap"
                          >
                            Sửa
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          readOnly
                          value={asgUrl}
                          onClick={(e) => e.currentTarget.select()}
                          aria-label={`Link ${asg.title}`}
                          className="flex-1 min-w-0 px-2 py-1 text-[11px] font-mono text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:border-[#0EA5E9] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => copyText(asgUrl, `unlinked-asg-${asg.id}`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-lg whitespace-nowrap shrink-0"
                        >
                          {copiedKey === `unlinked-asg-${asg.id}` ? (
                            <>
                              <Check className="w-3 h-3 text-[#059669]" />
                              <span>Đã chép</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Chép link</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
