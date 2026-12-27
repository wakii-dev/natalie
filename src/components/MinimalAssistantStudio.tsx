'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Mic, MicOff, Pause, Play, RotateCcw, Send, Volume2, VolumeX } from 'lucide-react';
import { Companion3DCanvas } from './Companion3DCanvas';
import {
  type BoardFocusSection,
  InteractiveWhiteboard,
  type LegoSlotKey,
} from './InteractiveWhiteboard';
import type {
  AssistantActionTrigger,
  BoardStep,
  CompanionEvent,
  LessonKit,
} from '../types/lessonKit';
import type { Assistant3DEmote } from '../three/companionBuilder';
import { speakEnglish } from '../utils/speech';
import { speakVietnameseOrMixed } from '../utils/assistantAudio';
import {
  type OfflineRewriteFeedback,
  evaluateRewriteOffline,
} from '../utils/passageCloze';
import {
  type CanDoStatus,
  enqueueToolGapRequest,
  findLessonKitById,
  listAllLessonKits,
  logRecurringError,
  recordDictationMistake,
  saveCanDoRecord,
  saveRewriteEntry,
} from '../utils/studioStore';

interface MinimalAssistantStudioProps {
  initialKitId?: string | null;
  onExit: () => void;
  onOpenGrammar: () => void;
}

interface StudioTurn {
  speech: string;
  englishPhrase?: string;
  mood: Assistant3DEmote;
  quickReplies: string[];
  activeTrigger: AssistantActionTrigger;
}

function mapMoodToEmote(mood: string): Assistant3DEmote {
  switch (mood) {
    case 'happy':
    case 'proud':
      return 'happy';
    case 'celebrate':
    case 'excited':
      return 'celebrate';
    case 'think':
    case 'curious_encouraging':
    case 'guiding':
      return 'think';
    case 'dance':
      return 'dance';
    case 'wave':
      return 'wave';
    case 'sulky':
      return 'sulky';
    case 'sad':
      return 'sad';
    default:
      return 'wave';
  }
}

interface TeachingBeat {
  label: string;
  speech: string;
  mood: Assistant3DEmote;
  facingYaw: number;
  section: BoardFocusSection;
  legoSlot?: LegoSlotKey;
  highlightLego?: boolean;
  showClock?: boolean;
  showTimeline?: boolean;
  showDictation?: boolean;
  speakText?: string;
  jump?: boolean;
  delayMs: number;
}

function buildTeachingBeats(step: BoardStep): TeachingBeat[] {
  const d = step.board_display;
  const beats: TeachingBeat[] = [
    {
      label: 'Chào & mở bảng',
      speech: `Cùng nhìn lên bảng nhé: hôm nay chúng ta đi qua “${d.headline}”.`,
      mood: 'wave',
      facingYaw: 0,
      section: null,
      jump: true,
      delayMs: 2400,
    },
  ];

  if (d.clock_cue) {
    beats.push({
      label: 'Chỉ mặt đồng hồ',
      speech: `Mình quay sang chỉ mũi tên bên trái: với ${d.clock_cue.display_time}, kim phút đi ngược về 12 nên đọc là “${d.clock_cue.phrase}”.`,
      mood: 'talk',
      facingYaw: 0.56,
      section: 'clock',
      showClock: true,
      speakText: d.clock_cue.phrase,
      delayMs: 3200,
    });
  } else if (d.timeline_mode) {
    beats.push({
      label: 'Vẽ trục thời gian',
      speech: 'Mình vừa vẽ trục thời gian: đường sóng dài là việc đang diễn ra, điểm cắt dọc là lúc “when” chen ngang.',
      mood: 'talk',
      facingYaw: 0.56,
      section: 'timeline',
      showTimeline: true,
      delayMs: 3000,
    });
  } else if (d.rephrasing_hints && d.rephrasing_hints.length > 0) {
    beats.push({
      label: 'Gợi ý đoán nghĩa',
      speech: 'Trước khi dịch tiếng Việt, bạn thử đoán nghĩa các cụm từ bằng gợi ý tiếng Anh ngay trên bảng nhé.',
      mood: 'talk',
      facingYaw: 0.52,
      section: 'rephrasing',
      delayMs: 2800,
    });
  } else if (d.dialogue_base && d.dialogue_base.length > 0) {
    beats.push({
      label: 'Mở hội thoại mẫu',
      speech: 'Mình chiếu đoạn hội thoại gốc kèm ô thay thế — lát nữa chúng ta sẽ đổi vai thật với nhau.',
      mood: 'talk',
      facingYaw: 0.52,
      section: 'dialogue',
      speakText: d.dialogue_base[0]?.replace(/^[A-Za-z]+:\s*/, ''),
      delayMs: 3000,
    });
  } else if (d.trimmed_segment_for_dictation) {
    beats.push({
      label: 'Mở phòng nghe',
      speech: 'Mình cắt sẵn câu thoại cần nghe trên bảng. Bạn nghe nhịp nối âm trước rồi gõ lại nhé.',
      mood: 'talk',
      facingYaw: 0.52,
      section: 'dictation',
      showDictation: true,
      speakText: d.trimmed_segment_for_dictation,
      delayMs: 3000,
    });
  }

  if (d.lego_segments) {
    beats.push({
      label: 'Tách khối Lego',
      speech: `Tách lõi câu trước nhé: Chủ ngữ “${d.lego_segments.S}” + Động từ “${d.lego_segments.V}” + phần bổ sung phía sau.`,
      mood: 'talk',
      facingYaw: 0.58,
      section: 'lego',
      legoSlot: 'S',
      highlightLego: true,
      delayMs: 2600,
    });
    beats.push({
      label: 'Soi cụm trọng tâm',
      speech: `Chú ý phần sau động từ: “${d.lego_segments.O || d.lego_segments.C}”.`,
      mood: 'talk',
      facingYaw: 0.58,
      section: 'lego',
      legoSlot: 'OC',
      highlightLego: true,
      delayMs: 2400,
    });
  } else if (d.board_cue_cards && d.board_cue_cards.length > 0) {
    const firstCue = d.board_cue_cards[0];
    beats.push({
      label: 'Ghi ký hiệu âm',
      speech: `Ghi nhớ nhịp phát âm: ${firstCue.written} → đọc nối thành “${firstCue.spoken_cue}”.`,
      mood: 'talk',
      facingYaw: 0.54,
      section: 'cues',
      speakText: firstCue.audio_text || firstCue.written,
      delayMs: 2600,
    });
  } else if (d.rewrite_prompt) {
    beats.push({
      label: 'Mở sổ tay Rewrite',
      speech: `Bạn tự viết 1 câu có cụm “${d.rewrite_prompt.target_collocation}”, mình sẽ gạch chân và chấm 3 lớp ngay trên bảng.`,
      mood: 'talk',
      facingYaw: 0.52,
      section: 'rewrite',
      delayMs: 2600,
    });
  }

  beats.push({
    label: 'Đến lượt bạn',
    speech: step.assistant_turn.speech,
    mood: mapMoodToEmote(step.assistant_turn.mood),
    facingYaw: 0,
    section: null,
    legoSlot: null,
    highlightLego: false,
    jump: true,
    delayMs: 0,
  });

  return beats;
}

export function MinimalAssistantStudio({
  initialKitId,
  onExit,
  onOpenGrammar,
}: MinimalAssistantStudioProps) {
  const [availableKits, setAvailableKits] = useState<LessonKit[]>(() => listAllLessonKits());
  const [kit, setKit] = useState<LessonKit>(() => findLessonKitById(initialKitId));
  const [stepIdx, setStepIdx] = useState(0);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [highlightLego, setHighlightLego] = useState(false);
  const [focusedLegoSlot, setFocusedLegoSlot] = useState<LegoSlotKey>(null);
  const [showTimeline, setShowTimeline] = useState(false);
  const [showClock, setShowClock] = useState(false);
  const [showDictation, setShowDictation] = useState(false);
  const [audioTrimActive, setAudioTrimActive] = useState(false);
  const [roleplaySwapped, setRoleplaySwapped] = useState(false);
  const [rewriteFeedback, setRewriteFeedback] = useState<OfflineRewriteFeedback | null>(null);
  const [canDoStatus, setCanDoStatus] = useState<CanDoStatus | null>(null);
  const [responseSource, setResponseSource] = useState<'ai' | 'local' | null>(null);
  const [facingYaw, setFacingYaw] = useState(0);
  const [reactionNonce, setReactionNonce] = useState(0);
  const [activeBoardSection, setActiveBoardSection] = useState<BoardFocusSection>(null);
  const [tourPlaying, setTourPlaying] = useState(true);
  const [tourRunId, setTourRunId] = useState(0);
  const [beatLabel, setBeatLabel] = useState('');
  const [beatProgress, setBeatProgress] = useState({ current: 1, total: 1 });
  const [autoSpeak, setAutoSpeak] = useState(true);

  const errorCountRef = useRef(0);
  const replayCountRef = useRef(0);
  const lastEventAtRef = useRef<Record<string, number>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const autoSpeakRef = useRef(true);
  autoSpeakRef.current = autoSpeak;

  useEffect(() => {
    setAvailableKits(listAllLessonKits());
    setKit(findLessonKitById(initialKitId));
    setStepIdx(0);
    setTourPlaying(true);
    setTourRunId((n) => n + 1);
  }, [initialKitId]);

  const currentStep = useMemo(
    () => kit.board_steps[Math.min(stepIdx, Math.max(0, kit.board_steps.length - 1))],
    [kit, stepIdx]
  );

  const [turn, setTurn] = useState<StudioTurn>(() => ({
    speech: kit.board_steps[0].assistant_turn.speech,
    mood: mapMoodToEmote(kit.board_steps[0].assistant_turn.mood),
    quickReplies: (kit.board_steps[0].assistant_turn.quick_replies || []).slice(0, 3),
    activeTrigger: kit.board_steps[0].trigger,
  }));

  const [history, setHistory] = useState<Array<{ sender: 'user' | 'assistant'; text: string }>>([
    { sender: 'assistant', text: kit.board_steps[0].assistant_turn.speech },
  ]);

  const syncToStep = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(kit.board_steps.length - 1, nextIdx));
      const step = kit.board_steps[clamped];
      setStepIdx(clamped);
      setHighlightLego(false);
      setFocusedLegoSlot(null);
      setShowTimeline(Boolean(step.board_display.timeline_mode));
      setShowClock(step.trigger === 'DRAW_WHITEBOARD_CLOCK' || Boolean(step.board_display.clock_cue));
      setShowDictation(step.trigger === 'OPEN_DICTATION');
      setAudioTrimActive(false);
      setRoleplaySwapped(false);
      setRewriteFeedback(null);
      setCanDoStatus(null);
      errorCountRef.current = 0;
      replayCountRef.current = 0;
      setTurn({
        speech: step.assistant_turn.speech,
        mood: mapMoodToEmote(step.assistant_turn.mood),
        quickReplies: (step.assistant_turn.quick_replies || []).slice(0, 3),
        activeTrigger: step.trigger,
      });
      setActiveBoardSection(null);
      setTourPlaying(true);
      setTourRunId((n) => n + 1);
      setReactionNonce((n) => n + 1);
      setHistory((prev) => [...prev.slice(-8), { sender: 'assistant', text: step.assistant_turn.speech }]);
    },
    [kit.board_steps]
  );

  const switchKit = useCallback((nextKitId: string) => {
    const next = findLessonKitById(nextKitId);
    const first = next.board_steps[0];
    setKit(next);
    setStepIdx(0);
    setHighlightLego(false);
    setFocusedLegoSlot(null);
    setShowTimeline(Boolean(first.board_display.timeline_mode));
    setShowClock(first.trigger === 'DRAW_WHITEBOARD_CLOCK' || Boolean(first.board_display.clock_cue));
    setShowDictation(first.trigger === 'OPEN_DICTATION');
    setAudioTrimActive(false);
    setRoleplaySwapped(false);
    setRewriteFeedback(null);
    setCanDoStatus(null);
    errorCountRef.current = 0;
    replayCountRef.current = 0;
    setTurn({
      speech: first.assistant_turn.speech,
      mood: mapMoodToEmote(first.assistant_turn.mood),
      quickReplies: (first.assistant_turn.quick_replies || []).slice(0, 3),
      activeTrigger: first.trigger,
    });
    setActiveBoardSection(null);
    setTourPlaying(true);
    setTourRunId((n) => n + 1);
    setReactionNonce((n) => n + 1);
    setHistory([{ sender: 'assistant', text: first.assistant_turn.speech }]);
  }, []);

  const canEmitEvent = useCallback((ev: CompanionEvent, cooldownMs = 12_000) => {
    const now = Date.now();
    const prev = lastEventAtRef.current[ev] || 0;
    if (now - prev < cooldownMs) return false;
    lastEventAtRef.current[ev] = now;
    return true;
  }, []);

  const applyTrigger = useCallback(
    (trigger: AssistantActionTrigger | 'none') => {
      if (trigger === 'none') return;
      if (
        trigger === 'HIGHLIGHT_WHITEBOARD_LEGO' ||
        trigger === 'OPEN_LEGO_DECODER' ||
        trigger === 'LAUNCH_AFFIX_DRILL' ||
        trigger === 'OPEN_COLLOCATION_MATCH'
      ) {
        setHighlightLego(true);
      }
      if (trigger === 'DRAW_WHITEBOARD_TIMELINE') setShowTimeline(true);
      if (trigger === 'DRAW_WHITEBOARD_CLOCK') setShowClock(true);
      if (trigger === 'OPEN_DICTATION' || trigger === 'TRIM_AUDIO_SEGMENT') {
        setShowDictation(true);
        if (trigger === 'TRIM_AUDIO_SEGMENT') setAudioTrimActive(true);
      }
      if (trigger === 'OPEN_READALOUD') {
        const text =
          currentStep.board_display.trimmed_segment_for_dictation ||
          currentStep.board_display.lego_segments?.sentence ||
          currentStep.board_display.dialogue_base?.[0] ||
          '';
        if (text) speakEnglish(text, 0.9);
      }
      if (trigger === 'SWITCH_CONVERSATION_DRILL' || trigger === 'START_ROLEPLAY_3D') {
        setRoleplaySwapped(true);
      }
      if (trigger === 'OPEN_LANGUAGE_BOOSTER' || trigger === 'OPEN_CONFIDENCE_BOOSTER') {
        const boosterIdx = kit.board_steps.findIndex(
          (s) => s.lesson_step === '3_language_booster_and_grammar'
        );
        if (boosterIdx >= 0 && boosterIdx !== stepIdx) {
          syncToStep(boosterIdx);
        }
      }
      if (trigger === 'LAUNCH_VIDEO_CLOZE' || trigger === 'TRIGGER_SELF_ASSESSMENT') {
        const clozeIdx = kit.board_steps.findIndex(
          (s) => s.lesson_step === '5_confidence_rewrite_cando'
        );
        if (clozeIdx >= 0 && clozeIdx !== stepIdx) {
          syncToStep(clozeIdx);
        }
      }
      if (trigger === 'RUN_STUDY_GUIDE_DIAGNOSTIC') {
        onOpenGrammar();
      }
    },
    [currentStep.board_display, kit.board_steps, onOpenGrammar, stepIdx, syncToStep]
  );

  const playAudio = useCallback(
    async (text: string, slow = false) => {
      if (!text.trim()) return;
      setAudioPlaying(true);
      replayCountRef.current += 1;

      try {
        const res = await fetch('/api/readaloud/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: text.slice(0, 360),
            voice: 'Kore',
            style: slow
              ? 'Speak slowly and very clearly for an English learner'
              : 'Speak naturally and clearly as an English teacher',
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
          if (data.audioBase64) {
            if (audioRef.current) audioRef.current.pause();
            const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
            audio.playbackRate = slow ? 0.85 : 1.0;
            audioRef.current = audio;
            await new Promise<void>((resolve) => {
              audio.onended = () => resolve();
              audio.onerror = () => resolve();
              void audio.play().catch(() => resolve());
            });
            setAudioPlaying(false);
          } else {
            speakEnglish(text, slow ? 0.72 : 0.95);
            setAudioPlaying(false);
          }
        } else {
          speakEnglish(text, slow ? 0.72 : 0.95);
          setAudioPlaying(false);
        }
      } catch {
        speakEnglish(text, slow ? 0.72 : 0.95);
        setAudioPlaying(false);
      }

      if (replayCountRef.current >= 2 && canEmitEvent('AUDIO_REPLAYED_MULTIPLE', 15_000)) {
        setShowDictation(true);
        setAudioTrimActive(true);
        setTurn((prev) => ({
          ...prev,
          speech:
            'Mình thấy bạn nghe lại câu này nhiều lần. Mình đã cắt nhỏ câu và bật sẵn khung chép chính tả chậm trên bảng để bạn bắt âm dễ hơn nhé.',
          mood: 'think',
          activeTrigger: 'TRIM_AUDIO_SEGMENT',
          quickReplies: ['Đọc chậm lại', 'Sang bước tiếp theo'],
        }));
      }
    },
    [canEmitEvent]
  );

  const sendToAssistant = useCallback(
    async (userMessage: string, event?: CompanionEvent) => {
      const clean = userMessage.trim();
      if (!clean && !event) return;
      setTourPlaying(false);
      setActiveBoardSection(null);
      setFacingYaw(0);
      setReactionNonce((n) => n + 1);
      if (clean) {
        setHistory((prev) => [...prev.slice(-8), { sender: 'user', text: clean }]);
        setInputText('');
      }

      // Built-in instant step transitions for smooth UX
      const lower = clean.toLowerCase();
      if (lower.includes('bước tiếp theo') || lower.includes('sang bước')) {
        if (stepIdx < kit.board_steps.length - 1) {
          syncToStep(stepIdx + 1);
          return;
        }
      }
      if (lower.includes('bước trước')) {
        if (stepIdx > 0) {
          syncToStep(stepIdx - 1);
          return;
        }
      }
      if (lower.includes('nhanh quá') || lower.includes('nghe không ra') || lower.includes('cắt nhỏ')) {
        setShowDictation(true);
        setAudioTrimActive(true);
      }
      if (lower.includes('đồng hồ') || lower.includes('after') || lower.includes('1:40') || lower.includes('20 2 2')) {
        setShowClock(true);
      }
      if (lower.includes('trục thời gian') || lower.includes('timeline')) {
        setShowTimeline(true);
      }
      if (lower.includes('đọc mẫu') || lower.includes('đọc đoạn') || lower.includes('đọc chậm') || lower.includes('đọc nhịp')) {
        const sample =
          currentStep.board_display.clock_cue?.phrase ||
          currentStep.board_display.trimmed_segment_for_dictation ||
          currentStep.board_display.lego_segments?.sentence ||
          currentStep.board_display.dialogue_base?.[0] ||
          'My short-term goal is to improve my English speaking.';
        void playAudio(sample, lower.includes('chậm') || lower.includes('nhịp'));
      }

      setSending(true);
      try {
        const res = await fetch('/api/studio/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: clean,
            event,
            history: history.slice(-6),
            context: {
              kitTitle: kit.title,
              stepId: currentStep.step_id,
              lessonStep: currentStep.lesson_step,
              headline: currentStep.board_display.headline,
              targetVocabulary: currentStep.board_display.target_vocabulary,
              errorCountOnStep: errorCountRef.current,
              audioReplayCount: replayCountRef.current,
            },
          }),
        });

        if (res.ok) {
          const data = (await res.json()) as {
            speech: string;
            englishPhrase?: string;
            mood: string;
            quick_replies: string[];
            action: AssistantActionTrigger | 'none';
            advanceStep?: boolean;
            rewrite_feedback?: OfflineRewriteFeedback | null;
            recurring_error_category?: string | null;
            tool_gap_request?: Parameters<typeof enqueueToolGapRequest>[0] | null;
          };

          if (data.tool_gap_request) {
            enqueueToolGapRequest(data.tool_gap_request);
          }
          if (data.rewrite_feedback) {
            const localSpans = event === 'REWRITE_SUBMITTED' && clean
              ? evaluateRewriteOffline(
                  clean,
                  currentStep.board_display.rewrite_prompt?.target_collocation || ''
                )
              : null;
            setRewriteFeedback({
              ...data.rewrite_feedback,
              sentence: clean || localSpans?.sentence,
              error_spans: localSpans?.error_spans || [],
              recurring_error_category: data.recurring_error_category || null,
            });
          }
          if (data.recurring_error_category && clean) {
            logRecurringError({
              category: data.recurring_error_category,
              detail: data.rewrite_feedback?.layer2_errors?.[0]?.detail || 'Cần lưu ý khi tự viết.',
              sentence: clean,
              kitId: kit.kit_id,
            });
          }

          setResponseSource('ai');
          setTurn({
            speech: data.speech,
            englishPhrase: data.englishPhrase,
            mood: mapMoodToEmote(data.mood),
            quickReplies:
              data.quick_replies.length > 0
                ? data.quick_replies.slice(0, 3)
                : stepIdx < kit.board_steps.length - 1
                ? ['Sang bước tiếp theo']
                : [],
            activeTrigger: data.action === 'none' ? currentStep.trigger : data.action,
          });
          setHistory((prev) => [...prev.slice(-8), { sender: 'assistant', text: data.speech }]);
          if (autoSpeakRef.current) {
            speakVietnameseOrMixed(data.speech, {
              onEnd: () => {
                if (data.englishPhrase && autoSpeakRef.current) {
                  speakEnglish(data.englishPhrase, 0.9);
                }
              },
            });
          }
          applyTrigger(data.action);
          if (data.advanceStep && stepIdx < kit.board_steps.length - 1) {
            syncToStep(stepIdx + 1);
          }
          return;
        }
      } catch {
        // graceful offline fallback below
      } finally {
        setSending(false);
      }

      setResponseSource('local');

      // Deterministic Guided Discovery fallback (works cleanly without API key)
      const isSafetyNet = event === 'REPEATED_ERROR_2X';
      if (isSafetyNet) {
        const hint =
          currentStep.assistant_turn.safety_net_on_2x_error?.hint_speech ||
          'Mình tách nhỏ phần đang vướng trên bảng và phóng to đúng mảnh Lego cần chú ý. Bạn thử quan sát rồi chọn lại nhé.';
        setHighlightLego(true);
        setFocusedLegoSlot('OC');
        setShowTimeline(true);
        if (currentStep.board_display.clock_cue) setShowClock(true);
        setTurn({
          speech: hint,
          mood: 'think',
          activeTrigger: currentStep.board_display.clock_cue
            ? 'DRAW_WHITEBOARD_CLOCK'
            : 'HIGHLIGHT_WHITEBOARD_LEGO',
          quickReplies: ['Mình hiểu rồi, sang bước tiếp theo'],
        });
        if (autoSpeakRef.current) speakVietnameseOrMixed(hint);
        return;
      }

      const fallbackReply =
        lower.includes('entry-level') || lower.includes('giới từ') || lower.includes('very well')
          ? 'Rất chuẩn! Bạn đã nắm đúng bản chất qua ngữ cảnh mà không cần dịch vẹt.'
          : lower.includes('need more practice')
          ? 'Không sao cả, mình sẽ quay lại Language Booster và liên kết bài ngữ pháp để bạn củng cố ngay.'
          : 'Mình ghi nhận ý kiến của bạn! Thử áp dụng cụm từ trên bảng vào một câu thực tế của riêng bạn, hoặc chuyển sang bước tiếp theo nhé.';

      setTurn({
        speech: fallbackReply,
        mood: lower.includes('entry-level') || lower.includes('giới từ') ? 'celebrate' : 'happy',
        activeTrigger: currentStep.trigger,
        quickReplies:
          stepIdx < kit.board_steps.length - 1
            ? ['Sang bước tiếp theo', 'Đọc mẫu cụm này']
            : ['Quay lại từ đầu'],
      });
      if (autoSpeakRef.current) speakVietnameseOrMixed(fallbackReply);
      setHistory((prev) => [...prev.slice(-8), { sender: 'assistant', text: fallbackReply }]);
    },
    [applyTrigger, currentStep, history, kit, playAudio, stepIdx, syncToStep]
  );

  // Proactive multi-beat "Assistant holding chalk" choreography
  useEffect(() => {
    if (!tourPlaying) return;
    const beats = buildTeachingBeats(currentStep);
    if (beats.length === 0) return;

    let cancelled = false;
    let timerId: number | null = null;
    let index = 0;

    const runBeat = () => {
      if (cancelled) return;
      const beat = beats[index];
      setBeatLabel(beat.label);
      setBeatProgress({ current: index + 1, total: beats.length });
      setFacingYaw(beat.facingYaw);
      setActiveBoardSection(beat.section);
      if (beat.jump) setReactionNonce((n) => n + 1);
      if (beat.showClock) setShowClock(true);
      if (beat.showTimeline) setShowTimeline(true);
      if (beat.showDictation) setShowDictation(true);
      if (typeof beat.highlightLego === 'boolean') setHighlightLego(beat.highlightLego);
      if (beat.legoSlot !== undefined) setFocusedLegoSlot(beat.legoSlot);
      if (autoSpeakRef.current) {
        speakVietnameseOrMixed(beat.speech, {
          onEnd: () => {
            if (beat.speakText && autoSpeakRef.current) {
              speakEnglish(beat.speakText, 0.85);
            }
          },
        });
      }

      setTurn((prev) => ({
        ...prev,
        speech: beat.speech,
        mood: beat.mood,
      }));

      if (index < beats.length - 1 && beat.delayMs > 0) {
        index += 1;
        timerId = window.setTimeout(runBeat, beat.delayMs);
      } else {
        setTourPlaying(false);
      }
    };

    runBeat();
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [currentStep, tourPlaying, tourRunId]);

  // Event-driven IDLE_ON_LESSON gentle nudge (once per step, 24s after choreography settles)
  useEffect(() => {
    if (tourPlaying) return;
    const timer = window.setTimeout(() => {
      if (canEmitEvent('IDLE_ON_LESSON', 45_000)) {
        setReactionNonce((n) => n + 1);
        setTurn((prev) => ({
          ...prev,
          speech:
            'Gợi ý nhỏ: bạn có thể chọn một nút trả lời nhanh ngay bên dưới, bấm vào mình để nghe giảng lại, hoặc bật Mic nhé.',
          mood: 'wave',
        }));
      }
    }, 24_000);
    return () => window.clearTimeout(timer);
  }, [stepIdx, tourPlaying, canEmitEvent]);

  const handleToggleMic = () => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      setTurn((prev) => ({
        ...prev,
        speech: 'Trình duyệt này chưa hỗ trợ nhận diện giọng nói. Bạn gõ tin nhắn vào ô bên dưới nhé.',
      }));
      return;
    }
    const recognition = new Rec();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    setListening(true);
    recognition.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript || '';
      if (spoken) {
        setInputText(spoken);
        void sendToAssistant(spoken);
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const handleDictationAttempt = (expected: string, typed: string, correct: boolean) => {
    if (!correct) {
      recordDictationMistake(expected, typed, kit.kit_id);
      errorCountRef.current += 1;
      if (errorCountRef.current >= 2 && canEmitEvent('REPEATED_ERROR_2X', 15_000)) {
        void sendToAssistant('', 'REPEATED_ERROR_2X');
      }
    } else {
      errorCountRef.current = 0;
      setTurn((prev) => ({
        ...prev,
        speech: 'Bắt âm chuẩn rồi đấy! Mình đánh dấu bước này hoàn thành tốt nhé.',
        mood: 'celebrate',
      }));
    }
  };

  const handleSubmitRewrite = (sentence: string) => {
    const collocation = currentStep.board_display.rewrite_prompt?.target_collocation || 'short-term goal';
    const offline = evaluateRewriteOffline(sentence, collocation);
    setRewriteFeedback(offline);
    saveRewriteEntry({
      kitId: kit.kit_id,
      collocation,
      posNote: 'S + V + C',
      sourceSentence: currentStep.board_display.lego_segments?.sentence || collocation,
      learnerSentence: sentence,
      feedbackSummary: offline.layer1_validation,
    });
    if (offline.recurring_error_category) {
      logRecurringError({
        category: offline.recurring_error_category,
        detail: offline.layer2_errors[0]?.detail || 'Lưu ý kiểm tra lại cấu trúc.',
        sentence,
        kitId: kit.kit_id,
      });
    }
    void sendToAssistant(sentence, 'REWRITE_SUBMITTED');
  };

  const handleSelectCanDo = (status: CanDoStatus) => {
    setCanDoStatus(status);
    saveCanDoRecord(kit.kit_id, currentStep.step_id, status);
    if (status === 'need_more_practice') {
      void sendToAssistant('I need more practice', 'NEED_MORE_PRACTICE_SELECTED');
    } else {
      setTurn((prev) => ({
        ...prev,
        speech: 'Tuyệt vời! Bạn đã nắm vững chặng này. Chúng ta có thể ôn lại hoặc quay về trang chủ bất cứ lúc nào.',
        mood: 'celebrate',
        quickReplies: ['Quay lại từ đầu'],
      }));
    }
  };

  const handleQuickReply = (reply: string) => {
    if (reply === 'Quay lại từ đầu') {
      syncToStep(0);
      return;
    }
    if (reply.includes('Very well')) {
      handleSelectCanDo('very_well');
      return;
    }
    if (reply.includes('I need more practice')) {
      handleSelectCanDo('need_more_practice');
      return;
    }
    if (reply === 'Mình hiểu rồi, sang bước tiếp theo') {
      syncToStep(stepIdx + 1);
      return;
    }
    void sendToAssistant(reply);
  };

  const replayCurrentPhrase = () => {
    const text =
      turn.englishPhrase ||
      currentStep.board_display.trimmed_segment_for_dictation ||
      currentStep.board_display.lego_segments?.sentence ||
      currentStep.board_display.target_vocabulary?.[0] ||
      '';
    if (text) void playAudio(text, false);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-slate-900 flex flex-col">
      {/* Minimal Header: single exit link + quiet progress text */}
      <header className="max-w-[1280px] w-full mx-auto px-4 sm:px-8 py-4 flex items-center justify-between">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Trang chủ
        </button>
        <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
          <select
            aria-label="Chọn bài học trên bảng"
            value={kit.kit_id}
            onChange={(e) => switchKit(e.target.value)}
            className="bg-transparent text-xs font-medium text-slate-700 hover:text-slate-900 focus:outline-none cursor-pointer max-w-[200px] sm:max-w-xs truncate"
          >
            {availableKits.map((item) => (
              <option key={item.kit_id} value={item.kit_id}>
                {item.title}
              </option>
            ))}
          </select>
          <span aria-hidden="true">·</span>
          <span className="shrink-0">
            Bước {stepIdx + 1}/{kit.board_steps.length}
          </span>
        </div>
      </header>

      {/* 2-Region Studio: Overhead Interactive Dialog + 3D Companion | Single Interactive Whiteboard */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-8 pb-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Region 1: Interactive Dialog directly above 3D Companion's Head */}
        <aside
          aria-label="Trợ lý 3D"
          className="lg:col-span-4 flex flex-col items-center lg:sticky lg:top-6 gap-3"
        >
          {/* Overhead Speech Dialog Bubble pointing straight down at the owl */}
          <div className="relative w-full rounded-2xl bg-white border border-indigo-200 p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-indigo-700 tabular-nums">
                {beatLabel
                  ? `Nhịp ${beatProgress.current}/${beatProgress.total} · ${beatLabel}`
                  : 'Sẵn sàng tương tác'}
              </p>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (tourPlaying) {
                      setTourPlaying(false);
                    } else {
                      setTourPlaying(true);
                      setTourRunId((n) => n + 1);
                    }
                  }}
                  aria-label={tourPlaying ? 'Tạm dừng dẫn bài' : 'Tự dẫn bài'}
                  className="p-1 text-slate-500 hover:text-indigo-700 rounded-md hover:bg-slate-100"
                >
                  {tourPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReactionNonce((n) => n + 1);
                    setTourPlaying(true);
                    setTourRunId((n) => n + 1);
                  }}
                  aria-label="Giảng lại bước này"
                  className="p-1 text-slate-500 hover:text-indigo-700 rounded-md hover:bg-slate-100"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAutoSpeak((prev) => {
                      const next = !prev;
                      if (next) {
                        speakEnglish(
                          currentStep.board_display.clock_cue?.phrase ||
                            currentStep.board_display.lego_segments?.sentence ||
                            'Ready to learn!',
                          0.9
                        );
                      }
                      return next;
                    });
                  }}
                  aria-label={autoSpeak ? 'Tắt tự đọc' : 'Bật tự đọc'}
                  className={`p-1 rounded-md transition-colors ${
                    autoSpeak ? 'text-indigo-700 bg-indigo-50' : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <p className="text-sm text-slate-900 leading-relaxed">
              {sending ? 'Đang suy nghĩ câu gợi mở cho bạn...' : turn.speech}
            </p>

            {turn.englishPhrase && !sending && (
              <p className="text-xs font-medium text-indigo-700">“{turn.englishPhrase}”</p>
            )}

            {turn.quickReplies.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {turn.quickReplies.slice(0, 3).map((reply) => (
                  <button
                    key={reply}
                    type="button"
                    onClick={() => handleQuickReply(reply)}
                    className="px-3 py-1 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-300 hover:border-indigo-500 hover:text-indigo-700 rounded-lg transition-colors text-left"
                  >
                    {reply}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendToAssistant(inputText);
              }}
              className="flex items-center gap-1.5 pt-2 border-t border-slate-100"
            >
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Trả lời ngay tại đây..."
                className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
              <button
                type="button"
                onClick={handleToggleMic}
                aria-label="Nói bằng micro"
                className={`p-2 rounded-lg border transition-colors shrink-0 ${
                  listening
                    ? 'border-rose-500 bg-rose-50 text-rose-700'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={replayCurrentPhrase}
                aria-label="Nghe lại mẫu câu"
                className="p-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="submit"
                disabled={sending || !inputText.trim()}
                aria-label="Gửi tin nhắn"
                className="p-2 text-white bg-indigo-700 hover:bg-indigo-800 rounded-lg disabled:opacity-50 transition-colors shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>

            {history.length > 1 && (
              <div className="pt-2 border-t border-slate-100 space-y-1 text-[11px] max-h-24 overflow-y-auto">
                {history.slice(-3).map((item, idx) => (
                  <p
                    key={idx}
                    className={
                      item.sender === 'user' ? 'text-slate-500 text-right' : 'text-slate-700'
                    }
                  >
                    <span className="font-medium">
                      {item.sender === 'user' ? 'Bạn: ' : 'Trợ lý: '}
                    </span>
                    {item.text}
                  </p>
                ))}
              </div>
            )}

            {responseSource && (
              <p className="text-[11px] text-slate-400">
                {responseSource === 'ai' ? 'Phản hồi từ AI trực tuyến' : 'Chế độ trợ lý cục bộ'}
              </p>
            )}

            {/* Speech pointer tail pointing straight down at the owl */}
            <span
              aria-hidden="true"
              className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 bg-white border-r border-b border-indigo-200 rotate-45"
            />
          </div>

          <Companion3DCanvas
            companionType="owl"
            level={4}
            emote={sending ? 'think' : turn.mood}
            facingYaw={facingYaw}
            reactionNonce={reactionNonce}
            trackGlobalPointer={facingYaw === 0}
            reactToScroll={false}
            fallbackSize="lg"
            ariaLabel="Trợ lý giảng dạy 3D — bấm để giảng lại"
            onCharacterClick={() => {
              setReactionNonce((n) => n + 1);
              setTourPlaying(true);
              setTourRunId((n) => n + 1);
            }}
            className="w-48 h-48 sm:w-56 sm:h-56 cursor-pointer"
          />
        </aside>

        {/* Region 2: Single Central Interactive Whiteboard */}
        <div className="lg:col-span-8">
          <InteractiveWhiteboard
            kitId={kit.kit_id}
            step={currentStep}
            activeTrigger={turn.activeTrigger}
            activeBoardSection={activeBoardSection}
            highlightLego={highlightLego}
            focusedLegoSlot={focusedLegoSlot}
            showTimeline={showTimeline}
            showClock={showClock}
            showDictation={showDictation}
            audioTrimActive={audioTrimActive}
            roleplaySwapped={roleplaySwapped}
            rewriteFeedback={rewriteFeedback}
            canDoStatus={canDoStatus}
            audioPlaying={audioPlaying}
            onPlayAudio={playAudio}
            onDictationAttempt={handleDictationAttempt}
            onRoleplayTurnDone={() => {
              setRoleplaySwapped(true);
              void sendToAssistant('Mình xong lượt 1 rồi, đổi vai nhé!', 'DIALOGUE_TURN_1_DONE');
            }}
            onSubmitRewrite={handleSubmitRewrite}
            onSelectCanDo={handleSelectCanDo}
            onOpenGrammarUnit={onOpenGrammar}
          />
        </div>
      </main>
    </div>
  );
}
