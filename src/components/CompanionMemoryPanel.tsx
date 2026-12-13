import React, { useEffect, useState } from 'react';
import { Brain, Check, Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  COMPANION_MEMORY_MAX_NICKNAME,
  COMPANION_MEMORY_MAX_PREF_LEN,
  COMPANION_MEMORY_MAX_PREFS,
  COMPANION_MEMORY_UPDATED_EVENT,
  CompanionMemory,
  readCompanionMemory,
  resolveNickname,
  writeCompanionMemory,
} from '../utils/companionMemory';

interface CompanionMemoryPanelProps {
  uid?: string | null;
  companionName: string;
  user?: { displayName?: string | null; email?: string | null } | null;
}

export function CompanionMemoryPanel({
  uid,
  companionName,
  user,
}: CompanionMemoryPanelProps) {
  const [memory, setMemory] = useState<CompanionMemory>(() => readCompanionMemory(uid));
  const [nicknameDraft, setNicknameDraft] = useState<string>(() => readCompanionMemory(uid).nickname);
  const [newPref, setNewPref] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const syncFromStorage = () => {
      const latest = readCompanionMemory(uid);
      setMemory(latest);
      setNicknameDraft(latest.nickname);
    };
    syncFromStorage();

    if (typeof window === 'undefined') return;
    window.addEventListener(COMPANION_MEMORY_UPDATED_EVENT, syncFromStorage);
    return () => window.removeEventListener(COMPANION_MEMORY_UPDATED_EVENT, syncFromStorage);
  }, [uid]);

  const fallbackName = resolveNickname({ nickname: '' }, user);

  const handleSaveNickname = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = writeCompanionMemory({ nickname: nicknameDraft }, { uid });
    setMemory(updated);
    setNicknameDraft(updated.nickname);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1600);
  };

  const handleAddPreference = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPref.trim();
    if (!trimmed || memory.preferences.length >= COMPANION_MEMORY_MAX_PREFS) return;
    const updated = writeCompanionMemory(
      { preferences: [...memory.preferences, trimmed] },
      { uid }
    );
    setMemory(updated);
    setNewPref('');
  };

  const handleRemovePreference = (index: number) => {
    const nextPrefs = memory.preferences.filter((_, idx) => idx !== index);
    const updated = writeCompanionMemory({ preferences: nextPrefs }, { uid });
    setMemory(updated);
  };

  const isPrefsFull = memory.preferences.length >= COMPANION_MEMORY_MAX_PREFS;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto pr-1 space-y-3">
      <div className="bg-[#F0F9FF] border border-[#BAE6FD] rounded-2xl p-3 space-y-1">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0369A1]">
          <Brain className="w-4 h-4 shrink-0" />
          <span>{companionName} nhớ gì về mình</span>
        </div>
        <p className="text-[11px] font-medium text-[#475569] leading-relaxed">
          Chỉnh tên gọi hoặc sở thích học để {companionName} trò chuyện đúng ý bạn hơn.
        </p>
      </div>

      {/* Nickname Editor */}
      <form
        onSubmit={handleSaveNickname}
        className="bg-white border border-[#DBEAFE] rounded-2xl p-3 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="bubo-memory-nickname"
            className="text-xs font-extrabold text-[#0F2744]"
          >
            Tên gọi thân mật
          </label>
          <span className="text-[10px] font-semibold text-[#64748B] tabular-nums">
            {nicknameDraft.trim().length}/{COMPANION_MEMORY_MAX_NICKNAME}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            id="bubo-memory-nickname"
            type="text"
            value={nicknameDraft}
            maxLength={COMPANION_MEMORY_MAX_NICKNAME}
            onChange={(e) => setNicknameDraft(e.target.value)}
            placeholder={`Mặc định: ${fallbackName}`}
            className="min-w-0 flex-1 px-2.5 py-1.5 text-xs font-semibold text-[#0F2744] bg-[#F8FBFF] border border-[#CBD5E1] rounded-xl focus:outline-none focus:border-[#0EA5E9]"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            {savedNotice ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Đã lưu</span>
              </>
            ) : (
              <span>Lưu</span>
            )}
          </button>
        </div>

        <p className="text-[11px] text-[#64748B] leading-snug">
          Để trống sẽ tự gọi theo tên tài khoản ({fallbackName}).
        </p>
      </form>

      {/* Learning Preferences (max 5) */}
      <div className="bg-white border border-[#DBEAFE] rounded-2xl p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-[#0F2744] inline-flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
            <span>Điều {companionName} ghi nhớ</span>
          </span>
          <span className="text-[10px] font-bold text-[#64748B] tabular-nums">
            {memory.preferences.length}/{COMPANION_MEMORY_MAX_PREFS}
          </span>
        </div>

        {memory.preferences.length === 0 ? (
          <p className="text-[11px] font-medium text-[#64748B] bg-[#F8FAFC] border border-dashed border-[#CBD5E1] rounded-xl px-2.5 py-2">
            Chưa có ghi chú nào. Thêm điều bạn thích (vd: thích ví dụ về khủng long, ôn kỹ thì quá khứ).
          </p>
        ) : (
          <ul className="space-y-1.5">
            {memory.preferences.map((pref, idx) => (
              <li
                key={`${idx}-${pref}`}
                className="flex items-center justify-between gap-2 bg-[#F8FBFF] border border-[#E2E8F0] rounded-xl px-2.5 py-1.5"
              >
                <span className="text-xs font-semibold text-[#1E293B] break-words min-w-0">
                  {pref}
                </span>
                <button
                  type="button"
                  onClick={() => handleRemovePreference(idx)}
                  aria-label={`Xóa ghi nhớ ${pref}`}
                  className="p-1 text-[#94A3B8] hover:text-[#EF4444] rounded-lg transition-colors shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={handleAddPreference} className="flex items-center gap-1.5 pt-0.5">
          <input
            type="text"
            value={newPref}
            maxLength={COMPANION_MEMORY_MAX_PREF_LEN}
            disabled={isPrefsFull}
            onChange={(e) => setNewPref(e.target.value)}
            placeholder={
              isPrefsFull
                ? `Đã đủ ${COMPANION_MEMORY_MAX_PREFS} ghi chú — xóa bớt để thêm`
                : 'Thêm sở thích học...'
            }
            className="min-w-0 flex-1 px-2.5 py-1.5 text-xs font-medium text-[#0F2744] bg-[#F8FBFF] border border-[#CBD5E1] rounded-xl focus:outline-none focus:border-[#0EA5E9] disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={isPrefsFull || !newPref.trim()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white bg-[#10B981] hover:bg-[#059669] rounded-xl transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm</span>
          </button>
        </form>
      </div>

      {memory.chatTurns > 0 && (
        <p className="text-[11px] font-semibold text-[#64748B] text-center tabular-nums">
          Đã trò chuyện cùng {companionName} {memory.chatTurns} lượt.
        </p>
      )}
    </div>
  );
}
