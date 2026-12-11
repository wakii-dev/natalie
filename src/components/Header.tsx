export type PracticeMode = 'typing' | 'choice' | 'flashcards' | 'wordbank';

interface HeaderProps {
  mode: PracticeMode;
  onModeChange: (mode: PracticeMode) => void;
  onRestart: () => void;
}

const NAV_ITEMS: { id: PracticeMode; label: string }[] = [
  { id: 'typing', label: 'Gõ từ' },
  { id: 'choice', label: 'Trắc nghiệm' },
  { id: 'flashcards', label: 'Thẻ ghi nhớ' },
  { id: 'wordbank', label: 'Danh sách từ' },
];

export function Header({ mode, onModeChange, onRestart }: HeaderProps) {
  return (
    <header className="bg-white border-b border-slate-200">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onModeChange('typing')}
          className="text-lg font-bold tracking-tight text-[#1769AA] whitespace-nowrap shrink-0 text-left"
        >
          Luyện từ vựng Flyers
        </button>

        <nav
          aria-label="Chế độ học"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onModeChange(item.id)}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#1769AA] text-[#1769AA] font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onRestart}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#1769AA] rounded-lg hover:bg-[#12558B] transition-colors whitespace-nowrap shrink-0"
          >
            Làm lại từ đầu
          </button>
        </div>
      </div>

      <nav
        aria-label="Chế độ học trên di động"
        className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-2 overflow-x-auto"
      >
        {NAV_ITEMS.map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onModeChange(item.id)}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#1769AA]/10 text-[#1769AA] font-semibold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
