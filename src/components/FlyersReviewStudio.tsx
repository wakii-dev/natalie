import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckSquare,
  Eye,
  EyeOff,
  FileText,
  Lightbulb,
  Printer,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  ClassLevel,
  DICTATION_PACKS,
  DictationItem,
  DictationPack,
  getPart2DataForClass,
} from '../data/flyersReviewData';
import { VocabItem } from '../data/flyersDecks';
import {
  ClassLesson,
  CloudCompanionState,
  TeacherAssignment,
} from '../utils/firestoreSync';
import { getCompanionStage } from '../utils/companion';
import { checkDictationAnswer, checkSimpleAnswer } from '../utils/answerMatch';
import { speakEnglish } from '../utils/speech';
import {
  ASSISTANT_COACH_COMMAND_EVENT,
  AssistantCoachCommandDetail,
  emitLiveActivityEvent,
} from '../utils/petBridge';
import { CompanionMascot } from './CompanionMascot';
import { BrandLogo } from './BrandLogo';
import { ReviewPart1Dictation } from './ReviewPart1Dictation';
import { ReviewPart2Practice } from './ReviewPart2Practice';
import {
  ClassReviewPart2Practice,
  buildClassScopedPart2Data,
  gradeClassScopedPart2,
} from './ClassReviewPart2Practice';
import { extractLessonUnitGroup } from '../utils/part2Generator';
import { ReviewBoardGallery } from './ReviewBoardGallery';

export type ReviewTabView = 'full' | 'part1' | 'part2' | 'boards';

interface FlyersReviewStudioProps {
  initialTab?: ReviewTabView;
  initialClassLevel?: ClassLevel;
  initialUnitKey?: string;
  initialLessonId?: string;
  isStudentView?: boolean;
  activeClassId?: string;
  activeClassName?: string;
  activeClassSubtitle?: string;
  availableClasses?: Array<{ id: string; name: string }>;
  onSelectClass?: (classId: string) => void;
  classLessons?: ClassLesson[];
  classAssignments?: TeacherAssignment[];
  loading?: boolean;
  companion: CloudCompanionState;
  defaultStudentName?: string;
  onAwardStudyXp: (xpAmount: number, taskId: string) => void;
  onGoHome: () => void;
}

const STORAGE_KEY = 'flyers_review_studio_v1';

interface SavedReviewState {
  classLevel: ClassLevel;
  packId: string;
  studentName: string;
  studentDate: string;
  studentClass: string;
  part1Answers: Record<string, string>;
  part2Answers: Record<string, string>;
}

function buildDictationPrefix(word: string): string {
  const trimmed = word.trim();
  if (trimmed.length <= 2) return trimmed.slice(0, 1);
  return trimmed.slice(0, 2);
}

export function FlyersReviewStudio({
  initialTab = 'full',
  initialClassLevel,
  initialUnitKey,
  initialLessonId,
  isStudentView = false,
  activeClassId,
  activeClassName,
  activeClassSubtitle: _activeClassSubtitle,
  availableClasses = [],
  onSelectClass,
  classLessons = [],
  classAssignments = [],
  loading = false,
  companion,
  defaultStudentName = '',
  onAwardStudyXp,
  onGoHome,
}: FlyersReviewStudioProps) {
  // Whenever a classroom is active (or in student view), Part 1 & Part 2 strictly follow that class & its units
  const useClassScopedReview = Boolean(activeClassId) || isStudentView;
  const hideScopeBar = isStudentView;

  const [activeView, setActiveView] = useState<ReviewTabView>(
    initialTab === 'boards' && useClassScopedReview ? 'full' : initialTab
  );
  const [classLevel, setClassLevel] = useState<ClassLevel>(initialClassLevel || 'B');
  const [packId, setPackId] = useState<string>('dec6-both');
  const [selectedUnitFilter, setSelectedUnitFilter] = useState<string>(initialUnitKey || 'all');
  const [selectedLessonFilter, setSelectedLessonFilter] = useState<string>(
    initialLessonId || 'all'
  );
  const [printPreview, setPrintPreview] = useState(false);
  const [checked, setChecked] = useState(false);
  const [showAnswerKey, setShowAnswerKey] = useState(false);
  const [rewardBanner, setRewardBanner] = useState<string | null>(null);

  const [studentName, setStudentName] = useState(defaultStudentName);
  const [studentDate, setStudentDate] = useState('');
  const [studentClass, setStudentClass] = useState(activeClassName || '');
  const [part1Answers, setPart1Answers] = useState<Record<string, string>>({});
  const [part2Answers, setPart2Answers] = useState<Record<string, string>>({});
  const [reviewPauseTip, setReviewPauseTip] = useState<{
    headline: string;
    detail: string;
    speakWord?: string;
  } | null>(null);

  const effectiveStorageKey = useMemo(
    () => (activeClassId ? `${STORAGE_KEY}_${activeClassId}` : STORAGE_KEY),
    [activeClassId]
  );

  useEffect(() => {
    setActiveView(initialTab === 'boards' && useClassScopedReview ? 'full' : initialTab);
  }, [initialTab, useClassScopedReview]);

  useEffect(() => {
    if (initialClassLevel) {
      setClassLevel(initialClassLevel);
    }
  }, [initialClassLevel]);

  useEffect(() => {
    setSelectedUnitFilter(initialUnitKey || 'all');
    setSelectedLessonFilter(initialLessonId || 'all');
    setChecked(false);
    setRewardBanner(null);
    if (activeClassName) {
      setStudentClass(activeClassName);
    }
  }, [activeClassId, activeClassName, initialUnitKey, initialLessonId]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(effectiveStorageKey);
      if (!raw) {
        setPart1Answers({});
        setPart2Answers({});
        return;
      }
      const parsed = JSON.parse(raw) as Partial<SavedReviewState>;
      if (!initialClassLevel && (parsed.classLevel === 'A' || parsed.classLevel === 'B')) {
        setClassLevel(parsed.classLevel);
      }
      if (parsed.packId && DICTATION_PACKS.some((p) => p.id === parsed.packId)) {
        setPackId(parsed.packId);
      }
      if (typeof parsed.studentName === 'string' && parsed.studentName) {
        setStudentName(parsed.studentName);
      }
      if (typeof parsed.studentDate === 'string') setStudentDate(parsed.studentDate);
      if (typeof parsed.studentClass === 'string' && parsed.studentClass) {
        setStudentClass(parsed.studentClass);
      }
      setPart1Answers(parsed.part1Answers || {});
      setPart2Answers(parsed.part2Answers || {});
    } catch {
      // Ignore invalid saved state
    }
  }, [effectiveStorageKey, initialClassLevel]);

  useEffect(() => {
    try {
      const stateToSave: SavedReviewState = {
        classLevel,
        packId,
        studentName,
        studentDate,
        studentClass,
        part1Answers,
        part2Answers,
      };
      localStorage.setItem(effectiveStorageKey, JSON.stringify(stateToSave));
    } catch {
      // Ignore quota errors
    }
  }, [
    effectiveStorageKey,
    classLevel,
    packId,
    studentName,
    studentDate,
    studentClass,
    part1Answers,
    part2Answers,
  ]);

  const companionStage = useMemo(() => getCompanionStage(companion.xp), [companion.xp]);

  // --- Legacy Prepare 3 Unit 1/2/4 packs ---
  const availableLegacyPacks = useMemo(
    () =>
      classLevel === 'A'
        ? DICTATION_PACKS.filter((p) => !p.includesUnit4)
        : DICTATION_PACKS,
    [classLevel]
  );

  const currentLegacyPack = useMemo(
    () => availableLegacyPacks.find((p) => p.id === packId) ?? availableLegacyPacks[0],
    [availableLegacyPacks, packId]
  );

  // --- Active-class dynamic units, lessons, vocab & Part 1/Part 2 data ---
  const lessonsWithVocab = useMemo(
    () => classLessons.filter((l) => l.vocabItems.length > 0),
    [classLessons]
  );

  const unitGroups = useMemo(() => {
    const map = new Map<
      string,
      { key: string; label: string; lessons: ClassLesson[]; wordCount: number }
    >();
    for (const lesson of lessonsWithVocab) {
      const info = extractLessonUnitGroup(lesson);
      const existing = map.get(info.key);
      if (existing) {
        existing.lessons.push(lesson);
        existing.wordCount += lesson.vocabItems.length;
      } else {
        map.set(info.key, {
          key: info.key,
          label: info.label,
          lessons: [lesson],
          wordCount: lesson.vocabItems.length,
        });
      }
    }
    return Array.from(map.values());
  }, [lessonsWithVocab]);

  useEffect(() => {
    if (initialLessonId) {
      const matched = lessonsWithVocab.find((l) => l.id === initialLessonId);
      if (matched) {
        const unitInfo = extractLessonUnitGroup(matched);
        setSelectedUnitFilter(unitInfo.key);
        setSelectedLessonFilter(matched.id);
        return;
      }
    }
    if (initialUnitKey && unitGroups.some((g) => g.key === initialUnitKey)) {
      setSelectedUnitFilter(initialUnitKey);
      setSelectedLessonFilter('all');
    }
  }, [initialLessonId, initialUnitKey, lessonsWithVocab, unitGroups]);

  const activeUnitGroup = useMemo(
    () => unitGroups.find((g) => g.key === selectedUnitFilter) || null,
    [unitGroups, selectedUnitFilter]
  );

  const effectiveUnitFilter = activeUnitGroup ? activeUnitGroup.key : 'all';

  const lessonsInSelectedUnit = useMemo(
    () =>
      effectiveUnitFilter === 'all'
        ? lessonsWithVocab
        : lessonsWithVocab.filter(
            (l) => extractLessonUnitGroup(l).key === effectiveUnitFilter
          ),
    [lessonsWithVocab, effectiveUnitFilter]
  );

  const effectiveLessonFilter = useMemo(
    () =>
      selectedLessonFilter !== 'all' &&
      lessonsInSelectedUnit.some((l) => l.id === selectedLessonFilter)
        ? selectedLessonFilter
        : 'all',
    [selectedLessonFilter, lessonsInSelectedUnit]
  );

  const scopedTargetLessons = useMemo(
    () =>
      effectiveLessonFilter === 'all'
        ? lessonsInSelectedUnit
        : lessonsInSelectedUnit.filter((l) => l.id === effectiveLessonFilter),
    [lessonsInSelectedUnit, effectiveLessonFilter]
  );

  const scopedGrammarLessons = useMemo(() => {
    if (effectiveLessonFilter !== 'all') {
      return classLessons.filter((l) => l.id === effectiveLessonFilter);
    }
    if (effectiveUnitFilter !== 'all') {
      return classLessons.filter(
        (l) => extractLessonUnitGroup(l).key === effectiveUnitFilter
      );
    }
    return classLessons;
  }, [classLessons, effectiveUnitFilter, effectiveLessonFilter]);

  const scopedVocabSources = useMemo(() => {
    const collected: Array<VocabItem & { sourceLabel: string }> = [];
    const seenEn = new Set<string>();

    for (const lesson of scopedTargetLessons) {
      const sourceLabel = lesson.unitLabel || lesson.title;
      for (const item of lesson.vocabItems) {
        const key = item.en.trim().toLowerCase();
        if (!key || seenEn.has(key)) continue;
        seenEn.add(key);
        collected.push({ ...item, sourceLabel });
      }
    }

    if (
      collected.length === 0 &&
      effectiveUnitFilter === 'all' &&
      effectiveLessonFilter === 'all'
    ) {
      for (const asg of classAssignments) {
        for (const item of asg.items) {
          const key = item.en.trim().toLowerCase();
          if (!key || seenEn.has(key)) continue;
          seenEn.add(key);
          collected.push({ ...item, sourceLabel: asg.title });
        }
      }
    }

    return collected;
  }, [scopedTargetLessons, effectiveUnitFilter, effectiveLessonFilter, classAssignments]);

  const classScopedDictationPack = useMemo<DictationPack>(() => {
    const selectedLesson =
      effectiveLessonFilter !== 'all'
        ? lessonsInSelectedUnit.find((l) => l.id === effectiveLessonFilter)
        : undefined;

    const items: DictationItem[] = scopedVocabSources.map((item) => ({
      id: `cls-p1-${item.id}`,
      vi: item.vi,
      prefix: buildDictationPrefix(item.en),
      answer: item.en.trim(),
      boardTag: item.sourceLabel,
    }));

    const unitScopeLabel = selectedLesson
      ? selectedLesson.unitLabel
        ? `${selectedLesson.unitLabel} — ${selectedLesson.title}`
        : selectedLesson.title
      : activeUnitGroup
      ? activeUnitGroup.label
      : 'Tất cả Unit';

    return {
      id: `class-${activeClassId || 'current'}-${effectiveUnitFilter}-${effectiveLessonFilter}`,
      title: selectedLesson
        ? `${selectedLesson.unitLabel ? `${selectedLesson.unitLabel} — ` : ''}${selectedLesson.title}`
        : activeUnitGroup
        ? `${activeUnitGroup.label}${activeClassName ? ` · Lớp ${activeClassName}` : ''}`
        : `Tổng hợp lớp ${activeClassName || ''}`.trim(),
      dateLabel: `${activeClassName ? `Lớp ${activeClassName}` : 'Lớp đang học'} · ${
        activeUnitGroup ? activeUnitGroup.label : `${unitGroups.length || 1} Unit`
      }`,
      description: selectedLesson
        ? `Tổng hợp ${items.length} từ vựng trọng tâm từ bài "${selectedLesson.title}".`
        : activeUnitGroup
        ? `Tổng hợp ${items.length} từ vựng từ ${activeUnitGroup.lessons.length} bài học thuộc ${activeUnitGroup.label}.`
        : `Tổng hợp ${items.length} từ vựng từ ${lessonsWithVocab.length || 1} bài học của lớp.`,
      worksheetHeading: `${(activeClassName || 'CLASS').toUpperCase()} · ${unitScopeLabel.toUpperCase()}`,
      subtitle: 'VOCABULARY DICTATION & PRACTICE',
      includesUnit4: false,
      items,
    };
  }, [
    scopedVocabSources,
    effectiveLessonFilter,
    effectiveUnitFilter,
    lessonsInSelectedUnit,
    activeUnitGroup,
    unitGroups.length,
    lessonsWithVocab.length,
    activeClassId,
    activeClassName,
  ]);

  const classScopedPart2Data = useMemo(
    () => buildClassScopedPart2Data(scopedVocabSources, scopedGrammarLessons),
    [scopedVocabSources, scopedGrammarLessons]
  );

  const activePack = useClassScopedReview ? classScopedDictationPack : currentLegacyPack;

  const firstUnansweredPart1 = useMemo(
    () => activePack.items.find((item) => !(part1Answers[item.id] ?? '').trim()) || null,
    [activePack.items, part1Answers]
  );

  useEffect(() => {
    const viewLabel =
      activeView === 'part1'
        ? 'Part 1: Chính tả'
        : activeView === 'part2'
        ? 'Part 2: Bài tập'
        : activeView === 'boards'
        ? 'Ảnh bảng lớp'
        : 'Phiếu đầy đủ (Part 1 & 2)';
    emitLiveActivityEvent({
      activityKind: 'review',
      title: activePack.title,
      phase: 'playing',
      outcome: 'info',
      emote: 'think',
      silentSpeech: true,
      canHint: !checked && !printPreview && activeView !== 'boards',
      word: firstUnansweredPart1
        ? { en: firstUnansweredPart1.answer, vi: firstUnansweredPart1.vi }
        : null,
      progressLabel: viewLabel,
    });
  }, [activeView, activePack.title, checked, printPreview, firstUnansweredPart1]);

  useEffect(() => {
    const onCoachCommand = (ev: Event) => {
      const detail = (ev as CustomEvent<AssistantCoachCommandDetail>).detail;
      if (!detail || activeView === 'boards' || printPreview) return;
      if (detail.command === 'hint') {
        if ((activeView === 'full' || activeView === 'part1') && firstUnansweredPart1) {
          setReviewPauseTip({
            headline: `Gợi ý Part 1 · ${firstUnansweredPart1.vi}`,
            detail: `Từ này bắt đầu bằng "${firstUnansweredPart1.prefix}..." và có ${firstUnansweredPart1.answer.length} chữ cái. Bấm nút nghe nếu cần nghe phát âm chậm nhé!`,
            speakWord: firstUnansweredPart1.answer,
          });
        } else {
          setReviewPauseTip({
            headline: 'Gợi ý Part 2',
            detail: 'Thử đối chiếu Word Bank / thì động từ quá khứ hoặc làm câu dễ trước nhé!',
          });
        }
      } else if (detail.command === 'speak-slow' && firstUnansweredPart1) {
        speakEnglish(firstUnansweredPart1.answer, 0.68);
      }
    };
    window.addEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCommand);
    return () => window.removeEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCommand);
  }, [activeView, printPreview, firstUnansweredPart1]);

  useEffect(() => {
    setReviewPauseTip(null);
    if (checked || printPreview || activeView === 'boards' || activePack.items.length === 0) {
      return;
    }

    const timer = window.setTimeout(() => {
      const hasPart1Target =
        (activeView === 'full' || activeView === 'part1') && Boolean(firstUnansweredPart1);
      const nextTip =
        hasPart1Target && firstUnansweredPart1
          ? {
              headline: `Gợi ý từ "${firstUnansweredPart1.vi}"`,
              detail: `Bắt đầu bằng "${firstUnansweredPart1.prefix}..." (${firstUnansweredPart1.answer.length} chữ cái). Cậu có thể bấm nghe phát âm gợi ý ngay bên cạnh nhé!`,
              speakWord: firstUnansweredPart1.answer,
            }
          : {
              headline: 'Mẹo làm Part 2 nhanh hơn',
              detail:
                'Thử chọn từ gợi ý trong Word Bank hoặc bỏ qua câu khó để làm câu chắc chắn trước nhé!',
            };
      setReviewPauseTip(nextTip);
      emitLiveActivityEvent({
        activityKind: 'review',
        title: activePack.title,
        phase: 'playing',
        outcome: 'info',
        emote: 'think',
        silentSpeech: false,
        canHint: true,
        word:
          hasPart1Target && firstUnansweredPart1
            ? { en: firstUnansweredPart1.answer, vi: firstUnansweredPart1.vi }
            : null,
        hintText: nextTip.detail,
        message: `${nextTip.headline}: ${nextTip.detail}`,
      });
    }, 20_000);

    return () => window.clearTimeout(timer);
  }, [
    checked,
    printPreview,
    activeView,
    activePack.id,
    activePack.title,
    activePack.items.length,
    classLevel,
    part1Answers,
    part2Answers,
    firstUnansweredPart1,
  ]);

  useEffect(() => {
    return () => {
      emitLiveActivityEvent({
        activityKind: 'review',
        title: 'Phiếu ôn tập',
        phase: 'exit',
      });
    };
  }, []);

  const handleClassChange = (nextClass: ClassLevel) => {
    setClassLevel(nextClass);
    setChecked(false);
    setRewardBanner(null);
    if (nextClass === 'A') {
      const selected = DICTATION_PACKS.find((p) => p.id === packId);
      if (selected?.includesUnit4) {
        setPackId('dec6-both');
      }
    }
  };

  const scoreSummary = useMemo(() => {
    let p1Correct = 0;
    const p1Total = activePack.items.length;
    for (const item of activePack.items) {
      if (checkDictationAnswer(item, part1Answers[item.id] ?? '')) {
        p1Correct += 1;
      }
    }

    if (useClassScopedReview) {
      const p2 = gradeClassScopedPart2(classScopedPart2Data, part2Answers);
      return {
        p1Correct,
        p1Total,
        p2Correct: p2.correct,
        p2Total: p2.total,
        totalCorrect: p1Correct + p2.correct,
        totalItems: p1Total + p2.total,
      };
    }

    const { verbs, pairs, blanks, choices, translations } = getPart2DataForClass(classLevel);
    let p2Correct = 0;
    let p2Total = 0;

    for (const v of verbs) {
      p2Total += 1;
      const extraAccept = v.v1 === 'travel' ? ['traveled'] : undefined;
      if (checkSimpleAnswer(part2Answers[`verb-${v.id}`] ?? '', v.v2, extraAccept)) {
        p2Correct += 1;
      }
    }

    for (const p of pairs) {
      p2Total += 1;
      const val = part2Answers[`pair-${p.id}`] ?? '';
      const lowerAns = p.answer.toLowerCase();
      const lowerPrefix = p.prefix.toLowerCase();
      const suffix = lowerAns.startsWith(lowerPrefix)
        ? p.answer.slice(p.prefix.length)
        : p.answer;
      if (
        checkSimpleAnswer(val, suffix, [p.answer, ...(p.acceptAnswers ?? [])]) ||
        checkSimpleAnswer(p.prefix + val, p.answer, p.acceptAnswers)
      ) {
        p2Correct += 1;
      }
    }

    for (const b of blanks) {
      p2Total += 1;
      if (checkSimpleAnswer(part2Answers[`blank-${b.id}-1`] ?? '', b.answer, b.acceptAnswers)) {
        p2Correct += 1;
      }
      if (b.secondAnswer) {
        p2Total += 1;
        if (checkSimpleAnswer(part2Answers[`blank-${b.id}-2`] ?? '', b.secondAnswer, ['exciting'])) {
          p2Correct += 1;
        }
      }
    }

    for (const c of choices) {
      p2Total += 1;
      if ((part2Answers[`choice-${c.id}`] ?? '') === c.answer) {
        p2Correct += 1;
      }
    }

    for (const t of translations) {
      p2Total += 1;
      if (checkSimpleAnswer(part2Answers[`trans-${t.id}`] ?? '', t.answer, t.acceptAnswers)) {
        p2Correct += 1;
      }
    }

    return {
      p1Correct,
      p1Total,
      p2Correct,
      p2Total,
      totalCorrect: p1Correct + p2Correct,
      totalItems: p1Total + p2Total,
    };
  }, [
    activePack,
    useClassScopedReview,
    classScopedPart2Data,
    classLevel,
    part1Answers,
    part2Answers,
  ]);

  const handleToggleCheck = () => {
    const nextChecked = !checked;
    setChecked(nextChecked);

    if (nextChecked) {
      const earnedParts: string[] = [];
      if (
        (activeView === 'full' || activeView === 'part1') &&
        scoreSummary.p1Total > 0 &&
        scoreSummary.p1Correct / scoreSummary.p1Total >= 0.5
      ) {
        onAwardStudyXp(25, `review-p1-${activePack.id}`);
        earnedParts.push('+25 XP Part 1');
      }
      if (
        (activeView === 'full' || activeView === 'part2') &&
        scoreSummary.p2Total > 0 &&
        scoreSummary.p2Correct / scoreSummary.p2Total >= 0.5
      ) {
        const part2TaskId = useClassScopedReview
          ? `review-p2-class-${activeClassId || 'current'}-${effectiveUnitFilter}-${effectiveLessonFilter}`
          : `review-p2-${classLevel}`;
        onAwardStudyXp(35, part2TaskId);
        earnedParts.push('+35 XP Part 2');
      }
      if (earnedParts.length > 0) {
        setRewardBanner(
          `Tuyệt vời! Đã ghi nhận kết quả (${earnedParts.join(' · ')}) cho ${companion.companionName}.`
        );
      } else {
        setRewardBanner(
          `Đã chấm bài! Làm đúng từ 50% mỗi phần trở lên để nhận thêm XP cho ${companion.companionName} nhé.`
        );
      }

      const shownCorrect =
        activeView === 'part1'
          ? scoreSummary.p1Correct
          : activeView === 'part2'
          ? scoreSummary.p2Correct
          : scoreSummary.totalCorrect;
      const shownTotal =
        activeView === 'part1'
          ? scoreSummary.p1Total
          : activeView === 'part2'
          ? scoreSummary.p2Total
          : scoreSummary.totalItems;
      const pct = shownTotal > 0 ? shownCorrect / shownTotal : 0;

      emitLiveActivityEvent({
        activityKind: 'review',
        title: activePack.title,
        phase: earnedParts.length > 0 ? 'win' : 'round_end',
        outcome: pct >= 0.8 ? 'great' : pct >= 0.5 ? 'good' : 'miss',
        emote: pct >= 0.8 ? 'dance' : pct >= 0.5 ? 'celebrate' : 'think',
        jumpSpin: pct >= 0.5,
        score: shownCorrect,
        moodDelta: pct >= 0.5 ? 12 : -4,
        satietyDelta: pct >= 0.5 ? 5 : 0,
        progressLabel: `${shownCorrect}/${shownTotal} câu đúng`,
        message:
          earnedParts.length > 0
            ? `Chấm phiếu ôn tập đạt ${shownCorrect}/${shownTotal}! ${earnedParts.join(' · ')}!`
            : `Đạt ${shownCorrect}/${shownTotal} câu, cố gắng 50% trở lên để nhận thêm thưởng nha!`,
        careReward:
          pct >= 0.5
            ? {
                treats: 1,
                pats: 1,
                dances: pct >= 0.8 ? 1 : 0,
                caption: 'Hoàn thành Phiếu ôn tập! Thưởng chăm sóc thú cưng!',
              }
            : undefined,
      });
    }
  };

  const handlePrint = () => {
    if (activeView === 'boards') {
      setActiveView('full');
    }
    const prevPreview = printPreview;
    setPrintPreview(true);
    window.setTimeout(() => {
      window.print();
      setPrintPreview(prevPreview);
    }, 80);
  };

  const handleReset = () => {
    if (activeView === 'part1') {
      setPart1Answers({});
    } else if (activeView === 'part2') {
      setPart2Answers({});
    } else {
      setPart1Answers({});
      setPart2Answers({});
    }
    setChecked(false);
    setRewardBanner(null);
  };

  const navItems = useMemo<{ id: ReviewTabView; label: string }[]>(() => {
    const items: { id: ReviewTabView; label: string }[] = [
      { id: 'full', label: 'Phiếu đầy đủ (Part 1 & 2)' },
      { id: 'part1', label: 'Part 1: Chính tả' },
      {
        id: 'part2',
        label: useClassScopedReview ? 'Part 2: Bài tập vận dụng' : 'Part 2: Bài tập A–E',
      },
    ];
    if (!useClassScopedReview) {
      items.push({ id: 'boards', label: 'Ảnh bảng lớp (19)' });
    }
    return items;
  }, [useClassScopedReview]);

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#0F2744] atelier-paper-dots">
      {/* Top Bar (Hidden when printing) */}
      <header className="no-print bg-white/90 backdrop-blur-xs border-b border-[#DCE7F5] sticky top-0 z-30">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Trang chủ</span>
            </button>
            <button
              type="button"
              onClick={onGoHome}
              className="hidden sm:inline-flex items-center text-left shrink-0"
            >
              <BrandLogo size="sm" />
            </button>
          </div>

          <nav
            aria-label="Chuyển phần ôn tập"
            className="hidden lg:flex items-center gap-1 p-1 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs"
          >
            {navItems.map((nav) => (
              <button
                key={nav.id}
                type="button"
                onClick={() => setActiveView(nav.id)}
                className={`whitespace-nowrap shrink-0 px-3 py-1.5 rounded-xl font-bold transition-all ${
                  activeView === nav.id
                    ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                    : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
                }`}
              >
                {nav.label}
              </button>
            ))}
          </nav>

          {!hideScopeBar ? (
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In phiếu A4</span>
            </button>
          ) : (
            <div className="hidden sm:block text-xs font-bold text-[#0369A1] tabular-nums shrink-0">
              {activePack.items.length} từ · {activeUnitGroup ? activeUnitGroup.label : activeClassName || 'Lớp học'}
            </div>
          )}
        </div>

        <div className="lg:hidden border-t border-[#DCE7F5] px-4 py-2 flex items-center gap-2 overflow-x-auto bg-[#F8FBFF]">
          {navItems.map((nav) => (
            <button
              key={nav.id}
              type="button"
              onClick={() => setActiveView(nav.id)}
              className={`text-xs font-bold whitespace-nowrap shrink-0 px-3 py-1.5 rounded-xl transition-all ${
                activeView === nav.id
                  ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                  : 'text-[#334155] hover:text-[#0369A1]'
              }`}
            >
              {nav.label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {activeView === 'boards' && !useClassScopedReview ? (
          <ReviewBoardGallery />
        ) : (
          <>
            {/* Companion Motivation Strip (Hidden when printing) */}
            <section className="no-print bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
              <div className="flex items-center gap-3 min-w-0">
                <div className="scale-75 -my-3 -mx-2 shrink-0">
                  <CompanionMascot
                    type={companion.companionType}
                    level={companionStage.stage.level}
                    mood={checked ? 'celebrating' : 'happy'}
                    size="sm"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0284C7] inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />
                    <span>
                      {companion.companionName} đồng hành ôn kiểm tra
                      {activeClassName ? ` · Lớp ${activeClassName}` : ''}
                      {activeUnitGroup ? ` · ${activeUnitGroup.label}` : ''}
                    </span>
                  </p>
                  <p className="text-xs sm:text-sm text-[#334155] mt-0.5">
                    {rewardBanner ||
                      'Làm xong Part 1 (2 chữ đầu) hoặc Part 2 rồi bấm Chấm bài để cộng XP & giữ chuỗi ngày.'}
                  </p>
                </div>
              </div>

              <div className="text-xs font-bold text-[#0369A1] bg-[#EFF6FF] border border-[#BFDBFE] px-3 py-1.5 rounded-xl tabular-nums shrink-0">
                {companion.xp} XP · Chuỗi {companion.streak} ngày
              </div>
            </section>

            {/* Control Bar (Hidden when printing) */}
            <section
              aria-label="Điều khiển phiếu ôn tập"
              className="no-print bg-white border border-[#DCE7F5] rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs"
            >
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                {hideScopeBar ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569] min-w-0 flex-1">
                    <span className="font-bold text-[#0F2744]">{activePack.dateLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activePack.description}</span>
                  </div>
                ) : useClassScopedReview ? (
                  <div className="flex flex-col gap-3 flex-1 min-w-0">
                    <div className="flex flex-col sm:flex-row sm:items-end gap-3 flex-wrap">
                      <div className="space-y-1 shrink-0">
                        <label
                          htmlFor="review-class-select"
                          className="block text-xs font-bold text-[#5A6577]"
                        >
                          Lớp đang học
                        </label>
                        {availableClasses.length > 1 && onSelectClass ? (
                          <select
                            id="review-class-select"
                            value={activeClassId}
                            onChange={(e) => {
                              onSelectClass(e.target.value);
                              setSelectedUnitFilter('all');
                              setSelectedLessonFilter('all');
                              setChecked(false);
                              setRewardBanner(null);
                            }}
                            className="rounded-xl border border-[#7DD3FC] bg-[#E0F2FE] px-3 py-2 text-xs font-bold text-[#0369A1] focus:outline-none focus:border-[#0EA5E9]"
                          >
                            {availableClasses.map((cls) => (
                              <option key={cls.id} value={cls.id}>
                                {cls.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div className="px-3.5 py-2 rounded-xl bg-[#E0F2FE] border border-[#7DD3FC] text-xs font-bold text-[#0369A1] whitespace-nowrap">
                            {activeClassName || 'Lớp hiện tại'}
                          </div>
                        )}
                      </div>

                      {unitGroups.length > 0 && (
                        <div className="space-y-1 min-w-0">
                          <span className="block text-xs font-bold text-[#5A6577]">
                            Unit của lớp
                          </span>
                          {unitGroups.length <= 4 ? (
                            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedUnitFilter('all');
                                  setSelectedLessonFilter('all');
                                  setChecked(false);
                                  setRewardBanner(null);
                                }}
                                className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                                  effectiveUnitFilter === 'all'
                                    ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                                    : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
                                }`}
                              >
                                Tất cả Unit ({lessonsWithVocab.length})
                              </button>
                              {unitGroups.map((grp) => {
                                const isActive = effectiveUnitFilter === grp.key;
                                return (
                                  <button
                                    key={grp.key}
                                    type="button"
                                    onClick={() => {
                                      setSelectedUnitFilter(grp.key);
                                      setSelectedLessonFilter('all');
                                      setChecked(false);
                                      setRewardBanner(null);
                                    }}
                                    className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                                      isActive
                                        ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                                        : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
                                    }`}
                                  >
                                    {grp.label} ({grp.wordCount} từ)
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <select
                              aria-label="Chọn Unit của lớp"
                              value={effectiveUnitFilter}
                              onChange={(e) => {
                                setSelectedUnitFilter(e.target.value);
                                setSelectedLessonFilter('all');
                                setChecked(false);
                                setRewardBanner(null);
                              }}
                              className="rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] px-3 py-2 text-xs font-bold text-[#0F2744] focus:bg-white focus:border-[#0EA5E9] focus:outline-none"
                            >
                              <option value="all">
                                Tất cả Unit ({lessonsWithVocab.length} bài)
                              </option>
                              {unitGroups.map((grp) => (
                                <option key={grp.key} value={grp.key}>
                                  {grp.label} ({grp.lessons.length} bài · {grp.wordCount} từ)
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}

                      <div className="space-y-1 flex-1 min-w-[220px]">
                        <label
                          htmlFor="review-lesson-select"
                          className="block text-xs font-bold text-[#5A6577]"
                        >
                          {activeUnitGroup
                            ? `Bài học trong ${activeUnitGroup.label}`
                            : `Nguồn bài học của lớp ${activeClassName || ''}`}
                        </label>
                        <select
                          id="review-lesson-select"
                          value={effectiveLessonFilter}
                          onChange={(e) => {
                            setSelectedLessonFilter(e.target.value);
                            setChecked(false);
                            setRewardBanner(null);
                          }}
                          className="w-full rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] px-3 py-2 text-sm font-semibold text-[#0F2744] focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 focus:outline-none"
                        >
                          <option value="all">
                            {activeUnitGroup
                              ? `Tất cả bài trong ${activeUnitGroup.label} (${lessonsInSelectedUnit.length} bài)`
                              : `Tất cả bài học trong lớp (${lessonsInSelectedUnit.length} bài)`}
                          </option>
                          {lessonsInSelectedUnit.map((les) => (
                            <option key={les.id} value={les.id}>
                              {les.unitLabel ? `${les.unitLabel} — ` : ''}
                              {les.title} ({les.vocabItems.length} từ)
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-end gap-4 flex-1 min-w-0">
                    <div className="space-y-1 shrink-0">
                      <span className="block text-xs font-bold text-[#5A6577]">
                        Phạm vi lớp học
                      </span>
                      <div className="flex items-center gap-1 p-1 bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl">
                        <button
                          type="button"
                          onClick={() => handleClassChange('A')}
                          className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                            classLevel === 'A'
                              ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                              : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
                          }`}
                        >
                          Lớp A · Unit 1 &amp; 2
                        </button>
                        <button
                          type="button"
                          onClick={() => handleClassChange('B')}
                          className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                            classLevel === 'B'
                              ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                              : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
                          }`}
                        >
                          Lớp B · Unit 1, 2 &amp; 4
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1 flex-1 min-w-0">
                      <label
                        htmlFor="review-pack-select"
                        className="block text-xs font-bold text-[#5A6577]"
                      >
                        Nguồn từ Part 1 (theo bảng lớp học)
                      </label>
                      <select
                        id="review-pack-select"
                        value={currentLegacyPack.id}
                        onChange={(e) => {
                          setPackId(e.target.value);
                          setChecked(false);
                          setRewardBanner(null);
                        }}
                        className="w-full rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] px-3 py-2 text-sm font-semibold text-[#0F2744] focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 focus:outline-none"
                      >
                        {availableLegacyPacks.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!hideScopeBar && (
                    <div className="flex items-center gap-1 p-1 bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl">
                      <button
                        type="button"
                        onClick={() => setPrintPreview(false)}
                        className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                          !printPreview
                            ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                            : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
                        }`}
                      >
                        Làm trực tuyến
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintPreview(true)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                          printPreview
                            ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                            : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Bản in A4</span>
                      </button>
                    </div>
                  )}

                  {!printPreview && (
                    <button
                      type="button"
                      onClick={handleToggleCheck}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 ${
                        checked
                          ? 'bg-gradient-to-r from-[#10B981] to-[#059669] text-white hover:brightness-105'
                          : 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white hover:brightness-105'
                      }`}
                    >
                      <CheckSquare className="w-3.5 h-3.5" />
                      <span>{checked ? 'Ẩn chấm điểm' : 'Chấm bài'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowAnswerKey((k) => !k)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                      showAnswerKey
                        ? 'border-[#7DD3FC] bg-[#E0F2FE] text-[#0369A1]'
                        : 'border-[#DCE7F5] bg-white text-[#334155] hover:border-[#7DD3FC] hover:text-[#0369A1]'
                    }`}
                  >
                    {showAnswerKey ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span>{showAnswerKey ? 'Ẩn đáp án' : 'Answer Key'}</span>
                  </button>

                  {!printPreview && (
                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl border border-[#DCE7F5] bg-white text-[#334155] hover:border-[#7DD3FC] hover:text-[#0369A1] transition-colors whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Làm lại</span>
                    </button>
                  )}
                </div>
              </div>

              {(!hideScopeBar || checked) && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#DCE7F5] text-xs text-[#64748B]">
                  {!hideScopeBar ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#0F2744]">{activePack.dateLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activePack.description}</span>
                    </div>
                  ) : (
                    <span />
                  )}

                  <div className="flex items-center gap-4 tabular-nums">
                    {checked && (
                      <span className="font-bold text-[#059669]">
                        Điểm: Part 1 ({scoreSummary.p1Correct}/{scoreSummary.p1Total}) · Part 2 (
                        {scoreSummary.p2Correct}/{scoreSummary.p2Total})
                      </span>
                    )}
                  </div>
                </div>
              )}
            </section>

            {reviewPauseTip && !printPreview && !checked && (
              <div
                role="status"
                className="no-print rounded-2xl bg-[#EFF6FF] border border-[#93C5FD] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <Lightbulb className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
                  <div className="text-xs text-[#0F2744] leading-relaxed">
                    <p className="font-bold text-[#0369A1]">
                      {companion.companionName} · {reviewPauseTip.headline}
                    </p>
                    <p className="text-[#334155] mt-0.5">{reviewPauseTip.detail}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {reviewPauseTip.speakWord && (
                    <button
                      type="button"
                      onClick={() => speakEnglish(reviewPauseTip.speakWord!, 0.72)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0369A1] bg-white border border-[#7DD3FC] hover:bg-[#E0F2FE] rounded-xl transition-colors"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Nghe phát âm gợi ý</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setReviewPauseTip(null)}
                    aria-label="Đóng gợi ý"
                    className="p-1.5 text-[#64748B] hover:text-[#0F2744] rounded-lg"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {loading && useClassScopedReview ? (
              <div className="bg-white border border-[#DCE7F5] rounded-3xl p-8 text-center text-sm text-[#64748B] shadow-xs">
                Đang tải học liệu của lớp {activeClassName}...
              </div>
            ) : useClassScopedReview && activePack.items.length === 0 ? (
              <div className="bg-white border border-[#DCE7F5] rounded-3xl p-8 text-center space-y-2 shadow-xs">
                <h2 className="font-display text-lg font-extrabold text-[#0F2744]">
                  Lớp {activeClassName} chưa có từ vựng trong giáo án
                </h2>
                <p className="text-xs sm:text-sm text-[#64748B] max-w-md mx-auto leading-relaxed">
                  Cô giáo hãy thêm giáo án Lesson kèm danh sách từ vựng trong lớp {activeClassName}{' '}
                  để hệ thống tự động tạo phiếu ôn Part 1 &amp; Part 2 cho đúng lớp này.
                </p>
              </div>
            ) : (
              /* Main Worksheet Sheet */
              <div
                className={`print-sheet rounded-3xl p-6 sm:p-10 transition-colors ${
                  printPreview
                    ? 'bg-white border border-slate-300 shadow-xs'
                    : 'bg-white border-2 border-[#BFDBFE] shadow-sm'
                }`}
              >
                <table className="print-layout-table w-full">
                  <thead className="print-page-spacer">
                    <tr>
                      <th className="print-spacer-cell" aria-hidden="true" />
                    </tr>
                  </thead>
                  <tfoot className="print-page-footer-spacer">
                    <tr>
                      <td className="print-spacer-cell" aria-hidden="true" />
                    </tr>
                  </tfoot>
                  <tbody>
                    <tr>
                      <td className="p-0 align-top">
                        <div className="space-y-8">
                          <header
                            className={`text-center space-y-1.5 border-b pb-5 ${
                              printPreview ? 'border-slate-300' : 'border-[#DCE7F5]'
                            }`}
                          >
                            <h1
                              className={`font-worksheet text-2xl sm:text-[26px] font-bold tracking-wide uppercase ${
                                printPreview ? 'text-blue-900' : 'text-[#0284C7]'
                              }`}
                              style={{ textWrap: 'balance' }}
                            >
                              {useClassScopedReview
                                ? activePack.worksheetHeading
                                : activeView === 'part2'
                                ? classLevel === 'A'
                                  ? 'CLASS A · UNIT 1 & UNIT 2: FLYERS REVIEW'
                                  : 'CLASS B · UNIT 1, UNIT 2 & UNIT 4: FLYERS REVIEW'
                                : activePack.worksheetHeading}
                            </h1>
                            <p className="font-worksheet text-sm sm:text-[15px] font-semibold tracking-wider text-[#D44D68] uppercase">
                              {activeView === 'part1'
                                ? 'VOCABULARY DICTATION'
                                : activeView === 'part2'
                                ? 'VOCABULARY PRACTICE EXERCISES'
                                : activePack.subtitle}
                            </p>

                            <div className="pt-3 flex flex-wrap items-baseline justify-center gap-x-6 gap-y-2 font-worksheet text-sm text-[#0F2744]">
                              <label className="inline-flex items-baseline gap-1.5">
                                <span className="font-semibold">NAME:</span>
                                {printPreview ? (
                                  <span className="inline-block min-w-[160px] border-b border-slate-700 text-left px-1">
                                    {studentName || '\u00A0'}
                                  </span>
                                ) : (
                                  <input
                                    type="text"
                                    value={studentName}
                                    onChange={(e) => setStudentName(e.target.value)}
                                    placeholder="Họ và tên học sinh"
                                    className="w-44 border-b border-[#94A3B8] bg-transparent px-1 py-0.5 text-sm focus:border-[#0EA5E9] focus:outline-none"
                                  />
                                )}
                              </label>

                              <label className="inline-flex items-baseline gap-1.5">
                                <span className="font-semibold">DATE:</span>
                                {printPreview ? (
                                  <span className="inline-block min-w-[110px] border-b border-slate-700 text-left px-1">
                                    {studentDate || '\u00A0'}
                                  </span>
                                ) : (
                                  <input
                                    type="text"
                                    value={studentDate}
                                    onChange={(e) => setStudentDate(e.target.value)}
                                    placeholder="DD/MM/2026"
                                    className="w-32 border-b border-[#94A3B8] bg-transparent px-1 py-0.5 text-sm focus:border-[#0EA5E9] focus:outline-none"
                                  />
                                )}
                              </label>

                              <label className="inline-flex items-baseline gap-1.5">
                                <span className="font-semibold">CLASS:</span>
                                {printPreview ? (
                                  <span className="inline-block min-w-[85px] border-b border-slate-700 text-left px-1">
                                    {studentClass ||
                                      activeClassName ||
                                      `Class ${classLevel}`}
                                  </span>
                                ) : (
                                  <input
                                    type="text"
                                    value={studentClass}
                                    onChange={(e) => setStudentClass(e.target.value)}
                                    placeholder={activeClassName || `Class ${classLevel}`}
                                    className="w-28 border-b border-[#94A3B8] bg-transparent px-1 py-0.5 text-sm focus:border-[#0EA5E9] focus:outline-none"
                                  />
                                )}
                              </label>
                            </div>
                          </header>

                          {(activeView === 'full' || activeView === 'part1') && (
                            <ReviewPart1Dictation
                              pack={activePack}
                              answers={part1Answers}
                              onChangeAnswer={(id, val) =>
                                setPart1Answers((prev) => ({ ...prev, [id]: val }))
                              }
                              checked={checked}
                              showAnswerKey={showAnswerKey}
                              printPreview={printPreview}
                              showBoardTags={false}
                            />
                          )}

                          {activeView === 'full' && (
                            <div className="print-break-before border-t-2 border-dashed border-[#DCE7F5] pt-6 print:border-none print:pt-0" />
                          )}

                          {(activeView === 'full' || activeView === 'part2') &&
                            (useClassScopedReview ? (
                              <ClassReviewPart2Practice
                                classNameLabel={
                                  activeUnitGroup
                                    ? `${activeClassName || 'lớp'} · ${activeUnitGroup.label}`
                                    : activeClassName || 'đang học'
                                }
                                data={classScopedPart2Data}
                                answers={part2Answers}
                                onChangeAnswer={(id, val) =>
                                  setPart2Answers((prev) => ({ ...prev, [id]: val }))
                                }
                                checked={checked}
                                showAnswerKey={showAnswerKey}
                                printPreview={printPreview}
                                showSourceTags={false}
                              />
                            ) : (
                              <ReviewPart2Practice
                                classLevel={classLevel}
                                answers={part2Answers}
                                onChangeAnswer={(id, val) =>
                                  setPart2Answers((prev) => ({ ...prev, [id]: val }))
                                }
                                checked={checked}
                                showAnswerKey={showAnswerKey}
                                printPreview={printPreview}
                                showBoardTags={false}
                              />
                            ))}
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
