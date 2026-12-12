import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckSquare,
  Eye,
  EyeOff,
  FileText,
  Printer,
  RotateCcw,
  Sparkles,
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
import { emitLiveActivityEvent } from '../utils/petBridge';
import { CompanionMascot } from './CompanionMascot';
import { BrandLogo } from './BrandLogo';
import { ReviewPart1Dictation } from './ReviewPart1Dictation';
import { ReviewPart2Practice } from './ReviewPart2Practice';
import {
  ClassReviewPart2Practice,
  buildClassScopedPart2Data,
  gradeClassScopedPart2,
} from './ClassReviewPart2Practice';
import { ReviewBoardGallery } from './ReviewBoardGallery';

export type ReviewTabView = 'full' | 'part1' | 'part2' | 'boards';

interface FlyersReviewStudioProps {
  initialTab?: ReviewTabView;
  initialClassLevel?: ClassLevel;
  activeClassId?: string;
  activeClassName?: string;
  activeClassSubtitle?: string;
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
  activeClassId,
  activeClassName,
  activeClassSubtitle,
  classLessons = [],
  classAssignments = [],
  loading = false,
  companion,
  defaultStudentName = '',
  onAwardStudyXp,
  onGoHome,
}: FlyersReviewStudioProps) {
  const isLegacyBoardReviewClass = useMemo(() => {
    if (!activeClassId && !activeClassName) {
      return true;
    }
    const text = `${activeClassName || ''} ${activeClassSubtitle || ''} ${classLessons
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
  }, [activeClassId, activeClassName, activeClassSubtitle, classLessons]);

  const useClassScopedReview = Boolean(activeClassId && !isLegacyBoardReviewClass);

  const [activeView, setActiveView] = useState<ReviewTabView>(
    initialTab === 'boards' && useClassScopedReview ? 'full' : initialTab
  );
  const [classLevel, setClassLevel] = useState<ClassLevel>(initialClassLevel || 'B');
  const [packId, setPackId] = useState<string>('dec6-both');
  const [selectedLessonFilter, setSelectedLessonFilter] = useState<string>('all');
  const [printPreview, setPrintPreview] = useState(false);
  const [checked, setChecked] = useState(false);
  const [showAnswerKey, setShowAnswerKey] = useState(false);
  const [showBoardTags, setShowBoardTags] = useState(true);
  const [rewardBanner, setRewardBanner] = useState<string | null>(null);

  const [studentName, setStudentName] = useState(defaultStudentName);
  const [studentDate, setStudentDate] = useState('');
  const [studentClass, setStudentClass] = useState(activeClassName || '');
  const [part1Answers, setPart1Answers] = useState<Record<string, string>>({});
  const [part2Answers, setPart2Answers] = useState<Record<string, string>>({});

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
    setSelectedLessonFilter('all');
    setChecked(false);
    setRewardBanner(null);
    if (activeClassName) {
      setStudentClass(activeClassName);
    }
  }, [activeClassId, activeClassName]);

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

  // --- Active-class dynamic lessons, vocab & Part 1/Part 2 data ---
  const lessonsWithVocab = useMemo(
    () => classLessons.filter((l) => l.vocabItems.length > 0),
    [classLessons]
  );

  const scopedVocabSources = useMemo(() => {
    const collected: Array<VocabItem & { sourceLabel: string }> = [];
    const seenEn = new Set<string>();

    const targetLessons =
      selectedLessonFilter === 'all'
        ? lessonsWithVocab
        : lessonsWithVocab.filter((l) => l.id === selectedLessonFilter);

    for (const lesson of targetLessons) {
      const sourceLabel = lesson.unitLabel || lesson.title;
      for (const item of lesson.vocabItems) {
        const key = item.en.trim().toLowerCase();
        if (!key || seenEn.has(key)) continue;
        seenEn.add(key);
        collected.push({ ...item, sourceLabel });
      }
    }

    if (collected.length === 0 && selectedLessonFilter === 'all') {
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
  }, [lessonsWithVocab, selectedLessonFilter, classAssignments]);

  const classScopedDictationPack = useMemo<DictationPack>(() => {
    const selectedLesson =
      selectedLessonFilter !== 'all'
        ? lessonsWithVocab.find((l) => l.id === selectedLessonFilter)
        : undefined;

    const items: DictationItem[] = scopedVocabSources.map((item) => ({
      id: `cls-p1-${item.id}`,
      vi: item.vi,
      prefix: buildDictationPrefix(item.en),
      answer: item.en.trim(),
      boardTag: item.sourceLabel,
    }));

    return {
      id: `class-${activeClassId || 'current'}-${selectedLessonFilter}`,
      title: selectedLesson
        ? `${selectedLesson.unitLabel ? `${selectedLesson.unitLabel} — ` : ''}${selectedLesson.title}`
        : `Tổng hợp lớp ${activeClassName || ''}`.trim(),
      dateLabel: activeClassName ? `Lớp ${activeClassName}` : 'Lớp đang học',
      description: selectedLesson
        ? `Tổng hợp ${items.length} từ vựng trọng tâm từ bài "${selectedLesson.title}".`
        : `Tổng hợp ${items.length} từ vựng từ ${lessonsWithVocab.length || 1} bài học của lớp.`,
      worksheetHeading: selectedLesson
        ? (selectedLesson.unitLabel || selectedLesson.title).toUpperCase()
        : `${(activeClassName || 'CLASS').toUpperCase()} · FLYERS REVIEW`,
      subtitle: 'VOCABULARY DICTATION & PRACTICE',
      includesUnit4: false,
      items,
    };
  }, [
    scopedVocabSources,
    selectedLessonFilter,
    lessonsWithVocab,
    activeClassId,
    activeClassName,
  ]);

  const scopedTargetLessons = useMemo(
    () =>
      selectedLessonFilter === 'all'
        ? lessonsWithVocab
        : lessonsWithVocab.filter((l) => l.id === selectedLessonFilter),
    [lessonsWithVocab, selectedLessonFilter]
  );

  const classScopedPart2Data = useMemo(
    () => buildClassScopedPart2Data(scopedVocabSources, scopedTargetLessons),
    [scopedVocabSources, scopedTargetLessons]
  );

  const activePack = useClassScopedReview ? classScopedDictationPack : currentLegacyPack;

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
      progressLabel: viewLabel,
    });
  }, [activeView, activePack.title]);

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
          ? `review-p2-class-${activeClassId || 'current'}`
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
    <div className="min-h-screen flex flex-col bg-[#FBF8F1] text-[#182945] atelier-paper-dots">
      {/* Top Bar (Hidden when printing) */}
      <header className="no-print bg-[#FFFDF8]/95 backdrop-blur-xs border-b border-[#E6DEC8] sticky top-0 z-30">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#182945] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap shrink-0"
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
            className="hidden lg:flex items-center gap-5 text-sm font-medium text-[#475569]"
          >
            {navItems.map((nav) => (
              <button
                key={nav.id}
                type="button"
                onClick={() => setActiveView(nav.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  activeView === nav.id
                    ? 'text-[#1769AA] border-[#1769AA] font-semibold'
                    : 'text-[#475569] border-transparent hover:text-[#182945]'
                }`}
              >
                {nav.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>In phiếu A4</span>
          </button>
        </div>

        <div className="lg:hidden border-t border-[#EAE2CF] px-4 py-2 flex items-center gap-4 overflow-x-auto">
          {navItems.map((nav) => (
            <button
              key={nav.id}
              type="button"
              onClick={() => setActiveView(nav.id)}
              className={`text-xs font-semibold whitespace-nowrap shrink-0 py-1 border-b-2 ${
                activeView === nav.id
                  ? 'text-[#1769AA] border-[#1769AA]'
                  : 'text-[#475569] border-transparent'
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
            <section className="no-print bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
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
                  <p className="text-xs font-bold text-[#1769AA] inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />
                    <span>
                      {companion.companionName} đồng hành ôn kiểm tra
                      {activeClassName ? ` · Lớp ${activeClassName}` : ''}
                    </span>
                  </p>
                  <p className="text-xs sm:text-sm text-[#334155] mt-0.5">
                    {rewardBanner ||
                      'Làm xong Part 1 (2 chữ đầu) hoặc Part 2 rồi bấm Chấm bài để cộng XP & giữ chuỗi ngày.'}
                  </p>
                </div>
              </div>

              <div className="text-xs font-semibold text-[#64748B] tabular-nums shrink-0">
                {companion.xp} XP · Chuỗi {companion.streak} ngày
              </div>
            </section>

            {/* Control Bar (Hidden when printing) */}
            <section
              aria-label="Điều khiển phiếu ôn tập"
              className="no-print bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs"
            >
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                {useClassScopedReview ? (
                  <div className="flex flex-col sm:flex-row sm:items-end gap-4 flex-1 min-w-0">
                    <div className="space-y-1 shrink-0">
                      <span className="block text-xs font-semibold text-[#475569]">
                        Lớp đang học
                      </span>
                      <div className="px-3.5 py-2 rounded-xl bg-[#E8F3FC] border border-[#1769AA]/25 text-xs font-bold text-[#1769AA] whitespace-nowrap">
                        {activeClassName}
                      </div>
                    </div>

                    <div className="space-y-1 flex-1 min-w-0">
                      <label
                        htmlFor="review-lesson-select"
                        className="block text-xs font-semibold text-[#475569]"
                      >
                        Nguồn bài học của lớp {activeClassName}
                      </label>
                      <select
                        id="review-lesson-select"
                        value={selectedLessonFilter}
                        onChange={(e) => {
                          setSelectedLessonFilter(e.target.value);
                          setChecked(false);
                          setRewardBanner(null);
                        }}
                        className="w-full rounded-xl border border-[#D8CEB8] bg-[#FBF8F1] px-3 py-2 text-sm font-medium text-[#182945] focus:border-[#1769AA] focus:outline-none"
                      >
                        <option value="all">
                          Tất cả bài học trong lớp ({lessonsWithVocab.length} bài)
                        </option>
                        {lessonsWithVocab.map((les) => (
                          <option key={les.id} value={les.id}>
                            {les.unitLabel ? `${les.unitLabel} — ` : ''}
                            {les.title} ({les.vocabItems.length} từ)
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-end gap-4 flex-1 min-w-0">
                    <div className="space-y-1 shrink-0">
                      <span className="block text-xs font-semibold text-[#475569]">
                        Phạm vi lớp học
                      </span>
                      <div className="flex items-center gap-1 p-1 bg-[#EFE8D8] rounded-xl">
                        <button
                          type="button"
                          onClick={() => handleClassChange('A')}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                            classLevel === 'A'
                              ? 'bg-[#FFFDF8] text-[#1769AA] shadow-xs'
                              : 'text-[#475569] hover:text-[#182945]'
                          }`}
                        >
                          Lớp A · Unit 1 &amp; 2
                        </button>
                        <button
                          type="button"
                          onClick={() => handleClassChange('B')}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                            classLevel === 'B'
                              ? 'bg-[#FFFDF8] text-[#1769AA] shadow-xs'
                              : 'text-[#475569] hover:text-[#182945]'
                          }`}
                        >
                          Lớp B · Unit 1, 2 &amp; 4
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1 flex-1 min-w-0">
                      <label
                        htmlFor="review-pack-select"
                        className="block text-xs font-semibold text-[#475569]"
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
                        className="w-full rounded-xl border border-[#D8CEB8] bg-[#FBF8F1] px-3 py-2 text-sm font-medium text-[#182945] focus:border-[#1769AA] focus:outline-none"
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
                  <div className="flex items-center gap-1 p-1 bg-[#EFE8D8] rounded-xl">
                    <button
                      type="button"
                      onClick={() => setPrintPreview(false)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                        !printPreview
                          ? 'bg-[#FFFDF8] text-[#182945] shadow-xs'
                          : 'text-[#475569] hover:text-[#182945]'
                      }`}
                    >
                      Làm trực tuyến
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintPreview(true)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                        printPreview
                          ? 'bg-[#FFFDF8] text-[#182945] shadow-xs'
                          : 'text-[#475569] hover:text-[#182945]'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Bản in A4</span>
                    </button>
                  </div>

                  {!printPreview && (
                    <button
                      type="button"
                      onClick={handleToggleCheck}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                        checked
                          ? 'bg-[#158D64] text-white hover:bg-[#0F7652]'
                          : 'bg-[#182945] text-white hover:bg-[#0F1C33]'
                      }`}
                    >
                      <CheckSquare className="w-3.5 h-3.5" />
                      <span>{checked ? 'Ẩn chấm điểm' : 'Chấm bài'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowAnswerKey((k) => !k)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                      showAnswerKey
                        ? 'border-[#1769AA] bg-[#E8F3FC] text-[#1769AA]'
                        : 'border-[#D8CEB8] bg-[#FFFDF8] text-[#475569] hover:text-[#182945]'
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
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] text-[#475569] hover:text-[#182945] transition-colors whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Làm lại</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#EAE2CF] text-xs text-[#64748B]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#182945]">{activePack.dateLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activePack.description}</span>
                </div>

                <div className="flex items-center gap-4 tabular-nums">
                  {checked && (
                    <span className="font-semibold text-[#158D64]">
                      Điểm: Part 1 ({scoreSummary.p1Correct}/{scoreSummary.p1Total}) · Part 2 (
                      {scoreSummary.p2Correct}/{scoreSummary.p2Total})
                    </span>
                  )}
                  {!printPreview && (
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-[#475569]">
                      <input
                        type="checkbox"
                        checked={showBoardTags}
                        onChange={(e) => setShowBoardTags(e.target.checked)}
                        className="rounded border-[#D8CEB8] text-[#1769AA] focus:ring-[#1769AA]"
                      />
                      <span>
                        {useClassScopedReview ? 'Hiện bài học nguồn' : 'Hiện nguồn bảng lớp'}
                      </span>
                    </label>
                  )}
                </div>
              </div>
            </section>

            {loading && useClassScopedReview ? (
              <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl p-8 text-center text-sm text-[#64748B]">
                Đang tải học liệu của lớp {activeClassName}...
              </div>
            ) : useClassScopedReview && activePack.items.length === 0 ? (
              <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl p-8 text-center space-y-2">
                <h2 className="font-display text-lg font-bold text-[#182945]">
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
                className={`print-sheet rounded-3xl border p-6 sm:p-10 shadow-xs transition-colors ${
                  printPreview
                    ? 'bg-white border-slate-300'
                    : 'bg-[#FFFDF8] border-[#E6DEC8]'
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
                              printPreview ? 'border-slate-300' : 'border-[#E6DEC8]'
                            }`}
                          >
                            <h1
                              className={`font-worksheet text-2xl sm:text-[26px] font-bold tracking-wide uppercase ${
                                printPreview ? 'text-blue-900' : 'text-[#1769AA]'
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

                            <div className="pt-3 flex flex-wrap items-baseline justify-center gap-x-6 gap-y-2 font-worksheet text-sm text-[#182945]">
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
                                    className="w-44 border-b border-[#94A3B8] bg-transparent px-1 py-0.5 text-sm focus:border-[#1769AA] focus:outline-none"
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
                                    className="w-32 border-b border-[#94A3B8] bg-transparent px-1 py-0.5 text-sm focus:border-[#1769AA] focus:outline-none"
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
                                    className="w-28 border-b border-[#94A3B8] bg-transparent px-1 py-0.5 text-sm focus:border-[#1769AA] focus:outline-none"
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
                              showBoardTags={showBoardTags}
                            />
                          )}

                          {activeView === 'full' && (
                            <div className="print-break-before border-t-2 border-dashed border-[#E6DEC8] pt-6 print:border-none print:pt-0" />
                          )}

                          {(activeView === 'full' || activeView === 'part2') &&
                            (useClassScopedReview ? (
                              <ClassReviewPart2Practice
                                classNameLabel={activeClassName || 'đang học'}
                                data={classScopedPart2Data}
                                answers={part2Answers}
                                onChangeAnswer={(id, val) =>
                                  setPart2Answers((prev) => ({ ...prev, [id]: val }))
                                }
                                checked={checked}
                                showAnswerKey={showAnswerKey}
                                printPreview={printPreview}
                                showSourceTags={showBoardTags}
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
                                showBoardTags={showBoardTags}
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
