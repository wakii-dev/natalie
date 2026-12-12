import { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  FileText,
  Gamepad2,
  GraduationCap,
  KeyRound,
  LogIn,
  LogOut,
  Plus,
  RotateCw,
  Search,
  Shuffle,
  Volume2,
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
  TeacherAssignment,
  UserRole,
} from '../utils/firestoreSync';
import { PracticeMode } from './Header';
import { ArtisticImageFrame } from './ArtisticImageFrame';
import heroAtelierImg from '../assets/images/hero_student_atelier_1797048595404.jpg';
import lessonCoverImg from '../assets/images/lesson_storybook_cover_1797048596344.jpg';
import worksheetQuestImg from '../assets/images/worksheet_quest_art_1797048598652.jpg';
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
  onOpenAdmin: () => void;
}

type DeckFilter = 'all' | 'builtin' | 'custom';

const MODE_LABELS: Record<AssignmentMode, string> = {
  typing: 'Gõ từ',
  dictation: 'Nghe chính tả',
  choice: 'Trắc nghiệm',
  flashcards: 'Thẻ ghi nhớ',
};

const LESSON_RIBBON_COLORS = [
  'bg-[#1D6FB8]',
  'bg-[#E08A1E]',
  'bg-[#158D64]',
  'bg-[#D44D68]',
];

function getInitials(name: string | null | undefined, email: string | null | undefined): string {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function DeckCornerSketch({ index }: { index: number }) {
  const variant = index % 4;
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      className="w-12 h-12 text-[#D8CEB8] shrink-0 pointer-events-none select-none"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {variant === 0 && (
        <>
          <path d="M12 30 32 14l20 16" />
          <path d="M18 27v21h28V27" />
          <rect x="27" y="34" width="10" height="14" rx="1.5" />
          <circle cx="48" cy="16" r="4" />
        </>
      )}
      {variant === 1 && (
        <>
          <circle cx="32" cy="32" r="17" />
          <ellipse cx="32" cy="32" rx="8" ry="17" />
          <path d="M15 32h34M19 22h26M19 42h26" />
        </>
      )}
      {variant === 2 && (
        <>
          <path d="M14 44c6-12 18-24 36-28-4 18-16 30-28 34l-8-6Z" />
          <path d="M14 44 42 22" />
          <path d="M10 50h16" />
        </>
      )}
      {variant === 3 && (
        <>
          <path d="m32 12 5 11 12 2-9 8 2 12-10-6-10 6 2-12-9-8 12-2 5-11Z" />
          <circle cx="51" cy="17" r="2.5" />
          <circle cx="13" cy="46" r="2" />
        </>
      )}
    </svg>
  );
}

function AchievementEmblem({ kind }: { kind: 'words' | 'decks' | 'score' | 'tasks' }) {
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      className="w-9 h-9 shrink-0"
      fill="none"
    >
      {kind === 'words' && (
        <>
          <rect x="2" y="2" width="36" height="36" rx="12" fill="#E6F3FC" />
          <path
            d="M12 14c3-1.5 6.5-1 8 1.5 1.5-2.5 5-3 8-1.5v13c-3-1.5-6.5-1-8 1.5-1.5-2.5-5-3-8-1.5V14Z"
            stroke="#1769AA"
            strokeWidth="2"
            strokeLinejoin="round"
            fill="#FFFFFF"
          />
          <path d="M20 15.5v13" stroke="#1769AA" strokeWidth="1.8" />
        </>
      )}
      {kind === 'decks' && (
        <>
          <rect x="2" y="2" width="36" height="36" rx="12" fill="#E7F7EF" />
          <path
            d="m20 10 2.7 5.5 6.1.9-4.4 4.3 1 6.1L20 24l-5.4 2.8 1-6.1-4.4-4.3 6.1-.9L20 10Z"
            fill="#FFFFFF"
            stroke="#158D64"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </>
      )}
      {kind === 'score' && (
        <>
          <rect x="2" y="2" width="36" height="36" rx="12" fill="#FEF3DE" />
          <path
            d="M14 12h12v6a6 6 0 0 1-12 0v-6Z"
            fill="#FFFFFF"
            stroke="#D97706"
            strokeWidth="2"
          />
          <path
            d="M14 14h-3a2 2 0 0 0 0 4h3M26 14h3a2 2 0 0 1 0 4h-3M20 24v5M16 29h8"
            stroke="#D97706"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )}
      {kind === 'tasks' && (
        <>
          <rect x="2" y="2" width="36" height="36" rx="12" fill="#FDECF0" />
          <rect
            x="12"
            y="11"
            width="16"
            height="19"
            rx="3"
            fill="#FFFFFF"
            stroke="#D44D68"
            strokeWidth="2"
          />
          <path
            d="M16 17h8M16 21h8M16 25h5"
            stroke="#D44D68"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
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
  onOpenAdmin,
}: HomePageProps) {
  const [filter, setFilter] = useState<DeckFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [spotlightFlipped, setSpotlightFlipped] = useState(false);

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

  const featuredLesson = visibleLessons[0] || null;
  const featuredWorksheet = visibleWorksheets[0] || null;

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

  const openTaskCount = useMemo(
    () =>
      assignments.filter((a) => a.status === 'open').length +
      visibleWorksheets.filter((w) => w.status === 'published').length,
    [assignments, visibleWorksheets]
  );

  const continueMastered = continueDeck
    ? continueDeck.items.filter((item) => masteryMap[item.id]).length
    : 0;
  const continueTotal = continueDeck?.items.length || 0;
  const continuePercent =
    continueTotal > 0 ? Math.round((continueMastered / continueTotal) * 100) : 0;
  const continueBest = continueDeck ? bestScores[continueDeck.id] || 0 : 0;
  const hasPracticedBefore = Boolean(
    lastDeckId && allDecks.some((d) => d.id === lastDeckId)
  );

  const spotlightPool = useMemo(() => {
    const classItems = visibleLessons.flatMap((l) => l.vocabItems);
    if (classItems.length > 0) return classItems;
    return continueDeck?.items || [];
  }, [visibleLessons, continueDeck]);

  const spotlightWord = useMemo(() => {
    if (spotlightPool.length === 0) return null;
    return spotlightPool[spotlightIndex % spotlightPool.length];
  }, [spotlightPool, spotlightIndex]);

  const explorerRank = useMemo(() => {
    const count = stats.totalMastered;
    if (count >= 100) {
      return {
        title: 'Đại sứ Cambridge Flyers',
        nextTarget: Math.max(stats.totalWords, 120),
        color: 'text-[#158D64]',
      };
    }
    if (count >= 50) {
      return {
        title: 'Hoa tiêu Cambridge',
        nextTarget: 100,
        color: 'text-[#D97706]',
      };
    }
    if (count >= 20) {
      return {
        title: 'Người sưu tầm Từ vựng',
        nextTarget: 50,
        color: 'text-[#1769AA]',
      };
    }
    return {
      title: 'Nhà thám hiểm Tập sự',
      nextTarget: 20,
      color: 'text-[#D44D68]',
    };
  }, [stats.totalMastered, stats.totalWords]);

  const handleNextSpotlight = () => {
    if (spotlightPool.length <= 1) return;
    setSpotlightFlipped(false);
    setSpotlightIndex((prev) => (prev + 1) % spotlightPool.length);
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCodeInput.trim()) return;
    await onJoinByCode(joinCodeInput);
    setJoinCodeInput('');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF8F1] text-[#182945] atelier-paper-dots">
      <header className="bg-[#FFFDF8]/95 backdrop-blur-xs border-b border-[#E6DEC8]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-lg font-extrabold tracking-tight text-[#1769AA] whitespace-nowrap shrink-0"
          >
            Prepare 3_Online Dictation
          </a>

          <nav
            aria-label="Điều hướng trang chủ"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]"
          >
            <a
              href="#my-classroom"
              className="text-[#1769AA] font-semibold whitespace-nowrap shrink-0"
            >
              Lớp học hôm nay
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
              Thư viện bộ từ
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
              <div
                aria-hidden="true"
                className="h-9 w-32 rounded-xl bg-[#EFE8D8]"
              />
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
              <button
                type="button"
                onClick={onSignIn}
                disabled={authLoading}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                <span>{authLoading ? 'Đang kết nối...' : 'Đăng nhập Google'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main
        id="top"
        className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-10 sm:space-y-12"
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
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <GraduationCap className="w-4 h-4" />
                <span>{joinBusy ? 'Đang tham gia...' : 'Tham gia lớp học ngay'}</span>
              </button>
              <button
                type="button"
                onClick={onDismissPendingInvite}
                disabled={joinBusy}
                className="px-4 py-2.5 text-xs sm:text-sm font-medium text-[#475569] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap"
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
            <button
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-4 h-4" />
              <span>Đăng nhập Google</span>
            </button>
          </section>
        )}

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          <div className="lg:col-span-7 bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-xs">
            <div>
              <p className="text-xs font-semibold text-[#1769AA]">
                {user && activeClassInfo
                  ? `${activeClassInfo.name} · ${activeClassInfo.subtitle}`
                  : 'Cambridge A2 Flyers · Lớp học trực tuyến Prepare 3'}
              </p>
              <h1
                className="mt-2.5 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#182945] leading-[1.15]"
                style={{ textWrap: 'balance' }}
              >
                {user && activeClassInfo ? (
                  <>
                    Lớp học &amp;{' '}
                    <span className="relative inline-block text-[#1769AA]">
                      bài học hôm nay
                      <svg
                        viewBox="0 0 220 14"
                        aria-hidden="true"
                        className="w-full h-3 -mt-1 text-[#F59E0B]"
                        fill="none"
                        preserveAspectRatio="none"
                      >
                        <path
                          d="M3 9C48 2 115 2 217 8"
                          stroke="currentColor"
                          strokeWidth="4.5"
                          strokeLinecap="round"
                        />
                      </svg>
                    </span>
                  </>
                ) : (
                  <>
                    Vào lớp học và{' '}
                    <span className="relative inline-block text-[#1769AA]">
                      khám phá bài mới
                      <svg
                        viewBox="0 0 220 14"
                        aria-hidden="true"
                        className="w-full h-3 -mt-1 text-[#F59E0B]"
                        fill="none"
                        preserveAspectRatio="none"
                      >
                        <path
                          d="M3 9C48 2 115 2 217 8"
                          stroke="currentColor"
                          strokeWidth="4.5"
                          strokeLinecap="round"
                        />
                      </svg>
                    </span>
                  </>
                )}
              </h1>
              <p className="mt-4 text-sm sm:text-base text-[#475569] leading-relaxed max-w-xl">
                {user && activeClassInfo
                  ? `Lớp hiện có ${visibleLessons.length} bài học, ${visibleWorksheets.length} Worksheet và ${scopedClassAssignments.length} bài tập từ vựng. Hãy bắt đầu từ bài học hôm nay ngay bên dưới.`
                  : 'Đăng nhập bằng Google và nhập mã lớp cô giáo gửi để mở bài giảng minh họa, làm Worksheet và luyện từ vựng nghe chép mỗi ngày.'}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {featuredLesson ? (
                  <button
                    type="button"
                    onClick={() => onOpenLesson(featuredLesson)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Mở bài học hôm nay</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : continueDeck ? (
                  <button
                    type="button"
                    onClick={() => onOpenDeck(continueDeck)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>{hasPracticedBefore ? 'Tiếp tục bài đang học' : 'Bắt đầu luyện từ ngay'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : null}

                {featuredWorksheet ? (
                  <button
                    type="button"
                    onClick={() => onOpenWorksheet(featuredWorksheet)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[#9A4B04] bg-[#FEF3DE] hover:bg-[#FDE8C3] rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    <FileText className="w-4 h-4 text-[#D97706]" />
                    <span>Làm Worksheet ngay</span>
                  </button>
                ) : (
                  <a
                    href="#my-classroom"
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[#182945] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="w-4 h-4 text-[#1769AA]" />
                    <span>Xem danh sách lớp học</span>
                  </a>
                )}
              </div>
            </div>

            <div className="pt-5 border-t border-[#EAE2CF] space-y-3">
              {!user && authReady && (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#182945]">
                      Đăng nhập để xem bài giảng và nộp Worksheet của lớp
                    </p>
                    <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">
                      Mỗi học sinh dùng tài khoản Google để vào đúng lớp cô giáo giao.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onSignIn}
                    disabled={authLoading}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#1769AA] bg-[#E8F3FC] hover:bg-[#D7ECFB] rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>{authLoading ? 'Đang đăng nhập...' : 'Đăng nhập Google'}</span>
                  </button>
                </div>
              )}

              {user && (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <p className="text-xs sm:text-sm text-[#334155]">
                    {syncing
                      ? 'Đang đồng bộ sổ tay học tập...'
                      : role === 'teacher'
                      ? `Cô giáo (${user.displayName || user.email}) · Quản lý ${teacherClasses.length} lớp học`
                      : activeMemberships.length > 0
                      ? `Học sinh ${user.displayName || user.email} · Đang học tại ${activeMemberships.length} lớp`
                      : `Học sinh ${user.displayName || user.email} · Nhập mã lớp bên dưới để tham gia lớp học`}
                  </p>
                  {role === 'teacher' && (
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1769AA] hover:underline whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Vào Góc Cô giáo</span>
                    </button>
                  )}
                </div>
              )}

              {authError && (
                <div
                  role="alert"
                  className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs sm:text-sm"
                >
                  {authError}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 relative rounded-3xl border border-[#E6DEC8] overflow-hidden shadow-xs min-h-[300px] sm:min-h-[360px] flex flex-col justify-end">
            <ArtisticImageFrame
              src={heroAtelierImg}
              alt="Bàn học tiếng Anh đầy nắng với sổ tay vẽ tay, quả địa cầu và tai nghe"
              theme="studio"
              className="absolute inset-0 w-full h-full"
              imgClassName="w-full h-full object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#102036]/92 via-[#102036]/42 to-transparent pointer-events-none"
            />

            {featuredLesson ? (
              <div className="relative z-10 p-6 sm:p-7 text-white space-y-3">
                <p className="text-xs font-semibold text-[#FCD34D]">
                  Bài học ưu tiên hôm nay · {featuredLesson.unitLabel || 'Buổi học mới'} · {featuredLesson.vocabItems.length} từ
                </p>
                <div className="flex flex-col gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-xl sm:text-2xl font-bold leading-snug text-white">
                      {featuredLesson.title}
                    </h2>
                    {featuredLesson.summary && (
                      <p className="mt-1 text-xs sm:text-sm text-white/85 line-clamp-2">
                        {featuredLesson.summary}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenLesson(featuredLesson)}
                    className="self-start inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#182945] bg-[#FCD34D] hover:bg-[#FBBF24] rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Vào đọc bài học ngay</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : continueDeck ? (
              <div className="relative z-10 p-6 sm:p-7 text-white space-y-3">
                <p className="text-xs font-semibold text-[#FCD34D]">
                  {hasPracticedBefore ? 'Chặng đang học dở' : 'Bộ từ gợi ý hôm nay'} · {continueTotal} từ vựng
                </p>
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="font-display text-xl sm:text-2xl font-bold leading-snug text-white">
                      {continueDeck.title}
                    </h2>
                    <p className="mt-1 text-xs sm:text-sm text-white/85 line-clamp-1">
                      Đã thuộc {continueMastered}/{continueTotal} từ · Kỷ lục {continueBest} điểm
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenDeck(continueDeck)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#182945] bg-[#FCD34D] hover:bg-[#FBBF24] rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Vào luyện ngay</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="h-2 w-full bg-white/25 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#34D399] transition-all duration-200"
                    style={{ width: `${continuePercent}%` }}
                  />
                </div>
              </div>
            ) : null}
          </div>
        </section>

        <section id="my-classroom" className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#1769AA]">
                {role === 'teacher' ? 'Góc giảng dạy trực tuyến' : 'Hành trình trong lớp học'}
              </p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#182945]">
                {role === 'teacher' ? 'Không gian lớp học đang dạy' : 'Lớp học của tôi'}
              </h2>
              <p className="text-xs sm:text-sm text-[#475569] mt-1">
                {role === 'teacher'
                  ? 'Xem trước bài giảng, Worksheet và bài tập từ vựng theo từng lớp.'
                  : 'Mỗi lớp có sổ tay bài giảng, phiếu Worksheet và nhiệm vụ luyện từ riêng của bạn.'}
              </p>
            </div>

            {role === 'teacher' ? (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors self-start md:self-auto whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Quản lý lớp, bài học & Worksheet</span>
              </button>
            ) : user ? (
              <form
                onSubmit={(e) => void handleJoinSubmit(e)}
                className="flex items-center gap-2 self-start md:self-auto"
              >
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder="Nhập mã lớp (VD: FLY-Q3VQ)"
                  aria-label="Nhập mã tham gia lớp học"
                  className="w-52 px-3.5 py-2.5 text-xs font-mono bg-[#FFFDF8] border border-[#D8CEB8] rounded-xl focus:border-[#1769AA] outline-none"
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
            <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="font-display text-lg font-bold text-[#182945]">
                  Đăng nhập Google để mở cặp sách lớp học của bạn
                </p>
                <p className="mt-1 text-xs sm:text-sm text-[#475569]">
                  Xem bài học minh họa, làm Worksheet và gửi điểm từ vựng cho cô giáo.
                </p>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                disabled={authLoading}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                <span>Đăng nhập Google</span>
              </button>
            </div>
          ) : classroomTabs.length === 0 ? (
            <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-8 text-center">
              <GraduationCap className="w-9 h-9 text-[#1769AA] mx-auto" />
              <h3 className="mt-3 font-display text-lg font-bold text-[#182945]">
                {role === 'teacher'
                  ? 'Cô giáo chưa tạo lớp học nào'
                  : 'Bạn chưa tham gia lớp học nào'}
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-[#475569] max-w-md mx-auto leading-relaxed">
                {role === 'teacher'
                  ? 'Hãy mở Góc Cô giáo để tạo lớp học đầu tiên, thêm học sinh và bắt đầu soạn bài.'
                  : 'Hãy bấm vào đường link mời cô giáo gửi hoặc nhập mã lớp (ví dụ FLY-Q3VQ) ở ô phía trên.'}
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
          ) : (
            <div className="space-y-8">
              <div className="flex flex-wrap items-center gap-2">
                {classroomTabs.map((cls) => {
                  const isActive = cls.id === selectedClassId;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => onSelectClassId(cls.id)}
                      className={`px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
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

              {pausedMemberships.length > 0 && role === 'student' && (
                <p className="text-xs text-amber-700">
                  Lưu ý: Quyền truy cập đang tạm nghỉ ở lớp {pausedMemberships.map((m) => m.className).join(', ')}.
                </p>
              )}

              {activeClassInfo && (
                <div className="space-y-8">
                  <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-xl font-bold text-[#182945]">
                        {activeClassInfo.name}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
                        {activeClassInfo.subtitle}
                      </p>
                    </div>
                    <p className="text-xs sm:text-sm font-medium text-[#475569] tabular-nums">
                      {visibleLessons.length} bài học · {visibleWorksheets.length} Worksheet ·{' '}
                      {scopedClassAssignments.length} bài tập từ vựng
                    </p>
                  </div>

                  {classContentLoading ? (
                    <p className="text-sm text-[#64748B] py-4">
                      Đang mở sổ tay lớp học...
                    </p>
                  ) : (
                    <div className="space-y-10">
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-4 sm:p-5">
                          <ArtisticImageFrame
                            src={lessonCoverImg}
                            alt="Minh họa cặp sách, sách truyện và la bàn cho bài học"
                            theme="lesson"
                            className="md:col-span-3 aspect-[4/3] rounded-xl border border-[#E6DEC8]"
                          />
                          <div className="md:col-span-9 space-y-1.5">
                            <p className="text-xs font-semibold text-[#1769AA]">
                              01. Sổ tay bài giảng
                            </p>
                            <h4 className="font-display text-xl font-bold text-[#182945] flex items-center gap-2">
                              <BookOpen className="w-5 h-5 text-[#1769AA] shrink-0" />
                              <span>Nội dung bài học</span>
                            </h4>
                            <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                              Đọc ghi chú trọng tâm, nghe phát âm từng từ mới và luyện tập ngay trong mỗi buổi học.
                            </p>
                          </div>
                        </div>

                        {visibleLessons.length === 0 ? (
                          <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-6 space-y-3">
                            <p className="text-xs sm:text-sm text-[#64748B]">
                              Chưa có bài học nào được đăng trong lớp này.
                            </p>
                            {role === 'teacher' && onSeedClassCurriculum && (
                              <button
                                type="button"
                                disabled={seedingClassCurriculum}
                                onClick={() => void onSeedClassCurriculum(selectedClassId)}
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
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {visibleLessons.map((lesson, idx) => {
                              const ribbonClass =
                                LESSON_RIBBON_COLORS[idx % LESSON_RIBBON_COLORS.length];
                              return (
                                <article
                                  key={lesson.id}
                                  className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl overflow-hidden flex flex-col justify-between transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-0.5 hover:border-[#1769AA]/50 hover:shadow-sm"
                                >
                                  <div className={`h-1.5 w-full ${ribbonClass}`} />
                                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                                    <div>
                                      <p className="text-xs font-semibold text-[#1769AA]">
                                        {lesson.unitLabel || 'Bài học'} · {lesson.vocabItems.length} từ
                                        {lesson.status === 'draft' ? ' · Bản nháp' : ''}
                                      </p>
                                      <h5 className="mt-1.5 font-display text-base font-bold text-[#182945] leading-snug">
                                        {lesson.title}
                                      </h5>
                                      {lesson.summary && (
                                        <p className="mt-1.5 text-xs sm:text-sm text-[#475569] line-clamp-2 leading-relaxed">
                                          {lesson.summary}
                                        </p>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => onOpenLesson(lesson)}
                                      className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap"
                                    >
                                      Mở bài học
                                    </button>
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="space-y-4 pt-2 border-t border-[#EAE2CF]">
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-4 sm:p-5">
                          <ArtisticImageFrame
                            src={worksheetQuestImg}
                            alt="Minh họa cuộn giấy khám phá, bút chì màu và dấu sao vàng cho Worksheet"
                            theme="worksheet"
                            className="md:col-span-3 aspect-[4/3] rounded-xl border border-[#E6DEC8]"
                          />
                          <div className="md:col-span-9 space-y-1.5">
                            <p className="text-xs font-semibold text-[#D97706]">
                              02. Thử thách phiếu bài tập
                            </p>
                            <h4 className="font-display text-xl font-bold text-[#182945] flex items-center gap-2">
                              <FileText className="w-5 h-5 text-[#D97706] shrink-0" />
                              <span>Worksheet của lớp</span>
                            </h4>
                            <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                              Hoàn thành các câu trắc nghiệm, điền từ và ghép câu để nhận điểm tự động và lời nhận xét từ cô giáo.
                            </p>
                          </div>
                        </div>

                        {visibleWorksheets.length === 0 ? (
                          <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-6">
                            <p className="text-xs sm:text-sm text-[#64748B]">
                              Chưa có Worksheet nào được giao trong lớp này.
                            </p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {visibleWorksheets.map((ws) => (
                              <article
                                key={ws.id}
                                className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-5 flex flex-col justify-between gap-4 transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-0.5 hover:border-[#D97706]/50 hover:shadow-sm"
                              >
                                <div>
                                  <p className="text-xs font-medium text-[#64748B] tabular-nums">
                                    {ws.questions.length} câu · {ws.totalPoints} điểm
                                    {ws.dueDate ? ` · Hạn ${ws.dueDate}` : ''}
                                    {ws.status === 'draft' ? ' · Bản nháp' : ''}
                                  </p>
                                  <h5 className="mt-1.5 font-display text-base font-bold text-[#182945] leading-snug">
                                    {ws.title}
                                  </h5>
                                  {ws.instructions && (
                                    <p className="mt-1.5 text-xs sm:text-sm text-[#475569] line-clamp-2 leading-relaxed">
                                      {ws.instructions}
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onOpenWorksheet(ws)}
                                  className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-[#D97706] hover:bg-[#B45309] rounded-xl transition-colors whitespace-nowrap"
                                >
                                  Làm Worksheet
                                </button>
                              </article>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="space-y-4 pt-2 border-t border-[#EAE2CF]">
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-4 sm:p-5">
                          <ArtisticImageFrame
                            src={vocabExplorerImg}
                            alt="Minh họa tai nghe cổ điển và những tấm thẻ từ vựng vẽ tay"
                            theme="vocab"
                            className="md:col-span-3 aspect-[4/3] rounded-xl border border-[#E6DEC8]"
                          />
                          <div className="md:col-span-9 space-y-1.5">
                            <p className="text-xs font-semibold text-[#158D64]">
                              03. Nghe chép & Luyện từ vựng
                            </p>
                            <h4 className="font-display text-xl font-bold text-[#182945] flex items-center gap-2">
                              <ClipboardCheck className="w-5 h-5 text-[#158D64] shrink-0" />
                              <span>Bài tập từ vựng lớp</span>
                            </h4>
                            <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                              Luyện gõ từ, nghe chính tả và ghép thẻ ghi nhớ theo bộ từ cô giáo giao riêng cho lớp.
                            </p>
                          </div>
                        </div>

                        {scopedClassAssignments.length === 0 ? (
                          <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-6">
                            <p className="text-xs sm:text-sm text-[#64748B]">
                              Chưa có bài tập từ vựng riêng cho lớp này.
                            </p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {scopedClassAssignments.map((assignment) => {
                              const total = assignment.items.length;
                              const mastered = assignment.items.filter(
                                (item) => masteryMap[item.id]
                              ).length;
                              const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
                              const best = bestScores[assignment.id] || 0;
                              const isCompleted = total > 0 && mastered === total;

                              return (
                                <article
                                  key={`${assignment.classId}-${assignment.id}`}
                                  className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-5 flex flex-col justify-between transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-0.5 hover:border-[#158D64]/50 hover:shadow-sm"
                                >
                                  <div>
                                    <p className="text-xs font-medium text-[#64748B]">
                                      {MODE_LABELS[assignment.recommendedMode]}
                                      {assignment.dueDate ? ` · Hạn ${assignment.dueDate}` : ''}
                                      {assignment.status === 'closed' ? ' · Đã đóng' : ''}
                                    </p>
                                    <h5 className="mt-1.5 font-display text-base font-bold text-[#182945] leading-snug">
                                      {assignment.title}
                                    </h5>
                                    <p className="mt-1.5 text-xs sm:text-sm text-[#475569] line-clamp-2 leading-relaxed">
                                      {assignment.subtitle}
                                    </p>
                                  </div>

                                  <div className="mt-4">
                                    <div className="flex items-center justify-between gap-2 text-xs text-[#64748B] tabular-nums">
                                      <span className="truncate">
                                        {total} từ · Đã thuộc {mastered}/{total} · Kỷ lục {best}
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
                                        className={`h-full rounded-full transition-all duration-200 ${
                                          isCompleted ? 'bg-[#158D64]' : 'bg-[#1769AA]'
                                        }`}
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => onOpenAssignment(assignment)}
                                      className="w-full mt-4 px-4 py-2.5 text-xs font-semibold text-white bg-[#158D64] hover:bg-[#0F7652] rounded-xl transition-colors whitespace-nowrap"
                                    >
                                      {isCompleted ? 'Ôn lại bài tập' : 'Làm bài ngay'}
                                    </button>
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {user && generalAssignments.length > 0 && (
          <section id="general-assignments" className="space-y-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#182945]">
                Bài tập mở chung
              </h2>
              <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
                Các bài luyện tập từ vựng cô giáo mở cho toàn bộ học sinh đã đăng nhập.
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
                    className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-5 flex flex-col justify-between transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-0.5 hover:border-[#1769AA]/45 hover:shadow-sm"
                  >
                    <div>
                      <p className="text-xs font-medium text-[#64748B]">
                        {assignment.teacherName} · {MODE_LABELS[assignment.recommendedMode]}
                        {assignment.dueDate ? ` · Hạn ${assignment.dueDate}` : ''}
                        {assignment.status === 'closed' ? ' · Đã đóng' : ''}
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
                          {total} từ · Đã thuộc {mastered}/{total} · Kỷ lục {best}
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
                          className={`h-full rounded-full transition-all duration-200 ${
                            isCompleted ? 'bg-[#158D64]' : 'bg-[#1769AA]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="mt-4 pt-3.5 border-t border-[#EAE2CF]">
                        <button
                          type="button"
                          onClick={() => onOpenAssignment(assignment)}
                          className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap"
                        >
                          {isCompleted ? 'Ôn lại bài tập' : 'Làm bài ngay'}
                        </button>
                      </div>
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
              Góc rèn luyện thêm ngoài giờ học
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#182945]">
              Khởi động nhanh &amp; Bảng thành tích
            </h2>
          </div>

          {continueDeck && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {spotlightWord && (
                <div className="lg:col-span-5 bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-xs">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#D97706]">
                        Thẻ từ khởi động nhanh
                      </p>
                      <p className="text-[11px] text-[#64748B] tabular-nums mt-0.5">
                        Thẻ {(spotlightIndex % spotlightPool.length) + 1} / {spotlightPool.length} · Bấm loa để nghe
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
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-[#334155] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap"
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                        <span>Từ khác</span>
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSpotlightFlipped((prev) => !prev)}
                    className={`w-full text-left rounded-2xl p-5 border transition-colors duration-150 ${
                      spotlightFlipped
                        ? 'bg-[#EEF6FD] border-[#1769AA]/35'
                        : 'bg-[#FBF8F1] border-[#E6DEC8] hover:border-[#D97706]/50'
                    }`}
                  >
                    {!spotlightFlipped ? (
                      <div className="space-y-1.5">
                        <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#182945] tracking-tight">
                          {spotlightWord.en}
                        </p>
                        <p className="text-xs text-[#64748B] font-mono">
                          {spotlightWord.pos ? `(${spotlightWord.pos}) ` : ''}
                          {spotlightWord.ipa || ''}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <p className="font-display text-xl sm:text-2xl font-bold text-[#1769AA]">
                          {spotlightWord.vi}
                        </p>
                        {spotlightWord.example && (
                          <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
                            {spotlightWord.example}
                          </p>
                        )}
                      </div>
                    )}
                    <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1769AA]">
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>{spotlightFlipped ? 'Bấm để xem lại từ tiếng Anh' : 'Bấm lật thẻ để xem nghĩa'}</span>
                    </p>
                  </button>
                </div>
              )}

              <div className={`${spotlightWord ? 'lg:col-span-7' : 'lg:col-span-12'} bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-xs`}>
                <div>
                  <p className="text-xs font-semibold text-[#1769AA]">
                    Chọn kiểu tự luyện · {continueDeck.title}
                  </p>
                  <h3 className="mt-1 font-display text-xl font-bold text-[#182945]">
                    Luyện thêm theo chế độ em thích
                  </h3>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenDeck(continueDeck, 'typing')}
                    className="text-left p-4 rounded-2xl bg-[#E8F3FC] hover:bg-[#D8ECFB] border border-[#1769AA]/20 transition-[transform,background-color] duration-150 hover:-translate-y-0.5 flex flex-col justify-between gap-3"
                  >
                    <span className="font-display text-sm font-bold text-[#0E4C80]">
                      Gõ từ tốc độ
                    </span>
                    <span className="text-[11px] text-[#1D5B91] leading-snug">
                      Nhớ mặt chữ chuẩn xác
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenDeck(continueDeck, 'dictation')}
                    className="text-left p-4 rounded-2xl bg-[#FDECF0] hover:bg-[#FADBE3] border border-[#D44D68]/20 transition-[transform,background-color] duration-150 hover:-translate-y-0.5 flex flex-col justify-between gap-3"
                  >
                    <span className="font-display text-sm font-bold text-[#9F1D3B]">
                      Nghe chính tả
                    </span>
                    <span className="text-[11px] text-[#9F1D3B]/85 leading-snug">
                      Luyện tai nghe tiếng Anh
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenDeck(continueDeck, 'flashcards')}
                    className="text-left p-4 rounded-2xl bg-[#E7F7EF] hover:bg-[#D5F2E3] border border-[#158D64]/20 transition-[transform,background-color] duration-150 hover:-translate-y-0.5 flex flex-col justify-between gap-3"
                  >
                    <span className="font-display text-sm font-bold text-[#0F694A]">
                      Thẻ ghi nhớ
                    </span>
                    <span className="text-[11px] text-[#0F694A]/85 leading-snug">
                      Lật thẻ nhớ nhanh từ mới
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenDeck(continueDeck, 'game')}
                    className="text-left p-4 rounded-2xl bg-[#FEF3DE] hover:bg-[#FDE8C3] border border-[#D97706]/25 transition-[transform,background-color] duration-150 hover:-translate-y-0.5 flex flex-col justify-between gap-3"
                  >
                    <span className="font-display text-sm font-bold text-[#9A4B04] inline-flex items-center gap-1.5">
                      <Gamepad2 className="w-4 h-4 shrink-0" />
                      <span>Chơi Mini Game</span>
                    </span>
                    <span className="text-[11px] text-[#9A4B04]/85 leading-snug">
                      Ghép cặp &amp; thử thách vui
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          <div
            aria-label="Tổng quan thành tích học tập"
            className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
          >
            <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-4 sm:p-5 flex items-center gap-3.5">
              <AchievementEmblem kind="words" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#64748B]">Từ đã thuộc</p>
                <p className="mt-0.5 font-display text-2xl font-bold text-[#1769AA] tabular-nums">
                  {stats.totalMastered}
                  <span className="text-sm font-medium text-[#94A3B8]">
                    {' '}
                    / {stats.totalWords}
                  </span>
                </p>
              </div>
            </div>

            <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-4 sm:p-5 flex items-center gap-3.5">
              <AchievementEmblem kind="decks" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#64748B]">Bộ từ hoàn thành</p>
                <p className="mt-0.5 font-display text-2xl font-bold text-[#158D64] tabular-nums">
                  {stats.completedDecks}
                  <span className="text-sm font-medium text-[#94A3B8]">
                    {' '}
                    / {allDecks.length}
                  </span>
                </p>
              </div>
            </div>

            <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-4 sm:p-5 flex items-center gap-3.5">
              <AchievementEmblem kind="score" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#64748B]">Kỷ lục cao nhất</p>
                <p className="mt-0.5 font-display text-2xl font-bold text-[#D97706] tabular-nums">
                  {stats.highestScore}
                </p>
              </div>
            </div>

            <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-4 sm:p-5 flex items-center gap-3.5">
              <AchievementEmblem kind="tasks" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#64748B]">Danh hiệu hiện tại</p>
                <p className={`mt-0.5 font-display text-sm sm:text-base font-bold leading-snug ${explorerRank.color}`}>
                  {explorerRank.title}
                </p>
                <p className="text-[11px] text-[#64748B] tabular-nums mt-0.5">
                  Mục tiêu kế: {stats.totalMastered}/{explorerRank.nextTarget} từ · {openTaskCount} bài mở
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="deck-library" className="space-y-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#1769AA]">
                Kệ sách từ vựng Cambridge A2 Flyers
              </p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#182945]">
                Thư viện bộ từ tự luyện
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] mt-0.5 tabular-nums">
                Đang hiển thị {filteredDecks.length} / {allDecks.length} bộ từ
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
              <div className="mt-5 flex items-center justify-center gap-2.5">
                {(searchQuery || filter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFilter('all');
                    }}
                    className="px-4 py-2 text-xs font-semibold text-[#182945] bg-[#EFE8D8] hover:bg-[#E4DAC4] rounded-xl transition-colors"
                  >
                    Hiện tất cả bộ từ
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredDecks.map((deck, index) => {
                const total = deck.items.length;
                const mastered = deck.items.filter((item) => masteryMap[item.id]).length;
                const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
                const best = bestScores[deck.id] || 0;
                const isCompleted = total > 0 && mastered === total;

                return (
                  <article
                    key={deck.id}
                    className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-5 flex flex-col justify-between transition-[transform,box-shadow,border-color] duration-150 hover:-translate-y-0.5 hover:border-[#1769AA]/45 hover:shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#64748B]">
                          {deck.isCustom ? 'Bộ tự tạo' : 'Bộ mặc định'}
                        </p>
                        <h3 className="mt-1.5 font-display text-base font-bold text-[#182945] leading-snug">
                          {deck.title}
                        </h3>
                        <p className="mt-1.5 text-sm text-[#475569] line-clamp-2 leading-relaxed">
                          {deck.subtitle}
                        </p>
                      </div>
                      <DeckCornerSketch index={index} />
                    </div>

                    <div className="mt-5">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#64748B] tabular-nums">
                        <span className="truncate">
                          {total} từ · Đã thuộc {mastered}/{total} · Kỷ lục {best}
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
                          className={`h-full rounded-full transition-all duration-200 ${
                            isCompleted ? 'bg-[#158D64]' : 'bg-[#1769AA]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="mt-4 pt-3.5 border-t border-[#EAE2CF] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenDeck(deck, 'typing')}
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap shrink-0"
                        >
                          Vào học
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenDeck(deck, 'dictation')}
                            className="px-2.5 py-1.5 text-xs font-medium text-[#334155] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap shrink-0"
                          >
                            Nghe
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenDeck(deck, 'flashcards')}
                            className="px-2.5 py-1.5 text-xs font-medium text-[#334155] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap shrink-0"
                          >
                            Thẻ
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenDeck(deck, 'game')}
                            className="px-2.5 py-1.5 text-xs font-semibold text-[#9A4B04] bg-[#FEF3DE] hover:bg-[#FDE8C3] rounded-xl transition-colors whitespace-nowrap shrink-0"
                          >
                            Game
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
