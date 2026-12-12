import { clearAccessToken, getAccessToken } from '../firebase';

const CLASSROOM_API_BASE = 'https://classroom.googleapis.com/v1';

export type ClassroomCourseState =
  | 'ACTIVE'
  | 'ARCHIVED'
  | 'PROVISIONED'
  | 'DECLINED'
  | 'SUSPENDED';

export interface ClassroomCourse {
  id: string;
  name: string;
  section?: string;
  descriptionHeading?: string;
  description?: string;
  room?: string;
  ownerId: string;
  creationTime?: string;
  updateTime?: string;
  enrollmentCode?: string;
  courseState: ClassroomCourseState;
  alternateLink?: string;
}

export interface ClassroomLinkMaterial {
  link: {
    url: string;
    title?: string;
    thumbnailUrl?: string;
  };
}

export interface ClassroomDriveMaterial {
  driveFile: {
    driveFile: {
      id: string;
      title?: string;
      alternateLink?: string;
    };
  };
}

export interface ClassroomYouTubeMaterial {
  youtubeVideo: {
    id: string;
    title?: string;
    alternateLink?: string;
  };
}

export interface ClassroomFormMaterial {
  form: {
    formUrl: string;
    title?: string;
  };
}

export type ClassroomMaterial =
  | ClassroomLinkMaterial
  | ClassroomDriveMaterial
  | ClassroomYouTubeMaterial
  | ClassroomFormMaterial
  | Record<string, unknown>;

export interface ClassroomDate {
  year: number;
  month: number;
  day: number;
}

export interface ClassroomTimeOfDay {
  hours?: number;
  minutes?: number;
  seconds?: number;
}

export interface ClassroomCourseWork {
  courseId: string;
  id: string;
  title: string;
  description?: string;
  materials?: ClassroomMaterial[];
  state?: 'PUBLISHED' | 'DRAFT' | 'DELETED';
  alternateLink?: string;
  creationTime?: string;
  updateTime?: string;
  dueDate?: ClassroomDate;
  dueTime?: ClassroomTimeOfDay;
  maxPoints?: number;
  workType?: 'ASSIGNMENT' | 'SHORT_ANSWER_QUESTION' | 'MULTIPLE_CHOICE_QUESTION';
  topicId?: string;
}

export interface ClassroomAnnouncement {
  courseId: string;
  id: string;
  text: string;
  materials?: ClassroomMaterial[];
  state?: 'PUBLISHED' | 'DRAFT' | 'DELETED';
  alternateLink?: string;
  creationTime?: string;
  updateTime?: string;
  creatorUserId?: string;
}

export interface ClassroomCourseWorkMaterial {
  courseId: string;
  id: string;
  title: string;
  description?: string;
  materials?: ClassroomMaterial[];
  state?: 'PUBLISHED' | 'DRAFT' | 'DELETED';
  alternateLink?: string;
  creationTime?: string;
  updateTime?: string;
  topicId?: string;
}

export interface ClassroomTopic {
  courseId: string;
  topicId: string;
  name: string;
  updateTime?: string;
}

export interface ClassroomUserProfile {
  id: string;
  name?: {
    givenName?: string;
    familyName?: string;
    fullName?: string;
  };
  emailAddress?: string;
  photoUrl?: string;
}

export interface ClassroomStudent {
  courseId: string;
  userId: string;
  profile: ClassroomUserProfile;
}

export interface ClassroomTeacher {
  courseId: string;
  userId: string;
  profile: ClassroomUserProfile;
}

export interface ClassroomSubmission {
  courseId: string;
  courseWorkId: string;
  id: string;
  userId: string;
  creationTime?: string;
  updateTime?: string;
  state: 'NEW' | 'CREATED' | 'TURNED_IN' | 'RETURNED' | 'RECLAIMED_BY_STUDENT';
  late?: boolean;
  draftGrade?: number;
  assignedGrade?: number;
  alternateLink?: string;
}

export interface ClassroomGuardian {
  studentId: string;
  guardianId: string;
  guardianProfile?: {
    id?: string;
    name?: {
      givenName?: string;
      familyName?: string;
      fullName?: string;
    };
    emailAddress?: string;
  };
  invitedEmailAddress?: string;
}

export interface GuardianLookupResult {
  guardians: ClassroomGuardian[];
  unavailableReason?: string;
}

export class ClassroomApiError extends Error {
  status: number;
  requiresReauth: boolean;

  constructor(message: string, status: number, requiresReauth = false) {
    super(message);
    this.name = 'ClassroomApiError';
    this.status = status;
    this.requiresReauth = requiresReauth;
  }
}

async function classroomRequest<T>(
  path: string,
  options: RequestInit = {},
  tokenOverride?: string | null
): Promise<T> {
  const token = tokenOverride ?? (await getAccessToken());
  if (!token) {
    throw new ClassroomApiError(
      'Phiên kết nối Google Classroom chưa được cấp quyền hoặc đã hết hạn. Vui lòng đăng nhập Google để tiếp tục.',
      401,
      true
    );
  }

  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${CLASSROOM_API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    clearAccessToken();
    throw new ClassroomApiError(
      'Phiên truy cập Google Classroom đã hết hạn. Vui lòng đăng nhập lại bằng Google.',
      401,
      true
    );
  }

  if (!res.ok) {
    let apiMessage = `Google Classroom API lỗi (${res.status})`;
    try {
      const errBody = (await res.json()) as {
        error?: { message?: string; status?: string };
      };
      if (errBody?.error?.message) {
        apiMessage = errBody.error.message;
      }
    } catch {
      // ignore non-json error bodies
    }

    if (res.status === 403) {
      throw new ClassroomApiError(
        `Không đủ quyền thực hiện thao tác này trên Google Classroom (${apiMessage}).`,
        403,
        false
      );
    }
    throw new ClassroomApiError(apiMessage, res.status, false);
  }

  if (res.status === 204) {
    return {} as T;
  }

  const text = await res.text();
  if (!text) {
    return {} as T;
  }
  return JSON.parse(text) as T;
}

export async function listClassroomCourses(
  options: {
    teacherId?: string;
    studentId?: string;
    courseStates?: ClassroomCourseState[];
    pageSize?: number;
  } = {},
  tokenOverride?: string | null
): Promise<ClassroomCourse[]> {
  const params = new URLSearchParams();
  params.set('pageSize', String(options.pageSize ?? 30));
  if (options.teacherId) params.set('teacherId', options.teacherId);
  if (options.studentId) params.set('studentId', options.studentId);
  if (options.courseStates && options.courseStates.length > 0) {
    for (const state of options.courseStates) {
      params.append('courseStates', state);
    }
  }
  const data = await classroomRequest<{ courses?: ClassroomCourse[] }>(
    `/courses?${params.toString()}`,
    { method: 'GET' },
    tokenOverride
  );
  return data.courses || [];
}

export async function createClassroomCourse(payload: {
  name: string;
  section?: string;
  descriptionHeading?: string;
  description?: string;
  room?: string;
}): Promise<ClassroomCourse> {
  return classroomRequest<ClassroomCourse>('/courses', {
    method: 'POST',
    body: JSON.stringify({
      name: payload.name.trim(),
      section: payload.section?.trim() || undefined,
      descriptionHeading: payload.descriptionHeading?.trim() || undefined,
      description: payload.description?.trim() || undefined,
      room: payload.room?.trim() || undefined,
      ownerId: 'me',
      courseState: 'ACTIVE',
    }),
  });
}

export async function updateClassroomCourseState(
  courseId: string,
  courseState: 'ACTIVE' | 'ARCHIVED'
): Promise<ClassroomCourse> {
  return classroomRequest<ClassroomCourse>(
    `/courses/${encodeURIComponent(courseId)}?updateMask=courseState`,
    {
      method: 'PATCH',
      body: JSON.stringify({ courseState }),
    }
  );
}

export async function deleteClassroomCourse(courseId: string): Promise<void> {
  await classroomRequest<Record<string, never>>(`/courses/${encodeURIComponent(courseId)}`, {
    method: 'DELETE',
  });
}

export async function listCourseTopics(courseId: string): Promise<ClassroomTopic[]> {
  const data = await classroomRequest<{ topic?: ClassroomTopic[] }>(
    `/courses/${encodeURIComponent(courseId)}/topics?pageSize=50`
  );
  return data.topic || [];
}

export async function createCourseTopic(
  courseId: string,
  name: string
): Promise<ClassroomTopic> {
  return classroomRequest<ClassroomTopic>(
    `/courses/${encodeURIComponent(courseId)}/topics`,
    {
      method: 'POST',
      body: JSON.stringify({ name: name.trim() }),
    }
  );
}

export async function ensureCourseTopic(
  courseId: string,
  name: string,
  existingTopics?: ClassroomTopic[]
): Promise<{ topic: ClassroomTopic; created: boolean }> {
  const cleanName = name.trim();
  const list = existingTopics ?? (await listCourseTopics(courseId));
  const found = list.find(
    (t) => t.name.trim().toLowerCase() === cleanName.toLowerCase()
  );
  if (found) {
    return { topic: found, created: false };
  }
  const created = await createCourseTopic(courseId, cleanName);
  return { topic: created, created: true };
}

export async function deleteCourseTopic(courseId: string, topicId: string): Promise<void> {
  await classroomRequest<Record<string, never>>(
    `/courses/${encodeURIComponent(courseId)}/topics/${encodeURIComponent(topicId)}`,
    { method: 'DELETE' }
  );
}

export async function listCourseAnnouncements(
  courseId: string
): Promise<ClassroomAnnouncement[]> {
  const data = await classroomRequest<{ announcements?: ClassroomAnnouncement[] }>(
    `/courses/${encodeURIComponent(courseId)}/announcements?pageSize=25`
  );
  return data.announcements || [];
}

export async function createCourseAnnouncement(
  courseId: string,
  payload: { text: string; linkUrl?: string }
): Promise<ClassroomAnnouncement> {
  const materials: ClassroomMaterial[] | undefined = payload.linkUrl?.trim()
    ? [{ link: { url: payload.linkUrl.trim() } }]
    : undefined;
  return classroomRequest<ClassroomAnnouncement>(
    `/courses/${encodeURIComponent(courseId)}/announcements`,
    {
      method: 'POST',
      body: JSON.stringify({
        text: payload.text.trim(),
        materials,
        state: 'PUBLISHED',
      }),
    }
  );
}

export async function deleteCourseAnnouncement(
  courseId: string,
  announcementId: string
): Promise<void> {
  await classroomRequest<Record<string, never>>(
    `/courses/${encodeURIComponent(courseId)}/announcements/${encodeURIComponent(announcementId)}`,
    { method: 'DELETE' }
  );
}

export async function listCourseWork(
  courseId: string,
  tokenOverride?: string | null
): Promise<ClassroomCourseWork[]> {
  const data = await classroomRequest<{ courseWork?: ClassroomCourseWork[] }>(
    `/courses/${encodeURIComponent(courseId)}/courseWork?pageSize=30`,
    { method: 'GET' },
    tokenOverride
  );
  return data.courseWork || [];
}

export async function createCourseWork(
  courseId: string,
  payload: {
    title: string;
    description?: string;
    linkUrl?: string;
    maxPoints?: number;
    dueDateIso?: string;
    topicId?: string;
  }
): Promise<ClassroomCourseWork> {
  const body: Record<string, unknown> = {
    title: payload.title.trim(),
    description: payload.description?.trim() || undefined,
    workType: 'ASSIGNMENT',
    state: 'PUBLISHED',
  };

  if (payload.linkUrl?.trim()) {
    body.materials = [{ link: { url: payload.linkUrl.trim() } }];
  }

  if (typeof payload.maxPoints === 'number' && !Number.isNaN(payload.maxPoints) && payload.maxPoints >= 0) {
    body.maxPoints = payload.maxPoints;
  }

  if (payload.topicId) {
    body.topicId = payload.topicId;
  }

  if (payload.dueDateIso && /^\d{4}-\d{2}-\d{2}$/.test(payload.dueDateIso)) {
    const [year, month, day] = payload.dueDateIso.split('-').map(Number);
    body.dueDate = { year, month, day };
    body.dueTime = { hours: 23, minutes: 59 };
  }

  return classroomRequest<ClassroomCourseWork>(
    `/courses/${encodeURIComponent(courseId)}/courseWork`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
}

export async function deleteCourseWork(
  courseId: string,
  courseWorkId: string
): Promise<void> {
  await classroomRequest<Record<string, never>>(
    `/courses/${encodeURIComponent(courseId)}/courseWork/${encodeURIComponent(courseWorkId)}`,
    { method: 'DELETE' }
  );
}

export async function listCourseWorkMaterials(
  courseId: string
): Promise<ClassroomCourseWorkMaterial[]> {
  const data = await classroomRequest<{ courseWorkMaterial?: ClassroomCourseWorkMaterial[] }>(
    `/courses/${encodeURIComponent(courseId)}/courseWorkMaterials?pageSize=30`
  );
  return data.courseWorkMaterial || [];
}

export async function createCourseWorkMaterial(
  courseId: string,
  payload: {
    title: string;
    description?: string;
    linkUrl?: string;
    topicId?: string;
  }
): Promise<ClassroomCourseWorkMaterial> {
  const body: Record<string, unknown> = {
    title: payload.title.trim(),
    description: payload.description?.trim() || undefined,
    state: 'PUBLISHED',
  };
  if (payload.linkUrl?.trim()) {
    body.materials = [{ link: { url: payload.linkUrl.trim() } }];
  }
  if (payload.topicId) {
    body.topicId = payload.topicId;
  }
  return classroomRequest<ClassroomCourseWorkMaterial>(
    `/courses/${encodeURIComponent(courseId)}/courseWorkMaterials`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
}

export async function deleteCourseWorkMaterial(
  courseId: string,
  materialId: string
): Promise<void> {
  await classroomRequest<Record<string, never>>(
    `/courses/${encodeURIComponent(courseId)}/courseWorkMaterials/${encodeURIComponent(materialId)}`,
    { method: 'DELETE' }
  );
}

export async function listCourseStudents(courseId: string): Promise<ClassroomStudent[]> {
  const data = await classroomRequest<{ students?: ClassroomStudent[] }>(
    `/courses/${encodeURIComponent(courseId)}/students?pageSize=50`
  );
  return data.students || [];
}

export async function listCourseTeachers(courseId: string): Promise<ClassroomTeacher[]> {
  const data = await classroomRequest<{ teachers?: ClassroomTeacher[] }>(
    `/courses/${encodeURIComponent(courseId)}/teachers?pageSize=20`
  );
  return data.teachers || [];
}

export async function removeCourseStudent(
  courseId: string,
  userId: string
): Promise<void> {
  await classroomRequest<Record<string, never>>(
    `/courses/${encodeURIComponent(courseId)}/students/${encodeURIComponent(userId)}`,
    { method: 'DELETE' }
  );
}

export async function listStudentSubmissions(
  courseId: string,
  courseWorkId: string,
  userId?: string,
  tokenOverride?: string | null
): Promise<ClassroomSubmission[]> {
  const params = new URLSearchParams({ pageSize: '50' });
  if (userId) {
    params.set('userId', userId);
  }
  const data = await classroomRequest<{ studentSubmissions?: ClassroomSubmission[] }>(
    `/courses/${encodeURIComponent(courseId)}/courseWork/${encodeURIComponent(
      courseWorkId
    )}/studentSubmissions?${params.toString()}`,
    { method: 'GET' },
    tokenOverride
  );
  return data.studentSubmissions || [];
}

export async function gradeStudentSubmission(
  courseId: string,
  courseWorkId: string,
  submissionId: string,
  grade: number
): Promise<ClassroomSubmission> {
  return classroomRequest<ClassroomSubmission>(
    `/courses/${encodeURIComponent(courseId)}/courseWork/${encodeURIComponent(
      courseWorkId
    )}/studentSubmissions/${encodeURIComponent(
      submissionId
    )}?updateMask=assignedGrade,draftGrade`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        assignedGrade: grade,
        draftGrade: grade,
      }),
    }
  );
}

export function formatClassroomDate(date?: ClassroomDate): string {
  if (!date) return '';
  const dd = String(date.day).padStart(2, '0');
  const mm = String(date.month).padStart(2, '0');
  return `${dd}/${mm}/${date.year}`;
}

export function formatIsoDateTime(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function extractMaterialLinks(
  materials?: ClassroomMaterial[]
): Array<{ url: string; title: string }> {
  if (!materials || !Array.isArray(materials)) return [];
  const results: Array<{ url: string; title: string }> = [];
  for (const m of materials) {
    if (!m || typeof m !== 'object') continue;
    if ('link' in m && m.link && typeof m.link === 'object' && 'url' in m.link) {
      const linkObj = m.link as { url?: string; title?: string };
      if (linkObj.url) {
        results.push({ url: linkObj.url, title: linkObj.title || linkObj.url });
      }
    } else if (
      'driveFile' in m &&
      m.driveFile &&
      typeof m.driveFile === 'object' &&
      'driveFile' in m.driveFile
    ) {
      const df = (m.driveFile as { driveFile?: { alternateLink?: string; title?: string } })
        .driveFile;
      if (df?.alternateLink) {
        results.push({ url: df.alternateLink, title: df.title || 'Google Drive' });
      }
    } else if ('youtubeVideo' in m && m.youtubeVideo && typeof m.youtubeVideo === 'object') {
      const yt = m.youtubeVideo as { alternateLink?: string; title?: string };
      if (yt.alternateLink) {
        results.push({ url: yt.alternateLink, title: yt.title || 'YouTube' });
      }
    } else if ('form' in m && m.form && typeof m.form === 'object') {
      const fm = m.form as { formUrl?: string; title?: string };
      if (fm.formUrl) {
        results.push({ url: fm.formUrl, title: fm.title || 'Google Form' });
      }
    }
  }
  return results;
}

export async function listStudentGuardians(studentId: string): Promise<GuardianLookupResult> {
  try {
    const data = await classroomRequest<{ guardians?: ClassroomGuardian[] }>(
      `/userProfiles/${encodeURIComponent(studentId)}/guardians?pageSize=20`
    );
    return {
      guardians: data.guardians || [],
    };
  } catch (err) {
    if (err instanceof ClassroomApiError) {
      if (err.requiresReauth) {
        throw err;
      }
      if (err.status === 400 || err.status === 403 || err.status === 404) {
        return {
          guardians: [],
          unavailableReason:
            'Tính năng Phụ huynh (Guardian) chỉ khả dụng với tài khoản Google Workspace for Education được quản trị viên bật.',
        };
      }
    }
    throw err;
  }
}

export function normalizeVietnameseMatchKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isEquivalentAppHost(hostA: string, hostB: string): boolean {
  if (hostA === hostB) return true;
  const stripPreviewPrefix = (h: string) =>
    h.startsWith('ais-dev-')
      ? h.slice('ais-dev-'.length)
      : h.startsWith('ais-pre-')
      ? h.slice('ais-pre-'.length)
      : h;
  return stripPreviewPrefix(hostA) === stripPreviewPrefix(hostB);
}

export function parseInternalAppLink(rawUrl: string): {
  relativeUrl: string;
  assignmentId?: string;
  worksheetId?: string;
  lessonId?: string;
  classId?: string;
  deckId?: string;
  kindLabel: string;
} | null {
  try {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://localhost';
    const parsed = new URL(rawUrl, base);
    if (
      typeof window !== 'undefined' &&
      !isEquivalentAppHost(parsed.host, window.location.host)
    ) {
      return null;
    }
    const params = parsed.searchParams;
    const assignmentId = params.get('assignment') || undefined;
    const worksheetId = params.get('worksheet') || undefined;
    const lessonId = params.get('lesson') || undefined;
    const classId = params.get('class') || undefined;
    const deckId = params.get('deck') || undefined;
    const page = params.get('page') || undefined;

    if (!assignmentId && !worksheetId && !lessonId && !deckId && page !== 'review') {
      return null;
    }

    let kindLabel = 'Mở trong app';
    if (worksheetId) kindLabel = 'Làm Worksheet ngay';
    else if (assignmentId) kindLabel = 'Luyện từ vựng ngay';
    else if (lessonId) kindLabel = 'Đọc bài học ngay';
    else if (deckId) kindLabel = 'Ôn bộ từ ngay';
    else if (page === 'review') kindLabel = 'Mở bộ ôn Part 1–2';

    return {
      relativeUrl: `${parsed.pathname}${parsed.search}`,
      assignmentId,
      worksheetId,
      lessonId,
      classId,
      deckId,
      kindLabel,
    };
  } catch {
    return null;
  }
}

export interface StudentClassroomTodoItem {
  courseId: string;
  courseName: string;
  courseWorkId: string;
  title: string;
  dueDateLabel: string;
  dueDateSort: number;
  maxPoints?: number;
  submissionState?: ClassroomSubmission['state'];
  assignedGrade?: number;
  alternateLink?: string;
  internalUrl?: string;
  internalKindLabel?: string;
  externalUrl?: string;
  matchedClassId?: string;
  matchedWorksheetId?: string;
  matchedAssignmentId?: string;
  matchedLessonId?: string;
}

export function getCourseWorkDueSortValue(cw: ClassroomCourseWork): number {
  if (!cw.dueDate) return Number.MAX_SAFE_INTEGER;
  return cw.dueDate.year * 10000 + cw.dueDate.month * 100 + cw.dueDate.day;
}

