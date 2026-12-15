import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { Shuffle, Volume2, VolumeX } from 'lucide-react';
import { DEFAULT_DECKS, VocabDeck, VocabItem } from './data/flyersDecks';
import { Header, PracticeMode } from './components/Header';
import { Direction, TypingQuiz } from './components/TypingQuiz';
import { MultipleChoiceQuiz } from './components/MultipleChoiceQuiz';
import { FlashcardDeck } from './components/FlashcardDeck';
import { WordBankView } from './components/WordBankView';
import { VocabVideoPlayer } from './components/VocabVideoPlayer';
import { GameHub } from './components/GameHub';
import { ControlSidebar } from './components/ControlSidebar';
import { AdminPage } from './components/AdminPage';
import { HomePage } from './components/HomePage';
import { LessonViewer } from './components/LessonViewer';
import { WorksheetRunner } from './components/WorksheetRunner';
import { FlyersReviewStudio } from './components/FlyersReviewStudio';
import { Part1AssignmentSheet } from './components/Part1AssignmentSheet';
import { GrammarProgressRecord, GrammarStudio } from './components/GrammarStudio';
import { FireworksCelebration } from './components/FireworksCelebration';
import {
  ClassGrammarTopic,
  FLYERS_GRAMMAR_TOPICS,
  matchGrammarTopicForLessonText,
  mergeClassGrammarTopics,
} from './data/flyersGrammarData';
import {
  createDemoClassWithUnit,
  seedDemoUnitForClass,
  seedStarterCurriculumForClass,
} from './data/flyersStarterCurriculum';
import { auth, googleSignIn, signInWithGoogle, signOutUser, subscribeAccessToken } from './firebase';
import {
  AssignmentMode,
  ClassInvitePreview,
  ClassLeaderboardEntry,
  ClassLesson,
  ClassMembership,
  ClassWorksheet,
  Classroom,
  CloudCompanionState,
  CompanionType,
  TeacherAssignment,
  UserRole,
  WorksheetSubmission,
  deleteAssignmentFromCloud,
  deleteCustomDeckFromCloud,
  ensureUserProfile,
  joinClassWithInvite,
  loadAppIntegrationSettings,
  loadAssignmentById,
  loadAssignmentsForRole,
  loadClassGrammarTopics,
  loadClassLeaderboard,
  loadClassLessonById,
  loadClassLessons,
  loadClassWorksheetById,
  loadClassWorksheets,
  loadCompanionMemoryFromCloud,
  loadCompanionStateFromCloud,
  loadMyClassWorksheetSubmissions,
  loadStudentMemberships,
  loadTeacherClasses,
  loadUserCloudData,
  lookupClassInviteByCode,
  lookupLinkedAppClassesByCourseIds,
  readCachedClassroomEnabled,
  resolveUserRole,
  saveAppIntegrationSettings,
  saveAssignmentToCloud,
  saveCustomDeckToCloud,
  syncAssignmentSubmissionToCloud,
  syncCompanionMemoryToCloud,
  syncCompanionStateToCloud,
  syncDeckProgressToCloud,
  syncStudentClassLeaderboard,
  syncUserPreferencesToCloud,
} from './utils/firestoreSync';
import {
  StudentClassroomTodoItem,
  extractMaterialLinks,
  formatClassroomDate,
  getCourseWorkDueSortValue,
  listClassroomCourses,
  listCourseWork,
  listStudentSubmissions,
  parseInternalAppLink,
} from './utils/googleClassroom';
import {
  DEFAULT_COMPANION_STATE,
  applyStudyReward,
  computeLearningPathGuidance,
  getCompanionStage,
  getEffectiveStreakInfo,
  getLocalDateKey,
  mergeCompanionStates,
  recordVocabSignal,
} from './utils/companion';
import {
  mergeCompanionMemory,
  readCompanionMemory,
  writeCompanionMemory,
} from './utils/companionMemory';
import {
  VOCAB_SRS_UPDATED_EVENT,
  normalizeSrsWordKey,
  pickSrsPrioritizedPool,
  recordSrsReview,
  seedLessonVocabIntoSrs,
} from './utils/vocabSrs';
import { getErrorDrillItems, topErrorPatternBoosts } from './utils/companionErrorMemory';
import { collectPlanInputs, readTutorSession, startSession, writeTutorSession } from './utils/companionTutor';
import {
  detectUnnotifiedSpeciesUnlock,
  emitSpeciesUnlockMilestone,
  markSpeciesUnlockNotified,
} from './utils/companionUnlock';
import { buildLeaderboardSummary } from './utils/leaderboard';
import { Assistant3DEmote } from './three/companionBuilder';
import { AssistantPulseEvent, VirtualAssistant3D } from './components/VirtualAssistant3D';
import { AssistantSoundKind } from './utils/assistantAudio';
import { speakEnglish } from './utils/speech';
import {
  AssistantNavTarget,
  MINIGAME_SELECT_EVENT,
  SelectedMinigameId,
  emitDeckCelebration,
  emitPetLevelUp,
  grantPetCareRewards,
} from './utils/petBridge';
import {
  AppRoute,
  buildAdminUrl,
  buildAssignmentUrl,
  buildDeckUrl,
  buildGrammarUrl,
  buildHomeUrl,
  buildLessonUrl,
  buildReviewUrl,
  buildWorksheetUrl,
  decodeDeckPayload,
  readAppRoute,
} from './utils/deckCodec';

const STORAGE_KEYS = {
  customDecks: 'flyers_custom_decks_v1',
  mastery: 'flyers_mastery_v1',
  bestScores: 'flyers_best_scores_v1',
  settings: 'flyers_settings_v3',
  lastDeckId: 'flyers_last_deck_v1',
  companion: 'flyers_companion_v1',
  grammarProgress: 'flyers_grammar_progress_v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function shuffleArray<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => readAppRoute());

  const [customDecks, setCustomDecks] = useState<VocabDeck[]>(() =>
    readStorage<VocabDeck[]>(STORAGE_KEYS.customDecks, [])
  );
  const [masteryMap, setMasteryMap] = useState<Record<string, boolean>>(() =>
    readStorage<Record<string, boolean>>(STORAGE_KEYS.mastery, {})
  );
  const [bestScores, setBestScores] = useState<Record<string, number>>(() =>
    readStorage<Record<string, number>>(STORAGE_KEYS.bestScores, {})
  );

  const savedSettings = useMemo(() => {
    const raw = readStorage<{
      direction?: unknown;
      autoSpeak?: unknown;
    }>(STORAGE_KEYS.settings, {
      direction: 'vi-to-en',
      autoSpeak: true,
    });
    return {
      direction: (raw?.direction === 'en-to-vi' ? 'en-to-vi' : 'vi-to-en') as Direction,
      autoSpeak: typeof raw?.autoSpeak === 'boolean' ? raw.autoSpeak : true,
    };
  }, []);

  const [mode, setMode] = useState<PracticeMode>(() => route.lessonPracticeMode || 'typing');
  const [direction, setDirection] = useState<Direction>(savedSettings.direction);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(savedSettings.autoSpeak);
  const [lastDeckId, setLastDeckId] = useState<string>(() => {
    const raw = readStorage<unknown>(STORAGE_KEYS.lastDeckId, '');
    return typeof raw === 'string' ? raw : '';
  });
  const [shuffled, setShuffled] = useState<boolean>(false);
  const [shuffleSeed, setShuffleSeed] = useState<number>(0);

  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole>('student');
  const [teacherClasses, setTeacherClasses] = useState<Classroom[]>([]);
  const [studentMemberships, setStudentMemberships] = useState<ClassMembership[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [classLessons, setClassLessons] = useState<ClassLesson[]>([]);
  const [classGrammarTopics, setClassGrammarTopics] = useState<ClassGrammarTopic[]>([]);
  const [classWorksheets, setClassWorksheets] = useState<ClassWorksheet[]>([]);
  const [worksheetSubmissions, setWorksheetSubmissions] = useState<
    Record<string, WorksheetSubmission>
  >({});
  const [classContentLoading, setClassContentLoading] = useState<boolean>(false);
  const [seedingClassCurriculum, setSeedingClassCurriculum] = useState<boolean>(false);
  const [leaderboardEntries, setLeaderboardEntries] = useState<ClassLeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState<boolean>(false);
  const [leaderboardPermissionDenied, setLeaderboardPermissionDenied] = useState<boolean>(false);
  const lastSyncedLeaderboardSigRef = useRef<string>('');

  const [companion, setCompanion] = useState<CloudCompanionState>(() =>
    readStorage<CloudCompanionState>(STORAGE_KEYS.companion, DEFAULT_COMPANION_STATE)
  );
  const [grammarProgress, setGrammarProgress] = useState<Record<string, GrammarProgressRecord>>(
    () => readStorage<Record<string, GrammarProgressRecord>>(STORAGE_KEYS.grammarProgress, {})
  );

  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [linkedAssignment, setLinkedAssignment] = useState<TeacherAssignment | null>(null);
  const [assignmentLoading, setAssignmentLoading] = useState<boolean>(false);
  const [resolvedAssignmentKey, setResolvedAssignmentKey] = useState<string | null>(null);

  const [linkedLesson, setLinkedLesson] = useState<ClassLesson | null>(null);
  const [linkedWorksheet, setLinkedWorksheet] = useState<ClassWorksheet | null>(null);
  const [routeContentLoading, setRouteContentLoading] = useState<boolean>(false);
  const [routeContentError, setRouteContentError] = useState<string | null>(null);
  const [studyOverrideDeck, setStudyOverrideDeck] = useState<VocabDeck | null>(null);

  const [pendingInvite, setPendingInvite] = useState<ClassInvitePreview | null>(null);
  const [joinBusy, setJoinBusy] = useState<boolean>(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [classroomAccessToken, setClassroomAccessToken] = useState<string | null>(null);
  const [classroomEnabled, setClassroomEnabled] = useState<boolean>(() =>
    readCachedClassroomEnabled()
  );
  const [classroomSyncBusy, setClassroomSyncBusy] = useState<boolean>(false);
  const [classroomTasks, setClassroomTasks] = useState<StudentClassroomTodoItem[]>([]);
  const [autoJoinedBanner, setAutoJoinedBanner] = useState<string | null>(null);
  const autoEnrollRunKeyRef = useRef<string>('');
  const latestStudentMembershipsRef = useRef<ClassMembership[]>([]);
  latestStudentMembershipsRef.current = studentMemberships;

  const [sessionItems, setSessionItems] = useState<VocabItem[] | null>(null);
  const [part1View, setPart1View] = useState<'sheet' | 'word-by-word'>('sheet');
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [answeredIds, setAnsweredIds] = useState<Record<string, 'correct' | 'wrong'>>({});
  const [assistantPulse, setAssistantPulse] = useState<AssistantPulseEvent | null>(null);
  const [srsRevision, setSrsRevision] = useState(0);
  const [requestedMinigame, setRequestedMinigame] = useState<{
    id: SelectedMinigameId;
    nonce: number;
  } | null>(null);
  const pulseCounterRef = useRef<number>(0);

  const emitAssistantPulse = useCallback(
    (
      emote: Assistant3DEmote,
      message?: string,
      moodDelta?: number,
      sound?: AssistantSoundKind
    ) => {
      pulseCounterRef.current += 1;
      setAssistantPulse({
        nonce: pulseCounterRef.current,
        emote,
        message,
        moodDelta,
        sound,
      });
    },
    []
  );

  const latestStateRef = useRef({
    customDecks,
    masteryMap,
    bestScores,
    direction,
    autoSpeak,
    lastDeckId,
    companion,
  });
  latestStateRef.current = {
    customDecks,
    masteryMap,
    bestScores,
    direction,
    autoSpeak,
    lastDeckId,
    companion,
  };

  useEffect(() => {
    const onPopState = () => {
      const nextRoute = readAppRoute();
      setRoute(nextRoute);
      setSessionItems(null);
      setCurrentIndex(0);
      setScore(0);
      setStreak(0);
      setAnsweredIds({});
      if (nextRoute.lessonPracticeMode) {
        setMode(nextRoute.lessonPracticeMode);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const onSrsUpdated = () => setSrsRevision((prev) => prev + 1);
    window.addEventListener(VOCAB_SRS_UPDATED_EVENT, onSrsUpdated);
    return () => window.removeEventListener(VOCAB_SRS_UPDATED_EVENT, onSrsUpdated);
  }, []);

  useEffect(() => {
    return subscribeAccessToken((token) => {
      setClassroomAccessToken(token);
    });
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser || !nextUser.emailVerified) {
        setRole('student');
        setTeacherClasses([]);
        setStudentMemberships([]);
        setSelectedClassId('');
        setClassLessons([]);
        setClassWorksheets([]);
        setWorksheetSubmissions({});
        setLeaderboardEntries([]);
        setLeaderboardPermissionDenied(false);
        lastSyncedLeaderboardSigRef.current = '';
        setAssignments([]);
        setLinkedAssignment(null);
        setLinkedLesson(null);
        setLinkedWorksheet(null);
        setPendingInvite(null);
        setClassroomTasks([]);
        setAutoJoinedBanner(null);
        autoEnrollRunKeyRef.current = '';
        return;
      }

      setSyncing(true);
      setAuthError(null);
      try {
        const snapshot = latestStateRef.current;
        const [resolvedRole, profile, integrationSettings] = await Promise.all([
          resolveUserRole(nextUser),
          ensureUserProfile(nextUser, {
            direction: snapshot.direction,
            autoSpeak: snapshot.autoSpeak,
            lastDeckId: snapshot.lastDeckId,
          }),
          loadAppIntegrationSettings().catch(() => ({
            classroomEnabled: readCachedClassroomEnabled(),
          })),
        ]);
        setRole(resolvedRole);
        setClassroomEnabled(integrationSettings.classroomEnabled);

        let scopedClassIds: string[] = [];
        if (resolvedRole === 'teacher') {
          let classes = await loadTeacherClasses();
          const targetFlyClass = classes.find(
            (c) => c.joinCode.toUpperCase() === 'FLY-Q3VQ'
          );
          if (
            targetFlyClass &&
            !readStorage<boolean>('auto_seeded_fly_q3vq_v1', false)
          ) {
            try {
              const [existingLessons, existingWs] = await Promise.all([
                loadClassLessons(targetFlyClass.id, true),
                loadClassWorksheets(targetFlyClass.id, true),
              ]);
              localStorage.setItem('auto_seeded_fly_q3vq_v1', 'true');
              if (existingLessons.length === 0 && existingWs.length === 0) {
                await seedStarterCurriculumForClass(nextUser, targetFlyClass);
              }
            } catch (seedErr) {
              console.error('Auto-seed FLY-Q3VQ failed:', seedErr);
            }
          }

          if (!readStorage<boolean>('auto_seeded_demo_unit_v1', false)) {
            try {
              localStorage.setItem('auto_seeded_demo_unit_v1', 'true');
              const demoTarget =
                classes.find((c) => c.status === 'active') || classes[0] || null;
              if (demoTarget) {
                await seedDemoUnitForClass(nextUser, demoTarget);
              } else {
                const createdDemoClass = await createDemoClassWithUnit(nextUser);
                classes = [createdDemoClass];
              }
            } catch (demoSeedErr) {
              console.error('Auto-seed demo unit failed:', demoSeedErr);
            }
          }

          setTeacherClasses(classes);
          setStudentMemberships([]);
          scopedClassIds = classes.map((c) => c.id);
          setSelectedClassId((prev) =>
            prev && scopedClassIds.includes(prev) ? prev : scopedClassIds[0] || ''
          );
        } else {
          const memberships = await loadStudentMemberships(nextUser.uid);
          setStudentMemberships(memberships);
          setTeacherClasses([]);
          scopedClassIds = memberships
            .filter((m) => m.status === 'active')
            .map((m) => m.classId);
          setSelectedClassId((prev) =>
            prev && scopedClassIds.includes(prev) ? prev : scopedClassIds[0] || ''
          );
        }

        const [
          { progressList, customDecks: cloudDecks },
          cloudAssignments,
          cloudCompanion,
          cloudCompanionMemory,
        ] = await Promise.all([
          loadUserCloudData(nextUser.uid),
          loadAssignmentsForRole(resolvedRole === 'teacher', scopedClassIds),
          loadCompanionStateFromCloud(nextUser.uid).catch((companionErr) => {
            console.warn('Companion load skipped:', companionErr);
            return null;
          }),
          loadCompanionMemoryFromCloud(nextUser.uid).catch((memErr) => {
            console.warn('Companion memory load skipped:', memErr);
            return null;
          }),
        ]);
        setAssignments(cloudAssignments);

        const mergedCompanion = mergeCompanionStates(snapshot.companion, cloudCompanion);
        setCompanion(mergedCompanion);

        const localMemory = readCompanionMemory(nextUser.uid);
        const guestMemory = readCompanionMemory(null);
        const baseLocalMemory =
          localMemory.updatedAt > 0 || localMemory.nickname || localMemory.preferences.length > 0
            ? localMemory
            : guestMemory;
        const mergedMemory = mergeCompanionMemory(baseLocalMemory, cloudCompanionMemory);
        writeCompanionMemory(mergedMemory, { uid: nextUser.uid, skipCloudSync: true });

        const mergedDecksMap = new Map<string, VocabDeck>();
        for (const d of cloudDecks) {
          mergedDecksMap.set(d.id, d);
        }
        const decksToUpload: VocabDeck[] = [];
        for (const localDeck of snapshot.customDecks) {
          if (!mergedDecksMap.has(localDeck.id)) {
            mergedDecksMap.set(localDeck.id, localDeck);
            decksToUpload.push(localDeck);
          }
        }
        const mergedCustomDecks = Array.from(mergedDecksMap.values());

        const mergedMastery: Record<string, boolean> = { ...snapshot.masteryMap };
        const cloudProgressByDeck = new Map<string, { mastered: Set<string>; best: number }>();
        for (const p of progressList) {
          const masteredSet = new Set(p.masteredIds);
          cloudProgressByDeck.set(p.deckId, { mastered: masteredSet, best: p.bestScore });
          for (const itemId of p.masteredIds) {
            mergedMastery[itemId] = true;
          }
        }

        const mergedBestScores: Record<string, number> = { ...snapshot.bestScores };
        for (const p of progressList) {
          mergedBestScores[p.deckId] = Math.max(mergedBestScores[p.deckId] || 0, p.bestScore);
        }

        setCustomDecks(mergedCustomDecks);
        setMasteryMap(mergedMastery);
        setBestScores(mergedBestScores);
        if (!snapshot.lastDeckId && profile.lastDeckId) {
          setLastDeckId(profile.lastDeckId);
        }
        setDirection(profile.direction);
        setAutoSpeak(profile.autoSpeak);

        const allKnownDecks = [...mergedCustomDecks, ...DEFAULT_DECKS];
        const progressSyncPromises: Promise<void>[] = [];
        for (const deck of allKnownDecks) {
          const masteredInDeck = deck.items
            .filter((item) => mergedMastery[item.id])
            .map((item) => item.id);
          const bestInDeck = mergedBestScores[deck.id] || 0;
          const cloudEntry = cloudProgressByDeck.get(deck.id);
          const cloudMasteredCount = cloudEntry ? cloudEntry.mastered.size : 0;
          const cloudBest = cloudEntry ? cloudEntry.best : 0;

          if (
            (masteredInDeck.length > 0 || bestInDeck > 0) &&
            (masteredInDeck.length > cloudMasteredCount || bestInDeck > cloudBest)
          ) {
            progressSyncPromises.push(
              syncDeckProgressToCloud(nextUser.uid, deck.id, masteredInDeck, bestInDeck)
            );
          }
        }

        const companionNeedsSync =
          !cloudCompanion ||
          JSON.stringify(mergedCompanion) !== JSON.stringify(cloudCompanion);
        const memoryHasContent =
          Boolean(mergedMemory.nickname) ||
          mergedMemory.preferences.length > 0 ||
          mergedMemory.chatTurns > 0;
        const memoryNeedsSync =
          memoryHasContent &&
          (!cloudCompanionMemory ||
            JSON.stringify(mergedMemory) !== JSON.stringify(cloudCompanionMemory));

        const pushResults = await Promise.allSettled([
          ...decksToUpload.map((deck) => saveCustomDeckToCloud(nextUser.uid, deck)),
          ...progressSyncPromises,
          ...(companionNeedsSync
            ? [syncCompanionStateToCloud(nextUser.uid, mergedCompanion)]
            : []),
          ...(memoryNeedsSync
            ? [syncCompanionMemoryToCloud(nextUser.uid, mergedMemory)]
            : []),
        ]);
        const failedPush = pushResults.find(
          (r): r is PromiseRejectedResult => r.status === 'rejected'
        );
        if (failedPush) {
          console.warn('Partial cloud push failed:', failedPush.reason);
        }
      } catch (err) {
        console.error('Cloud sync failed:', err);
        let detail = '';
        if (err instanceof Error) {
          try {
            const parsed = JSON.parse(err.message) as {
              error?: string;
              path?: string;
              operationType?: string;
            };
            const rawReason = parsed.error || '';
            if (rawReason.includes('Quota exceeded')) {
              setAuthError(
                'Hệ thống lưu trữ đám mây tạm hết hạn mức miễn phí hôm nay (sẽ tự mở lại vào ngày mai). Dữ liệu trên máy vẫn được giữ nguyên.'
              );
              return;
            }
            const reasonHint = rawReason.toLowerCase().includes('client is offline')
              ? 'client is offline'
              : rawReason.toLowerCase().includes('permission')
              ? 'permission-denied'
              : rawReason.slice(0, 80);
            if (parsed.path || reasonHint) {
              const target = parsed.path
                ? `${parsed.operationType || 'sync'}: ${parsed.path}`
                : parsed.operationType || 'sync';
              detail = reasonHint ? ` (${target} · ${reasonHint})` : ` (${target})`;
            }
          } catch {
            if (err.message.includes('Quota exceeded')) {
              setAuthError(
                'Hệ thống lưu trữ đám mây tạm hết hạn mức miễn phí hôm nay (sẽ tự mở lại vào ngày mai). Dữ liệu trên máy vẫn được giữ nguyên.'
              );
              return;
            }
          }
        }
        setAuthError(
          `Không thể đồng bộ dữ liệu đám mây lúc này${detail}. Dữ liệu trên máy vẫn được giữ nguyên.`
        );
      } finally {
        setSyncing(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // Feature 3 & 5: Auto-enroll into linked App classes and silently sync Classroom coursework into the learning flow
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || syncing) {
      return;
    }
    if (!classroomEnabled || role !== 'student' || !classroomAccessToken) {
      setClassroomTasks([]);
      return;
    }
    const runKey = `${user.uid}:${classroomAccessToken}`;
    if (autoEnrollRunKeyRef.current === runKey) return;
    autoEnrollRunKeyRef.current = runKey;

    let cancelled = false;
    void (async () => {
      try {
        const courses = await listClassroomCourses(
          { studentId: 'me', courseStates: ['ACTIVE'] },
          classroomAccessToken
        );
        if (cancelled || courses.length === 0) {
          if (!cancelled) setClassroomTasks([]);
          return;
        }

        const linkedClasses = await lookupLinkedAppClassesByCourseIds(courses.map((c) => c.id));
        if (cancelled) return;

        const courseIdToAppClassId = new Map(linkedClasses.map((l) => [l.courseId, l.classId]));

        if (linkedClasses.length > 0) {
          const existingIds = new Set(latestStudentMembershipsRef.current.map((m) => m.classId));
          const toJoin = linkedClasses.filter((link) => !existingIds.has(link.classId));
          if (toJoin.length > 0) {
            const joinedNames: string[] = [];
            for (const link of toJoin) {
              try {
                await joinClassWithInvite(user, {
                  joinCode: link.joinCode,
                  classId: link.classId,
                  className: link.className,
                  gradeLevel: link.gradeLevel,
                  teacherName: link.teacherName,
                  status: 'active',
                });
                joinedNames.push(link.className);
              } catch {
                // Skip failed individual joins silently
              }
            }
            if (!cancelled && joinedNames.length > 0) {
              const updatedMemberships = await loadStudentMemberships(user.uid);
              if (!cancelled) {
                setStudentMemberships(updatedMemberships);
                const activeIds = updatedMemberships
                  .filter((m) => m.status === 'active')
                  .map((m) => m.classId);
                const updatedAssignments = await loadAssignmentsForRole(false, activeIds);
                if (!cancelled) {
                  setAssignments(updatedAssignments);
                  setSelectedClassId((prev) =>
                    prev && activeIds.includes(prev) ? prev : toJoin[0].classId
                  );
                  setAutoJoinedBanner(
                    `Đã tự động nhận diện và ghi danh lớp ${joinedNames.join(', ')}.`
                  );
                }
              }
            }
          }
        }

        if (cancelled) return;

        const activeCourses = courses.slice(0, 3);
        const aggregated: StudentClassroomTodoItem[] = [];
        await Promise.all(
          activeCourses.map(async (course) => {
            try {
              const works = (await listCourseWork(course.id, classroomAccessToken)).filter(
                (cw) => cw.state !== 'DELETED'
              );
              const subset = works.slice(0, 6);
              const subPairs = await Promise.allSettled(
                subset.map(async (cw) => {
                  const list = await listStudentSubmissions(
                    course.id,
                    cw.id,
                    'me',
                    classroomAccessToken
                  );
                  return { cw, sub: list[0] || null };
                })
              );

              for (const res of subPairs) {
                if (res.status !== 'fulfilled') continue;
                const { cw, sub } = res.value;
                const links = extractMaterialLinks(cw.materials);
                let internalUrl: string | undefined;
                let internalKindLabel: string | undefined;
                let externalUrl: string | undefined;
                let matchedClassId = courseIdToAppClassId.get(course.id);
                let matchedWorksheetId: string | undefined;
                let matchedAssignmentId: string | undefined;
                let matchedLessonId: string | undefined;

                for (const lk of links) {
                  const parsed = parseInternalAppLink(lk.url);
                  if (parsed && !internalUrl) {
                    internalUrl = parsed.relativeUrl;
                    internalKindLabel = parsed.kindLabel;
                    matchedClassId = parsed.classId || matchedClassId;
                    matchedWorksheetId = parsed.worksheetId;
                    matchedAssignmentId = parsed.assignmentId;
                    matchedLessonId = parsed.lessonId;
                  } else if (!externalUrl) {
                    externalUrl = lk.url;
                  }
                }

                aggregated.push({
                  courseId: course.id,
                  courseName: course.name,
                  courseWorkId: cw.id,
                  title: cw.title,
                  dueDateLabel: formatClassroomDate(cw.dueDate),
                  dueDateSort: getCourseWorkDueSortValue(cw),
                  maxPoints: cw.maxPoints,
                  submissionState: sub?.state,
                  assignedGrade: sub?.assignedGrade,
                  alternateLink: cw.alternateLink,
                  internalUrl,
                  internalKindLabel,
                  externalUrl,
                  matchedClassId,
                  matchedWorksheetId,
                  matchedAssignmentId,
                  matchedLessonId,
                });
              }
            } catch {
              // Ignore single course fetch errors
            }
          })
        );

        aggregated.sort((a, b) => {
          const aDone =
            a.submissionState === 'TURNED_IN' || a.submissionState === 'RETURNED' ? 1 : 0;
          const bDone =
            b.submissionState === 'TURNED_IN' || b.submissionState === 'RETURNED' ? 1 : 0;
          if (aDone !== bDone) return aDone - bDone;
          return a.dueDateSort - b.dueDateSort;
        });

        if (!cancelled) {
          setClassroomTasks(aggregated);
        }
      } catch {
        // Ignore if Classroom scopes were not granted
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, syncing, role, classroomAccessToken, classroomEnabled]);

  useEffect(() => {
    if (
      (route.view === 'review' || route.view === 'grammar') &&
      route.classId &&
      route.classId !== selectedClassId
    ) {
      setSelectedClassId(route.classId);
    }
  }, [route.view, route.classId, selectedClassId]);

  const canAccessSelectedClass = useMemo(() => {
    if (!user || !user.emailVerified || !selectedClassId) return false;
    if (role === 'teacher') return true;
    return studentMemberships.some(
      (m) => m.classId === selectedClassId && m.status === 'active'
    );
  }, [user, role, selectedClassId, studentMemberships]);

  const reloadClassGrammar = useCallback(
    async (classId: string) => {
      if (!classId) {
        setClassGrammarTopics([]);
        return;
      }
      if (selectedClassId && classId !== selectedClassId) {
        setSelectedClassId(classId);
        return;
      }
      try {
        const res = await loadClassGrammarTopics(classId, role === 'teacher');
        setClassGrammarTopics(res.topics);
      } catch {
        setClassGrammarTopics([]);
      }
    },
    [role, selectedClassId]
  );

  useEffect(() => {
    if (!canAccessSelectedClass || !selectedClassId) {
      setClassLessons([]);
      setClassGrammarTopics([]);
      setClassWorksheets([]);
      setWorksheetSubmissions({});
      setClassContentLoading(false);
      return;
    }

    let cancelled = false;
    setClassContentLoading(true);
    void Promise.all([
      loadClassLessons(selectedClassId, role === 'teacher'),
      loadClassWorksheets(selectedClassId, role === 'teacher'),
      loadClassGrammarTopics(selectedClassId, role === 'teacher').catch(() => ({
        topics: [] as ClassGrammarTopic[],
        fromLocalFallback: false,
      })),
    ])
      .then(async ([lessons, worksheets, grammarRes]) => {
        if (cancelled) return;
        setClassLessons(lessons);
        setClassWorksheets(worksheets);
        setClassGrammarTopics(grammarRes.topics);
        if (user && user.emailVerified) {
          const visibleIds = worksheets
            .filter((ws) => role === 'teacher' || ws.status === 'published')
            .map((ws) => ws.id);
          const subs = await loadMyClassWorksheetSubmissions(
            selectedClassId,
            visibleIds,
            user.uid
          );
          if (!cancelled) {
            setWorksheetSubmissions(subs);
          }
        }
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) {
          setClassLessons([]);
          setClassGrammarTopics([]);
          setClassWorksheets([]);
          setWorksheetSubmissions({});
        }
      })
      .finally(() => {
        if (!cancelled) setClassContentLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [canAccessSelectedClass, selectedClassId, role, user]);

  const refreshClassLeaderboard = useCallback(async (classId: string) => {
    if (!classId || !auth.currentUser || !auth.currentUser.emailVerified) {
      setLeaderboardEntries([]);
      setLeaderboardPermissionDenied(false);
      setLeaderboardLoading(false);
      return;
    }
    setLeaderboardLoading(true);
    try {
      const res = await loadClassLeaderboard(classId);
      setLeaderboardEntries(res.entries);
      setLeaderboardPermissionDenied(res.permissionDenied);
    } catch (err) {
      console.error('Failed to load class leaderboard:', err);
    } finally {
      setLeaderboardLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!canAccessSelectedClass || !selectedClassId) {
      setLeaderboardEntries([]);
      setLeaderboardPermissionDenied(false);
      setLeaderboardLoading(false);
      return;
    }
    void refreshClassLeaderboard(selectedClassId);
  }, [canAccessSelectedClass, selectedClassId, refreshClassLeaderboard]);

  const masteredWordsCount = useMemo(
    () => Object.values(masteryMap).filter(Boolean).length,
    [masteryMap]
  );

  const syncLeaderboardClassIds = useMemo(() => {
    if (role === 'teacher') {
      return teacherClasses.map((c) => c.id);
    }
    return studentMemberships
      .filter((m) => m.status === 'active')
      .map((m) => m.classId);
  }, [role, teacherClasses, studentMemberships]);

  const syncLeaderboardClassIdsKey = syncLeaderboardClassIds.join(',');

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || syncing || !syncLeaderboardClassIdsKey) {
      return;
    }
    const targetClassIds = syncLeaderboardClassIdsKey.split(',').filter(Boolean);
    if (targetClassIds.length === 0) return;

    const level = getCompanionStage(companion.xp).stage.level;
    const streakInfo = getEffectiveStreakInfo(companion);
    const displayStreak = streakInfo.displayStreak;
    const bestStreak = Math.max(companion.bestStreak, displayStreak);
    const studentName = user.displayName || 'Học sinh';

    const sig = [
      user.uid,
      syncLeaderboardClassIdsKey,
      studentName,
      companion.companionType,
      companion.companionName,
      companion.xp,
      level,
      displayStreak,
      bestStreak,
      masteredWordsCount,
    ].join('|');

    if (lastSyncedLeaderboardSigRef.current === sig) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      lastSyncedLeaderboardSigRef.current = sig;
      void syncStudentClassLeaderboard(user, targetClassIds, {
        studentName,
        companionType: companion.companionType,
        companionName: companion.companionName,
        xp: companion.xp,
        level,
        streak: displayStreak,
        bestStreak,
        masteredWordsCount,
      })
        .then(() => {
          if (!cancelled && selectedClassId && targetClassIds.includes(selectedClassId)) {
            void refreshClassLeaderboard(selectedClassId);
          }
        })
        .catch((err) => {
          console.error('Leaderboard sync failed:', err);
        });
    }, 1200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    authReady,
    user,
    syncing,
    syncLeaderboardClassIdsKey,
    companion,
    masteredWordsCount,
    selectedClassId,
    refreshClassLeaderboard,
  ]);

  useEffect(() => {
    const code = route.joinCode;
    if (!code || !authReady || !user || !user.emailVerified) {
      setPendingInvite(null);
      return;
    }

    let cancelled = false;
    setJoinError(null);
    void lookupClassInviteByCode(code)
      .then((invite) => {
        if (cancelled) return;
        if (!invite) {
          setPendingInvite(null);
          setJoinError(`Mã lớp "${code}" không tồn tại hoặc lớp học đã ngừng nhận học sinh.`);
          return;
        }
        setPendingInvite(invite);
      })
      .catch(() => {
        if (!cancelled) setPendingInvite(null);
      });

    return () => {
      cancelled = true;
    };
  }, [route.joinCode, authReady, user]);

  useEffect(() => {
    const targetId = route.assignmentId;
    if (!targetId || !authReady || !user || !user.emailVerified) {
      setLinkedAssignment(null);
      setAssignmentLoading(false);
      setResolvedAssignmentKey(null);
      return;
    }

    const lookupKey = `${route.classId || 'all'}::${targetId}`;
    const fromList = assignments.find(
      (a) => a.id === targetId && (!route.classId || a.classId === route.classId)
    );
    if (fromList) {
      setLinkedAssignment(fromList);
      setMode(fromList.recommendedMode);
      setAssignmentLoading(false);
      setResolvedAssignmentKey(lookupKey);
      return;
    }

    let cancelled = false;
    setAssignmentLoading(true);
    void loadAssignmentById(targetId, route.classId)
      .then((loaded) => {
        if (cancelled) return;
        setLinkedAssignment(loaded);
        if (loaded) {
          setMode(loaded.recommendedMode);
        }
        setResolvedAssignmentKey(lookupKey);
      })
      .catch(() => {
        if (!cancelled) {
          setLinkedAssignment(null);
          setResolvedAssignmentKey(lookupKey);
        }
      })
      .finally(() => {
        if (!cancelled) setAssignmentLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [route.assignmentId, route.classId, authReady, user, assignments]);

  useEffect(() => {
    if (
      !(
        (route.view === 'lesson' || (route.view === 'study' && Boolean(route.lessonId))) &&
        route.classId &&
        route.lessonId
      )
    ) {
      setLinkedLesson(null);
      return;
    }
    if (!authReady || !user || !user.emailVerified) {
      setLinkedLesson(null);
      setRouteContentLoading(false);
      setRouteContentError(null);
      return;
    }

    let cancelled = false;
    setRouteContentLoading(true);
    setRouteContentError(null);
    void loadClassLessonById(route.classId, route.lessonId)
      .then((lesson) => {
        if (cancelled) return;
        if (!lesson) {
          setLinkedLesson(null);
          setRouteContentError('Bài học không tồn tại hoặc tài khoản của bạn chưa thuộc lớp học này.');
          return;
        }
        setLinkedLesson(lesson);
        setSelectedClassId(route.classId!);
      })
      .catch(() => {
        if (!cancelled) {
          setLinkedLesson(null);
          setRouteContentError('Chỉ học sinh đang theo học trong lớp mới được xem bài học này.');
        }
      })
      .finally(() => {
        if (!cancelled) setRouteContentLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [route.view, route.classId, route.lessonId, authReady, user]);

  useEffect(() => {
    if (route.view !== 'worksheet' || !route.classId || !route.worksheetId) {
      setLinkedWorksheet(null);
      return;
    }
    if (!authReady || !user || !user.emailVerified) {
      setLinkedWorksheet(null);
      setRouteContentLoading(false);
      setRouteContentError(null);
      return;
    }

    let cancelled = false;
    setRouteContentLoading(true);
    setRouteContentError(null);
    void loadClassWorksheetById(route.classId, route.worksheetId)
      .then((ws) => {
        if (cancelled) return;
        if (!ws) {
          setLinkedWorksheet(null);
          setRouteContentError('Worksheet không tồn tại hoặc tài khoản của bạn chưa thuộc lớp học này.');
          return;
        }
        setLinkedWorksheet(ws);
        setSelectedClassId(route.classId!);
      })
      .catch(() => {
        if (!cancelled) {
          setLinkedWorksheet(null);
          setRouteContentError('Chỉ học sinh đang theo học trong lớp mới được mở Worksheet này.');
        }
      })
      .finally(() => {
        if (!cancelled) setRouteContentLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [route.view, route.classId, route.worksheetId, authReady, user]);

  const activeAssignment = useMemo<TeacherAssignment | null>(() => {
    if (!route.assignmentId) return null;
    return (
      assignments.find(
        (a) => a.id === route.assignmentId && (!route.classId || a.classId === route.classId)
      ) || linkedAssignment
    );
  }, [route.assignmentId, route.classId, assignments, linkedAssignment]);

  const resolvedDeckResult = useMemo<{
    deck: VocabDeck | null;
    notFound: boolean;
    requiresAuth?: boolean;
  }>(() => {
    if (route.assignmentId) {
      if (!authReady) {
        return { deck: null, notFound: false };
      }
      if (!user || !user.emailVerified) {
        return { deck: null, notFound: false, requiresAuth: true };
      }
      if (activeAssignment) {
        return {
          deck: {
            id: activeAssignment.id,
            title: activeAssignment.title,
            subtitle: activeAssignment.subtitle,
            isCustom: true,
            items: activeAssignment.items,
          },
          notFound: false,
        };
      }
      const lookupKey = `${route.classId || 'all'}::${route.assignmentId}`;
      if (assignmentLoading || resolvedAssignmentKey !== lookupKey) {
        return { deck: null, notFound: false };
      }
      return { deck: null, notFound: true };
    }

    if (route.classId && route.lessonId) {
      if (!authReady) {
        return { deck: null, notFound: false };
      }
      if (!user || !user.emailVerified) {
        return { deck: null, notFound: false, requiresAuth: true };
      }
      if (routeContentLoading) {
        return { deck: null, notFound: false };
      }
      if (
        linkedLesson &&
        linkedLesson.id === route.lessonId &&
        linkedLesson.vocabItems.length > 0
      ) {
        return {
          deck: {
            id: `lesson-${linkedLesson.id}`,
            title: `${linkedLesson.unitLabel ? `${linkedLesson.unitLabel} · ` : ''}${linkedLesson.title}`,
            subtitle: linkedLesson.summary || `${linkedLesson.vocabItems.length} từ vựng bài học`,
            isCustom: true,
            items: linkedLesson.vocabItems,
          },
          notFound: false,
        };
      }
      return { deck: null, notFound: true };
    }

    if (!route.deckId) {
      return { deck: null, notFound: false };
    }

    if (studyOverrideDeck && studyOverrideDeck.id === route.deckId) {
      return { deck: studyOverrideDeck, notFound: false };
    }

    const builtInMatch = DEFAULT_DECKS.find((d) => d.id === route.deckId);
    if (builtInMatch) {
      return { deck: builtInMatch, notFound: false };
    }

    if (route.encodedData) {
      const decoded = decodeDeckPayload(route.encodedData, route.deckId);
      if (decoded) {
        return { deck: decoded, notFound: false };
      }
    }

    const localMatch = customDecks.find((d) => d.id === route.deckId);
    if (localMatch) {
      return { deck: localMatch, notFound: false };
    }

    return { deck: null, notFound: true };
  }, [
    route.assignmentId,
    route.classId,
    route.lessonId,
    route.deckId,
    route.encodedData,
    studyOverrideDeck,
    customDecks,
    authReady,
    assignmentLoading,
    resolvedAssignmentKey,
    routeContentLoading,
    linkedLesson,
    user,
    activeAssignment,
  ]);

  const activeDeck = resolvedDeckResult.deck;

  const orderedItems = useMemo(() => {
    if (!activeDeck) return [];
    if (sessionItems) return sessionItems;
    return shuffled ? shuffleArray(activeDeck.items) : [...activeDeck.items];
  }, [activeDeck, shuffled, shuffleSeed, sessionItems]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.customDecks, JSON.stringify(customDecks));
    } catch {
      // ignore storage quota errors
    }
  }, [customDecks]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.mastery, JSON.stringify(masteryMap));
    } catch {
      // ignore
    }
  }, [masteryMap]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.bestScores, JSON.stringify(bestScores));
    } catch {
      // ignore
    }
  }, [bestScores]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.settings,
        JSON.stringify({ direction, autoSpeak })
      );
    } catch {
      // ignore
    }
  }, [direction, autoSpeak]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.lastDeckId, JSON.stringify(lastDeckId));
    } catch {
      // ignore
    }
  }, [lastDeckId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.companion, JSON.stringify(companion));
    } catch {
      // ignore
    }
  }, [companion]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.grammarProgress, JSON.stringify(grammarProgress));
    } catch {
      // ignore
    }
  }, [grammarProgress]);

  const resetSession = (customSubset: VocabItem[] | null = null) => {
    setSessionItems(customSubset);
    setShuffleSeed((prev) => prev + 1);
    setCurrentIndex(0);
    setScore(0);
    setStreak(0);
    setAnsweredIds({});
  };

  const navigateTo = (url: string, initialMode: PracticeMode = 'typing') => {
    window.history.pushState({}, '', url);
    const nextRoute = readAppRoute();
    setRoute(nextRoute);
    resetSession(null);
    setPart1View('sheet');
    setMode(nextRoute.lessonPracticeMode || initialMode);
    window.scrollTo({ top: 0 });
  };

  const openDeck = (deck: VocabDeck, initialMode: PracticeMode = 'typing') => {
    const keepOverride =
      deck.id.startsWith('lesson-') ||
      deck.id.startsWith('srs-review-') ||
      deck.id.startsWith('weak-review-') ||
      deck.id.startsWith('bubo-arena-');
    setStudyOverrideDeck(keepOverride ? deck : null);
    setLastDeckId(deck.id);
    if (user && user.emailVerified) {
      void syncUserPreferencesToCloud(user.uid, {
        direction,
        autoSpeak,
        lastDeckId: deck.id,
      }).catch((err) => console.error(err));
    }
    navigateTo(buildDeckUrl(deck, false), initialMode);
  };

  const openAssignment = (assignment: TeacherAssignment) => {
    navigateTo(
      buildAssignmentUrl(assignment.id, false, assignment.classId),
      assignment.recommendedMode
    );
  };

  const openLesson = (lesson: ClassLesson) => {
    setSelectedClassId(lesson.classId);
    setLinkedLesson(lesson);
    setRouteContentError(null);
    navigateTo(buildLessonUrl(lesson.classId, lesson.id, false));
  };

  const openWorksheet = (worksheet: ClassWorksheet) => {
    setSelectedClassId(worksheet.classId);
    setLinkedWorksheet(worksheet);
    setRouteContentError(null);
    navigateTo(buildWorksheetUrl(worksheet.classId, worksheet.id, false));
  };

  const getClassNameLabel = useCallback(
    (classId: string): string => {
      const fromTeacher = teacherClasses.find((c) => c.id === classId);
      if (fromTeacher) return fromTeacher.name;
      const fromMembership = studentMemberships.find((m) => m.classId === classId);
      if (fromMembership) return fromMembership.className;
      return 'Lớp học Flyers';
    },
    [teacherClasses, studentMemberships]
  );

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (error: unknown) {
      console.error('Google sign-in failed:', error);
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-blocked') {
        setAuthError('Trình duyệt đã chặn cửa sổ đăng nhập. Vui lòng cho phép popup rồi thử lại.');
      } else if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setAuthError(
          host
            ? `Tên miền hiện tại (${host}) chưa được cấp phép đăng nhập trong Firebase Auth (auth/unauthorized-domain). Hãy thêm "${host}" vào Firebase Console → Authentication → Settings → Authorized domains.`
            : 'Tên miền hiện tại chưa được cấp phép đăng nhập trong Firebase Auth (auth/unauthorized-domain).'
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'Phương thức Google Sign-In chưa được bật trong Firebase Authentication (auth/operation-not-allowed).'
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthError(
          'Không kết nối được tới máy chủ đăng nhập Google. Vui lòng kiểm tra mạng hoặc trình chặn nội dung.'
        );
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setAuthError(
          code
            ? `Đăng nhập Google không thành công (${code}). Vui lòng thử lại.`
            : 'Đăng nhập Google không thành công. Vui lòng thử lại.'
        );
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleConnectClassroomSync = async () => {
    if (!classroomEnabled) return;
    setClassroomSyncBusy(true);
    setAuthError(null);
    try {
      await googleSignIn();
    } catch (error: unknown) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-blocked') {
        setAuthError('Trình duyệt đã chặn cửa sổ kết nối. Vui lòng cho phép popup rồi thử lại.');
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setAuthError(
          'Không thể đồng bộ Google Classroom do tài khoản chưa nằm trong danh sách kiểm thử hoặc chưa cấp quyền.'
        );
      }
    } finally {
      setClassroomSyncBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signOutUser();
    } catch {
      setAuthError('Không thể đăng xuất lúc này. Vui lòng thử lại.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCompleteJoin = async (invite: ClassInvitePreview) => {
    if (!user || !user.emailVerified) return;
    await joinClassWithInvite(user, invite);
    const updatedMemberships = await loadStudentMemberships(user.uid);
    setStudentMemberships(updatedMemberships);
    const activeIds = updatedMemberships
      .filter((m) => m.status === 'active')
      .map((m) => m.classId);
    const updatedAssignments = await loadAssignmentsForRole(false, activeIds);
    setAssignments(updatedAssignments);
    setSelectedClassId(invite.classId);
    setPendingInvite(null);
    if (route.joinCode) {
      window.history.replaceState({}, '', buildHomeUrl(false));
      setRoute(readAppRoute());
    }
  };

  const handleJoinByCode = async (rawCode: string) => {
    if (!user || !user.emailVerified) return;
    setJoinBusy(true);
    setJoinError(null);
    try {
      const invite = await lookupClassInviteByCode(rawCode);
      if (!invite) {
        setJoinError('Không tìm thấy mã lớp hợp lệ hoặc lớp học đã lưu trữ.');
        return;
      }
      await handleCompleteJoin(invite);
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : 'Không thể tham gia lớp học lúc này.'
      );
    } finally {
      setJoinBusy(false);
    }
  };

  const handleConfirmPendingInvite = async () => {
    if (!pendingInvite || !user || !user.emailVerified) return;
    setJoinBusy(true);
    setJoinError(null);
    try {
      await handleCompleteJoin(pendingInvite);
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : 'Không thể tham gia lớp học lúc này.'
      );
    } finally {
      setJoinBusy(false);
    }
  };

  const handleDismissPendingInvite = () => {
    setPendingInvite(null);
    if (route.joinCode) {
      window.history.replaceState({}, '', buildHomeUrl(false));
      setRoute(readAppRoute());
    }
  };

  const pushDeckProgressIfSignedIn = (
    deck: VocabDeck,
    nextMasteryMap: Record<string, boolean>,
    nextBestScore: number
  ) => {
    if (!user || !user.emailVerified) return;
    const masteredIds = deck.items
      .filter((item) => nextMasteryMap[item.id])
      .map((item) => item.id);
    void syncDeckProgressToCloud(user.uid, deck.id, masteredIds, nextBestScore).catch((err) =>
      console.error(err)
    );
    if (activeAssignment && activeAssignment.id === deck.id && activeAssignment.status === 'open') {
      void syncAssignmentSubmissionToCloud(
        user,
        activeAssignment,
        masteredIds,
        nextBestScore
      ).catch((err) => console.error(err));
    }
  };

  const recordCompletedStudyMilestone = useCallback(
    (completeActivePlan = false) => {
      const currentSession = readTutorSession();
      const nextCompleted = currentSession.completedSessions + 1;
      const nextSession = {
        ...currentSession,
        plan: completeActivePlan ? null : currentSession.plan,
        stepIndex: completeActivePlan ? 0 : currentSession.stepIndex,
        completedSessions: nextCompleted,
        lastCompletedAt: Date.now(),
        swap34: completeActivePlan ? false : currentSession.swap34,
        teaseBucket: completeActivePlan ? [] : currentSession.teaseBucket,
      };
      writeTutorSession(nextSession);

      const milestone = detectUnnotifiedSpeciesUnlock(nextCompleted);
      if (milestone) {
        markSpeciesUnlockNotified(milestone.species);
        emitSpeciesUnlockMilestone(milestone);
        emitAssistantPulse('dance', milestone.message, 15, 'levelup');
      }
    },
    [emitAssistantPulse]
  );

  const rewardCompanion = useCallback(
    (options: {
      xpAmount: number;
      taskId?: string;
      markLessonReadId?: string;
      countAsDailyTask?: boolean;
    }) => {
      setCompanion((prev) => {
        const { nextState, xpEarned, leveledUpTo } = applyStudyReward(prev, options);
        if (leveledUpTo) {
          emitPetLevelUp(leveledUpTo, nextState.companionName);
          emitAssistantPulse(
            'dance',
            `Tuyệt vời! Bạn vừa thăng lên Cấp ${leveledUpTo}!`,
            25,
            'levelup'
          );
        } else if (xpEarned > 0) {
          emitAssistantPulse(
            'celebrate',
            `+${xpEarned} XP cho ${nextState.companionName}! Giỏi lắm!`,
            12
          );
        }
        if (user && user.emailVerified) {
          void syncCompanionStateToCloud(user.uid, nextState).catch((err) =>
            console.error(err)
          );
        }
        return nextState;
      });
    },
    [user, emitAssistantPulse]
  );

  const rewardVocabMastery = useCallback(
    (
      deck: VocabDeck,
      newlyMasteredItemId: string | null,
      nextMastery: Record<string, boolean>,
      options?: { celebrateOnAllMastered?: boolean }
    ) => {
      const todayKey = getLocalDateKey();
      const allMastered =
        deck.items.length > 0 && deck.items.every((item) => nextMastery[item.id]);

      if (options?.celebrateOnAllMastered && allMastered && newlyMasteredItemId) {
        emitDeckCelebration({
          deckTitle: deck.title,
          score: deck.items.length,
          total: deck.items.length,
          isPerfect: true,
          headline: 'Hoàn thành xuất sắc 100%!',
          subtitle: 'Xuất sắc! Bạn đã thuộc 100% từ vựng trong bộ này!',
        });
      }

      const isFirstDeckComplete =
        allMastered && !companion.rewardedTaskIds.includes(`deck-complete-${deck.id}`);
      if (isFirstDeckComplete) {
        recordCompletedStudyMilestone(deck.id === 'bubo-tutor-session');
      }

      setCompanion((prev) => {
        let working = prev;
        let changed = false;
        let maxLeveledUpTo: number | null = null;
        const deckCompleteId = `deck-complete-${deck.id}`;
        const willCelebrateDeckComplete =
          allMastered && !working.rewardedTaskIds.includes(deckCompleteId);

        if (newlyMasteredItemId) {
          const resWord = applyStudyReward(working, {
            xpAmount: 5,
            taskId: `word-${newlyMasteredItemId}`,
            countAsDailyTask: false,
          });
          working = resWord.nextState;
          changed = true;
          if (resWord.leveledUpTo) maxLeveledUpTo = resWord.leveledUpTo;
          grantPetCareRewards({
            treats: 1,
            happinessDelta: 6,
            caption: 'Thuộc từ mới! +1 Bánh sao cho ăn',
            source: 'study',
          });
        }

        const deckDayTaskId = `deck-day-${deck.id}-${todayKey}`;
        if (!working.rewardedTaskIds.includes(deckDayTaskId)) {
          const resDeckDay = applyStudyReward(working, {
            xpAmount: 10,
            taskId: deckDayTaskId,
            countAsDailyTask: true,
          });
          working = resDeckDay.nextState;
          changed = true;
          if (resDeckDay.leveledUpTo) {
            maxLeveledUpTo = Math.max(maxLeveledUpTo ?? 0, resDeckDay.leveledUpTo);
          }
        }

        if (willCelebrateDeckComplete) {
          const resComplete = applyStudyReward(working, {
            xpAmount: 30,
            taskId: deckCompleteId,
            countAsDailyTask: true,
          });
          working = resComplete.nextState;
          changed = true;
          if (resComplete.leveledUpTo) {
            maxLeveledUpTo = Math.max(maxLeveledUpTo ?? 0, resComplete.leveledUpTo);
          }
          grantPetCareRewards({
            treats: 2,
            pats: 2,
            dances: 1,
            happinessDelta: 15,
            satietyDelta: 10,
            caption: 'Xong bộ từ! +2 Cho ăn, +2 Xoa đầu, +1 Nhảy!',
            source: 'study',
          });
        }

        if (maxLeveledUpTo) {
          emitPetLevelUp(maxLeveledUpTo, working.companionName);
          emitAssistantPulse(
            'dance',
            `Tuyệt vời! Bạn vừa thăng lên Cấp ${maxLeveledUpTo}!`,
            25,
            'levelup'
          );
        } else if (willCelebrateDeckComplete) {
          emitAssistantPulse(
            'dance',
            `Xuất sắc! Hoàn thành 100% bộ từ "${deck.title}"!`,
            25,
            'deck_complete'
          );
        }

        if (changed && user && user.emailVerified) {
          void syncCompanionStateToCloud(user.uid, working).catch((err) =>
            console.error(err)
          );
        }
        return changed ? working : prev;
      });
    },
    [user, companion.rewardedTaskIds, emitAssistantPulse, recordCompletedStudyMilestone]
  );

  const handleUpdateCompanionProfile = useCallback(
    (type: CompanionType, name: string) => {
      const cleanName = name.trim().slice(0, 40) || 'Bubo';
      setCompanion((prev) => {
        const nextState: CloudCompanionState = {
          ...prev,
          companionType: type,
          companionName: cleanName,
        };
        if (user && user.emailVerified) {
          void syncCompanionStateToCloud(user.uid, nextState).catch((err) =>
            console.error(err)
          );
        }
        return nextState;
      });
    },
    [user]
  );

  const handleRecordGrammarProgress = useCallback(
    (
      topicId: string,
      correctCount: number,
      totalCount: number,
      passed: boolean,
      xpReward?: number
    ) => {
      setGrammarProgress((prev) => {
        const current = prev[topicId];
        return {
          ...prev,
          [topicId]: {
            bestCorrect: Math.max(current?.bestCorrect || 0, correctCount),
            totalExercises: totalCount,
            completed: Boolean(current?.completed || passed),
          },
        };
      });
      if (passed) {
        const gramTaskId = `gram-${topicId}`;
        if (!companion.rewardedTaskIds.includes(gramTaskId)) {
          recordCompletedStudyMilestone(false);
        }
        const earnedXp =
          typeof xpReward === 'number' && Number.isFinite(xpReward)
            ? Math.max(5, Math.min(200, Math.round(xpReward)))
            : 30;
        rewardCompanion({
          xpAmount: earnedXp,
          taskId: gramTaskId,
          countAsDailyTask: true,
        });
        grantPetCareRewards({
          treats: 2,
          pats: 2,
          dances: 1,
          happinessDelta: 15,
          caption: 'Xong Ngữ pháp! +2 Cho ăn, +2 Xoa đầu, +1 Nhảy!',
          source: 'study',
        });
      } else if (correctCount > 0) {
        rewardCompanion({
          xpAmount: 10,
          taskId: `gram-try-${getLocalDateKey()}`,
          countAsDailyTask: true,
        });
        grantPetCareRewards({
          pats: 1,
          happinessDelta: 8,
          caption: 'Luyện ngữ pháp tốt lắm! +1 Xoa đầu!',
          source: 'study',
        });
      }
    },
    [companion.rewardedTaskIds, recordCompletedStudyMilestone, rewardCompanion]
  );

  const handleResult = (itemId: string, isCorrect: boolean) => {
    if (!activeDeck) return;
    setAnsweredIds((prev) => ({
      ...prev,
      [itemId]: isCorrect ? 'correct' : 'wrong',
    }));

    const item = activeDeck.items.find((i) => i.id === itemId);
    if (item) {
      const skillMode =
        mode === 'dictation' ? 'dictation' : mode === 'choice' ? 'choice' : 'typing';
      recordVocabSignal(user?.uid, item, isCorrect, skillMode);
      recordSrsReview(user?.uid, item, isCorrect ? (skillMode === 'choice' ? 4 : 5) : 1);
    }

    if (isCorrect) {
      const wasMastered = Boolean(masteryMap[itemId]);
      const nextScore = score + 1;
      const nextStreak = streak + 1;
      setScore(nextScore);
      setStreak(nextStreak);
      const nextMastery = { ...masteryMap, [itemId]: true };
      setMasteryMap(nextMastery);
      const currentBest = bestScores[activeDeck.id] || 0;
      const nextBest = nextScore > currentBest ? nextScore : currentBest;
      if (nextScore > currentBest) {
        setBestScores((prev) => ({ ...prev, [activeDeck.id]: nextScore }));
      }
      pushDeckProgressIfSignedIn(activeDeck, nextMastery, nextBest);
      rewardVocabMastery(activeDeck, wasMastered ? null : itemId, nextMastery);
      if (nextStreak >= 3 && nextStreak % 3 === 0) {
        grantPetCareRewards({
          pats: 1,
          dances: 1,
          happinessDelta: 12,
          caption: `Chuỗi ${nextStreak} câu đúng! +1 Xoa đầu, +1 Nhảy!`,
          source: 'study',
        });
        emitAssistantPulse(
          'dance',
          `Chuỗi ${nextStreak} câu đúng liên tiếp! Thưởng +1 Xoa đầu & +1 Nhảy!`,
          14
        );
      } else {
        emitAssistantPulse('celebrate', 'Chính xác rồi! Giỏi quá đi!', 8);
      }
    } else {
      setStreak(0);
      emitAssistantPulse(
        'think',
        'Suýt nữa đúng rồi! Bấm Gợi ý nếu cần mình giúp nha.',
        -6
      );
    }
  };

  const handlePart1SheetSubmit = (
    correctItemIds: string[],
    _totalCount: number,
    scorePercent: number
  ) => {
    if (!activeDeck) return;
    const correctSet = new Set(correctItemIds);
    const nextAnswered: Record<string, 'correct' | 'wrong'> = {};
    const nextMastery = { ...masteryMap };
    let firstNewMasteredId: string | null = null;

    for (const item of activeDeck.items) {
      const isCorrect = correctSet.has(item.id);
      recordVocabSignal(user?.uid, item, isCorrect, 'dictation');
      recordSrsReview(user?.uid, item, isCorrect ? 5 : 1);
      if (isCorrect) {
        nextAnswered[item.id] = 'correct';
        if (!nextMastery[item.id] && !firstNewMasteredId) {
          firstNewMasteredId = item.id;
        }
        nextMastery[item.id] = true;
      } else {
        nextAnswered[item.id] = 'wrong';
      }
    }

    const nextScore = correctItemIds.length;
    setAnsweredIds(nextAnswered);
    setScore(nextScore);
    setStreak(nextScore);
    setMasteryMap(nextMastery);

    const currentBest = bestScores[activeDeck.id] || 0;
    const nextBest = Math.max(currentBest, nextScore);
    if (nextBest > currentBest) {
      setBestScores((prev) => ({ ...prev, [activeDeck.id]: nextBest }));
    }

    pushDeckProgressIfSignedIn(activeDeck, nextMastery, nextBest);
    if (activeDeck.items.length > 0) {
      const isPerfect = scorePercent === 100;
      emitDeckCelebration({
        deckTitle: activeDeck.title,
        score: correctItemIds.length,
        total: activeDeck.items.length,
        isPerfect,
        headline: isPerfect ? 'Hoàn thành xuất sắc 100%!' : 'Hoàn thành bài Part 1!',
        subtitle: isPerfect
          ? `Xuất sắc! Hoàn thành 100% (${correctItemIds.length}/${activeDeck.items.length}) bài Part 1!`
          : `Chúc mừng! Hoàn thành ${correctItemIds.length}/${activeDeck.items.length} từ (${scorePercent}%) bài Part 1!`,
      });
    }
    rewardVocabMastery(activeDeck, firstNewMasteredId, nextMastery, {
      celebrateOnAllMastered: false,
    });

    if (scorePercent >= 50) {
      const part1TaskId = `part1-submit-${activeDeck.id}`;
      if (!companion.rewardedTaskIds.includes(part1TaskId)) {
        recordCompletedStudyMilestone(false);
      }
      rewardCompanion({
        xpAmount: 25,
        taskId: part1TaskId,
        countAsDailyTask: true,
      });
      grantPetCareRewards({
        treats: 2,
        pats: 2,
        dances: 1,
        happinessDelta: 15,
        caption: 'Hoàn thành Part 1! +2 Cho ăn, +2 Xoa đầu, +1 Nhảy!',
        source: 'study',
      });
    } else {
      emitAssistantPulse(
        'think',
        `Đạt ${scorePercent}% rồi — luyện thêm vài từ chưa đúng nhé!`,
        -5
      );
    }
  };

  const handleMarkMastery = (
    itemId: string,
    mastered: boolean,
    celebrateOnComplete = false
  ) => {
    const wasMastered = Boolean(masteryMap[itemId]);
    const nextMastery = { ...masteryMap, [itemId]: mastered };
    setMasteryMap(nextMastery);
    if (activeDeck) {
      const item = activeDeck.items.find((i) => i.id === itemId);
      if (item) {
        recordSrsReview(user?.uid, item, mastered ? 4 : 2);
      }
      pushDeckProgressIfSignedIn(activeDeck, nextMastery, bestScores[activeDeck.id] || 0);
      if (mastered) {
        rewardVocabMastery(activeDeck, wasMastered ? null : itemId, nextMastery, {
          celebrateOnAllMastered: celebrateOnComplete,
        });
      }
    }
  };

  const handleToggleMastery = (itemId: string) => {
    const nextValue = !masteryMap[itemId];
    handleMarkMastery(itemId, nextValue, true);
  };

  const handleRefreshTeacherData = async (classesOverride?: Classroom[]) => {
    const classes = classesOverride || (await loadTeacherClasses());
    setTeacherClasses(classes);
    const classIds = classes.map((c) => c.id);
    const targetClassId =
      selectedClassId && classIds.includes(selectedClassId) ? selectedClassId : classIds[0] || '';
    setSelectedClassId(targetClassId);
    const [updatedAssignments, lessons, worksheets] = await Promise.all([
      loadAssignmentsForRole(true, classIds),
      targetClassId ? loadClassLessons(targetClassId, true) : Promise.resolve([]),
      targetClassId ? loadClassWorksheets(targetClassId, true) : Promise.resolve([]),
    ]);
    setAssignments(updatedAssignments);
    if (targetClassId) {
      setClassLessons(lessons);
      setClassWorksheets(worksheets);
    }
  };

  const handleToggleClassroomEnabled = async (nextEnabled: boolean) => {
    setClassroomEnabled(nextEnabled);
    if (!nextEnabled) {
      setClassroomTasks([]);
    }
    if (user && role === 'teacher') {
      await saveAppIntegrationSettings(user, nextEnabled);
    }
  };

  const handleSeedClassCurriculum = async (classId: string) => {
    if (!user || role !== 'teacher') return;
    const targetClass = teacherClasses.find((c) => c.id === classId);
    if (!targetClass) return;
    setSeedingClassCurriculum(true);
    try {
      await seedStarterCurriculumForClass(user, targetClass);
      localStorage.setItem('auto_seeded_fly_q3vq_v1', 'true');
      const classIds = teacherClasses.map((c) => c.id);
      const [lessons, worksheets, updatedAssignments] = await Promise.all([
        loadClassLessons(classId, true),
        loadClassWorksheets(classId, true),
        loadAssignmentsForRole(true, classIds),
      ]);
      if (selectedClassId === classId) {
        setClassLessons(lessons);
        setClassWorksheets(worksheets);
      }
      setAssignments(updatedAssignments);
    } finally {
      setSeedingClassCurriculum(false);
    }
  };

  const handleSaveAssignment = async (payload: {
    id: string;
    classId: string;
    className: string;
    lessonId?: string;
    title: string;
    subtitle: string;
    recommendedMode: AssignmentMode;
    dueDate: string;
    status: 'open' | 'closed';
    items: VocabItem[];
  }) => {
    if (!user) return;
    await saveAssignmentToCloud(user, payload);
    const classIds = teacherClasses.map((c) => c.id);
    if (payload.classId !== 'all' && !classIds.includes(payload.classId)) {
      classIds.push(payload.classId);
    }
    const updated = await loadAssignmentsForRole(role === 'teacher', classIds);
    setAssignments(updated);
  };

  const handleDeleteAssignment = async (assignment: TeacherAssignment) => {
    await deleteAssignmentFromCloud(assignment.id, assignment.classId);
    setAssignments((prev) =>
      prev.filter((a) => !(a.id === assignment.id && a.classId === assignment.classId))
    );
  };

  const handlePracticeWordFromBank = (index: number) => {
    setSessionItems(null);
    setShuffled(false);
    setCurrentIndex(index);
    setMode('typing');
  };

  const handleSaveCustomDeck = (deck: VocabDeck, isEdit: boolean) => {
    setCustomDecks((prev) => {
      if (isEdit) {
        return prev.map((d) => (d.id === deck.id ? deck : d));
      }
      return [deck, ...prev];
    });
    if (user && user.emailVerified) {
      void saveCustomDeckToCloud(user.uid, deck).catch((err) => console.error(err));
    }
  };

  const handleDeleteCustomDeck = (deckId: string) => {
    setCustomDecks((prev) => prev.filter((d) => d.id !== deckId));
    if (user && user.emailVerified) {
      void deleteCustomDeckFromCloud(user.uid, deckId).catch((err) => console.error(err));
    }
  };
  void handleSaveCustomDeck;
  void handleDeleteCustomDeck;

  const isTeacherAccount = Boolean(user && user.emailVerified && role === 'teacher');
  const returnHomeUrl = isTeacherAccount ? buildAdminUrl(false) : buildHomeUrl(false);
  const returnHomeLabel = isTeacherAccount ? 'Cổng Giáo viên' : 'Về thế giới 3D';
  const returnButtonText = isTeacherAccount ? 'Quay lại Cổng Giáo viên' : 'Về Thế giới 3D';

  const activeReviewClassId = route.classId || selectedClassId;
  const activeReviewClassInfo = useMemo(() => {
    if (!activeReviewClassId) return null;
    if (role === 'teacher') {
      const cls = teacherClasses.find((c) => c.id === activeReviewClassId);
      return cls
        ? { id: cls.id, name: cls.name, subtitle: cls.gradeLevel || cls.description || '' }
        : null;
    }
    const mem = studentMemberships.find(
      (m) => m.classId === activeReviewClassId && m.status === 'active'
    );
    return mem ? { id: mem.classId, name: mem.className, subtitle: mem.teacherName } : null;
  }, [activeReviewClassId, role, teacherClasses, studentMemberships]);

  const visibleReviewLessons = useMemo(
    () =>
      role === 'teacher'
        ? classLessons
        : classLessons.filter((l) => l.status === 'published'),
    [classLessons, role]
  );

  const scopedReviewAssignments = useMemo(() => {
    if (!activeReviewClassId) return [];
    return assignments.filter(
      (a) => a.classId === activeReviewClassId && (role === 'teacher' || a.status === 'open')
    );
  }, [assignments, activeReviewClassId, role]);

  const hasActiveSelectedClass = useMemo(() => {
    if (!selectedClassId) return false;
    if (role === 'teacher') {
      return teacherClasses.some((c) => c.id === selectedClassId);
    }
    return studentMemberships.some(
      (m) => m.classId === selectedClassId && m.status === 'active'
    );
  }, [selectedClassId, role, teacherClasses, studentMemberships]);

  const effectiveGrammarTopics = useMemo(() => {
    if (role === 'teacher') {
      if (!selectedClassId) return FLYERS_GRAMMAR_TOPICS;
      return mergeClassGrammarTopics(FLYERS_GRAMMAR_TOPICS, classGrammarTopics, true);
    }

    const activeForGrammar =
      route.view === 'grammar' || route.view === 'review'
        ? Boolean(activeReviewClassInfo)
        : hasActiveSelectedClass;
    if (!activeForGrammar) return [];

    const mergedAll = mergeClassGrammarTopics(
      FLYERS_GRAMMAR_TOPICS,
      classGrammarTopics,
      true
    );
    const byId = new Map<string, ClassGrammarTopic>();

    // Include explicitly published class grammar topics (custom or customized)
    for (const saved of classGrammarTopics) {
      if (saved.status === 'published') {
        const match =
          mergedAll.find((t) => t.id === saved.id) ||
          mergedAll.find((t) => t.sourceBuiltInId === (saved.sourceBuiltInId || saved.id));
        if (match) {
          byId.set(match.id, match);
        }
      }
    }

    // Include grammar topics linked to or matched by this class's published lessons
    for (const lesson of visibleReviewLessons) {
      const matched = matchGrammarTopicForLessonText(
        `${lesson.unitLabel || ''} ${lesson.title} ${lesson.summary || ''}\n${lesson.content}`,
        mergedAll
      ) as ClassGrammarTopic;
      if (matched && matched.status === 'published') {
        byId.set(matched.id, matched);
      }
    }

    return Array.from(byId.values()).sort(
      (a, b) => a.order - b.order || a.viTitle.localeCompare(b.viTitle, 'vi')
    );
  }, [
    role,
    selectedClassId,
    classGrammarTopics,
    route.view,
    activeReviewClassInfo,
    hasActiveSelectedClass,
    visibleReviewLessons,
  ]);

  const classScopedDecks = useMemo<VocabDeck[]>(() => {
    if (role === 'teacher') {
      return [...customDecks, ...DEFAULT_DECKS];
    }
    if (!hasActiveSelectedClass && !activeReviewClassInfo) {
      return [];
    }
    const decks: VocabDeck[] = [];
    const lessonIdsWithDeck = new Set<string>();
    for (const lesson of visibleReviewLessons) {
      if (lesson.vocabItems.length > 0) {
        lessonIdsWithDeck.add(lesson.id);
        decks.push({
          id: `lesson-${lesson.id}`,
          title: `${lesson.unitLabel ? `${lesson.unitLabel} · ` : ''}${lesson.title}`,
          subtitle: lesson.summary || `${lesson.vocabItems.length} từ vựng bài học`,
          isCustom: true,
          items: lesson.vocabItems,
        });
      }
    }
    for (const asg of scopedReviewAssignments) {
      if (asg.items.length === 0) continue;
      if (asg.lessonId && lessonIdsWithDeck.has(asg.lessonId)) continue;
      decks.push({
        id: `asg-${asg.id}`,
        title: asg.title,
        subtitle: asg.subtitle || `Bài tập lớp · ${asg.items.length} từ`,
        isCustom: true,
        items: asg.items,
      });
    }
    return [...customDecks, ...decks];
  }, [
    role,
    customDecks,
    hasActiveSelectedClass,
    activeReviewClassInfo,
    visibleReviewLessons,
    scopedReviewAssignments,
  ]);

  const assistantGuidance = useMemo(() => {
    const activeCls =
      role === 'teacher'
        ? teacherClasses.find((c) => c.id === selectedClassId)
        : studentMemberships.find(
            (m) => m.classId === selectedClassId && m.status === 'active'
          );
    const scopedAsgs = selectedClassId
      ? assignments.filter(
          (a) => a.classId === selectedClassId && (role === 'teacher' || a.status === 'open')
        )
      : [];
    const generalAsgs =
      role === 'teacher' || Boolean(activeCls)
        ? assignments.filter(
            (a) => a.classId === 'all' && (role === 'teacher' || a.status === 'open')
          )
        : [];
    const fallbackContinueDeck =
      classScopedDecks.find((d) => d.id === lastDeckId) || classScopedDecks[0];

    return computeLearningPathGuidance({
      user,
      hasActiveClass: Boolean(activeCls),
      className: activeCls
        ? 'name' in activeCls
          ? activeCls.name
          : activeCls.className
        : undefined,
      lessons: visibleReviewLessons,
      worksheets:
        role === 'teacher'
          ? classWorksheets
          : classWorksheets.filter((w) => w.status === 'published'),
      classAssignments: scopedAsgs,
      generalAssignments: generalAsgs,
      worksheetSubmissions,
      masteryMap,
      companion,
      grammarTopics: effectiveGrammarTopics,
      grammarProgress,
      continueDeck: fallbackContinueDeck,
    });
  }, [
    role,
    teacherClasses,
    studentMemberships,
    selectedClassId,
    assignments,
    user,
    visibleReviewLessons,
    classWorksheets,
    worksheetSubmissions,
    masteryMap,
    companion,
    effectiveGrammarTopics,
    grammarProgress,
    classScopedDecks,
    lastDeckId,
    srsRevision,
  ]);

  const assistantVocabPool = useMemo<VocabItem[]>(() => {
    if (activeDeck && activeDeck.items.length >= 3) return activeDeck.items;
    const lessonItems = visibleReviewLessons.flatMap((l) => l.vocabItems);
    if (lessonItems.length >= 3) return lessonItems;
    const asgItems = scopedReviewAssignments.flatMap((a) => a.items);
    if (asgItems.length >= 3) return asgItems;
    return DEFAULT_DECKS[0]?.items || [];
  }, [activeDeck, visibleReviewLessons, scopedReviewAssignments]);

  const handleAssistantGuidanceAction = useCallback(() => {
    switch (assistantGuidance.actionKind) {
      case 'signin':
        void handleSignIn();
        break;
      case 'focus-join':
        void import('./utils/petBridge').then(({ setActiveHomeTab }) => {
          setActiveHomeTab('classroom');
          window.setTimeout(() => {
            document.getElementById('my-classroom')?.scrollIntoView({ behavior: 'smooth' });
          }, 120);
        });
        break;
      case 'lesson':
        if (assistantGuidance.targetLesson) openLesson(assistantGuidance.targetLesson);
        break;
      case 'grammar':
        navigateTo(
          buildGrammarUrl(
            assistantGuidance.targetGrammarTopicId,
            false,
            selectedClassId || undefined
          )
        );
        break;
      case 'worksheet':
        if (assistantGuidance.targetWorksheet) {
          openWorksheet(assistantGuidance.targetWorksheet);
        }
        break;
      case 'assignment':
        if (assistantGuidance.targetAssignment) {
          openAssignment(assistantGuidance.targetAssignment);
        }
        break;
      case 'review-part1':
        navigateTo(buildReviewUrl('part1', undefined, false, selectedClassId || undefined));
        break;
      case 'review-part2':
        navigateTo(buildReviewUrl('part2', undefined, false, selectedClassId || undefined));
        break;
      case 'minigame':
        if (assistantGuidance.targetDeck) openDeck(assistantGuidance.targetDeck, 'game');
        break;
      case 'srs-review':
        if (assistantGuidance.targetDeck) openDeck(assistantGuidance.targetDeck, 'typing');
        break;
      case 'warmup-deck':
        if (assistantGuidance.targetDeck) openDeck(assistantGuidance.targetDeck, 'typing');
        break;
    }
  }, [assistantGuidance, selectedClassId]);

  const openMinigameWithFallback = useCallback(
    (gameId: SelectedMinigameId) => {
      const bestExistingDeck =
        (activeDeck && activeDeck.items.length >= 4 ? activeDeck : null) ||
        (assistantGuidance.targetDeck && assistantGuidance.targetDeck.items.length >= 4
          ? assistantGuidance.targetDeck
          : null) ||
        classScopedDecks.find((d) => d.id === lastDeckId && d.items.length >= 4) ||
        classScopedDecks.find((d) => d.items.length >= 4) ||
        null;

      const fallbackItems =
        assistantVocabPool.length >= 4 ? assistantVocabPool : DEFAULT_DECKS[0].items;
      const chosenDeck: VocabDeck = bestExistingDeck || {
        id: 'bubo-arena-vocab',
        title: 'Đấu trường Từ vựng cùng Bubo',
        subtitle: `${fallbackItems.length} từ vựng luyện tập`,
        isCustom: true,
        items: fallbackItems,
      };

      setRequestedMinigame({ id: gameId, nonce: Date.now() });
      if (route.view === 'study' && activeDeck && activeDeck.id === chosenDeck.id) {
        setMode('game');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      openDeck(chosenDeck, 'game');
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      activeDeck,
      assistantGuidance.targetDeck,
      assistantVocabPool,
      classScopedDecks,
      lastDeckId,
      route.view,
    ]
  );

  const openMinigameRef = useRef(openMinigameWithFallback);
  openMinigameRef.current = openMinigameWithFallback;

  useEffect(() => {
    const onSelectMinigame = (ev: Event) => {
      const detail = (ev as CustomEvent<{ gameId?: SelectedMinigameId }>).detail;
      if (detail?.gameId) {
        openMinigameRef.current(detail.gameId);
      }
    };
    window.addEventListener(MINIGAME_SELECT_EVENT, onSelectMinigame);
    return () => window.removeEventListener(MINIGAME_SELECT_EVENT, onSelectMinigame);
  }, []);

  const handleAssistantNavAction = useCallback(
    (target: AssistantNavTarget) => {
      const targetDeck =
        assistantGuidance.targetDeck ||
        classScopedDecks.find((d) => d.id === lastDeckId) ||
        classScopedDecks[0] ||
        null;

      switch (target) {
        case 'next-quest':
          handleAssistantGuidanceAction();
          break;
        case 'classroom':
          void import('./utils/petBridge').then(({ setActiveHomeTab }) => {
            if (route.view !== 'home') {
              navigateTo(returnHomeUrl);
            }
            setActiveHomeTab('classroom');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          });
          break;
        case 'games':
          if (targetDeck) {
            openDeck(targetDeck, 'game');
          } else {
            void import('./utils/petBridge').then(({ setActiveHomeTab }) => {
              if (route.view !== 'home') {
                navigateTo(returnHomeUrl);
              }
              setActiveHomeTab('games');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            });
          }
          break;
        case 'grammar':
          if (effectiveGrammarTopics.length === 0 && role !== 'teacher') {
            void import('./utils/petBridge').then(({ setActiveHomeTab }) => {
              if (route.view !== 'home') {
                navigateTo(returnHomeUrl);
              }
              setActiveHomeTab('classroom');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            });
            break;
          }
          navigateTo(
            buildGrammarUrl(
              assistantGuidance.targetGrammarTopicId,
              false,
              selectedClassId || undefined
            )
          );
          break;
        case 'part1':
          navigateTo(buildReviewUrl('part1', undefined, false, selectedClassId || undefined));
          break;
        case 'part2':
          navigateTo(buildReviewUrl('part2', undefined, false, selectedClassId || undefined));
          break;
        case 'minigame':
          if (targetDeck && targetDeck.items.length >= 4) {
            openDeck(targetDeck, 'game');
          } else {
            openMinigameWithFallback('memory');
          }
          break;
        case 'game-memory':
          openMinigameWithFallback('memory');
          break;
        case 'game-boss':
          openMinigameWithFallback('boss');
          break;
        case 'game-blitz':
          openMinigameWithFallback('blitz');
          break;
        case 'game-rain':
          openMinigameWithFallback('rain');
          break;
        case 'game-scramble':
          openMinigameWithFallback('scramble');
          break;
        case 'error-drill': {
          const pool = assistantVocabPool.length > 0 ? assistantVocabPool : DEFAULT_DECKS[0].items;
          const drills = getErrorDrillItems(pool, 12);
          if (drills.length > 0) {
            const top = drills[0];
            const drillDeck: VocabDeck = {
              id: 'bubo-error-drill',
              title: 'Luyện lại từ hay nhầm / hay sai',
              subtitle: `${drills.length} từ cần khắc phục lỗi nhầm lẫn`,
              isCustom: true,
              items: drills.map((d) => d.item),
            };
            openDeck(drillDeck, 'typing');
            emitAssistantPulse(
              'think',
              top.topConfusion
                ? `Cùng sửa ngay cặp dễ nhầm "${top.item.en}" và "${top.topConfusion}" nhé!`
                : `Cùng ôn kỹ ${drills.length} từ cậu hay nhầm gần đây nhé!`,
              5
            );
          } else {
            const fallbackPool = pickSrsPrioritizedPool(user?.uid, pool, 10);
            if (fallbackPool.length > 0) {
              openDeck(
                {
                  id: 'bubo-error-drill-fallback',
                  title: 'Ôn tập từ vựng trọng tâm',
                  subtitle: `${fallbackPool.length} từ cần củng cố`,
                  isCustom: true,
                  items: fallbackPool,
                },
                'typing'
              );
              emitAssistantPulse('cheer', 'Chưa ghi nhận lỗi nhầm nào — cùng ôn nhanh từ trọng tâm nhé!', 5);
            } else {
              handleAssistantGuidanceAction();
            }
          }
          break;
        }
        case 'tutor-session': {
          const pool = assistantVocabPool.length > 0 ? assistantVocabPool : DEFAULT_DECKS[0].items;
          const inputs = collectPlanInputs({
            uid: user?.uid,
            poolItems: pool,
            masteryMap,
            patternBoost: topErrorPatternBoosts(3),
          });
          if (inputs.dueEntries.length > 0 || inputs.newItems.length > 0) {
            const session = startSession(readTutorSession(), inputs, Date.now());
            const plan = session.plan;
            if (plan) {
              const seen = new Set<string>();
              const tutorItems: VocabItem[] = [];
              for (const candidate of [plan.warmup.word, ...plan.newWords, ...plan.review.weakWords]) {
                const k = normalizeSrsWordKey(candidate.en);
                if (!k || seen.has(k)) continue;
                seen.add(k);
                tutorItems.push(candidate);
              }
              openDeck(
                {
                  id: 'bubo-tutor-session',
                  title: 'Buổi học 5 bước cùng Gia sư',
                  subtitle: `Khởi động "${plan.warmup.word.en}" + ${plan.newWords.length} từ mới`,
                  isCustom: true,
                  items: tutorItems,
                },
                'flashcards'
              );
              emitAssistantPulse(
                'celebrate',
                `Bắt đầu buổi học 5 bước! Khởi động với "${plan.warmup.word.en}" nhé!`,
                7
              );
              break;
            }
          }
          handleAssistantGuidanceAction();
          break;
        }
        case 'streak-challenge': {
          const pool = assistantVocabPool.length > 0 ? assistantVocabPool : DEFAULT_DECKS[0].items;
          const challengeDeck: VocabDeck = targetDeck || {
            id: 'bubo-streak-challenge',
            title: 'Thử thách chuỗi 5 câu đúng',
            subtitle: 'Đạt chuỗi 5 câu đúng liên tiếp để bật pháo hoa',
            isCustom: true,
            items: pickSrsPrioritizedPool(user?.uid, pool, 10),
          };
          openDeck(challengeDeck, 'typing');
          emitAssistantPulse(
            'cheer',
            'Thử thách chuỗi 5 câu đúng! Trả lời chuẩn 5 từ liên tiếp để nổ pháo hoa nhé!',
            6
          );
          break;
        }
        case 'srs-review': {
          const srsPool = pickSrsPrioritizedPool(
            user?.uid,
            assistantVocabPool.length > 0 ? assistantVocabPool : DEFAULT_DECKS[0].items,
            12
          );
          if (srsPool.length > 0) {
            const srsDeck: VocabDeck = {
              id: 'bubo-srs-review',
              title: 'Ôn tập từ sắp quên (SRS)',
              subtitle: `${srsPool.length} từ cần củng cố theo đường cong trí nhớ`,
              isCustom: true,
              items: srsPool,
            };
            openDeck(srsDeck, 'typing');
            emitAssistantPulse('cheer', 'Cùng ôn ngay các từ sắp quên để nhớ lâu hơn nhé!', 6);
          } else if (targetDeck) {
            openDeck(targetDeck, 'typing');
          } else {
            handleAssistantGuidanceAction();
          }
          break;
        }
        case 'typing':
          if (targetDeck) {
            openDeck(targetDeck, 'typing');
          } else {
            handleAssistantGuidanceAction();
          }
          break;
        case 'choice':
          if (targetDeck) {
            openDeck(targetDeck, 'choice');
          } else {
            handleAssistantGuidanceAction();
          }
          break;
        case 'flashcards':
          if (targetDeck) {
            openDeck(targetDeck, 'flashcards');
          } else {
            handleAssistantGuidanceAction();
          }
          break;
        case 'dictation':
          if (targetDeck) {
            openDeck(targetDeck, 'dictation');
          } else {
            handleAssistantGuidanceAction();
          }
          break;
        case 'video':
          if (targetDeck) {
            openDeck(targetDeck, 'video');
          } else {
            handleAssistantGuidanceAction();
          }
          break;
        case 'leaderboard-nudge':
          void import('./utils/petBridge').then(({ setActiveHomeTab }) => {
            if (route.view !== 'home') {
              navigateTo(returnHomeUrl);
            }
            setActiveHomeTab('classroom');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          });
          break;
        case 'unlock-species-fox':
          handleUpdateCompanionProfile('fox', 'Pip');
          emitAssistantPulse('dance', 'Chào mừng Cáo Pip xuất hiện đồng hành cùng cậu!', 12, 'celebrate');
          break;
        case 'unlock-species-dragon':
          handleUpdateCompanionProfile('dragon', 'Draco');
          emitAssistantPulse('dance', 'Chào mừng Rồng nhỏ Draco xuất hiện đồng hành cùng cậu!', 15, 'celebrate');
          break;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      assistantGuidance.targetDeck,
      assistantGuidance.targetGrammarTopicId,
      assistantVocabPool,
      classScopedDecks,
      effectiveGrammarTopics.length,
      emitAssistantPulse,
      handleAssistantGuidanceAction,
      handleUpdateCompanionProfile,
      hasActiveSelectedClass,
      lastDeckId,
      openMinigameWithFallback,
      returnHomeUrl,
      role,
      route.view,
      selectedClassId,
      user?.uid,
    ]
  );

  const isFullPageAdmin = route.view === 'admin' || (route.view === 'home' && isTeacherAccount);

  const persistent3DScene = !isFullPageAdmin ? (
    <HomePage
      builtInDecks={DEFAULT_DECKS}
      customDecks={customDecks}
      assignments={assignments}
      teacherClasses={teacherClasses}
      studentMemberships={studentMemberships}
      selectedClassId={selectedClassId}
      onSelectClassId={setSelectedClassId}
      classLessons={classLessons}
      classWorksheets={classWorksheets}
      worksheetSubmissions={worksheetSubmissions}
      classContentLoading={classContentLoading}
      seedingClassCurriculum={seedingClassCurriculum}
      onSeedClassCurriculum={handleSeedClassCurriculum}
      routeJoinCode={route.joinCode}
      pendingInvite={pendingInvite}
      joinBusy={joinBusy}
      joinError={joinError}
      onJoinByCode={handleJoinByCode}
      onConfirmPendingInvite={handleConfirmPendingInvite}
      onDismissPendingInvite={handleDismissPendingInvite}
      masteryMap={masteryMap}
      bestScores={bestScores}
      lastDeckId={lastDeckId}
      companion={companion}
      onUpdateCompanionProfile={handleUpdateCompanionProfile}
      onQuickWarmupPractice={() =>
        rewardCompanion({
          xpAmount: 10,
          taskId: `warmup-${getLocalDateKey()}`,
          countAsDailyTask: true,
        })
      }
      onAwardChallengeXp={(xpAmount, taskId) =>
        rewardCompanion({ xpAmount, taskId, countAsDailyTask: false })
      }
      user={user}
      role={role}
      authReady={authReady}
      authLoading={authLoading}
      authError={authError}
      syncing={syncing}
      onSignIn={handleSignIn}
      onSignOut={handleSignOut}
      onOpenDeck={openDeck}
      onOpenAssignment={openAssignment}
      onOpenLesson={openLesson}
      onOpenWorksheet={openWorksheet}
      onOpenReview={(tab = 'full', level, classId, unitKey, lessonId) =>
        navigateTo(
          buildReviewUrl(
            tab,
            level,
            false,
            classId || selectedClassId,
            unitKey,
            lessonId,
            role !== 'teacher'
          )
        )
      }
      grammarTopics={effectiveGrammarTopics}
      grammarProgress={grammarProgress}
      onOpenGrammar={(topicId, classId) =>
        navigateTo(buildGrammarUrl(topicId, false, classId || selectedClassId))
      }
      onOpenAdmin={() => navigateTo(buildAdminUrl(false))}
      onOpenAppUrl={(relativeUrl) => navigateTo(relativeUrl)}
      classroomTasks={classroomEnabled ? classroomTasks : []}
      classroomEnabled={classroomEnabled}
      hasClassroomSync={classroomEnabled && Boolean(classroomAccessToken)}
      classroomSyncBusy={classroomSyncBusy}
      onConnectClassroomSync={classroomEnabled ? handleConnectClassroomSync : undefined}
      autoJoinedBanner={autoJoinedBanner}
      onDismissAutoJoinedBanner={() => setAutoJoinedBanner(null)}
      srsRevision={srsRevision}
      externalOverlayOpen={route.view !== 'home'}
      leaderboardEntries={leaderboardEntries}
      leaderboardLoading={leaderboardLoading}
      leaderboardPermissionDenied={leaderboardPermissionDenied}
      onRefreshLeaderboard={() => void refreshClassLeaderboard(selectedClassId)}
    />
  ) : null;

  const routeContent = (() => {
  if (route.view === 'home' && isTeacherAccount) {
    return (
      <AdminPage
        builtInDecks={DEFAULT_DECKS}
        assignments={assignments}
        user={user}
        role={role}
        authReady={authReady}
        authLoading={authLoading}
        authError={authError}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onSaveAssignment={handleSaveAssignment}
        onDeleteAssignment={handleDeleteAssignment}
        onRefreshTeacherData={handleRefreshTeacherData}
        onOpenDeck={(deck) => openDeck(deck, 'typing')}
        onOpenAssignment={openAssignment}
        onOpenLesson={openLesson}
        onOpenWorksheet={openWorksheet}
        onOpenReview={(tab = 'full', level, classId) =>
          navigateTo(buildReviewUrl(tab, level, false, classId || selectedClassId))
        }
        onOpenGrammar={(topicId, classId) =>
          navigateTo(buildGrammarUrl(topicId, false, classId || selectedClassId))
        }
        onGrammarChanged={(classId) => void reloadClassGrammar(classId || selectedClassId)}
        onGoHome={() => navigateTo(buildHomeUrl(false))}
        classroomEnabled={classroomEnabled}
        onToggleClassroomEnabled={handleToggleClassroomEnabled}
      />
    );
  }

  if (route.view === 'home') {
    return null;
  }

  if (route.view === 'grammar') {
    return (
      <GrammarStudio
        initialTopicId={route.grammarTopicId}
        activeClassName={activeReviewClassInfo?.name}
        classLessons={visibleReviewLessons}
        topics={effectiveGrammarTopics}
        companion={companion}
        grammarProgress={grammarProgress}
        onRecordGrammarProgress={handleRecordGrammarProgress}
        onGoHome={() => navigateTo(returnHomeUrl)}
      />
    );
  }

  if (route.view === 'review') {
    return (
      <FlyersReviewStudio
        initialTab={route.reviewTab || 'full'}
        initialClassLevel={route.reviewLevel}
        initialUnitKey={route.reviewUnit || undefined}
        initialLessonId={route.reviewLessonId || undefined}
        isStudentView={Boolean(route.reviewStudentView)}
        activeClassId={activeReviewClassInfo?.id || activeReviewClassId || undefined}
        activeClassName={activeReviewClassInfo?.name}
        activeClassSubtitle={activeReviewClassInfo?.subtitle}
        classLessons={visibleReviewLessons}
        classAssignments={scopedReviewAssignments}
        loading={classContentLoading}
        companion={companion}
        defaultStudentName={user?.displayName || ''}
        onAwardStudyXp={(xpAmount, taskId) => {
          rewardCompanion({
            xpAmount,
            taskId,
            countAsDailyTask: true,
          });
          grantPetCareRewards({
            treats: 1,
            pats: 1,
            dances: 1,
            happinessDelta: 12,
            caption: 'Xong bài ôn tập! +1 Cho ăn, +1 Xoa đầu, +1 Nhảy!',
            source: 'study',
          });
        }}
        onGoHome={() => navigateTo(returnHomeUrl)}
      />
    );
  }

  if (route.view === 'admin') {
    return (
      <AdminPage
        builtInDecks={DEFAULT_DECKS}
        assignments={assignments}
        user={user}
        role={role}
        authReady={authReady}
        authLoading={authLoading}
        authError={authError}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onSaveAssignment={handleSaveAssignment}
        onDeleteAssignment={handleDeleteAssignment}
        onRefreshTeacherData={handleRefreshTeacherData}
        onOpenDeck={(deck) => openDeck(deck, 'typing')}
        onOpenAssignment={openAssignment}
        onOpenLesson={openLesson}
        onOpenWorksheet={openWorksheet}
        onOpenReview={(tab = 'full', level, classId) =>
          navigateTo(buildReviewUrl(tab, level, false, classId || selectedClassId))
        }
        onOpenGrammar={(topicId, classId) =>
          navigateTo(buildGrammarUrl(topicId, false, classId || selectedClassId))
        }
        onGrammarChanged={(classId) => void reloadClassGrammar(classId || selectedClassId)}
        onGoHome={() => navigateTo(buildHomeUrl(false))}
        classroomEnabled={classroomEnabled}
        onToggleClassroomEnabled={handleToggleClassroomEnabled}
      />
    );
  }

  if (route.view === 'lesson') {
    if (!authReady || routeContentLoading) {
      return (
        <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#0F2744] atelier-paper-dots">
          <Header
            mode={mode}
            onModeChange={setMode}
            onRestart={() => navigateTo(returnHomeUrl)}
            onGoHome={() => navigateTo(returnHomeUrl)}
            homeLabel={returnHomeLabel}
          />
        <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-12">
          <div className="max-w-lg mx-auto bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-8 text-center text-sm text-[#5A6577] shadow-sm">
              Đang tải nội dung bài học của lớp...
            </div>
          </main>
        </div>
      );
    }

    if (!user || !user.emailVerified) {
      return (
        <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#0F2744] atelier-paper-dots">
          <Header
            mode={mode}
            onModeChange={setMode}
            onRestart={() => navigateTo(returnHomeUrl)}
            onGoHome={() => navigateTo(returnHomeUrl)}
            homeLabel={returnHomeLabel}
          />
          <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-12">
            <div className="max-w-lg mx-auto bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-8 text-center shadow-sm">
              <h1 className="font-display text-xl font-extrabold text-[#0F2744]">
                Đăng nhập Google để xem bài học
              </h1>
              <p className="mt-2 text-sm text-[#5A6577] leading-relaxed">
                Nội dung bài học được bảo mật riêng cho học sinh của lớp. Vui lòng đăng nhập tài khoản Google của bạn để tiếp tục.
              </p>
              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleSignIn}
                  disabled={authLoading}
                  className="px-4 py-2 text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all disabled:opacity-60"
                >
                  {authLoading ? 'Đang kết nối...' : 'Đăng nhập Google'}
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo(returnHomeUrl)}
                  className="px-4 py-2 text-sm font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors"
                >
                  {returnButtonText}
                </button>
              </div>
            </div>
          </main>
        </div>
      );
    }

    if (routeContentError || !linkedLesson) {
      return (
        <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#0F2744] atelier-paper-dots">
          <Header
            mode={mode}
            onModeChange={setMode}
            onRestart={() => navigateTo(returnHomeUrl)}
            onGoHome={() => navigateTo(returnHomeUrl)}
            homeLabel={returnHomeLabel}
          />
          <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-12">
            <div className="max-w-lg mx-auto bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-8 text-center shadow-sm">
              <h1 className="font-display text-xl font-extrabold text-[#0F2744]">
                Không thể mở bài học
              </h1>
              <p className="mt-2 text-sm text-[#5A6577] leading-relaxed">
                {routeContentError ||
                  'Bài học này không tồn tại hoặc tài khoản của bạn chưa thuộc lớp học này.'}
              </p>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => navigateTo(returnHomeUrl)}
                  className="px-4 py-2 text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all"
                >
                  {returnButtonText}
                </button>
              </div>
            </div>
          </main>
        </div>
      );
    }

    const linkedWorksheets = classWorksheets.filter(
      (ws) =>
        ws.classId === linkedLesson.classId &&
        ws.lessonId === linkedLesson.id &&
        (role === 'teacher' || ws.status === 'published')
    );
    const linkedLessonAssignments = assignments.filter(
      (a) =>
        a.classId === linkedLesson.classId &&
        a.lessonId === linkedLesson.id &&
        (role === 'teacher' || a.status === 'open')
    );

    const lessonClassLabel = getClassNameLabel(linkedLesson.classId);
    const lessonReviewText = `${lessonClassLabel} ${linkedLesson.unitLabel || ''} ${linkedLesson.title}`.toLowerCase();
    const allowLessonReviewFallback =
      lessonReviewText.includes('prepare 3') ||
      lessonReviewText.includes('lớp a') ||
      lessonReviewText.includes('lớp b') ||
      lessonReviewText.includes('unit 1') ||
      lessonReviewText.includes('unit 2') ||
      lessonReviewText.includes('unit 4');

    return (
      <LessonViewer
        lesson={linkedLesson}
        classNameLabel={lessonClassLabel}
        linkedWorksheets={linkedWorksheets}
        linkedAssignments={linkedLessonAssignments}
        isTeacherPreview={isTeacherAccount}
        isLessonCompleted={companion.readLessonIds.includes(linkedLesson.id)}
        onMarkLessonCompleted={(lesson) => {
          seedLessonVocabIntoSrs(user?.uid, lesson.vocabItems);
          rewardCompanion({
            xpAmount: 20,
            taskId: `lesson-${lesson.id}`,
            markLessonReadId: lesson.id,
            countAsDailyTask: true,
          });
          grantPetCareRewards({
            treats: 1,
            pats: 1,
            dances: 1,
            happinessDelta: 12,
            caption: 'Hoàn thành bài học! +1 Cho ăn, +1 Xoa đầu, +1 Nhảy!',
            source: 'study',
          });
        }}
        onPracticeVocab={(deck) => openDeck(deck, 'typing')}
        onOpenWorksheet={openWorksheet}
        onOpenAssignment={openAssignment}
        onOpenReview={
          allowLessonReviewFallback
            ? (tab = 'full', level, classId) =>
                navigateTo(buildReviewUrl(tab, level, false, classId || linkedLesson.classId))
            : undefined
        }
        grammarTopics={effectiveGrammarTopics}
        grammarProgress={grammarProgress}
        rewardedTaskIds={companion.rewardedTaskIds}
        onOpenGrammar={(topicId) =>
          navigateTo(buildGrammarUrl(topicId, false, linkedLesson.classId))
        }
        classroomEnabled={classroomEnabled}
        onGoHome={() => navigateTo(returnHomeUrl)}
      />
    );
  }

  if (route.view === 'worksheet') {
    if (!authReady || routeContentLoading) {
      return (
        <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#0F2744] atelier-paper-dots">
          <Header
            mode={mode}
            onModeChange={setMode}
            onRestart={() => navigateTo(returnHomeUrl)}
            onGoHome={() => navigateTo(returnHomeUrl)}
            homeLabel={returnHomeLabel}
          />
          <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-12">
            <div className="max-w-lg mx-auto bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-8 text-center text-sm text-[#5A6577] shadow-sm">
              Đang tải phiếu bài tập Worksheet...
            </div>
          </main>
        </div>
      );
    }

    if (!user || !user.emailVerified) {
      return (
        <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#0F2744] atelier-paper-dots">
          <Header
            mode={mode}
            onModeChange={setMode}
            onRestart={() => navigateTo(returnHomeUrl)}
            onGoHome={() => navigateTo(returnHomeUrl)}
            homeLabel={returnHomeLabel}
          />
          <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-12">
            <div className="max-w-lg mx-auto bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-8 text-center shadow-sm">
              <h1 className="font-display text-xl font-extrabold text-[#0F2744]">
                Đăng nhập Google để làm Worksheet
              </h1>
              <p className="mt-2 text-sm text-[#5A6577] leading-relaxed">
                Đây là Worksheet riêng của lớp học. Vui lòng đăng nhập tài khoản Google của bạn để làm bài và gửi kết quả về cô giáo.
              </p>
              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleSignIn}
                  disabled={authLoading}
                  className="px-4 py-2 text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all disabled:opacity-60"
                >
                  {authLoading ? 'Đang kết nối...' : 'Đăng nhập Google'}
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo(returnHomeUrl)}
                  className="px-4 py-2 text-sm font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors"
                >
                  {returnButtonText}
                </button>
              </div>
            </div>
          </main>
        </div>
      );
    }

    if (routeContentError || !linkedWorksheet) {
      return (
        <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#0F2744] atelier-paper-dots">
          <Header
            mode={mode}
            onModeChange={setMode}
            onRestart={() => navigateTo(returnHomeUrl)}
            onGoHome={() => navigateTo(returnHomeUrl)}
            homeLabel={returnHomeLabel}
          />
          <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-12">
            <div className="max-w-lg mx-auto bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-8 text-center shadow-sm">
              <h1 className="font-display text-xl font-extrabold text-[#0F2744]">
                Không thể mở Worksheet
              </h1>
              <p className="mt-2 text-sm text-[#5A6577] leading-relaxed">
                {routeContentError ||
                  'Worksheet này không tồn tại hoặc tài khoản của bạn chưa thuộc lớp học này.'}
              </p>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => navigateTo(returnHomeUrl)}
                  className="px-4 py-2 text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all"
                >
                  {returnButtonText}
                </button>
              </div>
            </div>
          </main>
        </div>
      );
    }

    return (
      <WorksheetRunner
        worksheet={linkedWorksheet}
        classNameLabel={getClassNameLabel(linkedWorksheet.classId)}
        user={user}
        isTeacherPreview={isTeacherAccount}
        classroomEnabled={classroomEnabled}
        onWorksheetSubmitted={(ws, wsScore, maxScore) => {
          setWorksheetSubmissions((prev) => ({
            ...prev,
            [ws.id]: {
              worksheetId: ws.id,
              classId: ws.classId,
              studentId: user.uid,
              studentName: user.displayName || user.email || 'Học sinh',
              answers: prev[ws.id]?.answers || {},
              score: wsScore,
              maxScore,
              status: 'submitted',
              teacherFeedback: prev[ws.id]?.teacherFeedback || '',
            },
          }));
          setCompanion((prev) => {
            const baseReward = applyStudyReward(prev, {
              xpAmount: 35,
              taskId: `ws-${ws.id}`,
              countAsDailyTask: true,
            });
            let nextState = baseReward.nextState;
            let maxLeveledUpTo: number | null = baseReward.leveledUpTo ?? null;
            if (maxScore > 0 && wsScore / maxScore >= 0.8) {
              const highRes = applyStudyReward(nextState, {
                xpAmount: 15,
                taskId: `ws-high-${ws.id}`,
                countAsDailyTask: false,
              });
              nextState = highRes.nextState;
              if (highRes.leveledUpTo) {
                maxLeveledUpTo = Math.max(maxLeveledUpTo ?? 0, highRes.leveledUpTo);
              }
            }
            if (maxLeveledUpTo) {
              emitPetLevelUp(maxLeveledUpTo, nextState.companionName);
              emitAssistantPulse(
                'dance',
                `Tuyệt vời! Bạn vừa thăng lên Cấp ${maxLeveledUpTo}!`,
                25,
                'levelup'
              );
            }
            if (user.emailVerified) {
              void syncCompanionStateToCloud(user.uid, nextState).catch((err) =>
                console.error(err)
              );
            }
            return nextState;
          });
          grantPetCareRewards({
            treats: 2,
            pats: 2,
            dances: 1,
            happinessDelta: 16,
            caption: 'Nộp Worksheet xong! +2 Cho ăn, +2 Xoa đầu, +1 Nhảy!',
            source: 'study',
          });
        }}
        onGoHome={() => navigateTo(returnHomeUrl)}
      />
    );
  }

  if (
    (route.assignmentId && (!authReady || assignmentLoading)) ||
    (route.view === 'study' && route.classId && route.lessonId && (!authReady || routeContentLoading))
  ) {
    return (
      <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#0F2744] atelier-paper-dots">
        <Header
          mode={mode}
          onModeChange={setMode}
          onRestart={() => navigateTo(returnHomeUrl)}
          onGoHome={() => navigateTo(returnHomeUrl)}
          homeLabel={returnHomeLabel}
        />
        <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-12">
          <div className="max-w-lg mx-auto bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-8 text-center text-sm text-[#5A6577] shadow-sm">
            Đang tải bài tập cô giáo giao...
          </div>
        </main>
      </div>
    );
  }

  if (resolvedDeckResult.requiresAuth) {
    return (
      <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#0F2744] atelier-paper-dots">
        <Header
          mode={mode}
          onModeChange={setMode}
          onRestart={() => navigateTo(returnHomeUrl)}
          onGoHome={() => navigateTo(returnHomeUrl)}
          homeLabel={returnHomeLabel}
        />
        <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-12">
          <div className="max-w-lg mx-auto bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-8 text-center shadow-sm">
            <h1 className="font-display text-xl font-extrabold text-[#0F2744]">
              Đăng nhập Google để làm bài tập
            </h1>
            <p className="mt-2 text-sm text-[#5A6577] leading-relaxed">
              Đây là bài tập cô giáo giao cho lớp. Vui lòng đăng nhập tài khoản Google của học sinh để mở bài và tự động gửi kết quả về cô giáo.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authLoading}
                className="px-4 py-2 text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all disabled:opacity-60"
              >
                {authLoading ? 'Đang kết nối...' : 'Đăng nhập Google'}
              </button>
              <button
                type="button"
                onClick={() => navigateTo(returnHomeUrl)}
                className="px-4 py-2 text-sm font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors"
              >
                {returnButtonText}
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (resolvedDeckResult.notFound || !activeDeck) {
    return (
      <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#0F2744] atelier-paper-dots">
        <Header
          mode={mode}
          onModeChange={setMode}
          onRestart={() => navigateTo(returnHomeUrl)}
          onGoHome={() => navigateTo(returnHomeUrl)}
          homeLabel={returnHomeLabel}
        />
        <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-12">
          <div className="max-w-lg mx-auto bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-8 text-center shadow-sm">
            <h1 className="font-display text-xl font-extrabold text-[#0F2744]">
              Không tìm thấy bài học
            </h1>
            <p className="mt-2 text-sm text-[#5A6577]">
              Đường dẫn bài học này không tồn tại, đã bị đóng hoặc tài khoản của bạn chưa thuộc lớp học nhận bài tập này.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => navigateTo(returnHomeUrl)}
                className="px-4 py-2 text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all"
              >
                {returnButtonText}
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const isPart1Assignment = Boolean(
    activeAssignment &&
      activeAssignment.recommendedMode === 'dictation' &&
      activeAssignment.title.toLowerCase().includes('part 1')
  );
  const showPart1SheetView = isPart1Assignment && mode === 'dictation' && part1View === 'sheet';

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#0F2744] atelier-paper-dots">
      <Header
        mode={mode}
        streak={streak}
        onModeChange={(nextMode) => setMode(nextMode)}
        onRestart={() => resetSession(null)}
        onGoHome={() => navigateTo(returnHomeUrl)}
        homeLabel={returnHomeLabel}
      />

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-3 sm:px-6 py-3.5 sm:py-8">
        {activeAssignment && (
          <div className="no-print mb-4 bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#0284C7]">
                {activeAssignment.classId !== 'all' ? `${activeAssignment.className} · ` : ''}
                Bài tập giao bởi {activeAssignment.teacherName}
                {activeAssignment.dueDate ? ` · Hạn: ${activeAssignment.dueDate}` : ''}
              </p>
              <p className="text-xs text-[#5A6577] mt-0.5 truncate">
                {activeAssignment.status === 'open'
                  ? 'Kết quả của bạn đang được tự động lưu gửi về cô giáo.'
                  : 'Bài tập này đã được cô giáo đóng, bạn vẫn có thể tự ôn lại.'}
              </p>
            </div>

            {isPart1Assignment && mode === 'dictation' && (
              <div className="inline-flex items-center p-1 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] shrink-0 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setPart1View('sheet')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                    part1View === 'sheet'
                      ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                      : 'text-[#334155] hover:text-[#0369A1]'
                  }`}
                >
                  Phiếu Part 1 (Nộp 1 lượt)
                </button>
                <button
                  type="button"
                  onClick={() => setPart1View('word-by-word')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                    part1View === 'word-by-word'
                      ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                      : 'text-[#334155] hover:text-[#0369A1]'
                  }`}
                >
                  Luyện từng từ
                </button>
              </div>
            )}
          </div>
        )}

        {showPart1SheetView && activeAssignment ? (
          <Part1AssignmentSheet
            assignment={activeAssignment}
            masteryMap={masteryMap}
            bestScore={bestScores[activeAssignment.id] || 0}
            canSyncCloud={Boolean(user && user.emailVerified)}
            onSubmitSheet={handlePart1SheetSubmit}
            onPracticeMissed={(missed) => {
              resetSession(missed);
              setMode('dictation');
              setPart1View('word-by-word');
            }}
            onSwitchToStepByStep={() => setPart1View('word-by-word')}
          />
        ) : (
          <>
        <div className="lg:hidden mb-3 bg-white border border-[#DCE7F5] rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2.5 shadow-xs">
          <div className="min-w-0">
            <p className="font-display text-xs font-extrabold text-[#0F2744] truncate">{activeDeck.title}</p>
            <p className="text-[11px] text-[#5A6577] tabular-nums mt-0.5">
              Điểm <span className="font-bold text-[#0284C7]">{score}</span> · Chuỗi{' '}
              <span className="font-bold text-[#0F2744]">{streak}</span>
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDirection(direction === 'vi-to-en' ? 'en-to-vi' : 'vi-to-en');
                resetSession(sessionItems);
              }}
              title="Đổi chiều luyện tập"
              className="px-2.5 py-1.5 text-[11px] font-bold text-[#334155] bg-[#EFF6FF] border border-[#BFDBFE] hover:bg-[#DBEAFE] rounded-xl transition-colors whitespace-nowrap"
            >
              {direction === 'vi-to-en' ? 'Việt → Anh' : 'Anh → Việt'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShuffled((prev) => !prev);
                resetSession(null);
              }}
              title={shuffled ? 'Đang xáo trộn từ' : 'Xáo trộn thứ tự từ'}
              aria-label="Xáo trộn thứ tự từ"
              aria-pressed={shuffled}
              className={`p-1.5 rounded-xl border transition-colors ${
                shuffled
                  ? 'bg-[#E0F2FE] border-[#7DD3FC] text-[#0369A1]'
                  : 'bg-white border-[#DCE7F5] text-[#5A6577] hover:bg-[#F8FBFF]'
              }`}
            >
              <Shuffle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setAutoSpeak((prev) => !prev)}
              title={autoSpeak ? 'Tự động đọc phát âm: Bật' : 'Tự động đọc phát âm: Tắt'}
              aria-label="Tự động đọc phát âm"
              aria-pressed={autoSpeak}
              className={`p-1.5 rounded-xl border transition-colors ${
                autoSpeak
                  ? 'bg-[#E0F2FE] border-[#7DD3FC] text-[#0369A1]'
                  : 'bg-white border-[#DCE7F5] text-[#5A6577] hover:bg-[#F8FBFF]'
              }`}
            >
              {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
          <div className="lg:col-span-8 min-w-0">
            {(mode === 'typing' || mode === 'dictation') && (
              <TypingQuiz
                items={orderedItems}
                deckTitle={activeDeck.title}
                currentIndex={currentIndex}
                direction={direction}
                autoSpeak={autoSpeak}
                dictationMode={mode === 'dictation'}
                score={score}
                answeredIds={answeredIds}
                onIndexChange={setCurrentIndex}
                onResult={handleResult}
                onRestart={() => resetSession(null)}
                onRetryMissed={(missed) => resetSession(missed)}
              />
            )}

            {mode === 'choice' && (
              <MultipleChoiceQuiz
                items={orderedItems}
                allPoolItems={activeDeck.items}
                deckTitle={activeDeck.title}
                currentIndex={currentIndex}
                direction={direction}
                autoSpeak={autoSpeak}
                score={score}
                answeredIds={answeredIds}
                onIndexChange={setCurrentIndex}
                onResult={handleResult}
                onRestart={() => resetSession(null)}
                onRetryMissed={(missed) => resetSession(missed)}
              />
            )}

            {mode === 'flashcards' && (
              <FlashcardDeck
                deckTitle={activeDeck.title}
                items={orderedItems}
                currentIndex={currentIndex}
                direction={direction}
                autoSpeak={autoSpeak}
                masteryMap={masteryMap}
                onIndexChange={setCurrentIndex}
                onMarkMastery={handleMarkMastery}
              />
            )}

            {mode === 'wordbank' && (
              <WordBankView
                deckTitle={activeDeck.title}
                items={activeDeck.items}
                masteryMap={masteryMap}
                onToggleMastery={handleToggleMastery}
                onPracticeWord={handlePracticeWordFromBank}
              />
            )}

            {mode === 'video' && (
              <VocabVideoPlayer
                items={orderedItems}
                deckTitle={activeDeck.title}
                currentIndex={currentIndex}
                onIndexChange={setCurrentIndex}
              />
            )}

            {mode === 'game' && (
              <GameHub
                items={activeDeck.items}
                deckTitle={activeDeck.title}
                uid={user?.uid}
                initialGame={requestedMinigame?.id ?? null}
                launchNonce={requestedMinigame?.nonce}
              />
            )}
          </div>

          <div className="lg:col-span-4 lg:sticky lg:top-20">
            <ControlSidebar
              activeDeck={activeDeck}
              items={orderedItems}
              currentIndex={currentIndex}
              direction={direction}
              shuffled={shuffled}
              autoSpeak={autoSpeak}
              score={score}
              streak={streak}
              bestScore={bestScores[activeDeck.id] || 0}
              answeredIds={answeredIds}
              masteryMap={masteryMap}
              companion={companion}
              availableDecks={!route.assignmentId ? classScopedDecks : undefined}
              onSelectDeck={
                !route.assignmentId ? (nextDeck) => openDeck(nextDeck, mode) : undefined
              }
              onDirectionChange={(dir) => {
                setDirection(dir);
                resetSession(sessionItems);
                if (user && user.emailVerified) {
                  void syncUserPreferencesToCloud(user.uid, {
                    direction: dir,
                    autoSpeak,
                    lastDeckId: activeDeck.id,
                  }).catch((err) => console.error(err));
                }
              }}
              onToggleShuffle={() => {
                setShuffled((prev) => !prev);
                resetSession(null);
              }}
              onToggleAutoSpeak={() => {
                const nextAutoSpeak = !autoSpeak;
                setAutoSpeak(nextAutoSpeak);
                if (user && user.emailVerified) {
                  void syncUserPreferencesToCloud(user.uid, {
                    direction,
                    autoSpeak: nextAutoSpeak,
                    lastDeckId: activeDeck.id,
                  }).catch((err) => console.error(err));
                }
              }}
              onRestart={() => resetSession(null)}
              onJumpToIndex={(idx) => {
                setCurrentIndex(idx);
                if (mode === 'wordbank') setMode('typing');
              }}
            />
          </div>
        </div>
          </>
        )}
      </main>

      <footer className="no-print border-t border-[#DCE7F5] bg-white/90">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#5A6577]">
          <span>Luyện từ vựng Cambridge A2 Flyers</span>
          {(!user || role === 'teacher') && (
            <a
              href={buildAdminUrl(false)}
              onClick={(e) => {
                e.preventDefault();
                navigateTo(buildAdminUrl(false));
              }}
              className="text-[#5A6577] hover:text-[#0369A1] font-bold transition-colors"
            >
              {role === 'teacher' ? 'Góc Cô giáo (Quản lý lớp & bài tập)' : 'Đăng nhập Cô giáo'}
            </a>
          )}
        </div>
      </footer>
    </div>
  );
  })();

  const activeCurrentWord =
    activeDeck && orderedItems.length > 0
      ? orderedItems[Math.min(currentIndex, orderedItems.length - 1)] || null
      : null;

  const leaderboardNudge = useMemo(() => {
    if (!user || leaderboardEntries.length < 2) return null;
    const summary = buildLeaderboardSummary(leaderboardEntries, user.uid, 'xp');
    if (!summary.currentEntry) return null;
    return {
      rank: summary.currentEntry.rank,
      total: summary.totalParticipants,
      gapToAbove: summary.gapToAbove,
      aboveStudentName: summary.aboveStudentName,
      metric: 'xp' as const,
    };
  }, [leaderboardEntries, user]);

  return (
    <>
      {persistent3DScene}
      {isFullPageAdmin
        ? routeContent
        : routeContent && (
            <div className="fixed inset-0 z-30 bg-[#0F2744]/45 p-2 sm:p-4 lg:p-5 flex items-center justify-center">
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Không gian học tập trên nền 3D"
                className="relative w-full max-w-[1320px] h-[calc(100dvh-1rem)] sm:h-[calc(100dvh-2.5rem)] bg-[#FFFDF7] border-2 border-[#BAE6FD] rounded-3xl shadow-2xl overflow-hidden flex flex-col atelier-card-enter"
              >
                <div className="flex-1 overflow-y-auto [&>.min-h-screen]:min-h-full">
                  {routeContent}
                </div>
              </div>
            </div>
          )}
      <VirtualAssistant3D
        routeView={route.view}
        mode={mode}
        user={user}
        role={role}
        companion={companion}
        guidance={assistantGuidance}
        activeDeck={activeDeck}
        currentItem={activeCurrentWord}
        vocabPool={assistantVocabPool}
        score={score}
        streak={streak}
        pulse={assistantPulse}
        leaderboardNudge={leaderboardNudge}
        onTriggerGuidanceAction={handleAssistantGuidanceAction}
        onNavigateAction={handleAssistantNavAction}
        onSpeakWord={(text) => speakEnglish(text)}
        onUpdateCompanionProfile={handleUpdateCompanionProfile}
        onAwardMiniXp={(xpAmount, taskId) =>
          rewardCompanion({ xpAmount, taskId, countAsDailyTask: false })
        }
        onGoHome={() => navigateTo(returnHomeUrl)}
      />
      <FireworksCelebration />
    </>
  );
}
