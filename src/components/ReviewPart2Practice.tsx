import { useMemo, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { ClassLevel, getPart2DataForClass } from '../data/flyersReviewData';
import { checkSimpleAnswer } from '../utils/answerMatch';

interface ReviewPart2PracticeProps {
  classLevel: ClassLevel;
  answers: Record<string, string>;
  onChangeAnswer: (id: string, value: string) => void;
  checked: boolean;
  showAnswerKey: boolean;
  printPreview: boolean;
  showBoardTags: boolean;
}

export function ReviewPart2Practice({
  classLevel,
  answers,
  onChangeAnswer,
  checked,
  showAnswerKey,
  printPreview,
  showBoardTags,
}: ReviewPart2PracticeProps) {
  const { verbs, pairs, blanks, choices, translations, wordBank } = useMemo(
    () => getPart2DataForClass(classLevel),
    [classLevel]
  );

  const [focusedBlankId, setFocusedBlankId] = useState<string | null>(null);

  const allBlankInputIds = useMemo(() => {
    const ids: string[] = [];
    for (const b of blanks) {
      ids.push(`blank-${b.id}-1`);
      if (b.secondAnswer) {
        ids.push(`blank-${b.id}-2`);
      }
    }
    return ids;
  }, [blanks]);

  const handleWordBankClick = (word: string) => {
    if (printPreview) return;
    if (focusedBlankId && allBlankInputIds.includes(focusedBlankId)) {
      onChangeAnswer(focusedBlankId, word);
      return;
    }
    const firstEmpty = allBlankInputIds.find((id) => !(answers[id] ?? '').trim());
    const targetId = firstEmpty ?? allBlankInputIds[0];
    if (targetId) {
      onChangeAnswer(targetId, word);
      setFocusedBlankId(targetId);
    }
  };

  const renderBlankInput = (
    id: string,
    expected: string,
    acceptAnswers?: string[],
    widthClass = 'w-32',
    onFocusOverride?: () => void
  ) => {
    const val = answers[id] ?? '';
    const isCorrect = checked ? checkSimpleAnswer(val, expected, acceptAnswers) : false;

    if (printPreview) {
      return (
        <span className="inline-block min-w-[100px] border-b border-slate-700 px-1.5 text-center font-medium">
          {showAnswerKey ? (
            <span className="text-blue-800 font-semibold">{expected}</span>
          ) : (
            '\u00A0'
          )}
        </span>
      );
    }

    return (
      <span className="inline-flex items-baseline gap-1">
        <input
          type="text"
          value={val}
          onFocus={onFocusOverride}
          onChange={(e) => onChangeAnswer(id, e.target.value)}
          placeholder="..."
          autoComplete="off"
          spellCheck={false}
          className={`${widthClass} border-b bg-transparent px-1.5 py-0.5 text-[15px] font-medium focus:outline-none transition-colors ${
            checked
              ? isCorrect
                ? 'border-[#158D64] text-[#0F694A] bg-[#E7F7EF]/60'
                : 'border-[#D44D68] text-[#9F1D3B] bg-[#FDECF0]/60'
              : 'border-[#94A3B8] text-[#182945] focus:border-[#1769AA] focus:bg-[#EEF6FD]/50'
          }`}
        />
        {checked && (
          <span
            className={`inline-flex items-center gap-0.5 text-xs font-sans font-semibold ${
              isCorrect ? 'text-[#158D64]' : 'text-[#D44D68]'
            }`}
          >
            {isCorrect ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <>
                <XCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{expected}</span>
              </>
            )}
          </span>
        )}
        {!checked && showAnswerKey && (
          <span className="text-xs font-sans font-semibold text-[#1769AA]">
            ({expected})
          </span>
        )}
      </span>
    );
  };

  return (
    <section aria-labelledby="part2-heading" className="space-y-8">
      <div
        className={`border-b pb-2.5 ${
          printPreview ? 'border-slate-300' : 'border-[#E6DEC8]'
        }`}
      >
        <h2
          id="part2-heading"
          className={`font-worksheet text-lg font-bold tracking-wide uppercase ${
            printPreview ? 'text-blue-800' : 'text-[#1769AA]'
          }`}
        >
          PART 2. VOCABULARY PRACTICE
        </h2>
        <p
          className={`font-worksheet italic text-sm mt-0.5 ${
            printPreview ? 'text-slate-600' : 'text-[#475569]'
          }`}
        >
          {classLevel === 'A'
            ? 'Unit 1 & Unit 2 · Vận dụng chia động từ V2, đồng/trái nghĩa, điền từ, trắc nghiệm phân biệt bẫy và dịch câu.'
            : 'Unit 1, Unit 2 & Unit 4 · Vận dụng chia động từ V2, đồng/trái nghĩa, điền từ, trắc nghiệm phân biệt bẫy và dịch câu.'}
        </p>
      </div>

      {/* SECTION A: IRREGULAR & PAST VERBS */}
      <div className="space-y-3 print-avoid-break">
        <div>
          <h3 className="font-worksheet text-[15px] font-bold text-[#182945]">
            Exercise A. Write the Past Simple (V2) form of each verb.
          </h3>
          <p className="font-worksheet italic text-[13px] text-[#475569]">
            Viết dạng quá khứ (V2) của các động từ sau.
          </p>
        </div>

        <div
          className={`grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 border-t pt-2 ${
            printPreview ? 'border-slate-200' : 'border-[#E6DEC8]'
          }`}
        >
          {verbs.map((item, idx) => {
            const inputId = `verb-${item.id}`;
            const num = String(idx + 1).padStart(2, '0');
            const extraAccept = item.v1 === 'travel' ? ['traveled'] : undefined;
            return (
              <div
                key={item.id}
                className={`flex flex-wrap items-baseline justify-between gap-2 py-1.5 border-b font-worksheet text-[15px] ${
                  printPreview ? 'border-slate-100' : 'border-[#EAE2CF]'
                }`}
              >
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="font-mono tabular-nums text-xs font-semibold text-[#64748B]">
                    {num}.
                  </span>
                  <span className="font-semibold text-[#182945]">{item.v1}</span>
                  <span className="text-[#94A3B8]">→</span>
                  {renderBlankInput(inputId, item.v2, extraAccept, 'w-28')}
                  <span className="text-xs font-sans text-[#64748B]">({item.vi})</span>
                </div>
                {!printPreview && showBoardTags && (
                  <span className="no-print text-[11px] font-sans text-[#94A3B8]">
                    {item.boardSource}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION B: SYNONYMS & ANTONYMS */}
      <div className="space-y-3 print-avoid-break">
        <div>
          <h3 className="font-worksheet text-[15px] font-bold text-[#182945]">
            Exercise B. Complete the Synonym (~ / =) or Antonym (&gt;&lt;) pairs.
          </h3>
          <p className="font-worksheet italic text-[13px] text-[#475569]">
            Điền từ đồng nghĩa (~ / =) hoặc trái nghĩa (&gt;&lt;) dựa vào hai chữ cái gợi ý.
          </p>
        </div>

        <div
          className={`grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 border-t pt-2 ${
            printPreview ? 'border-slate-200' : 'border-[#E6DEC8]'
          }`}
        >
          {pairs.map((item, idx) => {
            const inputId = `pair-${item.id}`;
            const val = answers[inputId] ?? '';
            const num = String(idx + 1).padStart(2, '0');
            const lowerAns = item.answer.toLowerCase();
            const lowerPrefix = item.prefix.toLowerCase();
            const suffix = lowerAns.startsWith(lowerPrefix)
              ? item.answer.slice(item.prefix.length)
              : item.answer;
            const isCorrect = checked
              ? checkSimpleAnswer(val, suffix, [item.answer, ...(item.acceptAnswers ?? [])]) ||
                checkSimpleAnswer(item.prefix + val, item.answer, item.acceptAnswers)
              : false;

            return (
              <div
                key={item.id}
                className={`flex flex-wrap items-baseline justify-between gap-2 py-1.5 border-b font-worksheet text-[15px] ${
                  printPreview ? 'border-slate-100' : 'border-[#EAE2CF]'
                }`}
              >
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <span className="font-mono tabular-nums text-xs font-semibold text-[#64748B]">
                    {num}.
                  </span>
                  <span className="font-semibold text-[#182945]">{item.left}</span>
                  <span
                    className={`font-mono tabular-nums text-xs font-bold px-1 ${
                      item.relation === '><' ? 'text-[#D44D68]' : 'text-[#1769AA]'
                    }`}
                    title={item.relationLabel}
                  >
                    {item.relation}
                  </span>

                  {printPreview ? (
                    <span className="inline-flex items-baseline">
                      <span className="font-semibold text-rose-700">{item.prefix}</span>
                      <span className="inline-block min-w-[95px] border-b border-rose-700/80 px-1 font-medium">
                        {showAnswerKey ? (
                          <span className="text-blue-800 font-semibold">{suffix}</span>
                        ) : (
                          '\u00A0'
                        )}
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-baseline gap-1">
                      <span className="inline-flex items-baseline">
                        <span className="font-semibold text-[#D44D68] select-none">
                          {item.prefix}
                        </span>
                        <input
                          type="text"
                          value={val}
                          onChange={(e) => onChangeAnswer(inputId, e.target.value)}
                          placeholder="..."
                          autoComplete="off"
                          spellCheck={false}
                          className={`w-28 border-b bg-transparent px-1 py-0.5 text-[15px] font-medium focus:outline-none transition-colors ${
                            checked
                              ? isCorrect
                                ? 'border-[#158D64] text-[#0F694A] bg-[#E7F7EF]/60'
                                : 'border-[#D44D68] text-[#9F1D3B] bg-[#FDECF0]/60'
                              : 'border-[#D44D68]/70 text-[#182945] focus:border-[#1769AA] focus:bg-[#EEF6FD]/50'
                          }`}
                        />
                      </span>

                      {checked && (
                        <span
                          className={`inline-flex items-center gap-0.5 text-xs font-sans font-semibold ${
                            isCorrect ? 'text-[#158D64]' : 'text-[#D44D68]'
                          }`}
                        >
                          {isCorrect ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <>
                              <XCircle className="w-3.5 h-3.5" />
                              <span>{item.answer}</span>
                            </>
                          )}
                        </span>
                      )}

                      {!checked && showAnswerKey && (
                        <span className="text-xs font-sans font-semibold text-[#1769AA]">
                          ({item.answer})
                        </span>
                      )}
                    </span>
                  )}

                  <span className="text-xs font-sans text-[#64748B]">({item.vi})</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION C: FILL IN THE BLANKS WITH WORD BANK */}
      <div className="space-y-3">
        <div>
          <h3 className="font-worksheet text-[15px] font-bold text-[#182945]">
            Exercise C. Fill in each blank with a suitable word from the Word Bank.
          </h3>
          <p className="font-worksheet italic text-[13px] text-[#475569]">
            Chọn từ thích hợp trong khung để hoàn thành các câu sau (có thể bấm vào từ trong khung để điền nhanh).
          </p>
        </div>

        <div
          className={`border rounded-xl px-4 py-3 print-avoid-break ${
            printPreview
              ? 'border-slate-300 bg-slate-50/70'
              : 'border-[#E6DEC8] bg-[#FBF8F1]'
          }`}
        >
          <div className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-2">
            Word Bank
          </div>
          {printPreview ? (
            <div className="flex flex-wrap gap-x-4 gap-y-1 font-worksheet text-[14px] font-medium text-slate-800">
              {wordBank.map((w, i) => (
                <span key={w} className="whitespace-nowrap">
                  {w}
                  {i < wordBank.length - 1 ? <span className="text-slate-300 ml-3">/</span> : ''}
                </span>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {wordBank.map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => handleWordBankClick(w)}
                  className="px-2.5 py-1 text-xs sm:text-[13px] font-semibold text-[#182945] bg-[#FFFDF8] border border-[#D8CEB8] hover:border-[#1769AA] hover:text-[#1769AA] rounded-lg transition-colors"
                >
                  {w}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2.5 pt-1">
          {blanks.map((item, idx) => {
            const num = String(idx + 1).padStart(2, '0');
            const firstId = `blank-${item.id}-1`;
            const secondId = `blank-${item.id}-2`;
            return (
              <div
                key={item.id}
                className={`print-avoid-break py-2 border-b font-worksheet text-[15px] leading-relaxed ${
                  printPreview ? 'border-slate-100' : 'border-[#EAE2CF]'
                }`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#64748B] mr-1.5">
                      {num}.
                    </span>
                    <span>{item.before}</span>
                    {renderBlankInput(firstId, item.answer, item.acceptAnswers, 'w-28', () =>
                      setFocusedBlankId(firstId)
                    )}
                    <span>{item.after}</span>
                    {item.secondAnswer && (
                      <>
                        <span>{item.secondBefore}</span>
                        {renderBlankInput(secondId, item.secondAnswer, ['exciting'], 'w-28', () =>
                          setFocusedBlankId(secondId)
                        )}
                        <span>{item.secondAfter}</span>
                      </>
                    )}
                    <span className="ml-2 text-xs font-sans text-[#64748B]">({item.viHint})</span>
                  </div>
                  {!printPreview && showBoardTags && (
                    <span className="no-print text-[11px] font-sans text-[#94A3B8] shrink-0">
                      {item.boardSource}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION D: MULTIPLE CHOICE */}
      <div className="space-y-3">
        <div>
          <h3 className="font-worksheet text-[15px] font-bold text-[#182945]">
            Exercise D. Choose the best option (A, B, C, or D).
          </h3>
          <p className="font-worksheet italic text-[13px] text-[#475569]">
            Chọn đáp án đúng nhất để phân biệt nghĩa và cách dùng từ.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
          {choices.map((item, idx) => {
            const choiceId = `choice-${item.id}`;
            const selected = answers[choiceId] ?? '';
            const num = String(idx + 1).padStart(2, '0');
            const isCorrect = checked ? selected === item.answer : false;
            const letters = ['A', 'B', 'C', 'D'];

            return (
              <div
                key={item.id}
                className={`print-avoid-break border rounded-2xl p-4 space-y-2.5 ${
                  printPreview ? 'border-slate-200 bg-white' : 'border-[#E6DEC8] bg-[#FBF8F1]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-worksheet text-[15px] font-medium text-[#182945] leading-snug">
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#64748B] mr-1.5">
                      {num}.
                    </span>
                    {item.question}
                  </p>
                  {!printPreview && showBoardTags && (
                    <span className="no-print text-[11px] font-sans text-[#94A3B8] shrink-0">
                      {item.boardSource}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pl-3">
                  {item.options.map((opt, oIdx) => {
                    const isSelected = selected === opt;
                    const isRightOpt = opt === item.answer;

                    if (printPreview) {
                      return (
                        <div
                          key={opt}
                          className={`font-worksheet text-[14px] flex items-center gap-1.5 ${
                            showAnswerKey && isRightOpt
                              ? 'font-bold text-blue-800 underline'
                              : 'text-slate-800'
                          }`}
                        >
                          <span className="font-mono tabular-nums text-xs font-semibold">
                            {letters[oIdx]}.
                          </span>
                          <span>{opt}</span>
                        </div>
                      );
                    }

                    let btnStyle =
                      'bg-[#FFFDF8] border-[#E6DEC8] text-[#334155] hover:border-[#1769AA]/45';
                    if (isSelected && !checked) {
                      btnStyle =
                        'border-[#1769AA] bg-[#E8F3FC] text-[#0E4C80] font-semibold';
                    } else if (checked && isRightOpt) {
                      btnStyle =
                        'border-[#158D64] bg-[#E7F7EF] text-[#0F694A] font-semibold';
                    } else if (checked && isSelected && !isRightOpt) {
                      btnStyle = 'border-[#D44D68] bg-[#FDECF0] text-[#9F1D3B]';
                    }

                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => onChangeAnswer(choiceId, opt)}
                        className={`text-left px-3 py-2 rounded-xl border text-[13px] font-sans transition-colors flex items-center gap-1.5 ${btnStyle}`}
                      >
                        <span className="font-mono tabular-nums text-xs font-semibold shrink-0">
                          {letters[oIdx]}.
                        </span>
                        <span className="truncate">{opt}</span>
                      </button>
                    );
                  })}
                </div>

                {(checked || (!printPreview && showAnswerKey)) && (
                  <div className="pl-3 pt-1 text-xs font-sans flex items-start gap-1.5">
                    {checked ? (
                      isCorrect ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#158D64] shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-[#D44D68] shrink-0 mt-0.5" />
                      )
                    ) : null}
                    <span className={checked && !isCorrect ? 'text-[#9F1D3B]' : 'text-[#475569]'}>
                      {checked && !isCorrect ? `Đáp án: ${item.answer} · ` : ''}
                      {item.explanation}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION E: SENTENCE TRANSLATION */}
      <div className="space-y-3 print-break-before">
        <div>
          <h3 className="font-worksheet text-[15px] font-bold text-[#182945]">
            Exercise E. Translate these sentences into English.
          </h3>
          <p className="font-worksheet italic text-[13px] text-[#475569]">
            Dịch các câu sau sang tiếng Anh.
          </p>
        </div>

        <div className="space-y-3 pt-1">
          {translations.map((item, idx) => {
            const tId = `trans-${item.id}`;
            const val = answers[tId] ?? '';
            const num = String(idx + 1).padStart(2, '0');
            const isCorrect = checked
              ? checkSimpleAnswer(val, item.answer, item.acceptAnswers)
              : false;

            return (
              <div
                key={item.id}
                className={`print-avoid-break py-2 border-b space-y-1.5 font-worksheet text-[15px] ${
                  printPreview ? 'border-slate-100' : 'border-[#EAE2CF]'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#64748B] mr-1.5">
                      {num}.
                    </span>
                    <span className="text-[#182945] font-medium">{item.vi}</span>
                    {item.starter && (
                      <span className="text-[#64748B] italic text-sm ml-2">({item.starter})</span>
                    )}
                  </div>
                  {!printPreview && showBoardTags && (
                    <span className="no-print text-[11px] font-sans text-[#94A3B8] shrink-0">
                      {item.boardSource}
                    </span>
                  )}
                </div>

                {printPreview ? (
                  <div className="pl-6">
                    <div className="border-b border-slate-600 w-full min-h-[24px] text-blue-800 font-semibold">
                      {showAnswerKey ? item.answer : '\u00A0'}
                    </div>
                  </div>
                ) : (
                  <div className="pl-6 space-y-1">
                    <input
                      type="text"
                      value={val}
                      onChange={(e) => onChangeAnswer(tId, e.target.value)}
                      placeholder={
                        item.starter ? `${item.starter} ...` : 'Viết câu tiếng Anh hoàn chỉnh...'
                      }
                      autoComplete="off"
                      className={`w-full border-b bg-transparent px-1.5 py-1 text-[15px] focus:outline-none transition-colors ${
                        checked
                          ? isCorrect
                            ? 'border-[#158D64] text-[#0F694A] bg-[#E7F7EF]/60'
                            : 'border-[#D44D68] text-[#9F1D3B] bg-[#FDECF0]/60'
                          : 'border-[#94A3B8] text-[#182945] focus:border-[#1769AA] focus:bg-[#EEF6FD]/50'
                      }`}
                    />
                    {checked && (
                      <div
                        className={`flex items-center gap-1.5 text-xs font-sans font-semibold ${
                          isCorrect ? 'text-[#158D64]' : 'text-[#D44D68]'
                        }`}
                      >
                        {isCorrect ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Chính xác</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>Gợi ý đáp án: {item.answer}</span>
                          </>
                        )}
                      </div>
                    )}
                    {!checked && showAnswerKey && (
                      <div className="text-xs font-sans font-semibold text-[#1769AA]">
                        Đáp án: {item.answer}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
