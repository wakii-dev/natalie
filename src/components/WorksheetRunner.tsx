import { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { ArrowLeft, CheckCircle2, MessageSquare, Send, XCircle } from 'lucide-react';
import {
  ClassWorksheet,
  WorksheetQuestion,
  WorksheetSubmission,
  loadMyWorksheetSubmission,
  submitWorksheetToCloud,
} from '../utils/firestoreSync';
import { ArtisticImageFrame } from './ArtisticImageFrame';
import { BrandLogo } from './BrandLogo';
import { sanitizeClassroomCopy } from '../utils/companion';
import { emitLiveActivityEvent } from '../utils/petBridge';
import { assetUrl } from '../utils/assetUrl';
import worksheetQuestImgAsset from '../assets/images/worksheet_quest_art_1797048598652.jpg';

const worksheetQuestImg = assetUrl(worksheetQuestImgAsset);

interface WorksheetRunnerProps {
  worksheet: ClassWorksheet;
  classNameLabel: string;
  user: User;
  isTeacherPreview?: boolean;
  classroomEnabled?: boolean;
  onWorksheetSubmitted?: (worksheet: ClassWorksheet, score: number, maxScore: number) => void;
  onGoHome: () => void;
}

function normalizeAnswer(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/g, '');
}

function isQuestionCorrect(question: WorksheetQuestion, studentAnswer: string): boolean {
  const cleanStudent = normalizeAnswer(studentAnswer || '');
  if (!cleanStudent) return false;
  const acceptedVariants = question.correctAnswer
    .split('/')
    .map((v) => normalizeAnswer(v))
    .filter(Boolean);
  return acceptedVariants.includes(cleanStudent);
}

function parsePromptSection(prompt: string): { sectionTag: string; cleanPrompt: string } {
  const match = prompt.trim().match(/^\[([A-F]\s*·\s*[^\]]+)\]\s*(.*)$/i);
  if (!match) {
    return { sectionTag: '', cleanPrompt: prompt };
  }
  return {
    sectionTag: match[1].replace(/\s+/g, ' ').trim(),
    cleanPrompt: match[2].trim() || prompt,
  };
}

function isWordBankSection(sectionTag: string): boolean {
  const lower = sectionTag.toLowerCase();
  return lower.includes('điền vào câu') || lower.includes('điền từ vào câu');
}

function shuffleWordsDeterministic(words: string[]): string[] {
  const copy = [...words];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = (i * 5 + 3) % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatDisplayAnswer(question: WorksheetQuestion): string {
  const variants = question.correctAnswer
    .split('/')
    .map((v) => v.trim())
    .filter(Boolean);
  if (variants.length === 0) return question.correctAnswer;
  const primary = variants[0];
  const primaryNorm = normalizeAnswer(primary);
  const hasPrefixBlank = /\b[a-z]{1,4}____/i.test(question.prompt);

  const distinctExtras: string[] = [];
  for (const v of variants.slice(1)) {
    const norm = normalizeAnswer(v);
    if (!norm || norm === primaryNorm) continue;
    // Skip suffix-only variants (e.g. "eap" for "cheap") when prompt already displays prefix "ch____"
    if (hasPrefixBlank && primaryNorm.endsWith(norm) && norm.length < primaryNorm.length) {
      continue;
    }
    if (!distinctExtras.some((e) => normalizeAnswer(e) === norm)) {
      distinctExtras.push(v);
    }
  }

  if (distinctExtras.length === 0) return primary;
  return `${primary} (hoặc ${distinctExtras.slice(0, 2).join(', ')})`;
}

export function WorksheetRunner({
  worksheet,
  classNameLabel,
  user,
  isTeacherPreview = false,
  classroomEnabled = false,
  onWorksheetSubmitted,
  onGoHome,
}: WorksheetRunnerProps) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submission, setSubmission] = useState<WorksheetSubmission | null>(null);
  const [loadingSub, setLoadingSub] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editingAgain, setEditingAgain] = useState(false);
  const [focusedQuestionId, setFocusedQuestionId] = useState<string | null>(null);

  const parsedQuestions = useMemo(
    () =>
      worksheet.questions.map((q) => ({
        question: q,
        ...parsePromptSection(q.prompt),
      })),
    [worksheet.questions]
  );

  const sectionWordBanks = useMemo(() => {
    const map = new Map<string, { words: string[]; questionIds: string[] }>();
    for (const { question, sectionTag } of parsedQuestions) {
      if (!sectionTag || question.type !== 'fill' || !isWordBankSection(sectionTag)) continue;
      const primaryWord = question.correctAnswer.split('/')[0]?.trim() || '';
      if (!primaryWord) continue;
      const existing = map.get(sectionTag) || { words: [], questionIds: [] };
      if (!existing.words.some((w) => w.toLowerCase() === primaryWord.toLowerCase())) {
        existing.words.push(primaryWord);
      }
      existing.questionIds.push(question.id);
      map.set(sectionTag, existing);
    }
    const shuffled = new Map<string, { words: string[]; questionIds: string[] }>();
    for (const [tag, entry] of map.entries()) {
      if (entry.words.length >= 2) {
        shuffled.set(tag, {
          words: shuffleWordsDeterministic(entry.words),
          questionIds: entry.questionIds,
        });
      }
    }
    return shuffled;
  }, [parsedQuestions]);

  useEffect(() => {
    let cancelled = false;
    setLoadingSub(true);
    setErrorMsg(null);
    setSubmitMessage(null);
    void loadMyWorksheetSubmission(worksheet.classId, worksheet.id, user.uid)
      .then((sub) => {
        if (cancelled) return;
        setSubmission(sub);
        if (sub?.answers) {
          setAnswers(sub.answers);
        } else {
          setAnswers({});
        }
        setEditingAgain(!sub);
      })
      .catch(() => {
        if (!cancelled) {
          setSubmission(null);
          setEditingAgain(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSub(false);
      });
    return () => {
      cancelled = true;
    };
  }, [worksheet.classId, worksheet.id, user.uid]);

  const answeredCount = useMemo(
    () =>
      worksheet.questions.filter(
        (q) => typeof answers[q.id] === 'string' && answers[q.id].trim().length > 0
      ).length,
    [worksheet.questions, answers]
  );

  const progressPercent = useMemo(() => {
    if (worksheet.questions.length === 0) return 0;
    return Math.round((answeredCount / worksheet.questions.length) * 100);
  }, [answeredCount, worksheet.questions.length]);

  useEffect(() => {
    emitLiveActivityEvent({
      activityKind: 'worksheet',
      title: worksheet.title,
      phase: 'playing',
      outcome: 'info',
      emote: 'nod',
      silentSpeech: true,
      progressLabel: `Đã làm ${answeredCount}/${worksheet.questions.length} câu`,
    });
  }, [worksheet.title, answeredCount, worksheet.questions.length]);

  useEffect(() => {
    return () => {
      emitLiveActivityEvent({
        activityKind: 'worksheet',
        title: worksheet.title,
        phase: 'exit',
      });
    };
  }, [worksheet.title]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isTeacherPreview) {
      let previewScore = 0;
      for (const q of worksheet.questions) {
        if (isQuestionCorrect(q, answers[q.id] || '')) {
          previewScore += q.points;
        }
      }
      setSubmission({
        worksheetId: worksheet.id,
        classId: worksheet.classId,
        studentId: user.uid,
        studentName: user.displayName || 'Cô giáo xem thử',
        answers,
        score: previewScore,
        maxScore: worksheet.totalPoints,
        teacherFeedback: '',
        status: 'submitted',
      });
      setEditingAgain(false);
      setSubmitMessage(
        'Đây là chế độ xem thử của cô giáo (không ghi đè bài nộp học sinh).'
      );
      return;
    }

    let computedScore = 0;
    for (const q of worksheet.questions) {
      if (isQuestionCorrect(q, answers[q.id] || '')) {
        computedScore += q.points;
      }
    }

    setSubmitting(true);
    setErrorMsg(null);
    setSubmitMessage(null);
    try {
      const saved = await submitWorksheetToCloud(
        user,
        worksheet,
        answers,
        computedScore
      );
      setSubmission(saved);
      setEditingAgain(false);
      onWorksheetSubmitted?.(worksheet, saved.score, saved.maxScore);
      setSubmitMessage(
        `Đã nộp Worksheet thành công! Điểm tự động: ${saved.score}/${saved.maxScore}.`
      );
      const ratio = saved.maxScore > 0 ? saved.score / saved.maxScore : 0;
      emitLiveActivityEvent({
        activityKind: 'worksheet',
        title: worksheet.title,
        phase: ratio >= 0.5 ? 'win' : 'round_end',
        outcome: ratio >= 0.8 ? 'great' : ratio >= 0.5 ? 'good' : 'miss',
        emote: ratio >= 0.8 ? 'dance' : ratio >= 0.5 ? 'celebrate' : 'think',
        jumpSpin: ratio >= 0.5,
        score: saved.score,
        moodDelta: ratio >= 0.5 ? 14 : 4,
        satietyDelta: ratio >= 0.8 ? 6 : 2,
        progressLabel: `${saved.score}/${saved.maxScore} điểm`,
        message:
          ratio >= 0.8
            ? `Xuất sắc! Phiếu "${worksheet.title}" đạt ${saved.score}/${saved.maxScore} điểm!`
            : `Đã nộp phiếu "${worksheet.title}" (${saved.score}/${saved.maxScore} điểm)!`,
        careReward:
          ratio >= 0.8
            ? {
                treats: 1,
                pats: 1,
                caption: `Đạt ${saved.score}/${saved.maxScore} điểm Worksheet! +1 Bánh sao & +1 Xoa đầu!`,
              }
            : ratio >= 0.5
            ? {
                pats: 1,
                caption: `Hoàn thành Worksheet! +1 Xoa đầu!`,
              }
            : undefined,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Không thể nộp Worksheet lúc này. Vui lòng thử lại.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const showGradedResult = Boolean(submission && !editingAgain);

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#0F2744] atelier-paper-dots">
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-xs border-b border-[#DCE7F5]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={onGoHome}
            className="whitespace-nowrap shrink-0 text-left"
          >
            <BrandLogo size="sm" />
          </button>

          <div className="hidden md:flex items-center gap-4 text-xs sm:text-sm font-semibold text-[#5A6577] tabular-nums">
            <span>{classNameLabel}</span>
            <span aria-hidden="true">·</span>
            <span>
              Đã trả lời {answeredCount}/{worksheet.questions.length} câu
            </span>
          </div>

          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold text-[#334155] bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isTeacherPreview ? 'Quay lại Cổng Giáo viên' : 'Về Trang chủ'}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[940px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
        <section className="bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl overflow-hidden shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch p-6 sm:p-8">
            <div className="md:col-span-8 flex flex-col justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-[#D97706]">
                  Worksheet · {classNameLabel} · {worksheet.teacherName}
                  {worksheet.dueDate ? ` · Hạn nộp: ${worksheet.dueDate}` : ''}
                </p>
                <h1
                  className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-[#0F2744] tracking-tight"
                  style={{ textWrap: 'balance' }}
                >
                  {worksheet.title}
                </h1>
                {worksheet.instructions && (
                  <p className="mt-2.5 text-sm sm:text-base text-[#5A6577] leading-relaxed">
                    {sanitizeClassroomCopy(worksheet.instructions, classroomEnabled)}
                  </p>
                )}
              </div>

              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between text-xs text-[#64748B] tabular-nums">
                  <span>
                    {worksheet.questions.length} câu hỏi · Tổng điểm tối đa:{' '}
                    {worksheet.totalPoints}
                  </span>
                  <span className="font-bold text-[#0F2744]">
                    {answeredCount}/{worksheet.questions.length} câu ({progressPercent}%)
                  </span>
                </div>
                <div className="h-2.5 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] transition-all duration-200"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="md:col-span-4">
              <ArtisticImageFrame
                src={worksheetQuestImg}
                alt="Minh họa phiếu bài tập khám phá, bút chì màu và dấu sao vàng"
                theme="worksheet"
                className="aspect-[4/3] md:h-full rounded-2xl border border-[#BFDBFE]"
              />
            </div>
          </div>
        </section>

        {loadingSub ? (
          <div className="bg-white border border-[#DCE7F5] rounded-2xl p-6 text-sm text-[#64748B] text-center shadow-xs">
            Đang mở phiếu bài tập...
          </div>
        ) : (
          <>
            {submission && (
              <section className="bg-white border-2 border-[#BFDBFE] rounded-3xl p-5 sm:p-6 space-y-4 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div
                      className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 border ${
                        submission.maxScore > 0 &&
                        submission.score / submission.maxScore >= 0.8
                          ? 'bg-[#FEF3C7]/60 border-[#FDE68A] text-[#D97706]'
                          : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#0284C7]'
                      }`}
                    >
                      <svg
                        viewBox="0 0 32 32"
                        aria-hidden="true"
                        className="w-7 h-7"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        {submission.maxScore > 0 &&
                        submission.score / submission.maxScore >= 0.8 ? (
                          <>
                            <path d="M10 7h12v7a6 6 0 0 1-12 0V7Z" fill="white" />
                            <path d="M10 9H6.5a2 2 0 0 0 0 4H10M22 9h3.5a2 2 0 0 1 0 4H22M16 20v5M11.5 25h9" />
                          </>
                        ) : (
                          <>
                            <circle cx="16" cy="16" r="10" fill="white" />
                            <path d="m19.5 12.5-2.2 5.3-5.3 2.2 2.2-5.3 5.3-2.2Z" />
                          </>
                        )}
                      </svg>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#64748B]">
                        {submission.status === 'reviewed'
                          ? 'Cô giáo đã chấm & nhận xét'
                          : 'Bài đã nộp · Hệ thống đã chấm tự động'}
                      </p>
                      <p className="mt-0.5 font-display text-2xl sm:text-3xl font-extrabold text-[#0284C7] tabular-nums">
                        {submission.score} / {submission.maxScore} điểm
                      </p>
                      <p className="text-xs sm:text-sm text-[#334155] mt-0.5">
                        {submission.maxScore > 0 &&
                        submission.score / submission.maxScore >= 0.8
                          ? 'Xuất sắc! Em đã làm rất chắc kiến thức của buổi học này.'
                          : 'Em hãy xem lại giải thích từng câu bên dưới rồi bấm Làm lại để nâng điểm nhé.'}
                      </p>
                    </div>
                  </div>

                  {worksheet.status === 'published' && (
                    <button
                      type="button"
                      onClick={() => setEditingAgain((prev) => !prev)}
                      className="px-4 py-2.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] rounded-xl transition-colors self-start sm:self-auto whitespace-nowrap shrink-0"
                    >
                      {editingAgain ? 'Xem lại kết quả đã nộp' : 'Làm lại Worksheet'}
                    </button>
                  )}
                </div>

                {submission.teacherFeedback && (
                  <div className="bg-[#F8FBFF] border border-[#DCE7F5] rounded-xl p-4 text-sm text-[#0F2744] flex items-start gap-2.5">
                    <MessageSquare className="w-4 h-4 text-[#0284C7] mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-[#0369A1]">
                        Nhận xét của cô giáo
                      </p>
                      <p className="mt-0.5 leading-relaxed">{submission.teacherFeedback}</p>
                    </div>
                  </div>
                )}

                {submitMessage && (
                  <p className="text-xs font-bold text-[#059669]">{submitMessage}</p>
                )}
              </section>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {worksheet.questions.length > 1 && (
                <div
                  aria-label="Điều hướng nhanh các câu hỏi"
                  className="bg-white border border-[#DCE7F5] rounded-2xl p-4 space-y-2.5 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#0F2744]">
                      Danh sách câu hỏi ({answeredCount}/{worksheet.questions.length} đã điền)
                    </span>
                    <span className="text-[#64748B]">
                      Bấm số câu để nhảy nhanh · Không bỏ sót câu
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {worksheet.questions.map((q, idx) => {
                      const val = (answers[q.id] || '').trim();
                      const isCorrectQ = showGradedResult ? isQuestionCorrect(q, val) : false;
                      return (
                        <button
                          key={`nav-${q.id}`}
                          type="button"
                          onClick={() =>
                            document
                              .getElementById(`ws-question-${idx}`)
                              ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                          }
                          className={`min-w-[34px] h-8 px-2 rounded-lg font-mono text-xs font-bold tabular-nums border transition-colors ${
                            showGradedResult
                              ? isCorrectQ
                                ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#047857]'
                                : 'bg-rose-50 border-rose-300 text-rose-800'
                              : val
                              ? 'bg-[#E0F2FE] border-[#0EA5E9] text-[#0369A1]'
                              : 'bg-[#F8FBFF] border-[#DCE7F5] text-[#64748B] hover:border-[#0EA5E9]/60'
                          }`}
                        >
                          {idx + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {parsedQuestions.map(({ question: q, sectionTag, cleanPrompt }, idx) => {
                const prevSectionTag = idx > 0 ? parsedQuestions[idx - 1].sectionTag : '';
                const isNewSection = Boolean(sectionTag && sectionTag !== prevSectionTag);
                const wordBankEntry = isNewSection ? sectionWordBanks.get(sectionTag) : undefined;
                const currentVal = answers[q.id] || '';
                const correct = showGradedResult ? isQuestionCorrect(q, currentVal) : false;

                return (
                  <div key={q.id} className="space-y-3">
                    {isNewSection && (
                      <div className="pt-2 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                          <h2 className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wide text-[#0369A1]">
                            Phần {sectionTag}
                          </h2>
                          {wordBankEntry && !showGradedResult && (
                            <span className="text-xs text-[#64748B]">
                              Bấm vào từ trong Word Bank để điền nhanh
                            </span>
                          )}
                        </div>

                        {wordBankEntry && (
                          <div className="bg-white border border-[#BFDBFE] rounded-2xl p-4 space-y-2 shadow-xs">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                              Word Bank · Chọn từ điền vào chỗ trống
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {wordBankEntry.words.map((word) => (
                                <button
                                  key={`${sectionTag}-${word}`}
                                  type="button"
                                  disabled={showGradedResult}
                                  onClick={() => {
                                    if (showGradedResult) return;
                                    const targetId =
                                      focusedQuestionId &&
                                      wordBankEntry.questionIds.includes(focusedQuestionId)
                                        ? focusedQuestionId
                                        : wordBankEntry.questionIds.find(
                                            (qid) => !(answers[qid] || '').trim()
                                          ) || wordBankEntry.questionIds[0];
                                    if (!targetId) return;
                                    setAnswers((prev) => ({ ...prev, [targetId]: word }));
                                    const nextEmpty = wordBankEntry.questionIds.find(
                                      (qid) => qid !== targetId && !(answers[qid] || '').trim()
                                    );
                                    setFocusedQuestionId(nextEmpty || targetId);
                                  }}
                                  className="px-3 py-1.5 text-xs sm:text-sm font-bold text-[#0F2744] bg-[#F8FBFF] border border-[#BFDBFE] hover:border-[#0EA5E9] hover:text-[#0369A1] hover:bg-[#E0F2FE] rounded-xl transition-colors disabled:opacity-60"
                                >
                                  {word}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <article
                      id={`ws-question-${idx}`}
                      className={`bg-white border rounded-2xl p-5 sm:p-6 space-y-3 shadow-xs ${
                        showGradedResult
                          ? correct
                            ? 'border-[#6EE7B7]'
                            : 'border-rose-300'
                          : 'border-[#DCE7F5]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-display text-base sm:text-lg font-extrabold text-[#0F2744] leading-snug">
                          <span className="inline-block px-2 py-0.5 mr-2 rounded-lg bg-[#E0F2FE] text-[#0369A1] font-mono text-xs tabular-nums align-middle">
                            Câu {idx + 1}
                          </span>
                          <span>{cleanPrompt}</span>
                        </h3>
                        <span className="text-xs font-bold text-[#64748B] tabular-nums shrink-0 pt-1">
                          {q.points} điểm
                        </span>
                      </div>

                      {q.hint && !showGradedResult && (
                        <p className="text-xs text-[#64748B]">Gợi ý: {q.hint}</p>
                      )}

                      {q.type === 'mcq' && Array.isArray(q.options) ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                          {q.options.map((opt, optIdx) => {
                            const isChosen = currentVal === opt;
                            const isCorrectOpt =
                              showGradedResult &&
                              normalizeAnswer(opt) === normalizeAnswer(q.correctAnswer);

                            return (
                              <label
                                key={`${q.id}-opt-${optIdx}`}
                                className={`flex items-center gap-3 p-3.5 min-h-[44px] rounded-xl border text-sm transition-colors ${
                                  showGradedResult ? 'cursor-default' : 'cursor-pointer'
                                } ${
                                  showGradedResult && isCorrectOpt
                                    ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#065F46] font-bold'
                                    : showGradedResult && isChosen && !correct
                                    ? 'bg-rose-50 border-rose-300 text-rose-900'
                                    : isChosen
                                    ? 'bg-[#EFF6FF] border-[#0EA5E9] text-[#0F2744] font-bold'
                                    : 'bg-[#F8FBFF] border-[#DCE7F5] text-[#334155] hover:bg-[#EFF6FF]/60 hover:border-[#BFDBFE]'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={`ws-q-${q.id}`}
                                  value={opt}
                                  checked={isChosen}
                                  disabled={showGradedResult}
                                  onChange={() =>
                                    setAnswers((prev) => ({ ...prev, [q.id]: opt }))
                                  }
                                  className="accent-[#0EA5E9]"
                                />
                                <span className="font-mono text-xs text-[#64748B]">
                                  {String.fromCharCode(65 + optIdx)}.
                                </span>
                                <span>{opt}</span>
                              </label>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="pt-1">
                          <input
                            type="text"
                            value={currentVal}
                            disabled={showGradedResult}
                            onFocus={() => setFocusedQuestionId(q.id)}
                            onChange={(e) =>
                              setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                            }
                            placeholder={
                              q.type === 'fill'
                                ? 'Nhập từ còn thiếu vào đây...'
                                : 'Viết câu trả lời hoàn chỉnh của bạn...'
                            }
                            className="w-full px-4 py-3 text-sm bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none disabled:bg-[#F1F5F9]"
                          />
                        </div>
                      )}

                      {showGradedResult && (
                        <div className="pt-3 border-t border-[#DCE7F5] text-xs sm:text-sm space-y-1">
                          <p
                            className={`font-bold inline-flex items-center gap-1.5 ${
                              correct ? 'text-[#059669]' : 'text-rose-700'
                            }`}
                          >
                            {correct ? (
                              <>
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                Chính xác (+{q.points} điểm)
                              </>
                            ) : (
                              <>
                                <XCircle className="w-4 h-4 shrink-0" />
                                Chưa chính xác · Đáp án đúng: {formatDisplayAnswer(q)}
                              </>
                            )}
                          </p>
                          {q.explanation && (
                            <p className="text-[#5A6577]">{q.explanation}</p>
                          )}
                        </div>
                      )}
                    </article>
                  </div>
                );
              })}

              {errorMsg && (
                <p role="alert" className="text-xs font-medium text-rose-600">
                  {errorMsg}
                </p>
              )}

              {!showGradedResult && (
                <div className="bg-white border border-[#DCE7F5] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                  <p className="text-xs sm:text-sm text-[#5A6577] tabular-nums">
                    Đã hoàn thành{' '}
                    <span className="font-bold text-[#0F2744]">
                      {answeredCount}/{worksheet.questions.length}
                    </span>{' '}
                    câu hỏi.
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all disabled:opacity-60"
                  >
                    <Send className="w-4 h-4" />
                    <span>{submitting ? 'Đang nộp bài...' : 'Nộp bài Worksheet'}</span>
                  </button>
                </div>
              )}
            </form>
          </>
        )}
      </main>
    </div>
  );
}
