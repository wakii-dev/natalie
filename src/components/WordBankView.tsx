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
    <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900">{deckTitle}</h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 tabular-nums">
            Tổng {items.length} từ · Đã thuộc {masteredCount}/{items.length}
          </p>
        </div>

        <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-full sm:w-auto self-start">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              filter === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tất cả
          </button>
          <button
            type="button"
            onClick={() => setFilter('learning')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              filter === 'learning'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Cần ôn
          </button>
          <button
            type="button"
            onClick={() => setFilter('mastered')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              filter === 'mastered'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Đã thuộc
          </button>
        </div>
      </div>

      <div className="mt-5 relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm theo từ tiếng Anh hoặc nghĩa tiếng Việt..."
          className="w-full pl-10 pr-4 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#1769AA] outline-none transition-colors"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 text-center text-sm text-slate-500">
          Không tìm thấy từ vựng nào phù hợp.
        </div>
      ) : (
        <>
          <div className="md:hidden mt-4 divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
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
                          className="w-14 h-14 object-contain rounded-lg border border-slate-200 bg-white p-1 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="font-mono text-xs text-slate-400 tabular-nums">
                            #{originalIndex + 1}
                          </span>
                          <span className="font-bold text-base text-slate-900">{item.en}</span>
                        </div>
                        {(item.ipa || item.pos) && (
                          <div className="mt-0.5 text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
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
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {isMastered ? 'Đã thuộc' : 'Cần ôn'}
                    </span>
                  </div>

                  <p className="mt-1.5 text-sm font-medium text-slate-700">{item.vi}</p>
                  <ExampleSentence item={item} className="text-slate-600" />

                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => speakEnglish(item.en)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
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
                            : 'text-slate-600 bg-slate-100 hover:bg-slate-200'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        {isMastered ? 'Đã thuộc' : 'Đánh dấu'}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onPracticeWord(originalIndex)}
                      className="px-3 py-1.5 text-xs font-semibold text-[#1769AA] bg-[#1769AA]/10 hover:bg-[#1769AA]/15 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      Luyện từ này
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block mt-5 overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-4 w-12">#</th>
                  <th className="py-3 px-4">Tiếng Anh</th>
                  <th className="py-3 px-4">Nghĩa tiếng Việt</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map(({ item, originalIndex }) => {
                  const isMastered = Boolean(masteryMap[item.id]);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-400 tabular-nums">
                        {originalIndex + 1}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-start gap-3">
                          {item.image && (
                            <img
                              src={item.image}
                              alt={item.en}
                              className="w-14 h-14 object-contain rounded-lg border border-slate-200 bg-white p-1 shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900">{item.en}</div>
                            {(item.ipa || item.pos) && (
                              <div className="mt-0.5 text-xs text-slate-500 flex items-center gap-1.5">
                                {item.ipa && <span className="font-mono">{item.ipa}</span>}
                                {item.ipa && item.pos && <span aria-hidden="true">·</span>}
                                {item.pos && <span>{item.pos}</span>}
                              </div>
                            )}
                            <ExampleSentence item={item} className="text-slate-600" />
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 font-medium">{item.vi}</td>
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
