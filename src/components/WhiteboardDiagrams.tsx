'use client';

import { useState } from 'react';
import { Volume2 } from 'lucide-react';
import type { ClockCue } from '../types/lessonKit';
import type { RewriteErrorSpan } from '../utils/passageCloze';

const CLOCK_PRESETS: ClockCue[] = [
  {
    hour: 1,
    minute: 40,
    mode: 'to',
    phrase: 'twenty to two',
    board_cue: '20 2 2',
    display_time: '1:40',
  },
  {
    hour: 1,
    minute: 15,
    mode: 'after',
    phrase: 'quarter after one',
    board_cue: 'KWOR-der after 1',
    display_time: '1:15',
  },
  {
    hour: 2,
    minute: 10,
    mode: 'after',
    phrase: 'ten after two',
    board_cue: 'TEN after 2',
    display_time: '2:10',
  },
  {
    hour: 3,
    minute: 50,
    mode: 'to',
    phrase: 'ten to four',
    board_cue: '10 2 4',
    display_time: '3:50',
  },
];

interface AnalogClockBoardProps {
  initialCue?: ClockCue;
  zoomHint?: boolean;
  onPlayAudio: (text: string, slow?: boolean) => void;
}

export function AnalogClockBoard({ initialCue, zoomHint, onPlayAudio }: AnalogClockBoardProps) {
  const [selected, setSelected] = useState<ClockCue>(initialCue || CLOCK_PRESETS[0]);
  const [cuePulsing, setCuePulsing] = useState(false);

  const minuteAngle = (selected.minute / 60) * 360 - 90;
  const hourAngle = (((selected.hour % 12) + selected.minute / 60) / 12) * 360 - 90;

  const cx = 130;
  const cy = 128;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const minX = cx + 66 * Math.cos(toRad(minuteAngle));
  const minY = cy + 66 * Math.sin(toRad(minuteAngle));
  const hourX = cx + 44 * Math.cos(toRad(hourAngle));
  const hourY = cy + 44 * Math.sin(toRad(hourAngle));

  const numbers = Array.from({ length: 12 }, (_, i) => {
    const n = i === 0 ? 12 : i;
    const angle = toRad(i * 30 - 90);
    return { n, x: cx + 78 * Math.cos(angle), y: cy + 78 * Math.sin(angle) + 4 };
  });

  const handlePlayCue = () => {
    setCuePulsing(true);
    onPlayAudio(selected.phrase, true);
    window.setTimeout(() => setCuePulsing(false), 2000);
  };

  return (
    <div
      className={`rounded-xl border p-5 space-y-4 transition-colors ${
        zoomHint ? 'border-indigo-400 bg-indigo-50/40' : 'border-slate-200 bg-[#F8FAFC]'
      }`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-slate-700">
            Mặt đồng hồ trực quan (after / to)
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {selected.mode === 'after'
              ? 'Nửa phải (12 → 6): đi xuôi chiều kim đồng hồ → dùng after'
              : 'Nửa trái (12 → 11, 10 → 6): đếm ngược về giờ sắp tới → dùng to'}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CLOCK_PRESETS.map((preset) => (
            <button
              key={preset.display_time}
              type="button"
              onClick={() => setSelected(preset)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors tabular-nums ${
                selected.display_time === preset.display_time
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
              }`}
            >
              {preset.display_time}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        <div className="md:col-span-6 flex justify-center">
          <svg
            viewBox="0 0 260 256"
            className="w-56 h-56 select-none"
            role="img"
            aria-label={`Mặt đồng hồ chỉ ${selected.display_time} (${selected.phrase})`}
          >
            <defs>
              <marker id="arrowAfter" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto">
                <path d="M0,0 L7,3.5 L0,7 Z" fill="#047857" />
              </marker>
              <marker id="arrowTo" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto">
                <path d="M0,0 L7,3.5 L0,7 Z" fill="#3730A3" />
              </marker>
            </defs>

            {/* Right arc: AFTER (12 -> 6 clockwise) */}
            <path
              d={`M ${cx + 6} ${cy - 102} A 102 102 0 0 1 ${cx + 6} ${cy + 102}`}
              fill="none"
              stroke={selected.mode === 'after' ? '#047857' : '#CBD5E1'}
              strokeWidth={selected.mode === 'after' ? '3.5' : '2'}
              strokeLinecap="round"
              markerEnd="url(#arrowAfter)"
            />
            <text
              x={cx + 108}
              y={cy + 4}
              className={`text-[11px] font-bold ${
                selected.mode === 'after' ? 'fill-emerald-800' : 'fill-slate-400'
              }`}
            >
              after
            </text>

            {/* Left arc: TO (12 -> 11, 10 -> 6 counter-clockwise) */}
            <path
              d={`M ${cx - 6} ${cy - 102} A 102 102 0 0 0 ${cx - 6} ${cy + 102}`}
              fill="none"
              stroke={selected.mode === 'to' ? '#3730A3' : '#CBD5E1'}
              strokeWidth={selected.mode === 'to' ? '3.5' : '2'}
              strokeLinecap="round"
              markerEnd="url(#arrowTo)"
            />
            <text
              x={cx - 122}
              y={cy + 4}
              className={`text-[11px] font-bold ${
                selected.mode === 'to' ? 'fill-indigo-800' : 'fill-slate-400'
              }`}
            >
              to
            </text>

            {/* Clock face */}
            <circle cx={cx} cy={cy} r="91" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
            <line
              x1={cx}
              y1={cy - 88}
              x2={cx}
              y2={cy + 88}
              stroke="#E2E8F0"
              strokeWidth="1"
              strokeDasharray="4 4"
            />

            {numbers.map((item) => (
              <text
                key={item.n}
                x={item.x}
                y={item.y}
                textAnchor="middle"
                className={`text-[12px] tabular-nums ${
                  item.n === 12 || item.n === 6
                    ? 'fill-slate-900 font-bold'
                    : 'fill-slate-500 font-medium'
                }`}
              >
                {item.n}
              </text>
            ))}

            {/* Hands */}
            <line
              x1={cx}
              y1={cy}
              x2={hourX}
              y2={hourY}
              stroke="#0F172A"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <line
              x1={cx}
              y1={cy}
              x2={minX}
              y2={minY}
              stroke={selected.mode === 'after' ? '#047857' : '#3730A3'}
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle cx={cx} cy={cy} r="4.5" fill="#0F172A" />
          </svg>
        </div>

        <div className="md:col-span-6 space-y-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
            <p className="text-[11px] font-medium text-slate-500">
              Ký hiệu gợi nhớ phát âm trên bảng (Board Cue)
            </p>
            <div className="flex flex-wrap items-baseline gap-2.5">
              <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {selected.display_time}
              </span>
              <span className="text-slate-400" aria-hidden="true">→</span>
              <span
                className={`font-mono text-2xl font-bold tracking-wide transition-colors ${
                  cuePulsing
                    ? 'text-indigo-700 underline decoration-2 underline-offset-4'
                    : selected.mode === 'after'
                    ? 'text-emerald-800'
                    : 'text-indigo-800'
                }`}
              >
                {selected.board_cue}
              </span>
            </div>
            <p className="text-sm font-medium text-slate-800">“{selected.phrase}”</p>
            <button
              type="button"
              onClick={handlePlayCue}
              className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5" />
              Nghe nhịp âm chậm
            </button>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Ghi nhớ nhanh: với <strong>{selected.display_time}</strong>, đọc lướt từ nối thật nhẹ rồi
            bắt nhịp đúng trọng âm ở hai con số chính.
          </p>
        </div>
      </div>
    </div>
  );
}

interface TimelineBoardProps {
  initialMode: 'career_goals' | 'when_interruption';
}

export function TimelineBoard({ initialMode }: TimelineBoardProps) {
  const [mode, setMode] = useState<'career_goals' | 'when_interruption'>(initialMode);

  return (
    <div className="rounded-xl border border-indigo-200 bg-indigo-50/30 p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-indigo-900">
          {mode === 'when_interruption'
            ? 'Trục thời gian: Hành động chen ngang (when)'
            : 'Trục thời gian: Mục tiêu ngắn hạn → Dài hạn'}
        </p>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setMode('when_interruption')}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
              mode === 'when_interruption'
                ? 'border-indigo-700 bg-indigo-700 text-white'
                : 'border-indigo-200 bg-white text-indigo-800 hover:border-indigo-400'
            }`}
          >
            Cấu trúc when
          </button>
          <button
            type="button"
            onClick={() => setMode('career_goals')}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
              mode === 'career_goals'
                ? 'border-indigo-700 bg-indigo-700 text-white'
                : 'border-indigo-200 bg-white text-indigo-800 hover:border-indigo-400'
            }`}
          >
            Mục tiêu nghề nghiệp
          </button>
        </div>
      </div>

      {mode === 'when_interruption' ? (
        <svg
          viewBox="0 0 600 120"
          className="w-full h-28"
          role="img"
          aria-label="Trục thời gian phân biệt hành động đang diễn ra và hành động chen ngang với when"
        >
          {/* Time axis */}
          <line x1="32" y1="74" x2="568" y2="74" stroke="#64748B" strokeWidth="1.8" />
          <polygon points="568,69 580,74 568,79" fill="#64748B" />
          <text x="530" y="96" className="fill-slate-500 text-[11px] font-medium">NOW</text>
          <line x1="518" y1="54" x2="518" y2="86" stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="3 3" />

          {/* Ongoing wavy line (was waiting...) */}
          <path
            d="M 65 52 Q 85 38 105 52 T 145 52 T 185 52 T 225 52 T 265 52 T 305 52 T 345 52 T 385 52"
            fill="none"
            stroke="#0284C7"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <text x="195" y="28" textAnchor="middle" className="fill-sky-800 text-[12px] font-semibold">
            I was waiting for the bus (đang diễn ra)
          </text>

          {/* Interrupting action pin (when it started to rain) */}
          <line x1="315" y1="36" x2="315" y2="90" stroke="#B45309" strokeWidth="3" strokeLinecap="round" />
          <circle cx="315" cy="74" r="7" fill="#D97706" />
          <text x="315" y="109" textAnchor="middle" className="fill-amber-800 text-[12px] font-bold">
            when it started to rain (chen ngang)
          </text>
        </svg>
      ) : (
        <svg viewBox="0 0 600 96" className="w-full h-24" role="img" aria-label="Trục thời gian mục tiêu">
          <line x1="40" y1="52" x2="560" y2="52" stroke="#3730A3" strokeWidth="2.5" strokeLinecap="round" />
          <polygon points="560,46 574,52 560,58" fill="#3730A3" />
          <circle cx="95" cy="52" r="7" fill="#0F172A" />
          <text x="95" y="34" textAnchor="middle" className="fill-slate-900 text-[12px] font-semibold">Now</text>
          <text x="95" y="78" textAnchor="middle" className="fill-slate-600 text-[11px]">Entry-level</text>

          <circle cx="300" cy="52" r="7" fill="#3730A3" />
          <text x="300" y="34" textAnchor="middle" className="fill-indigo-800 text-[12px] font-semibold">6–12 tháng</text>
          <text x="300" y="78" textAnchor="middle" className="fill-slate-600 text-[11px]">Short-term goal</text>

          <circle cx="495" cy="52" r="7" fill="#047857" />
          <text x="495" y="34" textAnchor="middle" className="fill-emerald-800 text-[12px] font-semibold">3–5 năm</text>
          <text x="495" y="78" textAnchor="middle" className="fill-slate-600 text-[11px]">Long-term goal</text>
        </svg>
      )}
    </div>
  );
}

interface InlineRewriteMarkupProps {
  sentence: string;
  spans: RewriteErrorSpan[];
}

function underlineClassForCategory(category: string): string {
  const lower = category.toLowerCase();
  if (lower.includes('giới từ')) return 'decoration-indigo-600 decoration-wavy underline decoration-2 underline-offset-4 bg-indigo-50/70';
  if (lower.includes('ngữ pháp') || lower.includes('chia thì')) return 'decoration-rose-600 decoration-wavy underline decoration-2 underline-offset-4 bg-rose-50/70';
  return 'decoration-amber-600 underline decoration-2 underline-offset-4 bg-amber-50/70';
}

export function InlineRewriteMarkup({ sentence, spans }: InlineRewriteMarkupProps) {
  if (!sentence || spans.length === 0) {
    return <p className="text-sm font-medium text-slate-900">“{sentence}”</p>;
  }

  const ordered = [...spans].sort((a, b) => a.start - b.start);
  const parts: Array<{ text: string; span?: RewriteErrorSpan }> = [];
  let cursor = 0;

  for (const span of ordered) {
    const start = Math.max(cursor, Math.min(span.start, sentence.length));
    const end = Math.max(start, Math.min(span.end, sentence.length));
    if (start > cursor) {
      parts.push({ text: sentence.slice(cursor, start) });
    }
    if (end > start) {
      parts.push({ text: sentence.slice(start, end), span });
      cursor = end;
    }
  }
  if (cursor < sentence.length) {
    parts.push({ text: sentence.slice(cursor) });
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 space-y-1.5">
      <p className="text-[11px] font-medium text-slate-500">
        Gạch chân phân loại lỗi trực tiếp trên câu của bạn:
      </p>
      <p className="text-sm sm:text-base font-medium text-slate-900 leading-7">
        {parts.map((part, idx) =>
          part.span ? (
            <mark
              key={idx}
              title={`${part.span.category}: ${part.span.detail}`}
              className={`rounded px-0.5 text-slate-900 ${underlineClassForCategory(part.span.category)}`}
            >
              {part.text}
            </mark>
          ) : (
            <span key={idx}>{part.text}</span>
          )
        )}
      </p>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
        <span className="underline decoration-rose-600 decoration-wavy decoration-2 underline-offset-2">Ngữ pháp</span>
        <span className="underline decoration-indigo-600 decoration-wavy decoration-2 underline-offset-2">Giới từ</span>
        <span className="underline decoration-amber-600 decoration-2 underline-offset-2">Chính tả / Dấu câu</span>
      </p>
    </div>
  );
}
