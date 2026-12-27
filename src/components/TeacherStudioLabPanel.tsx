'use client';

import { useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  ExternalLink,
  FileAudio,
  Printer,
  Wrench,
} from 'lucide-react';
import type { LessonKit } from '../types/lessonKit';
import {
  type ToolGapQueueItem,
  buildToolBuilderPrompt,
  enqueueToolGapRequest,
  listAllLessonKits,
  loadCanDoRecords,
  loadDictationMistakes,
  loadRecurringErrors,
  loadToolGapQueue,
  saveCustomLessonKit,
  updateToolGapStatus,
} from '../utils/studioStore';
import { copyToClipboard } from '../utils/clipboard';

interface TranscribedSeg {
  text: string;
  translationVi: string;
  speaker: string;
  startSec: number;
  endSec: number;
}

export function TeacherStudioLabPanel() {
  const [kits, setKits] = useState<LessonKit[]>(() => listAllLessonKits());
  const [toolGaps, setToolGaps] = useState<ToolGapQueueItem[]>(() => loadToolGapQueue());
  const [canDo] = useState(() => loadCanDoRecords());
  const [errors] = useState(() => loadRecurringErrors());
  const [mistakes] = useState(() => loadDictationMistakes());

  // OCR state
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrNotice, setOcrNotice] = useState<string | null>(null);
  const [latestKit, setLatestKit] = useState<LessonKit | null>(null);

  // Transcribe / Timeline state
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const [segments, setSegments] = useState<TranscribedSeg[]>([]);
  const [transcriptPaste, setTranscriptPaste] = useState('');

  // ToolGapRequest composer
  const [gapNeed, setGapNeed] = useState('');
  const [gapTrigger, setGapTrigger] = useState('OPEN_COLLOCATION_SORTER');
  const [gapNotice, setGapNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const recurringCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const err of errors) {
      map.set(err.category, (map.get(err.category) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [errors]);

  const handleBoardUpload = async (file: File | null) => {
    if (!file) return;
    setOcrLoading(true);
    setOcrNotice(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Không đọc được ảnh.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/admin/extract-board', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: file.type || 'image/jpeg',
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        titleSuggested?: string;
        headline?: string;
        items?: Array<{ en: string; vi: string; example?: string }>;
        legoSentence?: { sentence: string; S: string; V: string; C: string; modifier_note?: string };
        boardCues?: string[];
        conceptQuestion?: string;
      };
      if (!res.ok) {
        setOcrNotice(data.error || 'Chưa nhận diện được ảnh bảng.');
        return;
      }

      const items = data.items || [];
      const kitId = `ocr_${Date.now()}`;
      const newKit: LessonKit = {
        kit_id: kitId,
        title: data.titleSuggested || 'Bảng lớp OCR',
        target_level: 'Adult Communication / TOEIC',
        ui_mode: 'minimal_assistant_first',
        lessons_covered: [data.headline || data.titleSuggested || 'Whiteboard Lesson'],
        board_steps: [
          {
            step_id: `${kitId}_step1`,
            lesson_step: '1_vocabulary_and_lego',
            trigger: 'WRITE_WHITEBOARD_STEP',
            asset_priority: 2,
            board_display: {
              headline: data.headline || data.titleSuggested || 'Whiteboard OCR Lesson',
              target_vocabulary: items.map((i) => `${i.en} — ${i.vi}`),
              lego_segments: data.legoSentence,
              board_cues: data.boardCues,
            },
            assistant_turn: {
              speech:
                data.conceptQuestion ||
                'Mình vừa đưa nội dung bảng lớp lên màn hình. Bạn chọn một cụm từ và thử đặt câu thực tế nhé.',
              mood: 'curious_encouraging',
              quick_replies: ['Đọc mẫu cụm này', 'Mình hiểu rồi'],
            },
          },
        ],
      };

      const saved = saveCustomLessonKit(newKit);
      if (saved.ok) {
        setLatestKit(newKit);
        setKits(listAllLessonKits());
        setOcrNotice(`Đã tạo bộ bài học "${newKit.title}" (${items.length} từ) sẵn sàng mở trên /studio và in phiếu.`);
      } else {
        setOcrNotice(saved.errors.join(' '));
      }
    } catch {
      setOcrNotice('Có lỗi khi đọc ảnh bảng. Vui lòng thử lại.');
    } finally {
      setOcrLoading(false);
    }
  };

  const handleAudioUpload = async (file: File | null) => {
    if (!file) return;
    setAudioLoading(true);
    setAudioNotice(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Không đọc được file audio.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/admin/transcribe-audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: file.type || 'audio/mp3',
          transcriptText: transcriptPaste,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        segments?: TranscribedSeg[];
      };
      if (!res.ok) {
        setAudioNotice(data.error || 'Không bóc băng được file audio.');
        return;
      }
      setSegments(data.segments || []);
      setAudioNotice(`Đã tách ${(data.segments || []).length} đoạn thoại kèm mốc thời gian.`);
    } catch {
      setAudioNotice('Có lỗi khi xử lý file audio.');
    } finally {
      setAudioLoading(false);
    }
  };

  const handleAddToolGap = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gapNeed.trim()) return;
    const req = {
      request_id: `tgr_${Date.now()}`,
      lesson_context: latestKit?.kit_id || 'sn4_unit4_careers_mvp',
      detected_need: gapNeed.trim(),
      why_existing_targets_insufficient:
        'Được giáo viên đề xuất từ /admin khi các action target hiện tại chưa đáp ứng.',
      proposed_trigger: gapTrigger.trim().toUpperCase(),
      ui_constraints: [
        'Render bên trong khung Bảng trung tâm của habitat UI',
        'Không thêm menu hoặc nút điều hướng ngoài luồng chat Assistant',
      ],
      requires_qa_gate: [
        'vitest',
        'lint',
        'build',
        'security_spec.md',
        'firestore.rules',
      ] as Array<'vitest' | 'lint' | 'build' | 'security_spec.md' | 'firestore.rules'>,
    };
    const res = enqueueToolGapRequest(req);
    if (!res.ok) {
      setGapNotice(res.errors.join(' '));
      return;
    }
    setToolGaps(res.queue);
    setGapNeed('');
    setGapNotice('Đã thêm yêu cầu vào hàng đợi Self-Building Loop.');
  };

  const handleCopyPrompt = async (item: ToolGapQueueItem) => {
    await copyToClipboard(buildToolBuilderPrompt(item.request));
    setCopiedId(item.request.request_id);
    window.setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900">
          Studio Lab &amp; Self-Building Queue
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Công cụ giáo viên hợp nhất từ natalie-dictation: OCR bảng lớp, bóc băng audio &amp; căn mốc,
          cùng hàng đợi ToolGapRequest cho wakii-cc-driver.
        </p>
      </div>

      {/* 1. Whiteboard OCR -> Lesson Kit + Short Link + Print */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Camera className="w-4 h-4 text-indigo-700" />
              Quét ảnh bảng lớp (Whiteboard OCR)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Chụp một lần để tạo đồng thời LessonKit mở trên /studio và bản in phiếu bài tập.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-lg cursor-pointer">
            <span>{ocrLoading ? 'Đang quét ảnh...' : 'Tải ảnh bảng lớp'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              disabled={ocrLoading}
              onChange={(e) => void handleBoardUpload(e.target.files?.[0] || null)}
            />
          </label>
        </div>

        {ocrNotice && <p className="text-xs font-medium text-slate-700">{ocrNotice}</p>}

        {latestKit && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-xs">
            <a
              href={`/studio?kit=${encodeURIComponent(latestKit.kit_id)}`}
              className="inline-flex items-center gap-1.5 font-semibold text-indigo-700 underline underline-offset-4"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Mở /studio?kit={latestKit.kit_id}
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-slate-900"
            >
              <Printer className="w-3.5 h-3.5" />
              In phiếu bài tập
            </button>
          </div>
        )}

        <div className="pt-3 border-t border-slate-100">
          <p className="text-xs font-medium text-slate-500 mb-2">
            Bộ bài học sẵn sàng cho /studio ({kits.length})
          </p>
          <ul className="divide-y divide-slate-100">
            {kits.map((k) => (
              <li key={k.kit_id} className="py-2 flex items-center justify-between gap-3 text-sm">
                <div>
                  <span className="font-medium text-slate-900">{k.title}</span>
                  <span className="text-xs text-slate-500 ml-2">
                    {k.board_steps.length} bước
                  </span>
                </div>
                <a
                  href={`/studio?kit=${encodeURIComponent(k.kit_id)}`}
                  className="text-xs font-semibold text-indigo-700 hover:text-indigo-900"
                >
                  Mở Studio
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 2. Audio Transcribe & Segment Timeline Trimmer */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <FileAudio className="w-4 h-4 text-indigo-700" />
              Bóc băng Audio &amp; Căn mốc thời gian (Timeline Editor)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Hỗ trợ MP3, WAV, M4A, OGG, WebM (tối đa 10 MB). Có thể dán sẵn transcript để căn mốc chính xác hơn.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer">
            <span>{audioLoading ? 'Đang bóc băng...' : 'Tải file audio'}</span>
            <input
              type="file"
              accept="audio/*"
              className="hidden"
              disabled={audioLoading}
              onChange={(e) => void handleAudioUpload(e.target.files?.[0] || null)}
            />
          </label>
        </div>

        <textarea
          rows={2}
          value={transcriptPaste}
          onChange={(e) => setTranscriptPaste(e.target.value)}
          placeholder="Transcript tham khảo (tùy chọn — giúp AI chia đúng tên người nói và câu thoại)..."
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
        />

        {audioNotice && <p className="text-xs font-medium text-slate-700">{audioNotice}</p>}

        {segments.length > 0 && (
          <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
            {segments.map((seg, idx) => (
              <div key={idx} className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
                <div className="flex items-center gap-1.5 font-mono tabular-nums shrink-0">
                  <input
                    type="number"
                    step="0.1"
                    value={seg.startSec}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setSegments((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, startSec: v } : s))
                      );
                    }}
                    className="w-16 rounded border border-slate-300 px-1.5 py-1"
                  />
                  <span>–</span>
                  <input
                    type="number"
                    step="0.1"
                    value={seg.endSec}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setSegments((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, endSec: v } : s))
                      );
                    }}
                    className="w-16 rounded border border-slate-300 px-1.5 py-1"
                  />
                  <span>s</span>
                </div>
                <div className="flex-1">
                  <p className="text-slate-900 font-medium">
                    {seg.speaker ? `${seg.speaker}: ` : ''}
                    {seg.text}
                  </p>
                  {seg.translationVi && <p className="text-slate-500">{seg.translationVi}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. Learner Insights (Can-Do & Recurring Errors) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div>
          <p className="text-xs font-medium text-slate-500">Đánh giá Can-Do</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{canDo.length}</p>
          <p className="text-xs text-slate-600 mt-1">
            {canDo.filter((c) => c.status === 'very_well').length} vững ·{' '}
            {canDo.filter((c) => c.status === 'need_more_practice').length} cần luyện thêm
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">Lỗi lặp lại (Rewrite)</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{errors.length}</p>
          <p className="text-xs text-slate-600 mt-1">
            {recurringCounts.length > 0
              ? recurringCounts.slice(0, 2).map(([k, v]) => `${k} (${v})`).join(' · ')
              : 'Chưa ghi nhận lỗi'}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">Từ/câu Dictation hay sai</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{mistakes.length}</p>
          <p className="text-xs text-slate-600 mt-1">
            {mistakes[0] ? `Gần nhất: "${mistakes[0].expected}"` : 'Chưa có lượt sai'}
          </p>
        </div>
      </section>

      {/* 4. Self-Building Loop — ToolGapRequest Queue */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Wrench className="w-4 h-4 text-indigo-700" />
            Hàng đợi ToolGapRequest (Self-Building Loop)
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Khi companion-teacher gặp nhu cầu sư phạm chưa có action hỗ trợ, yêu cầu sẽ xuất hiện tại đây
            để bàn giao cho tool-builder và qa-security-gate.
          </p>
        </div>

        <form onSubmit={handleAddToolGap} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            value={gapNeed}
            onChange={(e) => setGapNeed(e.target.value)}
            placeholder="Mô tả công cụ còn thiếu..."
            className="sm:col-span-6 rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={gapTrigger}
            onChange={(e) => setGapTrigger(e.target.value)}
            placeholder="TRIGGER_NAME"
            className="sm:col-span-4 rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
          />
          <button
            type="submit"
            className="sm:col-span-2 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
          >
            Thêm yêu cầu
          </button>
        </form>
        {gapNotice && <p className="text-xs font-medium text-indigo-700">{gapNotice}</p>}

        <div className="divide-y divide-slate-100 border-t border-slate-100">
          {toolGaps.map((item) => (
            <div key={item.request.request_id} className="py-3.5 space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-slate-900">
                    {item.request.proposed_trigger}
                  </p>
                  <p className="text-xs text-slate-600">{item.request.detected_need}</p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <select
                    value={item.status}
                    onChange={(e) =>
                      setToolGaps(
                        updateToolGapStatus(
                          item.request.request_id,
                          e.target.value as ToolGapQueueItem['status']
                        )
                      )
                    }
                    className="rounded border border-slate-300 px-2 py-1 text-xs"
                  >
                    <option value="pending">Chờ duyệt</option>
                    <option value="queued_for_builder">Đưa cho tool-builder</option>
                    <option value="resolved">Đã qua QA Gate</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleCopyPrompt(item)}
                    className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:text-indigo-900"
                  >
                    {copiedId === item.request.request_id ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Đã chép
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Chép prompt .claude
                      </>
                    )}
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                QA Gates: {item.request.requires_qa_gate.join(' · ')}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
