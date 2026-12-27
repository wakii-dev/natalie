'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Check, Layers, Play, RotateCcw, Volume2 } from 'lucide-react';
import type { AssistantActionTrigger, BoardStep } from '../types/lessonKit';
import type { OfflineRewriteFeedback } from '../utils/passageCloze';
import { checkClozeAnswer, normalizeEnglishAnswer, parseClozeLine } from '../utils/passageCloze';
import type { CanDoStatus } from '../utils/studioStore';
import { AnalogClockBoard, InlineRewriteMarkup, TimelineBoard } from './WhiteboardDiagrams';

export type LegoSlotKey = 'S' | 'V' | 'OC' | null;
export type BoardFocusSection =
  | 'clock'
  | 'lego'
  | 'timeline'
  | 'rephrasing'
  | 'vocab'
  | 'dialogue'
  | 'dictation'
  | 'rewrite'
  | 'cues'
  | null;

interface InteractiveWhiteboardProps {
  kitId: string;
  step: BoardStep;
  activeTrigger: AssistantActionTrigger;
  activeBoardSection?: BoardFocusSection;
  highlightLego: boolean;
  focusedLegoSlot?: LegoSlotKey;
  showTimeline: boolean;
  showClock: boolean;
  showDictation: boolean;
  audioTrimActive?: boolean;
  roleplaySwapped: boolean;
  rewriteFeedback: OfflineRewriteFeedback | null;
  canDoStatus: CanDoStatus | null;
  audioPlaying: boolean;
  onPlayAudio: (text: string, slow?: boolean) => void;
  onDictationAttempt: (expected: string, typed: string, correct: boolean) => void;
  onRoleplayTurnDone: () => void;
  onSubmitRewrite: (sentence: string) => void;
  onSelectCanDo: (status: CanDoStatus) => void;
  onOpenGrammarUnit: (targetUnit: string) => void;
}

const PRIORITY_LABEL: Record<1 | 2 | 3, string> = {
  1: 'Ảnh Preview · English in Action',
  2: 'Ảnh Vocabulary · Speak Now',
  3: 'Tranh tình huống · Grammar in Use',
};

const MODIFIER_TONE: Record<'sky' | 'amber' | 'violet', string> = {
  sky: 'bg-sky-50 border-sky-200 text-sky-900',
  amber: 'bg-amber-50 border-amber-200 text-amber-900',
  violet: 'bg-violet-50 border-violet-200 text-violet-900',
};

export function InteractiveWhiteboard({
  kitId,
  step,
  activeTrigger,
  activeBoardSection = null,
  highlightLego,
  focusedLegoSlot = null,
  showTimeline,
  showClock,
  showDictation,
  audioTrimActive = false,
  roleplaySwapped,
  rewriteFeedback,
  canDoStatus,
  audioPlaying,
  onPlayAudio,
  onDictationAttempt,
  onRoleplayTurnDone,
  onSubmitRewrite,
  onSelectCanDo,
  onOpenGrammarUnit,
}: InteractiveWhiteboardProps) {
  const { board_display: d } = step;
  const sectionRefs = useRef<Partial<Record<Exclude<BoardFocusSection, null>, HTMLDivElement | null>>>({});

  useEffect(() => {
    if (!activeBoardSection) return;
    const node = sectionRefs.current[activeBoardSection];
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [activeBoardSection]);

  const focusClass = (section: Exclude<BoardFocusSection, null>) =>
    activeBoardSection === section
      ? 'ring-2 ring-indigo-300 border-indigo-400 shadow-md transition-all duration-300'
      : 'transition-all duration-300';
  const [dictationInput, setDictationInput] = useState('');
  const [dictationChecked, setDictationChecked] = useState<boolean | null>(null);
  const [clozeInputs, setClozeInputs] = useState<Record<string, string>>({});
  const [clozeChecked, setClozeChecked] = useState(false);
  const [rewriteText, setRewriteText] = useState('');
  const [assetMissing, setAssetMissing] = useState(false);
  const [showModifierLayer, setShowModifierLayer] = useState(false);
  const [localFocusSlot, setLocalFocusSlot] = useState<LegoSlotKey>(null);
  const [activeSubIdx, setActiveSubIdx] = useState<number | null>(null);
  const [activeAddIdx, setActiveAddIdx] = useState<number | null>(null);
  const [playingCueKey, setPlayingCueKey] = useState<string | null>(null);

  const effectiveFocusSlot = focusedLegoSlot || localFocusSlot;
  const effectiveShowModifiers = showModifierLayer || highlightLego;

  const parsedClozeLines = useMemo(
    () => (d.cloze_snippet || []).map((line) => parseClozeLine(line)),
    [d.cloze_snippet]
  );

  const publicImageSrc = useMemo(() => {
    if (!step.asset_path) return '';
    return step.asset_path.startsWith('public/')
      ? `/${step.asset_path.slice('public/'.length)}`
      : step.asset_path;
  }, [step.asset_path]);

  const handleCheckDictation = (e: React.FormEvent) => {
    e.preventDefault();
    const expected = d.trimmed_segment_for_dictation || '';
    if (!expected || !dictationInput.trim()) return;
    const isCorrect = normalizeEnglishAnswer(dictationInput) === normalizeEnglishAnswer(expected);
    setDictationChecked(isCorrect);
    onDictationAttempt(expected, dictationInput.trim(), isCorrect);
  };

  const handleCheckCloze = () => {
    setClozeChecked(true);
    parsedClozeLines.forEach((segments, lineIdx) => {
      segments.forEach((seg, segIdx) => {
        if (seg.type === 'blank' && seg.answer) {
          const key = `${lineIdx}-${segIdx}`;
          const typed = clozeInputs[key] || '';
          const ok = checkClozeAnswer(typed, seg.answer);
          if (!ok) {
            onDictationAttempt(seg.answer, typed, false);
          }
        }
      });
    });
  };

  const handleRewriteForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rewriteText.trim()) return;
    onSubmitRewrite(rewriteText.trim());
  };

  const handlePlayCueCard = (key: string, text: string) => {
    setPlayingCueKey(key);
    onPlayAudio(text, true);
    window.setTimeout(() => {
      setPlayingCueKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const isOcrSource = kitId.startsWith('ocr_');
  const shouldRenderClock = showClock || Boolean(d.clock_cue);
  const shouldRenderTimeline = showTimeline || Boolean(d.timeline_mode);

  const slotFocusClass = (slot: Exclude<LegoSlotKey, null>) => {
    if (!effectiveFocusSlot) return 'bg-white border-slate-200';
    if (effectiveFocusSlot === slot) {
      return 'bg-white border-indigo-500 ring-2 ring-indigo-200 scale-[1.03] shadow-sm';
    }
    return 'bg-white/60 border-slate-200 opacity-55';
  };

  return (
    <section
      aria-label="Bảng giảng tương tác"
      className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm min-h-[440px] flex flex-col gap-6"
    >
      {/* Editorial Header (Unboxed metadata, zero pills) */}
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-100">
        <div>
          <p className="text-xs font-medium text-slate-500">
            <span>{step.lesson_step.replace(/^\d+_/, '').replaceAll('_', ' ')}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{PRIORITY_LABEL[step.asset_priority]}</span>
            {isOcrSource && (
              <>
                <span className="mx-2" aria-hidden="true">·</span>
                <span className="text-indigo-700 font-semibold">Nguồn: Ảnh bảng lớp (OCR)</span>
              </>
            )}
          </p>
          <h1
            className="font-display text-2xl font-bold text-slate-900 mt-1"
            style={{ textWrap: 'balance' }}
          >
            {d.headline}
          </h1>
        </div>
        <span className="text-xs font-mono text-indigo-700">{activeTrigger}</span>
      </div>

      {/* Book Asset Slot (never shows a broken image) */}
      {publicImageSrc && !assetMissing && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
          <img
            src={publicImageSrc}
            alt={d.headline}
            onError={() => setAssetMissing(true)}
            className="w-full max-h-60 object-cover"
          />
        </div>
      )}
      {publicImageSrc && assetMissing && (
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
          <BookOpen className="w-4 h-4 shrink-0 text-slate-400" />
          <span>
            Chưa có file ảnh sách tại <code className="font-mono text-slate-800">{step.asset_path}</code>.
            Bảng đang dẫn bài trực tiếp bằng sơ đồ tương tác và gợi ý ngữ cảnh bên dưới.
          </span>
        </div>
      )}

      {/* Analog Clock Face (after / to + 1:40 -> 20 2 2 cue) */}
      {shouldRenderClock && (
        <div
          ref={(el) => {
            sectionRefs.current.clock = el;
          }}
          className={`rounded-xl ${focusClass('clock')}`}
        >
          <AnalogClockBoard
            initialCue={d.clock_cue}
            zoomHint={activeTrigger === 'DRAW_WHITEBOARD_CLOCK' && highlightLego}
            onPlayAudio={onPlayAudio}
          />
        </div>
      )}

      {/* Layered Lego S + V + O/C Block Decoder + 2x-Error Zoom */}
      {d.lego_segments && (
        <div
          ref={(el) => {
            sectionRefs.current.lego = el;
          }}
          className={`space-y-3 rounded-xl border p-5 ${focusClass('lego')} ${
            highlightLego ? 'border-indigo-300 bg-indigo-50/50' : 'border-slate-200 bg-slate-50/40'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-700">
              {effectiveFocusSlot
                ? 'Đang phóng to đúng 1 mảnh đang vướng (Safety Net)'
                : 'Tách khối Lego từng lớp (S + V + O/C)'}
            </p>
            {d.lego_segments.modifiers && d.lego_segments.modifiers.length > 0 && (
              <button
                type="button"
                onClick={() => setShowModifierLayer((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 hover:text-indigo-900"
              >
                <Layers className="w-3.5 h-3.5" />
                {effectiveShowModifiers ? 'Thu về lõi câu' : 'Chèn lớp bổ sung'}
              </button>
            )}
          </div>

          <p className="text-base sm:text-lg font-medium text-slate-900">{d.lego_segments.sentence}</p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <button
              type="button"
              onClick={() => setLocalFocusSlot((prev) => (prev === 'S' ? null : 'S'))}
              className={`rounded-lg border p-3 text-left transition-all ${slotFocusClass('S')}`}
            >
              <div className="text-[11px] font-semibold text-indigo-700">S · Chủ ngữ</div>
              <div className="text-sm font-semibold text-slate-900 mt-0.5">{d.lego_segments.S}</div>
            </button>
            <button
              type="button"
              onClick={() => setLocalFocusSlot((prev) => (prev === 'V' ? null : 'V'))}
              className={`rounded-lg border p-3 text-left transition-all ${slotFocusClass('V')}`}
            >
              <div className="text-[11px] font-semibold text-emerald-700">V · Động từ</div>
              <div className="text-sm font-semibold text-slate-900 mt-0.5">{d.lego_segments.V}</div>
            </button>
            <button
              type="button"
              onClick={() => setLocalFocusSlot((prev) => (prev === 'OC' ? null : 'OC'))}
              className={`rounded-lg border p-3 text-left transition-all ${slotFocusClass('OC')}`}
            >
              <div className="text-[11px] font-semibold text-amber-700">
                {d.lego_segments.O ? 'O · Tân ngữ' : 'C · Bổ ngữ'}
              </div>
              <div className="text-sm font-semibold text-slate-900 mt-0.5">
                {d.lego_segments.O || d.lego_segments.C}
              </div>
            </button>
          </div>

          {effectiveShowModifiers && d.lego_segments.modifiers && d.lego_segments.modifiers.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200/70">
              {d.lego_segments.modifiers.map((mod) => (
                <div
                  key={`${mod.label}-${mod.text}`}
                  className={`rounded-lg border px-3 py-1.5 text-xs ${
                    MODIFIER_TONE[mod.color || 'sky']
                  }`}
                >
                  <span className="font-semibold">{mod.label}:</span> {mod.text}
                </div>
              ))}
            </div>
          )}

          {d.lego_segments.modifier_note && (
            <p className="text-xs text-slate-600 pt-0.5">
              Mở rộng: <span className="font-medium text-slate-800">{d.lego_segments.modifier_note}</span>
            </p>
          )}
        </div>
      )}

      {/* Visual Timeline SVG Diagram (when interruption or career goals) */}
      {shouldRenderTimeline && (
        <div
          ref={(el) => {
            sectionRefs.current.timeline = el;
          }}
          className={`rounded-xl ${focusClass('timeline')}`}
        >
          <TimelineBoard initialMode={d.timeline_mode || 'career_goals'} />
        </div>
      )}

      {/* Guided Discovery Rephrasing Hints (English-first context clues, no instant Vietnamese dump) */}
      {d.rephrasing_hints && d.rephrasing_hints.length > 0 && (
        <div
          ref={(el) => {
            sectionRefs.current.rephrasing = el;
          }}
          className={`rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2 ${focusClass('rephrasing')}`}
        >
          <p className="text-xs font-semibold text-slate-700">
            Đoán nghĩa qua diễn đạt lại bằng tiếng Anh (Rephrasing)
          </p>
          <div className="divide-y divide-slate-200/70">
            {d.rephrasing_hints.map((hint) => (
              <div key={hint.term} className="py-2 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
                <span className="text-sm font-semibold text-slate-900">{hint.term}</span>
                <span className="text-xs sm:text-sm text-slate-600 italic">“{hint.english_clue}”</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Target Vocabulary List (clean unboxed text with audio triggers) */}
      {d.target_vocabulary && d.target_vocabulary.length > 0 && (
        <div
          ref={(el) => {
            sectionRefs.current.vocab = el;
          }}
          className={`space-y-2.5 rounded-xl p-2 -mx-2 ${focusClass('vocab')}`}
        >
          <h2 className="text-sm font-semibold text-slate-800">Cụm từ trọng tâm</h2>
          <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
            {d.target_vocabulary.map((phrase) => (
              <div key={phrase} className="flex items-center justify-between py-2.5">
                <span className="text-sm sm:text-base text-slate-900 font-medium">{phrase}</span>
                <button
                  type="button"
                  onClick={() => onPlayAudio(phrase, false)}
                  aria-label={`Nghe ${phrase}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Nghe
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Conversation Role-Play, Substitutions & Additions */}
      {d.dialogue_base && d.dialogue_base.length > 0 && (
        <div
          ref={(el) => {
            sectionRefs.current.dialogue = el;
          }}
          className={`space-y-4 rounded-xl p-2 -mx-2 ${focusClass('dialogue')}`}
        >
          <div className="space-y-2.5">
            {d.dialogue_base.map((line, i) => (
              <div
                key={i}
                className={`flex items-start justify-between gap-3 py-2.5 px-3 rounded-lg transition-colors ${
                  roleplaySwapped && i % 2 === 1
                    ? 'bg-indigo-50/60 border border-indigo-100'
                    : 'border-b border-slate-100 last:border-b-0'
                }`}
              >
                <div className="space-y-1">
                  <p className="text-sm sm:text-base text-slate-800 leading-relaxed">{line}</p>
                  {i === d.dialogue_base!.length - 1 && activeAddIdx !== null && d.dialogue_additions?.[activeAddIdx] && (
                    <p className="text-xs font-medium text-emerald-800">
                      + Mở rộng: {d.dialogue_additions[activeAddIdx]}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onPlayAudio(line.replace(/^[A-Za-z]+:\s*/, ''), false)}
                  aria-label={`Nghe dòng ${i + 1}`}
                  className="p-2 text-slate-500 hover:text-indigo-700 rounded-lg shrink-0"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          {d.substitution_slots && d.substitution_slots.length > 0 && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
              <p className="text-xs font-semibold text-slate-700">
                {roleplaySwapped
                  ? 'Biến thể đổi vai (Substitutions · Đã kích hoạt)'
                  : 'Chọn cụm thay thế khi đổi vai'}
              </p>
              <div className="flex flex-wrap gap-2">
                {d.substitution_slots.map((slot, idx) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setActiveSubIdx((prev) => (prev === idx ? null : idx))}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border text-left transition-colors ${
                      activeSubIdx === idx
                        ? 'border-indigo-700 bg-indigo-700 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-indigo-400'
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>

              {d.dialogue_additions && d.dialogue_additions.length > 0 && (
                <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
                  <p className="text-[11px] font-medium text-slate-500">Gợi ý mở rộng câu (Additions):</p>
                  <div className="flex flex-wrap gap-2">
                    {d.dialogue_additions.map((add, idx) => (
                      <button
                        key={add}
                        type="button"
                        onClick={() => setActiveAddIdx((prev) => (prev === idx ? null : idx))}
                        className={`px-3 py-1 text-xs rounded-md border text-left transition-colors ${
                          activeAddIdx === idx
                            ? 'border-emerald-700 bg-emerald-700 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-400'
                        }`}
                      >
                        + {add}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!roleplaySwapped && (
                <button
                  type="button"
                  onClick={onRoleplayTurnDone}
                  className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                >
                  <Play className="w-3.5 h-3.5" />
                  Hoàn thành lượt 1 &amp; đổi vai
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Language Booster & Just-in-time Grammar Bridge */}
      {d.qa_pairs && d.qa_pairs.length > 0 && (
        <div className="space-y-4">
          <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
            {d.qa_pairs.map((pair, idx) => (
              <div key={idx} className="py-3 space-y-1">
                <p className="text-sm font-semibold text-slate-900">{pair.ask}</p>
                <p className="text-sm text-indigo-800">{pair.answer}</p>
              </div>
            ))}
          </div>

          {d.just_in_time_grammar && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
              <p className="text-xs font-medium text-slate-500">{d.just_in_time_grammar.source}</p>
              <p className="text-sm font-semibold text-slate-900">
                {d.just_in_time_grammar.example_from_story}
              </p>
              <p className="text-sm text-indigo-800">{d.just_in_time_grammar.lego_rule}</p>
              <button
                type="button"
                onClick={() => onOpenGrammarUnit(d.just_in_time_grammar!.source)}
                className="mt-2 text-xs font-semibold text-indigo-700 underline underline-offset-4 hover:text-indigo-900"
              >
                Mở bài chẩn đoán ngữ pháp liên quan
              </button>
            </div>
          )}
        </div>
      )}

      {/* Audio Lab, Trimmed Segment Bar & Inline Dictation */}
      {(d.trimmed_segment_for_dictation || showDictation) && (
        <div
          ref={(el) => {
            sectionRefs.current.dictation = el;
          }}
          className={`rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-4 ${focusClass('dictation')}`}
        >
          {d.preview_guesses && d.preview_guesses.length > 0 && (
            <div className="space-y-1 pb-3 border-b border-slate-200">
              <p className="text-xs font-medium text-slate-500">Dự đoán trước khi nghe (Preview)</p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-sm text-slate-800">
                {d.preview_guesses.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            </div>
          )}

          {audioTrimActive && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-indigo-800">
                Đã cắt riêng đoạn câu khó (Timeline Segment Trim)
              </p>
              <div className="relative h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                <div className="absolute left-[18%] h-full bg-indigo-600 rounded-full w-[54%]" />
              </div>
              <div className="flex justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                <span>00:00</span>
                <span className="text-indigo-700 font-semibold">Đoạn đang lặp chậm (0.75x)</span>
                <span>00:18</span>
              </div>
            </div>
          )}

          {d.trimmed_segment_for_dictation && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={audioPlaying}
                  onClick={() => onPlayAudio(d.trimmed_segment_for_dictation!, false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-lg disabled:opacity-60 transition-colors"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Nghe câu (1x)
                </button>
                <button
                  type="button"
                  disabled={audioPlaying}
                  onClick={() => onPlayAudio(d.trimmed_segment_for_dictation!, true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg disabled:opacity-60 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Nghe chậm (0.75x)
                </button>
              </div>

              <form onSubmit={handleCheckDictation} className="space-y-2">
                <label htmlFor="wb-dictation-input" className="block text-xs font-medium text-slate-600">
                  Nghe và gõ lại đúng câu vừa nghe (Dictation)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="wb-dictation-input"
                    type="text"
                    value={dictationInput}
                    onChange={(e) => {
                      setDictationInput(e.target.value);
                      setDictationChecked(null);
                    }}
                    placeholder="Gõ câu tiếng Anh bạn nghe được..."
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shrink-0"
                  >
                    Kiểm tra
                  </button>
                </div>
                {dictationChecked !== null && (
                  <p className={`text-xs font-medium ${dictationChecked ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {dictationChecked
                      ? 'Chính xác hoàn toàn! Bạn đã bắt kịp cụm nối âm.'
                      : `Gần đúng rồi. Câu gốc: "${d.trimmed_segment_for_dictation}"`}
                  </p>
                )}
              </form>
            </div>
          )}
        </div>
      )}

      {/* Video Cloze Snippet */}
      {parsedClozeLines.length > 0 && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800">Điền khuyết hội thoại (Video Cloze)</h2>
            <button
              type="button"
              onClick={handleCheckCloze}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-lg"
            >
              Chấm bài điền
            </button>
          </div>
          <div className="space-y-3 text-sm sm:text-base text-slate-800 leading-8">
            {parsedClozeLines.map((segments, lineIdx) => (
              <p key={lineIdx}>
                {segments.map((seg, segIdx) => {
                  if (seg.type === 'text') return <span key={segIdx}>{seg.value}</span>;
                  const key = `${lineIdx}-${segIdx}`;
                  const val = clozeInputs[key] || '';
                  const ok = clozeChecked ? checkClozeAnswer(val, seg.answer || '') : null;
                  return (
                    <span key={segIdx} className="inline-flex items-baseline gap-1 mx-1">
                      <input
                        type="text"
                        value={val}
                        onChange={(e) => {
                          setClozeInputs((prev) => ({ ...prev, [key]: e.target.value }));
                          setClozeChecked(false);
                        }}
                        aria-label={`Chỗ trống ${seg.index}`}
                        placeholder="..."
                        className={`w-32 border-b-2 bg-white px-2 py-0.5 text-sm font-medium focus:outline-none ${
                          ok === true
                            ? 'border-emerald-600 text-emerald-800'
                            : ok === false
                            ? 'border-rose-500 text-rose-800'
                            : 'border-indigo-400 text-slate-900'
                        }`}
                      />
                      {ok === false && (
                        <span className="text-xs text-rose-700 font-medium">({seg.answer})</span>
                      )}
                    </span>
                  );
                })}
              </p>
            ))}
          </div>
        </div>
      )}

      {/* 5-Min Rewrite Notebook + 3-Layer Grader with Inline Error Underlines */}
      {d.rewrite_prompt && (
        <div
          ref={(el) => {
            sectionRefs.current.rewrite = el;
          }}
          className={`space-y-3 rounded-xl border border-slate-200 p-5 bg-white ${focusClass('rewrite')}`}
        >
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Sổ tay Rewrite 5 phút</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Cụm từ mục tiêu: <span className="font-medium text-indigo-800">{d.rewrite_prompt.target_collocation}</span>
            </p>
          </div>

          <form onSubmit={handleRewriteForm} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={rewriteText}
              onChange={(e) => setRewriteText(e.target.value)}
              placeholder="Viết 1 câu của riêng bạn dùng cụm từ mục tiêu..."
              className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shrink-0"
            >
              Chấm 3 lớp
            </button>
          </form>

          {rewriteFeedback && (
            <div className="space-y-3 pt-3 border-t border-slate-100 text-sm">
              {rewriteFeedback.sentence && (
                <InlineRewriteMarkup
                  sentence={rewriteFeedback.sentence}
                  spans={rewriteFeedback.error_spans || []}
                />
              )}
              <p className="text-emerald-800">
                <strong className="font-semibold">Lớp 1 · Xác nhận ý đúng:</strong> {rewriteFeedback.layer1_validation}
              </p>
              {rewriteFeedback.layer2_errors.length > 0 && (
                <div className="text-slate-800">
                  <strong className="font-semibold">Lớp 2 · Điểm cần tự sửa:</strong>
                  <ul className="mt-1 space-y-0.5 pl-4 list-disc text-slate-700">
                    {rewriteFeedback.layer2_errors.map((err, i) => (
                      <li key={i}>
                        <span className="font-medium">{err.category}:</span> {err.detail}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-indigo-900">
                <strong className="font-semibold">Lớp 3 · Gợi ý tự nhiên hơn:</strong> {rewriteFeedback.layer3_natural_rewrite}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Structured Pronunciation Board Cues (e.g., 1:40 -> 20 2 2) */}
      {d.board_cue_cards && d.board_cue_cards.length > 0 && (
        <div
          ref={(el) => {
            sectionRefs.current.cues = el;
          }}
          className={`pt-4 border-t border-slate-100 space-y-2.5 rounded-xl p-2 -mx-2 ${focusClass('cues')}`}
        >
          <p className="text-xs font-semibold text-slate-700">Ký hiệu gợi nhớ phát âm trên bảng (Board Cues)</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {d.board_cue_cards.map((cue) => {
              const key = `${cue.written}-${cue.spoken_cue}`;
              const isPlaying = playingCueKey === key;
              return (
                <div
                  key={key}
                  className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 transition-colors ${
                    isPlaying ? 'border-indigo-400 bg-indigo-50/50' : 'border-slate-200 bg-slate-50/40'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-mono text-sm font-semibold text-slate-900">{cue.written}</span>
                      <span className="text-slate-400 text-xs" aria-hidden="true">→</span>
                      <span className={`font-mono text-sm font-bold ${isPlaying ? 'text-indigo-700 underline underline-offset-4' : 'text-indigo-800'}`}>
                        {cue.spoken_cue}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{cue.note}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePlayCueCard(key, cue.audio_text || cue.written)}
                    aria-label={`Nghe nhịp âm ${cue.written}`}
                    className="p-2 text-indigo-700 hover:bg-indigo-100/70 rounded-lg shrink-0"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Can-Do Self-Assessment */}
      {d.can_do_statements && d.can_do_statements.length > 0 && (
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <p className="text-xs font-medium text-slate-500">Tự đánh giá năng lực nói (Can-Do)</p>
          <ul className="space-y-1 text-sm text-slate-700">
            {d.can_do_statements.map((stmt) => (
              <li key={stmt} className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{stmt}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => onSelectCanDo('very_well')}
              className={`px-4 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                canDoStatus === 'very_well'
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              Very well — Mình vững rồi
            </button>
            <button
              type="button"
              onClick={() => onSelectCanDo('need_more_practice')}
              className={`px-4 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                canDoStatus === 'need_more_practice'
                  ? 'border-indigo-700 bg-indigo-700 text-white'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              I need more practice — Luyện thêm
            </button>
          </div>
        </div>
      )}

      {/* Legacy plain Board Pronunciation / Stress Cues (when structured cards absent) */}
      {(!d.board_cue_cards || d.board_cue_cards.length === 0) && d.board_cues && d.board_cues.length > 0 && (
        <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-1">
          <span className="font-semibold text-slate-700">Ghi chú phát âm trên bảng:</span>
          <ul className="space-y-0.5">
            {d.board_cues.map((cue) => (
              <li key={cue}>• {cue}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
