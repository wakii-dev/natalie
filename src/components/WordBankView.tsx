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
    <section className="bg-white border-2 border-[#BFDBFE] rounded-3xl p-4 sm:p-8 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4">
        <div>
          <h1 className="font-display text-lg sm:text-xl font-extrabold text-[#0F2744]">
            {deckTitle}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#5A6577] tabular-nums">
            Tổng {items.length} từ · Đã thuộc {masteredCount}/{items.length}
          </p>
        </div>

        <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl w-full sm:w-auto self-start">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 ${
              filter === 'all'
                ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
            }`}
          >
            Tất cả
          </button>
          <button
            type="button"
            onClick={() => setFilter('learning')}
            className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 ${
              filter === 'learning'
                ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
            }`}
          >
            Cần ôn
          </button>
          <button
            type="button"
            onClick={() => setFilter('mastered')}
            className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 ${
              filter === 'mastered'
                ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
            }`}
          >
            Đã thuộc
          </button>
        </div>
      </div>

      <div className="mt-5 relative">
        <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm theo từ tiếng Anh hoặc nghĩa tiếng Việt..."
          className="w-full pl-10 pr-4 py-2.5 text-sm text-[#0F2744] bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl focus:bg-white focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none transition-colors"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 text-center text-sm text-[#5A6577]">
          Không tìm thấy từ vựng nào phù hợp.
        </div>
      ) : (
        <>
          <div className="md:hidden mt-4 divide-y divide-[#DCE7F5] border border-[#DCE7F5] rounded-2xl overflow-hidden">
            {filtered.map(({ item, originalIndex }) => {
              const isMastered = Boolean(masteryMap[item.id]);
              return (
                <div key={item.id} className="p-3.5 bg-white">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-3 min-w-0">
                      {item.image && (
                        <img
                          src={item.image}
                          alt={item.en}
                          className="w-14 h-14 object-contain rounded-xl border border-[#DCE7F5] bg-[#F8FBFF] p-1 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="font-mono text-xs text-[#64748B] tabular-nums">
                            #{originalIndex + 1}
                          </span>
                          <span className="font-bold text-base text-[#0F2744]">{item.en}</span>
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
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-lg whitespace-nowrap shrink-0 ${
                        isMastered
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-[#EFF6FF] text-[#0369A1] border border-[#BFDBFE]'
                      }`}
                    >
                      {isMastered ? 'Đã thuộc' : 'Cần ôn'}
                    </span>
                  </div>

                  <p className="mt-1.5 text-sm font-medium text-[#0F2744]">{item.vi}</p>
                  <ExampleSentence item={item} className="text-[#5A6577]" />

                  <div className="mt-3 pt-2.5 border-t border-[#DCE7F5] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => speakEnglish(item.en)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-lg transition-colors"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-[#0284C7]" />
                        Nghe
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleMastery(item.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                          isMastered
                            ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                            : 'text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        {isMastered ? 'Đã thuộc' : 'Đánh dấu'}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onPracticeWord(originalIndex)}
                      className="px-3 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-lg transition-all whitespace-nowrap shrink-0"
                    >
                      Luyện từ này
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block mt-5 overflow-x-auto border border-[#DCE7F5] rounded-2xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#EFF6FF] border-b border-[#DCE7F5] text-xs font-bold text-[#0369A1]">
                  <th className="py-3 px-4 w-12">#</th>
                  <th className="py-3 px-4">Tiếng Anh</th>
                  <th className="py-3 px-4">Nghĩa tiếng Việt</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE7F5] text-sm">
                {filtered.map(({ item, originalIndex }) => {
                  const isMastered = Boolean(masteryMap[item.id]);
                  return (
                    <tr key={item.id} className="hover:bg-[#F8FBFF] transition-colors">
                      <td className="py-3.5 px-4 font-mono text-xs text-[#64748B] tabular-nums">
                        {originalIndex + 1}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-start gap-3">
                          {item.image && (
                            <img
                              src={item.image}
                              alt={item.en}
                              className="w-14 h-14 object-contain rounded-xl border border-[#DCE7F5] bg-[#F8FBFF] p-1 shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-[#0F2744]">{item.en}</div>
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
                      <td className="py-3.5 px-4 text-[#0F2744] font-medium">{item.vi}</td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-xs font-bold whitespace-nowrap ${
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
                            className="p-2 text-slate-600 hover:text-[#0284C7] hover:bg-[#EFF6FF] rounded-lg transition-colors"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleMastery(item.id)}
                            title={isMastered ? 'Đánh dấu cần ôn' : 'Đánh dấu đã thuộc'}
                            aria-label={isMastered ? 'Đánh dấu cần ôn' : 'Đánh dấu đã thuộc'}
                            className={`p-2 rounded-lg transition-colors ${
                              isMastered
                                ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                                : 'text-slate-400 hover:text-emerald-700 hover:bg-[#EFF6FF]'
                            }`}
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onPracticeWord(originalIndex)}
                            className="px-2.5 py-1.5 text-xs font-bold text-[#0369A1] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-lg transition-colors whitespace-nowrap shrink-0"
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
