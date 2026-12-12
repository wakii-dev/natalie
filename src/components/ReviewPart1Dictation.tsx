import { CheckCircle2, Volume2, XCircle } from 'lucide-react';
import { DictationItem, DictationPack } from '../data/flyersReviewData';
import { checkDictationAnswer, speakEnglish } from '../utils/answerMatch';

interface ReviewPart1DictationProps {
  pack: DictationPack;
  answers: Record<string, string>;
  onChangeAnswer: (id: string, value: string) => void;
  checked: boolean;
  showAnswerKey: boolean;
  printPreview: boolean;
  showBoardTags: boolean;
}

function getExpectedSuffix(item: DictationItem): string {
  const lowerAns = item.answer.toLowerCase();
  const lowerPrefix = item.prefix.toLowerCase();
  if (lowerAns.startsWith(lowerPrefix)) {
    return item.answer.slice(item.prefix.length);
  }
  return item.answer;
}

export function ReviewPart1Dictation({
  pack,
  answers,
  onChangeAnswer,
  checked,
  showAnswerKey,
  printPreview,
  showBoardTags,
}: ReviewPart1DictationProps) {
  const showCombinedGroups = pack.id === 'dec6-both';

  const renderRow = (item: DictationItem, index: number) => {
    const numLabel = String(index + 1).padStart(2, '0');
    const userVal = answers[item.id] ?? '';
    const isCorrect = checked ? checkDictationAnswer(item, userVal) : false;
    const suffix = getExpectedSuffix(item);
    const printPrefix = item.answer === 'so' ? 'so' : item.prefix;

    return (
      <div
        key={item.id}
        className={`print-avoid-break flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2 border-b last:border-b-0 ${
          printPreview ? 'border-slate-200' : 'border-[#DCE7F5]'
        }`}
      >
        <div
          className={`flex flex-wrap items-baseline gap-x-1.5 min-w-0 flex-1 font-worksheet text-[15px] leading-relaxed ${
            printPreview ? 'text-slate-900' : 'text-[#0F2744]'
          }`}
        >
          <span className="font-mono tabular-nums text-[13px] font-semibold text-[#64748B] mr-0.5">
            {numLabel}.
          </span>
          <span>{item.vi}:</span>

          {printPreview ? (
            <span className="inline-flex items-baseline ml-1">
              <span className="font-semibold text-rose-700">{printPrefix}</span>
              <span className="inline-block min-w-[150px] sm:min-w-[180px] border-b border-rose-700/80 px-1.5 text-slate-900 font-medium">
                {showAnswerKey ? (
                  <span className="text-blue-800 font-semibold">
                    {item.answer === 'so' ? '' : suffix}
                  </span>
                ) : (
                  '\u00A0'
                )}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-baseline ml-1 flex-wrap gap-1.5">
              <span className="inline-flex items-baseline">
                <span className="font-semibold text-[#D44D68] select-none">
                  {item.prefix}
                </span>
                <input
                  type="text"
                  value={userVal}
                  onChange={(e) => onChangeAnswer(item.id, e.target.value)}
                  aria-label={`Câu ${numLabel}: ${item.vi}`}
                  placeholder="..."
                  autoComplete="off"
                  spellCheck={false}
                  className={`w-40 sm:w-48 border-b bg-transparent px-1.5 py-0.5 text-[15px] font-medium focus:outline-none transition-colors ${
                    checked
                      ? isCorrect
                        ? 'border-[#059669] text-[#047857] bg-[#ECFDF5]'
                        : 'border-[#D44D68] text-[#9F1D3B] bg-[#FDECF0]/60'
                      : 'border-[#D44D68]/70 text-[#0F2744] focus:border-[#0EA5E9] focus:bg-[#EFF6FF]'
                  }`}
                />
              </span>

              {checked && (
                <span
                  className={`inline-flex items-center gap-1 text-xs font-sans font-semibold ml-1 ${
                    isCorrect ? 'text-[#059669]' : 'text-[#D44D68]'
                  }`}
                >
                  {isCorrect ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Đúng</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Đáp án: {item.answer}</span>
                    </>
                  )}
                </span>
              )}

              {!checked && showAnswerKey && (
                <span className="text-xs font-sans font-semibold text-[#0284C7] ml-1">
                  → {item.answer}
                </span>
              )}
            </span>
          )}
        </div>

        <div className="no-print flex items-center gap-2 shrink-0">
          {!printPreview && showBoardTags && (
            <span className="text-[11px] text-[#64748B] font-sans">{item.boardTag}</span>
          )}
          {!printPreview && (
            <button
              type="button"
              onClick={() => speakEnglish(item.answer)}
              title={`Nghe phát âm: ${item.answer}`}
              aria-label={`Nghe phát âm câu ${numLabel}`}
              className="p-1.5 rounded-lg text-[#0369A1] bg-[#E0F2FE]/60 hover:bg-[#BAE6FD] transition-colors"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <section aria-labelledby="part1-heading" className="space-y-4">
      <div
        className={`border-b pb-2.5 ${
          printPreview ? 'border-slate-300' : 'border-[#DCE7F5]'
        }`}
      >
        <h2
          id="part1-heading"
          className={`font-worksheet text-lg font-bold tracking-wide uppercase ${
            printPreview ? 'text-blue-800' : 'text-[#0284C7]'
          }`}
        >
          PART 1. VOCABULARY DICTATION
        </h2>
        <p
          className={`font-worksheet italic text-sm mt-0.5 ${
            printPreview ? 'text-slate-600' : 'text-[#5A6577]'
          }`}
        >
          Viết từ hoặc cụm từ tiếng Anh ứng với nghĩa tiếng Việt. Hai chữ cái đầu tiên đã được gợi ý sẵn (gõ phần đuôi hoặc cả từ đều đúng).
        </p>
      </div>

      {showCombinedGroups && !printPreview && showBoardTags ? (
        <div className="space-y-6">
          <div>
            <div className="no-print flex items-center justify-between text-xs font-semibold text-[#64748B] pb-2 border-b border-[#DCE7F5] mb-2">
              <span>Bảng 1 · Chính tả 4 dòng (Sunday, Dec 6 · Sách ôn tập: 9, 10, 11, 12, 18)</span>
              <span className="font-mono tabular-nums">01–18</span>
            </div>
            <div>{pack.items.slice(0, 18).map((item, idx) => renderRow(item, idx))}</div>
          </div>

          <div>
            <div className="no-print flex items-center justify-between text-xs font-semibold text-[#64748B] pb-2 border-b border-[#DCE7F5] mb-2">
              <span>Bảng 2 · Words theo hình mẫu (Sunday, Dec 6)</span>
              <span className="font-mono tabular-nums">19–48</span>
            </div>
            <div>{pack.items.slice(18).map((item, idx) => renderRow(item, idx + 18))}</div>
          </div>
        </div>
      ) : (
        <div>{pack.items.map((item, idx) => renderRow(item, idx))}</div>
      )}
    </section>
  );
}
