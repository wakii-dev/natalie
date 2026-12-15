import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Flame,
  GraduationCap,
  HelpCircle,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  FLYERS_GRAMMAR_TOPICS,
  GrammarExercise,
  GrammarTopic,
  stripLessonGrammarTag,
} from '../data/flyersGrammarData';
import { ClassLesson, CloudCompanionState } from '../utils/firestoreSync';
import { COMPANION_CATALOG, getCompanionStage, getEffectiveStreakInfo } from '../utils/companion';
import { checkSimpleAnswer } from '../utils/answerMatch';
import { speakEnglish } from '../utils/speech';
import {
  ASSISTANT_COACH_COMMAND_EVENT,
  AssistantCoachCommandDetail,
  emitLiveActivityEvent,
} from '../utils/petBridge';
import { BrandLogo } from './BrandLogo';
import { CompanionMascot } from './CompanionMascot';

export interface GrammarProgressRecord {
  bestCorrect: number;
  totalExercises: number;
  completed: boolean;
}

interface GrammarStudioProps {
  initialTopicId?: string | null;
  activeClassName?: string;
  classLessons?: ClassLesson[];
  topics?: GrammarTopic[];
  companion: CloudCompanionState;
  grammarProgress: Record<string, GrammarProgressRecord>;
  onRecordGrammarProgress: (
    topicId: string,
    correctCount: number,
    totalCount: number,
    passed: boolean,
    xpReward?: number
  ) => void;
  onGoHome: () => void;
}

type StudioTab = 'learn' | 'practice';
type TransformForm = 'affirmative' | 'negative' | 'question';

interface ClassGrammarNote {
  lessonId: string;
  unitLabel: string;
  lessonTitle: string;
  lines: string[];
}

function extractClassGrammarNotes(lessons: ClassLesson[]): ClassGrammarNote[] {
  const results: ClassGrammarNote[] = [];
  for (const lesson of lessons) {
    const rawLines = stripLessonGrammarTag(lesson.content).split('\n');
    const captured: string[] = [];
    let inGrammarBlock = false;

    for (const rawLine of rawLines) {
      const trimmed = rawLine.trim();
      const lower = trimmed.toLowerCase();
      if (trimmed.startsWith('#')) {
        if (
          lower.includes('ngữ pháp') ||
          lower.includes('cấu trúc') ||
          lower.includes('grammar') ||
          lower.includes('kiến thức trọng tâm') ||
          lower.includes('quy tắc')
        ) {
          inGrammarBlock = true;
          continue;
        }
        inGrammarBlock = false;
        continue;
      }

      if (inGrammarBlock && trimmed) {
        const clean = trimmed.replace(/^[-*]\s*/, '');
        if (clean) captured.push(clean);
      }
    }

    if (captured.length > 0) {
      results.push({
        lessonId: lesson.id,
        unitLabel: lesson.unitLabel || 'Bài trên lớp',
        lessonTitle: lesson.title,
        lines: captured.slice(0, 6),
      });
    }
  }
  return results;
}

function renderHighlightedSentence(sentence: string, highlight: string) {
  if (!highlight) return <span>{sentence}</span>;
  const parts = highlight.split('...').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 1) {
    const idx = sentence.toLowerCase().indexOf(parts[0].toLowerCase());
    if (idx !== -1) {
      const before = sentence.slice(0, idx);
      const match = sentence.slice(idx, idx + parts[0].length);
      const after = sentence.slice(idx + parts[0].length);
      return (
        <span>
          {before}
          <mark className="px-1.5 py-0.5 rounded-md bg-[#E0F2FE] text-[#0369A1] font-bold">
            {match}
          </mark>
          {after}
        </span>
      );
    }
  }
  return <span>{sentence}</span>;
}

export function GrammarStudio({
  initialTopicId,
  activeClassName,
  classLessons = [],
  topics,
  companion,
  grammarProgress,
  onRecordGrammarProgress,
  onGoHome,
}: GrammarStudioProps) {
  const availableTopics = useMemo(
    () => (topics !== undefined ? topics : FLYERS_GRAMMAR_TOPICS),
    [topics]
  );

  const resolvedInitialTopic = useMemo(() => {
    if (initialTopicId) {
      const found = availableTopics.find((t) => t.id === initialTopicId);
      if (found) return found.id;
    }
    return availableTopics[0]?.id || '';
  }, [initialTopicId, availableTopics]);

  const [selectedTopicId, setSelectedTopicId] = useState<string>(resolvedInitialTopic);
  const [activeTab, setActiveTab] = useState<StudioTab>('learn');

  // Interactive transformer state
  const [rowIdx, setRowIdx] = useState<number>(0);
  const [transformForm, setTransformForm] = useState<TransformForm>('affirmative');

  // Practice quiz state
  const [exerciseIdx, setExerciseIdx] = useState<number>(0);
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [fillInput, setFillInput] = useState<string>('');
  const [orderedIndices, setOrderedIndices] = useState<number[]>([]);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [checkedResult, setCheckedResult] = useState<{
    isCorrect: boolean;
    submittedText: string;
  } | null>(null);
  const [answersMap, setAnswersMap] = useState<Record<string, boolean>>({});
  const [quizFinished, setQuizFinished] = useState<boolean>(false);
  const [justAwardedXp, setJustAwardedXp] = useState<number>(0);
  const [pauseCoachingTip, setPauseCoachingTip] = useState<{
    hint: string;
    prompt: string;
  } | null>(null);

  useEffect(() => {
    if (initialTopicId && availableTopics.some((t) => t.id === initialTopicId)) {
      setSelectedTopicId(initialTopicId);
    } else if (availableTopics.length > 0 && !availableTopics.some((t) => t.id === selectedTopicId)) {
      setSelectedTopicId(availableTopics[0].id);
    }
  }, [initialTopicId, availableTopics, selectedTopicId]);

  const activeTopic: GrammarTopic | undefined = useMemo(
    () => availableTopics.find((t) => t.id === selectedTopicId) || availableTopics[0],
    [availableTopics, selectedTopicId]
  );

  const companionStage = useMemo(() => getCompanionStage(companion.xp), [companion.xp]);
  const streakInfo = useMemo(() => getEffectiveStreakInfo(companion), [companion]);
  const companionMeta = COMPANION_CATALOG[companion.companionType];

  const classGrammarNotes = useMemo(
    () => extractClassGrammarNotes(classLessons),
    [classLessons]
  );

  const masteredTopicsCount = useMemo(() => {
    return availableTopics.filter(
      (topic) =>
        grammarProgress[topic.id]?.completed ||
        companion.rewardedTaskIds.includes(`gram-${topic.id}`)
    ).length;
  }, [availableTopics, grammarProgress, companion.rewardedTaskIds]);

  const currentExercise: GrammarExercise | undefined = activeTopic?.exercises[exerciseIdx];

  useEffect(() => {
    if (!activeTopic) return;
    const isPracticingQuestion =
      activeTab === 'practice' && Boolean(currentExercise) && !checkedResult && !quizFinished;
    emitLiveActivityEvent({
      activityKind: 'grammar',
      title: `Ngữ pháp · ${activeTopic.title}`,
      phase: quizFinished ? 'round_end' : 'playing',
      outcome: 'info',
      emote: activeTab === 'practice' ? 'think' : 'nod',
      silentSpeech: true,
      canHint: isPracticingQuestion,
      hintText: currentExercise?.hint,
      word: {
        en: activeTopic.title,
        vi: activeTopic.viTitle,
      },
      progressLabel:
        activeTab === 'learn'
          ? 'Công thức & Thử nghiệm'
          : `Câu ${exerciseIdx + 1}/${activeTopic.exercises.length}`,
    });
  }, [activeTopic, activeTab, exerciseIdx, quizFinished, currentExercise, checkedResult]);

  useEffect(() => {
    const onCoachCommand = (ev: Event) => {
      const detail = (ev as CustomEvent<AssistantCoachCommandDetail>).detail;
      if (!detail || !activeTopic) return;
      if (detail.command === 'hint' && activeTab === 'practice' && currentExercise) {
        setShowHint(true);
        setPauseCoachingTip({
          hint:
            currentExercise.hint ||
            'Xem lại dấu hiệu nhận biết hoặc cấu trúc câu ở phần Công thức nhé!',
          prompt: currentExercise.prompt,
        });
      } else if (detail.command === 'speak-slow' && activeTab === 'practice' && currentExercise) {
        speakEnglish(currentExercise.prompt, 0.7);
      }
    };
    window.addEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCommand);
    return () => window.removeEventListener(ASSISTANT_COACH_COMMAND_EVENT, onCoachCommand);
  }, [activeTopic, activeTab, currentExercise]);

  useEffect(() => {
    setPauseCoachingTip(null);
    if (
      !activeTopic ||
      activeTab !== 'practice' ||
      !currentExercise ||
      checkedResult ||
      quizFinished
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      const tipText =
        currentExercise.hint ||
        'Gợi ý: thử kiểm tra dấu hiệu thời gian hoặc xem lại công thức nhé!';
      setPauseCoachingTip({
        hint: tipText,
        prompt: currentExercise.prompt,
      });
      emitLiveActivityEvent({
        activityKind: 'grammar',
        title: `Ngữ pháp · ${activeTopic.title}`,
        phase: 'playing',
        outcome: 'info',
        emote: 'think',
        silentSpeech: false,
        canHint: true,
        hintText: tipText,
        word: {
          en: activeTopic.title,
          vi: activeTopic.viTitle,
        },
        progressLabel: `Câu ${exerciseIdx + 1}/${activeTopic.exercises.length}`,
        message: tipText,
      });
    }, 18_000);

    return () => window.clearTimeout(timer);
  }, [
    activeTopic,
    activeTab,
    currentExercise,
    exerciseIdx,
    selectedOption,
    fillInput,
    orderedIndices,
    checkedResult,
    quizFinished,
  ]);

  useEffect(() => {
    return () => {
      emitLiveActivityEvent({
        activityKind: 'grammar',
        title: 'Phòng Ngữ pháp',
        phase: 'exit',
      });
    };
  }, []);

  const resetQuizState = () => {
    setExerciseIdx(0);
    setSelectedOption('');
    setFillInput('');
    setOrderedIndices([]);
    setShowHint(false);
    setCheckedResult(null);
    setAnswersMap({});
    setQuizFinished(false);
    setJustAwardedXp(0);
    setPauseCoachingTip(null);
  };

  const handleSelectTopic = (topicId: string, switchToTab?: StudioTab) => {
    setSelectedTopicId(topicId);
    setRowIdx(0);
    setTransformForm('affirmative');
    resetQuizState();
    if (switchToTab) {
      setActiveTab(switchToTab);
    }
  };

  const builtOrderedSentence = useMemo(() => {
    if (!currentExercise?.words) return '';
    return orderedIndices.map((idx) => currentExercise.words![idx]).join(' ');
  }, [currentExercise, orderedIndices]);

  const canCheckCurrent = useMemo(() => {
    if (!currentExercise || checkedResult) return false;
    if (currentExercise.type === 'choice') return Boolean(selectedOption);
    if (currentExercise.type === 'fill') return Boolean(fillInput.trim());
    if (currentExercise.type === 'order') {
      return orderedIndices.length === (currentExercise.words?.length || 0);
    }
    return false;
  }, [currentExercise, checkedResult, selectedOption, fillInput, orderedIndices]);

  const handleCheckAnswer = () => {
    if (!activeTopic || !currentExercise || checkedResult) return;
    let submitted = '';
    let isCorrect = false;

    if (currentExercise.type === 'choice') {
      submitted = selectedOption;
      isCorrect = checkSimpleAnswer(
        selectedOption,
        currentExercise.correctAnswer,
        currentExercise.acceptedAnswers
      );
    } else if (currentExercise.type === 'fill') {
      submitted = fillInput.trim();
      isCorrect = checkSimpleAnswer(
        submitted,
        currentExercise.correctAnswer,
        currentExercise.acceptedAnswers
      );
    } else if (currentExercise.type === 'order') {
      submitted = builtOrderedSentence.trim();
      isCorrect = checkSimpleAnswer(
        submitted,
        currentExercise.correctAnswer,
        currentExercise.acceptedAnswers
      );
    }

    setCheckedResult({ isCorrect, submittedText: submitted });
    setAnswersMap((prev) => ({ ...prev, [currentExercise.id]: isCorrect }));
    emitLiveActivityEvent({
      activityKind: 'grammar',
      title: `Ngữ pháp · ${activeTopic.title}`,
      phase: 'playing',
      outcome: isCorrect ? 'good' : 'miss',
      emote: isCorrect ? 'celebrate' : 'shake_head',
      jumpSpin: isCorrect,
      moodDelta: isCorrect ? 8 : -4,
      satietyDelta: isCorrect ? 2 : 0,
      progressLabel: `Câu ${exerciseIdx + 1}/${activeTopic.exercises.length}`,
      message: isCorrect
        ? `Chuẩn ngữ pháp rồi! "${submitted}" chính xác!`
        : `Chưa đúng rồi! Đáp án chuẩn là "${currentExercise.correctAnswer}".`,
    });
  };

  const handleNextExercise = () => {
    if (!activeTopic) return;
    if (exerciseIdx + 1 < activeTopic.exercises.length) {
      setExerciseIdx((prev) => prev + 1);
      setSelectedOption('');
      setFillInput('');
      setOrderedIndices([]);
      setShowHint(false);
      setCheckedResult(null);
      return;
    }

    const total = activeTopic.exercises.length;
    const correctCount = activeTopic.exercises.filter((ex) => answersMap[ex.id]).length;
    const passed = correctCount >= Math.ceil(total * 0.6);
    const alreadyRewarded = companion.rewardedTaskIds.includes(`gram-${activeTopic.id}`);
    setJustAwardedXp(passed && !alreadyRewarded ? activeTopic.xpReward : 0);
    setQuizFinished(true);
    onRecordGrammarProgress(activeTopic.id, correctCount, total, passed, activeTopic.xpReward);
    emitLiveActivityEvent({
      activityKind: 'grammar',
      title: `Ngữ pháp · ${activeTopic.title}`,
      phase: passed ? 'win' : 'lose',
      outcome: passed ? 'great' : 'danger',
      emote: passed ? 'dance' : 'sad',
      jumpSpin: passed,
      score: correctCount,
      moodDelta: passed ? 16 : -6,
      satietyDelta: passed ? 6 : 0,
      progressLabel: `${correctCount}/${total} câu đúng`,
      message: passed
        ? `Hoàn thành ngữ pháp "${activeTopic.title}" (${correctCount}/${total} câu đúng)!`
        : `Đúng ${correctCount}/${total} câu — luyện lại thêm chút với mình nha!`,
      careReward:
        passed && !alreadyRewarded
          ? {
              treats: 1,
              pats: 1,
              dances: correctCount === total ? 1 : 0,
              caption: `Hoàn thành Ngữ pháp "${activeTopic.title}"! Thưởng chăm sóc thú cưng!`,
            }
          : undefined,
    });
  };

  if (!activeTopic) {
    return (
      <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#0F2744] atelier-paper-dots">
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-xs border-b border-[#DCE7F5]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={onGoHome}
              className="whitespace-nowrap shrink-0 text-left"
            >
              <BrandLogo size="sm" />
            </button>
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Về Trang chủ</span>
            </button>
          </div>
        </header>
        <main className="flex-1 max-w-[760px] w-full mx-auto px-4 sm:px-6 py-12 flex items-center justify-center">
          <div className="w-full bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-8 text-center space-y-4 shadow-sm">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#E0F2FE] border border-[#7DD3FC] flex items-center justify-center">
              <GraduationCap className="w-7 h-7 text-[#0284C7]" />
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#0F2744]">
              {activeClassName
                ? `Lớp ${activeClassName} chưa mở chủ điểm Ngữ pháp nào`
                : 'Chưa vào lớp học để mở Ngữ pháp'}
            </h1>
            <p className="text-sm text-[#5A6577] leading-relaxed max-w-md mx-auto">
              {activeClassName
                ? 'Phòng Ngữ pháp chỉ hiển thị các chủ điểm thuộc lớp của bạn. Khi giáo viên đăng bài học hoặc bật chủ điểm mới, nội dung sẽ xuất hiện tại đây.'
                : 'Hãy tham gia lớp học của giáo viên để xem và luyện tập các chủ điểm ngữ pháp thuộc lớp mình nhé.'}
            </p>
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Quay lại Trang chủ</span>
            </button>
          </div>
        </main>
      </div>
    );
  }

  const activeTransformerRow =
    activeTopic.transformerRows[rowIdx] || activeTopic.transformerRows[0];
  const activeTransformCell = activeTransformerRow[transformForm];

  const activeTopicDone =
    Boolean(grammarProgress[activeTopic.id]?.completed) ||
    companion.rewardedTaskIds.includes(`gram-${activeTopic.id}`);
  const activeTopicBest = grammarProgress[activeTopic.id]?.bestCorrect || 0;

  const correctSoFar = Object.values(answersMap).filter(Boolean).length;
  const currentTopicIndex = availableTopics.findIndex((t) => t.id === activeTopic.id);
  const nextTopic =
    currentTopicIndex >= 0 && currentTopicIndex + 1 < availableTopics.length
      ? availableTopics[currentTopicIndex + 1]
      : null;

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#0F2744] atelier-paper-dots">
      {/* Sticky 3-Zone Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-xs border-b border-[#DCE7F5]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onGoHome}
            className="whitespace-nowrap shrink-0 text-left"
          >
            <BrandLogo size="sm" />
          </button>

          <div
            role="tablist"
            aria-label="Chế độ học ngữ pháp"
            className="hidden sm:inline-flex items-center gap-1 p-1 bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'learn'}
              onClick={() => setActiveTab('learn')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                activeTab === 'learn'
                  ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                  : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
              }`}
            >
              Công thức &amp; Thử nghiệm
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'practice'}
              onClick={() => setActiveTab('practice')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                activeTab === 'practice'
                  ? 'bg-gradient-to-r from-[#10B981] to-[#059669] text-white shadow-xs'
                  : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
              }`}
            >
              Luyện tập ({activeTopic.exercises.length} câu)
            </button>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-bold tabular-nums">
              <Flame className="w-3.5 h-3.5 text-[#D97706]" />
              <span className="text-[#0F2744]">{streakInfo.displayStreak} ngày</span>
              <span className="text-[#94A3B8]">·</span>
              <span className="text-[#0284C7]">{companion.xp} XP</span>
            </div>

            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Về Trang chủ</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Studio Hero Banner with Companion Encouragement */}
        <section className="bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-sm">
          <div className="flex items-start sm:items-center gap-4">
            <div className="hidden sm:flex w-20 h-20 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] items-center justify-center shrink-0">
              <CompanionMascot
                type={companion.companionType}
                level={companionStage.stage.level}
                mood={quizFinished ? 'celebrating' : 'happy'}
                size="sm"
              />
            </div>

            <div className="space-y-1">
              <p className="text-xs font-bold text-[#0284C7]">
                Phòng Ngữ pháp Cambridge A2 Flyers · Prepare 3
                {activeClassName ? ` · Lớp ${activeClassName}` : ''}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F2744] tracking-tight">
                Luyện Ngữ pháp &amp; Đặt câu chuẩn Flyers
              </h1>
              <p className="text-xs sm:text-sm text-[#5A6577] leading-relaxed">
                {companion.companionName} ({companionMeta.speciesLabel}) nhắc cậu: Học công thức,
                thử đổi chủ ngữ rồi vượt qua {activeTopic.exercises.length} câu thực hành để nhận{' '}
                <strong className="text-[#059669]">+{activeTopic.xpReward} XP</strong> cho chủ điểm này!
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-4 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#DCE7F5] shrink-0">
            <div className="text-left sm:text-right tabular-nums">
              <p className="text-xs text-[#64748B]">Chủ điểm thông thạo</p>
              <p className="font-display text-xl sm:text-2xl font-extrabold text-[#059669]">
                {masteredTopicsCount} / {availableTopics.length}
              </p>
            </div>
            <div className="w-28 h-2.5 bg-[#E2E8F0] rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#10B981] to-[#059669] rounded-full transition-[width] duration-300"
                style={{
                  width: `${Math.round(
                    (masteredTopicsCount / Math.max(1, availableTopics.length)) * 100
                  )}%`,
                }}
              />
            </div>
          </div>
        </section>

        {/* Main 2-Column Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Topic Selector Cards */}
          <aside
            aria-label="Danh sách chủ điểm ngữ pháp"
            className="lg:col-span-4 space-y-3"
          >
            <div className="bg-white border border-[#DCE7F5] rounded-3xl p-4 sm:p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-extrabold text-[#0F2744] flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-[#0284C7]" />
                  <span>{availableTopics.length} Chủ điểm Flyers</span>
                </h2>
                <span className="text-xs font-bold text-[#64748B] tabular-nums">
                  +{activeTopic.xpReward} XP/bài
                </span>
              </div>

              <div className="space-y-2">
                {availableTopics.map((topic) => {
                  const isSelected = topic.id === activeTopic.id;
                  const record = grammarProgress[topic.id];
                  const isDone =
                    Boolean(record?.completed) ||
                    companion.rewardedTaskIds.includes(`gram-${topic.id}`);
                  const bestCount = record?.bestCorrect || (isDone ? topic.exercises.length : 0);

                  return (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => handleSelectTopic(topic.id)}
                      className={`w-full text-left p-3.5 rounded-2xl border transition-all duration-150 ${
                        isSelected
                          ? 'bg-[#EFF6FF] border-2 border-[#0EA5E9] shadow-xs'
                          : 'bg-[#F8FBFF] border-[#DCE7F5] hover:border-[#7DD3FC]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-[#0284C7] truncate">
                            {String(topic.order).padStart(2, '0')} · {topic.unitTag}
                          </p>
                          <h3 className="mt-0.5 font-display text-sm font-extrabold text-[#0F2744] leading-snug">
                            {topic.viTitle}
                          </h3>
                          <p className="text-[11px] text-[#64748B] truncate mt-0.5">
                            {topic.title}
                          </p>
                        </div>

                        {isDone ? (
                          <CheckCircle2
                            className="w-4 h-4 text-[#059669] shrink-0 mt-0.5"
                            aria-label="Đã thông thạo"
                          />
                        ) : (
                          <span className="text-[11px] font-bold text-[#64748B] tabular-nums shrink-0 mt-0.5">
                            {bestCount}/{topic.exercises.length}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {classGrammarNotes.length > 0 && (
              <div className="bg-white border border-[#DCE7F5] rounded-3xl p-4 sm:p-5 space-y-3 shadow-xs">
                <h2 className="font-display text-sm font-extrabold text-[#0F2744] flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#059669]" />
                  <span>Ghi chú ngữ pháp trong lớp</span>
                </h2>
                <div className="space-y-2.5">
                  {classGrammarNotes.slice(0, 3).map((note) => (
                    <div
                      key={note.lessonId}
                      className="rounded-2xl bg-[#F8FBFF] border border-[#DCE7F5] p-3 space-y-1.5"
                    >
                      <p className="text-[11px] font-bold text-[#0284C7]">{note.unitLabel}</p>
                      <p className="text-xs font-extrabold text-[#0F2744]">{note.lessonTitle}</p>
                      <ul className="space-y-1 text-xs text-[#5A6577] leading-relaxed">
                        {note.lines.slice(0, 3).map((line, i) => (
                          <li key={`${note.lessonId}-${i}`}>• {line}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>

          {/* Right: Active Topic Learning & Practice Stage */}
          <section className="lg:col-span-8 space-y-5">
            {/* Mobile Tab Switcher */}
            <div
              role="tablist"
              aria-label="Chế độ học ngữ pháp trên điện thoại"
              className="sm:hidden grid grid-cols-2 gap-1.5 p-1 bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'learn'}
                onClick={() => setActiveTab('learn')}
                className={`py-2 text-xs font-bold rounded-xl transition-all ${
                  activeTab === 'learn'
                    ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                    : 'text-[#334155]'
                }`}
              >
                1. Công thức &amp; Thử
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'practice'}
                onClick={() => setActiveTab('practice')}
                className={`py-2 text-xs font-bold rounded-xl transition-all ${
                  activeTab === 'practice'
                    ? 'bg-gradient-to-r from-[#10B981] to-[#059669] text-white shadow-xs'
                    : 'text-[#334155]'
                }`}
              >
                2. Luyện tập ({activeTopic.exercises.length} câu)
              </button>
            </div>

            {/* Topic Title Card */}
            <div className="bg-white border-2 border-[#BFDBFE] rounded-3xl p-5 sm:p-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[#D97706]">
                    {activeTopic.unitTag} · {activeTopic.levelLabel}
                  </p>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F2744]">
                    {activeTopic.viTitle}
                  </h2>
                  <p className="font-mono text-xs text-[#0284C7] font-bold">
                    {activeTopic.title}
                  </p>
                  <p className="text-sm text-[#5A6577] leading-relaxed pt-1">
                    {activeTopic.summary}
                  </p>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                  <div className="text-xs font-bold tabular-nums">
                    {activeTopicDone ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ECFDF5] text-[#047857] border border-[#6EE7B7]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Đã thông thạo (+{activeTopic.xpReward} XP)</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FEF3C7]/60 text-[#B45309] border border-[#FDE68A]">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          Kỷ lục {activeTopicBest}/{activeTopic.exercises.length} câu
                        </span>
                      </span>
                    )}
                  </div>

                  {activeTab === 'learn' ? (
                    <button
                      type="button"
                      onClick={() => setActiveTab('practice')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap"
                    >
                      <span>Làm bài tập ngay</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveTab('learn')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Xem lại công thức</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {activeTab === 'learn' ? (
              <div className="space-y-5">
                {/* Interactive Sentence Transformation Sandbox */}
                <div className="bg-white border border-[#DCE7F5] rounded-3xl p-5 sm:p-6 space-y-4 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#0284C7]">
                        Bảng tương tác trực quan
                      </p>
                      <h3 className="font-display text-lg font-extrabold text-[#0F2744]">
                        {activeTopic.transformerTitle}
                      </h3>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        {activeTopic.transformerHint}
                      </p>
                    </div>
                  </div>

                  {/* Controls: Subject Row + Sentence Form */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <p className="text-xs font-bold text-[#334155]">
                        Bước 1 · Chọn trường hợp / Chủ ngữ:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {activeTopic.transformerRows.map((row, idx) => (
                          <button
                            key={row.subjectLabel}
                            type="button"
                            onClick={() => setRowIdx(idx)}
                            className={`px-3 py-2 text-xs font-bold rounded-xl border transition-all ${
                              rowIdx === idx
                                ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] border-[#0EA5E9] text-white shadow-xs'
                                : 'bg-[#F8FBFF] border-[#DCE7F5] text-[#0F2744] hover:border-[#7DD3FC]'
                            }`}
                          >
                            {row.subjectLabel}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs font-bold text-[#334155]">
                        Bước 2 · Chọn dạng câu:
                      </p>
                      <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl">
                        {(
                          [
                            { id: 'affirmative', label: '+ Khẳng định' },
                            { id: 'negative', label: '- Phủ định' },
                            { id: 'question', label: '? Câu hỏi' },
                          ] as Array<{ id: TransformForm; label: string }>
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setTransformForm(opt.id)}
                            className={`py-2 px-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap ${
                              transformForm === opt.id
                                ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                                : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Live Output Stage */}
                  <div className="rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-[#64748B]">
                        Mẫu câu kết quả ({activeTransformerRow.subjectExample}):
                      </p>
                      <p className="font-display text-lg sm:text-xl font-extrabold text-[#0F2744] leading-snug">
                        {renderHighlightedSentence(
                          activeTransformCell.sentence,
                          activeTransformCell.highlight
                        )}
                      </p>
                      <p className="text-xs sm:text-sm text-[#0369A1] font-semibold">
                        {activeTransformCell.vi}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakEnglish(activeTransformCell.sentence)}
                      aria-label={`Nghe câu mẫu: ${activeTransformCell.sentence}`}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
                    >
                      <Volume2 className="w-4 h-4" />
                      <span>Nghe câu mẫu</span>
                    </button>
                  </div>
                </div>

                {/* 3 Formula Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {activeTopic.formulas.map((card) => {
                    const toneClass =
                      card.form === 'affirmative'
                        ? 'bg-[#ECFDF5] text-[#047857]'
                        : card.form === 'negative'
                        ? 'bg-[#FDECF0] text-[#9F1D3B]'
                        : 'bg-[#E0F2FE] text-[#0369A1]';

                    return (
                      <article
                        key={card.form}
                        className="bg-white border border-[#DCE7F5] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 shadow-xs"
                      >
                        <div className="space-y-2.5">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-lg text-xs font-bold ${toneClass}`}
                          >
                            {card.label}
                          </span>
                          <p className="font-mono text-xs sm:text-sm font-bold text-[#0F2744] bg-[#F8FBFF] border border-[#DCE7F5] rounded-xl p-2.5 leading-relaxed">
                            {card.pattern}
                          </p>
                          <div className="space-y-1">
                            <p className="text-sm font-bold text-[#0F2744] leading-snug">
                              “{card.exampleEn}”
                            </p>
                            <p className="text-xs text-[#5A6577] leading-relaxed">
                              {card.exampleVi}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => speakEnglish(card.exampleEn)}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0284C7] hover:underline self-start"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Nghe phát âm ví dụ</span>
                        </button>
                      </article>
                    );
                  })}
                </div>

                {/* Signal Words & Common Mistakes */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white border border-[#DCE7F5] rounded-2xl p-5 space-y-3 shadow-xs">
                    <h3 className="font-display text-base font-extrabold text-[#0F2744] flex items-center gap-2">
                      <Lightbulb className="w-4 h-4 text-[#D97706]" />
                      <span>Dấu hiệu nhận biết &amp; Mẹo nhớ</span>
                    </h3>
                    <div className="divide-y divide-[#DCE7F5] border border-[#DCE7F5] rounded-xl overflow-hidden bg-[#F8FBFF]">
                      {activeTopic.signalWords.map((sig) => (
                        <div
                          key={sig.word}
                          className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                        >
                          <span className="font-mono font-bold text-[#0369A1]">{sig.word}</span>
                          <span className="text-[#5A6577]">{sig.meaning}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white border border-[#DCE7F5] rounded-2xl p-5 space-y-3 shadow-xs">
                    <h3 className="font-display text-base font-extrabold text-[#0F2744] flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-[#D44D68]" />
                      <span>Bẫy hay gặp cần tránh</span>
                    </h3>
                    <div className="space-y-3">
                      {activeTopic.watchOut.map((pair, idx) => (
                        <div
                          key={`${activeTopic.id}-trap-${idx}`}
                          className="rounded-xl bg-[#F8FBFF] border border-[#DCE7F5] p-3 space-y-1.5 text-xs"
                        >
                          <p className="flex items-start gap-1.5 text-[#9F1D3B] font-medium">
                            <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span className="line-through">{pair.wrong}</span>
                          </p>
                          <p className="flex items-start gap-1.5 text-[#047857] font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{pair.right}</span>
                          </p>
                          <p className="text-[#5A6577] leading-relaxed pl-5">{pair.reason}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Ready to Practice CTA */}
                <div className="bg-gradient-to-br from-[#FFFFFF] via-[#ECFDF5]/60 to-[#F4FAFF] border-2 border-[#6EE7B7] rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                  <div>
                    <p className="font-display text-base font-extrabold text-[#047857]">
                      Đã nắm công thức? Thử sức với {activeTopic.exercises.length} câu luyện tập!
                    </p>
                    <p className="text-xs sm:text-sm text-[#334155] mt-0.5">
                      Làm đúng từ {Math.ceil(activeTopic.exercises.length * 0.6)}/
                      {activeTopic.exercises.length} câu trở lên sẽ nhận +{activeTopic.xpReward} XP
                      cho {companion.companionName} và thắp sáng chuỗi ngày học.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('practice')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0"
                  >
                    <span>Bắt đầu luyện tập (+{activeTopic.xpReward} XP)</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : quizFinished ? (
              /* Completion Summary Screen */
              <div className="bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-6 sm:p-8 text-center space-y-5 shadow-sm">
                {(() => {
                  const total = activeTopic.exercises.length;
                  const finalCorrect = activeTopic.exercises.filter((ex) => answersMap[ex.id]).length;
                  const passThreshold = Math.ceil(total * 0.6);
                  const passed = finalCorrect >= passThreshold;

                  return (
                    <>
                      <div className="mx-auto w-24 h-24 rounded-3xl bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center">
                        <CompanionMascot
                          type={companion.companionType}
                          level={companionStage.stage.level}
                          mood={passed ? 'celebrating' : 'reminding'}
                          size="md"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-xs font-bold text-[#059669]">
                          {passed ? 'Hoàn thành xuất sắc!' : 'Cố gắng thêm chút nữa nhé!'}
                        </p>
                        <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F2744] tabular-nums">
                          Đúng {finalCorrect} / {total} câu
                        </h3>
                        <p className="text-sm text-[#5A6577] max-w-md mx-auto leading-relaxed">
                          {justAwardedXp > 0
                            ? `${companion.companionName} vừa nhận được +${justAwardedXp} XP và đã ghi nhận 1 nhiệm vụ hôm nay!`
                            : passed
                            ? `Cậu đã giữ vững phong độ ở chủ điểm "${activeTopic.viTitle}".`
                            : `Cần đạt ít nhất ${passThreshold}/${total} câu đúng để thông thạo chủ điểm này và nhận +${activeTopic.xpReward} XP.`}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                        <button
                          type="button"
                          onClick={resetQuizState}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors"
                        >
                          <RotateCcw className="w-4 h-4" />
                          <span>Làm lại bài này</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveTab('learn')}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors"
                        >
                          <BookOpen className="w-4 h-4" />
                          <span>Xem lại công thức</span>
                        </button>

                        {nextTopic && (
                          <button
                            type="button"
                            onClick={() => handleSelectTopic(nextTopic.id, 'learn')}
                            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all"
                          >
                            <span>Sang bài tiếp: {nextTopic.viTitle}</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : currentExercise ? (
              /* Interactive Exercise Runner */
              <div className="bg-white border-2 border-[#BFDBFE] rounded-3xl p-5 sm:p-7 space-y-5 shadow-sm">
                {/* Progress Header */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3 text-xs font-bold text-[#5A6577] tabular-nums">
                    <span>
                      Câu {exerciseIdx + 1} / {activeTopic.exercises.length} ·{' '}
                      {currentExercise.type === 'choice'
                        ? 'Chọn đáp án đúng'
                        : currentExercise.type === 'fill'
                        ? 'Điền từ vào chỗ trống'
                        : 'Sắp xếp thành câu hoàn chỉnh'}
                    </span>
                    <span className="text-[#059669]">Đúng {correctSoFar} câu</span>
                  </div>
                  <div className="h-2.5 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] rounded-full transition-[width] duration-200"
                      style={{
                        width: `${Math.round(
                          ((exerciseIdx + (checkedResult ? 1 : 0)) /
                            activeTopic.exercises.length) *
                            100
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Question Prompt */}
                <div className="space-y-2">
                  <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#0F2744] leading-snug">
                    {currentExercise.prompt}
                  </h3>

                  {currentExercise.hint && (
                    <div>
                      {!showHint ? (
                        <button
                          type="button"
                          onClick={() => setShowHint(true)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#D97706] hover:underline"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                          <span>Xem gợi ý</span>
                        </button>
                      ) : (
                        <p className="text-xs text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3 py-2">
                          {currentExercise.hint}
                        </p>
                      )}
                    </div>
                  )}

                  {pauseCoachingTip && !checkedResult && (
                    <div
                      role="status"
                      className="rounded-2xl bg-[#EFF6FF] border border-[#93C5FD] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <Lightbulb className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
                        <div className="text-xs text-[#0F2744] leading-relaxed">
                          <span className="font-bold text-[#0369A1]">
                            {companion.companionName} gợi ý:{' '}
                          </span>
                          <span>{pauseCoachingTip.hint}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {currentExercise.hint && !showHint && (
                          <button
                            type="button"
                            onClick={() => setShowHint(true)}
                            className="px-2.5 py-1 text-[11px] font-bold text-[#0369A1] bg-white border border-[#7DD3FC] hover:bg-[#E0F2FE] rounded-lg transition-colors"
                          >
                            Mở gợi ý
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveTab('learn')}
                          className="px-2.5 py-1 text-[11px] font-bold text-[#047857] bg-[#ECFDF5] border border-[#6EE7B7] hover:bg-[#D1FAE5] rounded-lg transition-colors"
                        >
                          Xem công thức
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Exercise Input Area */}
                {currentExercise.type === 'choice' && currentExercise.options && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {currentExercise.options.map((opt, idx) => {
                      const isPicked = selectedOption === opt;
                      const isRightOpt =
                        checkedResult &&
                        checkSimpleAnswer(
                          opt,
                          currentExercise.correctAnswer,
                          currentExercise.acceptedAnswers
                        );
                      const isWrongPicked = checkedResult && isPicked && !checkedResult.isCorrect;

                      let btnStyle =
                        'bg-[#F8FBFF] border-[#DCE7F5] text-[#0F2744] hover:border-[#0EA5E9] hover:bg-[#EFF6FF]/60';
                      if (checkedResult) {
                        if (isRightOpt) {
                          btnStyle = 'bg-[#ECFDF5] border-[#6EE7B7] text-[#047857] font-bold';
                        } else if (isWrongPicked) {
                          btnStyle = 'bg-[#FDECF0] border-[#D44D68] text-[#9F1D3B]';
                        } else {
                          btnStyle = 'bg-[#F8FBFF] border-[#DCE7F5] text-[#64748B] opacity-70';
                        }
                      } else if (isPicked) {
                        btnStyle = 'bg-[#EFF6FF] border-[#0EA5E9] text-[#0369A1] font-bold';
                      }

                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={Boolean(checkedResult)}
                          onClick={() => setSelectedOption(opt)}
                          className={`p-4 rounded-2xl border text-left text-sm transition-colors flex items-center justify-between gap-2 ${btnStyle}`}
                        >
                          <span>
                            <span className="font-mono text-xs opacity-70 mr-2">
                              {String.fromCharCode(65 + idx)}.
                            </span>
                            {opt}
                          </span>
                          {checkedResult && isRightOpt && (
                            <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                          )}
                          {checkedResult && isWrongPicked && (
                            <XCircle className="w-4 h-4 text-[#D44D68] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {currentExercise.type === 'fill' && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={fillInput}
                      disabled={Boolean(checkedResult)}
                      onChange={(e) => setFillInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && canCheckCurrent) {
                          handleCheckAnswer();
                        }
                      }}
                      placeholder="Gõ đáp án tiếng Anh vào đây..."
                      aria-label="Nhập đáp án ngữ pháp"
                      className="w-full px-4 py-3 text-base font-mono bg-[#F8FBFF] border border-[#BFDBFE] focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 rounded-2xl outline-none disabled:opacity-75"
                    />
                  </div>
                )}

                {currentExercise.type === 'order' && currentExercise.words && (
                  <div className="space-y-4">
                    {/* Answer drop zone */}
                    <div className="min-h-[68px] rounded-2xl bg-[#F8FBFF] border border-dashed border-[#BFDBFE] p-3 flex flex-wrap items-center gap-2">
                      {orderedIndices.length === 0 ? (
                        <span className="text-xs text-[#94A3B8]">
                          Chạm vào các thẻ từ bên dưới theo đúng thứ tự câu...
                        </span>
                      ) : (
                        orderedIndices.map((wordIdx, pos) => (
                          <button
                            key={`${wordIdx}-${pos}`}
                            type="button"
                            disabled={Boolean(checkedResult)}
                            onClick={() =>
                              setOrderedIndices((prev) => prev.filter((_, p) => p !== pos))
                            }
                            className="px-3 py-1.5 text-sm font-bold bg-[#E0F2FE] text-[#0369A1] border border-[#7DD3FC] rounded-xl hover:bg-[#BAE6FD] transition-colors"
                          >
                            {currentExercise.words![wordIdx]}
                          </button>
                        ))
                      )}
                    </div>

                    {/* Available word bank chips */}
                    <div className="flex flex-wrap items-center gap-2">
                      {currentExercise.words.map((word, idx) => {
                        const used = orderedIndices.includes(idx);
                        return (
                          <button
                            key={`${word}-${idx}`}
                            type="button"
                            disabled={used || Boolean(checkedResult)}
                            onClick={() => setOrderedIndices((prev) => [...prev, idx])}
                            className={`px-3.5 py-2 text-sm font-bold rounded-xl border transition-colors ${
                              used
                                ? 'bg-[#E2E8F0] border-[#DCE7F5] text-transparent select-none'
                                : 'bg-white border-[#BFDBFE] text-[#0F2744] hover:border-[#0EA5E9] hover:text-[#0369A1]'
                            }`}
                          >
                            {word}
                          </button>
                        );
                      })}
                      {!checkedResult && orderedIndices.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setOrderedIndices([])}
                          className="px-3 py-2 text-xs font-bold text-[#64748B] hover:text-[#0F2744]"
                        >
                          Xếp lại
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Immediate Feedback & Explanation */}
                {checkedResult && (
                  <div
                    role="status"
                    className={`rounded-2xl p-4 border space-y-1.5 ${
                      checkedResult.isCorrect
                        ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#047857]'
                        : 'bg-[#FDECF0] border-[#D44D68]/35 text-[#9F1D3B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold flex items-center gap-2">
                        {checkedResult.isCorrect ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>Chính xác! Rất giỏi.</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-4 h-4 shrink-0" />
                            <span>
                              Chưa đúng rồi! Đáp án chuẩn:{' '}
                              <span className="font-mono underline">
                                {currentExercise.correctAnswer}
                              </span>
                            </span>
                          </>
                        )}
                      </p>
                      <button
                        type="button"
                        onClick={() => speakEnglish(currentExercise.correctAnswer)}
                        aria-label="Nghe đáp án"
                        className="p-1.5 rounded-lg bg-white text-[#0369A1] border border-[#BFDBFE] hover:bg-[#E0F2FE] shrink-0"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs sm:text-sm text-[#0F2744] leading-relaxed">
                      {currentExercise.explanation}
                    </p>
                  </div>
                )}

                {/* Action Footer */}
                <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#DCE7F5]">
                  {!checkedResult ? (
                    <button
                      type="button"
                      disabled={!canCheckCurrent}
                      onClick={handleCheckAnswer}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all disabled:opacity-50"
                    >
                      <span>Kiểm tra đáp án</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleNextExercise}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-105 rounded-xl shadow-xs transition-all"
                    >
                      <span>
                        {exerciseIdx + 1 < activeTopic.exercises.length
                          ? 'Câu tiếp theo'
                          : 'Xem kết quả & Nhận XP'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ) : null}
          </section>
        </div>
      </main>
    </div>
  );
}
