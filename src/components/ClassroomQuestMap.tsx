import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileText,
  GraduationCap,
  Headphones,
  Images,
  Keyboard,
  Layers,
  List,
  Plus,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  AssignmentMode,
  ClassLesson,
  ClassWorksheet,
  CloudCompanionState,
  TeacherAssignment,
  UserRole,
  WorksheetSubmission,
} from '../utils/firestoreSync';
import { StudentClassroomTodoItem } from '../utils/googleClassroom';
import { CompanionGuidance } from '../utils/companion';
import { PracticeMode } from './Header';
import { speakEnglish } from '../utils/speech';

interface ClassroomQuestMapProps {
  classInfo: {
    id: string;
    name: string;
    subtitle: string;
  };
  lessons: ClassLesson[];
  worksheets: ClassWorksheet[];
  assignments: TeacherAssignment[];
  worksheetSubmissions: Record<string, WorksheetSubmission>;
  masteryMap: Record<string, boolean>;
  bestScores: Record<string, number>;
  companion: CloudCompanionState;
  guidance: CompanionGuidance;
  classContentLoading: boolean;
  role: UserRole;
  seedingClassCurriculum?: boolean;
  onSeedClassCurriculum?: (classId: string) => Promise<void>;
  onOpenLesson: (lesson: ClassLesson) => void;
  onOpenWorksheet: (worksheet: ClassWorksheet) => void;
  onOpenAssignment: (assignment: TeacherAssignment) => void;
  onPracticeLessonVocab?: (lesson: ClassLesson, mode?: PracticeMode) => void;
  onOpenReview?: (
    tab?: 'full' | 'part1' | 'part2' | 'boards',
    classLevel?: 'A' | 'B',
    classId?: string
  ) => void;
  classroomTasks?: StudentClassroomTodoItem[];
  isPrimaryClass?: boolean;
  onOpenAppUrl?: (relativeUrl: string) => void;
}

type HybridViewMode = 'flow' | 'list';
type FlowPhase = 'offline' | 'practice' | 'test';

interface FlatActivityItem {
  key: string;
  phase: FlowPhase;
  phaseLabel: string;
  kindLabel: string;
  title: string;
  subtitle: string;
  meta: string;
  completed: boolean;
  progressPercent: number;
  xpReward: number;
  ctaLabel: string;
  lesson?: ClassLesson;
  worksheet?: ClassWorksheet;
  submission?: WorksheetSubmission;
  assignment?: TeacherAssignment;
  classroomTask?: StudentClassroomTodoItem;
  reviewTab?: 'part1' | 'part2';
  masteredCount?: number;
  totalCount?: number;
  bestScore?: number;
}

interface UnitTrack {
  lesson: ClassLesson;
  lessonDone: boolean;
  practiceAssignments: TeacherAssignment[];
  testAssignments: TeacherAssignment[];
  unitWorksheets: ClassWorksheet[];
  vocabTotal: number;
  vocabMastered: number;
  unitDoneCount: number;
  unitTotalSteps: number;
}

const MODE_LABELS: Record<AssignmentMode, string> = {
  typing: 'Gõ từ',
  dictation: 'Nghe chính tả',
  choice: 'Trắc nghiệm',
  flashcards: 'Thẻ ghi nhớ',
};

function isTestAssignment(assignment: TeacherAssignment): boolean {
  const lower = assignment.title.toLowerCase();
  return (
    lower.includes('part 1') ||
    lower.includes('part 2') ||
    lower.includes('kiểm tra') ||
    lower.includes('đề tổng hợp')
  );
}

export function ClassroomQuestMap({
  classInfo,
  lessons,
  worksheets,
  assignments,
  worksheetSubmissions,
  masteryMap,
  bestScores,
  companion,
  guidance,
  classContentLoading,
  role,
  seedingClassCurriculum = false,
  onSeedClassCurriculum,
  onOpenLesson,
  onOpenWorksheet,
  onOpenAssignment,
  onPracticeLessonVocab,
  onOpenReview,
  classroomTasks = [],
  isPrimaryClass = true,
  onOpenAppUrl,
}: ClassroomQuestMapProps) {
  const [viewMode, setViewMode] = useState<HybridViewMode>('flow');
  const [speakingWordId, setSpeakingWordId] = useState<string | null>(null);

  const inferredClassLevel = useMemo<'A' | 'B'>(() => {
    const text = `${classInfo.name} ${classInfo.subtitle} ${lessons
      .map((l) => l.title)
      .join(' ')}`.toLowerCase();
    return text.includes('unit 4') || text.includes('lớp b') ? 'B' : 'A';
  }, [classInfo.name, classInfo.subtitle, lessons]);

  const isFlyersUnitReviewClass = useMemo(() => {
    const text = `${classInfo.name} ${classInfo.subtitle} ${lessons
      .map((l) => `${l.unitLabel} ${l.title}`)
      .join(' ')}`.toLowerCase();
    return (
      text.includes('prepare 3') ||
      text.includes('lớp a') ||
      text.includes('lớp b') ||
      text.includes('unit 1') ||
      text.includes('unit 2') ||
      text.includes('unit 4')
    );
  }, [classInfo.name, classInfo.subtitle, lessons]);

  const {
    unitTracks,
    standalonePracticeAssignments,
    standaloneTests,
    standaloneWorksheets,
    unmatchedClassroomTasks,
    showFallbackReviewPart1,
    showFallbackReviewPart2,
    phaseStats,
    allActivities,
  } = useMemo(() => {
    const placedWorksheetIds = new Set<string>();
    const placedAssignmentIds = new Set<string>();
    const consumedTaskKeys = new Set<string>();

    const taskKey = (t: StudentClassroomTodoItem) => `${t.courseId}:${t.courseWorkId}`;

    for (const lesson of lessons) {
      const m = classroomTasks.find((t) => t.matchedLessonId === lesson.id);
      if (m) consumedTaskKeys.add(taskKey(m));
    }
    for (const ws of worksheets) {
      const m = classroomTasks.find(
        (t) =>
          (ws.classroomCourseWorkId && t.courseWorkId === ws.classroomCourseWorkId) ||
          t.matchedWorksheetId === ws.id
      );
      if (m) consumedTaskKeys.add(taskKey(m));
    }
    for (const asg of assignments) {
      const m = classroomTasks.find(
        (t) =>
          (asg.classroomCourseWorkId && t.courseWorkId === asg.classroomCourseWorkId) ||
          t.matchedAssignmentId === asg.id
      );
      if (m) consumedTaskKeys.add(taskKey(m));
    }

    const tracks: UnitTrack[] = lessons.map((lesson) => {
      const unitWorksheets = worksheets.filter((ws) => {
        if (ws.lessonId === lesson.id && !placedWorksheetIds.has(ws.id)) {
          placedWorksheetIds.add(ws.id);
          return true;
        }
        return false;
      });

      const linkedAsgs = assignments.filter((asg) => {
        if (asg.lessonId === lesson.id && !placedAssignmentIds.has(asg.id)) {
          placedAssignmentIds.add(asg.id);
          return true;
        }
        return false;
      });

      const practiceAsgs = linkedAsgs.filter((a) => !isTestAssignment(a));
      const testAsgs = linkedAsgs.filter((a) => isTestAssignment(a));

      const lessonDone = companion.readLessonIds.includes(lesson.id);

      const vocabPool =
        lesson.vocabItems.length > 0
          ? lesson.vocabItems
          : practiceAsgs.flatMap((a) => a.items);
      const uniqueVocabIds = Array.from(new Set(vocabPool.map((v) => v.id)));
      const vocabMastered = uniqueVocabIds.filter((id) => masteryMap[id]).length;
      const vocabTotal = uniqueVocabIds.length;

      const practiceDone =
        practiceAsgs.length > 0
          ? practiceAsgs.every(
              (a) =>
                a.items.length > 0 && a.items.every((item) => Boolean(masteryMap[item.id]))
            )
          : vocabTotal > 0 && vocabMastered === vocabTotal;

      const checksCount = unitWorksheets.length + testAsgs.length;
      const checksDoneCount =
        unitWorksheets.filter((ws) => Boolean(worksheetSubmissions[ws.id])).length +
        testAsgs.filter(
          (a) => a.items.length > 0 && a.items.every((item) => Boolean(masteryMap[item.id]))
        ).length;

      const unitTotalSteps =
        1 + (vocabTotal > 0 || practiceAsgs.length > 0 ? 1 : 0) + checksCount;
      const unitDoneCount =
        (lessonDone ? 1 : 0) +
        ((vocabTotal > 0 || practiceAsgs.length > 0) && practiceDone ? 1 : 0) +
        checksDoneCount;

      return {
        lesson,
        lessonDone,
        practiceAssignments: practiceAsgs,
        testAssignments: testAsgs,
        unitWorksheets,
        vocabTotal,
        vocabMastered,
        unitDoneCount,
        unitTotalSteps,
      };
    });

    const restWorksheets = worksheets.filter((ws) => !placedWorksheetIds.has(ws.id));
    const restAssignments = assignments.filter((a) => !placedAssignmentIds.has(a.id));
    const restPractice = restAssignments.filter((a) => !isTestAssignment(a));
    const restTests = restAssignments.filter((a) => isTestAssignment(a));

    const extraTasks = classroomTasks.filter((task) => {
      if (consumedTaskKeys.has(taskKey(task))) return false;
      return task.matchedClassId === classInfo.id || (!task.matchedClassId && isPrimaryClass);
    });

    const hasDeployedPart1 = assignments.some((a) => a.title.toLowerCase().includes('part 1'));
    const hasDeployedPart2 = worksheets.some((w) => w.title.toLowerCase().includes('part 2'));

    const fallbackP1 = Boolean(
      onOpenReview && lessons.length > 0 && isFlyersUnitReviewClass && !hasDeployedPart1
    );
    const fallbackP2 = Boolean(
      onOpenReview && lessons.length > 0 && isFlyersUnitReviewClass && !hasDeployedPart2
    );

    // Phase stats across the entire class
    const offlineTotal = lessons.length;
    const offlineDone = lessons.filter((l) => companion.readLessonIds.includes(l.id)).length;

    const allClassVocabIds = new Set<string>();
    for (const l of lessons) {
      for (const v of l.vocabItems) allClassVocabIds.add(v.id);
    }
    for (const a of assignments) {
      if (!isTestAssignment(a)) {
        for (const v of a.items) allClassVocabIds.add(v.id);
      }
    }
    const vocabTotalCount = allClassVocabIds.size;
    const vocabMasteredCount = Array.from(allClassVocabIds).filter((id) => masteryMap[id]).length;

    const donePart1Fallback = companion.rewardedTaskIds.some((id) =>
      id.startsWith('review-p1-')
    );
    const donePart2Fallback = companion.rewardedTaskIds.some((id) =>
      id.startsWith('review-p2-')
    );

    const testAsgsAll = assignments.filter((a) => isTestAssignment(a));
    const testsTotal =
      worksheets.length +
      testAsgsAll.length +
      (fallbackP1 ? 1 : 0) +
      (fallbackP2 ? 1 : 0);
    const testsDone =
      worksheets.filter((ws) => Boolean(worksheetSubmissions[ws.id])).length +
      testAsgsAll.filter(
        (a) => a.items.length > 0 && a.items.every((item) => Boolean(masteryMap[item.id]))
      ).length +
      (fallbackP1 && donePart1Fallback ? 1 : 0) +
      (fallbackP2 && donePart2Fallback ? 1 : 0);

    // Build flat activity list for List mode & overall %
    const flat: FlatActivityItem[] = [];

    for (const track of tracks) {
      flat.push({
        key: `lesson-${track.lesson.id}`,
        phase: 'offline',
        phaseLabel: '01 · Trên lớp (Offline)',
        kindLabel: 'Bài học',
        title: track.lesson.title,
        subtitle:
          track.lesson.summary ||
          'Đọc lại ghi chú trên lớp, ngữ pháp và nghe phát âm từ vựng trọng tâm.',
        meta: `${track.lesson.unitLabel || 'Buổi học'} · ${track.lesson.vocabItems.length} từ`,
        completed: track.lessonDone,
        progressPercent: track.lessonDone ? 100 : 0,
        xpReward: 20,
        ctaLabel: track.lessonDone ? 'Xem lại bài học' : 'Mở bài học (+20 XP)',
        lesson: track.lesson,
      });

      for (const asg of track.practiceAssignments) {
        const total = asg.items.length;
        const mastered = asg.items.filter((i) => masteryMap[i.id]).length;
        const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
        const done = total > 0 && mastered === total;
        flat.push({
          key: `asg-${asg.id}`,
          phase: 'practice',
          phaseLabel: '02 · Ôn luyện (Online)',
          kindLabel: MODE_LABELS[asg.recommendedMode],
          title: asg.title,
          subtitle: asg.subtitle || 'Nghe phát âm, lật thẻ và gõ chính tả theo bộ từ bài học.',
          meta: `${MODE_LABELS[asg.recommendedMode]} · ${total} từ${
            asg.dueDate ? ` · Hạn ${asg.dueDate}` : ''
          }`,
          completed: done,
          progressPercent: pct,
          xpReward: 30,
          ctaLabel: done ? 'Ôn lại từ vựng' : 'Luyện từ ngay (+30 XP)',
          assignment: asg,
          masteredCount: mastered,
          totalCount: total,
          bestScore: bestScores[asg.id] || 0,
        });
      }

      for (const ws of track.unitWorksheets) {
        const sub = worksheetSubmissions[ws.id];
        const done = Boolean(sub);
        flat.push({
          key: `ws-${ws.id}`,
          phase: 'test',
          phaseLabel: '03 · Kiểm tra (Online)',
          kindLabel: 'Worksheet',
          title: ws.title,
          subtitle:
            ws.instructions || 'Trả lời câu hỏi và bấm Nộp bài để nhận điểm tự động.',
          meta: `${ws.questions.length} câu · ${ws.totalPoints} điểm${
            ws.dueDate ? ` · Hạn ${ws.dueDate}` : ''
          }`,
          completed: done,
          progressPercent: done ? 100 : 0,
          xpReward: 35,
          ctaLabel: done ? 'Xem điểm / Làm lại' : 'Làm Worksheet (+35 XP)',
          worksheet: ws,
          submission: sub,
        });
      }

      for (const asg of track.testAssignments) {
        const total = asg.items.length;
        const mastered = asg.items.filter((i) => masteryMap[i.id]).length;
        const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
        const done = total > 0 && mastered === total;
        flat.push({
          key: `asg-test-${asg.id}`,
          phase: 'test',
          phaseLabel: '03 · Kiểm tra (Online)',
          kindLabel: 'Kiểm tra chính tả',
          title: asg.title,
          subtitle: asg.subtitle || 'Nghe và gõ chính tả theo gợi ý 2 chữ cái đầu.',
          meta: `${MODE_LABELS[asg.recommendedMode]} · ${total} từ${
            asg.dueDate ? ` · Hạn ${asg.dueDate}` : ''
          }`,
          completed: done,
          progressPercent: pct,
          xpReward: 30,
          ctaLabel: done ? 'Xem lại / Thi lại' : 'Làm bài kiểm tra (+30 XP)',
          assignment: asg,
          masteredCount: mastered,
          totalCount: total,
          bestScore: bestScores[asg.id] || 0,
        });
      }
    }

    for (const asg of restPractice) {
      const total = asg.items.length;
      const mastered = asg.items.filter((i) => masteryMap[i.id]).length;
      const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
      const done = total > 0 && mastered === total;
      flat.push({
        key: `asg-${asg.id}`,
        phase: 'practice',
        phaseLabel: '02 · Ôn luyện (Online)',
        kindLabel: MODE_LABELS[asg.recommendedMode],
        title: asg.title,
        subtitle: asg.subtitle || 'Ôn tập từ vựng mở rộng của lớp.',
        meta: `${MODE_LABELS[asg.recommendedMode]} · ${total} từ${
          asg.dueDate ? ` · Hạn ${asg.dueDate}` : ''
        }`,
        completed: done,
        progressPercent: pct,
        xpReward: 30,
        ctaLabel: done ? 'Ôn lại từ vựng' : 'Luyện từ ngay (+30 XP)',
        assignment: asg,
        masteredCount: mastered,
        totalCount: total,
        bestScore: bestScores[asg.id] || 0,
      });
    }

    for (const ws of restWorksheets) {
      const sub = worksheetSubmissions[ws.id];
      const done = Boolean(sub);
      flat.push({
        key: `ws-${ws.id}`,
        phase: 'test',
        phaseLabel: '03 · Kiểm tra (Online)',
        kindLabel: 'Worksheet',
        title: ws.title,
        subtitle: ws.instructions || 'Bài kiểm tra tổng hợp kiến thức của lớp.',
        meta: `${ws.questions.length} câu · ${ws.totalPoints} điểm${
          ws.dueDate ? ` · Hạn ${ws.dueDate}` : ''
        }`,
        completed: done,
        progressPercent: done ? 100 : 0,
        xpReward: 35,
        ctaLabel: done ? 'Xem điểm / Làm lại' : 'Làm bài kiểm tra (+35 XP)',
        worksheet: ws,
        submission: sub,
      });
    }

    for (const asg of restTests) {
      const total = asg.items.length;
      const mastered = asg.items.filter((i) => masteryMap[i.id]).length;
      const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
      const done = total > 0 && mastered === total;
      flat.push({
        key: `asg-test-${asg.id}`,
        phase: 'test',
        phaseLabel: '03 · Kiểm tra (Online)',
        kindLabel: 'Kiểm tra chính tả',
        title: asg.title,
        subtitle: asg.subtitle || 'Nghe và gõ chính tả tổng hợp từ các bài đã học của lớp.',
        meta: `${MODE_LABELS[asg.recommendedMode]} · ${total} từ${
          asg.dueDate ? ` · Hạn ${asg.dueDate}` : ''
        }`,
        completed: done,
        progressPercent: pct,
        xpReward: 30,
        ctaLabel: done ? 'Làm lại bài kiểm tra' : 'Vào kiểm tra ngay (+30 XP)',
        assignment: asg,
        masteredCount: mastered,
        totalCount: total,
        bestScore: bestScores[asg.id] || 0,
      });
    }

    if (fallbackP1) {
      flat.push({
        key: 'review-part1',
        phase: 'test',
        phaseLabel: '03 · Kiểm tra (Online)',
        kindLabel: 'Part 1 · Chính tả',
        title: 'Part 1 · Chính tả 2 chữ đầu',
        subtitle:
          'Nghe phát âm và điền từ vựng theo gợi ý 2 chữ cái đầu chuẩn cấu trúc kiểm tra trên lớp.',
        meta: `Phiếu Lớp ${inferredClassLevel} · Đạt ≥ 50% nhận XP`,
        completed: donePart1Fallback,
        progressPercent: donePart1Fallback ? 100 : 0,
        xpReward: 25,
        ctaLabel: donePart1Fallback ? 'Ôn lại Part 1' : 'Làm Part 1 (+25 XP)',
        reviewTab: 'part1',
      });
    }

    if (fallbackP2) {
      flat.push({
        key: 'review-part2',
        phase: 'test',
        phaseLabel: '03 · Kiểm tra (Online)',
        kindLabel: 'Part 2 · Vận dụng',
        title: 'Part 2 · Vận dụng tổng hợp (A–E)',
        subtitle:
          'Ôn động từ V2, cặp từ đồng/trái nghĩa, điền đoạn văn, trắc nghiệm & dịch câu.',
        meta: `Phiếu Lớp ${inferredClassLevel} · 5 dạng bài A–E · Có bản in A4`,
        completed: donePart2Fallback,
        progressPercent: donePart2Fallback ? 100 : 0,
        xpReward: 35,
        ctaLabel: donePart2Fallback ? 'Ôn lại Part 2' : 'Làm Part 2 (+35 XP)',
        reviewTab: 'part2',
      });
    }

    for (const task of extraTasks) {
      const done =
        task.submissionState === 'TURNED_IN' || task.submissionState === 'RETURNED';
      flat.push({
        key: `classroom-${task.courseId}-${task.courseWorkId}`,
        phase: 'test',
        phaseLabel: '03 · Kiểm tra (Online)',
        kindLabel: 'Nhiệm vụ lớp',
        title: task.title,
        subtitle: task.internalKindLabel
          ? `${task.courseName} · ${task.internalKindLabel}`
          : `Bài tập từ lớp ${task.courseName}`,
        meta: [
          task.submissionState === 'RETURNED'
            ? 'Đã chấm'
            : task.submissionState === 'TURNED_IN'
            ? 'Đã nộp'
            : 'Chưa nộp',
          task.dueDateLabel ? `Hạn ${task.dueDateLabel}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        completed: done,
        progressPercent: done ? 100 : 0,
        xpReward: 25,
        ctaLabel: done ? 'Xem lại bài tập' : 'Mở bài tập ngay',
        classroomTask: task,
      });
    }

    return {
      unitTracks: tracks,
      standalonePracticeAssignments: restPractice,
      standaloneTests: restTests,
      standaloneWorksheets: restWorksheets,
      unmatchedClassroomTasks: extraTasks,
      showFallbackReviewPart1: fallbackP1,
      showFallbackReviewPart2: fallbackP2,
      phaseStats: {
        offlineDone,
        offlineTotal,
        vocabMasteredCount,
        vocabTotalCount,
        testsDone,
        testsTotal,
      },
      allActivities: flat,
    };
  }, [
    lessons,
    worksheets,
    assignments,
    classroomTasks,
    classInfo.id,
    isPrimaryClass,
    companion.readLessonIds,
    companion.rewardedTaskIds,
    masteryMap,
    bestScores,
    worksheetSubmissions,
    onOpenReview,
    inferredClassLevel,
    isFlyersUnitReviewClass,
  ]);

  const completedActivitiesCount = useMemo(
    () => allActivities.filter((item) => item.completed).length,
    [allActivities]
  );

  const overallPercent =
    allActivities.length > 0
      ? Math.round((completedActivitiesCount / allActivities.length) * 100)
      : 0;

  const nextActionItem = useMemo(() => {
    if (guidance.targetLesson) {
      return allActivities.find((a) => a.lesson?.id === guidance.targetLesson?.id) || null;
    }
    if (guidance.targetWorksheet) {
      return (
        allActivities.find((a) => a.worksheet?.id === guidance.targetWorksheet?.id) || null
      );
    }
    if (guidance.targetAssignment) {
      return (
        allActivities.find((a) => a.assignment?.id === guidance.targetAssignment?.id) || null
      );
    }
    return allActivities.find((a) => !a.completed) || allActivities[0] || null;
  }, [guidance, allActivities]);

  const launchActivity = (item: FlatActivityItem) => {
    if (item.lesson) {
      onOpenLesson(item.lesson);
    } else if (item.worksheet) {
      onOpenWorksheet(item.worksheet);
    } else if (item.assignment) {
      onOpenAssignment(item.assignment);
    } else if (item.reviewTab && onOpenReview) {
      onOpenReview(item.reviewTab, inferredClassLevel, classInfo.id);
    } else if (item.classroomTask?.internalUrl && onOpenAppUrl) {
      onOpenAppUrl(item.classroomTask.internalUrl);
    }
  };

  const handleSpeakPreviewWord = (wordId: string, wordEn: string) => {
    setSpeakingWordId(wordId);
    speakEnglish(wordEn);
  };

  const hasClassWideTests =
    standalonePracticeAssignments.length > 0 ||
    standaloneWorksheets.length > 0 ||
    standaloneTests.length > 0 ||
    showFallbackReviewPart1 ||
    showFallbackReviewPart2 ||
    unmatchedClassroomTasks.length > 0;

  return (
    <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl p-5 sm:p-6 space-y-6 shadow-xs">
      {/* Top Class Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#EAE2CF]">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="relative w-12 h-12 shrink-0">
            <svg viewBox="0 0 48 48" className="w-full h-full -rotate-90" aria-hidden="true">
              <circle cx="24" cy="24" r="19" fill="none" stroke="#EFE8D8" strokeWidth="5" />
              <circle
                cx="24"
                cy="24"
                r="19"
                fill="none"
                stroke="#158D64"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 19}
                strokeDashoffset={2 * Math.PI * 19 * (1 - overallPercent / 100)}
                className="transition-[stroke-dashoffset] duration-300"
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center font-display text-[11px] font-extrabold text-[#182945] tabular-nums">
              {overallPercent}%
            </span>
          </div>

          <div>
            <h3 className="font-display text-xl font-bold text-[#182945]">{classInfo.name}</h3>
            <p className="text-xs sm:text-sm text-[#64748B] mt-0.5 tabular-nums">
              {classInfo.subtitle} · Hoàn thành {completedActivitiesCount}/{allActivities.length}{' '}
              hoạt động
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto shrink-0">
          {onOpenReview && isFlyersUnitReviewClass && allActivities.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenReview('boards', inferredClassLevel, classInfo.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#182945] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap"
            >
              <Images className="w-3.5 h-3.5 text-[#158D64]" />
              <span>Ảnh bảng lớp (19)</span>
            </button>
          )}

          <div
            role="group"
            aria-label="Chế độ xem lộ trình lớp"
            className="inline-flex items-center gap-1 p-1 bg-[#F3EDE0] rounded-2xl shrink-0"
          >
            <button
              type="button"
              onClick={() => setViewMode('flow')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                viewMode === 'flow'
                  ? 'bg-[#FFFDF8] text-[#1769AA] shadow-xs'
                  : 'text-[#475569] hover:text-[#182945]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Luồng Học – Ôn – Thi</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                viewMode === 'list'
                  ? 'bg-[#FFFDF8] text-[#1769AA] shadow-xs'
                  : 'text-[#475569] hover:text-[#182945]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Danh sách ({allActivities.length})</span>
            </button>
          </div>
        </div>
      </div>

      {classContentLoading ? (
        <p className="text-sm text-[#64748B] py-6">Đang tải lộ trình học của lớp...</p>
      ) : allActivities.length === 0 ? (
        <div className="py-6 space-y-3">
          <p className="text-xs sm:text-sm text-[#64748B]">
            Chưa có bài học, Worksheet hay bài tập nào được đăng trong lớp này.
          </p>
          {role === 'teacher' && onSeedClassCurriculum && (
            <button
              type="button"
              disabled={seedingClassCurriculum}
              onClick={() => void onSeedClassCurriculum(classInfo.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {seedingClassCurriculum
                  ? 'Đang nạp bộ bài học Prepare 3...'
                  : 'Nạp nhanh 4 bài học, Worksheet & Bài tập Prepare 3'}
              </span>
            </button>
          )}
        </div>
      ) : viewMode === 'flow' ? (
        <div className="space-y-6">
          {/* 3-Phase Hybrid Cycle Overview Strip (Offline -> Online Practice -> Online Testing) */}
          <div className="rounded-2xl border border-[#E6DEC8] bg-[#FBF8F1] overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#E6DEC8]">
              <div className="p-4 flex items-start gap-3">
                <span className="w-8 h-8 rounded-xl bg-[#E8F3FC] text-[#1769AA] font-mono text-xs font-bold flex items-center justify-center shrink-0">
                  01
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <GraduationCap className="w-3.5 h-3.5 text-[#1769AA] shrink-0" />
                    <p className="text-xs font-bold text-[#182945]">Học trên lớp (Offline)</p>
                  </div>
                  <p className="mt-1 text-xs text-[#475569] leading-relaxed">
                    Đọc lại ghi chú bài giảng, ngữ pháp &amp; từ trọng tâm cô dạy trên lớp.
                  </p>
                  <p className="mt-1.5 text-[11px] font-semibold text-[#1769AA] tabular-nums">
                    Đã ôn {phaseStats.offlineDone}/{phaseStats.offlineTotal} buổi học
                  </p>
                </div>
              </div>

              <div className="p-4 flex items-start gap-3">
                <span className="w-8 h-8 rounded-xl bg-[#E7F7EF] text-[#158D64] font-mono text-xs font-bold flex items-center justify-center shrink-0">
                  02
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Headphones className="w-3.5 h-3.5 text-[#158D64] shrink-0" />
                    <p className="text-xs font-bold text-[#182945]">Ôn luyện ở nhà (Online)</p>
                  </div>
                  <p className="mt-1 text-xs text-[#475569] leading-relaxed">
                    Nghe phát âm chuẩn, lật thẻ nhớ, gõ từ &amp; nghe chính tả mỗi ngày.
                  </p>
                  <p className="mt-1.5 text-[11px] font-semibold text-[#158D64] tabular-nums">
                    Thuộc {phaseStats.vocabMasteredCount}/{phaseStats.vocabTotalCount} từ trọng tâm
                  </p>
                </div>
              </div>

              <div className="p-4 flex items-start gap-3">
                <span className="w-8 h-8 rounded-xl bg-[#FEF3DE] text-[#B45309] font-mono text-xs font-bold flex items-center justify-center shrink-0">
                  03
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <ClipboardCheck className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                    <p className="text-xs font-bold text-[#182945]">Kiểm tra &amp; Chấm bài (Online)</p>
                  </div>
                  <p className="mt-1 text-xs text-[#475569] leading-relaxed">
                    Làm Worksheet, Part 1–2 chấm tự động và xem nhận xét của cô.
                  </p>
                  <p className="mt-1.5 text-[11px] font-semibold text-[#B45309] tabular-nums">
                    Hoàn thành {phaseStats.testsDone}/{phaseStats.testsTotal} bài kiểm tra
                  </p>
                </div>
              </div>
            </div>

            {nextActionItem && (
              <div className="px-4 py-3 bg-[#EEF6FD] border-t border-[#D3E5F7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-[#1769AA] shrink-0" />
                  <p className="text-xs sm:text-sm text-[#182945] truncate">
                    <span className="font-semibold text-[#1769AA]">Bước tiếp theo: </span>
                    <span className="font-bold">{nextActionItem.title}</span>
                  </p>
                </div>
                {nextActionItem.classroomTask &&
                !(nextActionItem.classroomTask.internalUrl && onOpenAppUrl) ? (
                  <a
                    href={
                      nextActionItem.classroomTask.externalUrl ||
                      nextActionItem.classroomTask.alternateLink ||
                      '#'
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>{nextActionItem.ctaLabel}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => launchActivity(nextActionItem)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>{nextActionItem.ctaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Unit-by-Unit Tracks: Offline Class -> Online Vocab Practice -> Online Worksheet/Test */}
          {unitTracks.length > 0 && (
            <div className="space-y-5">
              {unitTracks.map((track, unitIdx) => {
                const { lesson } = track;
                const unitPercent =
                  track.unitTotalSteps > 0
                    ? Math.round((track.unitDoneCount / track.unitTotalSteps) * 100)
                    : 0;

                return (
                  <section
                    key={lesson.id}
                    aria-label={lesson.title}
                    className="rounded-2xl border border-[#E6DEC8] bg-[#FBF8F1] overflow-hidden"
                  >
                    {/* Unit Header */}
                    <div className="px-4 sm:px-5 py-3.5 bg-[#F6EFE0]/85 border-b border-[#E6DEC8] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[#1769AA]">
                          Chủ đề {unitIdx + 1} · {lesson.unitLabel || 'Buổi học trên lớp'}
                          {lesson.status === 'draft' ? ' · Bản nháp' : ''}
                        </p>
                        <h4 className="mt-0.5 font-display text-base sm:text-lg font-bold text-[#182945] leading-snug">
                          {lesson.title}
                        </h4>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right tabular-nums">
                          <p className="text-xs font-bold text-[#182945]">
                            {track.unitDoneCount}/{track.unitTotalSteps} bước
                          </p>
                          <p className="text-[11px] text-[#64748B]">Tiến độ {unitPercent}%</p>
                        </div>
                        <div className="w-20 h-2 bg-[#E6DEC8] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-[width] duration-300 ${
                              unitPercent === 100 ? 'bg-[#158D64]' : 'bg-[#1769AA]'
                            }`}
                            style={{ width: `${unitPercent}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* 3-Step Hybrid Grid inside the Unit */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-[#E6DEC8]">
                      {/* STEP 1: OFFLINE LESSON & VOCAB PREVIEW */}
                      <div className="p-4 sm:p-5 flex flex-col justify-between gap-4 bg-[#FFFDF8]">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1769AA]">
                              <BookOpen className="w-4 h-4 shrink-0" />
                              <span>1. Bài trên lớp (Offline)</span>
                            </span>
                            {track.lessonDone ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#158D64]">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Đã ôn (+20 XP)</span>
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold text-[#64748B]">
                                Chưa đọc
                              </span>
                            )}
                          </div>

                          <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                            {lesson.summary ||
                              'Đọc lại tóm tắt kiến thức ngữ pháp và nghe phát âm từ mới cô đã dạy trên lớp.'}
                          </p>

                          {lesson.vocabItems.length > 0 && (
                            <div className="pt-1 space-y-1.5">
                              <p className="text-[11px] font-semibold text-[#64748B]">
                                Nghe nhanh từ vựng ({lesson.vocabItems.length} từ):
                              </p>
                              <div className="grid grid-cols-2 gap-1.5">
                                {lesson.vocabItems.slice(0, 4).map((word) => {
                                  const isSpeaking = speakingWordId === word.id;
                                  return (
                                    <button
                                      key={word.id}
                                      type="button"
                                      onClick={() => handleSpeakPreviewWord(word.id, word.en)}
                                      className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl border text-left transition-colors ${
                                        isSpeaking
                                          ? 'bg-[#E8F3FC] border-[#1769AA]/45 text-[#1769AA]'
                                          : 'bg-[#FBF8F1] border-[#EAE2CF] hover:border-[#1769AA]/40 text-[#182945]'
                                      }`}
                                    >
                                      <span className="min-w-0">
                                        <span className="block text-xs font-bold truncate">
                                          {word.en}
                                        </span>
                                        <span className="block text-[10px] text-[#64748B] truncate">
                                          {word.vi}
                                        </span>
                                      </span>
                                      <Volume2 className="w-3.5 h-3.5 shrink-0 text-[#1769AA]" />
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenLesson(lesson)}
                          className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                            track.lessonDone
                              ? 'bg-[#F3EDE0] hover:bg-[#EAE1CE] text-[#182945]'
                              : 'bg-[#1769AA] hover:bg-[#12558B] text-white'
                          }`}
                        >
                          <span>
                            {track.lessonDone ? 'Đọc lại bài học' : 'Mở bài học (+20 XP)'}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* STEP 2: ONLINE VOCAB PRACTICE */}
                      <div className="p-4 sm:p-5 flex flex-col justify-between gap-4 bg-[#FFFDF8]">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#158D64]">
                              <Keyboard className="w-4 h-4 shrink-0" />
                              <span>2. Ôn luyện ở nhà (Online)</span>
                            </span>
                            {track.vocabTotal > 0 && (
                              <span className="text-[11px] font-bold text-[#158D64] tabular-nums">
                                {track.vocabMastered}/{track.vocabTotal} từ
                              </span>
                            )}
                          </div>

                          {track.practiceAssignments.length > 0 ? (
                            <div className="space-y-3">
                              {track.practiceAssignments.map((asg) => {
                                const total = asg.items.length;
                                const mastered = asg.items.filter((i) => masteryMap[i.id]).length;
                                const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
                                const done = total > 0 && mastered === total;
                                const best = bestScores[asg.id] || 0;

                                return (
                                  <div
                                    key={asg.id}
                                    className="space-y-2 pb-3 border-b border-[#EAE2CF] last:border-b-0 last:pb-0"
                                  >
                                    <p className="text-xs sm:text-sm font-bold text-[#182945] leading-snug">
                                      {asg.title}
                                    </p>
                                    <p className="text-xs text-[#64748B] tabular-nums">
                                      {MODE_LABELS[asg.recommendedMode]} · Thuộc {mastered}/{total} ·
                                      Cao nhất {best}
                                    </p>
                                    <div className="h-1.5 w-full bg-[#EFE8D8] rounded-full overflow-hidden">
                                      <div
                                        className="h-full rounded-full bg-[#158D64] transition-[width] duration-200"
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => onOpenAssignment(asg)}
                                      className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                                        done
                                          ? 'bg-[#F3EDE0] hover:bg-[#EAE1CE] text-[#182945]'
                                          : 'bg-[#158D64] hover:bg-[#0F7652] text-white'
                                      }`}
                                    >
                                      <span>
                                        {done ? 'Ôn lại bài từ vựng' : 'Luyện từ ngay (+30 XP)'}
                                      </span>
                                      <ArrowRight className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          ) : lesson.vocabItems.length > 0 && onPracticeLessonVocab ? (
                            <div className="space-y-3">
                              <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                                Luyện thuộc mặt chữ và nghe chính tả {lesson.vocabItems.length} từ
                                vựng của bài học này trước khi làm bài kiểm tra.
                              </p>
                              <div className="h-1.5 w-full bg-[#EFE8D8] rounded-full overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[#158D64] transition-[width] duration-200"
                                  style={{
                                    width: `${
                                      track.vocabTotal > 0
                                        ? Math.round((track.vocabMastered / track.vocabTotal) * 100)
                                        : 0
                                    }%`,
                                  }}
                                />
                              </div>
                            </div>
                          ) : (
                            <p className="text-xs text-[#64748B] leading-relaxed">
                              Mở bài giảng để xem chi tiết nội dung ghi chú buổi học trên lớp.
                            </p>
                          )}
                        </div>

                        {track.practiceAssignments.length === 0 &&
                          lesson.vocabItems.length > 0 &&
                          onPracticeLessonVocab && (
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => onPracticeLessonVocab(lesson, 'typing')}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white bg-[#158D64] hover:bg-[#0F7652] rounded-xl transition-colors whitespace-nowrap"
                              >
                                <Keyboard className="w-3.5 h-3.5 shrink-0" />
                                <span>Luyện gõ từ</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onPracticeLessonVocab(lesson, 'dictation')}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-[#182945] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap"
                              >
                                <Headphones className="w-3.5 h-3.5 text-[#1769AA] shrink-0" />
                                <span>Nghe chép</span>
                              </button>
                            </div>
                          )}
                      </div>

                      {/* STEP 3: ONLINE TESTING & GRADING */}
                      <div className="p-4 sm:p-5 flex flex-col justify-between gap-4 bg-[#FFFDF8]">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B45309]">
                              <FileText className="w-4 h-4 shrink-0" />
                              <span>3. Kiểm tra &amp; Nộp bài (Online)</span>
                            </span>
                          </div>

                          {track.unitWorksheets.length === 0 && track.testAssignments.length === 0 ? (
                            <p className="text-xs text-[#64748B] leading-relaxed">
                              Chưa có Worksheet riêng gắn vào bài này. Xem mục Kiểm tra tổng hợp bên
                              dưới nếu cô đã giao bài.
                            </p>
                          ) : (
                            <div className="space-y-3.5">
                              {track.unitWorksheets.map((ws) => {
                                const sub = worksheetSubmissions[ws.id];
                                const done = Boolean(sub);
                                return (
                                  <div
                                    key={ws.id}
                                    className="space-y-2 pb-3 border-b border-[#EAE2CF] last:border-b-0 last:pb-0"
                                  >
                                    <p className="text-xs sm:text-sm font-bold text-[#182945] leading-snug">
                                      {ws.title}
                                    </p>
                                    <p className="text-xs text-[#64748B] tabular-nums">
                                      {ws.questions.length} câu · {ws.totalPoints} điểm
                                      {ws.dueDate ? ` · Hạn ${ws.dueDate}` : ''}
                                    </p>

                                    {sub && (
                                      <div className="rounded-xl bg-[#E7F7EF] border border-[#158D64]/30 px-3 py-2 space-y-0.5">
                                        <p className="text-xs font-bold text-[#0F694A] tabular-nums">
                                          {sub.status === 'reviewed'
                                            ? `Cô đã chấm: ${sub.score}/${sub.maxScore} điểm`
                                            : `Đã nộp: ${sub.score}/${sub.maxScore} điểm`}
                                        </p>
                                        {sub.teacherFeedback && (
                                          <p className="text-[11px] text-[#182945] leading-snug">
                                            Nhận xét: {sub.teacherFeedback}
                                          </p>
                                        )}
                                      </div>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() => onOpenWorksheet(ws)}
                                      className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                                        done
                                          ? 'bg-[#F3EDE0] hover:bg-[#EAE1CE] text-[#182945]'
                                          : 'bg-[#D97706] hover:bg-[#B45309] text-white'
                                      }`}
                                    >
                                      <span>
                                        {done ? 'Xem điểm / Làm lại' : 'Làm Worksheet (+35 XP)'}
                                      </span>
                                      <ArrowRight className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                );
                              })}

                              {track.testAssignments.map((asg) => {
                                const total = asg.items.length;
                                const mastered = asg.items.filter((i) => masteryMap[i.id]).length;
                                const done = total > 0 && mastered === total;
                                const best = bestScores[asg.id] || 0;
                                return (
                                  <div
                                    key={asg.id}
                                    className="space-y-2 pb-3 border-b border-[#EAE2CF] last:border-b-0 last:pb-0"
                                  >
                                    <p className="text-xs sm:text-sm font-bold text-[#182945] leading-snug">
                                      {asg.title}
                                    </p>
                                    <p className="text-xs text-[#64748B] tabular-nums">
                                      Chính tả · {mastered}/{total} từ · Cao nhất {best}
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => onOpenAssignment(asg)}
                                      className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                                        done
                                          ? 'bg-[#F3EDE0] hover:bg-[#EAE1CE] text-[#182945]'
                                          : 'bg-[#D97706] hover:bg-[#B45309] text-white'
                                      }`}
                                    >
                                      <span>
                                        {done ? 'Làm lại bài kiểm tra' : 'Vào kiểm tra (+30 XP)'}
                                      </span>
                                      <ArrowRight className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </section>
                );
              })}
            </div>
          )}

          {/* Class-wide Comprehensive Tests & Standalone Practice */}
          {hasClassWideTests && (
            <section className="space-y-3 pt-2 border-t border-[#EAE2CF]">
              <div>
                <p className="text-xs font-bold text-[#6D28D9]">
                  Chặng Tổng ôn &amp; Kiểm tra toàn lớp
                </p>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Các bài kiểm tra tổng hợp từ nhiều buổi học trong lớp (Part 1 chính tả, Part 2 vận
                  dụng và bài tập mở rộng).
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {standalonePracticeAssignments.map((asg) => {
                  const total = asg.items.length;
                  const mastered = asg.items.filter((i) => masteryMap[i.id]).length;
                  const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
                  const done = total > 0 && mastered === total;
                  return (
                    <article
                      key={asg.id}
                      className="rounded-2xl border border-[#E6DEC8] bg-[#FBF8F1] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold text-[#158D64]">
                          Ôn luyện Online · {MODE_LABELS[asg.recommendedMode]} · {total} từ
                        </p>
                        <h5 className="font-display text-sm sm:text-base font-bold text-[#182945] leading-snug">
                          {asg.title}
                        </h5>
                        <p className="text-xs text-[#475569] line-clamp-2">{asg.subtitle}</p>
                        <div className="pt-1">
                          <div className="h-1.5 w-full bg-[#EFE8D8] rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#158D64]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenAssignment(asg)}
                        className={`w-full px-4 py-2.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                          done
                            ? 'bg-[#FFFDF8] border border-[#D8CEB8] text-[#182945]'
                            : 'bg-[#158D64] hover:bg-[#0F7652] text-white'
                        }`}
                      >
                        {done ? 'Ôn lại bài tập' : 'Luyện từ ngay (+30 XP)'}
                      </button>
                    </article>
                  );
                })}

                {standaloneTests.map((asg) => {
                  const total = asg.items.length;
                  const mastered = asg.items.filter((i) => masteryMap[i.id]).length;
                  const done = total > 0 && mastered === total;
                  const best = bestScores[asg.id] || 0;
                  return (
                    <article
                      key={asg.id}
                      className="rounded-2xl border border-[#E6DEC8] bg-[#FBF8F1] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold text-[#6D28D9] tabular-nums">
                          Kiểm tra Online · {total} từ · Cao nhất {best}
                        </p>
                        <h5 className="font-display text-sm sm:text-base font-bold text-[#182945] leading-snug">
                          {asg.title}
                        </h5>
                        <p className="text-xs text-[#475569] line-clamp-2">
                          {asg.subtitle || 'Nghe và gõ chính tả theo gợi ý 2 chữ cái đầu.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenAssignment(asg)}
                        className={`w-full px-4 py-2.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                          done
                            ? 'bg-[#FFFDF8] border border-[#D8CEB8] text-[#182945]'
                            : 'bg-[#6D28D9] hover:bg-[#5B21B6] text-white'
                        }`}
                      >
                        {done ? 'Làm lại bài kiểm tra' : 'Vào kiểm tra ngay (+30 XP)'}
                      </button>
                    </article>
                  );
                })}

                {standaloneWorksheets.map((ws) => {
                  const sub = worksheetSubmissions[ws.id];
                  const done = Boolean(sub);
                  return (
                    <article
                      key={ws.id}
                      className="rounded-2xl border border-[#E6DEC8] bg-[#FBF8F1] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold text-[#B45309] tabular-nums">
                          Kiểm tra Online · {ws.questions.length} câu · {ws.totalPoints} điểm
                        </p>
                        <h5 className="font-display text-sm sm:text-base font-bold text-[#182945] leading-snug">
                          {ws.title}
                        </h5>
                        <p className="text-xs text-[#475569] line-clamp-2">
                          {ws.instructions || 'Hoàn thành các câu hỏi rồi bấm Nộp bài để nhận điểm.'}
                        </p>
                        {sub && (
                          <p className="text-xs font-bold text-[#0F694A] tabular-nums">
                            Đã nộp: {sub.score}/{sub.maxScore} điểm
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenWorksheet(ws)}
                        className={`w-full px-4 py-2.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                          done
                            ? 'bg-[#FFFDF8] border border-[#D8CEB8] text-[#182945]'
                            : 'bg-[#D97706] hover:bg-[#B45309] text-white'
                        }`}
                      >
                        {done ? 'Xem điểm / Làm lại' : 'Làm bài kiểm tra (+35 XP)'}
                      </button>
                    </article>
                  );
                })}

                {showFallbackReviewPart1 && onOpenReview && (
                  <article className="rounded-2xl border border-[#E6DEC8] bg-[#FBF8F1] p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-[#6D28D9]">
                        Kiểm tra Online · Phiếu Lớp {inferredClassLevel}
                      </p>
                      <h5 className="font-display text-sm sm:text-base font-bold text-[#182945] leading-snug">
                        Part 1 · Chính tả 2 chữ đầu
                      </h5>
                      <p className="text-xs text-[#475569] line-clamp-2">
                        Nghe phát âm và điền từ vựng theo gợi ý 2 chữ cái đầu chuẩn cấu trúc kiểm
                        tra trên lớp.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenReview('part1', inferredClassLevel, classInfo.id)}
                      className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl transition-colors whitespace-nowrap"
                    >
                      Làm Part 1 (+25 XP)
                    </button>
                  </article>
                )}

                {showFallbackReviewPart2 && onOpenReview && (
                  <article className="rounded-2xl border border-[#E6DEC8] bg-[#FBF8F1] p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-[#0F766E]">
                        Kiểm tra Online · Có bản in A4
                      </p>
                      <h5 className="font-display text-sm sm:text-base font-bold text-[#182945] leading-snug">
                        Part 2 · Vận dụng tổng hợp (A–E)
                      </h5>
                      <p className="text-xs text-[#475569] line-clamp-2">
                        Ôn động từ V2, cặp từ đồng/trái nghĩa, điền đoạn văn, trắc nghiệm &amp; dịch
                        câu.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenReview('part2', inferredClassLevel, classInfo.id)}
                      className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl transition-colors whitespace-nowrap"
                    >
                      Làm Part 2 (+35 XP)
                    </button>
                  </article>
                )}

                {unmatchedClassroomTasks.map((task) => {
                  const done =
                    task.submissionState === 'TURNED_IN' || task.submissionState === 'RETURNED';
                  return (
                    <article
                      key={`${task.courseId}-${task.courseWorkId}`}
                      className="rounded-2xl border border-[#E6DEC8] bg-[#FBF8F1] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold text-[#1769AA]">{task.courseName}</p>
                        <h5 className="font-display text-sm sm:text-base font-bold text-[#182945] leading-snug">
                          {task.title}
                        </h5>
                        <p className="text-xs text-[#475569]">
                          {done ? 'Đã hoàn thành' : 'Chưa nộp'}
                          {task.dueDateLabel ? ` · Hạn ${task.dueDateLabel}` : ''}
                        </p>
                      </div>
                      {task.internalUrl && onOpenAppUrl ? (
                        <button
                          type="button"
                          onClick={() => onOpenAppUrl(task.internalUrl!)}
                          className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap"
                        >
                          {done ? 'Xem lại bài tập' : 'Mở bài tập ngay'}
                        </button>
                      ) : (
                        <a
                          href={task.externalUrl || task.alternateLink || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap"
                        >
                          <span>{done ? 'Xem lại bài tập' : 'Mở bài tập ngay'}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      ) : (
        /* Compact Scannable List Mode */
        <div className="divide-y divide-[#EAE2CF] border border-[#E6DEC8] rounded-2xl overflow-hidden bg-[#FBF8F1]">
          {allActivities.map((item) => (
            <div
              key={item.key}
              className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FFFDF8] hover:bg-[#FBF8F1] transition-colors"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  <span
                    className={
                      item.phase === 'offline'
                        ? 'text-[#1769AA]'
                        : item.phase === 'practice'
                        ? 'text-[#158D64]'
                        : 'text-[#B45309]'
                    }
                  >
                    {item.phaseLabel}
                  </span>
                  <span className="text-[#94A3B8]">·</span>
                  <span className="text-[#64748B] tabular-nums">{item.meta}</span>
                </div>
                <h4 className="font-display text-sm sm:text-base font-bold text-[#182945]">
                  {item.title}
                </h4>
                <p className="text-xs text-[#475569]">{item.subtitle}</p>
                {item.submission && (
                  <p className="text-xs font-bold text-[#0F694A] tabular-nums">
                    Điểm: {item.submission.score}/{item.submission.maxScore}
                    {item.submission.teacherFeedback
                      ? ` · Nhận xét: ${item.submission.teacherFeedback}`
                      : ''}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3 shrink-0 self-start sm:self-center">
                {item.completed && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#158D64] whitespace-nowrap">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Xong</span>
                  </span>
                )}
                {item.classroomTask && !(item.classroomTask.internalUrl && onOpenAppUrl) ? (
                  <a
                    href={
                      item.classroomTask.externalUrl || item.classroomTask.alternateLink || '#'
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap"
                  >
                    <span>{item.ctaLabel}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => launchActivity(item)}
                    className={`px-4 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                      item.completed
                        ? 'bg-[#F3EDE0] hover:bg-[#EAE1CE] text-[#182945]'
                        : item.phase === 'offline'
                        ? 'bg-[#1769AA] hover:bg-[#12558B] text-white'
                        : item.phase === 'practice'
                        ? 'bg-[#158D64] hover:bg-[#0F7652] text-white'
                        : 'bg-[#D97706] hover:bg-[#B45309] text-white'
                    }`}
                  >
                    {item.ctaLabel}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
