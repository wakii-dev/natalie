import { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  BookOpen,
  Check,
  ExternalLink,
  Gamepad2,
  GraduationCap,
  Headphones,
  Heart,
  KeyRound,
  Keyboard,
  Layers,
  LogOut,
  Plus,
  RefreshCw,
  RotateCw,
  Search,
  Shuffle,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { VocabDeck } from '../data/flyersDecks';
import { speakEnglish } from '../utils/speech';
import {
  AssignmentMode,
  ClassInvitePreview,
  ClassLesson,
  ClassMembership,
  ClassWorksheet,
  Classroom,
  CloudCompanionState,
  CompanionType,
  TeacherAssignment,
  UserRole,
  WorksheetSubmission,
} from '../utils/firestoreSync';
import { computeLearningPathGuidance, sanitizeClassroomCopy } from '../utils/companion';
import { buildBriefing, shouldSpeakBriefing, markBriefingSpoken } from '../utils/companionBriefing';
import { topErrorPatternBoosts } from '../utils/companionErrorMemory';
import { readCompanionMemory, resolveNickname } from '../utils/companionMemory';
import { speakVietnameseOrMixed } from '../utils/assistantAudio';
import { FLYERS_GRAMMAR_TOPICS, GrammarTopic } from '../data/flyersGrammarData';
import { GrammarProgressRecord } from './GrammarStudio';
import { PracticeMode } from './Header';
import { BrandLogo } from './BrandLogo';
import { CompanionHabitatSection } from './CompanionHabitatSection';
import { ClassroomQuestMap } from './ClassroomQuestMap';
import { StudentClassroomTodoItem } from '../utils/googleClassroom';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  HOME_TAB_CHANGE_EVENT,
  HomeWorkspaceTab,
  getActiveHomeTab,
  openAssistantPanel,
  setActiveHomeTab,
} from '../utils/petBridge';
import { assetUrl } from '../utils/assetUrl';
import vocabExplorerImgAsset from '../assets/images/vocab_explorer_art_1797048597900.jpg';
import lessonStorybookCoverAsset from '../assets/images/lesson_storybook_cover_1797048596344.jpg';
import worksheetQuestArtAsset from '../assets/images/worksheet_quest_art_1797048598652.jpg';
import grammarMagicArtAsset from '../assets/images/grammar_magic_art_1797078475963.jpg';
import gameTreasureArtAsset from '../assets/images/game_treasure_art_1797078476070.jpg';

const vocabExplorerImg = assetUrl(vocabExplorerImgAsset);
const lessonStorybookCover = assetUrl(lessonStorybookCoverAsset);
const worksheetQuestArt = assetUrl(worksheetQuestArtAsset);
const grammarMagicArt = assetUrl(grammarMagicArtAsset);
const gameTreasureArt = assetUrl(gameTreasureArtAsset);

interface HomePageProps {
  builtInDecks: VocabDeck[];
  customDecks: VocabDeck[];
  assignments: TeacherAssignment[];
  teacherClasses: Classroom[];
  studentMemberships: ClassMembership[];
  selectedClassId: string;
  onSelectClassId: (classId: string) => void;
  classLessons: ClassLesson[];
  classWorksheets: ClassWorksheet[];
  worksheetSubmissions: Record<string, WorksheetSubmission>;
  classContentLoading: boolean;
  seedingClassCurriculum?: boolean;
  onSeedClassCurriculum?: (classId: string) => Promise<void>;
  routeJoinCode: string | null;
  pendingInvite: ClassInvitePreview | null;
  joinBusy: boolean;
  joinError: string | null;
  onJoinByCode: (code: string) => Promise<void>;
  onConfirmPendingInvite: () => Promise<void>;
  onDismissPendingInvite: () => void;
  masteryMap: Record<string, boolean>;
  bestScores: Record<string, number>;
  lastDeckId: string;
  companion: CloudCompanionState;
  onUpdateCompanionProfile: (type: CompanionType, name: string) => void;
  onQuickWarmupPractice?: () => void;
  onAwardChallengeXp?: (xpAmount: number, taskId: string) => void;
  user: User | null;
  role: UserRole;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  syncing: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenDeck: (deck: VocabDeck, initialMode?: PracticeMode) => void;
  onOpenAssignment: (assignment: TeacherAssignment) => void;
  onOpenLesson: (lesson: ClassLesson) => void;
  onOpenWorksheet: (worksheet: ClassWorksheet) => void;
  onOpenReview?: (
    tab?: 'full' | 'part1' | 'part2' | 'boards',
    classLevel?: 'A' | 'B',
    classId?: string,
    unitKey?: string,
    lessonId?: string
  ) => void;
  grammarTopics?: GrammarTopic[];
  grammarProgress?: Record<string, GrammarProgressRecord>;
  onOpenGrammar?: (topicId?: string, classId?: string) => void;
  onOpenAdmin: () => void;
  onOpenAppUrl?: (relativeUrl: string) => void;
  classroomTasks?: StudentClassroomTodoItem[];
  classroomEnabled?: boolean;
  hasClassroomSync?: boolean;
  classroomSyncBusy?: boolean;
  onConnectClassroomSync?: () => Promise<void>;
  autoJoinedBanner?: string | null;
  onDismissAutoJoinedBanner?: () => void;
  srsRevision?: number;
}

type DeckFilter = 'all' | 'builtin' | 'custom';

const MODE_LABELS: Record<AssignmentMode, string> = {
  typing: 'Gõ từ',
  dictation: 'Nghe chính tả',
  choice: 'Trắc nghiệm',
  flashcards: 'Thẻ ghi nhớ',
};

function getInitials(name: string | null | undefined, email: string | null | undefined): string {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function HomePage({
  builtInDecks,
  customDecks,
  assignments,
  teacherClasses,
  studentMemberships,
  selectedClassId,
  onSelectClassId,
  classLessons,
  classWorksheets,
  worksheetSubmissions,
  classContentLoading,
  seedingClassCurriculum = false,
  onSeedClassCurriculum,
  routeJoinCode,
  pendingInvite,
  joinBusy,
  joinError,
  onJoinByCode,
  onConfirmPendingInvite,
  onDismissPendingInvite,
  masteryMap,
  bestScores,
  lastDeckId,
  companion,
  onUpdateCompanionProfile,
  onQuickWarmupPractice,
  onAwardChallengeXp,
  user,
  role,
  authReady,
  authLoading,
  authError,
  syncing,
  onSignIn,
  onSignOut,
  onOpenDeck,
  onOpenAssignment,
  onOpenLesson,
  onOpenWorksheet,
  onOpenReview,
  grammarTopics,
  grammarProgress = {},
  onOpenGrammar,
  onOpenAdmin,
  onOpenAppUrl,
  classroomTasks = [],
  classroomEnabled = false,
  hasClassroomSync = false,
  classroomSyncBusy = false,
  onConnectClassroomSync,
  autoJoinedBanner = null,
  onDismissAutoJoinedBanner,
  srsRevision = 0,
}: HomePageProps) {
  const availableGrammarTopics = useMemo(
    () =>
      grammarTopics !== undefined
        ? grammarTopics
        : role === 'teacher'
        ? FLYERS_GRAMMAR_TOPICS
        : [],
    [grammarTopics, role]
  );
  const [activeTab, setActiveTabState] = useState<HomeWorkspaceTab>(() => getActiveHomeTab());
  const [filter, setFilter] = useState<DeckFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [spotlightFlipped, setSpotlightFlipped] = useState(false);
  const [selectedQuickDeckId, setSelectedQuickDeckId] = useState<string>('');

  const joinInputRef = useRef<HTMLInputElement>(null);

  const switchTab = (next: HomeWorkspaceTab) => {
    if (next === 'games' && (quickDeck || continueDeck)) {
      onOpenDeck((quickDeck || continueDeck)!, 'game');
      return;
    }
    setActiveTabState(next);
    setActiveHomeTab(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const onTabSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{ tab: HomeWorkspaceTab }>).detail;
      if (detail?.tab) {
        setActiveTabState(detail.tab);
      }
    };
    window.addEventListener(HOME_TAB_CHANGE_EVENT, onTabSync);
    return () => window.removeEventListener(HOME_TAB_CHANGE_EVENT, onTabSync);
  }, []);

  const activeMemberships = useMemo(
    () => studentMemberships.filter((m) => m.status === 'active'),
    [studentMemberships]
  );

  const pausedMemberships = useMemo(
    () => studentMemberships.filter((m) => m.status === 'paused'),
    [studentMemberships]
  );

  const classroomTabs = useMemo(() => {
    if (role === 'teacher') {
      return teacherClasses.map((c) => ({
        id: c.id,
        name: c.name,
        subtitle: `${c.gradeLevel || 'Lớp Flyers'} · Mã ${c.joinCode}${
          c.status === 'archived' ? ' · Lưu trữ' : ''
        }`,
      }));
    }
    return activeMemberships.map((m) => ({
      id: m.classId,
      name: m.className,
      subtitle: m.teacherName,
    }));
  }, [role, teacherClasses, activeMemberships]);

  const activeClassInfo = useMemo(
    () => classroomTabs.find((c) => c.id === selectedClassId) || null,
    [classroomTabs, selectedClassId]
  );

  const visibleLessons = useMemo(
    () =>
      role === 'teacher'
        ? classLessons
        : classLessons.filter((l) => l.status === 'published'),
    [classLessons, role]
  );

  const visibleWorksheets = useMemo(
    () =>
      role === 'teacher'
        ? classWorksheets
        : classWorksheets.filter((w) => w.status === 'published'),
    [classWorksheets, role]
  );

  const scopedClassAssignments = useMemo(() => {
    if (!selectedClassId) return [];
    return assignments.filter(
      (a) => a.classId === selectedClassId && (role === 'teacher' || a.status === 'open')
    );
  }, [assignments, selectedClassId, role]);

  const generalAssignments = useMemo(() => {
    if (role !== 'teacher' && !activeClassInfo) return [];
    return assignments.filter(
      (a) => (!a.classId || a.classId === 'all') && (role === 'teacher' || a.status === 'open')
    );
  }, [assignments, role, activeClassInfo]);

  const scopedDecks = useMemo<VocabDeck[]>(() => {
    if (role === 'teacher') {
      return [...customDecks, ...builtInDecks];
    }
    if (!activeClassInfo) {
      return [];
    }
    const classDecks: VocabDeck[] = [];
    const lessonIdsWithDeck = new Set<string>();
    for (const lesson of visibleLessons) {
      if (lesson.vocabItems.length > 0) {
        lessonIdsWithDeck.add(lesson.id);
        classDecks.push({
          id: `lesson-${lesson.id}`,
          title: `${lesson.unitLabel ? `${lesson.unitLabel} · ` : ''}${lesson.title}`,
          subtitle:
            sanitizeClassroomCopy(lesson.summary, classroomEnabled) ||
            `${lesson.vocabItems.length} từ vựng bài học`,
          isCustom: true,
          items: lesson.vocabItems,
        });
      }
    }
    for (const asg of scopedClassAssignments) {
      if (asg.items.length === 0) continue;
      if (asg.lessonId && lessonIdsWithDeck.has(asg.lessonId)) continue;
      classDecks.push({
        id: `asg-${asg.id}`,
        title: asg.title,
        subtitle: asg.subtitle || `Bài tập lớp · ${asg.items.length} từ`,
        isCustom: true,
        items: asg.items,
      });
    }
    return [...customDecks, ...classDecks];
  }, [
    role,
    customDecks,
    builtInDecks,
    activeClassInfo,
    visibleLessons,
    scopedClassAssignments,
    classroomEnabled,
  ]);

  const continueDeck = useMemo(() => {
    if (lastDeckId) {
      const found = scopedDecks.find((d) => d.id === lastDeckId);
      if (found) return found;
    }
    return scopedDecks[0] || null;
  }, [scopedDecks, lastDeckId]);

  const stats = useMemo(() => {
    const uniqueWordIds = new Set<string>();
    const uniqueMasteredIds = new Set<string>();
    let completedDecks = 0;

    for (const deck of scopedDecks) {
      let deckMastered = 0;
      for (const item of deck.items) {
        uniqueWordIds.add(item.id);
        if (masteryMap[item.id]) {
          uniqueMasteredIds.add(item.id);
          deckMastered += 1;
        }
      }
      if (deck.items.length > 0 && deckMastered === deck.items.length) {
        completedDecks += 1;
      }
    }

    return {
      totalWords: uniqueWordIds.size,
      totalMastered: uniqueMasteredIds.size,
      completedDecks,
    };
  }, [scopedDecks, masteryMap]);

  const grammarDoneCount = useMemo(
    () =>
      availableGrammarTopics.filter(
        (topic) =>
          Boolean(grammarProgress[topic.id]?.completed) ||
          companion.rewardedTaskIds.includes(`gram-${topic.id}`)
      ).length,
    [availableGrammarTopics, grammarProgress, companion.rewardedTaskIds]
  );

  const filteredDecks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedDecks.filter((deck) => {
      if (filter === 'builtin' && deck.isCustom) return false;
      if (filter === 'custom' && !deck.isCustom) return false;
      if (!q) return true;
      return (
        deck.title.toLowerCase().includes(q) ||
        deck.subtitle.toLowerCase().includes(q)
      );
    });
  }, [scopedDecks, filter, searchQuery]);

  const quickDeck = useMemo(() => {
    if (selectedQuickDeckId) {
      const found = scopedDecks.find((d) => d.id === selectedQuickDeckId);
      if (found) return found;
    }
    return continueDeck;
  }, [scopedDecks, selectedQuickDeckId, continueDeck]);

  const spotlightPool = useMemo(() => {
    if (role !== 'teacher' && !activeClassInfo) return [];
    const lessonItems = visibleLessons.flatMap((l) => l.vocabItems);
    if (lessonItems.length > 0) return lessonItems;
    const asgItems = scopedClassAssignments.flatMap((a) => a.items);
    if (asgItems.length > 0) return asgItems;
    return continueDeck?.items || [];
  }, [role, activeClassInfo, visibleLessons, scopedClassAssignments, continueDeck]);

  const gamesSpotlightPool = useMemo(
    () => (quickDeck?.items && quickDeck.items.length > 0 ? quickDeck.items : spotlightPool),
    [quickDeck, spotlightPool]
  );

  const spotlightWord = useMemo(() => {
    if (gamesSpotlightPool.length === 0) return null;
    return gamesSpotlightPool[spotlightIndex % gamesSpotlightPool.length];
  }, [gamesSpotlightPool, spotlightIndex]);

  const guidance = useMemo(
    () =>
      computeLearningPathGuidance({
        user,
        hasActiveClass: Boolean(activeClassInfo),
        className: activeClassInfo?.name,
        lessons: visibleLessons,
        worksheets: visibleWorksheets,
        classAssignments: scopedClassAssignments,
        generalAssignments,
        worksheetSubmissions,
        masteryMap,
        companion,
        grammarTopics: availableGrammarTopics,
        grammarProgress,
        continueDeck: continueDeck || undefined,
      }),
    [
      user,
      activeClassInfo,
      visibleLessons,
      visibleWorksheets,
      scopedClassAssignments,
      generalAssignments,
      worksheetSubmissions,
      masteryMap,
      companion,
      availableGrammarTopics,
      grammarProgress,
      continueDeck,
      srsRevision,
    ]
  );

  const srsDueKeySet = useMemo(() => {
    const set = new Set<string>();
    for (const entry of guidance.srsSummary?.dueEntries || []) {
      set.add(entry.wordKey);
    }
    return set;
  }, [guidance.srsSummary]);

  // Hero Briefing (GĐ1): Bubo chào + tóm tắt việc cần làm hôm nay, đọc to 1 lần/ngày.
  const briefing = useMemo(() => {
    const patternTop = topErrorPatternBoosts(1)[0];
    return buildBriefing({
      nickname: resolveNickname(readCompanionMemory().nickname, user?.displayName),
      dueCount: guidance.srsSummary?.dueEntries?.length ?? 0,
      patternTop,
      streak: companion.streak ?? 0,
    });
  }, [guidance, companion.streak]);
  const briefingSpokenRef = useRef(false);
  useEffect(() => {
    if (briefingSpokenRef.current) return;
    const now = Date.now();
    if (!shouldSpeakBriefing(now)) return;
    briefingSpokenRef.current = true;
    markBriefingSpoken(now);
    speakVietnameseOrMixed(briefing.line);
  }, [briefing.line]);

  const prioritizedSpotlightPool = useMemo(() => {
    if (srsDueKeySet.size === 0 || gamesSpotlightPool.length <= 1) return gamesSpotlightPool;
    const due: typeof gamesSpotlightPool = [];
    const rest: typeof gamesSpotlightPool = [];
    for (const item of gamesSpotlightPool) {
      const k = item.en.trim().toLowerCase().replace(/\s+/g, ' ');
      if (srsDueKeySet.has(k)) due.push(item);
      else rest.push(item);
    }
    return due.length > 0 ? [...due, ...rest] : gamesSpotlightPool;
  }, [gamesSpotlightPool, srsDueKeySet]);

  const prioritizedSpotlightWord = useMemo(() => {
    if (prioritizedSpotlightPool.length === 0) return spotlightWord;
    return prioritizedSpotlightPool[spotlightIndex % prioritizedSpotlightPool.length];
  }, [prioritizedSpotlightPool, spotlightIndex, spotlightWord]);

  const spotlightSrsEntry = useMemo(() => {
    if (!prioritizedSpotlightWord || !guidance.srsSummary) return null;
    const k = prioritizedSpotlightWord.en.trim().toLowerCase().replace(/\s+/g, ' ');
    return guidance.srsSummary.allEntries.find((e) => e.wordKey === k) || null;
  }, [prioritizedSpotlightWord, guidance.srsSummary]);

  const handlePrimaryGuidanceAction = () => {
    switch (guidance.actionKind) {
      case 'signin':
        onSignIn();
        break;
      case 'focus-join':
        switchTab('classroom');
        window.setTimeout(() => joinInputRef.current?.focus(), 200);
        break;
      case 'lesson':
        if (guidance.targetLesson) onOpenLesson(guidance.targetLesson);
        break;
      case 'grammar':
        onOpenGrammar?.(guidance.targetGrammarTopicId, activeClassInfo?.id);
        break;
      case 'worksheet':
        if (guidance.targetWorksheet) onOpenWorksheet(guidance.targetWorksheet);
        break;
      case 'assignment':
        if (guidance.targetAssignment) onOpenAssignment(guidance.targetAssignment);
        break;
      case 'review-part1':
        onOpenReview?.('part1', undefined, activeClassInfo?.id);
        break;
      case 'review-part2':
        onOpenReview?.('part2', undefined, activeClassInfo?.id);
        break;
      case 'minigame':
        if (guidance.targetDeck) onOpenDeck(guidance.targetDeck, 'game');
        break;
      case 'srs-review':
        if (guidance.targetDeck) onOpenDeck(guidance.targetDeck, 'typing');
        break;
      case 'warmup-deck':
        if (guidance.targetDeck) onOpenDeck(guidance.targetDeck, 'typing');
        break;
    }
  };

  const handleNextSpotlight = () => {
    if (gamesSpotlightPool.length <= 1) return;
    setSpotlightFlipped(false);
    setSpotlightIndex((prev) => (prev + 1) % gamesSpotlightPool.length);
  };

  const handleFlipSpotlight = () => {
    setSpotlightFlipped((prev) => {
      const next = !prev;
      if (next && onQuickWarmupPractice) {
        onQuickWarmupPractice();
      }
      return next;
    });
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCodeInput.trim()) return;
    await onJoinByCode(joinCodeInput);
    setJoinCodeInput('');
  };

  const navTabs: Array<{ id: HomeWorkspaceTab; label: string; icon: typeof Heart }> = [
    { id: 'pet', label: 'Thú cưng', icon: Heart },
    { id: 'classroom', label: 'Lớp học', icon: BookOpen },
    { id: 'grammar', label: 'Ngữ pháp', icon: GraduationCap },
    { id: 'games', label: 'Trò chơi', icon: Gamepad2 },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#182945] atelier-paper-dots">
      {/* Strict 3-Zone Single-Row Top Bar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-xs border-b border-[#DCE7F5]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              switchTab('pet');
            }}
            className="whitespace-nowrap shrink-0"
          >
            <BrandLogo size="sm" />
          </a>

          <nav
            aria-label="Không gian học sinh"
            className="hidden md:flex items-center gap-1.5 p-1 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE]"
          >
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-bold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                      : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
            {(!user || role === 'teacher') && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="px-3 py-1.5 text-sm font-bold text-[#475569] hover:text-[#0369A1] hover:bg-white/75 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                {role === 'teacher' ? 'Quản trị' : 'Góc Cô giáo'}
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {!authReady ? (
              <div aria-hidden="true" className="h-9 w-28 rounded-xl bg-[#E2E8F0]" />
            ) : user ? (
              <div className="flex items-center gap-2">
                {user.photoURL && !avatarFailed ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Ảnh đại diện'}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-8 h-8 rounded-full object-cover border-2 border-[#BAE6FD] shrink-0"
                  />
                ) : (
                  <span className="w-8 h-8 rounded-full bg-[#E0F2FE] text-[#0369A1] text-xs font-bold flex items-center justify-center shrink-0">
                    {getInitials(user.displayName, user.email)}
                  </span>
                )}
                <span className="hidden sm:inline text-sm font-bold text-[#0F2744] truncate max-w-[130px]">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  disabled={authLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Đăng xuất</span>
                </button>
              </div>
            ) : (
              <GoogleSignInButton
                onClick={onSignIn}
                disabled={authLoading}
                size="sm"
                label={authLoading ? 'Đang kết nối...' : 'Sign in with Google'}
              />
            )}
          </div>
        </div>

        {/* Compact Mobile Tab Strip */}
        <div className="md:hidden border-t border-[#DBEAFE] px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchTab(tab.id)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-xl whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white'
                    : 'bg-[#EFF6FF] text-[#334155]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
          {(!user || role === 'teacher') && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="px-3 py-1.5 text-xs font-bold bg-[#EFF6FF] text-[#475569] rounded-xl whitespace-nowrap shrink-0"
            >
              {role === 'teacher' ? 'Quản trị' : 'Cô giáo'}
            </button>
          )}
        </div>
      </header>

      <main
        id="top"
        className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-14 space-y-5"
      >
        {/* Priority Alerts / Class Invites (Always Visible Regardless of Tab) */}
        {pendingInvite && (
          <section
            aria-label="Lời mời tham gia lớp học"
            className="bg-[#FFFDF8] border border-[#1769AA]/40 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
          >
            <div>
              <p className="text-xs font-semibold text-[#1769AA]">
                Lời mời vào lớp · Mã {pendingInvite.joinCode}
              </p>
              <h2 className="mt-0.5 font-display text-lg font-bold text-[#182945]">
                {pendingInvite.className}
              </h2>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void onConfirmPendingInvite()}
                disabled={joinBusy}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <GraduationCap className="w-4 h-4" />
                <span>{joinBusy ? 'Đang vào...' : 'Tham gia ngay'}</span>
              </button>
              <button
                type="button"
                onClick={onDismissPendingInvite}
                disabled={joinBusy}
                className="px-3.5 py-2 text-xs font-medium text-[#475569] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap"
              >
                Để sau
              </button>
            </div>
          </section>
        )}

        {/* Hero Briefing — Bubo chào + việc cần làm hôm nay */}
        <section aria-label="Bubo chào buổi học hôm nay">
          <div className="bg-[#FFFDF8] border border-[#1769AA]/40 rounded-2xl p-4 sm:p-5 shadow-xs flex items-start gap-3">
            <Sparkles className="h-5 w-5 text-[#1769AA] mt-0.5 shrink-0" aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <p className="text-sm sm:text-base text-[#0F3A56] leading-relaxed">{briefing.line}</p>
            </div>
            {briefing.cta === 'review' && (
              <button
                type="button"
                onClick={() => onOpenReview?.('part1', undefined, activeClassInfo?.id)}
                className="shrink-0 rounded-full bg-[#1769AA] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F3A56] transition-colors"
              >
                Ôn ngay
              </button>
            )}
          </div>
        </section>

        {!user && authReady && routeJoinCode && (
          <section className="bg-[#FFFDF8] border border-[#1769AA]/40 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#1769AA]">
                Mời vào lớp · Mã {routeJoinCode}
              </p>
              <p className="mt-0.5 font-display text-base font-bold text-[#182945]">
                Đăng nhập Google để xác nhận vào lớp
              </p>
            </div>
            <GoogleSignInButton
              onClick={onSignIn}
              disabled={authLoading}
              label={authLoading ? 'Đang kết nối...' : 'Sign in with Google'}
            />
          </section>
        )}

        {authError && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl px-4 py-3 text-xs sm:text-sm"
          >
            {authError}
          </div>
        )}

        {autoJoinedBanner && (
          <div
            role="status"
            className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl px-4 py-3 text-xs sm:text-sm font-medium flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Check className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{autoJoinedBanner}</span>
            </div>
            {onDismissAutoJoinedBanner && (
              <button
                type="button"
                onClick={onDismissAutoJoinedBanner}
                aria-label="Đóng thông báo ghi danh"
                className="text-emerald-700 hover:text-emerald-950 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* TAB 1: THÚ CƯNG 3D & LAUNCHER NGẮN GỌN */}
        {activeTab === 'pet' && (
          <div className="space-y-6 atelier-card-enter">
            <CompanionHabitatSection
              uid={user?.uid}
              companion={companion}
              guidance={guidance}
              activeClassName={activeClassInfo?.name}
              vocabPool={spotlightPool}
              role={role}
              authLoading={authLoading}
              syncing={syncing}
              onUpdateCompanionProfile={onUpdateCompanionProfile}
              onPrimaryAction={handlePrimaryGuidanceAction}
              onOpenClassroomTab={() => switchTab('classroom')}
              onAwardChallengeXp={onAwardChallengeXp}
              onOpenAdmin={onOpenAdmin}
            />

            {/* 4 Illustrated Storybook Activity Launchers */}
            <section aria-label="Hoạt động nhanh" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <button
                type="button"
                onClick={() => switchTab('classroom')}
                className="group text-left bg-gradient-to-br from-[#E0F2FE] via-[#F0F9FF] to-white border-2 border-[#7DD3FC] hover:border-[#0284C7] rounded-2xl p-3.5 flex items-center justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 shadow-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0EA5E9] to-[#2563EB] text-white flex items-center justify-center shrink-0 shadow-xs transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3">
                    <BookOpen className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-base font-extrabold text-[#0C4A6E] truncate">
                      Lớp học
                    </p>
                    <p className="text-xs font-semibold text-[#0369A1] truncate tabular-nums">
                      {activeClassInfo ? activeClassInfo.name : 'Chưa vào lớp'}
                    </p>
                  </div>
                </div>
                <img
                  src={lessonStorybookCover}
                  alt=""
                  aria-hidden="true"
                  className="w-14 h-12 rounded-xl object-cover border-2 border-white shadow-xs shrink-0 transition-transform duration-200 group-hover:scale-105 group-hover:rotate-2"
                />
              </button>

              <button
                type="button"
                onClick={() => switchTab('grammar')}
                className="group text-left bg-gradient-to-br from-[#D1FAE5] via-[#ECFDF5] to-white border-2 border-[#6EE7B7] hover:border-[#059669] rounded-2xl p-3.5 flex items-center justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 shadow-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#10B981] to-[#059669] text-white flex items-center justify-center shrink-0 shadow-xs transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3">
                    <GraduationCap className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-base font-extrabold text-[#064E3B] truncate">
                      Ngữ pháp
                    </p>
                    <p className="text-xs font-semibold text-[#047857] truncate tabular-nums">
                      {activeClassInfo || role === 'teacher'
                        ? `${grammarDoneCount}/${availableGrammarTopics.length} chủ điểm`
                        : 'Vào lớp để mở'}
                    </p>
                  </div>
                </div>
                <img
                  src={grammarMagicArt}
                  alt=""
                  aria-hidden="true"
                  className="w-14 h-12 rounded-xl object-cover border-2 border-white shadow-xs shrink-0 transition-transform duration-200 group-hover:scale-105 group-hover:rotate-2"
                />
              </button>

              <button
                type="button"
                onClick={() => switchTab('games')}
                className="group text-left bg-gradient-to-br from-[#FEF3C7] via-[#FFFBEB] to-white border-2 border-[#FCD34D] hover:border-[#D97706] rounded-2xl p-3.5 flex items-center justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 shadow-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#F59E0B] to-[#EA580C] text-white flex items-center justify-center shrink-0 shadow-xs transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3">
                    <Gamepad2 className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-base font-extrabold text-[#78350F] truncate">
                      Mini Game
                    </p>
                    <p className="text-xs font-semibold text-[#B45309] truncate tabular-nums">
                      {scopedDecks.length > 0
                        ? `5 trò chơi · ${scopedDecks.length} bộ từ`
                        : 'Vào lớp để mở'}
                    </p>
                  </div>
                </div>
                <img
                  src={gameTreasureArt}
                  alt=""
                  aria-hidden="true"
                  className="w-14 h-12 rounded-xl object-cover border-2 border-white shadow-xs shrink-0 transition-transform duration-200 group-hover:scale-105 group-hover:rotate-2"
                />
              </button>

              <button
                type="button"
                onClick={() => openAssistantPanel('play')}
                className="group text-left bg-gradient-to-br from-[#F3E8FF] via-[#FAF5FF] to-white border-2 border-[#D8B4FE] hover:border-[#7C3AED] rounded-2xl p-3.5 flex items-center justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 shadow-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#8B5CF6] to-[#6D28D9] text-white flex items-center justify-center shrink-0 shadow-xs transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3">
                    <Sparkles className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-base font-extrabold text-[#4C1D95] truncate">
                      Đố từ {companion.companionName}
                    </p>
                    <p className="text-xs font-semibold text-[#6D28D9] truncate">+5 XP mỗi câu</p>
                  </div>
                </div>
                <img
                  src={vocabExplorerImg}
                  alt=""
                  aria-hidden="true"
                  className="w-14 h-12 rounded-xl object-cover border-2 border-white shadow-xs shrink-0 transition-transform duration-200 group-hover:scale-105 group-hover:rotate-2"
                />
              </button>
            </section>

            {/* Full-Width Lower Dashboard Row: Class-Scoped Vocab Spotlight + Featured Decks */}
            {scopedDecks.length === 0 && role !== 'teacher' ? (
              <section
                aria-label="Kho từ vựng theo lớp học"
                className="bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <img
                    src={lessonStorybookCover}
                    alt=""
                    aria-hidden="true"
                    className="w-16 h-16 rounded-2xl object-cover border-2 border-white shadow-xs shrink-0"
                  />
                  <div className="min-w-0 space-y-1">
                    <h2 className="font-display text-lg font-extrabold text-[#0F2744]">
                      {activeClassInfo
                        ? `Lớp ${activeClassInfo.name} chưa có bộ từ luyện tập nào`
                        : 'Chỉ hiển thị từ vựng & bài học thuộc lớp của em'}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#475569]">
                      {!user
                        ? 'Đăng nhập Google và nhập mã lớp cô giáo gửi để mở đúng bộ từ, ngữ pháp và trò chơi của lớp mình.'
                        : activeClassInfo
                        ? 'Cô giáo sẽ sớm đăng bài học và bộ từ mới cho lớp. Vào mục Lớp học để xem lộ trình nhé!'
                        : 'Em hãy nhập mã lớp cô giáo gửi ở mục Lớp học để mở bộ từ vựng và trò chơi riêng của lớp mình.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      onSignIn();
                    } else {
                      switchTab('classroom');
                      window.setTimeout(() => joinInputRef.current?.focus(), 200);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>
                    {!user
                      ? 'Đăng nhập Google'
                      : activeClassInfo
                      ? 'Mở Lớp học'
                      : 'Nhập mã lớp học'}
                  </span>
                </button>
              </section>
            ) : (
              <section
                aria-label="Từ vựng nổi bật và bộ từ luyện nhanh"
                className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
              >
                {/* Left: Interactive 3D Flip Vocab Spotlight */}
                <div className="lg:col-span-5 bg-gradient-to-br from-[#FFFFFF] via-[#FFFBF2] to-[#FEF3C7]/45 border-2 border-[#FDE68A] rounded-3xl p-5 flex flex-col justify-between gap-3.5 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#EA580C] text-white flex items-center justify-center shrink-0">
                        <RotateCw className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="font-display text-base font-extrabold text-[#0F2744] truncate">
                          Thẻ từ vựng mỗi ngày
                        </h2>
                        <p className="text-[11px] font-semibold text-[#B45309] truncate">
                          Chạm thẻ để lật xem nghĩa · Luyện phản xạ
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleNextSpotlight}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#92400E] bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#FCD34D] rounded-xl transition-colors whitespace-nowrap shrink-0"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      <span>Đổi từ</span>
                    </button>
                  </div>

                  {prioritizedSpotlightWord && (
                    <div className="atelier-flip-scene flex-1 min-h-[156px]">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={handleFlipSpotlight}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleFlipSpotlight();
                          }
                        }}
                        aria-label={`Lật thẻ từ ${prioritizedSpotlightWord.en}`}
                        className={`atelier-flip-card w-full h-full min-h-[156px] cursor-pointer ${
                          spotlightFlipped ? 'is-flipped' : ''
                        }`}
                      >
                        {/* Front Face */}
                        <div className="atelier-flip-face absolute inset-0 rounded-2xl bg-white border-2 border-[#FDE68A] p-4 flex items-center justify-between gap-4 shadow-xs">
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <span className="inline-block text-[11px] font-bold text-[#B45309] tabular-nums">
                              {prioritizedSpotlightWord.pos || 'Từ vựng lớp học'}
                              {spotlightSrsEntry
                                ? ` · ${
                                    spotlightSrsEntry.isDue
                                      ? `Cần ôn (${spotlightSrsEntry.recallPercent}%)`
                                      : `Nhớ ${spotlightSrsEntry.recallPercent}%`
                                  }`
                                : ''}
                            </span>
                            <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F2744] leading-tight break-words">
                              {prioritizedSpotlightWord.en}
                            </p>
                            {prioritizedSpotlightWord.ipa && (
                              <p className="text-xs font-mono text-[#64748B]">{prioritizedSpotlightWord.ipa}</p>
                            )}
                            <p className="text-[11px] font-bold text-[#0284C7] pt-1">
                              Chạm thẻ để xem nghĩa tiếng Việt →
                            </p>
                          </div>
                          <img
                            src={prioritizedSpotlightWord.image || vocabExplorerImg}
                            alt={prioritizedSpotlightWord.en}
                            className="w-24 h-24 rounded-2xl object-cover border-2 border-[#FEF3C7] shrink-0 shadow-xs"
                          />
                        </div>

                        {/* Back Face */}
                        <div className="atelier-flip-face atelier-flip-back absolute inset-0 rounded-2xl bg-gradient-to-br from-[#EFF6FF] to-[#E0F2FE] border-2 border-[#7DD3FC] p-4 flex flex-col justify-between shadow-xs">
                          <div className="space-y-1">
                            <p className="text-[11px] font-extrabold text-[#0369A1]">
                              Nghĩa tiếng Việt
                            </p>
                            <p className="font-display text-xl sm:text-2xl font-extrabold text-[#0F2744]">
                              {prioritizedSpotlightWord.vi}
                            </p>
                            {prioritizedSpotlightWord.example && (
                              <p className="text-xs text-[#334155] italic line-clamp-2 pt-1">
                                "{prioritizedSpotlightWord.example}"
                              </p>
                            )}
                          </div>
                          <p className="text-[11px] font-bold text-[#0369A1]">
                            Chạm lại để xem mặt trước ↺
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {prioritizedSpotlightWord && (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => speakEnglish(prioritizedSpotlightWord.en)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap"
                      >
                        <Volume2 className="w-4 h-4" />
                        <span>Nghe phát âm</span>
                      </button>
                      {continueDeck && (
                        <button
                          type="button"
                          onClick={() => onOpenDeck(continueDeck, 'typing')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0F2744] bg-white border border-[#CBD5E1] hover:border-[#0EA5E9] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap"
                        >
                          <Keyboard className="w-3.5 h-3.5" />
                          <span>Luyện gõ từ ngay</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Right: Top 3 Featured Vocabulary Decks + Live Mastery Summary */}
                <div className="lg:col-span-7 bg-gradient-to-br from-[#FFFFFF] via-[#F8FBFF] to-[#ECFDF5]/45 border-2 border-[#BFDBFE] rounded-3xl p-5 flex flex-col justify-between gap-4 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F2744]">
                        {activeClassInfo ? `Bộ từ lớp ${activeClassInfo.name}` : 'Bộ từ luyện tập nổi bật'}
                      </h2>
                      <p className="text-xs font-semibold text-[#475569] tabular-nums">
                        Đã thuộc {stats.totalMastered}/{stats.totalWords} từ · {grammarDoneCount}/
                        {availableGrammarTopics.length} chủ điểm ngữ pháp
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => switchTab('games')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap"
                    >
                      <Gamepad2 className="w-3.5 h-3.5" />
                      <span>Vào khu trò chơi</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {[
                      continueDeck,
                      ...scopedDecks.filter((d) => d.id !== continueDeck?.id),
                    ]
                      .filter((d): d is VocabDeck => Boolean(d))
                      .slice(0, 3)
                      .map((deck, idx) => {
                        const masteredCount = deck.items.filter((it) => masteryMap[it.id]).length;
                        const pct =
                          deck.items.length > 0
                            ? Math.round((masteredCount / deck.items.length) * 100)
                            : 0;
                        const thumbArt =
                          idx === 0
                            ? worksheetQuestArt
                            : idx === 1
                            ? gameTreasureArt
                            : lessonStorybookCover;
                        const cardPalette =
                          idx === 0
                            ? 'from-[#EFF6FF] to-white border-[#93C5FD]'
                            : idx === 1
                            ? 'from-[#FFFBEB] to-white border-[#FCD34D]'
                            : 'from-[#ECFDF5] to-white border-[#6EE7B7]';

                        return (
                          <article
                            key={deck.id}
                            className={`group rounded-2xl border-2 bg-gradient-to-b ${cardPalette} p-3.5 flex flex-col justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 shadow-xs`}
                          >
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <img
                                  src={thumbArt}
                                  alt=""
                                  aria-hidden="true"
                                  className="w-12 h-10 rounded-lg object-cover border border-white shadow-2xs transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-2"
                                />
                                <span className="text-xs font-extrabold text-[#0369A1] bg-white/90 border border-[#BAE6FD] px-2 py-0.5 rounded-lg tabular-nums">
                                  {pct}%
                                </span>
                              </div>
                              <div>
                                <h3 className="font-display text-sm font-extrabold text-[#0F2744] line-clamp-1">
                                  {deck.title}
                                </h3>
                                <p className="text-[11px] font-semibold text-[#64748B] tabular-nums">
                                  {masteredCount}/{deck.items.length} từ đã thuộc
                                </p>
                              </div>
                              <div className="h-2 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#10B981] transition-all duration-300"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onOpenDeck(deck, 'typing')}
                                className="flex-1 px-2.5 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl transition-all whitespace-nowrap"
                              >
                                Học ngay
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenDeck(deck, 'game')}
                                className="px-2.5 py-1.5 text-xs font-bold text-[#B45309] bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#FCD34D] rounded-xl transition-colors whitespace-nowrap"
                              >
                                Game
                              </button>
                            </div>
                          </article>
                        );
                      })}
                  </div>
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB 2: LỘ TRÌNH LỚP HỌC */}
        {activeTab === 'classroom' && (
          <section id="my-classroom" className="space-y-5 atelier-card-enter">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-extrabold text-[#0F2744]">
                {role === 'teacher' ? 'Lớp học đang dạy' : 'Lớp học của em'}
              </h2>

              {role === 'teacher' ? (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all self-start md:self-auto whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Quản lý lớp học</span>
                </button>
              ) : user ? (
                <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
                  <form
                    onSubmit={(e) => void handleJoinSubmit(e)}
                    className="flex items-center gap-2"
                  >
                    <input
                      ref={joinInputRef}
                      type="text"
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="Mã lớp (VD: FLY-Q3VQ)"
                      aria-label="Nhập mã tham gia lớp học"
                      className="w-48 sm:w-56 px-3 py-2 text-xs font-mono bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                    />
                    <button
                      type="submit"
                      disabled={joinBusy || !joinCodeInput.trim()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{joinBusy ? 'Đang vào...' : 'Vào lớp'}</span>
                    </button>
                  </form>

                  {!hasClassroomSync && onConnectClassroomSync && (
                    <button
                      type="button"
                      onClick={() => void onConnectClassroomSync()}
                      disabled={classroomSyncBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${classroomSyncBusy ? 'animate-spin' : ''}`}
                      />
                      <span>{classroomSyncBusy ? 'Đang đồng bộ...' : 'Đồng bộ lớp'}</span>
                    </button>
                  )}
                </div>
              ) : null}
            </div>

            {joinError && (
              <div
                role="alert"
                className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl px-4 py-3 text-xs sm:text-sm"
              >
                {joinError}
              </div>
            )}

            {!user ? (
              <div className="bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center shrink-0">
                    <GraduationCap className="w-5 h-5" />
                  </span>
                  <p className="font-display text-sm sm:text-base font-extrabold text-[#0F2744]">
                    Đăng nhập Google để mở bài học &amp; lưu điểm của lớp
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex items-center justify-center px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  Đăng nhập Google
                </button>
              </div>
            ) : classroomTabs.length === 0 ? (
              <div className="space-y-4">
                <div className="bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-8 text-center shadow-sm">
                  <GraduationCap className="w-9 h-9 text-[#0284C7] mx-auto" />
                  <h3 className="mt-3 font-display text-lg font-extrabold text-[#0F2744]">
                    {role === 'teacher' ? 'Chưa có lớp học nào' : 'Em chưa vào lớp nào'}
                  </h3>
                  <p className="mt-1 text-xs text-[#64748B]">
                    {role === 'teacher'
                      ? 'Mở Góc Cô giáo để tạo lớp học mới.'
                      : 'Nhập mã lớp cô giáo gửi ở ô phía trên.'}
                  </p>
                  {pausedMemberships.length > 0 && role === 'student' && (
                    <p className="mt-2 text-xs text-amber-700 font-medium">
                      Đang tạm nghỉ: {pausedMemberships.map((m) => m.className).join(', ')}
                    </p>
                  )}
                  {role === 'teacher' && (
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Tạo lớp đầu tiên</span>
                    </button>
                  )}
                </div>

                {role !== 'teacher' && classroomEnabled && classroomTasks.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {classroomTasks.map((task) => {
                      const isDone =
                        task.submissionState === 'TURNED_IN' ||
                        task.submissionState === 'RETURNED';
                      return (
                        <article
                          key={`${task.courseId}-${task.courseWorkId}`}
                          className={`rounded-2xl p-4 border-2 flex flex-col justify-between gap-3 shadow-xs ${
                            isDone
                              ? 'bg-gradient-to-br from-[#FFFFFF] via-[#ECFDF5]/60 to-[#F4FAFF] border-[#6EE7B7]'
                              : 'bg-white border-[#DCE7F5]'
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <p className="text-[11px] font-bold text-[#0284C7] truncate">
                              {task.courseName}
                            </p>
                            <h4 className="font-display text-sm font-extrabold text-[#0F2744] line-clamp-2">
                              {task.title}
                            </h4>
                            {task.dueDateLabel && (
                              <p className="text-[11px] text-amber-800">Hạn: {task.dueDateLabel}</p>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[11px] font-bold ${
                                isDone ? 'text-emerald-700' : 'text-amber-800'
                              }`}
                            >
                              {task.submissionState === 'RETURNED'
                                ? 'Đã chấm'
                                : task.submissionState === 'TURNED_IN'
                                ? 'Đã nộp'
                                : 'Chưa nộp'}
                            </span>

                            {task.internalUrl && onOpenAppUrl ? (
                              <button
                                type="button"
                                onClick={() => onOpenAppUrl(task.internalUrl!)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl transition-all whitespace-nowrap"
                              >
                                <BookOpen className="w-3 h-3" />
                                <span>Làm ngay</span>
                              </button>
                            ) : task.externalUrl || task.alternateLink ? (
                              <a
                                href={task.externalUrl || task.alternateLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-[#0369A1] bg-white border border-[#BFDBFE] hover:border-[#0EA5E9] rounded-xl transition-colors whitespace-nowrap"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Mở bài</span>
                              </a>
                            ) : null}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {classroomTabs.length > 1 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {classroomTabs.map((cls) => {
                      const isActive = cls.id === selectedClassId;
                      return (
                        <button
                          key={cls.id}
                          type="button"
                          onClick={() => onSelectClassId(cls.id)}
                          className={`px-3.5 py-2 text-xs sm:text-sm font-bold rounded-xl border transition-all whitespace-nowrap shrink-0 ${
                            isActive
                              ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] border-transparent text-white shadow-xs'
                              : 'bg-white border-[#DCE7F5] text-[#334155] hover:border-[#7DD3FC] hover:text-[#0369A1]'
                          }`}
                        >
                          {cls.name}
                        </button>
                      );
                    })}
                  </div>
                )}

                {activeClassInfo && (
                  <ClassroomQuestMap
                    classInfo={activeClassInfo}
                    lessons={visibleLessons}
                    worksheets={visibleWorksheets}
                    assignments={scopedClassAssignments}
                    worksheetSubmissions={worksheetSubmissions}
                    masteryMap={masteryMap}
                    bestScores={bestScores}
                    companion={companion}
                    guidance={guidance}
                    classContentLoading={classContentLoading}
                    role={role}
                    seedingClassCurriculum={seedingClassCurriculum}
                    onSeedClassCurriculum={onSeedClassCurriculum}
                    onOpenLesson={onOpenLesson}
                    onOpenWorksheet={onOpenWorksheet}
                    onOpenAssignment={onOpenAssignment}
                    onPracticeLessonVocab={(lesson, practiceMode) =>
                      onOpenDeck(
                        {
                          id: `lesson-${lesson.id}`,
                          title: `${lesson.unitLabel ? `${lesson.unitLabel} · ` : ''}${lesson.title}`,
                          subtitle:
                            sanitizeClassroomCopy(lesson.summary, classroomEnabled) ||
                            `${lesson.vocabItems.length} từ`,
                          isCustom: true,
                          items: lesson.vocabItems,
                        },
                        practiceMode || 'typing'
                      )
                    }
                    onOpenReview={onOpenReview}
                    grammarTopics={availableGrammarTopics}
                    grammarProgress={grammarProgress}
                    onOpenGrammar={onOpenGrammar}
                    classroomTasks={classroomEnabled ? classroomTasks : []}
                    classroomEnabled={classroomEnabled}
                    isPrimaryClass={classroomTabs[0]?.id === activeClassInfo.id}
                    onOpenAppUrl={onOpenAppUrl}
                    uid={user?.uid}
                    onOpenDeck={onOpenDeck}
                    srsRevision={srsRevision}
                  />
                )}
              </div>
            )}

            {user && generalAssignments.length > 0 && (
              <section id="general-assignments" className="space-y-3 pt-2">
                <h3 className="font-display text-lg font-extrabold text-[#0F2744]">Bài tập mở chung</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {generalAssignments.map((assignment) => {
                    const total = assignment.items.length;
                    const mastered = assignment.items.filter((item) => masteryMap[item.id]).length;
                    const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
                    const isCompleted = total > 0 && mastered === total;

                    return (
                      <article
                        key={assignment.id}
                        className="bg-white border border-[#DCE7F5] rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-xs hover:border-[#7DD3FC] transition-colors"
                      >
                        <div className="space-y-1">
                          <p className="text-[11px] font-bold text-[#64748B]">
                            {MODE_LABELS[assignment.recommendedMode]} · {total} từ
                            {assignment.dueDate ? ` · Hạn ${assignment.dueDate}` : ''}
                          </p>
                          <h4 className="font-display text-base font-extrabold text-[#0F2744] leading-snug">
                            {assignment.title}
                          </h4>
                        </div>
                        <div className="space-y-2.5">
                          <div className="h-2 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                isCompleted ? 'bg-[#10B981]' : 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenAssignment(assignment)}
                            className="w-full px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap"
                          >
                            {isCompleted ? 'Ôn lại' : 'Làm bài (+30 XP)'}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}
          </section>
        )}

        {/* TAB 3: PHÒNG NGỮ PHÁP */}
        {activeTab === 'grammar' && (
          <section id="grammar-lab" className="space-y-5 atelier-card-enter">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-extrabold text-[#0F2744]">
                  Ngữ pháp Cambridge Flyers
                </h2>
                <p className="text-xs font-bold text-[#059669] mt-0.5 tabular-nums">
                  Đã xong {grammarDoneCount}/{availableGrammarTopics.length} chủ điểm
                </p>
              </div>

              {onOpenGrammar && availableGrammarTopics.length > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenGrammar(availableGrammarTopics[0].id, activeClassInfo?.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap self-start sm:self-auto"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Mở Phòng Ngữ pháp</span>
                </button>
              )}
            </div>

            {availableGrammarTopics.length === 0 ? (
              <div className="bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-8 text-center space-y-2 shadow-sm">
                <GraduationCap className="w-9 h-9 text-[#059669] mx-auto" />
                <h3 className="font-display text-lg font-extrabold text-[#0F2744]">
                  {activeClassInfo
                    ? `Lớp ${activeClassInfo.name} chưa mở chủ điểm ngữ pháp nào`
                    : 'Hãy vào lớp học để mở Ngữ pháp của lớp'}
                </h3>
                <p className="text-xs text-[#64748B] max-w-md mx-auto">
                  {activeClassInfo
                    ? 'Khi cô giáo đăng bài học hoặc chủ điểm ngữ pháp cho lớp, các phần luyện tập sẽ hiển thị tại đây.'
                    : 'Chỉ các chủ điểm ngữ pháp thuộc lớp học của em mới hiển thị ở đây.'}
                </p>
                {!activeClassInfo && (
                  <button
                    type="button"
                    onClick={() => switchTab('classroom')}
                    className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Vào lớp học ngay</span>
                  </button>
                )}
              </div>
            ) : (
              onOpenGrammar && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {availableGrammarTopics.map((topic) => {
                    const record = grammarProgress[topic.id];
                    const isDone =
                      Boolean(record?.completed) ||
                      companion.rewardedTaskIds.includes(`gram-${topic.id}`);
                    const bestCorrect =
                      record?.bestCorrect || (isDone ? topic.exercises.length : 0);

                    return (
                      <article
                        key={topic.id}
                        className={`rounded-2xl border-2 p-4 flex flex-col justify-between gap-4 transition-all duration-150 hover:-translate-y-0.5 shadow-xs ${
                          isDone
                            ? 'bg-gradient-to-br from-[#FFFFFF] via-[#ECFDF5]/60 to-[#F4FAFF] border-[#6EE7B7]'
                            : 'bg-white border-[#DCE7F5] hover:border-[#7DD3FC]'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                            <span className="text-[#0284C7] truncate">{topic.unitTag}</span>
                            <span className={isDone ? 'text-[#059669]' : 'text-[#64748B] tabular-nums'}>
                              {isDone ? 'Đã xong' : `${bestCorrect}/${topic.exercises.length} câu`}
                            </span>
                          </div>
                          <h3 className="font-display text-base font-extrabold text-[#0F2744] leading-snug">
                            {topic.viTitle}
                          </h3>
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenGrammar(topic.id, activeClassInfo?.id)}
                          className={`w-full px-3.5 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                            isDone
                              ? 'bg-white border border-[#6EE7B7] text-[#059669] hover:bg-[#ECFDF5]'
                              : 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 text-white shadow-xs'
                          }`}
                        >
                          {isDone ? 'Ôn lại' : `Luyện ngay (+${topic.xpReward} XP)`}
                        </button>
                      </article>
                    );
                  })}
                </div>
              )
            )}
          </section>
        )}

        {/* TAB 4: TRÒ CHƠI & BỘ TỪ VỰNG */}
        {activeTab === 'games' && (
          <div className="space-y-8 atelier-card-enter">
            {quickDeck && (() => {
              const quickDeckMastered = quickDeck.items.filter(
                (item) => masteryMap[item.id]
              ).length;
              return (
                <section
                  aria-label="Chơi nhanh với từ vựng"
                  className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
                >
                  {spotlightWord && (
                    <div className="lg:col-span-5 bg-gradient-to-br from-[#FFFFFF] via-[#FFFBF2] to-[#FEF3C7]/40 border-2 border-[#FDE68A] rounded-3xl p-5 flex flex-col justify-between gap-3.5 shadow-sm">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-extrabold text-[#D97706] tabular-nums">
                          Thẻ nhanh · {(spotlightIndex % gamesSpotlightPool.length) + 1}/
                          {gamesSpotlightPool.length}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => speakEnglish(spotlightWord.en)}
                            aria-label={`Nghe phát âm ${spotlightWord.en}`}
                            className="p-2 text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={handleNextSpotlight}
                            aria-label="Đổi từ khác"
                            className="group inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap"
                          >
                            <Shuffle className="w-3.5 h-3.5 transition-transform duration-300 group-hover:rotate-180" />
                            <span>Đổi từ</span>
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleFlipSpotlight}
                        aria-pressed={spotlightFlipped}
                        className="atelier-flip-scene w-full flex-1 flex text-left focus-visible:outline-none rounded-2xl"
                      >
                        <div
                          className={`atelier-flip-card grid w-full min-h-[158px] ${
                            spotlightFlipped ? 'is-flipped' : ''
                          }`}
                        >
                          <div className="atelier-flip-face col-start-1 row-start-1 rounded-2xl p-4 bg-[#FFFDF7] border border-[#FDE68A]/80 hover:bg-[#FFFBEB] transition-colors flex flex-col justify-between min-h-[158px]">
                            <div className="flex items-start gap-3.5">
                              {spotlightWord.image && (
                                <img
                                  src={spotlightWord.image}
                                  alt={spotlightWord.en}
                                  referrerPolicy="no-referrer"
                                  className="w-16 h-16 rounded-xl object-cover border border-[#DCE7F5] bg-white shrink-0"
                                />
                              )}

                              <div className="min-w-0 flex-1 space-y-1">
                                <p className="font-display text-2xl font-extrabold text-[#0F2744] tracking-tight break-words">
                                  {spotlightWord.en}
                                </p>
                                {(spotlightWord.pos || spotlightWord.ipa) && (
                                  <p className="text-xs text-[#64748B] font-mono">
                                    {spotlightWord.pos ? `(${spotlightWord.pos}) ` : ''}
                                    {spotlightWord.ipa || ''}
                                  </p>
                                )}
                                {spotlightWord.example && (
                                  <p className="text-xs text-[#5A6577] line-clamp-2 pt-0.5 leading-relaxed">
                                    {spotlightWord.example}
                                  </p>
                                )}
                              </div>
                            </div>

                            <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#0284C7]">
                              <RotateCw className="w-3.5 h-3.5" />
                              <span>Chạm xem nghĩa tiếng Việt</span>
                            </p>
                          </div>

                          <div className="atelier-flip-face atelier-flip-back col-start-1 row-start-1 rounded-2xl p-4 bg-[#EFF6FF] border border-[#BFDBFE] flex flex-col justify-between min-h-[158px]">
                            <div className="min-w-0 space-y-1.5">
                              <p className="text-[11px] font-bold text-[#0284C7]">
                                {spotlightWord.en}
                              </p>
                              <p className="font-display text-xl font-extrabold text-[#0369A1] break-words">
                                {spotlightWord.vi}
                              </p>
                              {spotlightWord.exampleVi && (
                                <p className="text-xs text-[#334155] line-clamp-2 leading-relaxed">
                                  {spotlightWord.exampleVi}
                                </p>
                              )}
                            </div>
                            <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#0284C7]">
                              <RotateCw className="w-3.5 h-3.5" />
                              <span>Chạm để lật lại</span>
                            </p>
                          </div>
                        </div>
                      </button>
                    </div>
                  )}

                  <div
                    className={`${
                      spotlightWord ? 'lg:col-span-7' : 'lg:col-span-12'
                    } bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-5 flex flex-col justify-between gap-4 shadow-sm`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <img
                          src={vocabExplorerImg}
                          alt="Khám phá từ vựng Flyers"
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-2xl object-cover border border-[#BFDBFE] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <h3 className="font-display text-lg font-extrabold text-[#0F2744] leading-snug">
                            Chọn chế độ luyện tập
                          </h3>
                          <p className="text-xs text-[#5A6577] tabular-nums mt-0.5">
                            Bộ này: {quickDeckMastered}/{quickDeck.items.length} từ
                            <span aria-hidden="true"> · </span>
                            Toàn kho: {stats.totalMastered}/{stats.totalWords} từ
                          </p>
                        </div>
                      </div>

                      {scopedDecks.length > 1 && (
                        <select
                          aria-label="Chọn bộ từ luyện nhanh"
                          value={quickDeck.id}
                          onChange={(e) => {
                            setSelectedQuickDeckId(e.target.value);
                            setSpotlightIndex(0);
                            setSpotlightFlipped(false);
                          }}
                          className="sm:max-w-[230px] px-3 py-1.5 text-xs font-bold bg-white border border-[#BFDBFE] rounded-xl text-[#0F2744] focus:outline-none focus:border-[#0EA5E9] truncate"
                        >
                          {scopedDecks.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.title} ({d.items.length} từ)
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenDeck(quickDeck, 'typing')}
                        className="group text-left p-3.5 rounded-2xl bg-[#F8FBFF] hover:bg-[#EFF6FF] border border-[#DCE7F5] hover:border-[#7DD3FC] transition-all duration-150 hover:-translate-y-0.5 flex flex-col gap-2"
                      >
                        <Keyboard className="w-5 h-5 text-[#0284C7]" />
                        <div>
                          <span className="block font-display text-sm font-extrabold text-[#0F2744]">
                            Gõ từ nhanh
                          </span>
                          <span className="block text-[11px] text-[#64748B] mt-0.5">
                            Đánh máy chuẩn
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenDeck(quickDeck, 'dictation')}
                        className="group text-left p-3.5 rounded-2xl bg-[#FFF8FA] hover:bg-[#FFF1F2] border border-[#FECDD3]/70 hover:border-[#FB7185] transition-all duration-150 hover:-translate-y-0.5 flex flex-col gap-2"
                      >
                        <Headphones className="w-5 h-5 text-[#E11D48]" />
                        <div>
                          <span className="block font-display text-sm font-extrabold text-[#0F2744]">
                            Nghe viết
                          </span>
                          <span className="block text-[11px] text-[#64748B] mt-0.5">
                            Nghe &amp; chính tả
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenDeck(quickDeck, 'flashcards')}
                        className="group text-left p-3.5 rounded-2xl bg-[#F4FBF7] hover:bg-[#ECFDF5] border border-[#A7F3D0]/80 hover:border-[#34D399] transition-all duration-150 hover:-translate-y-0.5 flex flex-col gap-2"
                      >
                        <Layers className="w-5 h-5 text-[#059669]" />
                        <div>
                          <span className="block font-display text-sm font-extrabold text-[#0F2744]">
                            Lật thẻ
                          </span>
                          <span className="block text-[11px] text-[#64748B] mt-0.5">
                            Ôn nghĩa &amp; IPA
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenDeck(quickDeck, 'game')}
                        className="group text-left p-3.5 rounded-2xl bg-[#FFFBEB] hover:bg-[#FEF3C7]/80 border border-[#FDE68A] hover:border-[#F59E0B] transition-all duration-150 hover:-translate-y-0.5 flex flex-col gap-2"
                      >
                        <Gamepad2 className="w-5 h-5 text-[#D97706]" />
                        <div>
                          <span className="block font-display text-sm font-extrabold text-[#0F2744]">
                            Mini Game
                          </span>
                          <span className="block text-[11px] text-[#64748B] mt-0.5">
                            5 trò chơi vui
                          </span>
                        </div>
                      </button>
                    </div>
                  </div>
                </section>
              );
            })()}

            <section id="deck-library" className="space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-extrabold text-[#0F2744]">
                    {activeClassInfo ? `Kho bộ từ lớp ${activeClassInfo.name}` : 'Kho bộ từ lớp học'}
                  </h2>
                  <p className="text-xs text-[#64748B] tabular-nums">
                    {filteredDecks.length} / {scopedDecks.length} bộ từ
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Tìm bộ từ..."
                      aria-label="Tìm bộ từ vựng"
                      className="w-full sm:w-52 pl-9 pr-3 py-2 text-sm bg-white border border-[#BFDBFE] rounded-xl text-[#0F2744] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20"
                    />
                  </div>

                  {role === 'teacher' && customDecks.length > 0 && (
                    <div
                      role="group"
                      aria-label="Lọc loại bộ từ"
                      className="inline-flex items-center gap-1 p-1 bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl shrink-0"
                    >
                      <button
                        type="button"
                        onClick={() => setFilter('all')}
                        className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                          filter === 'all'
                            ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                            : 'text-[#334155] hover:text-[#0369A1]'
                        }`}
                      >
                        Tất cả
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilter('builtin')}
                        className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                          filter === 'builtin'
                            ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                            : 'text-[#334155] hover:text-[#0369A1]'
                        }`}
                      >
                        Mặc định
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilter('custom')}
                        className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                          filter === 'custom'
                            ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                            : 'text-[#334155] hover:text-[#0369A1]'
                        }`}
                      >
                        Tự tạo ({customDecks.length})
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {filteredDecks.length === 0 ? (
                <div className="bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-8 text-center space-y-2 shadow-sm">
                  <BookOpen className="w-8 h-8 text-[#0284C7] mx-auto" />
                  <h3 className="mt-2 font-display text-base font-extrabold text-[#0F2744]">
                    {scopedDecks.length === 0
                      ? activeClassInfo
                        ? `Lớp ${activeClassInfo.name} chưa có bộ từ luyện tập nào`
                        : 'Em chưa tham gia lớp học nào'
                      : 'Không tìm thấy bộ từ'}
                  </h3>
                  {scopedDecks.length === 0 ? (
                    <>
                      <p className="text-xs text-[#64748B] max-w-md mx-auto">
                        {activeClassInfo
                          ? 'Bộ từ và Mini Game sẽ hiển thị ngay khi cô giáo đăng bài học hoặc bài tập cho lớp.'
                          : 'Hãy nhập mã lớp cô giáo gửi ở mục Lớp học để mở đúng bộ từ và trò chơi của lớp mình.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => switchTab('classroom')}
                        className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>{activeClassInfo ? 'Mở Lớp học' : 'Vào lớp học ngay'}</span>
                      </button>
                    </>
                  ) : (
                    (searchQuery || filter !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setFilter('all');
                        }}
                        className="mt-3 px-4 py-2 text-xs font-bold text-[#0F2744] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] rounded-xl transition-colors"
                      >
                        Hiện tất cả
                      </button>
                    )
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredDecks.map((deck) => {
                    const total = deck.items.length;
                    const mastered = deck.items.filter((item) => masteryMap[item.id]).length;
                    const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
                    const isCompleted = total > 0 && mastered === total;
                    const previewImages = deck.items
                      .map((item) => item.image)
                      .filter((img): img is string => Boolean(img))
                      .slice(0, 3);
                    const sampleWords = deck.items
                      .slice(0, 3)
                      .map((item) => item.en)
                      .filter(Boolean);

                    return (
                      <article
                        key={deck.id}
                        className={`rounded-2xl border-2 p-4 sm:p-5 flex flex-col justify-between gap-3.5 transition-all duration-150 hover:-translate-y-0.5 shadow-xs ${
                          isCompleted
                            ? 'bg-gradient-to-br from-[#FFFFFF] via-[#ECFDF5]/50 to-[#F4FAFF] border-[#6EE7B7]'
                            : 'bg-white border-[#DCE7F5] hover:border-[#7DD3FC]'
                        }`}
                      >
                        <div className="space-y-2 min-w-0">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-bold tabular-nums">
                            <span className="text-[#64748B]">
                              {deck.isCustom ? 'Tự tạo' : 'Flyers'} · {total} từ
                            </span>
                            <span
                              className={
                                isCompleted
                                  ? 'text-[#059669]'
                                  : mastered > 0
                                  ? 'text-[#0284C7]'
                                  : 'text-[#64748B]'
                              }
                            >
                              {isCompleted
                                ? 'Hoàn thành'
                                : mastered > 0
                                ? `${mastered}/${total} thuộc (${pct}%)`
                                : 'Chưa luyện'}
                            </span>
                          </div>

                          <h3 className="font-display text-base font-extrabold text-[#0F2744] leading-snug">
                            {deck.title}
                          </h3>

                          {deck.subtitle && (
                            <p className="text-xs text-[#5A6577] line-clamp-2 leading-relaxed">
                              {deck.subtitle}
                            </p>
                          )}

                          {previewImages.length > 0 ? (
                            <div className="flex items-center gap-1.5 pt-0.5">
                              {previewImages.map((src, imgIdx) => (
                                <img
                                  key={`${deck.id}-img-${imgIdx}`}
                                  src={src}
                                  alt=""
                                  aria-hidden="true"
                                  referrerPolicy="no-referrer"
                                  className="w-8 h-8 rounded-lg object-cover border border-[#DCE7F5] bg-white shrink-0"
                                />
                              ))}
                              {sampleWords.length > 0 && (
                                <span className="text-[11px] text-[#64748B] truncate pl-1">
                                  {sampleWords.join(' · ')}
                                </span>
                              )}
                            </div>
                          ) : (
                            sampleWords.length > 0 && (
                              <p className="text-[11px] font-semibold text-[#0284C7] truncate pt-0.5">
                                {sampleWords.join(' · ')}
                              </p>
                            )
                          )}
                        </div>

                        <div className="space-y-3 pt-1">
                          {mastered > 0 && (
                            <div className="h-1.5 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  isCompleted
                                    ? 'bg-[#10B981]'
                                    : 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB]'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          )}

                          <div className="pt-2.5 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenDeck(deck, 'typing')}
                              className="flex-1 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap"
                            >
                              {isCompleted ? 'Ôn lại' : 'Học ngay'}
                            </button>

                            <button
                              type="button"
                              onClick={() => onOpenDeck(deck, 'game')}
                              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#B45309] bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#FCD34D] rounded-xl transition-colors whitespace-nowrap shrink-0"
                            >
                              <Gamepad2 className="w-3.5 h-3.5" />
                              <span>Game</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-[#DCE7F5] bg-white/90">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#5A6577]">
          <span>Luyện từ vựng Cambridge A2 Flyers · Prepare 3</span>
          {(!user || role === 'teacher') && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="text-[#5A6577] hover:text-[#0369A1] transition-colors font-bold"
            >
              {role === 'teacher' ? 'Giao bài & Quản trị lớp học' : 'Góc Cô giáo (Quản trị)'}
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
