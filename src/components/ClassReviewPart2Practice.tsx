import { useMemo, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { VocabItem } from '../data/flyersDecks';
import { ClassLesson } from '../utils/firestoreSync';
import { checkSimpleAnswer } from '../utils/answerMatch';
import {
  GeneratedClassPart2Data,
  buildClassPart2Exercises,
} from '../utils/part2Generator';

export type ClassPart2ExerciseData = GeneratedClassPart2Data;

export function buildClassScopedPart2Data(
  items: Array<VocabItem & { sourceLabel: string }>,
  lessons: ClassLesson[] = []
): ClassPart2ExerciseData {
  return buildClassPart2Exercises(items, lessons);
}

export function gradeClassScopedPart2(
  data: ClassPart2ExerciseData,
  answers: Record<string, string>
): { correct: number; total: number } {
  let correct = 0;

  for (const v of data.verbs) {
    const extraAccept = v.v1 === 'travel' ? ['traveled'] : undefined;
    if (checkSimpleAnswer(answers[v.id] ?? '', v.v2, extraAccept)) {
      correct += 1;
    }
  }

  for (const p of data.pairs) {
    const val = answers[p.id] ?? '';
    const lowerAns = p.answer.toLowerCase();
    const lowerPrefix = p.prefix.toLowerCase();
    const suffix = lowerAns.startsWith(lowerPrefix)
      ? p.answer.slice(p.prefix.length)
      : p.answer;
    if (
      checkSimpleAnswer(val, suffix, [p.answer, ...(p.acceptAnswers ?? [])]) ||
      checkSimpleAnswer(p.prefix + val, p.answer, p.acceptAnswers)
    ) {
      correct += 1;
    }
  }

  for (const b of data.blanks) {
    if (checkSimpleAnswer(answers[b.id] ?? '', b.answer, b.acceptAnswers)) {
      correct += 1;
    }
  }

  for (const c of data.choices) {
    if ((answers[c.id] ?? '') === c.answer) {
      correct += 1;
    }
  }

  for (const s of data.sentences) {
    if (checkSimpleAnswer(answers[s.id] ?? '', s.answer)) {
      correct += 1;
    }
  }

  for (const t of data.translations) {
    if (checkSimpleAnswer(answers[t.id] ?? '', t.answer, t.acceptAnswers)) {
      correct += 1;
    }
  }

  return {
    correct,
    total: data.totalQuestions,
  };
}

interface ClassReviewPart2PracticeProps {
  classNameLabel: string;
  data: ClassPart2ExerciseData;
  answers: Record<string, string>;
  onChangeAnswer: (id: string, value: string) => void;
  checked: boolean;
  showAnswerKey: boolean;
  printPreview: boolean;
  showSourceTags: boolean;
}

export function ClassReviewPart2Practice({
  classNameLabel,
  data,
  answers,
  onChangeAnswer,
  checked,
  showAnswerKey,
  printPreview,
  showSourceTags,
}: ClassReviewPart2PracticeProps) {
  const [focusedBlankId, setFocusedBlankId] = useState<string | null>(null);

  const blankIds = useMemo(() => data.blanks.map((b) => b.id), [data.blanks]);

  const sectionLetters = useMemo(() => {
    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    let idx = 0;
    return {
      verbs: data.verbs.length > 0 ? letters[idx++] : '',
      pairs: data.pairs.length > 0 ? letters[idx++] : '',
      blanks: data.blanks.length > 0 ? letters[idx++] : '',
      choices: data.choices.length > 0 ? letters[idx++] : '',
      sentences: data.sentences.length > 0 ? letters[idx++] : '',
      translations: data.translations.length > 0 ? letters[idx++] : '',
    };
  }, [data]);

  const handleWordBankClick = (word: string) => {
    if (printPreview || blankIds.length === 0) return;
    if (focusedBlankId && blankIds.includes(focusedBlankId)) {
      onChangeAnswer(focusedBlankId, word);
      return;
    }
    const firstEmpty = blankIds.find((id) => !(answers[id] ?? '').trim());
    const targetId = firstEmpty ?? blankIds[0];
    if (targetId) {
      onChangeAnswer(targetId, word);
      setFocusedBlankId(targetId);
    }
  };

  if (data.totalQuestions === 0) {
    return (
      <section aria-labelledby="part2-class-heading" className="space-y-2 py-4">
        <h2
          id="part2-class-heading"
          className="font-worksheet text-lg font-bold tracking-wide uppercase text-[#1769AA]"
        >
          PART 2. VOCABULARY PRACTICE
        </h2>
        <p className="text-sm text-[#64748B]">
          Chưa đủ từ vựng hoặc câu ví dụ trong giáo án của lớp {classNameLabel} để tạo bài tập vận
          dụng. Cô giáo có thể bổ sung từ vựng và câu ví dụ trong phần Giáo án Lesson.
        </p>
      </section>
    );
  }

  return (
    <section aria-labelledby="part2-class-heading" className="space-y-8">
      <div
        className={`border-b pb-2.5 ${
          printPreview ? 'border-slate-300' : 'border-[#E6DEC8]'
        }`}
      >
        <h2
          id="part2-class-heading"
          className={`font-worksheet text-lg font-bold tracking-wide uppercase ${
            printPreview ? 'text-blue-800' : 'text-[#1769AA]'
          }`}
        >
          PART 2. VOCABULARY PRACTICE · {classNameLabel}
        </h2>
        <p
          className={`font-worksheet italic text-sm mt-0.5 ${
            printPreview ? 'text-slate-600' : 'text-[#475569]'
          }`}
        >
          Bài tập vận dụng theo chuẩn Ms.Như tạo trực tiếp từ giáo án và từ vựng lớp {classNameLabel}.
        </p>
      </div>

      {/* SECTION: PAST SIMPLE VERBS */}
      {data.verbs.length > 0 && (
        <div className="space-y-3 print-avoid-break">
          <div>
            <h3 className="font-worksheet text-[15px] font-bold text-[#182945]">
              Exercise {sectionLetters.verbs}. Write the Past Simple (V2) form of each verb.
            </h3>
            <p className="font-worksheet italic text-[13px] text-[#475569]">
              Viết dạng quá khứ (V2) của các động từ đã học trong giáo án lớp.
            </p>
          </div>

          <div
            className={`grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 border-t pt-2 ${
              printPreview ? 'border-slate-200' : 'border-[#E6DEC8]'
            }`}
          >
            {data.verbs.map((item, idx) => {
              const val = answers[item.id] ?? '';
              const num = String(idx + 1).padStart(2, '0');
              const extraAccept = item.v1 === 'travel' ? ['traveled'] : undefined;
              const isCorrect = checked ? checkSimpleAnswer(val, item.v2, extraAccept) : false;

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
                    {printPreview ? (
                      <span className="inline-block min-w-[100px] border-b border-slate-700 px-1.5 text-center font-medium">
                        {showAnswerKey ? (
                          <span className="text-blue-800 font-semibold">{item.v2}</span>
                        ) : (
                          '\u00A0'
                        )}
                      </span>
                    ) : (
                      <span className="inline-flex items-baseline gap-1">
                        <input
                          type="text"
                          value={val}
                          onChange={(e) => onChangeAnswer(item.id, e.target.value)}
                          placeholder="..."
                          autoComplete="off"
                          spellCheck={false}
                          className={`w-28 border-b bg-transparent px-1.5 py-0.5 text-[15px] font-medium focus:outline-none transition-colors ${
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
                                <span>{item.v2}</span>
                              </>
                            )}
                          </span>
                        )}
                        {!checked && showAnswerKey && (
                          <span className="text-xs font-sans font-semibold text-[#1769AA]">
                            ({item.v2})
                          </span>
                        )}
                      </span>
                    )}
                    <span className="text-xs font-sans text-[#64748B]">({item.vi})</span>
                  </div>
                  {!printPreview && showSourceTags && (
                    <span className="no-print text-[11px] font-sans text-[#94A3B8]">
                      {item.sourceLabel}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION: SYNONYMS & ANTONYMS */}
      {data.pairs.length > 0 && (
        <div className="space-y-3 print-avoid-break">
          <div>
            <h3 className="font-worksheet text-[15px] font-bold text-[#182945]">
              Exercise {sectionLetters.pairs}. Complete the Synonym (~ / =) or Antonym (&gt;&lt;) pairs.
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
            {data.pairs.map((item, idx) => {
              const val = answers[item.id] ?? '';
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
                            onChange={(e) => onChangeAnswer(item.id, e.target.value)}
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
      )}

      {/* SECTION: WORD BANK FILL IN THE BLANKS */}
      {data.blanks.length > 0 && (
        <div className="space-y-3">
          <div>
            <h3 className="font-worksheet text-[15px] font-bold text-[#182945]">
              Exercise {sectionLetters.blanks}. Fill in each blank with a suitable word from the Word Bank.
            </h3>
            <p className="font-worksheet italic text-[13px] text-[#475569]">
              Chọn từ thích hợp trong Word Bank để điền vào chỗ trống (bấm vào từ để điền nhanh).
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
                {data.wordBank.map((w, i) => (
                  <span key={`${w}-${i}`} className="whitespace-nowrap">
                    {w}
                    {i < data.wordBank.length - 1 ? (
                      <span className="text-slate-300 ml-3">/</span>
                    ) : (
                      ''
                    )}
                  </span>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {data.wordBank.map((w, i) => (
                  <button
                    key={`${w}-${i}`}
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
            {data.blanks.map((item, idx) => {
              const num = String(idx + 1).padStart(2, '0');
              const val = answers[item.id] ?? '';
              const isCorrect = checked
                ? checkSimpleAnswer(val, item.answer, item.acceptAnswers)
                : false;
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
                      {printPreview ? (
                        <span className="inline-block min-w-[100px] border-b border-slate-700 px-1.5 text-center font-medium">
                          {showAnswerKey ? (
                            <span className="text-blue-800 font-semibold">{item.answer}</span>
                          ) : (
                            '\u00A0'
                          )}
                        </span>
                      ) : (
                        <span className="inline-flex items-baseline gap-1">
                          <input
                            type="text"
                            value={val}
                            onFocus={() => setFocusedBlankId(item.id)}
                            onChange={(e) => onChangeAnswer(item.id, e.target.value)}
                            placeholder="..."
                            autoComplete="off"
                            spellCheck={false}
                            className={`w-32 border-b bg-transparent px-1.5 py-0.5 text-[15px] font-medium focus:outline-none transition-colors ${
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
                      <span>{item.after}</span>
                      <span className="ml-2 text-xs font-sans text-[#64748B]">
                        ({item.viHint})
                      </span>
                    </div>
                    {!printPreview && showSourceTags && (
                      <span className="no-print text-[11px] font-sans text-[#94A3B8] shrink-0">
                        {item.sourceLabel}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION: MULTIPLE CHOICE (GRAMMAR & CONTEXT) */}
      {data.choices.length > 0 && (
        <div className="space-y-3">
          <div>
            <h3 className="font-worksheet text-[15px] font-bold text-[#182945]">
              Exercise {sectionLetters.choices}. Choose the best option (A, B, C, or D).
            </h3>
            <p className="font-worksheet italic text-[13px] text-[#475569]">
              Chọn đáp án đúng về ngữ pháp và ngữ cảnh sử dụng từ trong bài học.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
            {data.choices.map((item, idx) => {
              const selected = answers[item.id] ?? '';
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
                    {!printPreview && showSourceTags && (
                      <span className="no-print text-[11px] font-sans text-[#94A3B8] shrink-0">
                        {item.sourceLabel}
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
                        btnStyle = 'border-[#1769AA] bg-[#E8F3FC] text-[#0E4C80] font-semibold';
                      } else if (checked && isRightOpt) {
                        btnStyle = 'border-[#158D64] bg-[#E7F7EF] text-[#0F694A] font-semibold';
                      } else if (checked && isSelected && !isRightOpt) {
                        btnStyle = 'border-[#D44D68] bg-[#FDECF0] text-[#9F1D3B]';
                      }

                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => onChangeAnswer(item.id, opt)}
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
      )}

      {/* SECTION: SENTENCE ORDERING */}
      {data.sentences.length > 0 && (
        <div className="space-y-3 print-avoid-break">
          <div>
            <h3 className="font-worksheet text-[15px] font-bold text-[#182945]">
              Exercise {sectionLetters.sentences}. Reorder the words to make a complete sentence.
            </h3>
            <p className="font-worksheet italic text-[13px] text-[#475569]">
              Sắp xếp các từ gợi ý thành câu tiếng Anh hoàn chỉnh theo mẫu câu trong bài học.
            </p>
          </div>

          <div className="space-y-3 pt-1">
            {data.sentences.map((item, idx) => {
              const val = answers[item.id] ?? '';
              const num = String(idx + 1).padStart(2, '0');
              const isCorrect = checked ? checkSimpleAnswer(val, item.answer) : false;

              return (
                <div
                  key={item.id}
                  className={`print-avoid-break py-2 border-b space-y-1.5 font-worksheet text-[15px] ${
                    printPreview ? 'border-slate-100' : 'border-[#EAE2CF]'
                  }`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <span className="font-mono tabular-nums text-xs font-semibold text-[#64748B] mr-1.5">
                        {num}.
                      </span>
                      <span className="text-[#182945] font-medium">{item.scrambled}</span>
                      {item.endingMark && (
                        <span className="text-xs font-mono text-[#64748B] ml-1.5">
                          ({item.endingMark})
                        </span>
                      )}
                      <span className="text-[#64748B] italic text-sm ml-2">({item.viHint})</span>
                    </div>
                    {!printPreview && showSourceTags && (
                      <span className="no-print text-[11px] font-sans text-[#94A3B8] shrink-0">
                        {item.sourceLabel}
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
                        onChange={(e) => onChangeAnswer(item.id, e.target.value)}
                        placeholder="Viết lại câu hoàn chỉnh..."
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
                              <span>Đáp án chuẩn: {item.answer}</span>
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
      )}

      {/* SECTION: TRANSLATION */}
      {data.translations.length > 0 && (
        <div className="space-y-3 print-break-before">
          <div>
            <h3 className="font-worksheet text-[15px] font-bold text-[#182945]">
              Exercise {sectionLetters.translations}. Translate these sentences into English.
            </h3>
            <p className="font-worksheet italic text-[13px] text-[#475569]">
              Dịch các câu sau sang tiếng Anh dựa trên từ vựng và cấu trúc đã học.
            </p>
          </div>

          <div className="space-y-3 pt-1">
            {data.translations.map((item, idx) => {
              const val = answers[item.id] ?? '';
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
                    {!printPreview && showSourceTags && (
                      <span className="no-print text-[11px] font-sans text-[#94A3B8] shrink-0">
                        {item.sourceLabel}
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
                        onChange={(e) => onChangeAnswer(item.id, e.target.value)}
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
      )}
    </section>
  );
}
