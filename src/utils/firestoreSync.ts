import { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { VocabDeck, VocabItem } from '../data/flyersDecks';
import {
  ClassGrammarTopic,
  FLYERS_GRAMMAR_TOPICS,
  GrammarExercise,
  GrammarFormulaCard,
  GrammarMistakePair,
  GrammarSignalNote,
  GrammarTopic,
  GrammarTopicStatus,
  GrammarTransformCell,
} from '../data/flyersGrammarData';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
import { CompanionMemory, sanitizeCompanionMemory } from './companionMemory';

export type StudyDirection = 'vi-to-en' | 'en-to-vi';

export interface CloudUserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  direction: StudyDirection;
  autoSpeak: boolean;
  lastDeckId: string;
}

export interface CloudDeckProgress {
  userId: string;
  deckId: string;
  masteredIds: string[];
  bestScore: number;
  lastPracticedAt?: Timestamp;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
const VALID_JOIN_CODE_REGEX = /^[A-Z0-9\-]+$/;

export function isValidFirestoreId(value: string): boolean {
  return value.length >= 1 && value.length <= 128 && VALID_ID_REGEX.test(value);
}

export function normalizeJoinCode(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\-]/g, '')
    .slice(0, 20);
}

function clampString(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

function clampInt(value: unknown, min: number, max: number, fallback = min): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(num)));
}

function sanitizeVocabItems(items: VocabItem[]): VocabItem[] {
  return items
    .slice(0, 300)
    .filter((item) => item && item.id && item.vi && item.en)
    .map((item, idx) => {
      const clean: VocabItem = {
        id: clampString(item.id, 128) || `item-${idx + 1}`,
        vi: clampString(item.vi, 200),
        en: clampString(item.en, 200),
      };
      if (item.pos) clean.pos = clampString(item.pos, 60);
      if (item.ipa) clean.ipa = clampString(item.ipa, 100);
      if (item.example) clean.example = clampString(item.example, 300);
      if (item.exampleVi) clean.exampleVi = clampString(item.exampleVi, 300);
      if (Array.isArray(item.acceptedEn)) {
        const cleanAccepted = item.acceptedEn
          .map((alt) => clampString(alt, 200))
          .filter(Boolean)
          .slice(0, 10);
        if (cleanAccepted.length > 0) clean.acceptedEn = cleanAccepted;
      }
      if (item.image) {
        const cleanImage = clampString(item.image, 500);
        if (cleanImage) clean.image = cleanImage;
      }
      return clean;
    })
    .filter((item) => item.vi.length > 0 && item.en.length > 0);
}

export async function ensureUserProfile(
  user: User,
  fallbackSettings: { direction: StudyDirection; autoSpeak: boolean; lastDeckId: string }
): Promise<CloudUserProfile> {
  const uid = user.uid;
  const profilePath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  const cleanDisplayName = clampString(user.displayName || 'Học viên Flyers', 100) || 'Học viên Flyers';
  const cleanEmail = clampString(user.email || '', 200);
  const cleanPhoto = clampString(user.photoURL || '', 500);
  const safeDirection: StudyDirection =
    fallbackSettings.direction === 'en-to-vi' ? 'en-to-vi' : 'vi-to-en';
  const safeAutoSpeak =
    typeof fallbackSettings.autoSpeak === 'boolean' ? fallbackSettings.autoSpeak : true;
  const cleanLastDeck =
    typeof fallbackSettings.lastDeckId === 'string' && isValidFirestoreId(fallbackSettings.lastDeckId)
      ? fallbackSettings.lastDeckId
      : '';

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  if (!snap.exists()) {
    const createdPayload = {
      uid,
      displayName: cleanDisplayName,
      email: cleanEmail,
      photoURL: cleanPhoto,
      direction: safeDirection,
      autoSpeak: safeAutoSpeak,
      lastDeckId: cleanLastDeck,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(userRef, createdPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, profilePath);
    }
    return {
      uid,
      displayName: cleanDisplayName,
      email: cleanEmail,
      photoURL: cleanPhoto,
      direction: safeDirection,
      autoSpeak: safeAutoSpeak,
      lastDeckId: cleanLastDeck,
    };
  }

  const existing = snap.data();
  const resolvedDirection: StudyDirection =
    existing.direction === 'en-to-vi'
      ? 'en-to-vi'
      : existing.direction === 'vi-to-en'
      ? 'vi-to-en'
      : safeDirection;
  const resolvedAutoSpeak =
    typeof existing.autoSpeak === 'boolean' ? existing.autoSpeak : safeAutoSpeak;
  const resolvedLastDeck =
    typeof existing.lastDeckId === 'string' &&
    (existing.lastDeckId === '' || isValidFirestoreId(existing.lastDeckId))
      ? existing.lastDeckId
      : cleanLastDeck;

  const needsIdentityRefresh =
    existing.displayName !== cleanDisplayName ||
    existing.email !== cleanEmail ||
    existing.photoURL !== cleanPhoto;
  const needsSchemaRepair =
    existing.direction !== resolvedDirection ||
    existing.autoSpeak !== resolvedAutoSpeak ||
    existing.lastDeckId !== resolvedLastDeck;
  const allowedProfileKeys = new Set([
    'uid',
    'displayName',
    'email',
    'photoURL',
    'direction',
    'autoSpeak',
    'lastDeckId',
    'createdAt',
    'updatedAt',
  ]);
  const hasUnexpectedKeys = Object.keys(existing).some((key) => !allowedProfileKeys.has(key));

  if (needsIdentityRefresh || needsSchemaRepair || hasUnexpectedKeys) {
    try {
      if (hasUnexpectedKeys) {
        await setDoc(userRef, {
          uid,
          displayName: cleanDisplayName,
          email: cleanEmail,
          photoURL: cleanPhoto,
          direction: resolvedDirection,
          autoSpeak: resolvedAutoSpeak,
          lastDeckId: resolvedLastDeck,
          createdAt:
            existing.createdAt instanceof Timestamp ? existing.createdAt : serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(userRef, {
          displayName: cleanDisplayName,
          email: cleanEmail,
          photoURL: cleanPhoto,
          direction: resolvedDirection,
          autoSpeak: resolvedAutoSpeak,
          lastDeckId: resolvedLastDeck,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, profilePath);
    }
  }

  return {
    uid,
    displayName: cleanDisplayName,
    email: cleanEmail,
    photoURL: cleanPhoto,
    direction: resolvedDirection,
    autoSpeak: resolvedAutoSpeak,
    lastDeckId: resolvedLastDeck,
  };
}

export async function loadUserCloudData(uid: string): Promise<{
  progressList: CloudDeckProgress[];
  customDecks: VocabDeck[];
}> {
  const progressPath = `users/${uid}/progress`;
  const decksPath = `users/${uid}/decks`;

  try {
    const progressQuery = query(
      collection(db, progressPath),
      where('userId', '==', uid),
      limit(100)
    );
    const decksQuery = query(
      collection(db, decksPath),
      where('userId', '==', uid),
      limit(100)
    );

    const [progressSnap, decksSnap] = await Promise.all([
      getDocs(progressQuery),
      getDocs(decksQuery),
    ]);

    const progressList: CloudDeckProgress[] = progressSnap.docs.map((d) => {
      const data = d.data();
      return {
        userId: uid,
        deckId: typeof data.deckId === 'string' ? data.deckId : d.id,
        masteredIds: Array.isArray(data.masteredIds)
          ? data.masteredIds.filter((id): id is string => typeof id === 'string')
          : [],
        bestScore: typeof data.bestScore === 'number' ? data.bestScore : 0,
        lastPracticedAt: data.lastPracticedAt instanceof Timestamp ? data.lastPracticedAt : undefined,
      };
    });

    const customDecks = decksSnap.docs.reduce<VocabDeck[]>((acc, d) => {
      const data = d.data();
      const items = Array.isArray(data.items)
        ? sanitizeVocabItems(data.items as VocabItem[])
        : [];
      if (!data.title || items.length === 0) return acc;
      acc.push({
        id: typeof data.id === 'string' ? data.id : d.id,
        title: String(data.title),
        subtitle: typeof data.subtitle === 'string' ? data.subtitle : '',
        isCustom: true,
        items,
      });
      return acc;
    }, []);

    return { progressList, customDecks };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, progressPath);
  }
}

export async function syncDeckProgressToCloud(
  uid: string,
  deckId: string,
  masteredIds: string[],
  bestScore: number
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  if (!isValidFirestoreId(uid) || !isValidFirestoreId(deckId)) {
    return;
  }

  const docPath = `users/${uid}/progress/${deckId}`;
  const ref = doc(db, 'users', uid, 'progress', deckId);
  const boundedMastered = Array.from(new Set(masteredIds))
    .map((id) => clampString(id, 128))
    .filter(Boolean)
    .slice(0, 500);
  const boundedScore = clampInt(bestScore, 0, 10000, 0);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        userId: uid,
        deckId,
        masteredIds: boundedMastered,
        bestScore: boundedScore,
        lastPracticedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    await updateDoc(ref, {
      masteredIds: boundedMastered,
      bestScore: boundedScore,
      lastPracticedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function syncUserPreferencesToCloud(
  uid: string,
  prefs: {
    direction: StudyDirection;
    autoSpeak: boolean;
    lastDeckId: string;
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  if (!isValidFirestoreId(uid)) return;

  const profilePath = `users/${uid}`;
  const safeDirection: StudyDirection =
    prefs.direction === 'en-to-vi' ? 'en-to-vi' : 'vi-to-en';
  const safeAutoSpeak = typeof prefs.autoSpeak === 'boolean' ? prefs.autoSpeak : true;
  const cleanLastDeck =
    typeof prefs.lastDeckId === 'string' && isValidFirestoreId(prefs.lastDeckId)
      ? prefs.lastDeckId
      : '';

  try {
    await updateDoc(doc(db, 'users', uid), {
      direction: safeDirection,
      autoSpeak: safeAutoSpeak,
      lastDeckId: cleanLastDeck,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, profilePath);
  }
}

export async function saveCustomDeckToCloud(uid: string, deck: VocabDeck): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  if (!isValidFirestoreId(uid) || !isValidFirestoreId(deck.id)) {
    return;
  }

  const cleanItems = sanitizeVocabItems(deck.items);
  if (cleanItems.length === 0) return;

  const docPath = `users/${uid}/decks/${deck.id}`;
  const ref = doc(db, 'users', uid, 'decks', deck.id);
  const cleanTitle = clampString(deck.title, 120) || 'Bộ từ vựng';
  const cleanSubtitle = clampString(deck.subtitle, 300);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        userId: uid,
        id: deck.id,
        title: cleanTitle,
        subtitle: cleanSubtitle,
        items: cleanItems,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    await updateDoc(ref, {
      title: cleanTitle,
      subtitle: cleanSubtitle,
      items: cleanItems,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteCustomDeckFromCloud(uid: string, deckId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return;
  }
  if (!isValidFirestoreId(uid) || !isValidFirestoreId(deckId)) {
    return;
  }

  const docPath = `users/${uid}/decks/${deckId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'decks', deckId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export type UserRole = 'teacher' | 'student';
export type AssignmentMode = 'typing' | 'dictation' | 'choice' | 'flashcards';

export const PRIMARY_TEACHER_EMAIL = 'minhnhu2610.ntmn@gmail.com';
export const BOOTSTRAP_TEACHER_EMAILS = [
  'minhnhu2610.ntmn@gmail.com',
  'taikhoan759503@gmail.com',
  'hoivu7868@gmail.com',
];

export interface Classroom {
  id: string;
  teacherId: string;
  teacherName: string;
  name: string;
  gradeLevel: string;
  description: string;
  joinCode: string;
  status: 'active' | 'archived';
  classroomCourseId?: string;
  classroomCourseName?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ClassroomCourseLink {
  courseId: string;
  courseName: string;
  classId: string;
  className: string;
  gradeLevel: string;
  teacherName: string;
  joinCode: string;
  status: 'active' | 'archived';
}

export interface ClassInvitePreview {
  joinCode: string;
  classId: string;
  className: string;
  gradeLevel: string;
  teacherName: string;
  status: 'active' | 'archived';
}

export interface ClassMembership {
  id: string;
  classId: string;
  className: string;
  teacherName: string;
  studentId: string;
  studentName: string;
  nickname: string;
  joinCode: string;
  status: 'active' | 'paused';
  joinedAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ClassLesson {
  id: string;
  classId: string;
  teacherId: string;
  teacherName: string;
  unitLabel: string;
  title: string;
  summary: string;
  content: string;
  vocabItems: VocabItem[];
  status: 'published' | 'draft';
  classroomCourseId?: string;
  classroomTopicId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type WorksheetQuestionType = 'mcq' | 'fill' | 'sentence';

export interface WorksheetQuestion {
  id: string;
  type: WorksheetQuestionType;
  prompt: string;
  options?: string[];
  correctAnswer: string;
  hint?: string;
  explanation?: string;
  points: number;
}

export interface ClassWorksheet {
  id: string;
  classId: string;
  lessonId: string;
  teacherId: string;
  teacherName: string;
  title: string;
  instructions: string;
  dueDate: string;
  questions: WorksheetQuestion[];
  totalPoints: number;
  status: 'published' | 'draft';
  classroomCourseId?: string;
  classroomCourseWorkId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WorksheetSubmission {
  worksheetId: string;
  classId: string;
  studentId: string;
  studentName: string;
  answers: Record<string, string>;
  score: number;
  maxScore: number;
  teacherFeedback: string;
  status: 'submitted' | 'reviewed';
  submittedAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TeacherAssignment {
  id: string;
  teacherId: string;
  teacherName: string;
  classId: string;
  className: string;
  lessonId: string;
  title: string;
  subtitle: string;
  recommendedMode: AssignmentMode;
  dueDate: string;
  status: 'open' | 'closed';
  items: VocabItem[];
  classroomCourseId?: string;
  classroomCourseWorkId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AssignmentSubmission {
  assignmentId: string;
  studentId: string;
  studentName: string;
  masteredIds: string[];
  masteredCount: number;
  totalItems: number;
  bestScore: number;
  completed: boolean;
  lastPracticedAt?: Timestamp;
}

export interface TeacherMember {
  uid: string;
  displayName: string;
  addedBy: string;
  createdAt?: Timestamp;
}

export async function resolveUserRole(user: User): Promise<UserRole> {
  if (!user.emailVerified) return 'student';
  const normalizedEmail = (user.email || '').toLowerCase();
  if (BOOTSTRAP_TEACHER_EMAILS.some((email) => email.toLowerCase() === normalizedEmail)) {
    return 'teacher';
  }
  const teacherPath = `teachers/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'teachers', user.uid));
    return snap.exists() ? 'teacher' : 'student';
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, teacherPath);
  }
}

export function generateClassJoinCode(prefix = 'FLY'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  const cleanPrefix = normalizeJoinCode(prefix).slice(0, 6) || 'FLY';
  return `${cleanPrefix}-${suffix}`;
}

function parseClassroomDoc(id: string, data: Record<string, unknown>): Classroom | null {
  if (!data.name) return null;
  return {
    id: typeof data.id === 'string' ? data.id : id,
    teacherId: typeof data.teacherId === 'string' ? data.teacherId : '',
    teacherName: typeof data.teacherName === 'string' ? data.teacherName : 'Cô giáo',
    name: String(data.name),
    gradeLevel: typeof data.gradeLevel === 'string' ? data.gradeLevel : '',
    description: typeof data.description === 'string' ? data.description : '',
    joinCode: typeof data.joinCode === 'string' ? data.joinCode : '',
    status: data.status === 'archived' ? 'archived' : 'active',
    classroomCourseId:
      typeof data.classroomCourseId === 'string' ? data.classroomCourseId : '',
    classroomCourseName:
      typeof data.classroomCourseName === 'string' ? data.classroomCourseName : '',
    createdAt: data.createdAt instanceof Timestamp ? data.createdAt : undefined,
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : undefined,
  };
}

export async function loadTeacherClasses(): Promise<Classroom[]> {
  if (!auth.currentUser) return [];
  const path = 'classes';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    const list = snap.docs
      .map((d) => parseClassroomDoc(d.id, d.data() as Record<string, unknown>))
      .filter((c): c is Classroom => c !== null);
    list.sort((a, b) => {
      const timeA = a.updatedAt?.toMillis() ?? a.createdAt?.toMillis() ?? 0;
      const timeB = b.updatedAt?.toMillis() ?? b.createdAt?.toMillis() ?? 0;
      return timeB - timeA;
    });
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveClassroomToCloud(
  teacherUser: User,
  payload: {
    id: string;
    name: string;
    gradeLevel: string;
    description: string;
    joinCode: string;
    status: 'active' | 'archived';
    previousJoinCode?: string;
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== teacherUser.uid || !teacherUser.emailVerified) {
    return;
  }
  if (!isValidFirestoreId(payload.id)) {
    throw new Error('Mã lớp không hợp lệ.');
  }

  const cleanJoinCode = normalizeJoinCode(payload.joinCode);
  if (cleanJoinCode.length < 4 || !VALID_JOIN_CODE_REGEX.test(cleanJoinCode)) {
    throw new Error('Mã tham gia lớp phải gồm 4-20 ký tự chữ in hoa hoặc số.');
  }

  const cleanName = clampString(payload.name, 120) || 'Lớp học Flyers';
  const cleanGrade = clampString(payload.gradeLevel, 60);
  const cleanDesc = clampString(payload.description, 300);
  const cleanTeacherName = clampString(teacherUser.displayName || 'Cô giáo', 100) || 'Cô giáo';

  const classPath = `classes/${payload.id}`;
  const classRef = doc(db, 'classes', payload.id);

  try {
    const snap = await getDoc(classRef);
    if (!snap.exists()) {
      await setDoc(classRef, {
        id: payload.id,
        teacherId: teacherUser.uid,
        teacherName: cleanTeacherName,
        name: cleanName,
        gradeLevel: cleanGrade,
        description: cleanDesc,
        joinCode: cleanJoinCode,
        status: payload.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(classRef, {
        name: cleanName,
        gradeLevel: cleanGrade,
        description: cleanDesc,
        joinCode: cleanJoinCode,
        status: payload.status,
        updatedAt: serverTimestamp(),
      });
    }

    // Keep invite lookup doc synchronized
    const inviteRef = doc(db, 'classInvites', cleanJoinCode);
    const inviteSnap = await getDoc(inviteRef);
    if (!inviteSnap.exists()) {
      await setDoc(inviteRef, {
        joinCode: cleanJoinCode,
        classId: payload.id,
        className: cleanName,
        gradeLevel: cleanGrade,
        teacherName: cleanTeacherName,
        status: payload.status,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(inviteRef, {
        className: cleanName,
        gradeLevel: cleanGrade,
        teacherName: cleanTeacherName,
        status: payload.status,
        updatedAt: serverTimestamp(),
      });
    }

    if (snap.exists()) {
      const existingData = snap.data();
      const linkedCourseId =
        typeof existingData.classroomCourseId === 'string' ? existingData.classroomCourseId : '';
      const linkedCourseName =
        typeof existingData.classroomCourseName === 'string' ? existingData.classroomCourseName : '';
      if (linkedCourseId && isValidFirestoreId(linkedCourseId)) {
        const linkRef = doc(db, 'classroomCourseLinks', linkedCourseId);
        const linkSnap = await getDoc(linkRef);
        const linkPayload = {
          courseId: linkedCourseId,
          courseName: clampString(linkedCourseName || cleanName, 160) || cleanName,
          classId: payload.id,
          className: cleanName,
          gradeLevel: cleanGrade,
          teacherName: cleanTeacherName,
          joinCode: cleanJoinCode,
          status: payload.status,
          updatedAt: serverTimestamp(),
        };
        if (!linkSnap.exists()) {
          await setDoc(linkRef, linkPayload);
        } else {
          await updateDoc(linkRef, {
            courseName: linkPayload.courseName,
            classId: linkPayload.classId,
            className: linkPayload.className,
            gradeLevel: linkPayload.gradeLevel,
            teacherName: linkPayload.teacherName,
            joinCode: linkPayload.joinCode,
            status: linkPayload.status,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    if (payload.previousJoinCode && payload.previousJoinCode !== cleanJoinCode) {
      const oldCode = normalizeJoinCode(payload.previousJoinCode);
      if (isValidFirestoreId(oldCode)) {
        await deleteDoc(doc(db, 'classInvites', oldCode));
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, classPath);
  }
}

export async function deleteClassroomFromCloud(classroom: Classroom): Promise<void> {
  if (!auth.currentUser || !isValidFirestoreId(classroom.id)) return;
  const path = `classes/${classroom.id}`;
  try {
    await deleteDoc(doc(db, 'classes', classroom.id));
    if (classroom.joinCode && isValidFirestoreId(classroom.joinCode)) {
      await deleteDoc(doc(db, 'classInvites', classroom.joinCode)).catch(() => undefined);
    }
    if (classroom.classroomCourseId && isValidFirestoreId(classroom.classroomCourseId)) {
      await deleteDoc(doc(db, 'classroomCourseLinks', classroom.classroomCourseId)).catch(
        () => undefined
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function linkClassroomCourseToAppClass(
  classroom: Classroom,
  courseId: string,
  courseName: string
): Promise<void> {
  if (!auth.currentUser || !isValidFirestoreId(classroom.id) || !isValidFirestoreId(courseId)) {
    throw new Error('Mã lớp hoặc Google Classroom ID không hợp lệ.');
  }
  const cleanCourseName = clampString(courseName, 160) || 'Google Classroom';
  const cleanClassName = clampString(classroom.name, 120) || 'Lớp học Flyers';
  const cleanGrade = clampString(classroom.gradeLevel, 60);
  const cleanTeacherName = clampString(classroom.teacherName, 100) || 'Cô giáo';
  const cleanJoinCode = normalizeJoinCode(classroom.joinCode);
  const path = `classes/${classroom.id}`;

  try {
    await updateDoc(doc(db, 'classes', classroom.id), {
      classroomCourseId: courseId,
      classroomCourseName: cleanCourseName,
      updatedAt: serverTimestamp(),
    });

    const linkRef = doc(db, 'classroomCourseLinks', courseId);
    const linkSnap = await getDoc(linkRef);
    if (!linkSnap.exists()) {
      await setDoc(linkRef, {
        courseId,
        courseName: cleanCourseName,
        classId: classroom.id,
        className: cleanClassName,
        gradeLevel: cleanGrade,
        teacherName: cleanTeacherName,
        joinCode: cleanJoinCode,
        status: classroom.status,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(linkRef, {
        courseName: cleanCourseName,
        classId: classroom.id,
        className: cleanClassName,
        gradeLevel: cleanGrade,
        teacherName: cleanTeacherName,
        joinCode: cleanJoinCode,
        status: classroom.status,
        updatedAt: serverTimestamp(),
      });
    }

    if (
      classroom.classroomCourseId &&
      classroom.classroomCourseId !== courseId &&
      isValidFirestoreId(classroom.classroomCourseId)
    ) {
      await deleteDoc(doc(db, 'classroomCourseLinks', classroom.classroomCourseId)).catch(
        () => undefined
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function unlinkClassroomCourseFromAppClass(classroom: Classroom): Promise<void> {
  if (!auth.currentUser || !isValidFirestoreId(classroom.id)) return;
  const path = `classes/${classroom.id}`;
  try {
    await updateDoc(doc(db, 'classes', classroom.id), {
      classroomCourseId: '',
      classroomCourseName: '',
      updatedAt: serverTimestamp(),
    });
    if (classroom.classroomCourseId && isValidFirestoreId(classroom.classroomCourseId)) {
      await deleteDoc(doc(db, 'classroomCourseLinks', classroom.classroomCourseId)).catch(
        () => undefined
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function lookupLinkedAppClassesByCourseIds(
  courseIds: string[]
): Promise<ClassroomCourseLink[]> {
  if (!auth.currentUser || courseIds.length === 0) return [];
  const validIds = Array.from(new Set(courseIds.filter(isValidFirestoreId))).slice(0, 15);
  const results: ClassroomCourseLink[] = [];
  await Promise.all(
    validIds.map(async (cid) => {
      try {
        const snap = await getDoc(doc(db, 'classroomCourseLinks', cid));
        if (!snap.exists()) return;
        const data = snap.data();
        if (data.status !== 'active' || !data.classId || !data.joinCode) return;
        results.push({
          courseId: cid,
          courseName: typeof data.courseName === 'string' ? data.courseName : 'Google Classroom',
          classId: String(data.classId),
          className: typeof data.className === 'string' ? data.className : 'Lớp học Flyers',
          gradeLevel: typeof data.gradeLevel === 'string' ? data.gradeLevel : '',
          teacherName: typeof data.teacherName === 'string' ? data.teacherName : 'Cô giáo',
          joinCode: String(data.joinCode),
          status: data.status === 'archived' ? 'archived' : 'active',
        });
      } catch {
        // Ignore archived/non-existent docs cleanly
      }
    })
  );
  return results;
}

function parseMembershipDoc(id: string, data: Record<string, unknown>): ClassMembership | null {
  if (!data.classId || !data.studentId) return null;
  return {
    id: typeof data.id === 'string' ? data.id : id,
    classId: String(data.classId),
    className: typeof data.className === 'string' ? data.className : 'Lớp học',
    teacherName: typeof data.teacherName === 'string' ? data.teacherName : 'Cô giáo',
    studentId: String(data.studentId),
    studentName: typeof data.studentName === 'string' ? data.studentName : 'Học sinh',
    nickname: typeof data.nickname === 'string' ? data.nickname : '',
    joinCode: typeof data.joinCode === 'string' ? data.joinCode : '',
    status: data.status === 'paused' ? 'paused' : 'active',
    joinedAt: data.joinedAt instanceof Timestamp ? data.joinedAt : undefined,
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : undefined,
  };
}

export async function loadClassMemberships(classId: string): Promise<ClassMembership[]> {
  if (!auth.currentUser || !isValidFirestoreId(classId)) return [];
  const path = 'classMemberships';
  try {
    const q = query(collection(db, path), where('classId', '==', classId), limit(200));
    const snap = await getDocs(q);
    const list = snap.docs
      .map((d) => parseMembershipDoc(d.id, d.data() as Record<string, unknown>))
      .filter((m): m is ClassMembership => m !== null);
    list.sort((a, b) => a.studentName.localeCompare(b.studentName, 'vi'));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadStudentMemberships(uid: string): Promise<ClassMembership[]> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !isValidFirestoreId(uid)) return [];
  const path = 'classMemberships';
  try {
    const q = query(collection(db, path), where('studentId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => parseMembershipDoc(d.id, d.data() as Record<string, unknown>))
      .filter((m): m is ClassMembership => m !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addOrUpdateStudentMembership(
  classroom: Classroom,
  studentUid: string,
  studentName: string,
  nickname: string,
  status: 'active' | 'paused'
): Promise<void> {
  if (!auth.currentUser) return;
  const cleanStudentId = clampString(studentUid, 128);
  if (!isValidFirestoreId(cleanStudentId) || !isValidFirestoreId(classroom.id)) {
    throw new Error('UID học sinh không hợp lệ (chỉ gồm chữ cái, số, gạch ngang hoặc gạch dưới).');
  }
  const membershipId = `${classroom.id}__${cleanStudentId}`;
  if (!isValidFirestoreId(membershipId)) {
    throw new Error('Mã lớp hoặc UID quá dài.');
  }

  const cleanStudentName = clampString(studentName, 100) || 'Học sinh';
  const cleanNickname = clampString(nickname, 80);
  const path = `classMemberships/${membershipId}`;
  const ref = doc(db, 'classMemberships', membershipId);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: membershipId,
        classId: classroom.id,
        className: clampString(classroom.name, 120) || 'Lớp học',
        teacherName: clampString(classroom.teacherName, 100) || 'Cô giáo',
        studentId: cleanStudentId,
        studentName: cleanStudentName,
        nickname: cleanNickname,
        joinCode: classroom.joinCode || 'DIRECT',
        status,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    await updateDoc(ref, {
      className: clampString(classroom.name, 120) || 'Lớp học',
      teacherName: clampString(classroom.teacherName, 100) || 'Cô giáo',
      studentName: cleanStudentName,
      nickname: cleanNickname,
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeStudentMembership(membershipId: string): Promise<void> {
  if (!auth.currentUser || !isValidFirestoreId(membershipId)) return;
  const path = `classMemberships/${membershipId}`;
  try {
    await deleteDoc(doc(db, 'classMemberships', membershipId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function lookupClassInviteByCode(rawCode: string): Promise<ClassInvitePreview | null> {
  if (!auth.currentUser) return null;
  const code = normalizeJoinCode(rawCode);
  if (code.length < 4 || !isValidFirestoreId(code)) return null;
  const path = `classInvites/${code}`;
  try {
    const snap = await getDoc(doc(db, 'classInvites', code));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (data.status !== 'active' || !data.classId) return null;
    return {
      joinCode: code,
      classId: String(data.classId),
      className: typeof data.className === 'string' ? data.className : 'Lớp học Flyers',
      gradeLevel: typeof data.gradeLevel === 'string' ? data.gradeLevel : '',
      teacherName: typeof data.teacherName === 'string' ? data.teacherName : 'Cô giáo',
      status: data.status === 'archived' ? 'archived' : 'active',
    };
  } catch {
    return null;
  }
}

export async function joinClassWithInvite(
  studentUser: User,
  invite: ClassInvitePreview
): Promise<ClassMembership> {
  if (!auth.currentUser || auth.currentUser.uid !== studentUser.uid || !studentUser.emailVerified) {
    throw new Error('Vui lòng đăng nhập Google đã xác minh để tham gia lớp.');
  }
  const membershipId = `${invite.classId}__${studentUser.uid}`;
  if (!isValidFirestoreId(membershipId)) {
    throw new Error('Mã lớp không hợp lệ.');
  }

  const cleanStudentName = clampString(studentUser.displayName || 'Học sinh', 100) || 'Học sinh';
  const path = `classMemberships/${membershipId}`;
  const ref = doc(db, 'classMemberships', membershipId);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: membershipId,
        classId: invite.classId,
        className: clampString(invite.className, 120) || 'Lớp học',
        teacherName: clampString(invite.teacherName, 100) || 'Cô giáo',
        studentId: studentUser.uid,
        studentName: cleanStudentName,
        nickname: '',
        joinCode: invite.joinCode,
        status: 'active',
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        id: membershipId,
        classId: invite.classId,
        className: invite.className,
        teacherName: invite.teacherName,
        studentId: studentUser.uid,
        studentName: cleanStudentName,
        nickname: '',
        joinCode: invite.joinCode,
        status: 'active',
      };
    }

    const existingData = snap.data();
    if (existingData.status === 'paused') {
      throw new Error('Tài khoản của bạn đang tạm nghỉ trong lớp này. Hãy liên hệ cô giáo để mở lại.');
    }

    await updateDoc(ref, {
      studentName: cleanStudentName,
      className: clampString(invite.className, 120) || 'Lớp học',
      teacherName: clampString(invite.teacherName, 100) || 'Cô giáo',
      updatedAt: serverTimestamp(),
    });

    return {
      id: membershipId,
      classId: invite.classId,
      className: invite.className,
      teacherName: invite.teacherName,
      studentId: studentUser.uid,
      studentName: cleanStudentName,
      nickname: typeof existingData.nickname === 'string' ? existingData.nickname : '',
      joinCode: invite.joinCode,
      status: 'active',
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('tạm nghỉ')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function parseLessonDoc(
  id: string,
  classId: string,
  data: Record<string, unknown>
): ClassLesson | null {
  if (!data.title || !data.content) return null;
  const vocabItems = Array.isArray(data.vocabItems)
    ? sanitizeVocabItems(data.vocabItems as VocabItem[]).slice(0, 100)
    : [];
  return {
    id: typeof data.id === 'string' ? data.id : id,
    classId: typeof data.classId === 'string' ? data.classId : classId,
    teacherId: typeof data.teacherId === 'string' ? data.teacherId : '',
    teacherName: typeof data.teacherName === 'string' ? data.teacherName : 'Cô giáo',
    unitLabel: typeof data.unitLabel === 'string' ? data.unitLabel : '',
    title: String(data.title),
    summary: typeof data.summary === 'string' ? data.summary : '',
    content: String(data.content),
    vocabItems,
    status: data.status === 'draft' ? 'draft' : 'published',
    classroomCourseId:
      typeof data.classroomCourseId === 'string' ? data.classroomCourseId : '',
    classroomTopicId:
      typeof data.classroomTopicId === 'string' ? data.classroomTopicId : '',
    createdAt: data.createdAt instanceof Timestamp ? data.createdAt : undefined,
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : undefined,
  };
}

function extractCurriculumSortKey(text: string): { unit: number; session: number } {
  const lower = text.toLowerCase();
  let unit = 999999;
  if (lower.includes('starter')) {
    unit = 0;
  } else {
    const unitMatch = lower.match(/\bunit\s*(\d+)/i);
    if (unitMatch) {
      unit = Number(unitMatch[1]);
    } else if (lower.includes('demo')) {
      unit = 999998;
    }
  }

  let session = 999999;
  const sessionMatch = lower.match(/\b(?:bu[oổ]i|session|lesson)\s*(\d+)/i);
  if (sessionMatch) {
    session = Number(sessionMatch[1]);
  }
  return { unit, session };
}

export async function loadClassLessons(
  classId: string,
  isTeacherRole: boolean
): Promise<ClassLesson[]> {
  if (!auth.currentUser || !isValidFirestoreId(classId)) return [];
  const path = `classes/${classId}/lessons`;
  try {
    const q = isTeacherRole
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('status', '==', 'published'), limit(100));
    const snap = await getDocs(q);
    const list = snap.docs
      .map((d) => parseLessonDoc(d.id, classId, d.data() as Record<string, unknown>))
      .filter((l): l is ClassLesson => l !== null);
    list.sort((a, b) => {
      const labelA = `${a.unitLabel} ${a.title}`;
      const labelB = `${b.unitLabel} ${b.title}`;
      const keyA = extractCurriculumSortKey(labelA);
      const keyB = extractCurriculumSortKey(labelB);
      if (keyA.unit !== keyB.unit) return keyA.unit - keyB.unit;
      if (keyA.session !== keyB.session) return keyA.session - keyB.session;
      const timeA = a.createdAt?.toMillis() ?? a.updatedAt?.toMillis() ?? 0;
      const timeB = b.createdAt?.toMillis() ?? b.updatedAt?.toMillis() ?? 0;
      if (timeA !== timeB) return timeA - timeB;
      return labelA.localeCompare(labelB, 'vi', { numeric: true });
    });
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadClassLessonById(
  classId: string,
  lessonId: string
): Promise<ClassLesson | null> {
  if (!auth.currentUser || !isValidFirestoreId(classId) || !isValidFirestoreId(lessonId)) {
    return null;
  }
  const path = `classes/${classId}/lessons/${lessonId}`;
  try {
    const snap = await getDoc(doc(db, 'classes', classId, 'lessons', lessonId));
    if (!snap.exists()) return null;
    return parseLessonDoc(snap.id, classId, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveClassLessonToCloud(
  teacherUser: User,
  payload: {
    id: string;
    classId: string;
    unitLabel: string;
    title: string;
    summary: string;
    content: string;
    vocabItems: VocabItem[];
    status: 'published' | 'draft';
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== teacherUser.uid || !teacherUser.emailVerified) {
    return;
  }
  if (!isValidFirestoreId(payload.classId) || !isValidFirestoreId(payload.id)) return;

  const cleanVocab = sanitizeVocabItems(payload.vocabItems).slice(0, 100);
  const path = `classes/${payload.classId}/lessons/${payload.id}`;
  const ref = doc(db, 'classes', payload.classId, 'lessons', payload.id);

  const cleanTitle = clampString(payload.title, 140) || 'Bài học tiếng Anh';
  const cleanUnit = clampString(payload.unitLabel, 60);
  const cleanSummary = clampString(payload.summary, 300);
  const cleanContent = clampString(payload.content, 12000) || cleanTitle;
  const cleanTeacherName = clampString(teacherUser.displayName || 'Cô giáo', 100) || 'Cô giáo';

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: payload.id,
        classId: payload.classId,
        teacherId: teacherUser.uid,
        teacherName: cleanTeacherName,
        unitLabel: cleanUnit,
        title: cleanTitle,
        summary: cleanSummary,
        content: cleanContent,
        vocabItems: cleanVocab,
        status: payload.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    await updateDoc(ref, {
      unitLabel: cleanUnit,
      title: cleanTitle,
      summary: cleanSummary,
      content: cleanContent,
      vocabItems: cleanVocab,
      status: payload.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteClassLessonFromCloud(classId: string, lessonId: string): Promise<void> {
  if (!auth.currentUser || !isValidFirestoreId(classId) || !isValidFirestoreId(lessonId)) return;
  const path = `classes/${classId}/lessons/${lessonId}`;
  try {
    await deleteDoc(doc(db, 'classes', classId, 'lessons', lessonId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function linkLessonToClassroomTopic(
  classId: string,
  lessonId: string,
  classroomCourseId: string,
  classroomTopicId: string
): Promise<void> {
  if (
    !auth.currentUser ||
    !isValidFirestoreId(classId) ||
    !isValidFirestoreId(lessonId) ||
    !isValidFirestoreId(classroomCourseId) ||
    !isValidFirestoreId(classroomTopicId)
  ) {
    return;
  }
  const path = `classes/${classId}/lessons/${lessonId}`;
  try {
    await updateDoc(doc(db, 'classes', classId, 'lessons', lessonId), {
      classroomCourseId,
      classroomTopicId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function sanitizeWorksheetQuestions(questions: WorksheetQuestion[]): WorksheetQuestion[] {
  return questions
    .slice(0, 50)
    .filter((q) => q && q.prompt && q.correctAnswer)
    .map((q, idx) => {
      const cleanType: WorksheetQuestionType =
        q.type === 'fill' || q.type === 'sentence' ? q.type : 'mcq';
      const clean: WorksheetQuestion = {
        id: clampString(q.id, 64) || `q-${idx + 1}`,
        type: cleanType,
        prompt: clampString(q.prompt, 500),
        correctAnswer: clampString(q.correctAnswer, 300),
        points: Math.max(1, Math.min(100, Math.floor(Number(q.points) || 1))),
      };
      if (cleanType === 'mcq' && Array.isArray(q.options)) {
        const opts = q.options
          .map((opt) => clampString(opt, 200))
          .filter(Boolean)
          .slice(0, 6);
        if (opts.length > 0) clean.options = opts;
      }
      if (q.hint) clean.hint = clampString(q.hint, 200);
      if (q.explanation) clean.explanation = clampString(q.explanation, 300);
      return clean;
    })
    .filter((q) => q.prompt.length > 0 && q.correctAnswer.length > 0);
}

function parseWorksheetDoc(
  id: string,
  classId: string,
  data: Record<string, unknown>
): ClassWorksheet | null {
  if (!data.title || !Array.isArray(data.questions)) return null;
  const questions = sanitizeWorksheetQuestions(data.questions as WorksheetQuestion[]);
  if (questions.length === 0) return null;
  const computedTotal = questions.reduce((sum, q) => sum + q.points, 0);

  return {
    id: typeof data.id === 'string' ? data.id : id,
    classId: typeof data.classId === 'string' ? data.classId : classId,
    lessonId: typeof data.lessonId === 'string' ? data.lessonId : '',
    teacherId: typeof data.teacherId === 'string' ? data.teacherId : '',
    teacherName: typeof data.teacherName === 'string' ? data.teacherName : 'Cô giáo',
    title: String(data.title),
    instructions: typeof data.instructions === 'string' ? data.instructions : '',
    dueDate: typeof data.dueDate === 'string' ? data.dueDate : '',
    questions,
    totalPoints: typeof data.totalPoints === 'number' ? data.totalPoints : computedTotal,
    status: data.status === 'draft' ? 'draft' : 'published',
    classroomCourseId:
      typeof data.classroomCourseId === 'string' ? data.classroomCourseId : '',
    classroomCourseWorkId:
      typeof data.classroomCourseWorkId === 'string' ? data.classroomCourseWorkId : '',
    createdAt: data.createdAt instanceof Timestamp ? data.createdAt : undefined,
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : undefined,
  };
}

export async function loadClassWorksheets(
  classId: string,
  isTeacherRole: boolean
): Promise<ClassWorksheet[]> {
  if (!auth.currentUser || !isValidFirestoreId(classId)) return [];
  const path = `classes/${classId}/worksheets`;
  try {
    const q = isTeacherRole
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('status', '==', 'published'), limit(100));
    const snap = await getDocs(q);
    const list = snap.docs
      .map((d) => parseWorksheetDoc(d.id, classId, d.data() as Record<string, unknown>))
      .filter((w): w is ClassWorksheet => w !== null);
    list.sort((a, b) => {
      const keyA = extractCurriculumSortKey(a.title);
      const keyB = extractCurriculumSortKey(b.title);
      if (keyA.unit !== keyB.unit) return keyA.unit - keyB.unit;
      if (keyA.session !== keyB.session) return keyA.session - keyB.session;
      const timeA = a.createdAt?.toMillis() ?? a.updatedAt?.toMillis() ?? 0;
      const timeB = b.createdAt?.toMillis() ?? b.updatedAt?.toMillis() ?? 0;
      if (timeA !== timeB) return timeA - timeB;
      return a.title.localeCompare(b.title, 'vi', { numeric: true });
    });
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadClassWorksheetById(
  classId: string,
  worksheetId: string
): Promise<ClassWorksheet | null> {
  if (!auth.currentUser || !isValidFirestoreId(classId) || !isValidFirestoreId(worksheetId)) {
    return null;
  }
  const path = `classes/${classId}/worksheets/${worksheetId}`;
  try {
    const snap = await getDoc(doc(db, 'classes', classId, 'worksheets', worksheetId));
    if (!snap.exists()) return null;
    return parseWorksheetDoc(snap.id, classId, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveClassWorksheetToCloud(
  teacherUser: User,
  payload: {
    id: string;
    classId: string;
    lessonId: string;
    title: string;
    instructions: string;
    dueDate: string;
    questions: WorksheetQuestion[];
    status: 'published' | 'draft';
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== teacherUser.uid || !teacherUser.emailVerified) {
    return;
  }
  if (!isValidFirestoreId(payload.classId) || !isValidFirestoreId(payload.id)) return;

  const cleanQuestions = sanitizeWorksheetQuestions(payload.questions);
  if (cleanQuestions.length === 0) return;

  const totalPoints = Math.max(
    1,
    Math.min(
      5000,
      cleanQuestions.reduce((sum, q) => sum + q.points, 0)
    )
  );
  const cleanLessonId =
    payload.lessonId && isValidFirestoreId(payload.lessonId) ? payload.lessonId : '';
  const path = `classes/${payload.classId}/worksheets/${payload.id}`;
  const ref = doc(db, 'classes', payload.classId, 'worksheets', payload.id);

  const cleanTitle = clampString(payload.title, 140) || 'Phiếu bài tập Worksheet';
  const cleanInstructions = clampString(payload.instructions, 500);
  const cleanDueDate = clampString(payload.dueDate, 40);
  const cleanTeacherName = clampString(teacherUser.displayName || 'Cô giáo', 100) || 'Cô giáo';

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: payload.id,
        classId: payload.classId,
        lessonId: cleanLessonId,
        teacherId: teacherUser.uid,
        teacherName: cleanTeacherName,
        title: cleanTitle,
        instructions: cleanInstructions,
        dueDate: cleanDueDate,
        questions: cleanQuestions,
        totalPoints,
        status: payload.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    await updateDoc(ref, {
      lessonId: cleanLessonId,
      title: cleanTitle,
      instructions: cleanInstructions,
      dueDate: cleanDueDate,
      questions: cleanQuestions,
      totalPoints,
      status: payload.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteClassWorksheetFromCloud(
  classId: string,
  worksheetId: string
): Promise<void> {
  if (!auth.currentUser || !isValidFirestoreId(classId) || !isValidFirestoreId(worksheetId)) return;
  const path = `classes/${classId}/worksheets/${worksheetId}`;
  try {
    await deleteDoc(doc(db, 'classes', classId, 'worksheets', worksheetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function linkWorksheetToClassroomCourseWork(
  classId: string,
  worksheetId: string,
  classroomCourseId: string,
  classroomCourseWorkId: string
): Promise<void> {
  if (
    !auth.currentUser ||
    !isValidFirestoreId(classId) ||
    !isValidFirestoreId(worksheetId) ||
    !isValidFirestoreId(classroomCourseId) ||
    !isValidFirestoreId(classroomCourseWorkId)
  ) {
    return;
  }
  const path = `classes/${classId}/worksheets/${worksheetId}`;
  try {
    await updateDoc(doc(db, 'classes', classId, 'worksheets', worksheetId), {
      classroomCourseId,
      classroomCourseWorkId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadMyWorksheetSubmission(
  classId: string,
  worksheetId: string,
  studentUid: string
): Promise<WorksheetSubmission | null> {
  if (
    !auth.currentUser ||
    !isValidFirestoreId(classId) ||
    !isValidFirestoreId(worksheetId) ||
    !isValidFirestoreId(studentUid)
  ) {
    return null;
  }
  const path = `classes/${classId}/worksheets/${worksheetId}/submissions/${studentUid}`;
  try {
    const snap = await getDoc(
      doc(db, 'classes', classId, 'worksheets', worksheetId, 'submissions', studentUid)
    );
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      worksheetId,
      classId,
      studentId: typeof data.studentId === 'string' ? data.studentId : studentUid,
      studentName: typeof data.studentName === 'string' ? data.studentName : 'Học sinh',
      answers:
        data.answers && typeof data.answers === 'object'
          ? (data.answers as Record<string, string>)
          : {},
      score: typeof data.score === 'number' ? data.score : 0,
      maxScore: typeof data.maxScore === 'number' ? data.maxScore : 1,
      teacherFeedback: typeof data.teacherFeedback === 'string' ? data.teacherFeedback : '',
      status: data.status === 'reviewed' ? 'reviewed' : 'submitted',
      submittedAt: data.submittedAt instanceof Timestamp ? data.submittedAt : undefined,
      updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function submitWorksheetToCloud(
  studentUser: User,
  worksheet: ClassWorksheet,
  answers: Record<string, string>,
  score: number
): Promise<WorksheetSubmission> {
  if (
    !auth.currentUser ||
    auth.currentUser.uid !== studentUser.uid ||
    !studentUser.emailVerified
  ) {
    throw new Error('Vui lòng đăng nhập Google đã xác minh để nộp Worksheet.');
  }

  const cleanAnswers: Record<string, string> = {};
  for (const q of worksheet.questions.slice(0, 50)) {
    const raw = answers[q.id];
    if (typeof raw === 'string' && raw.trim()) {
      cleanAnswers[q.id] = raw.trim().slice(0, 300);
    }
  }

  const maxScore = clampInt(worksheet.totalPoints, 1, 5000, 1);
  const boundedScore = clampInt(score, 0, maxScore, 0);
  const cleanStudentName = clampString(studentUser.displayName || 'Học sinh', 100) || 'Học sinh';
  const path = `classes/${worksheet.classId}/worksheets/${worksheet.id}/submissions/${studentUser.uid}`;
  const ref = doc(
    db,
    'classes',
    worksheet.classId,
    'worksheets',
    worksheet.id,
    'submissions',
    studentUser.uid
  );

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        worksheetId: worksheet.id,
        classId: worksheet.classId,
        studentId: studentUser.uid,
        studentName: cleanStudentName,
        answers: cleanAnswers,
        score: boundedScore,
        maxScore,
        teacherFeedback: '',
        status: 'submitted',
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        worksheetId: worksheet.id,
        classId: worksheet.classId,
        studentId: studentUser.uid,
        studentName: cleanStudentName,
        answers: cleanAnswers,
        score: boundedScore,
        maxScore,
        teacherFeedback: '',
        status: 'submitted',
      };
    }

    const existingData = snap.data();
    await updateDoc(ref, {
      studentName: cleanStudentName,
      answers: cleanAnswers,
      score: boundedScore,
      maxScore,
      status: 'submitted',
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      worksheetId: worksheet.id,
      classId: worksheet.classId,
      studentId: studentUser.uid,
      studentName: cleanStudentName,
      answers: cleanAnswers,
      score: boundedScore,
      maxScore,
      teacherFeedback:
        typeof existingData.teacherFeedback === 'string' ? existingData.teacherFeedback : '',
      status: 'submitted',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadWorksheetSubmissions(
  classId: string,
  worksheetId: string
): Promise<WorksheetSubmission[]> {
  if (!auth.currentUser || !isValidFirestoreId(classId) || !isValidFirestoreId(worksheetId)) {
    return [];
  }
  const path = `classes/${classId}/worksheets/${worksheetId}/submissions`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    const results: WorksheetSubmission[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        worksheetId,
        classId,
        studentId: typeof data.studentId === 'string' ? data.studentId : d.id,
        studentName: typeof data.studentName === 'string' ? data.studentName : 'Học sinh',
        answers:
          data.answers && typeof data.answers === 'object'
            ? (data.answers as Record<string, string>)
            : {},
        score: typeof data.score === 'number' ? data.score : 0,
        maxScore: typeof data.maxScore === 'number' ? data.maxScore : 1,
        teacherFeedback: typeof data.teacherFeedback === 'string' ? data.teacherFeedback : '',
        status: data.status === 'reviewed' ? 'reviewed' : 'submitted',
        submittedAt: data.submittedAt instanceof Timestamp ? data.submittedAt : undefined,
        updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : undefined,
      };
    });
    results.sort((a, b) => b.score - a.score || a.studentName.localeCompare(b.studentName, 'vi'));
    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function gradeWorksheetSubmission(
  classId: string,
  worksheetId: string,
  studentUid: string,
  score: number,
  maxScore: number,
  teacherFeedback: string
): Promise<void> {
  if (
    !auth.currentUser ||
    !isValidFirestoreId(classId) ||
    !isValidFirestoreId(worksheetId) ||
    !isValidFirestoreId(studentUid)
  ) {
    return;
  }
  const boundedMax = clampInt(maxScore, 1, 5000, 1);
  const boundedScore = clampInt(score, 0, boundedMax, 0);
  const cleanFeedback = clampString(teacherFeedback, 1000);
  const path = `classes/${classId}/worksheets/${worksheetId}/submissions/${studentUid}`;
  try {
    await updateDoc(doc(db, 'classes', classId, 'worksheets', worksheetId, 'submissions', studentUid), {
      score: boundedScore,
      teacherFeedback: cleanFeedback,
      status: 'reviewed',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function parseAssignmentDoc(
  id: string,
  data: Record<string, unknown>,
  fallbackClassId = 'all'
): TeacherAssignment | null {
  const items = Array.isArray(data.items)
    ? sanitizeVocabItems(data.items as VocabItem[])
    : [];
  if (!data.title || items.length === 0) return null;

  const modeRaw = data.recommendedMode;
  const recommendedMode: AssignmentMode =
    modeRaw === 'dictation' || modeRaw === 'choice' || modeRaw === 'flashcards'
      ? modeRaw
      : 'typing';

  const classId = typeof data.classId === 'string' && data.classId ? data.classId : fallbackClassId;

  return {
    id: typeof data.id === 'string' ? data.id : id,
    teacherId: typeof data.teacherId === 'string' ? data.teacherId : '',
    teacherName: typeof data.teacherName === 'string' ? data.teacherName : 'Cô giáo',
    classId,
    className:
      typeof data.className === 'string' && data.className
        ? data.className
        : classId === 'all'
        ? 'Tất cả học sinh'
        : 'Lớp học',
    lessonId: typeof data.lessonId === 'string' ? data.lessonId : '',
    title: String(data.title),
    subtitle: typeof data.subtitle === 'string' ? data.subtitle : '',
    recommendedMode,
    dueDate: typeof data.dueDate === 'string' ? data.dueDate : '',
    status: data.status === 'closed' ? 'closed' : 'open',
    items,
    classroomCourseId:
      typeof data.classroomCourseId === 'string' ? data.classroomCourseId : '',
    classroomCourseWorkId:
      typeof data.classroomCourseWorkId === 'string' ? data.classroomCourseWorkId : '',
    createdAt: data.createdAt instanceof Timestamp ? data.createdAt : undefined,
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : undefined,
  };
}

export async function loadAssignmentsForRole(
  isTeacherRole: boolean,
  scopedClassIds: string[] = []
): Promise<TeacherAssignment[]> {
  if (!auth.currentUser) return [];
  const assignmentsPath = 'assignments';
  try {
    const validClassIds = Array.from(
      new Set(scopedClassIds.filter((cid) => cid !== 'all' && isValidFirestoreId(cid)))
    ).slice(0, 30);

    const rootQuery = isTeacherRole
      ? query(collection(db, assignmentsPath), limit(100))
      : query(collection(db, assignmentsPath), where('status', '==', 'open'), limit(100));

    const classQueries = validClassIds.map((cid) => {
      const path = `classes/${cid}/assignments`;
      return isTeacherRole
        ? query(collection(db, path), limit(100))
        : query(collection(db, path), where('status', '==', 'open'), limit(100));
    });

    const [rootSnap, classResults] = await Promise.all([
      getDocs(rootQuery),
      Promise.allSettled(classQueries.map((q) => getDocs(q))),
    ]);

    const combined: TeacherAssignment[] = [];
    for (const d of rootSnap.docs) {
      const parsed = parseAssignmentDoc(d.id, d.data() as Record<string, unknown>, 'all');
      if (parsed) combined.push(parsed);
    }

    classResults.forEach((result, idx) => {
      const cid = validClassIds[idx];
      if (result.status === 'rejected') {
        console.warn(`Skipped assignments for class ${cid}:`, result.reason);
        return;
      }
      for (const d of result.value.docs) {
        const parsed = parseAssignmentDoc(d.id, d.data() as Record<string, unknown>, cid);
        if (parsed) combined.push(parsed);
      }
    });

    combined.sort((a, b) => {
      const timeA = a.updatedAt?.toMillis() ?? a.createdAt?.toMillis() ?? 0;
      const timeB = b.updatedAt?.toMillis() ?? b.createdAt?.toMillis() ?? 0;
      return timeB - timeA;
    });

    return combined;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, assignmentsPath);
  }
}

export async function loadAssignmentById(
  assignmentId: string,
  classId?: string | null
): Promise<TeacherAssignment | null> {
  if (!auth.currentUser || !isValidFirestoreId(assignmentId)) return null;
  const scopedClass = classId && classId !== 'all' && isValidFirestoreId(classId) ? classId : null;
  const docPath = scopedClass
    ? `classes/${scopedClass}/assignments/${assignmentId}`
    : `assignments/${assignmentId}`;
  try {
    const ref = scopedClass
      ? doc(db, 'classes', scopedClass, 'assignments', assignmentId)
      : doc(db, 'assignments', assignmentId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return parseAssignmentDoc(
      snap.id,
      snap.data() as Record<string, unknown>,
      scopedClass || 'all'
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function saveAssignmentToCloud(
  teacherUser: User,
  payload: {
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
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== teacherUser.uid || !teacherUser.emailVerified) {
    return;
  }
  if (!isValidFirestoreId(payload.id)) return;

  const cleanItems = sanitizeVocabItems(payload.items);
  if (cleanItems.length === 0) return;

  const isClassScoped =
    Boolean(payload.classId) && payload.classId !== 'all' && isValidFirestoreId(payload.classId);
  const cleanClassId = isClassScoped ? payload.classId : 'all';
  const cleanClassName = clampString(
    payload.className || (isClassScoped ? 'Lớp học' : 'Tất cả học sinh'),
    120
  );
  const cleanLessonId =
    payload.lessonId && isValidFirestoreId(payload.lessonId) ? payload.lessonId : '';

  const docPath = isClassScoped
    ? `classes/${cleanClassId}/assignments/${payload.id}`
    : `assignments/${payload.id}`;
  const ref = isClassScoped
    ? doc(db, 'classes', cleanClassId, 'assignments', payload.id)
    : doc(db, 'assignments', payload.id);

  const cleanTitle = clampString(payload.title, 120) || 'Bài tập từ vựng';
  const cleanSubtitle = clampString(payload.subtitle, 300);
  const cleanDueDate = clampString(payload.dueDate, 40);
  const cleanTeacherName = clampString(teacherUser.displayName || 'Cô giáo', 100) || 'Cô giáo';

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: payload.id,
        teacherId: teacherUser.uid,
        teacherName: cleanTeacherName,
        classId: cleanClassId,
        className: cleanClassName,
        lessonId: cleanLessonId,
        title: cleanTitle,
        subtitle: cleanSubtitle,
        recommendedMode: payload.recommendedMode,
        dueDate: cleanDueDate,
        status: payload.status,
        items: cleanItems,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    await updateDoc(ref, {
      className: cleanClassName,
      lessonId: cleanLessonId,
      title: cleanTitle,
      subtitle: cleanSubtitle,
      recommendedMode: payload.recommendedMode,
      dueDate: cleanDueDate,
      status: payload.status,
      items: cleanItems,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteAssignmentFromCloud(
  assignmentId: string,
  classId?: string
): Promise<void> {
  if (!auth.currentUser || !isValidFirestoreId(assignmentId)) return;
  const isClassScoped = Boolean(classId) && classId !== 'all' && isValidFirestoreId(classId!);
  const docPath = isClassScoped
    ? `classes/${classId}/assignments/${assignmentId}`
    : `assignments/${assignmentId}`;
  try {
    const ref = isClassScoped
      ? doc(db, 'classes', classId!, 'assignments', assignmentId)
      : doc(db, 'assignments', assignmentId);
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function linkAssignmentToClassroomCourseWork(
  assignmentId: string,
  classId: string,
  classroomCourseId: string,
  classroomCourseWorkId: string
): Promise<void> {
  if (
    !auth.currentUser ||
    !isValidFirestoreId(assignmentId) ||
    !isValidFirestoreId(classroomCourseId) ||
    !isValidFirestoreId(classroomCourseWorkId)
  ) {
    return;
  }
  const isClassScoped = Boolean(classId) && classId !== 'all' && isValidFirestoreId(classId);
  const docPath = isClassScoped
    ? `classes/${classId}/assignments/${assignmentId}`
    : `assignments/${assignmentId}`;
  try {
    const ref = isClassScoped
      ? doc(db, 'classes', classId, 'assignments', assignmentId)
      : doc(db, 'assignments', assignmentId);
    await updateDoc(ref, {
      classroomCourseId,
      classroomCourseWorkId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function syncAssignmentSubmissionToCloud(
  studentUser: User,
  assignment: TeacherAssignment,
  masteredIds: string[],
  bestScore: number
): Promise<void> {
  if (
    !auth.currentUser ||
    auth.currentUser.uid !== studentUser.uid ||
    !studentUser.emailVerified ||
    assignment.status !== 'open'
  ) {
    return;
  }
  if (!isValidFirestoreId(assignment.id) || !isValidFirestoreId(studentUser.uid)) return;

  const isClassScoped =
    Boolean(assignment.classId) &&
    assignment.classId !== 'all' &&
    isValidFirestoreId(assignment.classId);

  const docPath = isClassScoped
    ? `classes/${assignment.classId}/assignments/${assignment.id}/submissions/${studentUser.uid}`
    : `assignments/${assignment.id}/submissions/${studentUser.uid}`;
  const ref = isClassScoped
    ? doc(
        db,
        'classes',
        assignment.classId,
        'assignments',
        assignment.id,
        'submissions',
        studentUser.uid
      )
    : doc(db, 'assignments', assignment.id, 'submissions', studentUser.uid);

  const boundedMastered = Array.from(new Set(masteredIds))
    .map((id) => clampString(id, 128))
    .filter(Boolean)
    .slice(0, 500);
  const masteredCount = Math.min(500, boundedMastered.length);
  const totalItems = clampInt(assignment.items.length, 1, 500, 1);
  const boundedScore = clampInt(bestScore, 0, 10000, 0);
  const cleanStudentName = clampString(studentUser.displayName || 'Học sinh', 100) || 'Học sinh';
  const completed = masteredCount >= totalItems;

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        assignmentId: assignment.id,
        studentId: studentUser.uid,
        studentName: cleanStudentName,
        masteredIds: boundedMastered,
        masteredCount,
        totalItems,
        bestScore: boundedScore,
        completed,
        lastPracticedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    await updateDoc(ref, {
      studentName: cleanStudentName,
      masteredIds: boundedMastered,
      masteredCount,
      totalItems,
      bestScore: boundedScore,
      completed,
      lastPracticedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function loadAssignmentSubmissions(
  assignmentId: string,
  classId?: string
): Promise<AssignmentSubmission[]> {
  if (!auth.currentUser || !isValidFirestoreId(assignmentId)) return [];
  const isClassScoped = Boolean(classId) && classId !== 'all' && isValidFirestoreId(classId!);
  const path = isClassScoped
    ? `classes/${classId}/assignments/${assignmentId}/submissions`
    : `assignments/${assignmentId}/submissions`;
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    const results: AssignmentSubmission[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        assignmentId,
        studentId: typeof data.studentId === 'string' ? data.studentId : d.id,
        studentName: typeof data.studentName === 'string' ? data.studentName : 'Học sinh',
        masteredIds: Array.isArray(data.masteredIds)
          ? data.masteredIds.filter((id): id is string => typeof id === 'string')
          : [],
        masteredCount: typeof data.masteredCount === 'number' ? data.masteredCount : 0,
        totalItems: typeof data.totalItems === 'number' ? data.totalItems : 1,
        bestScore: typeof data.bestScore === 'number' ? data.bestScore : 0,
        completed: Boolean(data.completed),
        lastPracticedAt:
          data.lastPracticedAt instanceof Timestamp ? data.lastPracticedAt : undefined,
      };
    });

    results.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? -1 : 1;
      return b.masteredCount - a.masteredCount || b.bestScore - a.bestScore;
    });
    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadTeacherMembers(): Promise<TeacherMember[]> {
  if (!auth.currentUser) return [];
  const path = 'teachers';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: typeof data.uid === 'string' ? data.uid : d.id,
        displayName: typeof data.displayName === 'string' ? data.displayName : 'Cô giáo',
        addedBy: typeof data.addedBy === 'string' ? data.addedBy : '',
        createdAt: data.createdAt instanceof Timestamp ? data.createdAt : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addTeacherMember(
  currentUser: User,
  targetUid: string,
  displayName: string
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== currentUser.uid) return;
  const cleanUid = clampString(targetUid, 128);
  const cleanName = clampString(displayName, 100) || 'Cô giáo trợ giảng';
  if (!isValidFirestoreId(cleanUid)) {
    throw new Error('UID không hợp lệ (chỉ gồm chữ cái, số, dấu gạch ngang hoặc gạch dưới).');
  }
  const path = `teachers/${cleanUid}`;
  try {
    await setDoc(doc(db, 'teachers', cleanUid), {
      uid: cleanUid,
      displayName: cleanName,
      addedBy: currentUser.uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeTeacherMember(targetUid: string): Promise<void> {
  if (!auth.currentUser || !isValidFirestoreId(targetUid)) return;
  const path = `teachers/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'teachers', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export type CompanionType = 'owl' | 'fox' | 'dragon' | 'bird' | 'fish' | 'frog';

const VALID_COMPANION_TYPES = new Set<CompanionType>([
  'owl',
  'fox',
  'dragon',
  'bird',
  'fish',
  'frog',
]);

function normalizeCompanionType(value: unknown): CompanionType {
  return typeof value === 'string' && VALID_COMPANION_TYPES.has(value as CompanionType)
    ? (value as CompanionType)
    : 'owl';
}

export interface CloudCompanionState {
  companionType: CompanionType;
  companionName: string;
  xp: number;
  streak: number;
  bestStreak: number;
  shields: number;
  lastActiveDate: string;
  readLessonIds: string[];
  rewardedTaskIds: string[];
  dailyTasksDone: number;
}

const VALID_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function sanitizeCompanionPayload(uid: string, state: CloudCompanionState) {
  const validType: CompanionType = normalizeCompanionType(state.companionType);
  const cleanName = clampString(state.companionName, 40) || 'Bubo';
  const cleanXp = Math.max(0, Math.min(1000000, Math.floor(state.xp || 0)));
  const cleanStreak = Math.max(0, Math.min(3650, Math.floor(state.streak || 0)));
  const cleanBestStreak = Math.max(
    cleanStreak,
    Math.min(3650, Math.floor(state.bestStreak || 0))
  );
  const cleanShields = Math.max(0, Math.min(5, Math.floor(state.shields || 0)));
  const cleanDate =
    typeof state.lastActiveDate === 'string' && VALID_DATE_REGEX.test(state.lastActiveDate)
      ? state.lastActiveDate
      : '';
  const cleanReadLessons = Array.from(new Set(state.readLessonIds || []))
    .map((id) => clampString(id, 128))
    .filter(Boolean)
    .slice(0, 200);
  const cleanRewardedTasks = Array.from(new Set(state.rewardedTaskIds || []))
    .map((id) => clampString(id, 160))
    .filter(Boolean)
    .slice(0, 500);
  const cleanDaily = Math.max(0, Math.min(100, Math.floor(state.dailyTasksDone || 0)));

  return {
    userId: uid,
    companionType: validType,
    companionName: cleanName,
    xp: cleanXp,
    streak: cleanStreak,
    bestStreak: cleanBestStreak,
    shields: cleanShields,
    lastActiveDate: cleanDate,
    readLessonIds: cleanReadLessons,
    rewardedTaskIds: cleanRewardedTasks,
    dailyTasksDone: cleanDaily,
  };
}

let companionCloudBlockedUid: string | null = null;
let integrationSettingsCloudBlocked = false;

function isPermissionDeniedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as { code?: unknown; message?: unknown };
  const code = typeof errObj.code === 'string' ? errObj.code.toLowerCase() : '';
  const msg = typeof errObj.message === 'string' ? errObj.message.toLowerCase() : '';
  return (
    code.includes('permission-denied') ||
    msg.includes('missing or insufficient permissions') ||
    msg.includes('permission-denied')
  );
}

export async function loadCompanionStateFromCloud(
  uid: string
): Promise<CloudCompanionState | null> {
  if (
    !auth.currentUser ||
    auth.currentUser.uid !== uid ||
    !isValidFirestoreId(uid) ||
    companionCloudBlockedUid === uid
  ) {
    return null;
  }
  const path = `users/${uid}/companion/state`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'companion', 'state'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      companionType: normalizeCompanionType(data.companionType),
      companionName:
        typeof data.companionName === 'string' && data.companionName.trim()
          ? data.companionName.trim().slice(0, 40)
          : 'Bubo',
      xp: typeof data.xp === 'number' ? data.xp : 0,
      streak: typeof data.streak === 'number' ? data.streak : 0,
      bestStreak: typeof data.bestStreak === 'number' ? data.bestStreak : 0,
      shields: typeof data.shields === 'number' ? data.shields : 1,
      lastActiveDate:
        typeof data.lastActiveDate === 'string' && VALID_DATE_REGEX.test(data.lastActiveDate)
          ? data.lastActiveDate
          : '',
      readLessonIds: Array.isArray(data.readLessonIds)
        ? data.readLessonIds.filter((id): id is string => typeof id === 'string')
        : [],
      rewardedTaskIds: Array.isArray(data.rewardedTaskIds)
        ? data.rewardedTaskIds.filter((id): id is string => typeof id === 'string')
        : [],
      dailyTasksDone: typeof data.dailyTasksDone === 'number' ? data.dailyTasksDone : 0,
    };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      companionCloudBlockedUid = uid;
      console.warn('Companion cloud sync fell back to local storage:', path);
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncCompanionStateToCloud(
  uid: string,
  state: CloudCompanionState
): Promise<void> {
  if (
    !auth.currentUser ||
    auth.currentUser.uid !== uid ||
    !auth.currentUser.emailVerified ||
    !isValidFirestoreId(uid) ||
    companionCloudBlockedUid === uid
  ) {
    return;
  }

  const path = `users/${uid}/companion/state`;
  const ref = doc(db, 'users', uid, 'companion', 'state');
  const payload = sanitizeCompanionPayload(uid, state);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    await updateDoc(ref, {
      companionType: payload.companionType,
      companionName: payload.companionName,
      xp: payload.xp,
      streak: payload.streak,
      bestStreak: payload.bestStreak,
      shields: payload.shields,
      lastActiveDate: payload.lastActiveDate,
      readLessonIds: payload.readLessonIds,
      rewardedTaskIds: payload.rewardedTaskIds,
      dailyTasksDone: payload.dailyTasksDone,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      companionCloudBlockedUid = uid;
      console.warn('Companion cloud write fell back to local storage:', path);
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCompanionMemoryFromCloud(
  uid: string
): Promise<CompanionMemory | null> {
  if (
    !auth.currentUser ||
    auth.currentUser.uid !== uid ||
    !isValidFirestoreId(uid) ||
    companionCloudBlockedUid === uid
  ) {
    return null;
  }
  const path = `users/${uid}/companion/memory`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'companion', 'memory'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return sanitizeCompanionMemory({
      nickname: data.nickname,
      preferences: data.preferences,
      chatTurns: data.chatTurns,
      updatedAt:
        typeof data.clientUpdatedAt === 'number' ? data.clientUpdatedAt : 0,
    });
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      companionCloudBlockedUid = uid;
      console.warn('Companion memory cloud sync fell back to local storage:', path);
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncCompanionMemoryToCloud(
  uid: string,
  memory: CompanionMemory
): Promise<void> {
  if (
    !auth.currentUser ||
    auth.currentUser.uid !== uid ||
    !auth.currentUser.emailVerified ||
    !isValidFirestoreId(uid) ||
    companionCloudBlockedUid === uid
  ) {
    return;
  }

  const path = `users/${uid}/companion/memory`;
  const ref = doc(db, 'users', uid, 'companion', 'memory');
  const clean = sanitizeCompanionMemory(memory);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        userId: uid,
        nickname: clean.nickname,
        preferences: clean.preferences,
        chatTurns: clean.chatTurns,
        clientUpdatedAt: clean.updatedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    await updateDoc(ref, {
      nickname: clean.nickname,
      preferences: clean.preferences,
      chatTurns: clean.chatTurns,
      clientUpdatedAt: clean.updatedAt,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      companionCloudBlockedUid = uid;
      console.warn('Companion memory cloud write fell back to local storage:', path);
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadMyClassWorksheetSubmissions(
  classId: string,
  worksheetIds: string[],
  studentUid: string
): Promise<Record<string, WorksheetSubmission>> {
  if (
    !auth.currentUser ||
    !isValidFirestoreId(classId) ||
    !isValidFirestoreId(studentUid) ||
    worksheetIds.length === 0
  ) {
    return {};
  }

  const boundedIds = worksheetIds.filter(isValidFirestoreId).slice(0, 24);
  const results: Record<string, WorksheetSubmission> = {};
  await Promise.all(
    boundedIds.map(async (wsId) => {
      try {
        const sub = await loadMyWorksheetSubmission(classId, wsId, studentUid);
        if (sub) {
          results[wsId] = sub;
        }
      } catch {
        // Ignore individual lookup errors for unpublished/inaccessible drafts
      }
    })
  );
  return results;
}

export interface AppIntegrationSettings {
  classroomEnabled: boolean;
}

const CLASSROOM_ENABLED_STORAGE_KEY = 'app_classroom_enabled_v1';

export function readCachedClassroomEnabled(): boolean {
  try {
    const raw = localStorage.getItem(CLASSROOM_ENABLED_STORAGE_KEY);
    if (raw === 'false') return false;
    if (raw === 'true') return true;
  } catch {
    // Ignore storage read errors
  }
  return false;
}

export function writeCachedClassroomEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(CLASSROOM_ENABLED_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage write errors
  }
}

export async function loadAppIntegrationSettings(): Promise<AppIntegrationSettings> {
  const fallback = readCachedClassroomEnabled();
  if (!auth.currentUser || integrationSettingsCloudBlocked) {
    return { classroomEnabled: fallback };
  }
  const path = 'appSettings/integrations';
  try {
    const snap = await getDoc(doc(db, 'appSettings', 'integrations'));
    if (!snap.exists()) {
      return { classroomEnabled: fallback };
    }
    const data = snap.data() as Record<string, unknown>;
    const classroomEnabled =
      typeof data.classroomEnabled === 'boolean' ? data.classroomEnabled : fallback;
    writeCachedClassroomEnabled(classroomEnabled);
    return { classroomEnabled };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      integrationSettingsCloudBlocked = true;
      console.warn('App integration settings fell back to local storage:', path);
      return { classroomEnabled: fallback };
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAppIntegrationSettings(
  teacherUser: User,
  classroomEnabled: boolean
): Promise<AppIntegrationSettings> {
  writeCachedClassroomEnabled(classroomEnabled);
  if (
    !auth.currentUser ||
    auth.currentUser.uid !== teacherUser.uid ||
    !teacherUser.emailVerified ||
    !isValidFirestoreId(teacherUser.uid) ||
    integrationSettingsCloudBlocked
  ) {
    return { classroomEnabled };
  }

  const path = 'appSettings/integrations';
  const ref = doc(db, 'appSettings', 'integrations');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: 'integrations',
        classroomEnabled,
        updatedBy: teacherUser.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        classroomEnabled,
        updatedBy: teacherUser.uid,
        updatedAt: serverTimestamp(),
      });
    }
    return { classroomEnabled };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      integrationSettingsCloudBlocked = true;
      console.warn('App integration settings save fell back to local storage:', path);
      return { classroomEnabled };
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const GRAMMAR_STORAGE_PREFIX = 'flyers_class_grammar_v1_';

function sanitizeGrammarFormulas(formulas: GrammarFormulaCard[]): GrammarFormulaCard[] {
  const sanitized = formulas
    .slice(0, 5)
    .filter((f) => f && (f.label || f.pattern))
    .map((f): GrammarFormulaCard => {
      const form: GrammarFormulaCard['form'] =
        f.form === 'negative' || f.form === 'question' ? f.form : 'affirmative';
      return {
        form,
        label: clampString(f.label, 60) || 'Công thức',
        pattern: clampString(f.pattern, 240) || 'S + V',
        exampleEn: clampString(f.exampleEn, 240),
        exampleVi: clampString(f.exampleVi, 240),
      };
    });

  if (sanitized.length === 0) {
    return [
      {
        form: 'affirmative',
        label: 'Khẳng định (+)',
        pattern: 'S + V',
        exampleEn: 'They practice English every day.',
        exampleVi: 'Họ luyện tiếng Anh mỗi ngày.',
      },
    ];
  }
  return sanitized;
}

function sanitizeTransformRows(rows: GrammarTransformCell[]): GrammarTransformCell[] {
  return rows
    .slice(0, 12)
    .filter((r) => r && (r.subjectLabel || r.affirmative?.sentence))
    .map((r) => ({
      subjectLabel: clampString(r.subjectLabel, 80) || 'Chủ ngữ',
      subjectExample: clampString(r.subjectExample, 60),
      affirmative: {
        sentence: clampString(r.affirmative?.sentence, 240),
        highlight: clampString(r.affirmative?.highlight, 80),
        vi: clampString(r.affirmative?.vi, 240),
      },
      negative: {
        sentence: clampString(r.negative?.sentence, 240),
        highlight: clampString(r.negative?.highlight, 80),
        vi: clampString(r.negative?.vi, 240),
      },
      question: {
        sentence: clampString(r.question?.sentence, 240),
        highlight: clampString(r.question?.highlight, 80),
        vi: clampString(r.question?.vi, 240),
      },
    }));
}

function sanitizeSignalWords(words: GrammarSignalNote[]): GrammarSignalNote[] {
  return words
    .slice(0, 20)
    .filter((w) => w && w.word)
    .map((w) => ({
      word: clampString(w.word, 120),
      meaning: clampString(w.meaning, 160),
    }))
    .filter((w) => w.word.length > 0);
}

function sanitizeWatchOut(pairs: GrammarMistakePair[]): GrammarMistakePair[] {
  return pairs
    .slice(0, 15)
    .filter((p) => p && p.wrong && p.right)
    .map((p) => ({
      wrong: clampString(p.wrong, 240),
      right: clampString(p.right, 240),
      reason: clampString(p.reason, 320),
    }))
    .filter((p) => p.wrong.length > 0 && p.right.length > 0);
}

function sanitizeGrammarExercises(exercises: GrammarExercise[]): GrammarExercise[] {
  const sanitized = exercises
    .slice(0, 40)
    .filter((ex) => ex && ex.prompt && ex.correctAnswer)
    .map((ex, idx): GrammarExercise => {
      const type: GrammarExercise['type'] =
        ex.type === 'fill' || ex.type === 'order' ? ex.type : 'choice';
      const clean: GrammarExercise = {
        id: clampString(ex.id, 64) || `gram-q-${idx + 1}`,
        type,
        prompt: clampString(ex.prompt, 500),
        correctAnswer: clampString(ex.correctAnswer, 300),
        explanation: clampString(ex.explanation, 360) || 'Xem lại bảng công thức bên trên nhé.',
      };
      if (ex.hint) clean.hint = clampString(ex.hint, 200);
      if (type === 'choice' && Array.isArray(ex.options)) {
        const opts = ex.options.map((o) => clampString(o, 180)).filter(Boolean).slice(0, 6);
        if (opts.length > 0) clean.options = opts;
      }
      if (type === 'order' && Array.isArray(ex.words)) {
        const words = ex.words.map((w) => clampString(w, 80)).filter(Boolean).slice(0, 20);
        if (words.length > 0) clean.words = words;
      }
      if (Array.isArray(ex.acceptedAnswers)) {
        const accepted = ex.acceptedAnswers
          .map((a) => clampString(a, 180))
          .filter(Boolean)
          .slice(0, 8);
        if (accepted.length > 0) clean.acceptedAnswers = accepted;
      }
      return clean;
    })
    .filter((ex) => ex.prompt.length > 0 && ex.correctAnswer.length > 0);

  return sanitized;
}

export function readCachedClassGrammarTopics(
  classId: string,
  includeDrafts = true
): ClassGrammarTopic[] {
  if (!classId) return [];
  try {
    const raw = localStorage.getItem(`${GRAMMAR_STORAGE_PREFIX}${classId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as ClassGrammarTopic[]).filter(
      (item) => item && item.id && (includeDrafts || item.status === 'published')
    );
  } catch {
    return [];
  }
}

function writeCachedClassGrammarTopics(classId: string, topics: ClassGrammarTopic[]): void {
  if (!classId) return;
  try {
    localStorage.setItem(`${GRAMMAR_STORAGE_PREFIX}${classId}`, JSON.stringify(topics));
  } catch {
    // Ignore local storage errors
  }
}

function upsertCachedGrammarTopic(topic: ClassGrammarTopic): void {
  const existing = readCachedClassGrammarTopics(topic.classId, true);
  const idx = existing.findIndex((t) => t.id === topic.id);
  const next = [...existing];
  if (idx >= 0) {
    next[idx] = topic;
  } else {
    next.push(topic);
  }
  writeCachedClassGrammarTopics(topic.classId, next);
}

function removeCachedGrammarTopic(classId: string, topicId: string): void {
  const existing = readCachedClassGrammarTopics(classId, true);
  writeCachedClassGrammarTopics(
    classId,
    existing.filter((t) => t.id !== topicId)
  );
}

function parseGrammarTopicDoc(
  id: string,
  classId: string,
  data: Record<string, unknown>
): ClassGrammarTopic | null {
  if (!data.title || !data.viTitle || !Array.isArray(data.exercises)) return null;
  const exercises = sanitizeGrammarExercises(data.exercises as GrammarExercise[]);
  if (exercises.length === 0) return null;
  return {
    id: typeof data.id === 'string' ? data.id : id,
    classId: typeof data.classId === 'string' ? data.classId : classId,
    teacherId: typeof data.teacherId === 'string' ? data.teacherId : '',
    teacherName: typeof data.teacherName === 'string' ? data.teacherName : 'Giáo viên',
    sourceBuiltInId: typeof data.sourceBuiltInId === 'string' ? data.sourceBuiltInId : '',
    order: clampInt(data.order, 1, 100, 1),
    unitTag: typeof data.unitTag === 'string' ? data.unitTag : '',
    title: String(data.title),
    viTitle: String(data.viTitle),
    levelLabel: typeof data.levelLabel === 'string' ? data.levelLabel : 'Ngữ pháp Flyers',
    summary: typeof data.summary === 'string' ? data.summary : '',
    xpReward: clampInt(data.xpReward, 5, 200, 30),
    formulas: sanitizeGrammarFormulas(
      Array.isArray(data.formulas) ? (data.formulas as GrammarFormulaCard[]) : []
    ),
    transformerTitle:
      typeof data.transformerTitle === 'string'
        ? data.transformerTitle
        : 'Bảng biến hình mẫu câu',
    transformerHint: typeof data.transformerHint === 'string' ? data.transformerHint : '',
    transformerRows: sanitizeTransformRows(
      Array.isArray(data.transformerRows)
        ? (data.transformerRows as GrammarTransformCell[])
        : []
    ),
    signalWords: sanitizeSignalWords(
      Array.isArray(data.signalWords) ? (data.signalWords as GrammarSignalNote[]) : []
    ),
    watchOut: sanitizeWatchOut(
      Array.isArray(data.watchOut) ? (data.watchOut as GrammarMistakePair[]) : []
    ),
    exercises,
    status: data.status === 'draft' ? 'draft' : 'published',
    updatedAtMs:
      data.updatedAt instanceof Timestamp
        ? data.updatedAt.toMillis()
        : Date.now(),
  };
}

export async function loadClassGrammarTopics(
  classId: string,
  isTeacherRole: boolean
): Promise<{ topics: ClassGrammarTopic[]; fromLocalFallback: boolean }> {
  const cached = readCachedClassGrammarTopics(classId, isTeacherRole);
  if (!auth.currentUser || !isValidFirestoreId(classId)) {
    return { topics: cached, fromLocalFallback: false };
  }
  const path = `classes/${classId}/grammarTopics`;
  try {
    const q = isTeacherRole
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('status', '==', 'published'), limit(100));
    const snap = await getDocs(q);
    const cloudList = snap.docs
      .map((d) => parseGrammarTopicDoc(d.id, classId, d.data() as Record<string, unknown>))
      .filter((item): item is ClassGrammarTopic => item !== null);
    cloudList.sort((a, b) => a.order - b.order);
    if (isTeacherRole) {
      writeCachedClassGrammarTopics(classId, cloudList);
    }
    return { topics: cloudList, fromLocalFallback: false };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      return { topics: cached, fromLocalFallback: true };
    }
    throw error;
  }
}

export async function saveClassGrammarTopicToCloud(
  teacherUser: User,
  classId: string,
  payload: {
    id: string;
    sourceBuiltInId?: string;
    order: number;
    unitTag: string;
    title: string;
    viTitle: string;
    levelLabel: string;
    summary: string;
    xpReward: number;
    formulas: GrammarFormulaCard[];
    transformerTitle: string;
    transformerHint: string;
    transformerRows: GrammarTransformCell[];
    signalWords: GrammarSignalNote[];
    watchOut: GrammarMistakePair[];
    exercises: GrammarExercise[];
    status: GrammarTopicStatus;
  }
): Promise<{ topic: ClassGrammarTopic; savedLocallyOnly: boolean }> {
  if (!isValidFirestoreId(classId) || !isValidFirestoreId(payload.id)) {
    throw new Error('Mã lớp hoặc mã chủ điểm ngữ pháp không hợp lệ.');
  }

  const cleanExercises = sanitizeGrammarExercises(payload.exercises);
  if (cleanExercises.length === 0) {
    throw new Error('Cần ít nhất 1 bài tập hợp lệ (có câu hỏi và đáp án đúng).');
  }

  const cleanTeacherName = clampString(teacherUser.displayName || 'Giáo viên', 100) || 'Giáo viên';
  const cleanSourceId =
    payload.sourceBuiltInId && isValidFirestoreId(payload.sourceBuiltInId)
      ? payload.sourceBuiltInId
      : '';

  const localTopic: ClassGrammarTopic = {
    id: payload.id,
    classId,
    teacherId: teacherUser.uid,
    teacherName: cleanTeacherName,
    sourceBuiltInId: cleanSourceId,
    order: clampInt(payload.order, 1, 100, 1),
    unitTag: clampString(payload.unitTag, 80),
    title: clampString(payload.title, 140) || 'Grammar Topic',
    viTitle: clampString(payload.viTitle, 140) || 'Chủ điểm ngữ pháp',
    levelLabel: clampString(payload.levelLabel, 60) || 'Ngữ pháp Flyers',
    summary: clampString(payload.summary, 400),
    xpReward: clampInt(payload.xpReward, 5, 200, 30),
    formulas: sanitizeGrammarFormulas(payload.formulas),
    transformerTitle: clampString(payload.transformerTitle, 140) || 'Bảng biến hình mẫu câu',
    transformerHint: clampString(payload.transformerHint, 240),
    transformerRows: sanitizeTransformRows(payload.transformerRows),
    signalWords: sanitizeSignalWords(payload.signalWords),
    watchOut: sanitizeWatchOut(payload.watchOut),
    exercises: cleanExercises,
    status: payload.status === 'draft' ? 'draft' : 'published',
    updatedAtMs: Date.now(),
  };

  upsertCachedGrammarTopic(localTopic);

  if (
    !auth.currentUser ||
    auth.currentUser.uid !== teacherUser.uid ||
    !teacherUser.emailVerified
  ) {
    return { topic: localTopic, savedLocallyOnly: true };
  }

  const ref = doc(db, 'classes', classId, 'grammarTopics', payload.id);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: localTopic.id,
        classId: localTopic.classId,
        teacherId: localTopic.teacherId,
        teacherName: localTopic.teacherName,
        sourceBuiltInId: localTopic.sourceBuiltInId || '',
        order: localTopic.order,
        unitTag: localTopic.unitTag,
        title: localTopic.title,
        viTitle: localTopic.viTitle,
        levelLabel: localTopic.levelLabel,
        summary: localTopic.summary,
        xpReward: localTopic.xpReward,
        formulas: localTopic.formulas,
        transformerTitle: localTopic.transformerTitle,
        transformerHint: localTopic.transformerHint,
        transformerRows: localTopic.transformerRows,
        signalWords: localTopic.signalWords,
        watchOut: localTopic.watchOut,
        exercises: localTopic.exercises,
        status: localTopic.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        sourceBuiltInId: localTopic.sourceBuiltInId || '',
        order: localTopic.order,
        unitTag: localTopic.unitTag,
        title: localTopic.title,
        viTitle: localTopic.viTitle,
        levelLabel: localTopic.levelLabel,
        summary: localTopic.summary,
        xpReward: localTopic.xpReward,
        formulas: localTopic.formulas,
        transformerTitle: localTopic.transformerTitle,
        transformerHint: localTopic.transformerHint,
        transformerRows: localTopic.transformerRows,
        signalWords: localTopic.signalWords,
        watchOut: localTopic.watchOut,
        exercises: localTopic.exercises,
        status: localTopic.status,
        updatedAt: serverTimestamp(),
      });
    }
    return { topic: localTopic, savedLocallyOnly: false };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      return { topic: localTopic, savedLocallyOnly: true };
    }
    throw error;
  }
}

export async function deleteClassGrammarTopicFromCloud(
  classId: string,
  topicId: string
): Promise<{ deletedLocallyOnly: boolean }> {
  removeCachedGrammarTopic(classId, topicId);
  if (!auth.currentUser || !isValidFirestoreId(classId) || !isValidFirestoreId(topicId)) {
    return { deletedLocallyOnly: true };
  }
  try {
    await deleteDoc(doc(db, 'classes', classId, 'grammarTopics', topicId));
    return { deletedLocallyOnly: false };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      return { deletedLocallyOnly: true };
    }
    throw error;
  }
}

export async function seedBuiltInGrammarTopicsForClass(
  teacherUser: User,
  classId: string
): Promise<{ count: number; savedLocallyOnly: boolean }> {
  let savedLocallyOnly = false;
  for (const topic of FLYERS_GRAMMAR_TOPICS) {
    const res = await saveClassGrammarTopicToCloud(teacherUser, classId, {
      id: topic.id,
      sourceBuiltInId: topic.id,
      order: topic.order,
      unitTag: topic.unitTag,
      title: topic.title,
      viTitle: topic.viTitle,
      levelLabel: topic.levelLabel,
      summary: topic.summary,
      xpReward: topic.xpReward,
      formulas: topic.formulas,
      transformerTitle: topic.transformerTitle,
      transformerHint: topic.transformerHint,
      transformerRows: topic.transformerRows,
      signalWords: topic.signalWords,
      watchOut: topic.watchOut,
      exercises: topic.exercises,
      status: 'published',
    });
    if (res.savedLocallyOnly) {
      savedLocallyOnly = true;
    }
  }
  return { count: FLYERS_GRAMMAR_TOPICS.length, savedLocallyOnly };
}

export function buildGrammarWorksheetQuestions(topic: GrammarTopic): WorksheetQuestion[] {
  return topic.exercises
    .slice(0, 50)
    .filter((ex) => ex && ex.prompt && ex.correctAnswer)
    .map((ex, idx): WorksheetQuestion => {
      if (ex.type === 'choice' && ex.options && ex.options.length > 0) {
        return {
          id: `gws-${idx + 1}`,
          type: 'mcq',
          prompt: clampString(ex.prompt, 500),
          options: ex.options.map((o) => clampString(o, 200)).filter(Boolean).slice(0, 6),
          correctAnswer: clampString(ex.correctAnswer, 300),
          explanation: clampString(ex.explanation, 300),
          points: 2,
        };
      }
      if (ex.type === 'order') {
        const wordHint =
          ex.words && ex.words.length > 0
            ? `Sắp xếp các từ sau: ${ex.words.join(' / ')}`
            : ex.hint || 'Sắp xếp thành câu tiếng Anh hoàn chỉnh';
        return {
          id: `gws-${idx + 1}`,
          type: 'sentence',
          prompt: clampString(`${ex.prompt}\n(${wordHint})`, 500),
          correctAnswer: clampString(ex.correctAnswer, 300),
          hint: clampString(ex.hint || wordHint, 200),
          explanation: clampString(ex.explanation, 300),
          points: 2,
        };
      }
      return {
        id: `gws-${idx + 1}`,
        type: 'fill',
        prompt: clampString(ex.prompt, 500),
        correctAnswer: clampString(ex.correctAnswer, 300),
        hint: ex.hint ? clampString(ex.hint, 200) : undefined,
        explanation: clampString(ex.explanation, 300),
        points: 2,
      };
    });
}

export interface ClassLeaderboardEntry {
  classId: string;
  studentId: string;
  studentName: string;
  companionType: CompanionType;
  companionName: string;
  xp: number;
  level: number;
  streak: number;
  bestStreak: number;
  masteredWordsCount: number;
  updatedAt?: Timestamp;
}

const blockedLeaderboardClassIds = new Set<string>();

function parseLeaderboardEntryDoc(
  docId: string,
  classId: string,
  data: Record<string, unknown>
): ClassLeaderboardEntry | null {
  const studentId = typeof data.studentId === 'string' ? data.studentId : docId;
  if (!isValidFirestoreId(studentId)) return null;
  const streak = clampInt(data.streak, 0, 3650, 0);
  const bestStreak = Math.max(streak, clampInt(data.bestStreak, 0, 3650, streak));
  return {
    classId: typeof data.classId === 'string' ? data.classId : classId,
    studentId,
    studentName: clampString(data.studentName, 100) || 'Học sinh',
    companionType: normalizeCompanionType(data.companionType),
    companionName: clampString(data.companionName, 40) || 'Bubo',
    xp: clampInt(data.xp, 0, 1000000, 0),
    level: clampInt(data.level, 1, 50, 1),
    streak,
    bestStreak,
    masteredWordsCount: clampInt(data.masteredWordsCount, 0, 5000, 0),
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : undefined,
  };
}

export async function loadClassLeaderboard(classId: string): Promise<{
  entries: ClassLeaderboardEntry[];
  permissionDenied: boolean;
}> {
  if (!auth.currentUser || !isValidFirestoreId(classId)) {
    return { entries: [], permissionDenied: false };
  }
  if (blockedLeaderboardClassIds.has(classId)) {
    return { entries: [], permissionDenied: true };
  }

  const path = `classes/${classId}/leaderboard`;
  try {
    const q = query(collection(db, path), orderBy('xp', 'desc'), limit(50));
    const snap = await getDocs(q);
    const entries = snap.docs
      .map((d) => parseLeaderboardEntryDoc(d.id, classId, d.data() as Record<string, unknown>))
      .filter((entry): entry is ClassLeaderboardEntry => entry !== null);
    return { entries, permissionDenied: false };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      blockedLeaderboardClassIds.add(classId);
      console.warn('Class leaderboard read fell back cleanly (rules pending deploy):', path);
      return { entries: [], permissionDenied: true };
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function syncStudentClassLeaderboard(
  studentUser: User,
  classIds: string[],
  payload: {
    studentName: string;
    companionType: CompanionType;
    companionName: string;
    xp: number;
    level: number;
    streak: number;
    bestStreak: number;
    masteredWordsCount: number;
  }
): Promise<void> {
  if (
    !auth.currentUser ||
    auth.currentUser.uid !== studentUser.uid ||
    !studentUser.emailVerified ||
    !isValidFirestoreId(studentUser.uid)
  ) {
    return;
  }

  const validClassIds = Array.from(new Set(classIds.filter((id) => isValidFirestoreId(id)))).slice(
    0,
    12
  );
  if (validClassIds.length === 0) return;

  const cleanStudentName =
    clampString(payload.studentName || studentUser.displayName || 'Học sinh', 100) || 'Học sinh';
  const cleanCompanionType = normalizeCompanionType(payload.companionType);
  const cleanCompanionName = clampString(payload.companionName, 40) || 'Bubo';
  const cleanXp = clampInt(payload.xp, 0, 1000000, 0);
  const cleanLevel = clampInt(payload.level, 1, 50, 1);
  const cleanStreak = clampInt(payload.streak, 0, 3650, 0);
  const cleanBestStreak = Math.max(cleanStreak, clampInt(payload.bestStreak, 0, 3650, cleanStreak));
  const cleanMastered = clampInt(payload.masteredWordsCount, 0, 5000, 0);

  await Promise.all(
    validClassIds.map(async (classId) => {
      if (blockedLeaderboardClassIds.has(classId)) return;
      const docPath = `classes/${classId}/leaderboard/${studentUser.uid}`;
      const ref = doc(db, 'classes', classId, 'leaderboard', studentUser.uid);
      try {
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          await setDoc(ref, {
            classId,
            studentId: studentUser.uid,
            studentName: cleanStudentName,
            companionType: cleanCompanionType,
            companionName: cleanCompanionName,
            xp: cleanXp,
            level: cleanLevel,
            streak: cleanStreak,
            bestStreak: cleanBestStreak,
            masteredWordsCount: cleanMastered,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          return;
        }

        const existing = snap.data();
        const isUnchanged =
          existing.studentName === cleanStudentName &&
          existing.companionType === cleanCompanionType &&
          existing.companionName === cleanCompanionName &&
          existing.xp === cleanXp &&
          existing.level === cleanLevel &&
          existing.streak === cleanStreak &&
          existing.bestStreak === cleanBestStreak &&
          existing.masteredWordsCount === cleanMastered;
        if (isUnchanged) return;

        await updateDoc(ref, {
          studentName: cleanStudentName,
          companionType: cleanCompanionType,
          companionName: cleanCompanionName,
          xp: cleanXp,
          level: cleanLevel,
          streak: cleanStreak,
          bestStreak: cleanBestStreak,
          masteredWordsCount: cleanMastered,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (isPermissionDeniedError(error)) {
          blockedLeaderboardClassIds.add(classId);
          console.warn('Class leaderboard write skipped (rules pending deploy or non-member):', docPath);
          return;
        }
        handleFirestoreError(error, OperationType.WRITE, docPath);
      }
    })
  );
}




