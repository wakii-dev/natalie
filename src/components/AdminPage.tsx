import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import { VocabDeck, VocabItem } from '../data/flyersDecks';
import { buildDeckUrl } from '../utils/deckCodec';

interface AdminPageProps {
  builtInDecks: VocabDeck[];
  customDecks: VocabDeck[];
  onSaveCustomDeck: (deck: VocabDeck, isEdit: boolean) => void;
  onDeleteCustomDeck: (deckId: string) => void;
  onOpenDeckLink: (deck: VocabDeck) => void;
}

const SAMPLE_PAIRS = `Phòng khách | living room | n | /ˈlɪvɪŋ ruːm/ | My family watches TV in the living room. | Gia đình tôi xem TV trong phòng khách.
Ban công | balcony
Tủ lạnh | fridge`;

function parseDeckLines(raw: string, deckId: string): VocabItem[] {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .reduce<VocabItem[]>((acc, line, index) => {
      const parts = line.split('|').map((p) => p.trim());
      if (parts.length < 2 || !parts[0] || !parts[1]) {
        return acc;
      }
      acc.push({
        id: `${deckId}-${index + 1}`,
        vi: parts[0],
        en: parts[1],
        pos: parts[2] || undefined,
        ipa: parts[3] || undefined,
        example: parts[4] || undefined,
        exampleVi: parts[5] || undefined,
      });
      return acc;
    }, []);
}

function serializeDeckLines(items: VocabItem[]): string {
  return items
    .map((item) => {
      const cols = [item.vi, item.en];
      if (item.pos || item.ipa || item.example || item.exampleVi) {
        cols.push(item.pos || '');
      }
      if (item.ipa || item.example || item.exampleVi) {
        cols.push(item.ipa || '');
      }
      if (item.example || item.exampleVi) {
        cols.push(item.example || '');
      }
      if (item.exampleVi) {
        cols.push(item.exampleVi);
      }
      return cols.join(' | ');
    })
    .join('\n');
}

function slugifyId(text: string): string {
  const base = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  return `${base || 'bo-tu'}-${Date.now().toString(36).slice(-4)}`;
}

export function AdminPage({
  builtInDecks,
  customDecks,
  onSaveCustomDeck,
  onDeleteCustomDeck,
  onOpenDeckLink,
}: AdminPageProps) {
  const [activeTab, setActiveTab] = useState<'list' | 'editor'>('list');
  const [editingDeckId, setEditingDeckId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [rawLines, setRawLines] = useState(SAMPLE_PAIRS);
  const [formError, setFormError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lastSavedDeck, setLastSavedDeck] = useState<VocabDeck | null>(null);
  const [savedDeckUrl, setSavedDeckUrl] = useState('');
  const [deckUrls, setDeckUrls] = useState<Record<string, string>>({});
  const [publishState, setPublishState] = useState<'idle' | 'publishing' | 'published' | 'local-only'>('idle');

  const allDecks = useMemo(
    () => [...customDecks, ...builtInDecks],
    [customDecks, builtInDecks]
  );

  useEffect(() => {
    if (!lastSavedDeck) {
      setSavedDeckUrl('');
      return;
    }
    let cancelled = false;
    void buildDeckUrl(lastSavedDeck, true).then((url) => {
      if (!cancelled) setSavedDeckUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [lastSavedDeck]);

  useEffect(() => {
    let cancelled = false;
    void Promise.all(
      allDecks.map(async (deck) => [deck.id, await buildDeckUrl(deck, false)] as const)
    ).then((pairs) => {
      if (!cancelled) setDeckUrls(Object.fromEntries(pairs));
    });
    return () => {
      cancelled = true;
    };
  }, [allDecks]);

  const previewItems = useMemo(
    () => parseDeckLines(rawLines, editingDeckId || 'preview'),
    [rawLines, editingDeckId]
  );


  const handleCopyLink = async (deck: VocabDeck) => {
    const url = await buildDeckUrl(deck, true);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(deck.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === deck.id ? null : prev));
      }, 1800);
    } catch {
      // Fallback copy via temporary textarea if clipboard API is restricted
      const textarea = document.createElement('textarea');
      textarea.value = url;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedId(deck.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === deck.id ? null : prev));
      }, 1800);
    }
  };

  const startNewDeck = () => {
    setEditingDeckId(null);
    setTitle('');
    setSubtitle('');
    setRawLines(SAMPLE_PAIRS);
    setFormError('');
    setLastSavedDeck(null);
    setPublishState('idle');
    setActiveTab('editor');
  };

  const startEditDeck = (deck: VocabDeck) => {
    setEditingDeckId(deck.isCustom ? deck.id : null);
    setTitle(deck.isCustom ? deck.title : `${deck.title} (Bản sao)`);
    setSubtitle(deck.subtitle);
    setRawLines(serializeDeckLines(deck.items));
    setFormError('');
    setLastSavedDeck(null);
    setPublishState('idle');
    setActiveTab('editor');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Vui lòng nhập tên bộ từ vựng.');
      return;
    }

    const deckId = editingDeckId || slugifyId(cleanTitle);
    const items = parseDeckLines(rawLines, deckId);

    if (items.length === 0) {
      setFormError('Cần ít nhất 1 cặp từ đúng định dạng: Nghĩa tiếng Việt | English');
      return;
    }

    const deck: VocabDeck = {
      id: deckId,
      title: cleanTitle,
      subtitle: subtitle.trim() || `Bộ từ vựng · ${items.length} từ`,
      isCustom: true,
      items,
    };

    onSaveCustomDeck(deck, Boolean(editingDeckId));
    setLastSavedDeck(deck);
    setActiveTab('list');
    setPublishState('publishing');
    fetch(`/api/decks/${deck.id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(deck),
    })
      .then((res) => setPublishState(res.ok ? 'published' : 'local-only'))
      .catch(() => setPublishState('local-only'));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('list')}
            className="text-lg font-bold tracking-tight text-[#1769AA] whitespace-nowrap shrink-0 text-left"
          >
            Quản trị từ vựng Flyers
          </button>

          <nav
            aria-label="Điều hướng quản trị"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setActiveTab('list')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'list'
                  ? 'border-[#1769AA] text-[#1769AA] font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              Danh sách bộ từ
            </button>
            <button
              type="button"
              onClick={startNewDeck}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'editor'
                  ? 'border-[#1769AA] text-[#1769AA] font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              Tạo bộ từ mới
            </button>
            <button
              type="button"
              onClick={() => onOpenDeckLink(builtInDecks[0])}
              className="py-1.5 border-b-2 border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0"
            >
              Trang học mặc định
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={startNewDeck}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#1769AA] rounded-lg hover:bg-[#12558B] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Tạo bộ từ
            </button>
          </div>
        </div>

        <nav
          aria-label="Điều hướng quản trị trên di động"
          className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-2 overflow-x-auto"
        >
          <button
            type="button"
            onClick={() => setActiveTab('list')}
            className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'list'
                ? 'bg-[#1769AA]/10 text-[#1769AA] font-semibold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            Danh sách bộ từ
          </button>
          <button
            type="button"
            onClick={startNewDeck}
            className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'editor'
                ? 'bg-[#1769AA]/10 text-[#1769AA] font-semibold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            Tạo bộ từ mới
          </button>
          <button
            type="button"
            onClick={() => onOpenDeckLink(builtInDecks[0])}
            className="px-3 py-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            Trang học mặc định
          </button>
        </nav>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {lastSavedDeck && (
          <div
            role="status"
            className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="text-sm text-emerald-950">
              <p className="font-semibold">
                Đã lưu bộ từ "{lastSavedDeck.title}" ({lastSavedDeck.items.length} từ)
              </p>
              <p className="mt-1 font-mono text-xs text-emerald-800 break-all">
                {savedDeckUrl}
              </p>
              <p className="mt-1 text-xs text-emerald-700">
                {publishState === 'publishing' && 'Đang lưu bộ từ lên máy chủ…'}
                {publishState === 'published' && 'Bộ từ đã lưu trên máy chủ — link mở được trên mọi máy.'}
                {publishState === 'local-only' && 'Không lưu được lên máy chủ — link này chỉ mở được trên máy này.'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopyLink(lastSavedDeck)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap"
              >
                {copiedId === lastSavedDeck.id ? (
                  <>
                    <Check className="w-4 h-4" />
                    Đã sao chép
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Sao chép link học
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onOpenDeckLink(lastSavedDeck)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1769AA] rounded-lg hover:bg-[#12558B] transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-4 h-4" />
                Mở link
              </button>
            </div>
          </div>
        )}

        {activeTab === 'list' ? (
          <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Quản lý bộ từ & Đường dẫn riêng
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Mỗi bộ từ có một đường dẫn độc lập để gửi cho học sinh làm bài, không cho chuyển đổi bộ từ khác trong lúc học.
                </p>
              </div>
              <span className="text-xs font-medium text-slate-500 tabular-nums shrink-0">
                Tổng {allDecks.length} bộ từ
              </span>
            </div>

            <div className="mt-6 overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-3 px-4">Tên bộ từ</th>
                    <th className="py-3 px-4">Số từ</th>
                    <th className="py-3 px-4">Đường dẫn riêng</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {allDecks.map((deck) => {
                    const sharePath = deckUrls[deck.id] || '';
                    const isCopied = copiedId === deck.id;
                    return (
                      <tr key={deck.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-4 px-4 align-top">
                          <div className="font-semibold text-slate-900">{deck.title}</div>
                          <div className="mt-0.5 text-xs text-slate-500 flex items-center gap-2">
                            <span>{deck.isCustom ? 'Tự tạo' : 'Có sẵn'}</span>
                            <span aria-hidden="true">·</span>
                            <span>{deck.subtitle}</span>
                          </div>
                        </td>
                        <td className="py-4 px-4 align-top font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {deck.items.length} từ
                        </td>
                        <td className="py-4 px-4 align-top max-w-xs">
                          <code className="block text-xs font-mono text-slate-600 truncate">
                            {sharePath}
                          </code>
                        </td>
                        <td className="py-4 px-4 align-top">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopyLink(deck)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                                isCopied
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  Đã sao chép
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  Sao chép link
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => onOpenDeckLink(deck)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1769AA] bg-[#1769AA]/10 hover:bg-[#1769AA]/15 rounded-md transition-colors whitespace-nowrap shrink-0"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Mở bài học
                            </button>

                            <button
                              type="button"
                              onClick={() => startEditDeck(deck)}
                              title={deck.isCustom ? 'Chỉnh sửa bộ từ' : 'Nhân bản thành bộ từ mới'}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>

                            {deck.isCustom && (
                              <button
                                type="button"
                                onClick={() => onDeleteCustomDeck(deck.id)}
                                title="Xóa bộ từ"
                                className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5"
            >
              <div className="flex items-center justify-between gap-4">
                <h1 className="text-xl font-bold text-slate-900">
                  {editingDeckId ? 'Chỉnh sửa bộ từ vựng' : 'Tạo bộ từ vựng mới'}
                </h1>
                <button
                  type="button"
                  onClick={() => setActiveTab('list')}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Quay lại danh sách
                </button>
              </div>

              <div>
                <label
                  htmlFor="admin-deck-title"
                  className="block text-sm font-medium text-slate-700"
                >
                  Tên bộ từ
                </label>
                <input
                  id="admin-deck-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setFormError('');
                  }}
                  placeholder="Ví dụ: Unit 5: Weather & Seasons"
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#1769AA] outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-deck-subtitle"
                  className="block text-sm font-medium text-slate-700"
                >
                  Mô tả ngắn (không bắt buộc)
                </label>
                <input
                  id="admin-deck-subtitle"
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="Ví dụ: Bài ôn tập thứ Ba ngày 15/12"
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#1769AA] outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="admin-deck-lines"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Danh sách từ (mỗi dòng 1 cặp)
                  </label>
                  <span className="text-xs text-slate-500 tabular-nums">
                    Hợp lệ: {previewItems.length} từ
                  </span>
                </div>
                <textarea
                  id="admin-deck-lines"
                  rows={10}
                  value={rawLines}
                  onChange={(e) => {
                    setRawLines(e.target.value);
                    setFormError('');
                  }}
                  placeholder={SAMPLE_PAIRS}
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#1769AA] outline-none"
                />
                <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                  Định dạng: <code className="font-mono">Nghĩa tiếng Việt | English</code> (có thể thêm{' '}
                  <code className="font-mono">| từ loại | IPA | câu ví dụ | nghĩa câu ví dụ</code>).
                </p>
              </div>

              {formError && (
                <p role="alert" className="text-xs font-medium text-rose-600">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('list')}
                  className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-lg transition-colors"
                >
                  {editingDeckId ? 'Cập nhật & Tạo link' : 'Lưu bộ từ & Lấy link'}
                </button>
              </div>
            </form>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">Xem trước danh sách từ</h2>
                <span className="text-xs text-slate-500 tabular-nums">
                  {previewItems.length} từ
                </span>
              </div>

              {previewItems.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">
                  Chưa có dòng nào đúng định dạng Nghĩa tiếng Việt | English.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                  {previewItems.map((item, idx) => (
                    <div key={item.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                      <div className="flex items-start gap-2 min-w-0">
                        <span className="font-mono text-slate-400 tabular-nums">
                          {idx + 1}.
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <p className="font-semibold text-slate-900">{item.en}</p>
                            {item.ipa && (
                              <span className="font-mono text-[11px] text-slate-500">
                                {item.ipa}
                              </span>
                            )}
                          </div>
                          <p className="text-slate-600">{item.vi}</p>
                          {item.example && (
                            <p className="mt-1 text-[11px] text-slate-500">
                              {item.example}
                            </p>
                          )}
                          {item.exampleVi && (
                            <p className="text-[11px] text-slate-400">
                              {item.exampleVi}
                            </p>
                          )}
                        </div>
                      </div>
                      {item.pos && (
                        <span className="text-slate-400 shrink-0">({item.pos})</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
