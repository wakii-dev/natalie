import { Volume2 } from 'lucide-react';
import { VocabItem } from '../data/flyersDecks';
import { splitExampleHighlights } from '../utils/highlightExample';
import { speakEnglish } from '../utils/speech';

interface ExampleSentenceProps {
  item: VocabItem;
  className?: string;
  centered?: boolean;
}

export function ExampleSentence({
  item,
  className = '',
  centered = false,
}: ExampleSentenceProps) {
  if (!item.example) return null;

  const segments = splitExampleHighlights(item.example, item);

  return (
    <div className={`mt-2 space-y-1 ${centered ? 'text-center' : ''} ${className}`}>
      <div
        className={`flex flex-wrap items-center gap-2 text-xs ${
          centered ? 'justify-center' : ''
        }`}
      >
        <p className="leading-relaxed">
          <span className="opacity-75">Ví dụ: </span>
          {segments.map((seg, idx) =>
            seg.bold ? (
              <strong
                key={idx}
                className="font-bold underline decoration-current/30 underline-offset-2"
              >
                {seg.text}
              </strong>
            ) : (
              <span key={idx}>{seg.text}</span>
            )
          )}
        </p>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (e.detail > 0) {
              e.currentTarget.blur();
            }
            speakEnglish(item.example!);
          }}
          title="Nghe đọc câu ví dụ"
          aria-label="Nghe đọc câu ví dụ"
          className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold bg-[#E0F2FE]/80 hover:bg-[#E0F2FE] border border-[#7DD3FC] text-[#0369A1] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Volume2 className="w-3.5 h-3.5 text-[#0284C7]" />
          Nghe ví dụ
        </button>
      </div>

      {item.exampleVi && (
        <p className="text-xs opacity-80 leading-relaxed">{item.exampleVi}</p>
      )}
    </div>
  );
}
