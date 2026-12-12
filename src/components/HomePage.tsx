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
import { computeLearningPathGuidance } from '../utils/companion';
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
import vocabExplorerImg from '../assets/images/vocab_explorer_art_1797048597900.jpg';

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
    classId?: string
  ) => void;
  grammarTopics?: GrammarTopic[];
  grammarProgress?: Record<string, GrammarProgressRecord>;
  onOpenGrammar?: (topicId?: string, classId?: string) => void;
  onOpenAdmin: () => void;
  onOpenAppUrl?: (relativeUrl: string) => void;
  classroomTasks?: StudentClassroomTodoItem[];
  hasClassroomSync?: boolean;
  classroomSyncBusy?: boolean;
  onConnectClassroomSync?: () => Promise<void>;
  autoJoinedBanner?: string | null;
  onDismissAutoJoinedBanner?: () => void;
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
  hasClassroomSync = false,
  classroomSyncBusy = false,
  onConnectClassroomSync,
  autoJoinedBanner = null,
  onDismissAutoJoinedBanner,
}: HomePageProps) {
  const availableGrammarTopics = useMemo(
    () => (grammarTopics !== undefined ? grammarTopics : FLYERS_GRAMMAR_TOPICS),
    [grammarTopics]
  );
  const [activeTab, setActiveTabState] = useState<HomeWorkspaceTab>(() => getActiveHomeTab());
  const [filter, setFilter] = useState<DeckFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [spotlightFlipped, setSpotlightFlipped] = useState(false);

  const joinInputRef = useRef<HTMLInputElement>(null);

  const switchTab = (next: HomeWorkspaceTab) => {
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

  const generalAssignments = useMemo(
    () =>
      assignments.filter(
        (a) => (!a.classId || a.classId === 'all') && (role === 'teacher' || a.status === 'open')
      ),
    [assignments, role]
  );

  const allDecks = useMemo(
    () => [...customDecks, ...builtInDecks],
    [customDecks, builtInDecks]
  );

  const continueDeck = useMemo(() => {
    if (lastDeckId) {
      const found = allDecks.find((d) => d.id === lastDeckId);
      if (found) return found;
    }
    return builtInDecks[0] || allDecks[0];
  }, [allDecks, builtInDecks, lastDeckId]);

  const stats = useMemo(() => {
    const uniqueWordIds = new Set<string>();
    const uniqueMasteredIds = new Set<string>();
    let completedDecks = 0;

    for (const deck of allDecks) {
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
  }, [allDecks, masteryMap]);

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
    return allDecks.filter((deck) => {
      if (filter === 'builtin' && deck.isCustom) return false;
      if (filter === 'custom' && !deck.isCustom) return false;
      if (!q) return true;
      return (
        deck.title.toLowerCase().includes(q) ||
        deck.subtitle.toLowerCase().includes(q)
      );
    });
  }, [allDecks, filter, searchQuery]);

  const spotlightPool = useMemo(() => {
    const classItems = visibleLessons.flatMap((l) => l.vocabItems);
    if (classItems.length > 0) return classItems;
    return continueDeck?.items || [];
  }, [visibleLessons, continueDeck]);

  const spotlightWord = useMemo(() => {
    if (spotlightPool.length === 0) return null;
    return spotlightPool[spotlightIndex % spotlightPool.length];
  }, [spotlightPool, spotlightIndex]);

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
        continueDeck,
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
    ]
  );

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
      case 'warmup-deck':
        if (guidance.targetDeck) onOpenDeck(guidance.targetDeck, 'typing');
        break;
    }
  };

  const handleNextSpotlight = () => {
    if (spotlightPool.length <= 1) return;
    setSpotlightFlipped(false);
    setSpotlightIndex((prev) => (prev + 1) % spotlightPool.length);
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
    <div className="min-h-screen flex flex-col bg-[#FBF8F1] text-[#182945] atelier-paper-dots">
      {/* Strict 3-Zone Single-Row Top Bar */}
      <header className="sticky top-0 z-30 bg-[#FFFDF8]/95 backdrop-blur-xs border-b border-[#E6DEC8]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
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
            className="hidden md:flex items-center gap-1.5 p-1 rounded-2xl bg-[#F3EDE0] border border-[#E6DEC8]"
          >
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#FFFDF8] text-[#1769AA] shadow-xs'
                      : 'text-[#475569] hover:text-[#182945]'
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
                className="px-3 py-1.5 text-sm font-semibold text-[#5A6577] hover:text-[#1769AA] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                {role === 'teacher' ? 'Quản trị' : 'Góc Cô giáo'}
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {!authReady ? (
              <div aria-hidden="true" className="h-9 w-28 rounded-xl bg-[#EFE8D8]" />
            ) : user ? (
              <div className="flex items-center gap-2">
                {user.photoURL && !avatarFailed ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Ảnh đại diện'}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-8 h-8 rounded-full object-cover border border-[#D8CEB8] shrink-0"
                  />
                ) : (
                  <span className="w-8 h-8 rounded-full bg-[#1769AA]/12 text-[#1769AA] text-xs font-bold flex items-center justify-center shrink-0">
                    {getInitials(user.displayName, user.email)}
                  </span>
                )}
                <span className="hidden sm:inline text-sm font-semibold text-[#182945] truncate max-w-[130px]">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  disabled={authLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#182945] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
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
        <div className="md:hidden border-t border-[#EAE2CF] px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchTab(tab.id)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-[#1769AA] text-white'
                    : 'bg-[#F3EDE0] text-[#475569]'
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
              className="px-3 py-1.5 text-xs font-semibold bg-[#F3EDE0] text-[#5A6577] rounded-xl whitespace-nowrap shrink-0"
            >
              {role === 'teacher' ? 'Quản trị' : 'Cô giáo'}
            </button>
          )}
        </div>
      </header>

      <main
        id="top"
        className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6"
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

            {/* 4 Ultra-Clean Interactive Activity Launchers */}
            <section aria-label="Hoạt động nhanh" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <button
                type="button"
                onClick={() => switchTab('classroom')}
                className="group text-left bg-[#FFFDF8] border border-[#E6DEC8] hover:border-[#1769AA] rounded-2xl p-4 flex items-center gap-3.5 transition-all duration-200 hover:-translate-y-0.5 shadow-xs"
              >
                <span className="w-11 h-11 rounded-xl bg-[#E8F3FC] text-[#1769AA] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                  <BookOpen className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm sm:text-base font-bold text-[#182945] truncate">
                    Lớp học
                  </p>
                  <p className="text-xs text-[#64748B] truncate tabular-nums">
                    {activeClassInfo ? activeClassInfo.name : `${visibleLessons.length} bài`}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => switchTab('grammar')}
                className="group text-left bg-[#FFFDF8] border border-[#E6DEC8] hover:border-[#158D64] rounded-2xl p-4 flex items-center gap-3.5 transition-all duration-200 hover:-translate-y-0.5 shadow-xs"
              >
                <span className="w-11 h-11 rounded-xl bg-[#E7F7EF] text-[#158D64] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                  <GraduationCap className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm sm:text-base font-bold text-[#182945] truncate">
                    Ngữ pháp
                  </p>
                  <p className="text-xs text-[#64748B] truncate tabular-nums">
                    {grammarDoneCount}/{availableGrammarTopics.length} chủ điểm
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => switchTab('games')}
                className="group text-left bg-[#FFFDF8] border border-[#E6DEC8] hover:border-[#D97706] rounded-2xl p-4 flex items-center gap-3.5 transition-all duration-200 hover:-translate-y-0.5 shadow-xs"
              >
                <span className="w-11 h-11 rounded-xl bg-[#FEF3DE] text-[#D97706] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                  <Gamepad2 className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm sm:text-base font-bold text-[#182945] truncate">
                    Mini Game
                  </p>
                  <p className="text-xs text-[#64748B] truncate tabular-nums">
                    {allDecks.length} bộ từ vui
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => openAssistantPanel('play')}
                className="group text-left bg-[#FFFDF8] border border-[#E6DEC8] hover:border-[#6D28D9] rounded-2xl p-4 flex items-center gap-3.5 transition-all duration-200 hover:-translate-y-0.5 shadow-xs"
              >
                <span className="w-11 h-11 rounded-xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                  <Sparkles className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm sm:text-base font-bold text-[#182945] truncate">
                    Đố từ {companion.companionName}
                  </p>
                  <p className="text-xs text-[#64748B] truncate">+5 XP mỗi câu</p>
                </div>
              </button>
            </section>
          </div>
        )}

        {/* TAB 2: LỘ TRÌNH LỚP HỌC */}
        {activeTab === 'classroom' && (
          <section id="my-classroom" className="space-y-5 atelier-card-enter">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-bold text-[#182945]">
                {role === 'teacher' ? 'Lớp học đang dạy' : 'Lớp học của em'}
              </h2>

              {role === 'teacher' ? (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors self-start md:self-auto whitespace-nowrap shrink-0"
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
                      className="w-48 sm:w-56 px-3 py-2 text-xs font-mono bg-[#FFFDF8] border border-[#D8CEB8] rounded-xl focus:border-[#1769AA] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={joinBusy || !joinCodeInput.trim()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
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
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1769AA] bg-[#E8F3FC] hover:bg-[#D7ECFB] rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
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
              <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[#E8F3FC] text-[#1769AA] flex items-center justify-center shrink-0">
                    <GraduationCap className="w-5 h-5" />
                  </span>
                  <p className="font-display text-sm sm:text-base font-bold text-[#182945]">
                    Đăng nhập Google để mở bài học &amp; lưu điểm của lớp
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => switchTab('games')}
                  className="inline-flex items-center justify-center px-3.5 py-2 text-xs font-semibold text-[#1769AA] bg-[#E8F3FC] hover:bg-[#D7ECFB] rounded-xl transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  Chơi tự do ngay
                </button>
              </div>
            ) : classroomTabs.length === 0 ? (
              <div className="space-y-4">
                <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-8 text-center">
                  <GraduationCap className="w-9 h-9 text-[#1769AA] mx-auto" />
                  <h3 className="mt-3 font-display text-lg font-bold text-[#182945]">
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
                      className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Tạo lớp đầu tiên</span>
                    </button>
                  )}
                </div>

                {role !== 'teacher' && classroomTasks.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {classroomTasks.map((task) => {
                      const isDone =
                        task.submissionState === 'TURNED_IN' ||
                        task.submissionState === 'RETURNED';
                      return (
                        <article
                          key={`${task.courseId}-${task.courseWorkId}`}
                          className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 ${
                            isDone
                              ? 'bg-emerald-50/50 border-emerald-200'
                              : 'bg-[#FFFDF8] border-[#E6DEC8]'
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <p className="text-[11px] font-semibold text-[#1769AA] truncate">
                              {task.courseName}
                            </p>
                            <h4 className="text-sm font-bold text-[#182945] line-clamp-2">
                              {task.title}
                            </h4>
                            {task.dueDateLabel && (
                              <p className="text-[11px] text-amber-800">Hạn: {task.dueDateLabel}</p>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[11px] font-semibold ${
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
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-lg transition-colors whitespace-nowrap"
                              >
                                <BookOpen className="w-3 h-3" />
                                <span>Làm ngay</span>
                              </button>
                            ) : task.externalUrl || task.alternateLink ? (
                              <a
                                href={task.externalUrl || task.alternateLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#1769AA] bg-white border border-[#E6DEC8] hover:border-[#1769AA]/40 rounded-lg transition-colors whitespace-nowrap"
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
                          className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                            isActive
                              ? 'bg-[#1769AA] border-[#1769AA] text-white'
                              : 'bg-[#FFFDF8] border-[#E6DEC8] text-[#334155] hover:border-[#1769AA]/45'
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
                          subtitle: lesson.summary || `${lesson.vocabItems.length} từ`,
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
                    classroomTasks={classroomTasks}
                    isPrimaryClass={classroomTabs[0]?.id === activeClassInfo.id}
                    onOpenAppUrl={onOpenAppUrl}
                  />
                )}
              </div>
            )}

            {user && generalAssignments.length > 0 && (
              <section id="general-assignments" className="space-y-3 pt-2">
                <h3 className="font-display text-lg font-bold text-[#182945]">Bài tập mở chung</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {generalAssignments.map((assignment) => {
                    const total = assignment.items.length;
                    const mastered = assignment.items.filter((item) => masteryMap[item.id]).length;
                    const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
                    const isCompleted = total > 0 && mastered === total;

                    return (
                      <article
                        key={assignment.id}
                        className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <p className="text-[11px] font-semibold text-[#64748B]">
                            {MODE_LABELS[assignment.recommendedMode]} · {total} từ
                            {assignment.dueDate ? ` · Hạn ${assignment.dueDate}` : ''}
                          </p>
                          <h4 className="font-display text-base font-bold text-[#182945] leading-snug">
                            {assignment.title}
                          </h4>
                        </div>
                        <div className="space-y-2.5">
                          <div className="h-1.5 w-full bg-[#EFE8D8] rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                isCompleted ? 'bg-[#158D64]' : 'bg-[#1769AA]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenAssignment(assignment)}
                            className="w-full px-4 py-2 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap"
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

        {/* TAB 3: PHÒNG NGỮ PHÁP (GỌN NHẸ, KHÔNG CHỮ DÀI) */}
        {activeTab === 'grammar' && (
          <section id="grammar-lab" className="space-y-5 atelier-card-enter">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#182945]">
                  Ngữ pháp Cambridge Flyers
                </h2>
                <p className="text-xs font-semibold text-[#158D64] mt-0.5 tabular-nums">
                  Đã xong {grammarDoneCount}/{availableGrammarTopics.length} chủ điểm
                </p>
              </div>

              {onOpenGrammar && availableGrammarTopics.length > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenGrammar(availableGrammarTopics[0].id, activeClassInfo?.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#158D64] hover:bg-[#0F7652] rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Mở Phòng Ngữ pháp</span>
                </button>
              )}
            </div>

            {onOpenGrammar && availableGrammarTopics.length > 0 && (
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
                      className={`rounded-2xl border p-4 flex flex-col justify-between gap-4 transition-all duration-150 hover:-translate-y-0.5 ${
                        isDone
                          ? 'bg-[#F4FBF7] border-[#158D64]/35'
                          : 'bg-[#FFFDF8] border-[#E6DEC8] hover:border-[#1769AA]/45'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                          <span className="text-[#1769AA] truncate">{topic.unitTag}</span>
                          <span className={isDone ? 'text-[#158D64]' : 'text-[#64748B] tabular-nums'}>
                            {isDone ? 'Đã xong' : `${bestCorrect}/${topic.exercises.length} câu`}
                          </span>
                        </div>
                        <h3 className="font-display text-base font-bold text-[#182945] leading-snug">
                          {topic.viTitle}
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenGrammar(topic.id, activeClassInfo?.id)}
                        className={`w-full px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                          isDone
                            ? 'bg-[#FFFDF8] border border-[#158D64]/35 text-[#0F694A] hover:bg-[#E7F7EF]'
                            : 'bg-[#1769AA] hover:bg-[#12558B] text-white'
                        }`}
                      >
                        {isDone ? 'Ôn lại' : `Luyện ngay (+${topic.xpReward} XP)`}
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 4: TRÒ CHƠI & BỘ TỪ VỰNG */}
        {activeTab === 'games' && (
          <div className="space-y-8 atelier-card-enter">
            {continueDeck && (
              <section aria-label="Chơi nhanh với từ vựng" className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                {spotlightWord && (
                  <div className="lg:col-span-5 bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl p-5 flex flex-col justify-between gap-3.5 shadow-xs">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-[#D97706] tabular-nums">
                        Thẻ nhanh · {(spotlightIndex % spotlightPool.length) + 1}/{spotlightPool.length}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => speakEnglish(spotlightWord.en)}
                          aria-label={`Nghe phát âm ${spotlightWord.en}`}
                          className="p-2 text-[#1769AA] bg-[#E8F3FC] hover:bg-[#D7ECFB] rounded-xl transition-colors"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={handleNextSpotlight}
                          aria-label="Đổi từ khác"
                          className="group inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#334155] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap"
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
                      className="atelier-flip-scene w-full text-left focus-visible:outline-none rounded-2xl"
                    >
                      <div
                        className={`atelier-flip-card grid w-full min-h-[144px] ${
                          spotlightFlipped ? 'is-flipped' : ''
                        }`}
                      >
                        <div className="atelier-flip-face col-start-1 row-start-1 rounded-2xl p-4 border bg-[#FBF8F1] border-[#E6DEC8] hover:border-[#D97706]/55 transition-colors flex flex-col justify-between min-h-[144px]">
                          <div className="flex items-center gap-3.5">
                            {spotlightWord.image ? (
                              <img
                                src={spotlightWord.image}
                                alt={spotlightWord.en}
                                referrerPolicy="no-referrer"
                                className="w-16 h-16 rounded-xl object-cover border border-[#E6DEC8] bg-white shrink-0"
                              />
                            ) : (
                              <div className="w-14 h-14 rounded-xl bg-[#FFFDF8] border border-[#E6DEC8] flex items-center justify-center shrink-0">
                                <BookOpen className="w-6 h-6 text-[#1769AA]" />
                              </div>
                            )}

                            <div className="min-w-0 flex-1">
                              <p className="font-display text-2xl font-extrabold text-[#182945] tracking-tight break-words">
                                {spotlightWord.en}
                              </p>
                              <p className="text-xs text-[#64748B] font-mono">
                                {spotlightWord.pos ? `(${spotlightWord.pos}) ` : ''}
                                {spotlightWord.ipa || ''}
                              </p>
                            </div>
                          </div>

                          <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1769AA]">
                            <RotateCw className="w-3.5 h-3.5" />
                            <span>Chạm xem nghĩa</span>
                          </p>
                        </div>

                        <div className="atelier-flip-face atelier-flip-back col-start-1 row-start-1 rounded-2xl p-4 border bg-[#EEF6FD] border-[#1769AA]/40 flex flex-col justify-between min-h-[144px]">
                          <div className="min-w-0 space-y-1">
                            <p className="font-display text-xl font-bold text-[#1769AA] break-words">
                              {spotlightWord.vi}
                            </p>
                            {spotlightWord.example && (
                              <p className="text-xs text-[#334155] line-clamp-2">
                                {spotlightWord.example}
                              </p>
                            )}
                          </div>
                          <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1769AA]">
                            <RotateCw className="w-3.5 h-3.5" />
                            <span>Quay lại</span>
                          </p>
                        </div>
                      </div>
                    </button>
                  </div>
                )}

                <div
                  className={`${
                    spotlightWord ? 'lg:col-span-7' : 'lg:col-span-12'
                  } bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl p-5 flex flex-col justify-between gap-4 shadow-xs`}
                >
                  <div className="flex items-center gap-3.5">
                    <img
                      src={vocabExplorerImg}
                      alt="Khám phá từ vựng Flyers"
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-2xl object-cover border border-[#E6DEC8] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#1769AA] truncate">
                        {continueDeck.title}
                      </p>
                      <h3 className="font-display text-lg font-bold text-[#182945]">
                        Chọn chế độ chơi ngay
                      </h3>
                      <p className="text-xs text-[#64748B] tabular-nums">
                        {stats.totalMastered}/{stats.totalWords} từ đã thuộc
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenDeck(continueDeck, 'typing')}
                      className="group text-left p-3.5 rounded-2xl bg-[#E8F3FC] hover:bg-[#D8ECFB] border border-[#1769AA]/20 transition-all duration-200 hover:-translate-y-0.5 flex flex-col gap-2.5"
                    >
                      <span className="w-9 h-9 rounded-xl bg-[#FFFDF8] text-[#1769AA] flex items-center justify-center">
                        <Keyboard className="w-5 h-5" />
                      </span>
                      <span className="font-display text-sm font-bold text-[#0E4C80]">Gõ từ nhanh</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenDeck(continueDeck, 'dictation')}
                      className="group text-left p-3.5 rounded-2xl bg-[#FDECF0] hover:bg-[#FADBE3] border border-[#D44D68]/20 transition-all duration-200 hover:-translate-y-0.5 flex flex-col gap-2.5"
                    >
                      <span className="w-9 h-9 rounded-xl bg-[#FFFDF8] text-[#D44D68] flex items-center justify-center">
                        <Headphones className="w-5 h-5" />
                      </span>
                      <span className="font-display text-sm font-bold text-[#9F1D3B]">
                        Nghe viết
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenDeck(continueDeck, 'flashcards')}
                      className="group text-left p-3.5 rounded-2xl bg-[#E7F7EF] hover:bg-[#D5F2E3] border border-[#158D64]/20 transition-all duration-200 hover:-translate-y-0.5 flex flex-col gap-2.5"
                    >
                      <span className="w-9 h-9 rounded-xl bg-[#FFFDF8] text-[#158D64] flex items-center justify-center">
                        <Layers className="w-5 h-5" />
                      </span>
                      <span className="font-display text-sm font-bold text-[#0F694A]">Lật thẻ</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenDeck(continueDeck, 'game')}
                      className="group text-left p-3.5 rounded-2xl bg-[#FEF3DE] hover:bg-[#FDE8C3] border border-[#D97706]/25 transition-all duration-200 hover:-translate-y-0.5 flex flex-col gap-2.5"
                    >
                      <span className="w-9 h-9 rounded-xl bg-[#FFFDF8] text-[#D97706] flex items-center justify-center">
                        <Gamepad2 className="w-5 h-5" />
                      </span>
                      <span className="font-display text-sm font-bold text-[#9A4B04]">Mini Game</span>
                    </button>
                  </div>
                </div>
              </section>
            )}

            <section id="deck-library" className="space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#182945]">Kho bộ từ</h2>
                  <p className="text-xs text-[#64748B] tabular-nums">
                    {filteredDecks.length} / {allDecks.length} bộ từ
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
                      className="w-full sm:w-52 pl-9 pr-3 py-2 text-sm bg-[#FFFDF8] border border-[#D8CEB8] rounded-xl text-[#182945] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1769AA]"
                    />
                  </div>

                  {customDecks.length > 0 && (
                    <div
                      role="group"
                      aria-label="Lọc loại bộ từ"
                      className="inline-flex items-center gap-1 p-1 bg-[#EFE8D8] rounded-xl shrink-0"
                    >
                      <button
                        type="button"
                        onClick={() => setFilter('all')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                          filter === 'all'
                            ? 'bg-[#FFFDF8] text-[#182945] shadow-xs'
                            : 'text-[#475569] hover:text-[#182945]'
                        }`}
                      >
                        Tất cả
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilter('builtin')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                          filter === 'builtin'
                            ? 'bg-[#FFFDF8] text-[#182945] shadow-xs'
                            : 'text-[#475569] hover:text-[#182945]'
                        }`}
                      >
                        Mặc định
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilter('custom')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                          filter === 'custom'
                            ? 'bg-[#FFFDF8] text-[#182945] shadow-xs'
                            : 'text-[#475569] hover:text-[#182945]'
                        }`}
                      >
                        Tự tạo ({customDecks.length})
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {filteredDecks.length === 0 ? (
                <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-8 text-center">
                  <BookOpen className="w-8 h-8 text-[#94A3B8] mx-auto" />
                  <h3 className="mt-2 font-display text-base font-bold text-[#182945]">
                    Không tìm thấy bộ từ
                  </h3>
                  {(searchQuery || filter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setFilter('all');
                      }}
                      className="mt-3 px-4 py-2 text-xs font-semibold text-[#182945] bg-[#EFE8D8] hover:bg-[#E4DAC4] rounded-xl transition-colors"
                    >
                      Hiện tất cả
                    </button>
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
                    const deckRingR = 18;
                    const deckRingC = 2 * Math.PI * deckRingR;
                    const deckRingOffset = deckRingC * (1 - pct / 100);

                    return (
                      <article
                        key={deck.id}
                        className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#1769AA]/45"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <p className="text-[11px] font-medium text-[#64748B] tabular-nums">
                              {deck.isCustom ? 'Tự tạo' : 'Flyers'} · {total} từ
                            </p>
                            <h3 className="font-display text-base font-bold text-[#182945] leading-snug">
                              {deck.title}
                            </h3>
                            {previewImages.length > 0 && (
                              <div className="flex items-center gap-1.5 pt-1">
                                {previewImages.map((src, imgIdx) => (
                                  <img
                                    key={`${deck.id}-img-${imgIdx}`}
                                    src={src}
                                    alt=""
                                    aria-hidden="true"
                                    referrerPolicy="no-referrer"
                                    className="w-9 h-9 rounded-lg object-cover border border-[#E6DEC8] bg-white shrink-0"
                                  />
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="relative w-11 h-11 shrink-0">
                            <svg
                              viewBox="0 0 44 44"
                              className="w-full h-full -rotate-90"
                              aria-hidden="true"
                            >
                              <circle
                                cx="22"
                                cy="22"
                                r={deckRingR}
                                fill="none"
                                stroke="#EFE8D8"
                                strokeWidth="4.5"
                              />
                              <circle
                                cx="22"
                                cy="22"
                                r={deckRingR}
                                fill="none"
                                stroke={isCompleted ? '#158D64' : '#1769AA'}
                                strokeWidth="4.5"
                                strokeLinecap="round"
                                strokeDasharray={deckRingC}
                                strokeDashoffset={deckRingOffset}
                                className="transition-[stroke-dashoffset] duration-700 ease-out"
                              />
                            </svg>
                            <span
                              className={`absolute inset-0 flex items-center justify-center font-display text-[11px] font-extrabold tabular-nums ${
                                isCompleted ? 'text-[#158D64]' : 'text-[#182945]'
                              }`}
                            >
                              {pct}%
                            </span>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-[#EAE2CF] flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenDeck(deck, 'typing')}
                            className="flex-1 px-4 py-2 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap"
                          >
                            {isCompleted ? 'Ôn lại' : 'Học ngay'}
                          </button>

                          <button
                            type="button"
                            onClick={() => onOpenDeck(deck, 'game')}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#9A4B04] bg-[#FEF3DE] hover:bg-[#FDE8C3] rounded-xl transition-colors whitespace-nowrap shrink-0"
                          >
                            <Gamepad2 className="w-3.5 h-3.5" />
                            <span>Game</span>
                          </button>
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

      <footer className="border-t border-[#E6DEC8] bg-[#FFFDF8]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#5A6577]">
          <span>Luyện từ vựng Cambridge A2 Flyers · Prepare 3</span>
          {(!user || role === 'teacher') && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="text-[#5A6577] hover:text-[#1769AA] transition-colors font-medium"
            >
              {role === 'teacher' ? 'Giao bài & Quản trị lớp học' : 'Góc Cô giáo (Quản trị)'}
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
