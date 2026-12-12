import { useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  BookOpen,
  Check,
  ExternalLink,
  Gamepad2,
  GraduationCap,
  Headphones,
  KeyRound,
  Keyboard,
  Layers,
  LogOut,
  Plus,
  RefreshCw,
  RotateCw,
  Search,
  Shuffle,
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
  const [filter, setFilter] = useState<DeckFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [spotlightFlipped, setSpotlightFlipped] = useState(false);

  const joinInputRef = useRef<HTMLInputElement>(null);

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
          c.status === 'archived' ? ' · Đã lưu trữ' : ''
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
    let highestScore = 0;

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
      const deckBest = bestScores[deck.id] || 0;
      if (deckBest > highestScore) {
        highestScore = deckBest;
      }
    }

    return {
      totalWords: uniqueWordIds.size,
      totalMastered: uniqueMasteredIds.size,
      completedDecks,
      highestScore,
    };
  }, [allDecks, masteryMap, bestScores]);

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
        document.getElementById('my-classroom')?.scrollIntoView({ behavior: 'smooth' });
        window.setTimeout(() => joinInputRef.current?.focus(), 250);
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

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF8F1] text-[#182945] atelier-paper-dots">
      <header className="sticky top-0 z-30 bg-[#FFFDF8]/95 backdrop-blur-xs border-b border-[#E6DEC8]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="whitespace-nowrap shrink-0"
          >
            <BrandLogo size="sm" />
          </a>

          <nav
            aria-label="Điều hướng học sinh"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]"
          >
            <a
              href="#companion-hub"
              className="text-[#1769AA] font-semibold whitespace-nowrap shrink-0"
            >
              Bạn đồng hành
            </a>
            <a
              href="#my-classroom"
              className="hover:text-[#182945] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Lộ trình lớp
            </a>
            <a
              href="#grammar-lab"
              className="hover:text-[#182945] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Ngữ pháp
            </a>
            <a
              href="#quick-warmup"
              className="hover:text-[#182945] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Khởi động nhanh
            </a>
            <a
              href="#deck-library"
              className="hover:text-[#182945] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Kho bộ từ
            </a>
            {(!user || role === 'teacher') && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="hover:text-[#182945] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                {role === 'teacher' ? 'Giao bài & Quản trị' : 'Góc Cô giáo'}
              </button>
            )}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {!authReady ? (
              <div aria-hidden="true" className="h-9 w-32 rounded-xl bg-[#EFE8D8]" />
            ) : user ? (
              <div className="flex items-center gap-2.5">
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
                <span className="hidden sm:inline text-sm font-semibold text-[#182945] truncate max-w-[140px]">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  disabled={authLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-semibold text-[#182945] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đăng xuất</span>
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
      </header>

      <main
        id="top"
        className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-9 space-y-9 sm:space-y-11"
      >
        {pendingInvite && (
          <section
            aria-label="Lời mời tham gia lớp học"
            className="bg-[#FFFDF8] border border-[#1769AA]/40 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
          >
            <div>
              <p className="text-xs font-semibold text-[#1769AA]">
                Lời mời vào lớp học · Mã {pendingInvite.joinCode}
              </p>
              <h2 className="mt-1 font-display text-xl font-bold text-[#182945]">
                {pendingInvite.className}
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm text-[#475569]">
                {pendingInvite.gradeLevel ? `${pendingInvite.gradeLevel} · ` : ''}
                {pendingInvite.teacherName}
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => void onConfirmPendingInvite()}
                disabled={joinBusy}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <GraduationCap className="w-4 h-4" />
                <span>{joinBusy ? 'Đang tham gia...' : 'Tham gia lớp học ngay'}</span>
              </button>
              <button
                type="button"
                onClick={onDismissPendingInvite}
                disabled={joinBusy}
                className="px-4 py-2.5 text-xs sm:text-sm font-medium text-[#475569] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                Để sau
              </button>
            </div>
          </section>
        )}

        {!user && authReady && routeJoinCode && (
          <section className="bg-[#FFFDF8] border border-[#1769AA]/40 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#1769AA]">
                Đường dẫn mời vào lớp · Mã {routeJoinCode}
              </p>
              <p className="mt-1 font-display text-base font-bold text-[#182945]">
                Đăng nhập Google để xác nhận tham gia lớp học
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

        <div className="relative">
          {/* Subtle storybook ambient floating sparkles */}
          <svg
            viewBox="0 0 1200 120"
            aria-hidden="true"
            className="pointer-events-none hidden lg:block absolute -top-7 inset-x-0 w-full h-16 opacity-65"
          >
            <path
              d="m70 28 2 4.5 4.8.7-3.5 3.3.8 4.8-4.1-2.2-4.1 2.2.8-4.8-3.5-3.3 4.8-.7L70 28Z"
              fill="#F59E0B"
              className="origin-[70px_35px] atelier-twinkle"
            />
            <circle cx="1095" cy="22" r="4" fill="#1769AA" className="atelier-float" />
            <circle cx="1130" cy="40" r="2.8" fill="#158D64" className="atelier-twinkle-delayed" />
            <path
              d="M570 18c8-7 20-7 28 0h-28Z"
              fill="#E8F3FC"
              className="atelier-float-delayed"
            />
          </svg>

          <CompanionHabitatSection
            companion={companion}
            guidance={guidance}
            activeClassName={activeClassInfo?.name}
            role={role}
            authLoading={authLoading}
            syncing={syncing}
            onUpdateCompanionProfile={onUpdateCompanionProfile}
            onPrimaryAction={handlePrimaryGuidanceAction}
            onOpenAdmin={onOpenAdmin}
          />
        </div>

        <section id="my-classroom" className="space-y-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#1769AA]">
                {role === 'teacher' ? 'Góc giảng dạy trực tuyến' : 'Bản đồ nhiệm vụ theo lớp'}
              </p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#182945]">
                {role === 'teacher' ? 'Không gian lớp học đang dạy' : 'Lộ trình lớp học của em'}
              </h2>
              <p className="text-xs sm:text-sm text-[#475569] mt-1">
                Hoàn thành trọn vẹn bài giảng trên lớp, luyện từ vựng mỗi ngày và bài kiểm tra chấm tự động.
              </p>
            </div>

            {role === 'teacher' ? (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors self-start md:self-auto whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Quản lý lớp, bài học &amp; Worksheet</span>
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
                    placeholder="Nhập mã lớp (VD: FLY-Q3VQ)"
                    aria-label="Nhập mã tham gia lớp học"
                    className="w-56 sm:w-64 px-3.5 py-2.5 text-xs font-mono bg-[#FFFDF8] border border-[#D8CEB8] rounded-xl focus:border-[#1769AA] outline-none"
                  />
                  <button
                    type="submit"
                    disabled={joinBusy || !joinCodeInput.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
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
                    title="Tự động nhận lớp và bài tập từ tài khoản học tập Google"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#1769AA] bg-[#E8F3FC] hover:bg-[#D7ECFB] rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${classroomSyncBusy ? 'animate-spin' : ''}`}
                    />
                    <span>{classroomSyncBusy ? 'Đang đồng bộ...' : 'Đồng bộ bài tự động'}</span>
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
            <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl px-5 py-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-[#E8F3FC] text-[#1769AA] flex items-center justify-center shrink-0">
                  <GraduationCap className="w-5 h-5" />
                </span>
                <div>
                  <p className="font-display text-base font-bold text-[#182945]">
                    Chưa đăng nhập tài khoản học viên
                  </p>
                  <p className="mt-0.5 text-xs sm:text-sm text-[#475569]">
                    Dùng nút đăng nhập ở góc trên hoặc khung bạn đồng hành để nhập mã lớp và tích lũy XP cho {companion.companionName}.
                  </p>
                </div>
              </div>
              <a
                href="#quick-warmup"
                className="inline-flex items-center justify-center px-3.5 py-2 text-xs font-semibold text-[#1769AA] bg-[#E8F3FC] hover:bg-[#D7ECFB] rounded-xl transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                Luyện từ tự do ngay
              </a>
            </div>
          ) : classroomTabs.length === 0 ? (
            <div className="space-y-4">
              <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-8 text-center">
                <GraduationCap className="w-9 h-9 text-[#1769AA] mx-auto" />
                <h3 className="mt-3 font-display text-lg font-bold text-[#182945]">
                  {role === 'teacher'
                    ? 'Cô giáo chưa tạo lớp học nào'
                    : 'Em chưa tham gia lớp học nào'}
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-[#475569] max-w-md mx-auto leading-relaxed">
                  {role === 'teacher'
                    ? 'Hãy mở Góc Cô giáo để tạo lớp học đầu tiên, thêm học sinh và bắt đầu soạn bài.'
                    : 'Hãy nhập mã lớp cô giáo gửi (ví dụ FLY-Q3VQ) ở ô phía trên để mở bài học và Worksheet.'}
                </p>
                {pausedMemberships.length > 0 && role === 'student' && (
                  <p className="mt-3 text-xs text-amber-700 font-medium">
                    Lớp đang tạm nghỉ: {pausedMemberships.map((m) => m.className).join(', ')} — Hãy liên hệ cô giáo để mở lại quyền học.
                  </p>
                )}
                {role === 'teacher' && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="mt-4 inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tạo lớp học đầu tiên</span>
                  </button>
                )}
              </div>

              {role !== 'teacher' && classroomTasks.length > 0 && (
                <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-5 sm:p-6 space-y-4">
                  <div>
                    <h3 className="font-display text-base sm:text-lg font-bold text-[#182945]">
                      Nhiệm vụ học tập đang chờ
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Các bài tập được đồng bộ tự động vào lộ trình học của em.
                    </p>
                  </div>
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
                              : 'bg-[#FBF8F1] border-[#E6DEC8]'
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <p className="text-[11px] font-semibold text-[#1769AA] truncate">
                              {task.courseName}
                            </p>
                            <h4 className="text-sm font-bold text-[#182945] line-clamp-2">
                              {task.title}
                            </h4>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#475569] pt-0.5">
                              {task.dueDateLabel && (
                                <span className="font-medium text-amber-800">
                                  Hạn: {task.dueDateLabel}
                                </span>
                              )}
                              {task.assignedGrade !== undefined && (
                                <span className="font-semibold text-emerald-700">
                                  · {task.assignedGrade}
                                  {task.maxPoints ? `/${task.maxPoints}` : ''}đ
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="pt-1 flex items-center justify-between gap-2">
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                                isDone
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-900'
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
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {classroomTabs.length > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                  {classroomTabs.map((cls) => {
                    const isActive = cls.id === selectedClassId;
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => onSelectClassId(cls.id)}
                        className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                          isActive
                            ? 'bg-[#1769AA] border-[#1769AA] text-white'
                            : 'bg-[#FFFDF8] border-[#E6DEC8] text-[#334155] hover:border-[#1769AA]/45 hover:text-[#182945]'
                        }`}
                      >
                        {cls.name}
                      </button>
                    );
                  })}
                </div>
              )}

              {pausedMemberships.length > 0 && role === 'student' && (
                <p className="text-xs text-amber-700">
                  Lưu ý: Quyền truy cập đang tạm nghỉ ở lớp{' '}
                  {pausedMemberships.map((m) => m.className).join(', ')}.
                </p>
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
                          lesson.summary || `Từ vựng bài học · ${lesson.vocabItems.length} từ`,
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
        </section>

        {onOpenGrammar && availableGrammarTopics.length > 0 && (
          <section id="grammar-lab" className="space-y-5">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#158D64]">
                  Công thức, thử đổi câu &amp; tích điểm XP theo từng chủ điểm
                </p>
                <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#182945]">
                  Phòng Luyện Ngữ pháp Cambridge Flyers
                </h2>
                <p className="text-xs sm:text-sm text-[#475569] mt-1">
                  Học chắc các thì, động từ V2, giới từ và cấu trúc câu quan trọng để tự tin làm bài viết và giao tiếp.
                </p>
              </div>

              <div className="flex items-center gap-3 self-start md:self-auto shrink-0">
                <span className="text-xs font-semibold text-[#158D64] bg-[#E7F7EF] border border-[#158D64]/25 px-3 py-2 rounded-xl tabular-nums whitespace-nowrap">
                  Đã thông thạo{' '}
                  {
                    availableGrammarTopics.filter(
                      (topic) =>
                        Boolean(grammarProgress[topic.id]?.completed) ||
                        companion.rewardedTaskIds.includes(`gram-${topic.id}`)
                    ).length
                  }
                  /{availableGrammarTopics.length}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenGrammar(availableGrammarTopics[0].id, activeClassInfo?.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#158D64] hover:bg-[#0F7652] rounded-xl transition-colors whitespace-nowrap"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Mở Phòng Ngữ pháp</span>
                </button>
              </div>
            </div>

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
                    className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all duration-150 hover:-translate-y-0.5 ${
                      isDone
                        ? 'bg-[#F4FBF7] border-[#158D64]/35'
                        : 'bg-[#FFFDF8] border-[#E6DEC8] hover:border-[#1769AA]/45'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                        <span className="text-[#1769AA] truncate">{topic.unitTag}</span>
                        {isDone ? (
                          <span className="text-[#158D64] shrink-0">Đã xong</span>
                        ) : (
                          <span className="text-[#64748B] tabular-nums shrink-0">
                            {bestCorrect}/{topic.exercises.length} câu
                          </span>
                        )}
                      </div>
                      <h3 className="font-display text-base font-bold text-[#182945] leading-snug">
                        {topic.viTitle}
                      </h3>
                      <p className="text-xs text-[#475569] line-clamp-2 leading-relaxed">
                        {topic.summary}
                      </p>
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
                      {isDone ? 'Ôn lại chủ điểm' : `Học & Luyện (+${topic.xpReward} XP)`}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {user && generalAssignments.length > 0 && (
          <section id="general-assignments" className="space-y-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#182945]">
                Bài tập mở chung
              </h2>
              <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
                Các bài luyện từ vựng cô giáo mở cho tất cả học sinh.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {generalAssignments.map((assignment) => {
                const total = assignment.items.length;
                const mastered = assignment.items.filter((item) => masteryMap[item.id]).length;
                const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
                const best = bestScores[assignment.id] || 0;
                const isCompleted = total > 0 && mastered === total;

                return (
                  <article
                    key={assignment.id}
                    className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-5 flex flex-col justify-between transition-[transform,border-color] duration-150 hover:-translate-y-0.5 hover:border-[#1769AA]/45"
                  >
                    <div>
                      <p className="text-xs font-medium text-[#64748B]">
                        {assignment.teacherName} · {MODE_LABELS[assignment.recommendedMode]}
                        {assignment.dueDate ? ` · Hạn ${assignment.dueDate}` : ''}
                      </p>
                      <h3 className="mt-1.5 font-display text-base font-bold text-[#182945] leading-snug">
                        {assignment.title}
                      </h3>
                      <p className="mt-1.5 text-sm text-[#475569] line-clamp-2 leading-relaxed">
                        {assignment.subtitle}
                      </p>
                    </div>

                    <div className="mt-5">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#64748B] tabular-nums">
                        <span className="truncate">
                          {total} từ · Thuộc {mastered}/{total} · Cao nhất {best}
                        </span>
                        <span
                          className={`shrink-0 font-semibold ${
                            isCompleted ? 'text-[#158D64]' : 'text-[#182945]'
                          }`}
                        >
                          {isCompleted ? 'Hoàn thành' : `${pct}%`}
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full bg-[#EFE8D8] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-[width] duration-200 ${
                            isCompleted ? 'bg-[#158D64]' : 'bg-[#1769AA]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenAssignment(assignment)}
                        className="w-full mt-4 px-4 py-2.5 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap"
                      >
                        {isCompleted ? 'Ôn lại bài tập' : 'Làm bài ngay (+30 XP)'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        <section id="quick-warmup" className="space-y-5">
          <div>
            <p className="text-xs font-semibold text-[#D97706]">
              Khởi động 3 phút · Tích sao cho {companion.companionName}
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#182945]">
              Khởi động nhanh &amp; Mini Game
            </h2>
          </div>

          {continueDeck && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {spotlightWord && (
                <div className="lg:col-span-5 bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-xs">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#D97706]">
                        Thẻ từ khởi động
                      </p>
                      <p className="text-xs text-[#64748B] tabular-nums mt-0.5">
                        Thẻ {(spotlightIndex % spotlightPool.length) + 1} / {spotlightPool.length}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => speakEnglish(spotlightWord.en)}
                        aria-label={`Nghe phát âm ${spotlightWord.en}`}
                        className="p-2.5 text-[#1769AA] bg-[#E8F3FC] hover:bg-[#D7ECFB] rounded-xl transition-colors"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNextSpotlight}
                        aria-label="Đổi từ khác"
                        className="group inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-[#334155] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap"
                      >
                        <Shuffle className="w-3.5 h-3.5 transition-transform duration-300 group-hover:rotate-180" />
                        <span>Từ khác</span>
                      </button>
                    </div>
                  </div>

                  {/* Interactive 3D Flip Spotlight Flashcard */}
                  <button
                    type="button"
                    onClick={handleFlipSpotlight}
                    aria-pressed={spotlightFlipped}
                    className="atelier-flip-scene w-full text-left focus-visible:outline-none rounded-2xl"
                  >
                    <div
                      className={`atelier-flip-card grid w-full min-h-[164px] ${
                        spotlightFlipped ? 'is-flipped' : ''
                      }`}
                    >
                      {/* Front Face: English + IPA */}
                      <div className="atelier-flip-face col-start-1 row-start-1 rounded-2xl p-4 sm:p-5 border bg-[#FBF8F1] border-[#E6DEC8] hover:border-[#D97706]/55 transition-colors flex flex-col justify-between min-h-[164px]">
                        <div className="flex items-center gap-4">
                          {spotlightWord.image ? (
                            <img
                              src={spotlightWord.image}
                              alt={spotlightWord.en}
                              referrerPolicy="no-referrer"
                              className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover border border-[#E6DEC8] bg-white shrink-0"
                            />
                          ) : (
                            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#FFFDF8] border border-[#E6DEC8] flex items-center justify-center shrink-0">
                              <BookOpen className="w-7 h-7 text-[#1769AA]" />
                            </div>
                          )}

                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#182945] tracking-tight break-words">
                              {spotlightWord.en}
                            </p>
                            <p className="text-xs text-[#64748B] font-mono">
                              {spotlightWord.pos ? `(${spotlightWord.pos}) ` : ''}
                              {spotlightWord.ipa || ''}
                            </p>
                          </div>
                        </div>

                        <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1769AA]">
                          <RotateCw className="w-3.5 h-3.5" />
                          <span>Chạm để lật thẻ xem nghĩa</span>
                        </p>
                      </div>

                      {/* Back Face: Vietnamese Meaning + Example */}
                      <div className="atelier-flip-face atelier-flip-back col-start-1 row-start-1 rounded-2xl p-4 sm:p-5 border bg-[#EEF6FD] border-[#1769AA]/40 flex flex-col justify-between min-h-[164px]">
                        <div className="flex items-center gap-4">
                          {spotlightWord.image ? (
                            <img
                              src={spotlightWord.image}
                              alt={spotlightWord.en}
                              referrerPolicy="no-referrer"
                              className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover border border-[#1769AA]/25 bg-white shrink-0"
                            />
                          ) : (
                            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#FFFDF8] border border-[#1769AA]/25 flex items-center justify-center shrink-0">
                              <BookOpen className="w-7 h-7 text-[#1769AA]" />
                            </div>
                          )}

                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="font-display text-xl sm:text-2xl font-bold text-[#1769AA] break-words">
                              {spotlightWord.vi}
                            </p>
                            {spotlightWord.example && (
                              <p className="text-xs sm:text-sm text-[#334155] leading-relaxed line-clamp-2">
                                {spotlightWord.example}
                              </p>
                            )}
                          </div>
                        </div>

                        <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1769AA]">
                          <RotateCw className="w-3.5 h-3.5" />
                          <span>Bấm xem lại tiếng Anh</span>
                        </p>
                      </div>
                    </div>
                  </button>
                </div>
              )}

              <div
                className={`${
                  spotlightWord ? 'lg:col-span-7' : 'lg:col-span-12'
                } bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5 shadow-xs`}
              >
                <div className="flex items-center gap-4">
                  <img
                    src={vocabExplorerImg}
                    alt="Khám phá từ vựng Flyers"
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-2xl object-cover border border-[#E6DEC8] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#1769AA] truncate">
                      Bộ từ gợi ý · {continueDeck.title}
                    </p>
                    <h3 className="mt-0.5 font-display text-xl font-bold text-[#182945]">
                      Chọn kiểu chơi &amp; luyện nhanh
                    </h3>
                    <p className="mt-0.5 text-xs text-[#64748B] tabular-nums">
                      Đã thuộc {stats.totalMastered}/{stats.totalWords} từ · {stats.completedDecks}/
                      {allDecks.length} bộ xong
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenDeck(continueDeck, 'typing')}
                    className="group text-left p-4 rounded-2xl bg-[#E8F3FC] hover:bg-[#D8ECFB] border border-[#1769AA]/20 transition-all duration-200 hover:-translate-y-1 active:scale-[0.98] flex flex-col justify-between gap-3"
                  >
                    <span className="w-9 h-9 rounded-xl bg-[#FFFDF8] text-[#1769AA] flex items-center justify-center shadow-xs transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6">
                      <Keyboard className="w-5 h-5" />
                    </span>
                    <div>
                      <span className="block font-display text-sm font-bold text-[#0E4C80]">
                        Gõ từ tốc độ
                      </span>
                      <span className="block text-[11px] text-[#1D5B91] leading-snug mt-0.5">
                        Nhớ mặt chữ chuẩn
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenDeck(continueDeck, 'dictation')}
                    className="group text-left p-4 rounded-2xl bg-[#FDECF0] hover:bg-[#FADBE3] border border-[#D44D68]/20 transition-all duration-200 hover:-translate-y-1 active:scale-[0.98] flex flex-col justify-between gap-3"
                  >
                    <span className="w-9 h-9 rounded-xl bg-[#FFFDF8] text-[#D44D68] flex items-center justify-center shadow-xs transition-transform duration-200 group-hover:scale-110 group-hover:rotate-6">
                      <Headphones className="w-5 h-5" />
                    </span>
                    <div>
                      <span className="block font-display text-sm font-bold text-[#9F1D3B]">
                        Nghe chính tả
                      </span>
                      <span className="block text-[11px] text-[#9F1D3B]/85 leading-snug mt-0.5">
                        Luyện tai nghe Anh
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenDeck(continueDeck, 'flashcards')}
                    className="group text-left p-4 rounded-2xl bg-[#E7F7EF] hover:bg-[#D5F2E3] border border-[#158D64]/20 transition-all duration-200 hover:-translate-y-1 active:scale-[0.98] flex flex-col justify-between gap-3"
                  >
                    <span className="w-9 h-9 rounded-xl bg-[#FFFDF8] text-[#158D64] flex items-center justify-center shadow-xs transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6">
                      <Layers className="w-5 h-5" />
                    </span>
                    <div>
                      <span className="block font-display text-sm font-bold text-[#0F694A]">
                        Thẻ ghi nhớ
                      </span>
                      <span className="block text-[11px] text-[#0F694A]/85 leading-snug mt-0.5">
                        Lật thẻ nhớ nhanh
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenDeck(continueDeck, 'game')}
                    className="group text-left p-4 rounded-2xl bg-[#FEF3DE] hover:bg-[#FDE8C3] border border-[#D97706]/25 transition-all duration-200 hover:-translate-y-1 active:scale-[0.98] flex flex-col justify-between gap-3"
                  >
                    <span className="w-9 h-9 rounded-xl bg-[#FFFDF8] text-[#D97706] flex items-center justify-center shadow-xs transition-transform duration-200 group-hover:scale-110 group-hover:rotate-6">
                      <Gamepad2 className="w-5 h-5" />
                    </span>
                    <div>
                      <span className="block font-display text-sm font-bold text-[#9A4B04]">
                        Mini Game
                      </span>
                      <span className="block text-[11px] text-[#9A4B04]/85 leading-snug mt-0.5">
                        Ghép cặp &amp; săn điểm
                      </span>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        <section id="deck-library" className="space-y-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#1769AA]">
                Kệ sách từ vựng Cambridge A2 Flyers
              </p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#182945]">
                Kho bộ từ tự luyện
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] mt-0.5 tabular-nums">
                Hiển thị {filteredDecks.length} / {allDecks.length} bộ từ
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
                  className="w-full sm:w-56 pl-9 pr-3 py-2 text-sm bg-[#FFFDF8] border border-[#D8CEB8] rounded-xl text-[#182945] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1769AA]"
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
                    Bộ mặc định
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
                    Bộ tự tạo ({customDecks.length})
                  </button>
                </div>
              )}
            </div>
          </div>

          {filteredDecks.length === 0 ? (
            <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-8 text-center">
              <BookOpen className="w-8 h-8 text-[#94A3B8] mx-auto" />
              <h3 className="mt-3 font-display text-base font-bold text-[#182945]">
                Chưa có bộ từ phù hợp
              </h3>
              <p className="mt-1 text-sm text-[#475569]">
                Thử xóa từ khóa tìm kiếm hoặc chọn bộ lọc khác.
              </p>
              {(searchQuery || filter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilter('all');
                  }}
                  className="mt-4 px-4 py-2 text-xs font-semibold text-[#182945] bg-[#EFE8D8] hover:bg-[#E4DAC4] rounded-xl transition-colors"
                >
                  Hiện tất cả bộ từ
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredDecks.map((deck) => {
                const total = deck.items.length;
                const mastered = deck.items.filter((item) => masteryMap[item.id]).length;
                const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
                const best = bestScores[deck.id] || 0;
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
                    className="group bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-5 flex flex-col justify-between transition-all duration-200 hover:-translate-y-1 hover:border-[#1769AA]/45 hover:shadow-xs"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#64748B] tabular-nums">
                            {deck.isCustom ? 'Bộ tự tạo' : 'Cambridge Flyers'} · {total} từ
                          </p>
                          <h3 className="mt-1 font-display text-base font-bold text-[#182945] leading-snug">
                            {deck.title}
                          </h3>
                        </div>

                        <div className="relative w-12 h-12 shrink-0">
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

                      {previewImages.length > 0 && (
                        <div className="flex items-center gap-2">
                          {previewImages.map((src, imgIdx) => (
                            <img
                              key={`${deck.id}-img-${imgIdx}`}
                              src={src}
                              alt=""
                              aria-hidden="true"
                              referrerPolicy="no-referrer"
                              className="w-11 h-11 rounded-xl object-cover border border-[#E6DEC8] bg-white shrink-0"
                            />
                          ))}
                          <span className="text-[11px] text-[#64748B]">
                            Có tranh minh họa từ vựng
                          </span>
                        </div>
                      )}

                      <p className="text-sm text-[#475569] line-clamp-2 leading-relaxed">
                        {deck.subtitle}
                      </p>
                    </div>

                    <div className="mt-5">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#64748B] tabular-nums">
                        <span className="truncate">
                          Đã thuộc {mastered}/{total} · Kỷ lục {best}
                        </span>
                        {isCompleted && (
                          <span className="shrink-0 font-semibold text-[#158D64]">
                            Hoàn thành
                          </span>
                        )}
                      </div>

                      <div className="mt-4 pt-3.5 border-t border-[#EAE2CF] flex items-center justify-between gap-2.5">
                        <button
                          type="button"
                          onClick={() => onOpenDeck(deck, 'typing')}
                          className="flex-1 px-4 py-2.5 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap"
                        >
                          {isCompleted ? 'Ôn lại bộ từ' : 'Vào học ngay'}
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenDeck(deck, 'game')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#9A4B04] bg-[#FEF3DE] hover:bg-[#FDE8C3] rounded-xl transition-colors whitespace-nowrap shrink-0"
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
