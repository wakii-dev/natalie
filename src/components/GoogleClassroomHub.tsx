import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Archive,
  Award,
  BookOpen,
  CalendarClock,
  Check,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FileText,
  FolderKanban,
  GraduationCap,
  Layers,
  Link2,
  Link2Off,
  Megaphone,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { VocabDeck } from '../data/flyersDecks';
import {
  googleSignIn,
  subscribeAccessToken,
} from '../firebase';
import { copyToClipboard } from '../utils/clipboard';
import {
  buildAssignmentUrl,
  buildDeckUrl,
  buildLessonUrl,
  buildReviewUrl,
  buildWorksheetUrl,
} from '../utils/deckCodec';
import {
  AssignmentSubmission,
  ClassLesson,
  ClassMembership,
  ClassWorksheet,
  Classroom,
  TeacherAssignment,
  WorksheetSubmission,
  generateClassJoinCode,
  linkAssignmentToClassroomCourseWork,
  linkClassroomCourseToAppClass,
  linkLessonToClassroomTopic,
  linkWorksheetToClassroomCourseWork,
  loadAssignmentSubmissions,
  loadClassLessons,
  loadClassMemberships,
  loadClassWorksheets,
  loadWorksheetSubmissions,
  saveClassroomToCloud,
  unlinkClassroomCourseFromAppClass,
} from '../utils/firestoreSync';
import {
  ClassroomAnnouncement,
  ClassroomApiError,
  ClassroomCourse,
  ClassroomCourseWork,
  ClassroomCourseWorkMaterial,
  ClassroomStudent,
  ClassroomSubmission,
  ClassroomTeacher,
  ClassroomTopic,
  GuardianLookupResult,
  createClassroomCourse,
  createCourseAnnouncement,
  createCourseTopic,
  createCourseWork,
  createCourseWorkMaterial,
  deleteClassroomCourse,
  deleteCourseAnnouncement,
  deleteCourseTopic,
  deleteCourseWork,
  deleteCourseWorkMaterial,
  ensureCourseTopic,
  extractMaterialLinks,
  formatClassroomDate,
  formatIsoDateTime,
  gradeStudentSubmission,
  listClassroomCourses,
  listCourseAnnouncements,
  listCourseStudents,
  listCourseTeachers,
  listCourseTopics,
  listCourseWork,
  listCourseWorkMaterials,
  listStudentGuardians,
  listStudentSubmissions,
  normalizeVietnameseMatchKey,
  parseInternalAppLink,
  removeCourseStudent,
  StudentClassroomTodoItem,
  updateClassroomCourseState,
} from '../utils/googleClassroom';
import { GoogleSignInButton } from './GoogleSignInButton';

export type { StudentClassroomTodoItem };

interface NormalizedAppScoreRow {
  studentId: string;
  studentName: string;
  rawScore: number;
  rawMax: number;
  detailLabel: string;
}

interface GoogleClassroomHubProps {
  variant: 'teacher' | 'student';
  user?: User | null;
  builtInDecks?: VocabDeck[];
  appAssignments?: TeacherAssignment[];
  appClasses?: Classroom[];
  selectedAppClassId?: string;
  onRefreshAppClasses?: () => Promise<void>;
  prefillAssignment?: TeacherAssignment | null;
  onConsumePrefillAssignment?: () => void;
  prefillLessonBundle?: { classId: string; lessonId: string } | null;
  onConsumePrefillLessonBundle?: () => void;
  onOpenAppUrl?: (relativeUrl: string) => void;
  onStudentTodoChange?: (items: StudentClassroomTodoItem[]) => void;
}

type CourseSubTab = 'coursework' | 'stream' | 'roster' | 'topics';

interface ConfirmDialogState {
  title: string;
  description: string;
  details?: string[];
  confirmLabel: string;
  tone: 'primary' | 'danger';
  onConfirm: () => Promise<void>;
}

const SUBMISSION_STATE_LABELS: Record<ClassroomSubmission['state'], { label: string; className: string }> = {
  NEW: { label: 'Chưa mở', className: 'bg-slate-100 text-slate-600' },
  CREATED: { label: 'Đang làm', className: 'bg-amber-50 text-amber-800 border border-amber-200' },
  TURNED_IN: { label: 'Đã nộp bài', className: 'bg-sky-50 text-sky-800 border border-sky-200' },
  RETURNED: { label: 'Đã chấm & trả bài', className: 'bg-emerald-50 text-emerald-800 border border-emerald-200' },
  RECLAIMED_BY_STUDENT: { label: 'Học viên thu hồi', className: 'bg-amber-50 text-amber-800 border border-amber-200' },
};

function getInitials(name?: string, email?: string): string {
  const src = (name || email || 'U').trim();
  const parts = src.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

function getDueDateSortValue(cw: ClassroomCourseWork): number {
  if (!cw.dueDate?.year) return Number.MAX_SAFE_INTEGER;
  return cw.dueDate.year * 10000 + (cw.dueDate.month || 1) * 100 + (cw.dueDate.day || 1);
}

export function GoogleClassroomHub({
  variant,
  user = null,
  builtInDecks = [],
  appAssignments = [],
  appClasses = [],
  selectedAppClassId = '',
  onRefreshAppClasses,
  prefillAssignment = null,
  onConsumePrefillAssignment,
  prefillLessonBundle = null,
  onConsumePrefillLessonBundle,
  onOpenAppUrl,
  onStudentTodoChange,
}: GoogleClassroomHubProps) {
  const isTeacher = variant === 'teacher';

  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [courses, setCourses] = useState<ClassroomCourse[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [showArchived, setShowArchived] = useState(false);

  const [subTab, setSubTab] = useState<CourseSubTab>('coursework');
  const [detailLoading, setDetailLoading] = useState(false);
  const [courseWork, setCourseWork] = useState<ClassroomCourseWork[]>([]);
  const [announcements, setAnnouncements] = useState<ClassroomAnnouncement[]>([]);
  const [materials, setMaterials] = useState<ClassroomCourseWorkMaterial[]>([]);
  const [topics, setTopics] = useState<ClassroomTopic[]>([]);
  const [students, setStudents] = useState<ClassroomStudent[]>([]);
  const [teachers, setTeachers] = useState<ClassroomTeacher[]>([]);

  // Student's own submissions keyed by courseWorkId
  const [mySubmissionsByWorkId, setMySubmissionsByWorkId] = useState<
    Record<string, ClassroomSubmission | null>
  >({});
  const [studentTodoItems, setStudentTodoItems] = useState<StudentClassroomTodoItem[]>([]);
  const [studentTodoLoading, setStudentTodoLoading] = useState(false);

  // Course <-> App Class linking & cached linked class resources (teacher)
  const [linkCandidateClassId, setLinkCandidateClassId] = useState('');
  const [linkingBusy, setLinkingBusy] = useState(false);
  const [linkedAppLessons, setLinkedAppLessons] = useState<ClassLesson[]>([]);
  const [linkedAppWorksheets, setLinkedAppWorksheets] = useState<ClassWorksheet[]>([]);
  const [linkedAppMemberships, setLinkedAppMemberships] = useState<ClassMembership[]>([]);

  // Teacher 1-Click Unit/Lesson Bundle Push state
  const [showBundlePushPanel, setShowBundlePushPanel] = useState(false);
  const [bundleClassId, setBundleClassId] = useState('');
  const [bundleLessons, setBundleLessons] = useState<ClassLesson[]>([]);
  const [bundleWorksheets, setBundleWorksheets] = useState<ClassWorksheet[]>([]);
  const [bundleDataLoading, setBundleDataLoading] = useState(false);
  const [bundleLessonId, setBundleLessonId] = useState('');
  const [bundleIncludeTopic, setBundleIncludeTopic] = useState(true);
  const [bundleIncludeLessonMaterial, setBundleIncludeLessonMaterial] = useState(true);
  const [bundleIncludeReviewBoards, setBundleIncludeReviewBoards] = useState(false);
  const [bundleWorksheetIds, setBundleWorksheetIds] = useState<Record<string, boolean>>({});
  const [bundleAssignmentIds, setBundleAssignmentIds] = useState<Record<string, boolean>>({});
  const [bundleDueDate, setBundleDueDate] = useState('');

  // Teacher submissions viewer + Grade Sync for a specific coursework
  const [activeWorkForSubmissions, setActiveWorkForSubmissions] =
    useState<ClassroomCourseWork | null>(null);
  const [workSubmissions, setWorkSubmissions] = useState<ClassroomSubmission[]>([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);
  const [gradeDrafts, setGradeDrafts] = useState<Record<string, string>>({});
  const [gradeSyncSourceKey, setGradeSyncSourceKey] = useState('');
  const [gradeSyncAppSubs, setGradeSyncAppSubs] = useState<NormalizedAppScoreRow[]>([]);
  const [gradeSyncLoading, setGradeSyncLoading] = useState(false);
  const [gradeSyncManualMatch, setGradeSyncManualMatch] = useState<Record<string, string>>({});

  // Weekly Summary & Guardian Links state
  const [weeklyDraftBusy, setWeeklyDraftBusy] = useState(false);
  const [guardiansByStudentId, setGuardiansByStudentId] = useState<
    Record<string, GuardianLookupResult>
  >({});
  const [guardiansLoading, setGuardiansLoading] = useState(false);
  const [guardianNotice, setGuardianNotice] = useState<string | null>(null);
  const loadedGuardianCourseRef = useRef<string>('');

  // Forms (teacher)
  const [showCreateCourseForm, setShowCreateCourseForm] = useState(false);
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseSection, setNewCourseSection] = useState('');
  const [newCourseRoom, setNewCourseRoom] = useState('');
  const [newCourseDesc, setNewCourseDesc] = useState('');

  const [showCreateWorkForm, setShowCreateWorkForm] = useState(false);
  const [cwTitle, setCwTitle] = useState('');
  const [cwDesc, setCwDesc] = useState('');
  const [cwLink, setCwLink] = useState('');
  const [cwDueDate, setCwDueDate] = useState('');
  const [cwMaxPoints, setCwMaxPoints] = useState('100');
  const [cwTopicId, setCwTopicId] = useState('');

  const [announcementText, setAnnouncementText] = useState('');
  const [announcementLink, setAnnouncementLink] = useState('');

  const [showMaterialForm, setShowMaterialForm] = useState(false);
  const [matTitle, setMatTitle] = useState('');
  const [matDesc, setMatDesc] = useState('');
  const [matLink, setMatLink] = useState('');
  const [matTopicId, setMatTopicId] = useState('');

  const [newTopicName, setNewTopicName] = useState('');

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    return subscribeAccessToken((token) => {
      setAccessToken(token);
    });
  }, []);

  const visibleCourses = useMemo(() => {
    if (showArchived) return courses;
    return courses.filter((c) => c.courseState === 'ACTIVE' || c.courseState === 'PROVISIONED');
  }, [courses, showArchived]);

  const selectedCourse = useMemo(
    () =>
      visibleCourses.find((c) => c.id === selectedCourseId) ||
      courses.find((c) => c.id === selectedCourseId) ||
      visibleCourses[0] ||
      null,
    [visibleCourses, courses, selectedCourseId]
  );

  const linkedAppClass = useMemo(
    () =>
      selectedCourse
        ? appClasses.find((c) => c.classroomCourseId === selectedCourse.id) || null
        : null,
    [appClasses, selectedCourse]
  );

  const linkedAppClassByCourseId = useMemo(() => {
    const map: Record<string, Classroom> = {};
    for (const c of appClasses) {
      if (c.classroomCourseId) {
        map[c.classroomCourseId] = c;
      }
    }
    return map;
  }, [appClasses]);

  const topicNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const t of topics) {
      map[t.topicId] = t.name;
    }
    return map;
  }, [topics]);

  const studentByUserId = useMemo(() => {
    const map: Record<string, ClassroomStudent> = {};
    for (const s of students) {
      map[s.userId] = s;
    }
    return map;
  }, [students]);

  const handleApiError = useCallback((err: unknown) => {
    if (err instanceof ClassroomApiError) {
      if (err.requiresReauth) {
        setAuthNotice(err.message);
        setErrorMessage(null);
        return;
      }
      setErrorMessage(err.message);
      return;
    }
    setErrorMessage(
      err instanceof Error ? err.message : 'Không thể kết nối Google Classroom lúc này.'
    );
  }, []);

  const loadCourses = useCallback(
    async (tokenOverride?: string | null) => {
      setCoursesLoading(true);
      setErrorMessage(null);
      setAuthNotice(null);
      try {
        const list = await listClassroomCourses(
          {
            courseStates: isTeacher ? ['ACTIVE', 'ARCHIVED', 'PROVISIONED'] : ['ACTIVE'],
            studentId: isTeacher ? undefined : 'me',
          },
          tokenOverride
        );
        // If student query returned empty (e.g. teacher viewing home), try unfiltered active courses
        const finalList =
          !isTeacher && list.length === 0
            ? await listClassroomCourses({ courseStates: ['ACTIVE'] }, tokenOverride)
            : list;
        setCourses(finalList);
        setSelectedCourseId((prev) => {
          if (prev && finalList.some((c) => c.id === prev)) return prev;
          const firstActive = finalList.find((c) => c.courseState === 'ACTIVE') || finalList[0];
          return firstActive?.id || '';
        });
      } catch (err) {
        handleApiError(err);
      } finally {
        setCoursesLoading(false);
      }
    },
    [isTeacher, handleApiError]
  );

  const loadSelectedCourseDetails = useCallback(
    async (courseId: string) => {
      if (!courseId) return;
      setDetailLoading(true);
      setErrorMessage(null);
      setActiveWorkForSubmissions(null);
      setWorkSubmissions([]);
      try {
        const [cwRes, annRes, matRes, topRes, stuRes, teaRes] = await Promise.allSettled([
          listCourseWork(courseId),
          listCourseAnnouncements(courseId),
          listCourseWorkMaterials(courseId),
          listCourseTopics(courseId),
          isTeacher ? listCourseStudents(courseId) : Promise.resolve([]),
          listCourseTeachers(courseId),
        ]);

        const nextCourseWork = cwRes.status === 'fulfilled' ? cwRes.value : [];
        setCourseWork(nextCourseWork);
        setAnnouncements(annRes.status === 'fulfilled' ? annRes.value : []);
        setMaterials(matRes.status === 'fulfilled' ? matRes.value : []);
        setTopics(topRes.status === 'fulfilled' ? topRes.value : []);
        setStudents(stuRes.status === 'fulfilled' ? stuRes.value : []);
        setTeachers(teaRes.status === 'fulfilled' ? teaRes.value : []);

        // Check if any call failed due to expired token
        const allResults = [cwRes, annRes, matRes, topRes, stuRes, teaRes];
        for (const r of allResults) {
          if (r.status === 'rejected' && r.reason instanceof ClassroomApiError && r.reason.requiresReauth) {
            handleApiError(r.reason);
            return;
          }
        }

        // For students, fetch their own submission status for the first 8 coursework items
        if (!isTeacher && nextCourseWork.length > 0) {
          const subset = nextCourseWork.slice(0, 8);
          const subResults = await Promise.allSettled(
            subset.map(async (cw) => {
              const list = await listStudentSubmissions(courseId, cw.id, 'me');
              return { id: cw.id, sub: list[0] || null };
            })
          );
          const map: Record<string, ClassroomSubmission | null> = {};
          for (const res of subResults) {
            if (res.status === 'fulfilled') {
              map[res.value.id] = res.value.sub;
            }
          }
          setMySubmissionsByWorkId(map);
        } else {
          setMySubmissionsByWorkId({});
        }
      } catch (err) {
        handleApiError(err);
      } finally {
        setDetailLoading(false);
      }
    },
    [isTeacher, handleApiError]
  );

  useEffect(() => {
    if (accessToken) {
      void loadCourses(accessToken);
    } else {
      setCourses([]);
      setSelectedCourseId('');
      setStudentTodoItems([]);
      onStudentTodoChange?.([]);
    }
  }, [accessToken, loadCourses, onStudentTodoChange]);

  useEffect(() => {
    if (accessToken && selectedCourse?.id) {
      loadedGuardianCourseRef.current = '';
      setGuardiansByStudentId({});
      setGuardianNotice(null);
      void loadSelectedCourseDetails(selectedCourse.id);
    }
  }, [accessToken, selectedCourse?.id, loadSelectedCourseDetails]);

  // Load linked App Class lessons, worksheets & memberships for Teacher features
  useEffect(() => {
    if (!isTeacher || !linkedAppClass?.id) {
      setLinkedAppLessons([]);
      setLinkedAppWorksheets([]);
      setLinkedAppMemberships([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const [les, ws, mem] = await Promise.all([
          loadClassLessons(linkedAppClass.id, true),
          loadClassWorksheets(linkedAppClass.id, true),
          loadClassMemberships(linkedAppClass.id),
        ]);
        if (!cancelled) {
          setLinkedAppLessons(les);
          setLinkedAppWorksheets(ws);
          setLinkedAppMemberships(mem);
        }
      } catch {
        // Ignore non-fatal sync read issues
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isTeacher, linkedAppClass?.id]);

  // Keep link candidate synced with active app class or first unlinked class
  useEffect(() => {
    if (!isTeacher) return;
    if (linkedAppClass) {
      setLinkCandidateClassId(linkedAppClass.id);
      return;
    }
    const preferred =
      appClasses.find((c) => c.id === selectedAppClassId && !c.classroomCourseId) ||
      appClasses.find((c) => !c.classroomCourseId) ||
      appClasses[0];
    setLinkCandidateClassId(preferred?.id || '');
  }, [isTeacher, linkedAppClass, appClasses, selectedAppClassId]);

  // Keep Bundle Push default class synced
  useEffect(() => {
    if (!isTeacher) return;
    if (prefillLessonBundle) return;
    setBundleClassId((prev) => {
      if (prev && appClasses.some((c) => c.id === prev)) return prev;
      return linkedAppClass?.id || selectedAppClassId || appClasses[0]?.id || '';
    });
  }, [isTeacher, linkedAppClass?.id, selectedAppClassId, appClasses, prefillLessonBundle]);

  // Load lessons & worksheets for selected bundleClassId
  useEffect(() => {
    if (!isTeacher || !bundleClassId) {
      setBundleLessons([]);
      setBundleWorksheets([]);
      return;
    }
    if (linkedAppClass?.id === bundleClassId) {
      setBundleLessons(linkedAppLessons);
      setBundleWorksheets(linkedAppWorksheets);
      setBundleLessonId((prev) =>
        prev && linkedAppLessons.some((l) => l.id === prev) ? prev : linkedAppLessons[0]?.id || ''
      );
      return;
    }
    let cancelled = false;
    setBundleDataLoading(true);
    void (async () => {
      try {
        const [les, ws] = await Promise.all([
          loadClassLessons(bundleClassId, true),
          loadClassWorksheets(bundleClassId, true),
        ]);
        if (!cancelled) {
          setBundleLessons(les);
          setBundleWorksheets(ws);
          setBundleLessonId((prev) =>
            prev && les.some((l) => l.id === prev) ? prev : les[0]?.id || ''
          );
        }
      } catch {
        if (!cancelled) {
          setBundleLessons([]);
          setBundleWorksheets([]);
        }
      } finally {
        if (!cancelled) setBundleDataLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isTeacher, bundleClassId, linkedAppClass?.id, linkedAppLessons, linkedAppWorksheets]);

  // Auto-check worksheets & assignments linked to chosen bundleLessonId
  useEffect(() => {
    if (!bundleLessonId) {
      setBundleWorksheetIds({});
      setBundleAssignmentIds({});
      return;
    }
    const wsMap: Record<string, boolean> = {};
    for (const ws of bundleWorksheets) {
      if (ws.lessonId === bundleLessonId) {
        wsMap[ws.id] = true;
      }
    }
    setBundleWorksheetIds(wsMap);

    const asgMap: Record<string, boolean> = {};
    for (const asg of appAssignments) {
      if (asg.lessonId === bundleLessonId && (!bundleClassId || asg.classId === bundleClassId)) {
        asgMap[asg.id] = true;
      }
    }
    setBundleAssignmentIds(asgMap);
  }, [bundleLessonId, bundleClassId, bundleWorksheets, appAssignments]);

  // Handle jump from Lesson Card -> "Đẩy lên Classroom"
  useEffect(() => {
    if (!prefillLessonBundle || !isTeacher) return;
    const matchedClass = appClasses.find((c) => c.id === prefillLessonBundle.classId);
    if (matchedClass?.classroomCourseId && courses.some((c) => c.id === matchedClass.classroomCourseId)) {
      setSelectedCourseId(matchedClass.classroomCourseId);
    }
    setSubTab('coursework');
    setShowBundlePushPanel(true);
    setShowCreateWorkForm(false);
    setBundleClassId(prefillLessonBundle.classId);
    setBundleLessonId(prefillLessonBundle.lessonId);
    onConsumePrefillLessonBundle?.();
  }, [prefillLessonBundle, isTeacher, appClasses, courses, onConsumePrefillLessonBundle]);

  useEffect(() => {
    if (prefillAssignment && isTeacher) {
      setSubTab('coursework');
      setShowCreateWorkForm(true);
      setShowBundlePushPanel(false);
      setCwTitle(prefillAssignment.title);
      setCwDesc(
        `${prefillAssignment.subtitle || 'Bài luyện từ vựng Cambridge Flyers'}\nMở link đính kèm bên dưới để luyện tập trực tuyến trên Học cùng Ms.Như.`
      );
      setCwLink(buildAssignmentUrl(prefillAssignment.id, true, prefillAssignment.classId));
      setCwMaxPoints('100');
      onConsumePrefillAssignment?.();
    }
  }, [prefillAssignment, isTeacher, onConsumePrefillAssignment]);

  // Student Unified 1-Screen To-Do aggregation across up to 3 active courses
  useEffect(() => {
    if (isTeacher || !accessToken || visibleCourses.length === 0) return;
    let cancelled = false;
    setStudentTodoLoading(true);
    void (async () => {
      try {
        const activeList = visibleCourses
          .filter((c) => c.courseState === 'ACTIVE')
          .slice(0, 3);
        const aggregated: StudentClassroomTodoItem[] = [];
        await Promise.all(
          activeList.map(async (course) => {
            try {
              const works = await listCourseWork(course.id);
              const subset = works.slice(0, 6);
              const subPairs = await Promise.allSettled(
                subset.map(async (cw) => {
                  const list = await listStudentSubmissions(course.id, cw.id, 'me');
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
                let matchedClassId: string | undefined;
                let matchedWorksheetId: string | undefined;
                let matchedAssignmentId: string | undefined;
                let matchedLessonId: string | undefined;
                for (const lk of links) {
                  const parsed = parseInternalAppLink(lk.url);
                  if (parsed && !internalUrl) {
                    internalUrl = parsed.relativeUrl;
                    internalKindLabel = parsed.kindLabel;
                    matchedClassId = parsed.classId;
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
                  dueDateSort: getDueDateSortValue(cw),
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
              // Ignore single course errors cleanly
            }
          })
        );

        aggregated.sort((a, b) => {
          const aDone = a.submissionState === 'TURNED_IN' || a.submissionState === 'RETURNED' ? 1 : 0;
          const bDone = b.submissionState === 'TURNED_IN' || b.submissionState === 'RETURNED' ? 1 : 0;
          if (aDone !== bDone) return aDone - bDone;
          return a.dueDateSort - b.dueDateSort;
        });

        if (!cancelled) {
          setStudentTodoItems(aggregated);
          onStudentTodoChange?.(aggregated);
        }
      } finally {
        if (!cancelled) setStudentTodoLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isTeacher, accessToken, visibleCourses, onStudentTodoChange]);

  const handleConnectGoogleClassroom = async () => {
    setConnecting(true);
    setErrorMessage(null);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setAccessToken(result.accessToken);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-blocked') {
        setErrorMessage('Trình duyệt đã chặn cửa sổ đăng nhập Google. Vui lòng cho phép popup rồi thử lại.');
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Không thể kết nối Google Classroom. Vui lòng thử lại.'
        );
      }
    } finally {
      setConnecting(false);
    }
  };

  const copyText = async (text: string, key: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } else {
      setErrorMessage(`Trình duyệt chặn chép tự động. Link cần sao chép: ${text}`);
    }
  };

  const flashStatus = (msg: string) => {
    setStatusMessage(msg);
    setErrorMessage(null);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const executeConfirmedAction = async () => {
    if (!confirmDialog) return;
    setConfirmBusy(true);
    try {
      await confirmDialog.onConfirm();
      setConfirmDialog(null);
    } catch (err) {
      setConfirmDialog(null);
      handleApiError(err);
    } finally {
      setConfirmBusy(false);
    }
  };

  // --- Mutating actions (ALL gated behind explicit confirmation dialog) ---

  const handleRequestCreateCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseName.trim()) {
      setErrorMessage('Vui lòng nhập tên lớp Google Classroom.');
      return;
    }
    setConfirmDialog({
      title: 'Xác nhận tạo lớp học mới trên Google Classroom?',
      description: 'Thao tác này sẽ tạo một lớp học mới trực tiếp trong tài khoản Google Classroom của bạn.',
      details: [
        `Tên lớp: ${newCourseName.trim()}`,
        ...(newCourseSection.trim() ? [`Phân nhóm / Lịch học: ${newCourseSection.trim()}`] : []),
        ...(newCourseRoom.trim() ? [`Phòng học: ${newCourseRoom.trim()}`] : []),
      ],
      confirmLabel: 'Tạo lớp trên Google Classroom',
      tone: 'primary',
      onConfirm: async () => {
        const created = await createClassroomCourse({
          name: newCourseName,
          section: newCourseSection,
          room: newCourseRoom,
          description: newCourseDesc,
        });
        setNewCourseName('');
        setNewCourseSection('');
        setNewCourseRoom('');
        setNewCourseDesc('');
        setShowCreateCourseForm(false);
        await loadCourses();
        setSelectedCourseId(created.id);
        flashStatus(`Đã tạo lớp "${created.name}" trên Google Classroom.`);
      },
    });
  };

  const handleRequestToggleCourseState = (course: ClassroomCourse) => {
    const nextState = course.courseState === 'ARCHIVED' ? 'ACTIVE' : 'ARCHIVED';
    setConfirmDialog({
      title:
        nextState === 'ARCHIVED'
          ? 'Lưu trữ lớp học trên Google Classroom?'
          : 'Khôi phục lớp học trên Google Classroom?',
      description:
        nextState === 'ARCHIVED'
          ? `Lớp "${course.name}" sẽ chuyển sang trạng thái Lưu trữ (ARCHIVED) trên Google Classroom.`
          : `Lớp "${course.name}" sẽ được mở hoạt động trở lại (ACTIVE) trên Google Classroom.`,
      confirmLabel: nextState === 'ARCHIVED' ? 'Xác nhận lưu trữ' : 'Khôi phục lớp',
      tone: 'primary',
      onConfirm: async () => {
        await updateClassroomCourseState(course.id, nextState);
        await loadCourses();
        flashStatus(
          nextState === 'ARCHIVED'
            ? `Đã chuyển lớp "${course.name}" sang trạng thái lưu trữ.`
            : `Đã mở lại lớp "${course.name}".`
        );
      },
    });
  };

  const handleRequestDeleteCourse = (course: ClassroomCourse) => {
    setConfirmDialog({
      title: 'Xóa vĩnh viễn lớp học khỏi Google Classroom?',
      description:
        'Hành động này không thể hoàn tác. Google Classroom chỉ cho phép xóa các lớp đã lưu trữ (ARCHIVED).',
      details: [`Lớp sẽ bị xóa: ${course.name}`, `ID: ${course.id}`],
      confirmLabel: 'Xóa vĩnh viễn lớp này',
      tone: 'danger',
      onConfirm: async () => {
        await deleteClassroomCourse(course.id);
        await loadCourses();
        flashStatus(`Đã xóa lớp "${course.name}" khỏi Google Classroom.`);
      },
    });
  };

  const handleQuickFillFromAppResource = (value: string) => {
    if (!value) return;
    if (value.startsWith('asg:')) {
      const id = value.slice(4);
      const found = appAssignments.find((a) => a.id === id);
      if (found) {
        setCwTitle(found.title);
        setCwDesc(
          `${found.subtitle || 'Bài tập luyện từ vựng Flyers'}\nBấm vào liên kết đính kèm để làm bài và lưu điểm tự động.`
        );
        setCwLink(buildAssignmentUrl(found.id, true, found.classId));
      }
    } else if (value.startsWith('deck:')) {
      const id = value.slice(5);
      const found = builtInDecks.find((d) => d.id === id);
      if (found) {
        setCwTitle(`Luyện từ vựng: ${found.title}`);
        setCwDesc(
          `${found.subtitle}\nHoàn thành luyện tập gõ từ / nghe chính tả tại liên kết đính kèm.`
        );
        setCwLink(buildDeckUrl(found, true));
      }
    }
  };

  const handleRequestCreateCourseWork = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse) return;
    if (!cwTitle.trim()) {
      setErrorMessage('Vui lòng nhập tiêu đề bài tập.');
      return;
    }
    const parsedPoints = cwMaxPoints.trim() ? Number(cwMaxPoints) : undefined;
    setConfirmDialog({
      title: 'Xác nhận giao bài tập lên Google Classroom?',
      description: `Bài tập mới sẽ được đăng công khai (PUBLISHED) cho học viên trong lớp "${selectedCourse.name}".`,
      details: [
        `Tiêu đề: ${cwTitle.trim()}`,
        ...(cwDueDate ? [`Hạn nộp: ${cwDueDate}`] : []),
        ...(parsedPoints !== undefined && !Number.isNaN(parsedPoints)
          ? [`Thang điểm: ${parsedPoints}`]
          : []),
        ...(cwLink.trim() ? [`Link đính kèm: ${cwLink.trim()}`] : []),
      ],
      confirmLabel: 'Đăng bài tập ngay',
      tone: 'primary',
      onConfirm: async () => {
        await createCourseWork(selectedCourse.id, {
          title: cwTitle,
          description: cwDesc,
          linkUrl: cwLink,
          maxPoints: parsedPoints,
          dueDateIso: cwDueDate,
          topicId: cwTopicId || undefined,
        });
        setCwTitle('');
        setCwDesc('');
        setCwLink('');
        setCwDueDate('');
        setCwTopicId('');
        setShowCreateWorkForm(false);
        await loadSelectedCourseDetails(selectedCourse.id);
        flashStatus('Đã đăng bài tập lên Google Classroom.');
      },
    });
  };

  const handleRequestDeleteCourseWork = (cw: ClassroomCourseWork) => {
    if (!selectedCourse) return;
    setConfirmDialog({
      title: 'Xóa bài tập khỏi Google Classroom?',
      description: 'Bài tập và dữ liệu bài nộp gắn với bài tập này trên Google Classroom sẽ bị xóa vĩnh viễn.',
      details: [`Bài tập: ${cw.title}`, `Lớp: ${selectedCourse.name}`],
      confirmLabel: 'Xóa bài tập',
      tone: 'danger',
      onConfirm: async () => {
        await deleteCourseWork(selectedCourse.id, cw.id);
        if (activeWorkForSubmissions?.id === cw.id) {
          setActiveWorkForSubmissions(null);
          setWorkSubmissions([]);
        }
        await loadSelectedCourseDetails(selectedCourse.id);
        flashStatus(`Đã xóa bài tập "${cw.title}".`);
      },
    });
  };

  // --- Course <-> App Class Linking Handlers (Feature 3) ---
  const handleLinkSelectedCourseToAppClass = async () => {
    if (!selectedCourse || !linkCandidateClassId) return;
    const targetClass = appClasses.find((c) => c.id === linkCandidateClassId);
    if (!targetClass) return;
    setLinkingBusy(true);
    setErrorMessage(null);
    try {
      await linkClassroomCourseToAppClass(targetClass, selectedCourse.id, selectedCourse.name);
      await onRefreshAppClasses?.();
      flashStatus(`Đã liên kết "${selectedCourse.name}" với lớp App "${targetClass.name}".`);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLinkingBusy(false);
    }
  };

  const handleUnlinkSelectedCourse = async () => {
    if (!linkedAppClass) return;
    setLinkingBusy(true);
    setErrorMessage(null);
    try {
      await unlinkClassroomCourseFromAppClass(linkedAppClass);
      await onRefreshAppClasses?.();
      flashStatus(`Đã hủy liên kết lớp App "${linkedAppClass.name}".`);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLinkingBusy(false);
    }
  };

  const handleCreateAndLinkAppClassFromCourse = async () => {
    if (!selectedCourse || !user) {
      setErrorMessage('Cần thông tin tài khoản giáo viên để tạo lớp App mới.');
      return;
    }
    setLinkingBusy(true);
    setErrorMessage(null);
    try {
      const newClassId = `cls_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const joinCode = generateClassJoinCode('FLY');
      const payloadClass: Classroom = {
        id: newClassId,
        teacherId: user.uid,
        teacherName: user.displayName || 'Cô giáo',
        name: selectedCourse.name,
        gradeLevel: selectedCourse.section || 'Cambridge Flyers',
        description: selectedCourse.description || 'Đồng bộ từ Google Classroom',
        joinCode,
        status: 'active',
      };
      await saveClassroomToCloud(user, {
        id: payloadClass.id,
        name: payloadClass.name,
        gradeLevel: payloadClass.gradeLevel,
        description: payloadClass.description,
        joinCode: payloadClass.joinCode,
        status: 'active',
      });
      await linkClassroomCourseToAppClass(payloadClass, selectedCourse.id, selectedCourse.name);
      await onRefreshAppClasses?.();
      flashStatus(
        `Đã tạo lớp App "${payloadClass.name}" (mã ${joinCode}) và liên kết tự động với Google Classroom.`
      );
    } catch (err) {
      handleApiError(err);
    } finally {
      setLinkingBusy(false);
    }
  };

  // --- 1-Click Unit/Lesson Bundle Push (Feature 1) ---
  const selectedBundleLesson = useMemo(
    () => bundleLessons.find((l) => l.id === bundleLessonId) || null,
    [bundleLessons, bundleLessonId]
  );

  const bundleAvailableWorksheets = useMemo(
    () =>
      selectedBundleLesson
        ? bundleWorksheets.filter((w) => w.lessonId === selectedBundleLesson.id)
        : [],
    [bundleWorksheets, selectedBundleLesson]
  );

  const bundleAvailableAssignments = useMemo(
    () =>
      selectedBundleLesson
        ? appAssignments.filter(
            (a) =>
              a.lessonId === selectedBundleLesson.id &&
              (!bundleClassId || a.classId === bundleClassId)
          )
        : [],
    [appAssignments, selectedBundleLesson, bundleClassId]
  );

  const handleRequestBundlePush = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse || !selectedBundleLesson) {
      setErrorMessage('Vui lòng chọn lớp App và Lesson để đẩy lên Classroom.');
      return;
    }
    const chosenWorksheets = bundleAvailableWorksheets.filter((w) => bundleWorksheetIds[w.id]);
    const chosenAssignments = bundleAvailableAssignments.filter((a) => bundleAssignmentIds[a.id]);
    if (
      !bundleIncludeTopic &&
      !bundleIncludeLessonMaterial &&
      !bundleIncludeReviewBoards &&
      chosenWorksheets.length === 0 &&
      chosenAssignments.length === 0
    ) {
      setErrorMessage('Vui lòng chọn ít nhất 1 mục để đẩy lên Google Classroom.');
      return;
    }

    const topicName = selectedBundleLesson.unitLabel
      ? `${selectedBundleLesson.unitLabel} · ${selectedBundleLesson.title}`
      : selectedBundleLesson.title;

    const previewDetails: string[] = [
      `Lớp Classroom đích: ${selectedCourse.name}`,
      ...(bundleIncludeTopic ? [`Chủ đề (Topic): ${topicName}`] : []),
      ...(bundleIncludeLessonMaterial
        ? [`Tài liệu bài giảng: ${selectedBundleLesson.title}`]
        : []),
      ...(bundleIncludeReviewBoards ? ['Tài liệu ôn tập: Bộ 19 bảng ôn Flyers'] : []),
      ...chosenWorksheets.map((w) => `Bài tập Worksheet: ${w.title} (${w.totalPoints} điểm)`),
      ...chosenAssignments.map((a) => `Bài tập từ vựng: ${a.title} (100 điểm)`),
      ...(bundleDueDate ? [`Hạn nộp chung: ${bundleDueDate}`] : []),
    ];

    setConfirmDialog({
      title: 'Xác nhận đẩy trọn bộ Unit / Lesson lên Google Classroom?',
      description:
        'Hệ thống sẽ tự động tạo Chủ đề (nếu chưa có), đăng tài liệu bài học và giao các bài tập đính kèm link làm trực tuyến trên Học cùng Ms.Như.',
      details: previewDetails,
      confirmLabel: 'Đẩy trọn bộ ngay',
      tone: 'primary',
      onConfirm: async () => {
        let targetTopicId: string | undefined = selectedBundleLesson.classroomTopicId || undefined;
        if (bundleIncludeTopic) {
          const { topic } = await ensureCourseTopic(selectedCourse.id, topicName, topics);
          targetTopicId = topic.topicId;
          await linkLessonToClassroomTopic(
            bundleClassId,
            selectedBundleLesson.id,
            selectedCourse.id,
            topic.topicId
          );
        }

        let createdCount = 0;
        if (bundleIncludeLessonMaterial) {
          await createCourseWorkMaterial(selectedCourse.id, {
            title: selectedBundleLesson.unitLabel
              ? `${selectedBundleLesson.unitLabel}: ${selectedBundleLesson.title}`
              : selectedBundleLesson.title,
            description:
              selectedBundleLesson.summary ||
              'Mở bài giảng điện tử kèm từ vựng và ví dụ phát âm trực tuyến.',
            linkUrl: buildLessonUrl(bundleClassId, selectedBundleLesson.id, true),
            topicId: targetTopicId,
          });
          createdCount += 1;
        }

        if (bundleIncludeReviewBoards) {
          await createCourseWorkMaterial(selectedCourse.id, {
            title: 'Bộ 19 Bảng ôn tập Cambridge Flyers (Ms.Như)',
            description: 'Tài liệu tổng hợp 19 bảng trọng tâm nghe – đọc – viết Flyers.',
            linkUrl: buildReviewUrl('boards', undefined, true),
            topicId: targetTopicId,
          });
          createdCount += 1;
        }

        for (const ws of chosenWorksheets) {
          const created = await createCourseWork(selectedCourse.id, {
            title: ws.title,
            description:
              ws.instructions ||
              'Làm phiếu Worksheet trực tuyến trên Học cùng Ms.Như để lưu điểm tự động.',
            linkUrl: buildWorksheetUrl(bundleClassId, ws.id, true),
            maxPoints: ws.totalPoints || 100,
            dueDateIso: bundleDueDate || ws.dueDate || undefined,
            topicId: targetTopicId,
          });
          await linkWorksheetToClassroomCourseWork(
            bundleClassId,
            ws.id,
            selectedCourse.id,
            created.id
          );
          createdCount += 1;
        }

        for (const asg of chosenAssignments) {
          const created = await createCourseWork(selectedCourse.id, {
            title: asg.title,
            description:
              asg.subtitle ||
              'Luyện từ vựng Flyers (gõ từ / nghe chính tả) trên Học cùng Ms.Như.',
            linkUrl: buildAssignmentUrl(asg.id, true, asg.classId),
            maxPoints: 100,
            dueDateIso: bundleDueDate || asg.dueDate || undefined,
            topicId: targetTopicId,
          });
          await linkAssignmentToClassroomCourseWork(
            asg.id,
            asg.classId,
            selectedCourse.id,
            created.id
          );
          createdCount += 1;
        }

        setShowBundlePushPanel(false);
        await loadSelectedCourseDetails(selectedCourse.id);
        await onRefreshAppClasses?.();
        flashStatus(`Đã đẩy trọn bộ ${createdCount} mục lên lớp "${selectedCourse.name}".`);
      },
    });
  };

  // --- Grade Sync from App to Classroom (Feature 2) ---
  const gradeSyncSourceOptions = useMemo(() => {
    const opts: Array<{ key: string; label: string }> = [];
    for (const ws of linkedAppWorksheets) {
      opts.push({
        key: `ws:${ws.classId}:${ws.id}`,
        label: `[Worksheet] ${ws.title} (${ws.totalPoints}đ)`,
      });
    }
    const scopedAssignments = linkedAppClass
      ? appAssignments.filter((a) => a.classId === linkedAppClass.id || a.classId === 'all')
      : appAssignments;
    for (const asg of scopedAssignments) {
      opts.push({
        key: `asg:${asg.classId}:${asg.id}`,
        label: `[Từ vựng] ${asg.title}`,
      });
    }
    return opts;
  }, [linkedAppWorksheets, linkedAppClass, appAssignments]);

  const loadGradeSyncData = useCallback(
    async (sourceKey: string) => {
      if (!sourceKey) {
        setGradeSyncAppSubs([]);
        return;
      }
      setGradeSyncLoading(true);
      try {
        if (sourceKey.startsWith('ws:')) {
          const [, classId, wsId] = sourceKey.split(':');
          const subs: WorksheetSubmission[] = await loadWorksheetSubmissions(classId, wsId);
          setGradeSyncAppSubs(
            subs.map((s) => ({
              studentId: s.studentId,
              studentName: s.studentName,
              rawScore: s.score,
              rawMax: Math.max(1, s.maxScore || 100),
              detailLabel: `${s.score}/${s.maxScore || 100} điểm`,
            }))
          );
        } else if (sourceKey.startsWith('asg:')) {
          const [, classId, asgId] = sourceKey.split(':');
          const subs: AssignmentSubmission[] = await loadAssignmentSubmissions(asgId, classId);
          setGradeSyncAppSubs(
            subs.map((s) => {
              const total = Math.max(1, s.totalItems || 1);
              const pct = Math.min(100, Math.round((s.masteredCount / total) * 100));
              return {
                studentId: s.studentId,
                studentName: s.studentName,
                rawScore: pct,
                rawMax: 100,
                detailLabel: `${s.masteredCount}/${total} từ (${pct}%)`,
              };
            })
          );
        }
      } catch (err) {
        handleApiError(err);
        setGradeSyncAppSubs([]);
      } finally {
        setGradeSyncLoading(false);
      }
    },
    [handleApiError]
  );

  const detectDefaultSourceKeyForWork = useCallback(
    (cw: ClassroomCourseWork): string => {
      const wsDirect = linkedAppWorksheets.find((w) => w.classroomCourseWorkId === cw.id);
      if (wsDirect) return `ws:${wsDirect.classId}:${wsDirect.id}`;
      const asgDirect = appAssignments.find((a) => a.classroomCourseWorkId === cw.id);
      if (asgDirect) return `asg:${asgDirect.classId}:${asgDirect.id}`;

      for (const lk of extractMaterialLinks(cw.materials)) {
        const parsed = parseInternalAppLink(lk.url);
        if (!parsed) continue;
        if (parsed.worksheetId) {
          const cId = parsed.classId || linkedAppClass?.id;
          if (cId) return `ws:${cId}:${parsed.worksheetId}`;
        }
        if (parsed.assignmentId) {
          const foundAsg = appAssignments.find((a) => a.id === parsed.assignmentId);
          const cId = parsed.classId || foundAsg?.classId || 'all';
          return `asg:${cId}:${parsed.assignmentId}`;
        }
      }
      return '';
    },
    [linkedAppWorksheets, appAssignments, linkedAppClass?.id]
  );

  const handleInspectSubmissions = async (cw: ClassroomCourseWork) => {
    if (!selectedCourse) return;
    setActiveWorkForSubmissions(cw);
    setSubmissionsLoading(true);
    setErrorMessage(null);
    setGradeSyncManualMatch({});
    const autoKey = detectDefaultSourceKeyForWork(cw);
    setGradeSyncSourceKey(autoKey);
    if (autoKey) {
      void loadGradeSyncData(autoKey);
    } else {
      setGradeSyncAppSubs([]);
    }
    try {
      const list = await listStudentSubmissions(selectedCourse.id, cw.id);
      setWorkSubmissions(list);
      const nextDrafts: Record<string, string> = {};
      for (const s of list) {
        const val = s.assignedGrade ?? s.draftGrade;
        nextDrafts[s.id] = val !== undefined ? String(val) : '';
      }
      setGradeDrafts(nextDrafts);
    } catch (err) {
      handleApiError(err);
      setWorkSubmissions([]);
    } finally {
      setSubmissionsLoading(false);
    }
  };

  // Compute auto-matched App score row per Classroom submission
  const gradeSyncMatchedRows = useMemo(() => {
    if (!activeWorkForSubmissions || gradeSyncAppSubs.length === 0) return [];
    const targetMax = activeWorkForSubmissions.maxPoints || 100;

    return workSubmissions.map((sub) => {
      const stu = studentByUserId[sub.userId];
      const classroomName = stu?.profile?.name?.fullName || '';
      const classroomEmailPrefix = (stu?.profile?.emailAddress || '').split('@')[0] || '';
      const manualStudentId = gradeSyncManualMatch[sub.id];

      let matchedApp: NormalizedAppScoreRow | undefined;
      if (manualStudentId === '__none__') {
        matchedApp = undefined;
      } else if (manualStudentId) {
        matchedApp = gradeSyncAppSubs.find((r) => r.studentId === manualStudentId);
      } else {
        const nameKey = normalizeVietnameseMatchKey(classroomName);
        const emailKey = normalizeVietnameseMatchKey(classroomEmailPrefix);
        matchedApp = gradeSyncAppSubs.find((r) => {
          const appKey = normalizeVietnameseMatchKey(r.studentName);
          if (nameKey && appKey && (appKey === nameKey || appKey.includes(nameKey) || nameKey.includes(appKey))) {
            return true;
          }
          if (emailKey && appKey && appKey.replace(/\s+/g, '') === emailKey.replace(/\s+/g, '')) {
            return true;
          }
          return false;
        });
      }

      const scaledGrade = matchedApp
        ? Math.max(0, Math.min(targetMax, Math.round((matchedApp.rawScore / matchedApp.rawMax) * targetMax)))
        : null;

      return {
        sub,
        classroomName: classroomName || `User ${sub.userId.slice(0, 8)}`,
        matchedApp,
        scaledGrade,
        needsUpdate:
          scaledGrade !== null &&
          scaledGrade !== sub.assignedGrade,
      };
    });
  }, [activeWorkForSubmissions, gradeSyncAppSubs, workSubmissions, studentByUserId, gradeSyncManualMatch]);

  const handleRequestBulkGradeSync = () => {
    if (!selectedCourse || !activeWorkForSubmissions) return;
    const rowsToSync = gradeSyncMatchedRows.filter((r) => r.scaledGrade !== null);
    if (rowsToSync.length === 0) {
      setErrorMessage('Chưa có học viên nào khớp điểm để đồng bộ.');
      return;
    }
    const maxPts = activeWorkForSubmissions.maxPoints || 100;
    setConfirmDialog({
      title: 'Xác nhận đồng bộ điểm từ App sang Google Classroom?',
      description: `Cập nhật điểm cho ${rowsToSync.length} học viên trong bài "${activeWorkForSubmissions.title}" trên lớp "${selectedCourse.name}".`,
      details: rowsToSync
        .slice(0, 8)
        .map(
          (r) =>
            `${r.classroomName}: ${r.scaledGrade}/${maxPts} điểm (${r.matchedApp?.detailLabel || ''})`
        )
        .concat(rowsToSync.length > 8 ? [`... và ${rowsToSync.length - 8} học viên khác`] : []),
      confirmLabel: `Đồng bộ ${rowsToSync.length} điểm`,
      tone: 'primary',
      onConfirm: async () => {
        for (const r of rowsToSync) {
          await gradeStudentSubmission(
            selectedCourse.id,
            activeWorkForSubmissions.id,
            r.sub.id,
            r.scaledGrade!
          );
        }
        await handleInspectSubmissions(activeWorkForSubmissions);
        flashStatus(`Đã đồng bộ điểm cho ${rowsToSync.length} học viên lên Google Classroom.`);
      },
    });
  };

  const handleRequestSaveGrade = (sub: ClassroomSubmission) => {
    if (!selectedCourse || !activeWorkForSubmissions) return;
    const raw = gradeDrafts[sub.id]?.trim() ?? '';
    const num = Number(raw);
    if (!raw || Number.isNaN(num) || num < 0) {
      setErrorMessage('Vui lòng nhập điểm số hợp lệ (số >= 0).');
      return;
    }
    const studentName =
      studentByUserId[sub.userId]?.profile?.name?.fullName || `Học viên (${sub.userId.slice(0, 8)})`;
    setConfirmDialog({
      title: 'Xác nhận cập nhật điểm lên Google Classroom?',
      description: 'Điểm số mới sẽ được lưu vào bài nộp của học viên trên Google Classroom.',
      details: [
        `Học viên: ${studentName}`,
        `Bài tập: ${activeWorkForSubmissions.title}`,
        `Điểm cập nhật: ${num}${activeWorkForSubmissions.maxPoints ? ` / ${activeWorkForSubmissions.maxPoints}` : ''}`,
      ],
      confirmLabel: 'Lưu điểm',
      tone: 'primary',
      onConfirm: async () => {
        await gradeStudentSubmission(
          selectedCourse.id,
          activeWorkForSubmissions.id,
          sub.id,
          num
        );
        await handleInspectSubmissions(activeWorkForSubmissions);
        flashStatus(`Đã cập nhật điểm cho ${studentName}.`);
      },
    });
  };

  // --- Weekly Summary & Honor Roll Generator (Feature 4) ---
  const handleGenerateWeeklySummaryDraft = async () => {
    const targetClass =
      linkedAppClass ||
      appClasses.find((c) => c.id === selectedAppClassId) ||
      appClasses[0];
    if (!targetClass) {
      setErrorMessage('Chưa có lớp App nào để tổng hợp dữ liệu.');
      return;
    }
    setWeeklyDraftBusy(true);
    setErrorMessage(null);
    try {
      const [members, worksheets] = await Promise.all([
        loadClassMemberships(targetClass.id),
        loadClassWorksheets(targetClass.id, true),
      ]);
      const activeMembers = members.filter((m) => m.status === 'active');
      const publishedWs = worksheets.filter((w) => w.status === 'published');
      const classAsgs = appAssignments.filter(
        (a) => a.classId === targetClass.id && a.status === 'open'
      );

      const wsSubLists = await Promise.all(
        publishedWs.slice(0, 6).map((w) => loadWorksheetSubmissions(targetClass.id, w.id))
      );
      const asgSubLists = await Promise.all(
        classAsgs.slice(0, 6).map((a) => loadAssignmentSubmissions(a.id, a.classId))
      );

      const scoreByStudent: Record<
        string,
        { name: string; totalPct: number; count: number; completedTasks: number }
      > = {};
      for (const m of activeMembers) {
        scoreByStudent[m.studentId] = {
          name: m.studentName,
          totalPct: 0,
          count: 0,
          completedTasks: 0,
        };
      }

      wsSubLists.forEach((subs) => {
        subs.forEach((s) => {
          const pct = Math.round((s.score / Math.max(1, s.maxScore)) * 100);
          if (!scoreByStudent[s.studentId]) {
            scoreByStudent[s.studentId] = {
              name: s.studentName,
              totalPct: 0,
              count: 0,
              completedTasks: 0,
            };
          }
          scoreByStudent[s.studentId].totalPct += pct;
          scoreByStudent[s.studentId].count += 1;
          scoreByStudent[s.studentId].completedTasks += 1;
        });
      });

      asgSubLists.forEach((subs) => {
        subs.forEach((s) => {
          const pct = Math.round((s.masteredCount / Math.max(1, s.totalItems)) * 100);
          if (!scoreByStudent[s.studentId]) {
            scoreByStudent[s.studentId] = {
              name: s.studentName,
              totalPct: 0,
              count: 0,
              completedTasks: 0,
            };
          }
          scoreByStudent[s.studentId].totalPct += pct;
          scoreByStudent[s.studentId].count += 1;
          if (s.completed) scoreByStudent[s.studentId].completedTasks += 1;
        });
      });

      const ranked = Object.values(scoreByStudent)
        .filter((r) => r.count > 0)
        .map((r) => ({ ...r, avg: Math.round(r.totalPct / r.count) }))
        .sort((a, b) => b.avg - a.avg || b.completedTasks - a.completedTasks);

      const topStars = ranked.slice(0, 3);
      const pendingWs = publishedWs.filter((_, idx) => (wsSubLists[idx] || []).length < activeMembers.length);

      const lines: string[] = [
        `🌟 TỔNG KẾT TUẦN HỌC — ${targetClass.name.toUpperCase()}`,
        `👩‍🎓 Sĩ số đang học: ${activeMembers.length} học viên | Học viên đã nộp bài: ${ranked.length}/${Math.max(activeMembers.length, ranked.length)}`,
        '',
      ];

      if (topStars.length > 0) {
        lines.push('🏆 VINH DANH HỌC VIÊN TÍCH CỰC & ĐIỂM CAO:');
        topStars.forEach((st, idx) => {
          lines.push(`  ${idx + 1}. ${st.name} — Điểm TB ${st.avg}% (${st.completedTasks} bài hoàn thành)`);
        });
        lines.push('');
      }

      if (pendingWs.length > 0) {
        lines.push('📌 NHẮC NHỞ BÀI TẬP CẦN HOÀN THÀNH:');
        pendingWs.slice(0, 3).forEach((w) => {
          lines.push(`  • Worksheet: ${w.title}${w.dueDate ? ` (Hạn: ${w.dueDate})` : ''}`);
        });
        lines.push('');
      }

      lines.push(
        '👉 Các con bấm vào link ôn tập đính kèm bên dưới để hoàn thành bài và tích XP cho bạn đồng hành nhé!'
      );

      setAnnouncementText(lines.join('\n'));
      setAnnouncementLink(buildReviewUrl('boards', undefined, true));
      flashStatus('Đã soạn nháp bản tin tổng kết tuần từ dữ liệu lớp App. Cô giáo có thể chỉnh sửa trước khi đăng.');
    } catch (err) {
      handleApiError(err);
    } finally {
      setWeeklyDraftBusy(false);
    }
  };

  // --- Guardian Links Lookup (Feature 6) ---
  const handleLoadGuardians = useCallback(async () => {
    if (!isTeacher || students.length === 0) return;
    setGuardiansLoading(true);
    setGuardianNotice(null);
    try {
      const subset = students.slice(0, 25);
      const entries = await Promise.all(
        subset.map(async (stu) => {
          const res = await listStudentGuardians(stu.userId);
          return [stu.userId, res] as const;
        })
      );
      const map: Record<string, GuardianLookupResult> = {};
      let firstReason: string | undefined;
      for (const [uid, res] of entries) {
        map[uid] = res;
        if (res.unavailableReason && !firstReason) {
          firstReason = res.unavailableReason;
        }
      }
      setGuardiansByStudentId(map);
      if (firstReason) {
        setGuardianNotice(firstReason);
      }
    } finally {
      setGuardiansLoading(false);
    }
  }, [isTeacher, students]);

  useEffect(() => {
    if (
      isTeacher &&
      subTab === 'roster' &&
      selectedCourse?.id &&
      students.length > 0 &&
      loadedGuardianCourseRef.current !== selectedCourse.id
    ) {
      loadedGuardianCourseRef.current = selectedCourse.id;
      void handleLoadGuardians();
    }
  }, [isTeacher, subTab, selectedCourse?.id, students.length, handleLoadGuardians]);

  const handleRequestCreateAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse) return;
    if (!announcementText.trim()) {
      setErrorMessage('Vui lòng nhập nội dung thông báo.');
      return;
    }
    setConfirmDialog({
      title: 'Xác nhận đăng thông báo lên bảng tin Google Classroom?',
      description: `Thông báo sẽ được gửi đến toàn bộ học viên trong lớp "${selectedCourse.name}".`,
      details: [
        `Nội dung: ${announcementText.trim().slice(0, 140)}${announcementText.trim().length > 140 ? '...' : ''}`,
        ...(announcementLink.trim() ? [`Link đính kèm: ${announcementLink.trim()}`] : []),
      ],
      confirmLabel: 'Đăng thông báo',
      tone: 'primary',
      onConfirm: async () => {
        await createCourseAnnouncement(selectedCourse.id, {
          text: announcementText,
          linkUrl: announcementLink,
        });
        setAnnouncementText('');
        setAnnouncementLink('');
        await loadSelectedCourseDetails(selectedCourse.id);
        flashStatus('Đã đăng thông báo lên Google Classroom.');
      },
    });
  };

  const handleRequestDeleteAnnouncement = (ann: ClassroomAnnouncement) => {
    if (!selectedCourse) return;
    setConfirmDialog({
      title: 'Xóa thông báo khỏi Google Classroom?',
      description: 'Thông báo này sẽ bị xóa khỏi bảng tin lớp học và không thể khôi phục.',
      details: [`Nội dung: ${ann.text.slice(0, 120)}`],
      confirmLabel: 'Xóa thông báo',
      tone: 'danger',
      onConfirm: async () => {
        await deleteCourseAnnouncement(selectedCourse.id, ann.id);
        await loadSelectedCourseDetails(selectedCourse.id);
        flashStatus('Đã xóa thông báo khỏi bảng tin.');
      },
    });
  };

  const handleRequestCreateMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse) return;
    if (!matTitle.trim()) {
      setErrorMessage('Vui lòng nhập tên tài liệu.');
      return;
    }
    setConfirmDialog({
      title: 'Xác nhận đăng tài liệu học tập lên Google Classroom?',
      description: `Tài liệu "${matTitle.trim()}" sẽ được xuất bản trong mục Tài liệu của lớp "${selectedCourse.name}".`,
      details: [
        `Tài liệu: ${matTitle.trim()}`,
        ...(matLink.trim() ? [`Liên kết: ${matLink.trim()}`] : []),
      ],
      confirmLabel: 'Đăng tài liệu',
      tone: 'primary',
      onConfirm: async () => {
        await createCourseWorkMaterial(selectedCourse.id, {
          title: matTitle,
          description: matDesc,
          linkUrl: matLink,
          topicId: matTopicId || undefined,
        });
        setMatTitle('');
        setMatDesc('');
        setMatLink('');
        setMatTopicId('');
        setShowMaterialForm(false);
        await loadSelectedCourseDetails(selectedCourse.id);
        flashStatus('Đã đăng tài liệu lên Google Classroom.');
      },
    });
  };

  const handleRequestDeleteMaterial = (mat: ClassroomCourseWorkMaterial) => {
    if (!selectedCourse) return;
    setConfirmDialog({
      title: 'Xóa tài liệu khỏi Google Classroom?',
      description: `Tài liệu "${mat.title}" sẽ bị xóa vĩnh viễn khỏi lớp "${selectedCourse.name}".`,
      confirmLabel: 'Xóa tài liệu',
      tone: 'danger',
      onConfirm: async () => {
        await deleteCourseWorkMaterial(selectedCourse.id, mat.id);
        await loadSelectedCourseDetails(selectedCourse.id);
        flashStatus(`Đã xóa tài liệu "${mat.title}".`);
      },
    });
  };

  const handleRequestCreateTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse) return;
    if (!newTopicName.trim()) {
      setErrorMessage('Vui lòng nhập tên chủ đề.');
      return;
    }
    setConfirmDialog({
      title: 'Tạo chủ đề mới trên Google Classroom?',
      description: `Chủ đề "${newTopicName.trim()}" sẽ được thêm vào lớp "${selectedCourse.name}".`,
      confirmLabel: 'Tạo chủ đề',
      tone: 'primary',
      onConfirm: async () => {
        await createCourseTopic(selectedCourse.id, newTopicName);
        setNewTopicName('');
        await loadSelectedCourseDetails(selectedCourse.id);
        flashStatus('Đã thêm chủ đề mới.');
      },
    });
  };

  const handleRequestDeleteTopic = (topic: ClassroomTopic) => {
    if (!selectedCourse) return;
    setConfirmDialog({
      title: 'Xóa chủ đề khỏi Google Classroom?',
      description: `Chủ đề "${topic.name}" sẽ bị xóa khỏi lớp "${selectedCourse.name}". Các bài tập trong chủ đề vẫn được giữ lại.`,
      confirmLabel: 'Xóa chủ đề',
      tone: 'danger',
      onConfirm: async () => {
        await deleteCourseTopic(selectedCourse.id, topic.topicId);
        await loadSelectedCourseDetails(selectedCourse.id);
        flashStatus(`Đã xóa chủ đề "${topic.name}".`);
      },
    });
  };

  const handleRequestRemoveStudent = (student: ClassroomStudent) => {
    if (!selectedCourse) return;
    const studentName = student.profile?.name?.fullName || student.profile?.emailAddress || student.userId;
    setConfirmDialog({
      title: 'Xóa học viên khỏi lớp Google Classroom?',
      description: `Học viên "${studentName}" sẽ bị gỡ khỏi danh sách lớp "${selectedCourse.name}" trên Google Classroom.`,
      details: [
        `Học viên: ${studentName}`,
        ...(student.profile?.emailAddress ? [`Email: ${student.profile.emailAddress}`] : []),
      ],
      confirmLabel: 'Xóa khỏi lớp',
      tone: 'danger',
      onConfirm: async () => {
        await removeCourseStudent(selectedCourse.id, student.userId);
        await loadSelectedCourseDetails(selectedCourse.id);
        flashStatus(`Đã gỡ ${studentName} khỏi lớp.`);
      },
    });
  };

  // --- Shared visual tokens matching Student Atelier ---
  const cardSurface = isTeacher
    ? 'bg-white border-2 border-[#BFDBFE] rounded-3xl shadow-sm'
    : 'bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl shadow-sm';
  const subSurface = isTeacher
    ? 'bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl'
    : 'bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl';
  const headingColor = 'font-display font-extrabold text-[#0F2744]';
  const mutedColor = 'text-[#5A6577]';

  const renderMaterialLinkChip = (
    lk: { url: string; title: string },
    key: string,
    compact = false
  ) => {
    const parsed = parseInternalAppLink(lk.url);
    if (parsed && onOpenAppUrl) {
      return (
        <button
          key={key}
          type="button"
          onClick={() => onOpenAppUrl(parsed.relativeUrl)}
          className={`inline-flex items-center gap-1.5 font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all max-w-xs truncate ${
            compact ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-xs'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{parsed.kindLabel}</span>
        </button>
      );
    }
    return (
      <a
        key={key}
        href={lk.url}
        target="_blank"
        rel="noopener noreferrer"
        className={`inline-flex items-center gap-1.5 font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-xl transition-colors max-w-xs truncate ${
          compact ? 'px-2.5 py-1 text-xs' : 'px-3 py-1 text-xs'
        }`}
      >
        <Link2 className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">{lk.title}</span>
      </a>
    );
  };

  // --- Unconnected / Token expired prompt ---
  if (!accessToken) {
    return (
      <section className={`${cardSurface} p-6 sm:p-8`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#0284C7]">
              <GraduationCap className="w-4 h-4" />
              <span>Tích hợp Google Classroom</span>
            </div>
            <h2 className={`text-xl sm:text-2xl ${headingColor}`}>
              {isTeacher
                ? 'Kết nối Google Classroom để đồng bộ lớp & giao bài tập'
                : 'Kết nối Google Classroom để xem bài tập & thông báo từ lớp'}
            </h2>
            <p className={`text-sm leading-relaxed ${mutedColor}`}>
              {isTeacher
                ? 'Đăng nhập bằng tài khoản Google để xem danh sách lớp Google Classroom, đăng bài tập từ vựng Flyers kèm link luyện trực tuyến, đăng thông báo, quản lý học viên và chấm bài nộp ngay trong Cổng Giáo viên.'
                : 'Đăng nhập bằng tài khoản Google để xem các lớp Google Classroom em đang học, theo dõi hạn nộp bài tập, điểm số và tài liệu cô giáo chia sẻ.'}
            </p>
            {authNotice && (
              <p role="status" className="text-xs font-semibold text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3 py-2">
                {authNotice}
              </p>
            )}
            {errorMessage && (
              <p role="alert" className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                {errorMessage}
              </p>
            )}
          </div>

          <div className="shrink-0">
            <GoogleSignInButton
              onClick={() => void handleConnectGoogleClassroom()}
              disabled={connecting}
              label={connecting ? 'Đang kết nối...' : 'Sign in with Google'}
            />
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Course Bar */}
      <section className={`${cardSurface} p-5 sm:p-6 space-y-5`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0284C7]">
              <GraduationCap className="w-4 h-4" />
              <span>Google Classroom đã kết nối</span>
            </div>
            <h2 className={`mt-1 text-xl ${headingColor}`}>
              {isTeacher ? 'Quản lý lớp trên Google Classroom' : 'Lớp học Google Classroom của em'}
            </h2>
            <p className={`mt-0.5 text-xs sm:text-sm ${mutedColor}`}>
              {isTeacher
                ? 'Chọn một lớp Google Classroom để giao bài luyện từ vựng, đăng thông báo, tài liệu, xem danh sách lớp và chấm bài.'
                : studentTodoLoading
                ? 'Đang tổng hợp bài tập cần làm từ các lớp Google Classroom...'
                : studentTodoItems.length > 0
                ? `Tổng hợp ${studentTodoItems.filter((i) => i.submissionState !== 'TURNED_IN' && i.submissionState !== 'RETURNED').length} bài chưa nộp trên ${visibleCourses.filter((c) => c.courseState === 'ACTIVE').length} lớp học.`
                : 'Theo dõi bài tập, điểm số, thông báo và tài liệu mới nhất từ Google Classroom.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadCourses()}
              disabled={coursesLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${coursesLoading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>

            {isTeacher && (
              <>
                <button
                  type="button"
                  onClick={() => setShowArchived((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap ${
                    showArchived
                      ? 'bg-[#0F2744] text-white border-[#0F2744]'
                      : 'bg-white text-[#334155] border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1]'
                  }`}
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>{showArchived ? 'Ẩn lớp lưu trữ' : 'Hiện lớp lưu trữ'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateCourseForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tạo lớp Classroom</span>
                </button>
              </>
            )}
          </div>
        </div>

        {statusMessage && (
          <div
            role="status"
            className="bg-[#ECFDF5] border border-[#6EE7B7] text-[#065F46] rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3"
          >
            <span>{statusMessage}</span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              aria-label="Đóng thông báo"
              className="text-[#059669] hover:text-[#065F46]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3"
          >
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              aria-label="Đóng lỗi"
              className="text-rose-600 hover:text-rose-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Teacher Create Course Form */}
        {isTeacher && showCreateCourseForm && (
          <form
            onSubmit={handleRequestCreateCourse}
            className={`${subSurface} p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5`}
          >
            <div className="sm:col-span-2 flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-[#0F2744]">
                Tạo lớp học mới trên Google Classroom
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateCourseForm(false)}
                className="text-xs font-bold text-[#0369A1] hover:underline"
              >
                Đóng
              </button>
            </div>
            <div>
              <label htmlFor="gc-course-name" className="block text-xs font-bold text-[#334155]">
                Tên lớp học *
              </label>
              <input
                id="gc-course-name"
                type="text"
                required
                value={newCourseName}
                onChange={(e) => setNewCourseName(e.target.value)}
                placeholder="VD: Cambridge Flyers - Tối T3/T5"
                className="mt-1.5 w-full px-3.5 py-2 text-sm bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
              />
            </div>
            <div>
              <label htmlFor="gc-course-section" className="block text-xs font-bold text-[#334155]">
                Phân nhóm / Lịch học
              </label>
              <input
                id="gc-course-section"
                type="text"
                value={newCourseSection}
                onChange={(e) => setNewCourseSection(e.target.value)}
                placeholder="VD: Prepare 3 · Học kỳ 2"
                className="mt-1.5 w-full px-3.5 py-2 text-sm bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
              />
            </div>
            <div>
              <label htmlFor="gc-course-room" className="block text-xs font-bold text-[#334155]">
                Phòng học (tùy chọn)
              </label>
              <input
                id="gc-course-room"
                type="text"
                value={newCourseRoom}
                onChange={(e) => setNewCourseRoom(e.target.value)}
                placeholder="VD: Phòng 201 / Online"
                className="mt-1.5 w-full px-3.5 py-2 text-sm bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
              />
            </div>
            <div>
              <label htmlFor="gc-course-desc" className="block text-xs font-bold text-[#334155]">
                Mô tả ngắn (tùy chọn)
              </label>
              <input
                id="gc-course-desc"
                type="text"
                value={newCourseDesc}
                onChange={(e) => setNewCourseDesc(e.target.value)}
                placeholder="VD: Luyện từ vựng, nghe chính tả và đề Flyers"
                className="mt-1.5 w-full px-3.5 py-2 text-sm bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
              />
            </div>
            <div className="sm:col-span-2 flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowCreateCourseForm(false)}
                className="px-3.5 py-2 text-xs font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:bg-[#F1F5F9] rounded-xl transition-colors"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all"
              >
                Tiếp tục & Xác nhận tạo lớp
              </button>
            </div>
          </form>
        )}

        {/* Courses Grid */}
        {coursesLoading ? (
          <div className="py-8 text-center text-xs sm:text-sm text-[#64748B]">
            Đang tải danh sách lớp từ Google Classroom...
          </div>
        ) : visibleCourses.length === 0 ? (
          <div className="border-2 border-dashed border-[#BFDBFE] bg-[#F8FBFF] rounded-2xl p-8 text-center">
            <GraduationCap className="w-9 h-9 text-[#0284C7] mx-auto" />
            <p className="mt-2 font-display text-sm font-bold text-[#0F2744]">
              Chưa tìm thấy lớp Google Classroom nào
            </p>
            <p className="mt-1 text-xs text-[#5A6577] max-w-md mx-auto">
              {isTeacher
                ? 'Bạn có thể tạo lớp Google Classroom mới ngay tại đây hoặc bật "Hiện lớp lưu trữ" để kiểm tra các lớp cũ.'
                : 'Tài khoản Google này hiện chưa tham gia lớp Google Classroom nào đang hoạt động.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {visibleCourses.map((course) => {
              const isSelected = selectedCourse?.id === course.id;
              return (
                <div
                  key={course.id}
                  onClick={() => setSelectedCourseId(course.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedCourseId(course.id);
                    }
                  }}
                  className={`text-left rounded-2xl p-4 border-2 transition-all flex flex-col justify-between gap-3 ${
                    isSelected
                      ? 'bg-[#EFF6FF] border-[#0EA5E9] shadow-xs'
                      : 'bg-white border-[#DCE7F5] hover:border-[#7DD3FC]'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-lg ${
                            course.courseState === 'ACTIVE'
                              ? 'bg-[#ECFDF5] text-[#059669]'
                              : 'bg-[#F1F5F9] text-[#64748B]'
                          }`}
                        >
                          {course.courseState === 'ACTIVE' ? 'Đang hoạt động' : course.courseState}
                        </span>
                        {isTeacher && linkedAppClassByCourseId[course.id] && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-[#E0F2FE] text-[#0369A1] truncate max-w-[160px]">
                            App: {linkedAppClassByCourseId[course.id].name}
                          </span>
                        )}
                      </div>
                      {course.alternateLink && (
                        <a
                          href={course.alternateLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          title="Mở trên Google Classroom"
                          className="p-1 text-[#64748B] hover:text-[#0369A1] rounded-lg"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                    <h3 className="mt-2 font-display text-sm font-extrabold text-[#0F2744] line-clamp-1">
                      {course.name}
                    </h3>
                    {(course.section || course.room) && (
                      <p className="mt-0.5 text-xs text-[#64748B] line-clamp-1">
                        {[course.section, course.room ? `Phòng ${course.room}` : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EFF6FF] text-xs">
                    {course.enrollmentCode ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void copyText(course.enrollmentCode || '', `code-${course.id}`);
                        }}
                        className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#334155] hover:text-[#0369A1]"
                      >
                        {copiedKey === `code-${course.id}` ? (
                          <>
                            <Check className="w-3 h-3 text-[#059669]" />
                            <span>Đã chép mã</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Mã: {course.enrollmentCode}</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#64748B]">Google Classroom</span>
                    )}

                    <span className={`text-[11px] font-bold ${isSelected ? 'text-[#0284C7]' : 'text-[#64748B]'}`}>
                      {isSelected ? 'Đang xem' : 'Chọn lớp →'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Selected Course Workspace */}
      {selectedCourse && (
        <section className={`${cardSurface} p-5 sm:p-6 space-y-5`}>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#DCE7F5]">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#0284C7]">
                Lớp đang chọn
                {selectedCourse.enrollmentCode ? ` · Mã lớp: ${selectedCourse.enrollmentCode}` : ''}
              </p>
              <h3 className={`mt-0.5 text-lg truncate ${headingColor}`}>
                {selectedCourse.name}
              </h3>
              {selectedCourse.description && (
                <p className={`mt-0.5 text-xs line-clamp-2 ${mutedColor}`}>
                  {selectedCourse.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {selectedCourse.alternateLink && (
                <a
                  href={selectedCourse.alternateLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-xl transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Mở trên Classroom</span>
                </a>
              )}
              {isTeacher && (
                <>
                  <button
                    type="button"
                    onClick={() => handleRequestToggleCourseState(selectedCourse)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors whitespace-nowrap"
                  >
                    {selectedCourse.courseState === 'ARCHIVED' ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Khôi phục lớp</span>
                      </>
                    ) : (
                      <>
                        <Archive className="w-3.5 h-3.5" />
                        <span>Lưu trữ lớp</span>
                      </>
                    )}
                  </button>
                  {selectedCourse.courseState === 'ARCHIVED' && (
                    <button
                      type="button"
                      onClick={() => handleRequestDeleteCourse(selectedCourse)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition-colors whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa lớp</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Feature 3: Teacher Course <-> App Class Linking Bar */}
          {isTeacher && (
            <div className="bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
              {linkedAppClass ? (
                <>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0F2744] flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[#059669]">
                        <Check className="w-3.5 h-3.5" />
                        <span>Đã liên kết lớp App: {linkedAppClass.name}</span>
                      </span>
                      <span className="font-mono text-[11px] px-2 py-0.5 bg-white border border-[#BFDBFE] rounded-lg text-[#0369A1]">
                        Mã lớp App: {linkedAppClass.joinCode}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#5A6577]">
                      Học sinh đăng nhập Google có lớp Classroom này sẽ tự động vào lớp App mà không cần nhập mã.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={linkingBusy}
                    onClick={() => void handleUnlinkSelectedCourse()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Link2Off className="w-3.5 h-3.5" />
                    <span>{linkingBusy ? 'Đang xử lý...' : 'Hủy liên kết'}</span>
                  </button>
                </>
              ) : (
                <>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0F2744]">
                      Liên kết với lớp học trong App (tự nhận diện học sinh &amp; đồng bộ điểm)
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#5A6577]">
                      Chọn lớp App sẵn có hoặc tạo nhanh một lớp App mới tương ứng với lớp Google Classroom này.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {appClasses.length > 0 && (
                      <>
                        <select
                          aria-label="Chọn lớp App để liên kết"
                          value={linkCandidateClassId}
                          onChange={(e) => setLinkCandidateClassId(e.target.value)}
                          className="px-2.5 py-1.5 text-xs bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none max-w-[200px]"
                        >
                          {appClasses.map((cls) => (
                            <option key={cls.id} value={cls.id}>
                              {cls.name} ({cls.joinCode})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={linkingBusy || !linkCandidateClassId}
                          onClick={() => void handleLinkSelectedCourseToAppClass()}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap disabled:opacity-50"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>Liên kết lớp</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={linkingBusy || !user}
                      onClick={() => void handleCreateAndLinkAppClassFromCourse()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors whitespace-nowrap disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tạo &amp; liên kết lớp App</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Sub-navigation Tabs */}
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE]">
            <button
              type="button"
              onClick={() => setSubTab('coursework')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                subTab === 'coursework'
                  ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                  : 'text-[#334155] hover:bg-white/70'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Bài tập ({courseWork.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('stream')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                subTab === 'stream'
                  ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                  : 'text-[#334155] hover:bg-white/70'
              }`}
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>Bảng tin &amp; Tài liệu ({announcements.length + materials.length})</span>
            </button>
            {isTeacher && (
              <button
                type="button"
                onClick={() => setSubTab('roster')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                  subTab === 'roster'
                    ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                    : 'text-[#334155] hover:bg-white/70'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Danh sách lớp ({students.length})</span>
              </button>
            )}
            {isTeacher && (
              <button
                type="button"
                onClick={() => setSubTab('topics')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                  subTab === 'topics'
                    ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                    : 'text-[#334155] hover:bg-white/70'
                }`}
              >
                <FolderKanban className="w-3.5 h-3.5" />
                <span>Chủ đề ({topics.length})</span>
              </button>
            )}
          </div>

          {detailLoading ? (
            <div className="py-10 text-center text-xs sm:text-sm text-[#64748B]">
              Đang đồng bộ dữ liệu lớp từ Google Classroom...
            </div>
          ) : (
            <>
              {/* TAB 1: COURSEWORK & GRADING */}
              {subTab === 'coursework' && (
                <div className="space-y-5">
                  {isTeacher && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-xs text-[#5A6577]">
                        Đẩy trọn bộ Unit/Lesson hoặc giao từng bài tập kèm liên kết luyện tập trực tuyến.
                      </p>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setShowBundlePushPanel((v) => !v);
                            setShowCreateWorkForm(false);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border transition-all whitespace-nowrap ${
                            showBundlePushPanel
                              ? 'bg-[#0F2744] text-white border-[#0F2744]'
                              : 'text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border-[#7DD3FC]'
                          }`}
                        >
                          <Layers className="w-3.5 h-3.5" />
                          <span>{showBundlePushPanel ? 'Ẩn đẩy trọn bộ' : 'Đẩy trọn bộ Unit từ App'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowCreateWorkForm((v) => !v);
                            setShowBundlePushPanel(false);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{showCreateWorkForm ? 'Ẩn biểu mẫu' : 'Giao bài lẻ'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Feature 1: 1-Click Unit/Lesson Bundle Push Form */}
                  {isTeacher && showBundlePushPanel && (
                    <form
                      onSubmit={handleRequestBundlePush}
                      className={`${subSurface} p-4 sm:p-5 space-y-4`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h4 className="font-display text-sm font-extrabold text-[#0F2744] flex items-center gap-1.5">
                            <Layers className="w-4 h-4 text-[#0284C7]" />
                            <span>Đẩy trọn bộ Unit / Lesson lên Google Classroom</span>
                          </h4>
                          <p className="text-xs text-[#5A6577] mt-0.5">
                            Tự tạo Chủ đề (Topic), đăng link Bài giảng, Bộ 19 bảng ôn và các Worksheet / Bài tập từ vựng đi kèm.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowBundlePushPanel(false)}
                          className="text-xs font-semibold text-[#64748B] hover:text-[#0F2744]"
                        >
                          Đóng
                        </button>
                      </div>

                      {appClasses.length === 0 ? (
                        <p className="text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl px-3.5 py-2.5 font-medium">
                          Chưa có lớp học nào trong App để lấy giáo án. Cô giáo hãy tạo lớp App trước.
                        </p>
                      ) : (
                        <div className="space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label htmlFor="bundle-class" className="block text-xs font-bold text-[#334155]">
                                Lớp App nguồn
                              </label>
                              <select
                                id="bundle-class"
                                value={bundleClassId}
                                onChange={(e) => setBundleClassId(e.target.value)}
                                className="mt-1 w-full px-3 py-2 text-xs bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                              >
                                {appClasses.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label htmlFor="bundle-lesson" className="block text-xs font-bold text-[#334155]">
                                Buổi học / Unit
                              </label>
                              <select
                                id="bundle-lesson"
                                value={bundleLessonId}
                                onChange={(e) => setBundleLessonId(e.target.value)}
                                disabled={bundleDataLoading || bundleLessons.length === 0}
                                className="mt-1 w-full px-3 py-2 text-xs bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none disabled:opacity-60"
                              >
                                {bundleLessons.length === 0 ? (
                                  <option value="">
                                    {bundleDataLoading ? 'Đang tải Lesson...' : 'Lớp này chưa có Lesson'}
                                  </option>
                                ) : (
                                  bundleLessons.map((les) => (
                                    <option key={les.id} value={les.id}>
                                      {les.unitLabel ? `${les.unitLabel} — ` : ''}
                                      {les.title}
                                    </option>
                                  ))
                                )}
                              </select>
                            </div>

                            <div>
                              <label htmlFor="bundle-due" className="block text-xs font-bold text-[#334155]">
                                Hạn nộp chung (tùy chọn)
                              </label>
                              <input
                                id="bundle-due"
                                type="date"
                                value={bundleDueDate}
                                onChange={(e) => setBundleDueDate(e.target.value)}
                                className="mt-1 w-full px-3 py-1.5 text-xs bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                              />
                            </div>
                          </div>

                          {selectedBundleLesson && (
                            <div className="bg-white border border-[#DCE7F5] rounded-2xl p-3.5 space-y-2.5 text-xs">
                              <p className="font-bold text-[#0F2744]">Chọn thành phần muốn đẩy:</p>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={bundleIncludeTopic}
                                  onChange={(e) => setBundleIncludeTopic(e.target.checked)}
                                  className="rounded border-[#BFDBFE] text-[#0EA5E9]"
                                />
                                <span>
                                  Tự động tạo/dùng Chủ đề (Topic):{' '}
                                  <strong className="text-[#0F2744]">
                                    {selectedBundleLesson.unitLabel
                                      ? `${selectedBundleLesson.unitLabel} · ${selectedBundleLesson.title}`
                                      : selectedBundleLesson.title}
                                  </strong>
                                </span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={bundleIncludeLessonMaterial}
                                  onChange={(e) => setBundleIncludeLessonMaterial(e.target.checked)}
                                  className="rounded border-[#BFDBFE] text-[#0EA5E9]"
                                />
                                <span>
                                  Tài liệu bài giảng: <strong>{selectedBundleLesson.title}</strong> ({selectedBundleLesson.vocabItems.length} từ vựng)
                                </span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={bundleIncludeReviewBoards}
                                  onChange={(e) => setBundleIncludeReviewBoards(e.target.checked)}
                                  className="rounded border-[#BFDBFE] text-[#0EA5E9]"
                                />
                                <span>Đính kèm tài liệu Bộ 19 Bảng ôn Flyers</span>
                              </label>

                              {bundleAvailableWorksheets.length > 0 && (
                                <div className="pt-2 border-t border-[#EFF6FF] space-y-1.5">
                                  <p className="font-bold text-[#334155]">
                                    Phiếu Worksheet đi kèm ({bundleAvailableWorksheets.length}):
                                  </p>
                                  {bundleAvailableWorksheets.map((ws) => (
                                    <label key={ws.id} className="flex items-center gap-2 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={Boolean(bundleWorksheetIds[ws.id])}
                                        onChange={(e) =>
                                          setBundleWorksheetIds((prev) => ({
                                            ...prev,
                                            [ws.id]: e.target.checked,
                                          }))
                                        }
                                        className="rounded border-[#BFDBFE] text-[#0EA5E9]"
                                      />
                                      <span>
                                        [Worksheet] {ws.title} ({ws.totalPoints} điểm)
                                        {ws.classroomCourseWorkId ? ' · Đã từng đẩy' : ''}
                                      </span>
                                    </label>
                                  ))}
                                </div>
                              )}

                              {bundleAvailableAssignments.length > 0 && (
                                <div className="pt-2 border-t border-[#EFF6FF] space-y-1.5">
                                  <p className="font-bold text-[#334155]">
                                    Bài luyện từ vựng đi kèm ({bundleAvailableAssignments.length}):
                                  </p>
                                  {bundleAvailableAssignments.map((asg) => (
                                    <label key={asg.id} className="flex items-center gap-2 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={Boolean(bundleAssignmentIds[asg.id])}
                                        onChange={(e) =>
                                          setBundleAssignmentIds((prev) => ({
                                            ...prev,
                                            [asg.id]: e.target.checked,
                                          }))
                                        }
                                        className="rounded border-[#BFDBFE] text-[#0EA5E9]"
                                      />
                                      <span>
                                        [Từ vựng] {asg.title} ({asg.items.length} từ)
                                        {asg.classroomCourseWorkId ? ' · Đã từng đẩy' : ''}
                                      </span>
                                    </label>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setShowBundlePushPanel(false)}
                              className="px-3.5 py-2 text-xs font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors"
                            >
                              Hủy
                            </button>
                            <button
                              type="submit"
                              disabled={!selectedBundleLesson}
                              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all disabled:opacity-50"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>Xem trước &amp; Đẩy trọn bộ</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </form>
                  )}

                  {isTeacher && showCreateWorkForm && (
                    <form
                      onSubmit={handleRequestCreateCourseWork}
                      className={`${subSurface} p-4 sm:p-5 space-y-4`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <h4 className="font-display text-sm font-extrabold text-[#0F2744]">
                          Tạo bài tập mới trên Google Classroom
                        </h4>
                        {(appAssignments.length > 0 || builtInDecks.length > 0) && (
                          <select
                            aria-label="Điền nhanh từ kho bài tập Flyers"
                            defaultValue=""
                            onChange={(e) => handleQuickFillFromAppResource(e.target.value)}
                            className="px-3 py-1.5 text-xs font-medium bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] outline-none"
                          >
                            <option value="">⚡ Điền nhanh từ bài tập / bộ từ trong app...</option>
                            {appAssignments.length > 0 && (
                              <optgroup label="Bài tập từ vựng đã tạo">
                                {appAssignments.map((a) => (
                                  <option key={a.id} value={`asg:${a.id}`}>
                                    {a.title} ({a.items.length} từ)
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {builtInDecks.length > 0 && (
                              <optgroup label="Kho bộ từ Cambridge Flyers">
                                {builtInDecks.slice(0, 12).map((d) => (
                                  <option key={d.id} value={`deck:${d.id}`}>
                                    {d.title} ({d.items.length} từ)
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="sm:col-span-2">
                          <label htmlFor="cw-title" className="block text-xs font-bold text-[#334155]">
                            Tiêu đề bài tập *
                          </label>
                          <input
                            id="cw-title"
                            type="text"
                            required
                            value={cwTitle}
                            onChange={(e) => setCwTitle(e.target.value)}
                            placeholder="VD: Bài tập từ vựng Unit 5 - Gõ từ & Nghe chính tả"
                            className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label htmlFor="cw-desc" className="block text-xs font-bold text-[#334155]">
                            Hướng dẫn cho học viên
                          </label>
                          <textarea
                            id="cw-desc"
                            rows={3}
                            value={cwDesc}
                            onChange={(e) => setCwDesc(e.target.value)}
                            placeholder="Nhập yêu cầu bài tập hoặc dặn dò của cô giáo..."
                            className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label htmlFor="cw-link" className="block text-xs font-bold text-[#334155]">
                            Link đính kèm (bài tập trong app hoặc học liệu ngoài)
                          </label>
                          <input
                            id="cw-link"
                            type="url"
                            value={cwLink}
                            onChange={(e) => setCwLink(e.target.value)}
                            placeholder="https://..."
                            className="mt-1 w-full px-3 py-2 text-xs font-mono bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                          />
                        </div>

                        <div>
                          <label htmlFor="cw-due" className="block text-xs font-bold text-[#334155]">
                            Hạn nộp (tùy chọn)
                          </label>
                          <input
                            id="cw-due"
                            type="date"
                            value={cwDueDate}
                            onChange={(e) => setCwDueDate(e.target.value)}
                            className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label htmlFor="cw-points" className="block text-xs font-bold text-[#334155]">
                              Điểm tối đa
                            </label>
                            <input
                              id="cw-points"
                              type="number"
                              min={0}
                              max={1000}
                              value={cwMaxPoints}
                              onChange={(e) => setCwMaxPoints(e.target.value)}
                              className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                            />
                          </div>
                          <div>
                            <label htmlFor="cw-topic" className="block text-xs font-bold text-[#334155]">
                              Chủ đề
                            </label>
                            <select
                              id="cw-topic"
                              value={cwTopicId}
                              onChange={(e) => setCwTopicId(e.target.value)}
                              className="mt-1 w-full px-2.5 py-2 text-sm bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                            >
                              <option value="">Không chọn</option>
                              {topics.map((t) => (
                                <option key={t.topicId} value={t.topicId}>
                                  {t.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowCreateWorkForm(false)}
                          className="px-3.5 py-2 text-xs font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors"
                        >
                          Hủy
                        </button>
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Tiếp tục &amp; Xác nhận giao bài</span>
                        </button>
                      </div>
                    </form>
                  )}

                  {courseWork.length === 0 ? (
                    <div className="border-2 border-dashed border-[#BFDBFE] bg-[#F8FBFF] rounded-2xl p-8 text-center text-xs text-[#64748B]">
                      Chưa có bài tập nào trong lớp Google Classroom này.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {courseWork.map((cw) => {
                        const links = extractMaterialLinks(cw.materials);
                        const mySub = !isTeacher ? mySubmissionsByWorkId[cw.id] : null;
                        const subMeta = mySub ? SUBMISSION_STATE_LABELS[mySub.state] : null;
                        const isInspecting = activeWorkForSubmissions?.id === cw.id;

                        return (
                          <article
                            key={cw.id}
                            className={`rounded-2xl p-4 border transition-all ${
                              isInspecting
                                ? 'bg-[#F4FAFF] border-2 border-[#0EA5E9] shadow-xs'
                                : isTeacher
                                ? 'bg-white border-[#DCE7F5]'
                                : 'bg-[#FFFDF4] border-[#FDE68A]'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
                                  {cw.topicId && topicNameById[cw.topicId] && (
                                    <span className="font-bold text-[#0369A1] bg-[#E0F2FE] px-2 py-0.5 rounded-lg">
                                      {topicNameById[cw.topicId]}
                                    </span>
                                  )}
                                  {cw.dueDate && (
                                    <span className="font-semibold text-[#B45309]">
                                      Hạn nộp: {formatClassroomDate(cw.dueDate)}
                                    </span>
                                  )}
                                  {typeof cw.maxPoints === 'number' && (
                                    <span>Thang điểm: {cw.maxPoints}</span>
                                  )}
                                  {subMeta && (
                                    <span className={`px-2 py-0.5 rounded-lg font-bold ${subMeta.className}`}>
                                      {subMeta.label}
                                      {mySub?.assignedGrade !== undefined
                                        ? ` · ${mySub.assignedGrade}${cw.maxPoints ? `/${cw.maxPoints}` : ''} điểm`
                                        : ''}
                                    </span>
                                  )}
                                </div>
                                <h4 className="font-display text-sm sm:text-base font-extrabold text-[#0F2744]">
                                  {cw.title}
                                </h4>
                                {cw.description && (
                                  <p className="text-xs sm:text-sm text-[#5A6577] whitespace-pre-line leading-relaxed">
                                    {cw.description}
                                  </p>
                                )}
                                {links.length > 0 && (
                                  <div className="pt-1.5 flex flex-wrap gap-2">
                                    {links.map((lk, idx) =>
                                      renderMaterialLinkChip(lk, `${cw.id}-lk-${idx}`)
                                    )}
                                  </div>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                {isTeacher && (
                                  <button
                                    type="button"
                                    onClick={() => void handleInspectSubmissions(cw)}
                                    className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                                      isInspecting
                                        ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                                        : 'text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD]'
                                    }`}
                                  >
                                    Bài nộp &amp; Chấm điểm
                                  </button>
                                )}
                                {cw.alternateLink && (
                                  <a
                                    href={cw.alternateLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors whitespace-nowrap"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    <span>Mở bài</span>
                                  </a>
                                )}
                                {isTeacher && (
                                  <button
                                    type="button"
                                    onClick={() => handleRequestDeleteCourseWork(cw)}
                                    title="Xóa bài tập"
                                    className="p-1.5 text-[#64748B] hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Teacher Submissions & Grading Drawer */}
                            {isTeacher && isInspecting && (
                              <div className="mt-4 pt-4 border-t border-[#DCE7F5] space-y-3">
                                <div className="flex items-center justify-between">
                                  <h5 className="text-xs font-bold text-[#0F2744]">
                                    Danh sách bài nộp ({workSubmissions.length})
                                  </h5>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveWorkForSubmissions(null);
                                      setWorkSubmissions([]);
                                    }}
                                    className="text-xs font-semibold text-[#64748B] hover:text-[#0F2744]"
                                  >
                                    Đóng
                                  </button>
                                </div>

                                {/* Feature 2: Grade Sync from App */}
                                {gradeSyncSourceOptions.length > 0 && (
                                  <div className="bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl p-3.5 space-y-2.5">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                      <div>
                                        <p className="text-xs font-bold text-[#0F2744] flex items-center gap-1.5">
                                          <Award className="w-3.5 h-3.5 text-[#0284C7]" />
                                          <span>Đồng bộ điểm từ App sang Classroom</span>
                                        </p>
                                        <p className="text-[11px] text-[#5A6577]">
                                          Chọn Worksheet hoặc Bài tập từ vựng trong App để tự khớp học viên và quy đổi điểm.
                                        </p>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        <select
                                          aria-label="Chọn bài tập App nguồn để lấy điểm"
                                          value={gradeSyncSourceKey}
                                          onChange={(e) => {
                                            const next = e.target.value;
                                            setGradeSyncSourceKey(next);
                                            void loadGradeSyncData(next);
                                          }}
                                          className="px-2.5 py-1.5 text-xs bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none max-w-[260px]"
                                        >
                                          <option value="">-- Chọn bài App đối chiếu điểm --</option>
                                          {gradeSyncSourceOptions.map((opt) => (
                                            <option key={opt.key} value={opt.key}>
                                              {opt.label}
                                            </option>
                                          ))}
                                        </select>
                                        {gradeSyncMatchedRows.some((r) => r.scaledGrade !== null) && (
                                          <button
                                            type="button"
                                            onClick={handleRequestBulkGradeSync}
                                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap"
                                          >
                                            <Check className="w-3.5 h-3.5" />
                                            <span>
                                              Đồng bộ {gradeSyncMatchedRows.filter((r) => r.scaledGrade !== null).length} điểm
                                            </span>
                                          </button>
                                        )}
                                      </div>
                                    </div>

                                    {gradeSyncLoading ? (
                                      <p className="text-[11px] text-[#64748B]">
                                        Đang tải điểm học viên từ App...
                                      </p>
                                    ) : gradeSyncSourceKey && gradeSyncAppSubs.length === 0 ? (
                                      <p className="text-[11px] font-medium text-[#B45309]">
                                        Chưa có học viên nào nộp bài này trên App.
                                      </p>
                                    ) : null}
                                  </div>
                                )}

                                {submissionsLoading ? (
                                  <p className="text-xs text-[#64748B]">Đang tải bài nộp...</p>
                                ) : workSubmissions.length === 0 ? (
                                  <p className="text-xs text-[#64748B]">
                                    Chưa có bài nộp nào cho bài tập này.
                                  </p>
                                ) : (
                                  <div className="overflow-x-auto border border-[#DCE7F5] rounded-2xl bg-white">
                                    <table className="w-full text-left border-collapse text-xs">
                                      <thead>
                                        <tr className="bg-[#EFF6FF] border-b border-[#DCE7F5] text-[#334155] font-bold">
                                          <th className="py-2.5 px-3">Học viên</th>
                                          <th className="py-2.5 px-3">Trạng thái</th>
                                          {gradeSyncAppSubs.length > 0 && (
                                            <th className="py-2.5 px-3">Điểm trên App</th>
                                          )}
                                          <th className="py-2.5 px-3">Điểm Classroom</th>
                                          <th className="py-2.5 px-3 text-right">Thao tác</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-[#EFF6FF]">
                                        {workSubmissions.map((sub) => {
                                          const stu = studentByUserId[sub.userId];
                                          const meta = SUBMISSION_STATE_LABELS[sub.state];
                                          const syncRow = gradeSyncMatchedRows.find(
                                            (r) => r.sub.id === sub.id
                                          );
                                          return (
                                            <tr key={sub.id} className="hover:bg-[#F8FBFF]">
                                              <td className="py-2.5 px-3">
                                                <div className="font-bold text-[#0F2744]">
                                                  {stu?.profile?.name?.fullName || `User ${sub.userId.slice(0, 8)}`}
                                                </div>
                                                {stu?.profile?.emailAddress && (
                                                  <div className="text-[11px] text-[#64748B]">
                                                    {stu.profile.emailAddress}
                                                  </div>
                                                )}
                                              </td>
                                              <td className="py-2.5 px-3 whitespace-nowrap">
                                                <span className={`px-2 py-0.5 rounded-lg font-bold ${meta.className}`}>
                                                  {meta.label}
                                                </span>
                                                {sub.late && (
                                                  <span className="ml-1.5 text-[11px] font-bold text-rose-600">
                                                    Nộp muộn
                                                  </span>
                                                )}
                                              </td>
                                              {gradeSyncAppSubs.length > 0 && (
                                                <td className="py-2.5 px-3">
                                                  <select
                                                    aria-label="Chọn bài nộp App ghép cặp"
                                                    value={
                                                      gradeSyncManualMatch[sub.id] ??
                                                      syncRow?.matchedApp?.studentId ??
                                                      '__none__'
                                                    }
                                                    onChange={(e) =>
                                                      setGradeSyncManualMatch((prev) => ({
                                                        ...prev,
                                                        [sub.id]: e.target.value,
                                                      }))
                                                    }
                                                    className="px-2 py-1 text-[11px] bg-[#F8FBFF] border border-[#BFDBFE] rounded-lg max-w-[190px] focus:border-[#0EA5E9] outline-none"
                                                  >
                                                    <option value="__none__">— Chưa ghép —</option>
                                                    {gradeSyncAppSubs.map((appSub) => (
                                                      <option key={appSub.studentId} value={appSub.studentId}>
                                                        {appSub.studentName}: {appSub.detailLabel}
                                                      </option>
                                                    ))}
                                                  </select>
                                                  {syncRow?.scaledGrade !== null && syncRow && (
                                                    <p className="mt-0.5 text-[11px] font-bold text-[#059669]">
                                                      → Quy đổi: {syncRow.scaledGrade}/{cw.maxPoints || 100}
                                                    </p>
                                                  )}
                                                </td>
                                              )}
                                              <td className="py-2.5 px-3">
                                                <div className="flex items-center gap-1.5">
                                                  <input
                                                    type="number"
                                                    min={0}
                                                    max={cw.maxPoints || 1000}
                                                    aria-label="Nhập điểm"
                                                    value={gradeDrafts[sub.id] ?? ''}
                                                    onChange={(e) =>
                                                      setGradeDrafts((prev) => ({
                                                        ...prev,
                                                        [sub.id]: e.target.value,
                                                      }))
                                                    }
                                                    placeholder="—"
                                                    className="w-20 px-2 py-1 text-xs bg-[#F8FBFF] border border-[#BFDBFE] rounded-lg focus:bg-white focus:border-[#0EA5E9] outline-none"
                                                  />
                                                  {typeof cw.maxPoints === 'number' && (
                                                    <span className="text-[#64748B]">/ {cw.maxPoints}</span>
                                                  )}
                                                </div>
                                              </td>
                                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                                <button
                                                  type="button"
                                                  onClick={() => handleRequestSaveGrade(sub)}
                                                  className="px-2.5 py-1 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-lg shadow-xs transition-all"
                                                >
                                                  Lưu điểm
                                                </button>
                                              </td>
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: STREAM (ANNOUNCEMENTS & MATERIALS) */}
              {subTab === 'stream' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Announcements column */}
                  <div className="lg:col-span-7 space-y-4">
                    <h4 className="font-display text-sm font-extrabold text-[#0F2744] flex items-center gap-1.5">
                      <Megaphone className="w-4 h-4 text-[#0284C7]" />
                      <span>Thông báo lớp học ({announcements.length})</span>
                    </h4>

                    {isTeacher && (
                      <form
                        onSubmit={handleRequestCreateAnnouncement}
                        className={`${subSurface} p-4 space-y-3`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#334155]">
                            Soạn thông báo Stream
                          </span>
                          {appClasses.length > 0 && (
                            <button
                              type="button"
                              disabled={weeklyDraftBusy}
                              onClick={() => void handleGenerateWeeklySummaryDraft()}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-xl transition-colors disabled:opacity-60"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>
                                {weeklyDraftBusy
                                  ? 'Đang tổng hợp...'
                                  : 'Tạo bản tin tổng kết tuần & vinh danh'}
                              </span>
                            </button>
                          )}
                        </div>
                        <textarea
                          rows={4}
                          value={announcementText}
                          onChange={(e) => setAnnouncementText(e.target.value)}
                          placeholder="Viết thông báo gửi tới cả lớp trên Google Classroom..."
                          className="w-full px-3 py-2 text-sm bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                        />
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="url"
                            value={announcementLink}
                            onChange={(e) => setAnnouncementLink(e.target.value)}
                            placeholder="Đính kèm link bài học / ôn tập (tùy chọn)"
                            className="flex-1 px-3 py-1.5 text-xs bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                          />
                          <button
                            type="submit"
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Đăng thông báo</span>
                          </button>
                        </div>
                      </form>
                    )}

                    {announcements.length === 0 ? (
                      <div className="border-2 border-dashed border-[#BFDBFE] bg-[#F8FBFF] rounded-2xl p-6 text-center text-xs text-[#64748B]">
                        Chưa có thông báo nào trên bảng tin lớp.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {announcements.map((ann) => {
                          const links = extractMaterialLinks(ann.materials);
                          return (
                            <article
                              key={ann.id}
                              className={`rounded-2xl p-4 border ${
                                isTeacher
                                  ? 'bg-white border-[#DCE7F5]'
                                  : 'bg-[#FFFDF4] border-[#FDE68A]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-[11px] font-medium text-[#64748B]">
                                  {formatIsoDateTime(ann.updateTime || ann.creationTime)}
                                </p>
                                <div className="flex items-center gap-1 shrink-0">
                                  {ann.alternateLink && (
                                    <a
                                      href={ann.alternateLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="p-1 text-[#64748B] hover:text-[#0284C7] rounded-lg transition-colors"
                                      title="Mở trên Google Classroom"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
                                  )}
                                  {isTeacher && (
                                    <button
                                      type="button"
                                      onClick={() => handleRequestDeleteAnnouncement(ann)}
                                      className="p-1 text-[#64748B] hover:text-rose-600 rounded-lg transition-colors"
                                      title="Xóa thông báo"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                              <p className="mt-1.5 text-sm text-[#0F2744] whitespace-pre-line leading-relaxed">
                                {ann.text}
                              </p>
                              {links.length > 0 && (
                                <div className="mt-2.5 flex flex-wrap gap-2">
                                  {links.map((lk, idx) =>
                                    renderMaterialLinkChip(lk, `${ann.id}-lk-${idx}`)
                                  )}
                                </div>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Materials column */}
                  <div className="lg:col-span-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-display text-sm font-extrabold text-[#0F2744] flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-[#059669]" />
                        <span>Tài liệu học tập ({materials.length})</span>
                      </h4>
                      {isTeacher && (
                        <button
                          type="button"
                          onClick={() => setShowMaterialForm((v) => !v)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-xl transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Thêm tài liệu</span>
                        </button>
                      )}
                    </div>

                    {isTeacher && showMaterialForm && (
                      <form
                        onSubmit={handleRequestCreateMaterial}
                        className={`${subSurface} p-4 space-y-3`}
                      >
                        <input
                          type="text"
                          required
                          value={matTitle}
                          onChange={(e) => setMatTitle(e.target.value)}
                          placeholder="Tiêu đề tài liệu *"
                          className="w-full px-3 py-2 text-sm bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                        />
                        <textarea
                          rows={2}
                          value={matDesc}
                          onChange={(e) => setMatDesc(e.target.value)}
                          placeholder="Mô tả nội dung tài liệu..."
                          className="w-full px-3 py-2 text-xs bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                        />
                        <input
                          type="url"
                          value={matLink}
                          onChange={(e) => setMatLink(e.target.value)}
                          placeholder="Link đính kèm (VD: link bộ từ hoặc phiếu ôn tập)"
                          className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                        />
                        {topics.length > 0 && (
                          <select
                            value={matTopicId}
                            onChange={(e) => setMatTopicId(e.target.value)}
                            className="w-full px-3 py-2 text-xs bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                          >
                            <option value="">Không gắn chủ đề</option>
                            {topics.map((t) => (
                              <option key={t.topicId} value={t.topicId}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        )}
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowMaterialForm(false)}
                            className="px-3 py-1.5 text-xs font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors"
                          >
                            Hủy
                          </button>
                          <button
                            type="submit"
                            className="px-3.5 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all"
                          >
                            Đăng tài liệu
                          </button>
                        </div>
                      </form>
                    )}

                    {materials.length === 0 ? (
                      <div className="border-2 border-dashed border-[#BFDBFE] bg-[#F8FBFF] rounded-2xl p-6 text-center text-xs text-[#64748B]">
                        Chưa có tài liệu học tập nào trong lớp.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {materials.map((mat) => {
                          const links = extractMaterialLinks(mat.materials);
                          return (
                            <article
                              key={mat.id}
                              className={`rounded-2xl p-3.5 border ${
                                isTeacher
                                  ? 'bg-white border-[#DCE7F5]'
                                  : 'bg-[#FFFDF4] border-[#FDE68A]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  {mat.topicId && topicNameById[mat.topicId] && (
                                    <span className="inline-block text-[10px] font-bold text-[#065F46] bg-[#ECFDF5] border border-[#6EE7B7] px-2 py-0.5 rounded-lg mb-1">
                                      {topicNameById[mat.topicId]}
                                    </span>
                                  )}
                                  <h5 className="text-sm font-bold text-[#0F2744]">{mat.title}</h5>
                                  {mat.description && (
                                    <p className="mt-1 text-xs text-[#5A6577] whitespace-pre-line">
                                      {mat.description}
                                    </p>
                                  )}
                                </div>
                                {isTeacher && (
                                  <button
                                    type="button"
                                    onClick={() => handleRequestDeleteMaterial(mat)}
                                    className="p-1 text-[#64748B] hover:text-rose-600 rounded-lg shrink-0 transition-colors"
                                    title="Xóa tài liệu"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {links.map((lk, idx) =>
                                  renderMaterialLinkChip(lk, `${mat.id}-lk-${idx}`, true)
                                )}
                                {mat.alternateLink && (
                                  <a
                                    href={mat.alternateLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>Mở Classroom</span>
                                  </a>
                                )}
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: ROSTER (TEACHERS & STUDENTS) */}
              {isTeacher && subTab === 'roster' && (
                <div className="space-y-5">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B] mb-2.5">
                      Giáo viên ({teachers.length})
                    </h4>
                    <div className="flex flex-wrap gap-2.5">
                      {teachers.map((t) => (
                        <div
                          key={t.userId}
                          className="inline-flex items-center gap-2.5 px-3 py-2 bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl"
                        >
                          {t.profile?.photoUrl ? (
                            <img
                              src={
                                t.profile.photoUrl.startsWith('//')
                                  ? `https:${t.profile.photoUrl}`
                                  : t.profile.photoUrl
                              }
                              alt={t.profile?.name?.fullName || 'Giáo viên'}
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 rounded-full object-cover"
                            />
                          ) : (
                            <span className="w-7 h-7 rounded-full bg-[#E0F2FE] text-[#0369A1] text-[11px] font-bold flex items-center justify-center">
                              {getInitials(t.profile?.name?.fullName, t.profile?.emailAddress)}
                            </span>
                          )}
                          <div className="text-xs">
                            <p className="font-bold text-[#0F2744]">
                              {t.profile?.name?.fullName || 'Giáo viên'}
                            </p>
                            {t.profile?.emailAddress && (
                              <p className="text-[11px] text-[#64748B]">{t.profile.emailAddress}</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                        Học viên trong lớp ({students.length})
                      </h4>
                      {students.length > 0 && (
                        <button
                          type="button"
                          disabled={guardiansLoading}
                          onClick={() => void handleLoadGuardians()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-xl self-start sm:self-auto transition-colors disabled:opacity-60"
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                          <span>
                            {guardiansLoading
                              ? 'Đang kiểm tra phụ huynh...'
                              : 'Kiểm tra liên kết phụ huynh (Guardian)'}
                          </span>
                        </button>
                      )}
                    </div>

                    {guardianNotice && (
                      <div className="mb-3 bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed font-medium">
                        {guardianNotice}
                      </div>
                    )}

                    {students.length === 0 ? (
                      <div className="border-2 border-dashed border-[#BFDBFE] bg-[#F8FBFF] rounded-2xl p-6 text-center text-xs text-[#64748B]">
                        Chưa có học viên nào trong lớp Google Classroom này. Chia sẻ mã lớp{' '}
                        <span className="font-mono font-bold text-[#0F2744]">
                          {selectedCourse.enrollmentCode || '—'}
                        </span>{' '}
                        để học viên tham gia.
                      </div>
                    ) : (
                      <div className="overflow-x-auto border border-[#DCE7F5] rounded-2xl bg-white">
                        <table className="w-full text-left border-collapse text-xs sm:text-sm">
                          <thead>
                            <tr className="bg-[#EFF6FF] border-b border-[#DCE7F5] text-xs font-bold text-[#334155]">
                              <th className="py-2.5 px-3.5">Học viên</th>
                              <th className="py-2.5 px-3.5">Email</th>
                              <th className="py-2.5 px-3.5">Phụ huynh (Guardian)</th>
                              <th className="py-2.5 px-3.5 text-right">Thao tác</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EFF6FF]">
                            {students.map((stu) => {
                              const gRes = guardiansByStudentId[stu.userId];
                              const stuName = stu.profile?.name?.fullName || 'Học viên';
                              const parentMsg = [
                                `Kính gửi Phụ huynh em ${stuName},`,
                                `Cô giáo gửi thông tin lớp học "${selectedCourse.name}" trên Học cùng Ms.Như:`,
                                `- Bài tập hiện có trong tuần: ${courseWork.length} bài.`,
                                `- Nhờ Phụ huynh nhắc con đăng nhập ứng dụng Học cùng Ms.Như để hoàn thành từ vựng và Worksheet đúng hạn nhé!`,
                              ].join('\n');

                              return (
                                <tr key={stu.userId} className="hover:bg-[#F8FBFF]">
                                  <td className="py-2.5 px-3.5">
                                    <div className="flex items-center gap-2.5">
                                      {stu.profile?.photoUrl ? (
                                        <img
                                          src={
                                            stu.profile.photoUrl.startsWith('//')
                                              ? `https:${stu.profile.photoUrl}`
                                              : stu.profile.photoUrl
                                          }
                                          alt={stuName}
                                          referrerPolicy="no-referrer"
                                          className="w-7 h-7 rounded-full object-cover shrink-0"
                                        />
                                      ) : (
                                        <span className="w-7 h-7 rounded-full bg-[#E0F2FE] text-[#0369A1] text-[11px] font-bold flex items-center justify-center shrink-0">
                                          {getInitials(
                                            stu.profile?.name?.fullName,
                                            stu.profile?.emailAddress
                                          )}
                                        </span>
                                      )}
                                      <span className="font-bold text-[#0F2744]">
                                        {stuName}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3.5 text-xs text-[#5A6577]">
                                    {stu.profile?.emailAddress || '—'}
                                  </td>
                                  <td className="py-2.5 px-3.5 text-xs">
                                    {!gRes ? (
                                      <span className="text-[#94A3B8]">Chưa kiểm tra</span>
                                    ) : gRes.unavailableReason ? (
                                      <span className="text-[#64748B]">Không hỗ trợ Gmail cá nhân</span>
                                    ) : gRes.guardians.length === 0 ? (
                                      <span className="inline-block px-2 py-0.5 rounded-lg bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A] text-[11px] font-bold">
                                        Chưa liên kết
                                      </span>
                                    ) : (
                                      <div className="space-y-0.5">
                                        {gRes.guardians.map((g) => (
                                          <div
                                            key={g.guardianId}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#ECFDF5] text-[#065F46] border border-[#6EE7B7] text-[11px] font-semibold mr-1"
                                          >
                                            <Check className="w-3 h-3" />
                                            <span>{g.invitedEmailAddress || 'Đã liên kết'}</span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void copyText(parentMsg, `parent-${stu.userId}`)
                                        }
                                        className="px-2 py-1 text-xs font-bold text-[#0369A1] hover:bg-[#E0F2FE] rounded-lg transition-colors"
                                      >
                                        {copiedKey === `parent-${stu.userId}`
                                          ? 'Đã chép tin nhắn'
                                          : 'Chép báo cáo PH'}
                                      </button>
                                      {stu.profile?.emailAddress && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void copyText(
                                              stu.profile.emailAddress || '',
                                              `email-${stu.userId}`
                                            )
                                          }
                                          className="px-2 py-1 text-xs font-bold text-[#5A6577] hover:text-[#0F2744] hover:bg-[#F1F5F9] rounded-lg transition-colors"
                                        >
                                          {copiedKey === `email-${stu.userId}` ? 'Đã chép' : 'Email'}
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => handleRequestRemoveStudent(stu)}
                                        title="Xóa học viên khỏi lớp"
                                        className="p-1.5 text-[#64748B] hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: TOPICS */}
              {isTeacher && subTab === 'topics' && (
                <div className="space-y-4">
                  <form
                    onSubmit={handleRequestCreateTopic}
                    className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
                  >
                    <input
                      type="text"
                      value={newTopicName}
                      onChange={(e) => setNewTopicName(e.target.value)}
                      placeholder="Nhập tên chủ đề mới (VD: Unit 6 · Vocabulary & Listening)..."
                      className="flex-1 px-3.5 py-2 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm chủ đề</span>
                    </button>
                  </form>

                  {topics.length === 0 ? (
                    <div className="border-2 border-dashed border-[#BFDBFE] bg-[#F8FBFF] rounded-2xl p-6 text-center text-xs text-[#64748B]">
                      Chưa có chủ đề nào trong lớp.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {topics.map((topic) => (
                        <div
                          key={topic.topicId}
                          className="flex items-center justify-between gap-2 px-4 py-3 bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl"
                        >
                          <span className="text-sm font-bold text-[#0F2744] truncate">
                            {topic.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRequestDeleteTopic(topic)}
                            title="Xóa chủ đề"
                            className="p-1 text-[#64748B] hover:text-rose-600 rounded-lg shrink-0 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Mandatory Confirmation Dialog for ALL Mutating / Destructive Operations */}
      {confirmDialog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gc-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2744]/40 backdrop-blur-[2px] p-4"
        >
          <div className="w-full max-w-md bg-white border-2 border-[#BFDBFE] rounded-3xl shadow-xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  confirmDialog.tone === 'danger'
                    ? 'bg-rose-50 text-rose-600'
                    : 'bg-[#E0F2FE] text-[#0284C7]'
                }`}
              >
                {confirmDialog.tone === 'danger' ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : (
                  <GraduationCap className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <h3 id="gc-confirm-title" className="font-display text-base font-extrabold text-[#0F2744]">
                  {confirmDialog.title}
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-[#5A6577] leading-relaxed">
                  {confirmDialog.description}
                </p>
              </div>
            </div>

            {confirmDialog.details && confirmDialog.details.length > 0 && (
              <ul className="bg-[#F8FBFF] border border-[#DCE7F5] rounded-2xl p-3 space-y-1 text-xs text-[#334155]">
                {confirmDialog.details.map((line, idx) => (
                  <li key={idx} className="break-words">
                    • {line}
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 text-xs sm:text-sm font-bold text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void executeConfirmedAction()}
                className={`px-4 py-2 text-xs sm:text-sm font-bold text-white rounded-xl shadow-xs transition-all disabled:opacity-60 ${
                  confirmDialog.tone === 'danger'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105'
                }`}
              >
                {confirmBusy ? 'Đang xử lý...' : confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
