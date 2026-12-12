import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  Copy,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { copyToClipboard } from '../utils/clipboard';
import { buildJoinClassUrl } from '../utils/deckCodec';
import { sanitizeClassroomCopy } from '../utils/companion';
import {
  ClassMembership,
  Classroom,
  addOrUpdateStudentMembership,
  deleteClassroomFromCloud,
  generateClassJoinCode,
  loadClassMemberships,
  normalizeJoinCode,
  removeStudentMembership,
  saveClassroomToCloud,
} from '../utils/firestoreSync';

interface TeacherClassesPanelProps {
  user: User;
  classes: Classroom[];
  selectedClassId: string;
  onSelectClass: (classId: string) => void;
  onRefreshClasses: () => Promise<void>;
  onJumpToTab: (tab: 'lessons' | 'worksheets' | 'assignments' | 'classroom') => void;
  classroomEnabled?: boolean;
}

function makeClassSlug(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 18);
  return `cls-${base || 'lop'}-${Date.now().toString(36).slice(-4)}`;
}

export function TeacherClassesPanel({
  user,
  classes,
  selectedClassId,
  onSelectClass,
  onRefreshClasses,
  onJumpToTab,
  classroomEnabled = false,
}: TeacherClassesPanelProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingClass, setEditingClass] = useState<Classroom | null>(null);
  const [name, setName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('Cambridge Flyers · Prepare 3');
  const [description, setDescription] = useState('');
  const [joinCode, setJoinCode] = useState(() => generateClassJoinCode('FLY'));
  const [status, setStatus] = useState<'active' | 'archived'>('active');
  const [savingClass, setSavingClass] = useState(false);
  const [classError, setClassError] = useState('');

  const [students, setStudents] = useState<ClassMembership[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);

  const [studentUid, setStudentUid] = useState('');
  const [studentName, setStudentName] = useState('');
  const [studentNickname, setStudentNickname] = useState('');
  const [editingStudent, setEditingStudent] = useState<ClassMembership | null>(null);
  const [studentBusy, setStudentBusy] = useState(false);
  const [studentFeedback, setStudentFeedback] = useState<string | null>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const selectedClass = classes.find((c) => c.id === selectedClassId) || classes[0] || null;

  const refreshStudents = async (classId: string) => {
    setStudentsLoading(true);
    try {
      const list = await loadClassMemberships(classId);
      setStudents(list);
    } catch (err) {
      console.error(err);
      setStudents([]);
    } finally {
      setStudentsLoading(false);
    }
  };

  useEffect(() => {
    if (selectedClass) {
      void refreshStudents(selectedClass.id);
    } else {
      setStudents([]);
    }
  }, [selectedClass?.id]);

  const copyText = async (text: string, key: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    }
  };

  const openNewClassForm = () => {
    setEditingClass(null);
    setName('');
    setGradeLevel('Cambridge Flyers · Prepare 3');
    setDescription('');
    setJoinCode(generateClassJoinCode('FLY'));
    setStatus('active');
    setClassError('');
    setShowForm(true);
  };

  const openEditClassForm = (cls: Classroom) => {
    setEditingClass(cls);
    setName(cls.name);
    setGradeLevel(cls.gradeLevel);
    setDescription(cls.description);
    setJoinCode(cls.joinCode);
    setStatus(cls.status);
    setClassError('');
    setShowForm(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setClassError('Vui lòng nhập tên lớp học.');
      return;
    }

    const classId = editingClass ? editingClass.id : makeClassSlug(cleanName);
    setSavingClass(true);
    setClassError('');
    try {
      await saveClassroomToCloud(user, {
        id: classId,
        name: cleanName,
        gradeLevel: gradeLevel.trim(),
        description: description.trim(),
        joinCode: normalizeJoinCode(joinCode) || generateClassJoinCode('FLY'),
        status,
        previousJoinCode: editingClass?.joinCode,
      });
      await onRefreshClasses();
      onSelectClass(classId);
      setShowForm(false);
    } catch (err) {
      setClassError(
        err instanceof Error ? err.message : 'Không thể lưu lớp học. Vui lòng thử lại.'
      );
    } finally {
      setSavingClass(false);
    }
  };

  const handleDeleteClass = async (cls: Classroom) => {
    setSavingClass(true);
    try {
      await deleteClassroomFromCloud(cls);
      await onRefreshClasses();
    } catch (err) {
      console.error(err);
    } finally {
      setSavingClass(false);
    }
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClass) return;
    if (!studentUid.trim() || !studentName.trim()) {
      setStudentFeedback('Vui lòng nhập đủ UID và tên học sinh.');
      return;
    }

    setStudentBusy(true);
    setStudentFeedback(null);
    try {
      await addOrUpdateStudentMembership(
        selectedClass,
        studentUid.trim(),
        studentName.trim(),
        studentNickname.trim(),
        editingStudent ? editingStudent.status : 'active'
      );
      setStudentUid('');
      setStudentName('');
      setStudentNickname('');
      setEditingStudent(null);
      await refreshStudents(selectedClass.id);
      setStudentFeedback('Đã lưu thông tin học sinh vào lớp.');
    } catch (err) {
      setStudentFeedback(
        err instanceof Error ? err.message : 'Không thể thêm học sinh. Vui lòng kiểm tra lại UID.'
      );
    } finally {
      setStudentBusy(false);
    }
  };

  const handleToggleStudentStatus = async (member: ClassMembership) => {
    if (!selectedClass) return;
    setStudentBusy(true);
    try {
      await addOrUpdateStudentMembership(
        selectedClass,
        member.studentId,
        member.studentName,
        member.nickname,
        member.status === 'active' ? 'paused' : 'active'
      );
      await refreshStudents(selectedClass.id);
    } catch (err) {
      console.error(err);
    } finally {
      setStudentBusy(false);
    }
  };

  const handleRemoveStudent = async (member: ClassMembership) => {
    if (!selectedClass) return;
    setStudentBusy(true);
    try {
      await removeStudentMembership(member.id);
      await refreshStudents(selectedClass.id);
    } catch (err) {
      console.error(err);
    } finally {
      setStudentBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Quản lý lớp học</h1>
            <p className="mt-1 text-sm text-slate-600">
              Mỗi lớp học có mã tham gia riêng, danh sách học sinh, nội dung bài học, worksheet và bài tập riêng. Học sinh chỉ xem được bài của lớp mình.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewClassForm}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo lớp mới</span>
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={handleSaveClass}
            className="mt-6 pt-6 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            <div>
              <label htmlFor="cls-name" className="block text-xs font-medium text-slate-700">
                Tên lớp học
              </label>
              <input
                id="cls-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ví dụ: Lớp Flyers Tối Thứ 3-5"
                className="mt-1 w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#1769AA] outline-none"
              />
            </div>

            <div>
              <label htmlFor="cls-grade" className="block text-xs font-medium text-slate-700">
                Trình độ / Lịch học
              </label>
              <input
                id="cls-grade"
                type="text"
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                placeholder="Ví dụ: Prepare 3 · 18:30 Thứ 3 & 5"
                className="mt-1 w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#1769AA] outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cls-desc" className="block text-xs font-medium text-slate-700">
                Ghi chú lớp học (tùy chọn)
              </label>
              <input
                id="cls-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ví dụ: Lớp luyện thi Cambridge Flyers học kỳ 2"
                className="mt-1 w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#1769AA] outline-none"
              />
            </div>

            <div>
              <label htmlFor="cls-code" className="block text-xs font-medium text-slate-700">
                Mã tham gia lớp (4–20 ký tự chữ hoa/số)
              </label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  id="cls-code"
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(normalizeJoinCode(e.target.value))}
                  placeholder="FLY-3A26"
                  className="w-full px-3.5 py-2 text-sm font-mono uppercase bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#1769AA] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setJoinCode(generateClassJoinCode('FLY'))}
                  title="Tạo mã ngẫu nhiên"
                  className="p-2 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors shrink-0"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="cls-status" className="block text-xs font-medium text-slate-700">
                Trạng thái lớp
              </label>
              <select
                id="cls-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as 'active' | 'archived')}
                className="mt-1 w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#1769AA] outline-none"
              >
                <option value="active">Đang hoạt động</option>
                <option value="archived">Tạm lưu trữ</option>
              </select>
            </div>

            {classError && (
              <p role="alert" className="sm:col-span-2 text-xs font-medium text-rose-600">
                {classError}
              </p>
            )}

            <div className="sm:col-span-2 flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingClass}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-lg transition-colors disabled:opacity-60"
              >
                {savingClass ? 'Đang lưu...' : editingClass ? 'Cập nhật lớp' : 'Lưu lớp học'}
              </button>
            </div>
          </form>
        )}

        {classes.length === 0 ? (
          <div className="mt-6 border border-dashed border-slate-200 rounded-xl p-8 text-center">
            <Users className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="mt-2 text-sm font-semibold text-slate-900">
              Chưa có lớp học nào
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Cô giáo hãy tạo lớp học đầu tiên để bắt đầu quản lý học sinh, soạn bài học và giao worksheet cho từng lớp.
            </p>
            <button
              type="button"
              onClick={openNewClassForm}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" />
              Tạo lớp đầu tiên
            </button>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {classes.map((cls) => {
              const isSelected = selectedClass?.id === cls.id;
              return (
                <article
                  key={cls.id}
                  className={`rounded-xl p-5 border transition-colors flex flex-col justify-between ${
                    isSelected
                      ? 'bg-[#1769AA]/[0.03] border-[#1769AA]'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-medium text-slate-500">
                        {cls.gradeLevel || 'Cambridge Flyers'} ·{' '}
                        <span className={cls.status === 'active' ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                          {cls.status === 'active' ? 'Đang mở' : 'Lưu trữ'}
                        </span>
                      </p>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditClassForm(cls)}
                          title="Chỉnh sửa lớp"
                          className="p-1 text-slate-500 hover:text-slate-900 rounded"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteClass(cls)}
                          title="Xóa lớp"
                          className="p-1 text-slate-500 hover:text-rose-600 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <h2 className="mt-1.5 text-base font-bold text-slate-900">{cls.name}</h2>
                    {cls.description && (
                      <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                        {sanitizeClassroomCopy(cls.description, classroomEnabled)}
                      </p>
                    )}
                    <p className="mt-2.5 text-xs text-slate-500">
                      Mã tham gia:{' '}
                      <span className="font-mono font-semibold text-slate-900">{cls.joinCode}</span>
                    </p>
                    {classroomEnabled && cls.classroomCourseId && (
                      <p className="mt-1 text-[11px] font-semibold text-[#1769AA] truncate">
                        Classroom: {cls.classroomCourseName || cls.classroomCourseId}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectClass(cls.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                        isSelected
                          ? 'bg-[#1769AA] text-white'
                          : 'bg-[#1769AA]/10 text-[#1769AA] hover:bg-[#1769AA]/15'
                      }`}
                    >
                      {isSelected ? 'Đang quản lý lớp này' : 'Chọn lớp & Học sinh'}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText(buildJoinClassUrl(cls.joinCode, true), `inv-${cls.id}`)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                    >
                      {copiedKey === `inv-${cls.id}` ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Đã chép
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Link mời
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {selectedClass && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100">
            <div>
              <p className="text-xs font-semibold text-[#1769AA]">
                Lớp đang chọn · Mã vào lớp: <span className="font-mono">{selectedClass.joinCode}</span>
              </p>
              <h2 className="mt-1 text-lg font-bold text-slate-900">
                Danh sách học sinh — {selectedClass.name}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Gửi link mời hoặc mã lớp để học sinh tự vào lớp khi đăng nhập Google, hoặc cô giáo thêm thủ công bằng UID.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onJumpToTab('lessons')}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                Soạn bài học lớp này
              </button>
              <button
                type="button"
                onClick={() => onJumpToTab('worksheets')}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                Soạn Worksheet lớp này
              </button>
              <button
                type="button"
                onClick={() => onJumpToTab('assignments')}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-lg transition-colors whitespace-nowrap"
              >
                Giao bài từ vựng lớp này
              </button>
              {classroomEnabled && (
                <button
                  type="button"
                  onClick={() => onJumpToTab('classroom')}
                  className="px-3 py-1.5 text-xs font-semibold text-[#1769AA] bg-[#1769AA]/10 hover:bg-[#1769AA]/15 rounded-lg transition-colors whitespace-nowrap"
                >
                  {selectedClass.classroomCourseId ? 'Đồng bộ Classroom' : 'Liên kết Classroom'}
                </button>
              )}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600 min-w-0">
              <span className="font-semibold text-slate-900">Link mời học sinh vào lớp:</span>{' '}
              <span className="font-mono break-all text-slate-700">
                {buildJoinClassUrl(selectedClass.joinCode, true)}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => copyText(selectedClass.joinCode, `code-${selectedClass.id}`)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
              >
                {copiedKey === `code-${selectedClass.id}` ? 'Đã chép mã' : 'Chép mã lớp'}
              </button>
              <button
                type="button"
                onClick={() =>
                  copyText(buildJoinClassUrl(selectedClass.joinCode, true), `link-${selectedClass.id}`)
                }
                className="px-3 py-1.5 text-xs font-semibold text-[#1769AA] bg-[#1769AA]/10 hover:bg-[#1769AA]/15 rounded-md transition-colors whitespace-nowrap"
              >
                {copiedKey === `link-${selectedClass.id}` ? 'Đã chép link' : 'Chép link mời'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Học sinh trong lớp ({students.length})
                </h3>
                <button
                  type="button"
                  onClick={() => void refreshStudents(selectedClass.id)}
                  className="text-xs font-medium text-[#1769AA] hover:underline"
                >
                  Làm mới
                </button>
              </div>

              {studentsLoading ? (
                <p className="text-xs text-slate-500 py-4">Đang tải danh sách học sinh...</p>
              ) : students.length === 0 ? (
                <div className="border border-dashed border-slate-200 rounded-lg p-6 text-center text-xs text-slate-500">
                  Chưa có học sinh nào trong lớp này. Hãy gửi mã <span className="font-mono font-semibold text-slate-800">{selectedClass.joinCode}</span> cho học sinh hoặc thêm học sinh ở khung bên cạnh.
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 px-3.5">Học sinh</th>
                        <th className="py-2.5 px-3.5">Ghi chú / SBD</th>
                        <th className="py-2.5 px-3.5">Trạng thái</th>
                        <th className="py-2.5 px-3.5 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                      {students.map((stu) => (
                        <tr key={stu.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-3.5">
                            <div className="font-semibold text-slate-900">{stu.studentName}</div>
                            <div className="font-mono text-[11px] text-slate-400 truncate max-w-[180px]">
                              {stu.studentId}
                            </div>
                          </td>
                          <td className="py-3 px-3.5 text-xs text-slate-600">
                            {stu.nickname || '—'}
                          </td>
                          <td className="py-3 px-3.5 text-xs whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => void handleToggleStudentStatus(stu)}
                              disabled={studentBusy}
                              className={`font-semibold hover:underline ${
                                stu.status === 'active' ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {stu.status === 'active' ? 'Đang học' : 'Tạm nghỉ'}
                            </button>
                          </td>
                          <td className="py-3 px-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStudent(stu);
                                  setStudentUid(stu.studentId);
                                  setStudentName(stu.studentName);
                                  setStudentNickname(stu.nickname);
                                  setStudentFeedback(null);
                                }}
                                title="Sửa thông tin học sinh"
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRemoveStudent(stu)}
                                disabled={studentBusy}
                                title="Xóa học sinh khỏi lớp"
                                className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <form
              onSubmit={handleSaveStudent}
              className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-[#1769AA]" />
                  <span>{editingStudent ? 'Cập nhật học sinh' : 'Thêm học sinh vào lớp'}</span>
                </h3>
                {editingStudent && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingStudent(null);
                      setStudentUid('');
                      setStudentName('');
                      setStudentNickname('');
                    }}
                    className="text-xs text-slate-500 hover:text-slate-900"
                  >
                    Hủy sửa
                  </button>
                )}
              </div>

              <div>
                <label htmlFor="stu-uid" className="block text-xs font-medium text-slate-700">
                  UID tài khoản học sinh
                </label>
                <input
                  id="stu-uid"
                  type="text"
                  value={studentUid}
                  onChange={(e) => setStudentUid(e.target.value)}
                  disabled={Boolean(editingStudent)}
                  placeholder="Dán Firebase UID của học sinh"
                  className="mt-1 w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:border-[#1769AA] outline-none disabled:bg-slate-100"
                />
              </div>

              <div>
                <label htmlFor="stu-name" className="block text-xs font-medium text-slate-700">
                  Họ tên học sinh
                </label>
                <input
                  id="stu-name"
                  type="text"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="Ví dụ: Nguyễn Minh An"
                  className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:border-[#1769AA] outline-none"
                />
              </div>

              <div>
                <label htmlFor="stu-nick" className="block text-xs font-medium text-slate-700">
                  Số báo danh / Ghi chú của cô (tùy chọn)
                </label>
                <input
                  id="stu-nick"
                  type="text"
                  value={studentNickname}
                  onChange={(e) => setStudentNickname(e.target.value)}
                  placeholder="Ví dụ: SBD 05 · Cần kèm nghe"
                  className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:border-[#1769AA] outline-none"
                />
              </div>

              {studentFeedback && (
                <p className="text-xs font-medium text-[#1769AA]">{studentFeedback}</p>
              )}

              <button
                type="submit"
                disabled={studentBusy}
                className="w-full px-4 py-2 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-lg transition-colors disabled:opacity-60"
              >
                {studentBusy
                  ? 'Đang lưu...'
                  : editingStudent
                  ? 'Lưu thay đổi'
                  : 'Thêm học sinh vào lớp'}
              </button>
            </form>
          </div>
        </section>
      )}
    </div>
  );
}
