import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileText,
  GraduationCap,
  Headphones,
  Keyboard,
  Layers,
  List,
  Plus,
  RotateCcw,
  Trophy,
  Volume2,
} from 'lucide-react';
import { VocabDeck, VocabItem } from '../data/flyersDecks';
import {
  AssignmentMode,
  ClassLeaderboardEntry,
  ClassLesson,
  ClassWorksheet,
  CloudCompanionState,
  TeacherAssignment,
  UserRole,
  WorksheetSubmission,
} from '../utils/firestoreSync';
import { ClassroomLeaderboard } from './ClassroomLeaderboard';
import { StudentClassroomTodoItem } from '../utils/googleClassroom';
import { CompanionGuidance, readLearningSignals, sanitizeClassroomCopy } from '../utils/companion';
import { GrammarTopic, matchGrammarTopicForLessonText } from '../data/flyersGrammarData';
import { PracticeMode } from './Header';
import { speakEnglish } from '../utils/speech';
import { extractLessonUnitGroup } from '../utils/part2Generator';
import { buildSrsReviewDeck, buildSrsReviewSummary } from '../utils/vocabSrs';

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
    classId?: string,
    unitKey?: string,
    lessonId?: string
  ) => void;
  grammarTopics?: GrammarTopic[];
  grammarProgress?: Record<string, { completed?: boolean; bestCorrect?: number }>;
  onOpenGrammar?: (topicId?: string, classId?: string) => void;
  classroomTasks?: StudentClassroomTodoItem[];
  classroomEnabled?: boolean;
  isPrimaryClass?: boolean;
  onOpenAppUrl?: (relativeUrl: string) => void;
  uid?: string;
  onOpenDeck?: (deck: VocabDeck, initialMode?: PracticeMode) => void;
  srsRevision?: number;
  leaderboardEntries?: ClassLeaderboardEntry[];
  leaderboardLoading?: boolean;
  leaderboardPermissionDenied?: boolean;
  currentStudentFallback?: {
    studentName: string;
    companion: CloudCompanionState;
    masteredWordsCount: number;
  } | null;
  onRefreshLeaderboard?: () => void;
}

type HybridViewMode = 'flow' | 'list' | 'leaderboard';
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
  grammarTopicId?: string;
  worksheet?: ClassWorksheet;
  submission?: WorksheetSubmission;
  assignment?: TeacherAssignment;
  classroomTask?: StudentClassroomTodoItem;
  reviewTab?: 'part1' | 'part2';
  reviewUnitKey?: string;
  masteredCount?: number;
  totalCount?: number;
  bestScore?: number;
}

interface UnitTrack {
  lesson: ClassLesson;
  unitKey: string;
  unitLabelText: string;
  lessonDone: boolean;
  matchedGrammar: GrammarTopic | null;
  grammarDone: boolean;
  practiceAssignments: TeacherAssignment[];
  testAssignments: TeacherAssignment[];
  unitWorksheets: ClassWorksheet[];
  hasUnitReview: boolean;
  unitPart1Done: boolean;
  unitPart2Done: boolean;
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

function normalizeWordKey(word: string): string {
  return word.trim().toLowerCase().replace(/\s+/g, ' ');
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
  guidance: _guidance,
  classContentLoading,
  role,
  seedingClassCurriculum = false,
  onSeedClassCurriculum,
  onOpenLesson,
  onOpenWorksheet,
  onOpenAssignment,
  onPracticeLessonVocab,
  onOpenReview,
  grammarTopics,
  grammarProgress = {},
  onOpenGrammar,
  classroomTasks = [],
  classroomEnabled = false,
  isPrimaryClass = true,
  onOpenAppUrl,
  uid,
  onOpenDeck,
  srsRevision = 0,
  leaderboardEntries = [],
  leaderboardLoading = false,
  leaderboardPermissionDenied = false,
  currentStudentFallback = null,
  onRefreshLeaderboard,
}: ClassroomQuestMapProps) {
  const [viewMode, setViewMode] = useState<HybridViewMode>('flow');
  const [selectedUnitIndex, setSelectedUnitIndex] = useState<number | null>(null);
  const [speakingWordId, setSpeakingWordId] = useState<string | null>(null);
  const [showSrsSchedule, setShowSrsSchedule] = useState(false);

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
    practiceMasteredWords,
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

    const practiceMasteredWords = new Set<string>();
    for (const l of lessons) {
      for (const v of l.vocabItems) {
        if (masteryMap[v.id]) {
          const key = normalizeWordKey(v.en);
          if (key) practiceMasteredWords.add(key);
        }
      }
    }
    for (const a of assignments) {
      if (!isTestAssignment(a)) {
        for (const v of a.items) {
          if (masteryMap[v.id]) {
            const key = normalizeWordKey(v.en);
            if (key) practiceMasteredWords.add(key);
          }
        }
      }
    }

    const isPracticeMastered = (v: { id: string; en: string }): boolean => {
      if (masteryMap[v.id]) return true;
      const key = normalizeWordKey(v.en);
      return Boolean(key && practiceMasteredWords.has(key));
    };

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
      const uniqueVocabMap = new Map<string, { id: string; en: string }>();
      for (const v of vocabPool) {
        const key = normalizeWordKey(v.en) || v.id;
        if (!uniqueVocabMap.has(key)) {
          uniqueVocabMap.set(key, v);
        }
      }
      const uniqueVocabList = Array.from(uniqueVocabMap.values());
      const vocabMastered = uniqueVocabList.filter((v) => isPracticeMastered(v)).length;
      const vocabTotal = uniqueVocabList.length;

      const practiceDone =
        practiceAsgs.length > 0
          ? practiceAsgs.every(
              (a) =>
                a.items.length > 0 && a.items.every((item) => isPracticeMastered(item))
            )
          : vocabTotal > 0 && vocabMastered === vocabTotal;

      const unitGroup = extractLessonUnitGroup(lesson);
      const unitKey = unitGroup.key;
      const unitLabelText = unitGroup.label;
      const hasUnitReview = Boolean(onOpenReview && vocabTotal > 0);
      const unitPart1Done =
        hasUnitReview &&
        companion.rewardedTaskIds.some(
          (id) =>
            id.startsWith(`review-p1-class-${classInfo.id}-${unitKey}-`) ||
            id.startsWith(`review-p1-class-current-${unitKey}-`)
        );
      const unitPart2Done =
        hasUnitReview &&
        companion.rewardedTaskIds.some(
          (id) =>
            id.startsWith(`review-p2-class-${classInfo.id}-${unitKey}-`) ||
            id.startsWith(`review-p2-class-current-${unitKey}-`)
        );

      const checksCount =
        unitWorksheets.length + testAsgs.length + (hasUnitReview ? 2 : 0);
      const checksDoneCount =
        unitWorksheets.filter((ws) => Boolean(worksheetSubmissions[ws.id])).length +
        testAsgs.filter(
          (a) => a.items.length > 0 && a.items.every((item) => Boolean(masteryMap[item.id]))
        ).length +
        (hasUnitReview && unitPart1Done ? 1 : 0) +
        (hasUnitReview && unitPart2Done ? 1 : 0);

      const hasGrammarStep = Boolean(
        onOpenGrammar && (!grammarTopics || grammarTopics.length > 0)
      );
      const matchedGrammar = hasGrammarStep
        ? matchGrammarTopicForLessonText(
            `${lesson.unitLabel || ''} ${lesson.title} ${lesson.summary || ''}\n${lesson.content}`,
            grammarTopics
          )
        : null;
      const grammarDone = matchedGrammar
        ? Boolean(grammarProgress[matchedGrammar.id]?.completed) ||
          companion.rewardedTaskIds.includes(`gram-${matchedGrammar.id}`)
        : false;

      const unitTotalSteps =
        1 +
        (vocabTotal > 0 || practiceAsgs.length > 0 ? 1 : 0) +
        (matchedGrammar ? 1 : 0) +
        checksCount;
      const unitDoneCount =
        (lessonDone ? 1 : 0) +
        ((vocabTotal > 0 || practiceAsgs.length > 0) && practiceDone ? 1 : 0) +
        (matchedGrammar && grammarDone ? 1 : 0) +
        checksDoneCount;

      return {
        lesson,
        unitKey,
        unitLabelText,
        lessonDone,
        matchedGrammar,
        grammarDone,
        practiceAssignments: practiceAsgs,
        testAssignments: testAsgs,
        unitWorksheets,
        hasUnitReview,
        unitPart1Done,
        unitPart2Done,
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

    const allClassVocabMap = new Map<string, { id: string; en: string }>();
    for (const l of lessons) {
      for (const v of l.vocabItems) {
        const key = normalizeWordKey(v.en) || v.id;
        if (!allClassVocabMap.has(key)) allClassVocabMap.set(key, v);
      }
    }
    for (const a of assignments) {
      if (!isTestAssignment(a)) {
        for (const v of a.items) {
          const key = normalizeWordKey(v.en) || v.id;
          if (!allClassVocabMap.has(key)) allClassVocabMap.set(key, v);
        }
      }
    }
    const vocabTotalCount = allClassVocabMap.size;
    const vocabMasteredCount = Array.from(allClassVocabMap.values()).filter((v) =>
      isPracticeMastered(v)
    ).length;

    const trackGrammarMap = new Map<string, boolean>();
    for (const track of tracks) {
      if (track.matchedGrammar && !trackGrammarMap.has(track.matchedGrammar.id)) {
        trackGrammarMap.set(track.matchedGrammar.id, track.grammarDone);
      }
    }
    const grammarTotalCount = trackGrammarMap.size;
    const grammarDoneCount = Array.from(trackGrammarMap.values()).filter(Boolean).length;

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
    const seenGrammarTopicIds = new Set<string>();

    for (const track of tracks) {
      flat.push({
        key: `lesson-${track.lesson.id}`,
        phase: 'offline',
        phaseLabel: '01 · Trên lớp (Offline)',
        kindLabel: 'Bài học',
        title: track.lesson.title,
        subtitle:
          sanitizeClassroomCopy(track.lesson.summary, classroomEnabled) ||
          'Đọc lại ghi chú trên lớp, ngữ pháp và nghe phát âm từ vựng trọng tâm.',
        meta: `${track.lesson.unitLabel || 'Buổi học'} · ${track.lesson.vocabItems.length} từ`,
        completed: track.lessonDone,
        progressPercent: track.lessonDone ? 100 : 0,
        xpReward: 20,
        ctaLabel: track.lessonDone ? 'Xem lại bài học' : 'Mở bài học (+20 XP)',
        lesson: track.lesson,
      });

      if (track.matchedGrammar && !seenGrammarTopicIds.has(track.matchedGrammar.id)) {
        seenGrammarTopicIds.add(track.matchedGrammar.id);
        const topic = track.matchedGrammar;
        flat.push({
          key: `gram-${topic.id}`,
          phase: 'practice',
          phaseLabel: '02 · Ôn luyện (Online)',
          kindLabel: 'Ngữ pháp',
          title: `Ngữ pháp: ${topic.viTitle}`,
          subtitle: topic.summary || 'Học công thức, đổi câu và làm bài tập thực hành.',
          meta: `${topic.unitTag || 'Ngữ pháp Flyers'} · ${topic.exercises.length} câu`,
          completed: track.grammarDone,
          progressPercent: track.grammarDone ? 100 : 0,
          xpReward: topic.xpReward,
          ctaLabel: track.grammarDone
            ? 'Ôn lại Ngữ pháp'
            : `Luyện Ngữ pháp (+${topic.xpReward} XP)`,
          grammarTopicId: topic.id,
        });
      }

      for (const asg of track.practiceAssignments) {
        const total = asg.items.length;
        const mastered = asg.items.filter((i) => isPracticeMastered(i)).length;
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
      const mastered = asg.items.filter((i) => isPracticeMastered(i)).length;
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

    const visibleExtraTasks = classroomEnabled ? extraTasks : [];
    for (const task of visibleExtraTasks) {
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
        grammarDoneCount,
        grammarTotalCount,
        testsDone,
        testsTotal,
      },
      practiceMasteredWords,
      allActivities: flat,
    };
  }, [
    lessons,
    worksheets,
    assignments,
    classroomTasks,
    classroomEnabled,
    classInfo.id,
    isPrimaryClass,
    companion.readLessonIds,
    companion.rewardedTaskIds,
    masteryMap,
    bestScores,
    worksheetSubmissions,
    onOpenReview,
    onOpenGrammar,
    grammarTopics,
    grammarProgress,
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

  const launchActivity = (item: FlatActivityItem) => {
    if (item.lesson) {
      onOpenLesson(item.lesson);
    } else if (item.grammarTopicId && onOpenGrammar) {
      onOpenGrammar(item.grammarTopicId, classInfo.id);
    } else if (item.worksheet) {
      onOpenWorksheet(item.worksheet);
    } else if (item.assignment) {
      onOpenAssignment(item.assignment);
    } else if (item.reviewTab && onOpenReview) {
      onOpenReview(item.reviewTab, undefined, classInfo.id, item.reviewUnitKey);
    } else if (item.classroomTask?.internalUrl && onOpenAppUrl) {
      onOpenAppUrl(item.classroomTask.internalUrl);
    }
  };

  const handleSpeakPreviewWord = (wordId: string, wordEn: string) => {
    setSpeakingWordId(wordId);
    speakEnglish(wordEn);
  };

  const srsSummary = useMemo(() => {
    const signals = readLearningSignals(uid);
    const poolMap = new Map<string, VocabItem>();
    for (const lesson of lessons) {
      const lessonPracticed =
        companion.readLessonIds.includes(lesson.id) ||
        lesson.vocabItems.some(
          (v) => Boolean(masteryMap[v.id]) || practiceMasteredWords.has(normalizeWordKey(v.en))
        );
      if (!lessonPracticed) continue;
      for (const item of lesson.vocabItems) {
        const k = normalizeWordKey(item.en);
        if (k && !poolMap.has(k)) poolMap.set(k, item);
      }
    }
    for (const asg of assignments) {
      if (isTestAssignment(asg)) continue;
      for (const item of asg.items) {
        const k = normalizeWordKey(item.en);
        if (!k) continue;
        if (
          Boolean(masteryMap[item.id]) ||
          practiceMasteredWords.has(k) ||
          Boolean(signals.vocab[k])
        ) {
          if (!poolMap.has(k)) poolMap.set(k, item);
        }
      }
    }
    if (poolMap.size === 0) return null;
    return buildSrsReviewSummary({
      uid,
      poolItems: Array.from(poolMap.values()),
      masteryMap,
      learningSignals: signals,
    });
  }, [
    uid,
    lessons,
    assignments,
    companion.readLessonIds,
    masteryMap,
    practiceMasteredWords,
    srsRevision,
  ]);

  const srsReviewDeck = useMemo(
    () => (srsSummary ? buildSrsReviewDeck(srsSummary, classInfo.name) : null),
    [srsSummary, classInfo.name]
  );

  const hasClassWideTests =
    standalonePracticeAssignments.length > 0 ||
    standaloneTests.length > 0 ||
    standaloneWorksheets.length > 0 ||
    showFallbackReviewPart1 ||
    showFallbackReviewPart2 ||
    unmatchedClassroomTasks.length > 0;

  const defaultUnitIdx = useMemo(() => {
    const firstIncomplete = unitTracks.findIndex(
      (t) => t.unitDoneCount < t.unitTotalSteps
    );
    return firstIncomplete >= 0 ? firstIncomplete : 0;
  }, [unitTracks]);

  const activeUnitIndex =
    unitTracks.length === 0
      ? 0
      : Math.min(
          unitTracks.length - 1,
          Math.max(0, selectedUnitIndex !== null ? selectedUnitIndex : defaultUnitIdx)
        );
  const activeTrack = unitTracks[activeUnitIndex] || null;

  return (
    <div className="bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-5 sm:p-6 space-y-6 shadow-sm">
      {/* Top Class Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#DCE7F5]">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="relative w-12 h-12 shrink-0">
            <svg viewBox="0 0 48 48" className="w-full h-full -rotate-90" aria-hidden="true">
              <circle cx="24" cy="24" r="19" fill="none" stroke="#E2E8F0" strokeWidth="5" />
              <circle
                cx="24"
                cy="24"
                r="19"
                fill="none"
                stroke="#10B981"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 19}
                strokeDashoffset={2 * Math.PI * 19 * (1 - overallPercent / 100)}
                className="transition-[stroke-dashoffset] duration-300"
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center font-display text-[11px] font-extrabold text-[#0F2744] tabular-nums">
              {overallPercent}%
            </span>
          </div>

          <div>
            <h3 className="font-display text-xl font-extrabold text-[#0F2744]">{classInfo.name}</h3>
            <p className="text-xs sm:text-sm text-[#5A6577] mt-0.5 tabular-nums">
              {sanitizeClassroomCopy(classInfo.subtitle, classroomEnabled)} · Hoàn thành{' '}
              {completedActivitiesCount}/{allActivities.length} hoạt động
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto shrink-0">
          <div
            role="group"
            aria-label="Chế độ xem lộ trình lớp"
            className="inline-flex items-center gap-1 p-1 bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl shrink-0"
          >
            <button
              type="button"
              onClick={() => setViewMode('flow')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                viewMode === 'flow'
                  ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                  : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Luồng Học – Ôn – Thi</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                viewMode === 'list'
                  ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                  : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Danh sách ({allActivities.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('leaderboard')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                viewMode === 'leaderboard'
                  ? 'bg-gradient-to-r from-[#F59E0B] to-[#D97706] text-white shadow-xs'
                  : 'text-[#334155] hover:text-[#B45309] hover:bg-white/75'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Bảng xếp hạng</span>
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'leaderboard' ? (
        <ClassroomLeaderboard
          classId={classInfo.id}
          className={classInfo.name}
          entries={leaderboardEntries}
          loading={leaderboardLoading}
          permissionDenied={leaderboardPermissionDenied}
          currentUserUid={uid}
          currentStudentFallback={currentStudentFallback}
          onRefresh={onRefreshLeaderboard}
        />
      ) : classContentLoading ? (
        <p className="text-sm text-[#64748B] py-6">Đang tải lộ trình học của lớp...</p>
      ) : allActivities.length === 0 ? (
        <div className="py-6 space-y-3">
          <p className="text-xs sm:text-sm text-[#64748B]">
            Chưa có bài học hay bài luyện tập nào được đăng trong lớp này.
          </p>
          {role === 'teacher' && onSeedClassCurriculum && (
            <button
              type="button"
              disabled={seedingClassCurriculum}
              onClick={() => void onSeedClassCurriculum(classInfo.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 disabled:opacity-60 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {seedingClassCurriculum
                  ? 'Đang nạp bộ bài học Prepare 3...'
                  : 'Nạp nhanh 4 bài học & Bài tập Prepare 3'}
              </span>
            </button>
          )}
        </div>
      ) : viewMode === 'flow' ? (
        <div className="space-y-6">
          {/* Compact 3-Phase Progress Strip with Mini Progress Bars */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(() => {
              const offlinePct =
                phaseStats.offlineTotal > 0
                  ? Math.round((phaseStats.offlineDone / phaseStats.offlineTotal) * 100)
                  : 0;
              const vocabPct =
                phaseStats.vocabTotalCount > 0
                  ? Math.round((phaseStats.vocabMasteredCount / phaseStats.vocabTotalCount) * 100)
                  : 0;
              const testsPct =
                phaseStats.testsTotal > 0
                  ? Math.round((phaseStats.testsDone / phaseStats.testsTotal) * 100)
                  : 0;

              return (
                <>
                  <div className="rounded-2xl bg-white border border-[#DCE7F5] px-4 py-3 space-y-2 shadow-2xs">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center shrink-0">
                        <GraduationCap className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold text-[#64748B]">Bước 1 · Học trên lớp</p>
                        <p className="text-xs sm:text-sm font-extrabold text-[#0F2744] tabular-nums">
                          {phaseStats.offlineDone}/{phaseStats.offlineTotal} buổi học
                        </p>
                      </div>
                    </div>
                    <div className="h-1.5 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0EA5E9] transition-[width] duration-300"
                        style={{ width: `${offlinePct}%` }}
                      />
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white border border-[#DCE7F5] px-4 py-3 space-y-2 shadow-2xs">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-xl bg-[#DCFCE7] text-[#059669] flex items-center justify-center shrink-0">
                        <Headphones className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold text-[#64748B]">Bước 2 · Tự luyện ở nhà</p>
                        <p className="text-xs sm:text-sm font-extrabold text-[#0F2744] tabular-nums">
                          {phaseStats.vocabMasteredCount}/{phaseStats.vocabTotalCount} từ
                          {phaseStats.grammarTotalCount > 0
                            ? ` · ${phaseStats.grammarDoneCount}/${phaseStats.grammarTotalCount} ngữ pháp`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <div className="h-1.5 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#10B981] transition-[width] duration-300"
                        style={{ width: `${vocabPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white border border-[#DCE7F5] px-4 py-3 space-y-2 shadow-2xs">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-xl bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0">
                        <ClipboardCheck className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold text-[#64748B]">Bước 3 · Kiểm tra &amp; Nộp bài</p>
                        <p className="text-xs sm:text-sm font-extrabold text-[#0F2744] tabular-nums">
                          {phaseStats.testsDone}/{phaseStats.testsTotal} bài hoàn thành
                        </p>
                      </div>
                    </div>
                    <div className="h-1.5 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#F59E0B] transition-[width] duration-300"
                        style={{ width: `${testsPct}%` }}
                      />
                    </div>
                  </div>
                </>
              );
            })()}
          </div>

          {/* Spaced Repetition Smart Review Reminder */}
          {srsSummary && srsSummary.trackedCount > 0 && (
            <section
              aria-label="Nhắc ôn từ vựng theo thuật toán SRS"
              className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 transition-colors ${
                srsSummary.dueCount > 0
                  ? 'bg-[#FFFDF7] border-[#FCD34D]'
                  : 'bg-white border-[#DCE7F5]'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      srsSummary.dueCount > 0
                        ? 'bg-[#FEF3C7] text-[#B45309]'
                        : 'bg-[#ECFDF5] text-[#059669]'
                    }`}
                  >
                    <Brain className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h4 className="font-display text-sm sm:text-base font-extrabold text-[#0F2744]">
                      {srsSummary.dueCount > 0
                        ? `Nhắc ôn thông minh: ${srsSummary.dueCount} từ sắp quên hôm nay`
                        : 'Lịch ôn từ vựng thông minh (SRS)'}
                    </h4>
                    <p className="text-xs text-[#5A6577] mt-0.5 tabular-nums">
                      Theo dõi {srsSummary.trackedCount} từ
                      <span aria-hidden="true"> · </span>
                      Độ nhớ TB {srsSummary.averageRecallPercent}%
                      <span aria-hidden="true"> · </span>
                      Nhớ vững {srsSummary.strongCount}
                      <span aria-hidden="true"> · </span>
                      {srsSummary.dueCount > 0
                        ? `Cần ôn ngay ${srsSummary.dueCount}`
                        : `Đợt tới: ${srsSummary.nextDueLabel}`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onOpenDeck && srsReviewDeck && (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenDeck(srsReviewDeck, 'typing')}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                          srsSummary.dueCount > 0
                            ? 'text-white bg-gradient-to-r from-[#D97706] to-[#EA580C] hover:brightness-105 shadow-xs'
                            : 'text-[#0369A1] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE]'
                        }`}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>
                          {srsSummary.dueCount > 0
                            ? `Ôn ${srsReviewDeck.items.length} từ đến hạn (+25 XP)`
                            : `Ôn trước ${srsReviewDeck.items.length} từ`}
                        </span>
                      </button>

                      {srsSummary.dueCount > 0 && (
                        <button
                          type="button"
                          onClick={() => onOpenDeck(srsReviewDeck, 'flashcards')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#0F2744] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap shrink-0"
                        >
                          <Layers className="w-3.5 h-3.5 text-[#0284C7]" />
                          <span>Lật thẻ</span>
                        </button>
                      )}
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowSrsSchedule((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold text-[#475569] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{showSrsSchedule ? 'Thu gọn lịch' : 'Xem lịch ôn'}</span>
                    {showSrsSchedule ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {(srsSummary.dueCount > 0 || showSrsSchedule) && (
                <div className="pt-3 border-t border-[#E2E8F0] divide-y divide-[#E2E8F0]">
                  {(showSrsSchedule
                    ? srsSummary.allEntries.slice(0, 12)
                    : srsSummary.dueEntries.slice(0, 4)
                  ).map((entry) => {
                    const isSpeaking = speakingWordId === `srs-${entry.wordKey}`;
                    const recallBarColor =
                      entry.isDue
                        ? 'bg-[#EA580C]'
                        : entry.recallPercent >= 75
                        ? 'bg-[#10B981]'
                        : 'bg-[#0EA5E9]';

                    return (
                      <div
                        key={entry.wordKey}
                        className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              handleSpeakPreviewWord(`srs-${entry.wordKey}`, entry.item.en)
                            }
                            aria-label={`Nghe phát âm ${entry.item.en}`}
                            className={`p-1.5 rounded-lg transition-colors shrink-0 ${
                              isSpeaking
                                ? 'bg-[#E0F2FE] text-[#0369A1]'
                                : 'bg-[#F8FAFC] hover:bg-[#EFF6FF] text-[#0284C7]'
                            }`}
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-extrabold text-[#0F2744] truncate">
                              {entry.item.en}{' '}
                              <span className="font-normal text-[#5A6577]">
                                — {entry.item.vi}
                              </span>
                            </p>
                            <p className="text-[11px] text-[#64748B] tabular-nums">
                              {entry.statusLabel}
                              <span aria-hidden="true"> · </span>
                              {entry.dueLabel}
                              {entry.card.repetitions > 0
                                ? ` · Chu kỳ ${entry.card.intervalDays} ngày`
                                : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0 pl-8 sm:pl-0">
                          <div className="w-20 h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-[width] duration-200 ${recallBarColor}`}
                              style={{ width: `${entry.recallPercent}%` }}
                            />
                          </div>
                          <span
                            className={`text-xs font-bold tabular-nums w-10 text-right ${
                              entry.isDue
                                ? 'text-[#C2410C]'
                                : entry.recallPercent >= 75
                                ? 'text-[#059669]'
                                : 'text-[#0369A1]'
                            }`}
                          >
                            {entry.recallPercent}%
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {!showSrsSchedule && srsSummary.dueEntries.length > 4 && (
                    <p className="pt-2 text-[11px] font-semibold text-[#64748B] tabular-nums">
                      + {srsSummary.dueEntries.length - 4} từ nữa đang đến hạn ôn hôm nay
                    </p>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Unit-by-Unit Selector + Active Unit Board */}
          {unitTracks.length > 0 && activeTrack && (
            <div className="space-y-4">
              {unitTracks.length > 1 && (
                <div
                  role="tablist"
                  aria-label="Chọn chủ đề bài học"
                  className="flex flex-wrap items-center gap-2"
                >
                  {unitTracks.map((t, idx) => {
                    const isSelected = idx === activeUnitIndex;
                    const isComplete =
                      t.unitTotalSteps > 0 && t.unitDoneCount >= t.unitTotalSteps;
                    return (
                      <button
                        key={t.lesson.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => setSelectedUnitIndex(idx)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border transition-all whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] border-transparent text-white shadow-xs'
                            : isComplete
                            ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#059669] hover:border-[#10B981]'
                            : 'bg-white border-[#DCE7F5] text-[#0F2744] hover:border-[#7DD3FC] hover:text-[#0369A1]'
                        }`}
                      >
                        {isComplete && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                        <span>
                          {t.lesson.unitLabel || `Chủ đề ${idx + 1}`}
                        </span>
                        <span
                          className={`tabular-nums text-[11px] ${
                            isSelected ? 'text-white/85' : 'text-[#64748B]'
                          }`}
                        >
                          {t.unitDoneCount}/{t.unitTotalSteps}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {(() => {
                const track = activeTrack;
                const { lesson } = track;
                const unitPercent =
                  track.unitTotalSteps > 0
                    ? Math.round((track.unitDoneCount / track.unitTotalSteps) * 100)
                    : 0;

                const step1Done = track.lessonDone;
                const hasVocabPractice =
                  track.vocabTotal > 0 || track.practiceAssignments.length > 0;
                const vocabPracticeDone =
                  track.practiceAssignments.length > 0
                    ? track.practiceAssignments.every(
                        (a) =>
                          a.items.length > 0 &&
                          a.items.every(
                            (i) =>
                              Boolean(masteryMap[i.id]) ||
                              practiceMasteredWords.has(normalizeWordKey(i.en))
                          )
                      )
                    : track.vocabTotal > 0 && track.vocabMastered === track.vocabTotal;
                const step2Done =
                  (!hasVocabPractice || vocabPracticeDone) &&
                  (!track.matchedGrammar || track.grammarDone);
                const step3Done =
                  track.unitWorksheets.every((ws) => Boolean(worksheetSubmissions[ws.id])) &&
                  track.testAssignments.every(
                    (a) => a.items.length > 0 && a.items.every((item) => Boolean(masteryMap[item.id]))
                  ) &&
                  (!track.hasUnitReview || (track.unitPart1Done && track.unitPart2Done));

                const activeStepNum: 1 | 2 | 3 | 4 = !step1Done
                  ? 1
                  : !step2Done
                  ? 2
                  : !step3Done
                  ? 3
                  : 4;

                const firstPendingWorksheet = track.unitWorksheets.find(
                  (ws) => !worksheetSubmissions[ws.id]
                );
                const firstPendingPracticeAsg = track.practiceAssignments.find((a) =>
                  a.items.some(
                    (i) =>
                      !masteryMap[i.id] && !practiceMasteredWords.has(normalizeWordKey(i.en))
                  )
                );
                const firstPendingTestAsg = track.testAssignments.find((a) =>
                  a.items.some((i) => !masteryMap[i.id])
                );

                let nextRecommendation: {
                  stepLabel: string;
                  title: string;
                  cta: string;
                  onClick: () => void;
                } | null = null;

                if (!step1Done) {
                  nextRecommendation = {
                    stepLabel: 'Gợi ý bước tiếp theo · Bước 1',
                    title: 'Đọc bài giảng và nghe phát âm từ mới trước khi luyện tập',
                    cta: 'Mở bài học (+20 XP)',
                    onClick: () => onOpenLesson(lesson),
                  };
                } else if (firstPendingPracticeAsg) {
                  nextRecommendation = {
                    stepLabel: 'Gợi ý bước tiếp theo · Bước 2',
                    title: `Luyện ghi nhớ từ vựng: ${firstPendingPracticeAsg.title}`,
                    cta: 'Luyện từ ngay (+30 XP)',
                    onClick: () => onOpenAssignment(firstPendingPracticeAsg),
                  };
                } else if (!vocabPracticeDone && onPracticeLessonVocab && lesson.vocabItems.length > 0) {
                  nextRecommendation = {
                    stepLabel: 'Gợi ý bước tiếp theo · Bước 2',
                    title: `Luyện gõ ${lesson.vocabItems.length} từ vựng trọng tâm của bài`,
                    cta: 'Luyện gõ từ ngay',
                    onClick: () => onPracticeLessonVocab(lesson, 'typing'),
                  };
                } else if (track.matchedGrammar && !track.grammarDone && onOpenGrammar) {
                  nextRecommendation = {
                    stepLabel: 'Gợi ý bước tiếp theo · Bước 2',
                    title: `Học và làm bài tập Ngữ pháp: ${track.matchedGrammar.viTitle}`,
                    cta: `Học ngữ pháp (+${track.matchedGrammar.xpReward} XP)`,
                    onClick: () => onOpenGrammar(track.matchedGrammar!.id, classInfo.id),
                  };
                } else if (firstPendingWorksheet) {
                  nextRecommendation = {
                    stepLabel: 'Gợi ý bước tiếp theo · Bước 3',
                    title: `Làm phiếu bài tập nộp cô giáo: ${firstPendingWorksheet.title}`,
                    cta: 'Làm bài ngay (+35 XP)',
                    onClick: () => onOpenWorksheet(firstPendingWorksheet),
                  };
                } else if (firstPendingTestAsg) {
                  nextRecommendation = {
                    stepLabel: 'Gợi ý bước tiếp theo · Bước 3',
                    title: `Kiểm tra chính tả: ${firstPendingTestAsg.title}`,
                    cta: 'Vào kiểm tra (+30 XP)',
                    onClick: () => onOpenAssignment(firstPendingTestAsg),
                  };
                } else if (track.hasUnitReview && onOpenReview && !track.unitPart1Done) {
                  nextRecommendation = {
                    stepLabel: 'Gợi ý bước tiếp theo · Bước 3',
                    title: `Ôn kiểm tra Part 1 (Nghe & gõ 2 chữ đầu) · ${track.unitLabelText}`,
                    cta: 'Làm Part 1 (+25 XP)',
                    onClick: () => onOpenReview('part1', undefined, classInfo.id, track.unitKey),
                  };
                } else if (track.hasUnitReview && onOpenReview && !track.unitPart2Done) {
                  nextRecommendation = {
                    stepLabel: 'Gợi ý bước tiếp theo · Bước 3',
                    title: `Ôn kiểm tra Part 2 (Vận dụng tổng hợp) · ${track.unitLabelText}`,
                    cta: 'Làm Part 2 (+35 XP)',
                    onClick: () => onOpenReview('part2', undefined, classInfo.id, track.unitKey),
                  };
                }

                const stepNodes = [
                  { num: 1 as const, label: '1. Học bài', done: step1Done },
                  { num: 2 as const, label: '2. Tự luyện', done: step2Done },
                  { num: 3 as const, label: '3. Kiểm tra', done: step3Done },
                ];

                return (
                  <section
                    key={lesson.id}
                    aria-label={lesson.title}
                    className="rounded-2xl border border-[#DCE7F5] bg-white overflow-hidden shadow-xs"
                  >
                    {/* Unit Header + Visual 3-Step Pipeline */}
                    <div className="px-4 sm:px-5 py-4 bg-[#F8FBFF] border-b border-[#DCE7F5] space-y-3.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-[#0284C7]">
                            Chủ đề {activeUnitIndex + 1} · {lesson.unitLabel || 'Buổi học trên lớp'}
                            {lesson.status === 'draft' ? ' · Nháp' : ''}
                          </p>
                          <h4 className="mt-0.5 font-display text-base sm:text-lg font-extrabold text-[#0F2744] leading-snug">
                            {lesson.title}
                          </h4>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right tabular-nums">
                            <p className="text-xs font-extrabold text-[#0F2744]">
                              {track.unitDoneCount}/{track.unitTotalSteps} bước
                            </p>
                            <p className="text-[11px] text-[#64748B]">{unitPercent}%</p>
                          </div>
                          <div className="w-24 h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-[width] duration-300 ${
                                unitPercent === 100
                                  ? 'bg-[#10B981]'
                                  : 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB]'
                              }`}
                              style={{ width: `${unitPercent}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Connected Visual Stepper */}
                      <div className="flex items-center gap-2 pt-1">
                        {stepNodes.map((st, idx) => {
                          const isCurrent = activeStepNum === st.num;
                          return (
                            <div key={st.num} className="flex items-center gap-2 flex-1 min-w-0">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`w-6 h-6 rounded-full text-[11px] font-extrabold flex items-center justify-center shrink-0 tabular-nums transition-colors ${
                                    st.done
                                      ? 'bg-[#10B981] text-white'
                                      : isCurrent
                                      ? 'bg-[#0284C7] text-white ring-4 ring-[#E0F2FE]'
                                      : 'bg-[#E2E8F0] text-[#64748B]'
                                  }`}
                                >
                                  {st.done ? <CheckCircle2 className="w-3.5 h-3.5" /> : st.num}
                                </span>
                                <div className="min-w-0">
                                  <p
                                    className={`text-xs font-extrabold truncate ${
                                      st.done
                                        ? 'text-[#059669]'
                                        : isCurrent
                                        ? 'text-[#0369A1]'
                                        : 'text-[#64748B]'
                                    }`}
                                  >
                                    {st.label}
                                  </p>
                                  <p className="text-[10px] font-semibold text-[#64748B] hidden sm:block truncate">
                                    {st.done
                                      ? 'Đã xong'
                                      : isCurrent
                                      ? 'Đang cần làm'
                                      : 'Bước tiếp theo'}
                                  </p>
                                </div>
                              </div>
                              {idx < stepNodes.length - 1 && (
                                <div
                                  aria-hidden="true"
                                  className={`h-0.5 flex-1 rounded-full ${
                                    st.done ? 'bg-[#6EE7B7]' : 'bg-[#DCE7F5]'
                                  }`}
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Focused Next Recommended Step */}
                      {nextRecommendation ? (
                        <div className="rounded-xl bg-white border border-[#BFDBFE] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold text-[#0284C7]">
                              {nextRecommendation.stepLabel}
                            </p>
                            <p className="text-xs sm:text-sm font-bold text-[#0F2744] truncate">
                              {nextRecommendation.title}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={nextRecommendation.onClick}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 self-start sm:self-auto"
                          >
                            <span>{nextRecommendation.cta}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="rounded-xl bg-[#ECFDF5] border border-[#6EE7B7] px-3.5 py-2.5 flex items-center gap-2 text-xs font-bold text-[#059669]">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Tuyệt vời! Em đã hoàn thành toàn bộ các bước của chủ đề này.</span>
                        </div>
                      )}
                    </div>

                    {/* 3-Step Hybrid Grid inside the Unit */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-[#DCE7F5]">
                      {/* STEP 1: OFFLINE LESSON & VOCAB PREVIEW */}
                      <div
                        className={`p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                          activeStepNum === 1 ? 'bg-[#F8FBFF]/60' : 'bg-white'
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0284C7]">
                              <BookOpen className="w-4 h-4 shrink-0" />
                              <span>1. Bài trên lớp</span>
                            </span>
                            {track.lessonDone ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#059669]">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Đã học</span>
                              </span>
                            ) : (
                              <span className="text-[11px] font-bold text-[#B45309]">
                                Chưa mở · {lesson.vocabItems.length} từ
                              </span>
                            )}
                          </div>

                          {lesson.vocabItems.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="text-[11px] text-[#64748B]">
                                Bấm từng từ để nghe phát âm mẫu:
                              </p>
                              <div className="rounded-xl border border-[#DCE7F5] bg-[#F8FBFF]/60 divide-y divide-[#E2E8F0] overflow-hidden">
                                {lesson.vocabItems.slice(0, 4).map((word) => {
                                  const isSpeaking = speakingWordId === word.id;
                                  return (
                                    <button
                                      key={word.id}
                                      type="button"
                                      onClick={() => handleSpeakPreviewWord(word.id, word.en)}
                                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                                        isSpeaking
                                          ? 'bg-[#E0F2FE] text-[#0369A1]'
                                          : 'hover:bg-[#EFF6FF] text-[#0F2744]'
                                      }`}
                                    >
                                      <span className="min-w-0 flex items-baseline gap-2 truncate">
                                        <span className="text-xs font-extrabold truncate">
                                          {word.en}
                                        </span>
                                        <span className="text-[11px] text-[#64748B] truncate">
                                          — {word.vi}
                                        </span>
                                      </span>
                                      <Volume2 className="w-3.5 h-3.5 shrink-0 text-[#0284C7]" />
                                    </button>
                                  );
                                })}
                              </div>
                              {lesson.vocabItems.length > 4 && (
                                <p className="text-[11px] text-[#64748B] tabular-nums">
                                  + {lesson.vocabItems.length - 4} từ nữa trong bài học
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenLesson(lesson)}
                          className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                            track.lessonDone
                              ? 'bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#059669] border border-[#6EE7B7]'
                              : 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 text-white shadow-xs'
                          }`}
                        >
                          <span>
                            {track.lessonDone ? 'Xem lại bài học' : 'Mở bài học (+20 XP)'}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* STEP 2: ONLINE VOCAB & GRAMMAR PRACTICE */}
                      <div
                        className={`p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                          activeStepNum === 2 ? 'bg-[#F8FBFF]/60' : 'bg-white'
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#059669]">
                              <Keyboard className="w-4 h-4 shrink-0" />
                              <span>2. Tự luyện ở nhà</span>
                            </span>
                            {track.vocabTotal > 0 && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#059669] tabular-nums">
                                {vocabPracticeDone && <CheckCircle2 className="w-3.5 h-3.5" />}
                                <span>
                                  {track.vocabMastered}/{track.vocabTotal} từ
                                </span>
                              </span>
                            )}
                          </div>

                          {track.practiceAssignments.length > 0 ? (
                            <div className="divide-y divide-[#E2E8F0]">
                              {track.practiceAssignments.map((asg) => {
                                const total = asg.items.length;
                                const mastered = asg.items.filter(
                                  (i) =>
                                    Boolean(masteryMap[i.id]) ||
                                    practiceMasteredWords.has(normalizeWordKey(i.en))
                                ).length;
                                const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
                                const done = total > 0 && mastered === total;
                                const best = bestScores[asg.id] || 0;

                                return (
                                  <div
                                    key={asg.id}
                                    className="py-2.5 first:pt-0 last:pb-0 space-y-2"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <p className="text-xs sm:text-sm font-extrabold text-[#0F2744] leading-snug line-clamp-2">
                                        {asg.title}
                                      </p>
                                      {done && (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#059669] whitespace-nowrap shrink-0">
                                          <CheckCircle2 className="w-3.5 h-3.5" />
                                          <span>Xong</span>
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-[#64748B] tabular-nums">
                                      {MODE_LABELS[asg.recommendedMode]} · Thuộc {mastered}/{total} từ
                                      {best > 0 ? ` · Cao nhất ${best}` : ''}
                                    </p>
                                    <div className="h-1.5 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
                                      <div
                                        className="h-full rounded-full bg-[#10B981] transition-[width] duration-200"
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => onOpenAssignment(asg)}
                                      className={`w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                                        done
                                          ? 'bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#059669] border border-[#6EE7B7]'
                                          : 'bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-105 text-white shadow-xs'
                                      }`}
                                    >
                                      <span>
                                        {done ? 'Ôn lại từ vựng' : 'Luyện từ ngay (+30 XP)'}
                                      </span>
                                      <ArrowRight className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          ) : lesson.vocabItems.length > 0 && onPracticeLessonVocab ? (
                            <div className="space-y-2.5">
                              <p className="text-xs text-[#64748B] tabular-nums">
                                Đã thuộc {track.vocabMastered}/{lesson.vocabItems.length} từ
                              </p>
                              <div className="h-1.5 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[#10B981] transition-[width] duration-200"
                                  style={{
                                    width: `${
                                      track.vocabTotal > 0
                                        ? Math.round((track.vocabMastered / track.vocabTotal) * 100)
                                        : 0
                                    }%`,
                                  }}
                                />
                              </div>
                              <div className="grid grid-cols-2 gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => onPracticeLessonVocab(lesson, 'typing')}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap"
                                >
                                  <Keyboard className="w-3.5 h-3.5 shrink-0" />
                                  <span>Luyện gõ từ</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onPracticeLessonVocab(lesson, 'dictation')}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap"
                                >
                                  <Headphones className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                                  <span>Nghe chép</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="text-xs text-[#64748B]">Chưa có bài luyện từ.</p>
                          )}
                        </div>

                        {onOpenGrammar && track.matchedGrammar && (
                          <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-[#0369A1]">
                                Chủ điểm Ngữ pháp
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                                  track.grammarDone ? 'text-[#059669]' : 'text-[#B45309]'
                                }`}
                              >
                                {track.grammarDone && <CheckCircle2 className="w-3.5 h-3.5" />}
                                <span>
                                  {track.grammarDone
                                    ? 'Đã hoàn thành'
                                    : `Chưa làm · +${track.matchedGrammar.xpReward} XP`}
                                </span>
                              </span>
                            </div>
                            <p className="text-xs font-extrabold text-[#0F2744] leading-snug">
                              {track.matchedGrammar.viTitle}
                            </p>
                            <button
                              type="button"
                              onClick={() => onOpenGrammar(track.matchedGrammar!.id, classInfo.id)}
                              className={`w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                                track.grammarDone
                                  ? 'bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#059669] border border-[#6EE7B7]'
                                  : 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 text-white shadow-xs'
                              }`}
                            >
                              <span>
                                {track.grammarDone
                                  ? 'Ôn lại Ngữ pháp'
                                  : `Học Ngữ pháp (+${track.matchedGrammar.xpReward} XP)`}
                              </span>
                              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* STEP 3: ONLINE TESTING & GRADING */}
                      <div
                        className={`p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                          activeStepNum === 3 ? 'bg-[#F8FBFF]/60' : 'bg-white'
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#B45309]">
                              <FileText className="w-4 h-4 shrink-0" />
                              <span>3. Kiểm tra &amp; Nộp bài</span>
                            </span>
                            {step3Done && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#059669]">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Hoàn thành</span>
                              </span>
                            )}
                          </div>

                          {!track.hasUnitReview &&
                          track.testAssignments.length === 0 &&
                          track.unitWorksheets.length === 0 ? (
                            <p className="text-xs text-[#64748B]">
                              Chưa có bài kiểm tra riêng.
                            </p>
                          ) : (
                            <div className="divide-y divide-[#E2E8F0]">
                              {track.unitWorksheets.map((ws) => {
                                const sub = worksheetSubmissions[ws.id];
                                const done = Boolean(sub);
                                return (
                                  <div
                                    key={ws.id}
                                    className="py-2.5 first:pt-0 last:pb-0 space-y-2"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[11px] font-bold text-[#B45309]">
                                        Phiếu bài tập nộp cô
                                      </span>
                                      <span
                                        className={`inline-flex items-center gap-1 text-[11px] font-bold tabular-nums ${
                                          done ? 'text-[#059669]' : 'text-[#0284C7]'
                                        }`}
                                      >
                                        {done && <CheckCircle2 className="w-3.5 h-3.5" />}
                                        <span>
                                          {done ? `Đã nộp · ${sub.score}/${sub.maxScore}` : 'Chưa nộp'}
                                        </span>
                                      </span>
                                    </div>
                                    <p className="text-xs sm:text-sm font-extrabold text-[#0F2744] leading-snug">
                                      {ws.title}
                                    </p>
                                    <p className="text-[11px] text-[#64748B] tabular-nums">
                                      {ws.questions.length} câu · {ws.totalPoints} điểm
                                      {ws.dueDate ? ` · Hạn ${ws.dueDate}` : ''}
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => onOpenWorksheet(ws)}
                                      className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                                        done
                                          ? 'bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#059669] border border-[#6EE7B7]'
                                          : 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 text-white shadow-xs'
                                      }`}
                                    >
                                      <span>
                                        {done ? 'Xem điểm / Làm lại' : 'Làm bài nộp cô (+35 XP)'}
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
                                    className="py-2.5 first:pt-0 last:pb-0 space-y-2"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[11px] font-bold text-[#6D28D9]">
                                        Kiểm tra chính tả
                                      </span>
                                      <span
                                        className={`inline-flex items-center gap-1 text-[11px] font-bold tabular-nums ${
                                          done ? 'text-[#059669]' : 'text-[#64748B]'
                                        }`}
                                      >
                                        {done && <CheckCircle2 className="w-3.5 h-3.5" />}
                                        <span>
                                          {done ? 'Đã đạt' : `${mastered}/${total} từ`}
                                        </span>
                                      </span>
                                    </div>
                                    <p className="text-xs sm:text-sm font-extrabold text-[#0F2744] leading-snug">
                                      {asg.title}
                                    </p>
                                    {best > 0 && (
                                      <p className="text-[11px] text-[#64748B] tabular-nums">
                                        Điểm cao nhất: {best}
                                      </p>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => onOpenAssignment(asg)}
                                      className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                                        done
                                          ? 'bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#059669] border border-[#6EE7B7]'
                                          : 'bg-gradient-to-r from-[#F59E0B] to-[#EA580C] hover:brightness-105 text-white shadow-xs'
                                      }`}
                                    >
                                      <span>
                                        {done ? 'Làm lại' : 'Vào kiểm tra (+30 XP)'}
                                      </span>
                                      <ArrowRight className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                );
                              })}

                              {track.hasUnitReview && onOpenReview && (
                                <div className="py-2.5 first:pt-0 last:pb-0 space-y-2.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="text-xs sm:text-sm font-extrabold text-[#0F2744] leading-snug">
                                      Ôn thi thử · {track.unitLabelText}
                                    </p>
                                    <span className="text-[11px] font-bold text-[#6D28D9] whitespace-nowrap">
                                      Part 1 &amp; 2
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-[#64748B] leading-relaxed">
                                    Part 1: Nghe gõ 2 chữ đầu · Part 2: 5 dạng bài tổng hợp.
                                  </p>
                                  <div className="grid grid-cols-2 gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenReview('part1', undefined, classInfo.id, track.unitKey)
                                      }
                                      className={`inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                                        track.unitPart1Done
                                          ? 'bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#059669] border border-[#6EE7B7]'
                                          : 'bg-[#F5F3FF] hover:bg-[#EDE9FE] text-[#6D28D9] border border-[#DDD6FE]'
                                      }`}
                                    >
                                      <span>
                                        {track.unitPart1Done ? 'Ôn lại P1' : 'Part 1 (+25 XP)'}
                                      </span>
                                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenReview('part2', undefined, classInfo.id, track.unitKey)
                                      }
                                      className={`inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                                        track.unitPart2Done
                                          ? 'bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#059669] border border-[#6EE7B7]'
                                          : 'bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#0369A1] border border-[#BFDBFE]'
                                      }`}
                                    >
                                      <span>
                                        {track.unitPart2Done ? 'Ôn lại P2' : 'Part 2 (+35 XP)'}
                                      </span>
                                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </section>
                );
              })()}
            </div>
          )}

          {/* Class-wide Comprehensive Tests & Standalone Practice */}
          {hasClassWideTests && (
            <section className="space-y-3 pt-2 border-t border-[#DCE7F5]">
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                <h4 className="font-display text-sm sm:text-base font-extrabold text-[#0F2744]">
                  Kiểm tra &amp; Ôn tập toàn lớp
                </h4>
                <p className="text-xs text-[#64748B]">
                  Bài tổng hợp nhiều buổi học do cô giáo giao chung cho cả lớp
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {standalonePracticeAssignments.map((asg) => {
                  const total = asg.items.length;
                  const mastered = asg.items.filter(
                    (i) =>
                      Boolean(masteryMap[i.id]) ||
                      practiceMasteredWords.has(normalizeWordKey(i.en))
                  ).length;
                  const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
                  const done = total > 0 && mastered === total;
                  return (
                    <article
                      key={asg.id}
                      className="rounded-2xl border border-[#DCE7F5] bg-white p-4 flex flex-col justify-between gap-3 shadow-2xs hover:border-[#7DD3FC] transition-colors"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                          <span className="text-[#059669]">
                            {MODE_LABELS[asg.recommendedMode]} · {total} từ
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 tabular-nums ${
                              done ? 'text-[#059669]' : 'text-[#64748B]'
                            }`}
                          >
                            {done && <CheckCircle2 className="w-3.5 h-3.5" />}
                            <span>{done ? 'Đã xong' : `${mastered}/${total}`}</span>
                          </span>
                        </div>
                        <h5 className="font-display text-sm sm:text-base font-extrabold text-[#0F2744] leading-snug line-clamp-2">
                          {asg.title}
                        </h5>
                        <div className="h-1.5 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#10B981]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenAssignment(asg)}
                        className={`w-full px-4 py-2.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                          done
                            ? 'bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#059669] border border-[#6EE7B7]'
                            : 'bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-105 text-white shadow-xs'
                        }`}
                      >
                        {done ? 'Ôn lại từ vựng' : 'Luyện từ (+30 XP)'}
                      </button>
                    </article>
                  );
                })}

                {standaloneTests.map((asg) => {
                  const total = asg.items.length;
                  const mastered = asg.items.filter((i) => masteryMap[i.id]).length;
                  const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
                  const done = total > 0 && mastered === total;
                  const best = bestScores[asg.id] || 0;
                  return (
                    <article
                      key={asg.id}
                      className="rounded-2xl border border-[#DCE7F5] bg-white p-4 flex flex-col justify-between gap-3 shadow-2xs hover:border-[#7DD3FC] transition-colors"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                          <span className="text-[#6D28D9]">
                            Kiểm tra chính tả · {total} từ
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 tabular-nums ${
                              done ? 'text-[#059669]' : 'text-[#B45309]'
                            }`}
                          >
                            {done && <CheckCircle2 className="w-3.5 h-3.5" />}
                            <span>{done ? 'Đã đạt' : `${mastered}/${total}`}</span>
                          </span>
                        </div>
                        <h5 className="font-display text-sm sm:text-base font-extrabold text-[#0F2744] leading-snug line-clamp-2">
                          {asg.title}
                        </h5>
                        <div className="space-y-1">
                          <div className="h-1.5 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                done ? 'bg-[#10B981]' : 'bg-[#7C3AED]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          {best > 0 && (
                            <p className="text-[11px] text-[#64748B] tabular-nums">
                              Điểm cao nhất: {best}
                            </p>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenAssignment(asg)}
                        className={`w-full px-4 py-2.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                          done
                            ? 'bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#059669] border border-[#6EE7B7]'
                            : 'bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:brightness-105 text-white shadow-xs'
                        }`}
                      >
                        {done ? 'Làm lại bài kiểm tra' : 'Kiểm tra (+30 XP)'}
                      </button>
                    </article>
                  );
                })}

                {standaloneWorksheets.map((ws) => {
                  const sub = worksheetSubmissions[ws.id];
                  const done = Boolean(sub);
                  const isPart2 = ws.title.toLowerCase().includes('part 2');
                  const scorePct =
                    done && sub.maxScore > 0
                      ? Math.min(100, Math.round((sub.score / sub.maxScore) * 100))
                      : 0;
                  return (
                    <article
                      key={ws.id}
                      className="rounded-2xl border border-[#DCE7F5] bg-white p-4 flex flex-col justify-between gap-3 shadow-2xs hover:border-[#7DD3FC] transition-colors"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                          <span className={isPart2 ? 'text-[#0F766E]' : 'text-[#B45309]'}>
                            {isPart2 ? 'Phiếu vận dụng' : 'Worksheet'} · {ws.questions.length} câu ·{' '}
                            {ws.totalPoints} điểm
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 tabular-nums ${
                              done ? 'text-[#059669]' : 'text-[#0284C7]'
                            }`}
                          >
                            {done && <CheckCircle2 className="w-3.5 h-3.5" />}
                            <span>{done ? `${sub.score}/${sub.maxScore}` : 'Chưa nộp'}</span>
                          </span>
                        </div>
                        <h5 className="font-display text-sm sm:text-base font-extrabold text-[#0F2744] leading-snug line-clamp-2">
                          {ws.title}
                        </h5>
                        {done ? (
                          <div className="h-1.5 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#10B981]"
                              style={{ width: `${scorePct}%` }}
                            />
                          </div>
                        ) : ws.dueDate ? (
                          <p className="text-xs text-[#64748B]">Hạn nộp: {ws.dueDate}</p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenWorksheet(ws)}
                        className={`w-full px-4 py-2.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                          done
                            ? 'bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#059669] border border-[#6EE7B7]'
                            : 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 text-white shadow-xs'
                        }`}
                      >
                        {done ? 'Xem điểm / Làm lại' : 'Làm bài (+35 XP)'}
                      </button>
                    </article>
                  );
                })}

                {showFallbackReviewPart1 && onOpenReview && (
                  <article className="rounded-2xl border border-[#DCE7F5] bg-white p-4 flex flex-col justify-between gap-3 shadow-2xs hover:border-[#7DD3FC] transition-colors">
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-[#6D28D9]">
                        Tổng hợp {classInfo.name} · Chính tả
                      </p>
                      <h5 className="font-display text-sm sm:text-base font-extrabold text-[#0F2744] leading-snug line-clamp-2">
                        Part 1 · Chính tả 2 chữ đầu (Cả lớp)
                      </h5>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenReview('part1', undefined, classInfo.id)}
                      className="w-full px-4 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap"
                    >
                      Làm Part 1 (+25 XP)
                    </button>
                  </article>
                )}

                {showFallbackReviewPart2 && onOpenReview && (
                  <article className="rounded-2xl border border-[#DCE7F5] bg-white p-4 flex flex-col justify-between gap-3 shadow-2xs hover:border-[#7DD3FC] transition-colors">
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-[#0F766E]">
                        Tổng hợp {classInfo.name} · Vận dụng
                      </p>
                      <h5 className="font-display text-sm sm:text-base font-extrabold text-[#0F2744] leading-snug line-clamp-2">
                        Part 2 · Bài tập vận dụng (Cả lớp)
                      </h5>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenReview('part2', undefined, classInfo.id)}
                      className="w-full px-4 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap"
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
                      className="rounded-2xl border border-[#DCE7F5] bg-white p-4 flex flex-col justify-between gap-3 shadow-2xs hover:border-[#7DD3FC] transition-colors"
                    >
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold text-[#0284C7]">{task.courseName}</p>
                        <h5 className="font-display text-sm sm:text-base font-extrabold text-[#0F2744] leading-snug">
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
                          className="w-full px-4 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap"
                        >
                          {done ? 'Xem lại bài tập' : 'Mở bài tập ngay'}
                        </button>
                      ) : (
                        <a
                          href={task.externalUrl || task.alternateLink || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap"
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
        <div className="divide-y divide-[#DCE7F5] border border-[#DCE7F5] rounded-2xl overflow-hidden bg-white">
          {allActivities.map((item) => (
            <div
              key={item.key}
              className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white hover:bg-[#F8FBFF] transition-colors"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  <span
                    className={
                      item.phase === 'offline'
                        ? 'text-[#0284C7]'
                        : item.phase === 'practice'
                        ? 'text-[#059669]'
                        : 'text-[#B45309]'
                    }
                  >
                    {item.phaseLabel}
                  </span>
                  <span className="text-[#94A3B8]">·</span>
                  <span className="text-[#64748B] tabular-nums">{item.meta}</span>
                </div>
                <h4 className="font-display text-sm sm:text-base font-extrabold text-[#0F2744]">
                  {item.title}
                </h4>
                {item.submission && (
                  <p className="text-xs font-bold text-[#059669] tabular-nums">
                    Điểm: {item.submission.score}/{item.submission.maxScore}
                    {item.submission.teacherFeedback
                      ? ` · ${item.submission.teacherFeedback}`
                      : ''}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3 shrink-0 self-start sm:self-center">
                {item.completed && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#059669] whitespace-nowrap">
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
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap"
                  >
                    <span>{item.ctaLabel}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => launchActivity(item)}
                    className={`px-4 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                      item.completed
                        ? 'bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155]'
                        : item.phase === 'offline'
                        ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 text-white shadow-xs'
                        : item.phase === 'practice'
                        ? 'bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-105 text-white shadow-xs'
                        : 'bg-gradient-to-r from-[#F59E0B] to-[#EA580C] hover:brightness-105 text-white shadow-xs'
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
