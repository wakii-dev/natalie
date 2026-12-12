import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Images,
  Keyboard,
  Play,
  Printer,
  Volume2,
  X,
} from 'lucide-react';
import { VocabDeck } from '../data/flyersDecks';
import { BOARD_PHOTOS, BoardPhoto } from '../data/flyersReviewData';
import { ClassLesson, ClassWorksheet, TeacherAssignment } from '../utils/firestoreSync';
import { speakEnglish } from '../utils/speech';
import { ArtisticImageFrame } from './ArtisticImageFrame';
import { BrandLogo } from './BrandLogo';
import lessonCoverImg from '../assets/images/lesson_storybook_cover_1797048596344.jpg';

interface LessonViewerProps {
  lesson: ClassLesson;
  classNameLabel: string;
  linkedWorksheets: ClassWorksheet[];
  linkedAssignments: TeacherAssignment[];
  isTeacherPreview?: boolean;
  isLessonCompleted?: boolean;
  onMarkLessonCompleted?: (lesson: ClassLesson) => void;
  onPracticeVocab: (deck: VocabDeck) => void;
  onOpenWorksheet: (worksheet: ClassWorksheet) => void;
  onOpenAssignment: (assignment: TeacherAssignment) => void;
  onOpenReview?: (
    tab?: 'full' | 'part1' | 'part2' | 'boards',
    classLevel?: 'A' | 'B',
    classId?: string
  ) => void;
  onGoHome: () => void;
}

function renderFormattedLine(line: string, index: number) {
  const trimmed = line.trim();
  if (!trimmed) {
    return <div key={index} className="h-3" />;
  }
  if (trimmed.startsWith('## ')) {
    return (
      <h3
        key={index}
        className="mt-5 mb-2 font-display text-base sm:text-lg font-bold text-[#182945]"
      >
        {trimmed.slice(3)}
      </h3>
    );
  }
  if (trimmed.startsWith('# ')) {
    return (
      <h2
        key={index}
        className="mt-6 mb-3 px-4 py-2.5 rounded-xl bg-[#F6EFE0] font-display text-lg font-bold text-[#1769AA]"
      >
        {trimmed.slice(2)}
      </h2>
    );
  }
  if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
    return (
      <div
        key={index}
        className="flex items-start gap-2.5 pl-1 py-1 text-sm sm:text-base text-[#334155] leading-relaxed"
      >
        <span
          className="mt-2 w-2 h-2 rounded-full bg-[#E08A1E] shrink-0"
          aria-hidden="true"
        />
        <span>{trimmed.slice(2)}</span>
      </div>
    );
  }
  return (
    <p
      key={index}
      className="text-sm sm:text-base text-[#334155] leading-relaxed py-0.5"
    >
      {trimmed}
    </p>
  );
}

export function LessonViewer({
  lesson,
  classNameLabel,
  linkedWorksheets,
  linkedAssignments,
  isTeacherPreview = false,
  isLessonCompleted = false,
  onMarkLessonCompleted,
  onPracticeVocab,
  onOpenWorksheet,
  onOpenAssignment,
  onOpenReview,
  onGoHome,
}: LessonViewerProps) {
  const [hideVietnamese, setHideVietnamese] = useState(false);
  const [speakingWordId, setSpeakingWordId] = useState<string | null>(null);
  const [zoomedBoard, setZoomedBoard] = useState<BoardPhoto | null>(null);
  const lines = lesson.content.split('\n');

  const relatedBoards = useMemo(() => {
    const label = `${lesson.unitLabel || ''} ${lesson.title}`.toLowerCase();
    const matched = BOARD_PHOTOS.filter((b) => {
      if (label.includes('unit 4') || label.includes('writing') || label.includes('school')) {
        return b.unit.includes('Unit 4');
      }
      if (label.includes('unit 2') || label.includes('town')) {
        return b.unit.includes('Unit 2');
      }
      if (label.includes('unit 1') || label.includes('starter')) {
        return b.unit.includes('Unit 1') || b.unit.includes('Starter');
      }
      return false;
    });
    return matched.slice(0, 3);
  }, [lesson.unitLabel, lesson.title]);

  const handleSpeakWord = (id: string, word: string) => {
    setSpeakingWordId(id);
    speakEnglish(word);
  };

  const handleLaunchVocabPractice = () => {
    if (lesson.vocabItems.length === 0) return;
    onPracticeVocab({
      id: `lesson-${lesson.id}`,
      title: `${lesson.unitLabel ? `${lesson.unitLabel} · ` : ''}${lesson.title}`,
      subtitle: lesson.summary || `Từ vựng bài học · ${lesson.vocabItems.length} từ`,
      isCustom: true,
      items: lesson.vocabItems,
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF8F1] text-[#182945] atelier-paper-dots">
      <header className="no-print sticky top-0 z-30 bg-[#FFFDF8]/95 backdrop-blur-xs border-b border-[#E6DEC8]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={onGoHome}
            className="whitespace-nowrap shrink-0 text-left"
          >
            <BrandLogo size="sm" />
          </button>

          <nav
            aria-label="Điều hướng bài học"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]"
          >
            <a
              href="#lesson-content"
              className="hover:text-[#182945] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Nội dung bài giảng
            </a>
            {lesson.vocabItems.length > 0 && (
              <a
                href="#lesson-vocab"
                className="hover:text-[#182945] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Từ vựng trọng tâm
              </a>
            )}
            {(linkedWorksheets.length > 0 || linkedAssignments.length > 0) && (
              <a
                href="#lesson-tasks"
                className="hover:text-[#182945] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Ôn luyện &amp; Kiểm tra
              </a>
            )}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1769AA] bg-[#E8F3FC] hover:bg-[#D7ECFB] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In phiếu ôn offline</span>
            </button>
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#182945] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isTeacherPreview ? 'Quay lại Cổng Giáo viên' : 'Về Trang chủ'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1000px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8">
        {isTeacherPreview && (
          <div className="no-print bg-white border border-slate-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              <strong className="text-[#1769AA]">Chế độ xem thử giáo án (Giáo viên):</strong> Đây là giao diện học viên sẽ nhìn thấy khi mở Lesson này.
            </span>
            <button
              type="button"
              onClick={onGoHome}
              className="font-semibold text-[#1769AA] hover:underline self-start sm:self-auto whitespace-nowrap"
            >
              Trở về Cổng Giáo viên →
            </button>
          </div>
        )}
        <section
          id="lesson-content"
          className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl overflow-hidden shadow-xs"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch p-6 sm:p-8 bg-[#F9F4E8]/70 border-b border-[#EAE2CF]">
            <div className="md:col-span-8 flex flex-col justify-center">
              <p className="text-xs font-semibold text-[#1769AA]">
                {classNameLabel} · {lesson.unitLabel || 'Bài học'} · {lesson.teacherName}
              </p>
              <h1
                className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-[#182945] tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                {lesson.title}
              </h1>
              {lesson.summary && (
                <p className="mt-3 text-sm sm:text-base text-[#475569] leading-relaxed">
                  {lesson.summary}
                </p>
              )}
            </div>
            <div className="md:col-span-4">
              <ArtisticImageFrame
                src={lessonCoverImg}
                alt="Minh họa sách bài giảng và la bàn khám phá"
                theme="lesson"
                className="aspect-[4/3] md:h-full rounded-2xl border border-[#E6DEC8]"
              />
            </div>
          </div>

          <div className="p-6 sm:p-8">
            {lines.map((line, idx) => renderFormattedLine(line, idx))}
          </div>

          {!isTeacherPreview && onMarkLessonCompleted && (
            <div className="no-print px-6 sm:px-8 py-4 bg-[#F9F4E8]/80 border-t border-[#EAE2CF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs sm:text-sm text-[#475569]">
                {isLessonCompleted
                  ? 'Bước 1 xong (+20 XP) — Tiếp tục luyện từ vựng và làm Worksheet bên dưới nhé.'
                  : 'Đọc hết ghi chú bài học trên lớp rồi bấm xác nhận để nhận +20 XP.'}
              </div>
              <button
                type="button"
                onClick={() => onMarkLessonCompleted(lesson)}
                disabled={isLessonCompleted}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                  isLessonCompleted
                    ? 'bg-[#E7F7EF] text-[#0F694A] border border-[#158D64]/25 cursor-default'
                    : 'bg-[#158D64] hover:bg-[#0F7652] text-white'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {isLessonCompleted ? 'Đã ôn bài (+20 XP)' : 'Đánh dấu đã ôn bài (+20 XP)'}
                </span>
              </button>
            </div>
          )}

          {/* 3-Step Hybrid Flow Strip connecting Offline notes -> Online Practice -> Online Testing */}
          <div className="no-print grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#EAE2CF] border-t border-[#EAE2CF] bg-[#FBF8F1]">
            <div className="px-5 py-3 flex items-center gap-2.5 text-xs">
              <span className="font-mono font-bold text-[#1769AA]">01</span>
              <span className="font-semibold text-[#182945]">Đọc ghi chú trên lớp (Offline)</span>
            </div>
            <button
              type="button"
              onClick={
                linkedAssignments[0]
                  ? () => onOpenAssignment(linkedAssignments[0])
                  : handleLaunchVocabPractice
              }
              disabled={linkedAssignments.length === 0 && lesson.vocabItems.length === 0}
              className="px-5 py-3 flex items-center justify-between gap-2 text-xs text-left hover:bg-[#F3EDE0]/70 transition-colors disabled:opacity-50"
            >
              <span className="inline-flex items-center gap-2 font-semibold text-[#158D64]">
                <span className="font-mono font-bold">02</span>
                <span>Luyện từ vựng online</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#158D64] shrink-0" />
            </button>
            {linkedWorksheets[0] ? (
              <button
                type="button"
                onClick={() => onOpenWorksheet(linkedWorksheets[0])}
                className="px-5 py-3 flex items-center justify-between gap-2 text-xs text-left hover:bg-[#F3EDE0]/70 transition-colors"
              >
                <span className="inline-flex items-center gap-2 font-semibold text-[#B45309]">
                  <span className="font-mono font-bold">03</span>
                  <span>Làm Worksheet kiểm tra</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
              </button>
            ) : (
              <div className="px-5 py-3 flex items-center gap-2 text-xs text-[#64748B]">
                <span className="font-mono font-bold">03</span>
                <span>Kiểm tra tổng hợp bên dưới</span>
              </div>
            )}
          </div>
        </section>

        {lesson.vocabItems.length > 0 && (
          <section
            id="lesson-vocab"
            className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl p-6 sm:p-8 shadow-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[#182945] flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-[#1769AA]" />
                  <span>Từ vựng trọng tâm ({lesson.vocabItems.length} từ)</span>
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[#64748B]">
                  Bấm biểu tượng loa để nghe phát âm tiếng Anh chuẩn hoặc bật chế độ che nghĩa để tự kiểm tra.
                </p>
              </div>
              <div className="no-print flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setHideVietnamese((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#334155] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap"
                >
                  {hideVietnamese ? (
                    <>
                      <Eye className="w-4 h-4 text-[#1769AA]" />
                      <span>Hiện nghĩa tiếng Việt</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-4 h-4 text-[#D97706]" />
                      <span>Che nghĩa để tự nhẩm</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleLaunchVocabPractice}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4" />
                  <span>Luyện bộ từ bài này</span>
                </button>
              </div>
            </div>

            <div className="mt-6 divide-y divide-[#EAE2CF] border border-[#E6DEC8] rounded-2xl overflow-hidden bg-white">
              {lesson.vocabItems.map((item, idx) => {
                const isActiveWord = speakingWordId === item.id;
                return (
                  <div
                    key={item.id}
                    className={`p-4 sm:p-5 flex items-start justify-between gap-3 transition-colors ${
                      isActiveWord ? 'bg-[#EEF6FD]' : 'hover:bg-[#FBF8F1]/80'
                    }`}
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-[#E8F3FC] text-[#1769AA] font-mono text-xs font-semibold tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="font-display text-base sm:text-lg font-bold text-[#182945]">
                            {item.en}
                          </span>
                          {item.pos && (
                            <span className="text-xs text-[#64748B]">({item.pos})</span>
                          )}
                          {item.ipa && (
                            <span className="font-mono text-xs text-[#64748B]">
                              {item.ipa}
                            </span>
                          )}
                        </div>
                        {!hideVietnamese ? (
                          <p className="mt-0.5 text-sm text-[#334155] font-medium">
                            {item.vi}
                          </p>
                        ) : (
                          <p className="mt-0.5 text-xs text-[#94A3B8]">
                            Đang ẩn nghĩa tiếng Việt — hãy tự nhớ lại nghĩa của từ này
                          </p>
                        )}
                        {item.example && (
                          <p className="mt-1 text-xs sm:text-sm text-[#64748B]">
                            {item.example}
                            {!hideVietnamese && item.exampleVi ? ` — ${item.exampleVi}` : ''}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSpeakWord(item.id, item.en)}
                      aria-label={`Nghe phát âm ${item.en}`}
                      className={`no-print p-2.5 rounded-xl transition-colors shrink-0 ${
                        isActiveWord
                          ? 'bg-[#1769AA] text-white'
                          : 'text-[#1769AA] bg-[#E8F3FC] hover:bg-[#D7ECFB]'
                      }`}
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {relatedBoards.length > 0 && (
          <section
            id="lesson-boards"
            className="no-print bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl p-6 sm:p-8 space-y-4 shadow-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#182945] flex items-center gap-2">
                  <Images className="w-5 h-5 text-[#158D64]" />
                  <span>Ảnh bảng cô giảng trên lớp</span>
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[#64748B]">
                  Chạm vào ảnh bảng để phóng to ghi chú từ vựng, cụm từ và ví dụ thực tế của buổi học.
                </p>
              </div>
              {onOpenReview && (
                <button
                  type="button"
                  onClick={() => onOpenReview('boards', undefined, lesson.classId)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1769AA] bg-[#E8F3FC] hover:bg-[#D7ECFB] rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto"
                >
                  <Images className="w-4 h-4" />
                  <span>Xem toàn bộ 19 ảnh bảng</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {relatedBoards.map((board) => (
                <button
                  key={board.id}
                  type="button"
                  onClick={() => setZoomedBoard(board)}
                  className="group text-left bg-[#FBF8F1] border border-[#E6DEC8] hover:border-[#1769AA] rounded-2xl overflow-hidden transition-colors"
                >
                  <div className="aspect-[4/3] bg-[#EFE8D8] overflow-hidden">
                    <img
                      src={board.src}
                      alt={board.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  </div>
                  <div className="p-3">
                    <p className="text-[11px] font-semibold text-[#158D64]">{board.unit}</p>
                    <p className="mt-0.5 text-xs font-bold text-[#182945] line-clamp-1">
                      {board.title}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {(linkedWorksheets.length > 0 ||
          linkedAssignments.length > 0 ||
          lesson.vocabItems.length > 0 ||
          Boolean(onOpenReview)) && (
          <section
            id="lesson-tasks"
            className="no-print bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl p-6 sm:p-8 space-y-5 shadow-xs"
          >
            <div>
              <p className="text-xs font-semibold text-[#D97706]">Bước 2 &amp; Bước 3 · Sau giờ học trên lớp</p>
              <h2 className="mt-1 font-display text-xl font-bold text-[#182945]">
                Ôn luyện Online &amp; Kiểm tra kiến thức
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {linkedAssignments.map((asg) => (
                <div
                  key={asg.id}
                  className="bg-[#FBF8F1] border border-[#E6DEC8] rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#158D64] tabular-nums">
                      Bước 2 · Ôn từ vựng Online · {asg.items.length} từ
                    </p>
                    <h3 className="mt-1.5 font-display text-base font-bold text-[#182945]">
                      {asg.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenAssignment(asg)}
                    className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-[#158D64] hover:bg-[#0F7652] rounded-xl transition-colors"
                  >
                    Làm bài tập từ vựng
                  </button>
                </div>
              ))}
              {linkedAssignments.length === 0 && lesson.vocabItems.length > 0 && (
                <div className="bg-[#FBF8F1] border border-[#E6DEC8] rounded-2xl p-5 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-[#158D64] tabular-nums">
                      Bước 2 · Ôn từ vựng Online · {lesson.vocabItems.length} từ
                    </p>
                    <h3 className="mt-1.5 font-display text-base font-bold text-[#182945]">
                      Luyện gõ từ, nghe chính tả &amp; thẻ ghi nhớ
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={handleLaunchVocabPractice}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#158D64] hover:bg-[#0F7652] rounded-xl transition-colors"
                  >
                    <Keyboard className="w-4 h-4" />
                    <span>Luyện từ vựng bài này</span>
                  </button>
                </div>
              )}
              {linkedWorksheets.map((ws) => (
                <div
                  key={ws.id}
                  className="bg-[#FBF8F1] border border-[#E6DEC8] rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#D97706] tabular-nums">
                      Bước 3 · Worksheet kiểm tra · {ws.questions.length} câu · {ws.totalPoints} điểm
                    </p>
                    <h3 className="mt-1.5 font-display text-base font-bold text-[#182945]">
                      {ws.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenWorksheet(ws)}
                    className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-[#D97706] hover:bg-[#B45309] rounded-xl transition-colors"
                  >
                    Mở làm Worksheet
                  </button>
                </div>
              ))}
              {onOpenReview && (
                <div className="bg-[#FBF8F1] border border-[#E6DEC8] rounded-2xl p-5 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-[#6D28D9]">
                      Tổng ôn lớp {classNameLabel} · Part 1 &amp; Part 2
                    </p>
                    <h3 className="mt-1.5 font-display text-base font-bold text-[#182945]">
                      Phiếu Chính tả 2 chữ đầu &amp; Vận dụng (Có bản in A4)
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenReview('full', undefined, lesson.classId)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl transition-colors"
                  >
                    <FileText className="w-4 h-4" />
                    <span>Mở Phiếu ôn tập lớp</span>
                  </button>
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {zoomedBoard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={zoomedBoard.title}
          onClick={() => setZoomedBoard(null)}
          className="fixed inset-0 z-50 bg-[#182945]/80 backdrop-blur-xs p-4 sm:p-6 flex items-center justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-4xl w-full bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl overflow-hidden shadow-xl"
          >
            <div className="px-5 py-3.5 border-b border-[#E6DEC8] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#158D64]">{zoomedBoard.unit}</p>
                <h3 className="font-display text-base font-bold text-[#182945] truncate">
                  {zoomedBoard.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setZoomedBoard(null)}
                aria-label="Đóng ảnh bảng"
                className="p-2 text-[#475569] hover:text-[#182945] bg-[#F3EDE0] rounded-xl"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#182945] max-h-[75vh] flex items-center justify-center overflow-auto">
              <img
                src={zoomedBoard.src}
                alt={zoomedBoard.title}
                className="max-w-full max-h-[75vh] object-contain"
              />
            </div>
            <div className="px-5 py-3 bg-[#FBF8F1] text-xs text-[#475569]">
              <span className="font-semibold text-[#182945]">Nội dung: </span>
              {zoomedBoard.topics}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
