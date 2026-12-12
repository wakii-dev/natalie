import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Play,
  Printer,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import { VocabItem } from '../data/flyersDecks';
import { DictationPack } from '../data/flyersReviewData';
import { checkDictationAnswer, deriveTwoLetterPrefix } from '../utils/answerMatch';
import { TeacherAssignment } from '../utils/firestoreSync';
import { speakEnglishPromise, stopSpeaking } from '../utils/speech';
import { ReviewPart1Dictation } from './ReviewPart1Dictation';

interface Part1AssignmentSheetProps {
  assignment: TeacherAssignment;
  masteryMap: Record<string, boolean>;
  bestScore: number;
  canSyncCloud: boolean;
  onSubmitSheet: (
    correctItemIds: string[],
    totalCount: number,
    scorePercent: number
  ) => void;
  onPracticeMissed?: (missedItems: VocabItem[]) => void;
  onSwitchToStepByStep?: () => void;
}

export function Part1AssignmentSheet({
  assignment,
  masteryMap,
  bestScore,
  canSyncCloud,
  onSubmitSheet,
  onPracticeMissed,
  onSwitchToStepByStep,
}: Part1AssignmentSheetProps) {
  const storageKey = `part1-sheet-draft-${assignment.id}`;

  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object') {
          return parsed as Record<string, string>;
        }
      }
    } catch {
      // ignore localStorage read errors
    }
    return {};
  });

  const [checked, setChecked] = useState(false);
  const [printPreview, setPrintPreview] = useState(false);
  const [showAnswerKey, setShowAnswerKey] = useState(false);
  const [playingAll, setPlayingAll] = useState(false);
  const [playingWordIndex, setPlayingWordIndex] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        setAnswers(
          parsed && typeof parsed === 'object'
            ? (parsed as Record<string, string>)
            : {}
        );
      } else {
        setAnswers({});
      }
    } catch {
      setAnswers({});
    }
    setChecked(false);
    setShowAnswerKey(false);
    setPrintPreview(false);
  }, [storageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(answers));
    } catch {
      // ignore quota errors
    }
  }, [storageKey, answers]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  const pack = useMemo<DictationPack>(() => {
    return {
      id: assignment.id,
      title: assignment.title,
      worksheetHeading: assignment.title.toUpperCase(),
      subtitle: assignment.subtitle || '',
      dateLabel: assignment.dueDate ? `Hạn: ${assignment.dueDate}` : 'Bài kiểm tra Part 1',
      description: assignment.subtitle || '',
      items: assignment.items.map((item) => {
        const { prefix } = deriveTwoLetterPrefix(item.en);
        return {
          id: item.id,
          vi: item.vi,
          prefix,
          answer: item.en,
          acceptAnswers: item.acceptedEn,
          note: item.exampleVi,
          boardTag: item.pos || '',
        };
      }),
    };
  }, [assignment]);

  const answeredCount = useMemo(
    () => pack.items.filter((item) => (answers[item.id] ?? '').trim().length > 0).length,
    [pack.items, answers]
  );

  const gradingSummary = useMemo(() => {
    const correctIds: string[] = [];
    const missedItems: VocabItem[] = [];
    pack.items.forEach((dictItem, idx) => {
      const ok = checkDictationAnswer(dictItem, answers[dictItem.id] ?? '');
      if (ok) {
        correctIds.push(dictItem.id);
      } else if (assignment.items[idx]) {
        missedItems.push(assignment.items[idx]);
      }
    });
    const total = pack.items.length;
    const pct = total > 0 ? Math.round((correctIds.length / total) * 100) : 0;
    return { correctIds, missedItems, total, pct };
  }, [pack.items, assignment.items, answers]);

  const masteredSoFar = useMemo(
    () => assignment.items.filter((item) => masteryMap[item.id]).length,
    [assignment.items, masteryMap]
  );

  const handleStopAudio = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    stopSpeaking();
    setPlayingAll(false);
    setPlayingWordIndex(null);
  };

  const handlePlayAllSequential = async () => {
    if (playingAll) {
      handleStopAudio();
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setPlayingAll(true);

    try {
      for (let i = 0; i < pack.items.length; i += 1) {
        if (controller.signal.aborted) break;
        setPlayingWordIndex(i);
        await speakEnglishPromise(pack.items[i].answer, 0.88, controller.signal);
        if (controller.signal.aborted) break;
        await new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, 900);
          controller.signal.addEventListener(
            'abort',
            () => {
              window.clearTimeout(timer);
              resolve();
            },
            { once: true }
          );
        });
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setPlayingAll(false);
      setPlayingWordIndex(null);
    }
  };

  const handleChangeAnswer = (id: string, value: string) => {
    if (checked) {
      setChecked(false);
    }
    setAnswers((prev) => ({ ...prev, [id]: value }));
  };

  const handleSubmit = () => {
    handleStopAudio();
    setChecked(true);
    setPrintPreview(false);
    onSubmitSheet(
      gradingSummary.correctIds,
      gradingSummary.total,
      gradingSummary.pct
    );
  };

  const handleResetAll = () => {
    handleStopAudio();
    setAnswers({});
    setChecked(false);
    setShowAnswerKey(false);
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4">
      {/* Control Toolbar */}
      <div className="no-print bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-xl font-bold text-[#182945] leading-snug">
              {assignment.title}
            </h1>
            <p className="text-xs text-[#5A6577] mt-1">
              Đã điền{' '}
              <span className="font-semibold text-[#182945] tabular-nums">
                {answeredCount}/{pack.items.length}
              </span>{' '}
              câu · Thuộc{' '}
              <span className="font-semibold text-[#158D64] tabular-nums">
                {masteredSoFar}/{assignment.items.length}
              </span>{' '}
              từ
              {bestScore > 0 && (
                <>
                  {' '}
                  · Cao nhất{' '}
                  <span className="font-semibold text-[#1769AA] tabular-nums">
                    {bestScore}/{assignment.items.length}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handlePlayAllSequential()}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                playingAll
                  ? 'bg-[#D44D68] hover:bg-[#B83952] text-white'
                  : 'bg-[#E8F3FC] hover:bg-[#D7ECFB] text-[#1769AA]'
              }`}
            >
              {playingAll ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>
                    Dừng đọc ({(playingWordIndex ?? 0) + 1}/{pack.items.length})
                  </span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Nghe lần lượt</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setPrintPreview((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap ${
                printPreview
                  ? 'bg-[#182945] text-white border-[#182945]'
                  : 'bg-[#FFFDF8] text-[#182945] border-[#D8CEB8] hover:bg-[#F5EFE2]'
              }`}
            >
              {printPreview ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Về chế độ làm bài</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Xem bản in</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#182945] bg-[#F5EFE2] hover:bg-[#EDE4D2] rounded-xl transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In phiếu</span>
            </button>
          </div>
        </div>

        {/* Result Banner after Submit */}
        {checked && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              gradingSummary.pct >= 80
                ? 'bg-[#E7F7EF] border-[#158D64]/35 text-[#0F694A]'
                : gradingSummary.pct >= 50
                ? 'bg-[#EEF6FD] border-[#1769AA]/30 text-[#182945]'
                : 'bg-[#FEF3DE] border-[#D97706]/35 text-[#92400E]'
            }`}
          >
            <div className="flex items-start sm:items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <p className="text-sm font-bold tabular-nums">
                  Kết quả Part 1: {gradingSummary.correctIds.length}/{gradingSummary.total} câu
                  đúng ({gradingSummary.pct}%)
                </p>
                <p className="text-xs opacity-90 mt-0.5">
                  {canSyncCloud && assignment.status === 'open'
                    ? 'Điểm và các từ đã thuộc đã được lưu gửi về cô giáo.'
                    : 'Kết quả đã được lưu vào tiến độ học của bạn.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {gradingSummary.missedItems.length > 0 && onPracticeMissed && (
                <button
                  type="button"
                  onClick={() => onPracticeMissed(gradingSummary.missedItems)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-lg transition-colors whitespace-nowrap"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Ôn {gradingSummary.missedItems.length} từ chưa đúng</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#182945] bg-white/80 hover:bg-white border border-black/10 rounded-lg transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Làm lại</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Numbered Part 1 Sheet */}
      <div
        className={`rounded-2xl border p-5 sm:p-7 ${
          printPreview
            ? 'bg-white border-slate-300 shadow-none'
            : 'bg-[#FFFDF8] border-[#E6DEC8]'
        }`}
      >
        <ReviewPart1Dictation
          pack={pack}
          answers={answers}
          onChangeAnswer={handleChangeAnswer}
          checked={checked}
          showAnswerKey={showAnswerKey}
          printPreview={printPreview}
          showBoardTags={false}
        />

        {/* Bottom Action Footer */}
        <div className="no-print mt-6 pt-4 border-t border-[#EAE2CF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#5A6577]">
            {printPreview && (
              <button
                type="button"
                onClick={() => setShowAnswerKey((prev) => !prev)}
                className="font-semibold text-[#1769AA] hover:underline"
              >
                {showAnswerKey ? 'Ẩn đáp án in' : 'Hiện đáp án trên bản in'}
              </button>
            )}
            {onSwitchToStepByStep && (
              <button
                type="button"
                onClick={onSwitchToStepByStep}
                className="font-semibold text-[#1769AA] hover:underline"
              >
                Chuyển sang luyện nghe từng từ →
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 self-end sm:self-auto">
            {answeredCount > 0 && !checked && (
              <button
                type="button"
                onClick={handleResetAll}
                className="px-3.5 py-2.5 text-xs font-semibold text-[#5A6577] hover:text-[#182945] bg-[#F5EFE2] hover:bg-[#EDE4D2] rounded-xl transition-colors whitespace-nowrap"
              >
                Xóa làm lại
              </button>
            )}
            <button
              type="button"
              onClick={handleSubmit}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{checked ? 'Chấm lại bài Part 1' : 'Nộp bài & Chấm điểm Part 1'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
