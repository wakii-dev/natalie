import { useMemo, useState } from 'react';
import { Check, Search, Volume2 } from 'lucide-react';
import { VocabItem } from '../data/flyersDecks';
import { speakEnglish } from '../utils/speech';
import { ExampleSentence } from './ExampleSentence';

interface WordBankViewProps {
  deckTitle: string;
  items: VocabItem[];
  masteryMap: Record<string, boolean>;
  onToggleMastery: (itemId: string) => void;
  onPracticeWord: (index: number) => void;
}

type FilterState = 'all' | 'mastered' | 'learning';

export function WordBankView({
  deckTitle,
  items,
  masteryMap,
  onToggleMastery,
  onPracticeWord,
}: WordBankViewProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterState>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .map((item, originalIndex) => ({ item, originalIndex }))
      .filter(({ item }) => {
        const isMastered = Boolean(masteryMap[item.id]);
        if (filter === 'mastered' && !isMastered) return false;
        if (filter === 'learning' && isMastered) return false;
        if (!q) return true;
        return (
          item.vi.toLowerCase().includes(q) ||
          item.en.toLowerCase().includes(q) ||
          (item.pos ?? '').toLowerCase().includes(q)
        );
      });
  }, [items, masteryMap, query, filter]);

  const masteredCount = items.filter((item) => masteryMap[item.id]).length;

  return (
    <section className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-4 sm:p-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4">
        <div>
          <h1 className="font-display text-lg sm:text-xl font-extrabold text-[#182945]">
            {deckTitle}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#5A6577] tabular-nums">
            Tổng {items.length} từ · Đã thuộc {masteredCount}/{items.length}
          </p>
        </div>

        <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-[#F5EFE2] rounded-xl w-full sm:w-auto self-start">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              filter === 'all'
                ? 'bg-[#FFFDF8] text-[#182945] shadow-xs'
                : 'text-[#5A6577] hover:text-[#182945]'
            }`}
          >
            Tất cả
          </button>
          <button
            type="button"
            onClick={() => setFilter('learning')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              filter === 'learning'
                ? 'bg-[#FFFDF8] text-[#182945] shadow-xs'
                : 'text-[#5A6577] hover:text-[#182945]'
            }`}
          >
            Cần ôn
          </button>
          <button
            type="button"
            onClick={() => setFilter('mastered')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              filter === 'mastered'
                ? 'bg-[#FFFDF8] text-[#182945] shadow-xs'
                : 'text-[#5A6577] hover:text-[#182945]'
            }`}
          >
            Đã thuộc
          </button>
        </div>
      </div>

      <div className="mt-5 relative">
        <Search className="w-4 h-4 text-[#7C8698] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm theo từ tiếng Anh hoặc nghĩa tiếng Việt..."
          className="w-full pl-10 pr-4 py-2.5 text-sm text-[#182945] bg-[#FBF8F1] border border-[#E6DEC8] rounded-xl focus:bg-[#FFFDF8] focus:border-[#1769AA] outline-none transition-colors"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 text-center text-sm text-[#5A6577]">
          Không tìm thấy từ vựng nào phù hợp.
        </div>
      ) : (
        <>
          <div className="md:hidden mt-4 divide-y divide-[#E6DEC8] border border-[#E6DEC8] rounded-2xl overflow-hidden">
            {filtered.map(({ item, originalIndex }) => {
              const isMastered = Boolean(masteryMap[item.id]);
              return (
                <div key={item.id} className="p-3.5 bg-[#FFFDF8]">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-3 min-w-0">
                      {item.image && (
                        <img
                          src={item.image}
                          alt={item.en}
                          className="w-14 h-14 object-contain rounded-xl border border-[#E6DEC8] bg-[#FBF8F1] p-1 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="font-mono text-xs text-[#7C8698] tabular-nums">
                            #{originalIndex + 1}
                          </span>
                          <span className="font-bold text-base text-[#182945]">{item.en}</span>
                        </div>
                        {(item.ipa || item.pos) && (
                          <div className="mt-0.5 text-xs text-[#5A6577] flex items-center gap-1.5 flex-wrap">
                            {item.ipa && <span className="font-mono">{item.ipa}</span>}
                            {item.ipa && item.pos && <span aria-hidden="true">·</span>}
                            {item.pos && <span>{item.pos}</span>}
                          </div>
                        )}
                      </div>
                    </div>

                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-md whitespace-nowrap shrink-0 ${
                        isMastered
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-[#F5EFE2] text-[#5A6577]'
                      }`}
                    >
                      {isMastered ? 'Đã thuộc' : 'Cần ôn'}
                    </span>
                  </div>

                  <p className="mt-1.5 text-sm font-medium text-[#182945]">{item.vi}</p>
                  <ExampleSentence item={item} className="text-[#5A6577]" />

                  <div className="mt-3 pt-2.5 border-t border-[#E6DEC8] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => speakEnglish(item.en)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#182945] bg-[#F5EFE2] hover:bg-[#EDE4D2] rounded-lg transition-colors"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-[#1769AA]" />
                        Nghe
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleMastery(item.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                          isMastered
                            ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                            : 'text-[#5A6577] bg-[#F5EFE2] hover:bg-[#EDE4D2]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        {isMastered ? 'Đã thuộc' : 'Đánh dấu'}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onPracticeWord(originalIndex)}
                      className="px-3 py-1.5 text-xs font-semibold text-[#1769AA] bg-[#E8F3FC] hover:bg-[#D8ECFA] rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      Luyện từ này
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block mt-5 overflow-x-auto border border-[#E6DEC8] rounded-2xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F5EFE2] border-b border-[#E6DEC8] text-xs font-semibold text-[#5A6577]">
                  <th className="py-3 px-4 w-12">#</th>
                  <th className="py-3 px-4">Tiếng Anh</th>
                  <th className="py-3 px-4">Nghĩa tiếng Việt</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6DEC8]/70 text-sm">
                {filtered.map(({ item, originalIndex }) => {
                  const isMastered = Boolean(masteryMap[item.id]);
                  return (
                    <tr key={item.id} className="hover:bg-[#FBF8F1] transition-colors">
                      <td className="py-3.5 px-4 font-mono text-xs text-[#7C8698] tabular-nums">
                        {originalIndex + 1}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-start gap-3">
                          {item.image && (
                            <img
                              src={item.image}
                              alt={item.en}
                              className="w-14 h-14 object-contain rounded-xl border border-[#E6DEC8] bg-[#FBF8F1] p-1 shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-[#182945]">{item.en}</div>
                            {(item.ipa || item.pos) && (
                              <div className="mt-0.5 text-xs text-[#5A6577] flex items-center gap-1.5">
                                {item.ipa && <span className="font-mono">{item.ipa}</span>}
                                {item.ipa && item.pos && <span aria-hidden="true">·</span>}
                                {item.pos && <span>{item.pos}</span>}
                              </div>
                            )}
                            <ExampleSentence item={item} className="text-[#5A6577]" />
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-[#182945] font-medium">{item.vi}</td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-xs font-medium whitespace-nowrap ${
                            isMastered ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {isMastered ? 'Đã thuộc' : 'Cần ôn'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => speakEnglish(item.en)}
                            title="Nghe phát âm"
                            aria-label={`Nghe phát âm ${item.en}`}
                            className="p-2 text-slate-600 hover:text-[#1769AA] hover:bg-slate-100 rounded-md transition-colors"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleMastery(item.id)}
                            title={isMastered ? 'Đánh dấu cần ôn' : 'Đánh dấu đã thuộc'}
                            aria-label={isMastered ? 'Đánh dấu cần ôn' : 'Đánh dấu đã thuộc'}
                            className={`p-2 rounded-md transition-colors ${
                              isMastered
                                ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                                : 'text-slate-400 hover:text-emerald-700 hover:bg-slate-100'
                            }`}
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onPracticeWord(originalIndex)}
                            className="px-2.5 py-1.5 text-xs font-medium text-[#1769AA] hover:bg-[#1769AA]/10 rounded-md transition-colors whitespace-nowrap shrink-0"
                          >
                            Luyện từ này
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
