import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  Cookie,
  Footprints,
  Gamepad2,
  Heart,
  HelpCircle,
  Keyboard,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  Music,
  RotateCcw,
  Send,
  Smile,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { VocabDeck, VocabItem } from '../data/flyersDecks';
import { Assistant3DEmote } from '../three/companionBuilder';
import {
  AssistantSoundKind,
  playAssistantChime,
  canSpeakVietnamese,
  speakVietnameseOrMixed,
  primeSpeechSynthesis,
  voiceDiagnostics,
  formatVoiceDiagnostics,
} from '../utils/assistantAudio';
import { COMPANION_CATALOG, CompanionGuidance, getCompanionStage } from '../utils/companion';
import {
  createProactivityEngine,
  type ProactiveMessage,
  type ProactivityEngine,
} from '../utils/companionProactivity';
import {
  LESSON_STEP_LABELS,
  STEP_COUNT,
  TEASE_TEMPLATES,
  advanceStep,
  buboAccuracyForLevel,
  checkDuelDebt,
  collectPlanInputs,
  currentPlanWords,
  duelOutcomeOf,
  orderedStepIndexes,
  readTutorSession,
  rollBuboAnswer,
  settleDuel,
  setStepOrder,
  shouldTriggerFeynman,
  startSession,
  type SessionPlan,
  type TutorSessionState,
} from '../utils/companionTutor';
import { readCompanionMemory, resolveNickname } from '../utils/companionMemory';
import { buildErrorPatternContext, topErrorPatternBoosts } from '../utils/companionErrorMemory';
import {
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
} from '../utils/speechInput';
import { CloudCompanionState, CompanionType, UserRole } from '../utils/firestoreSync';
import { PracticeMode } from './Header';
import { Companion3DCanvas } from './Companion3DCanvas';
import {
  ASSISTANT_OPEN_EVENT,
  AssistantNavTarget,
  AssistantOpenDetail,
  HERO_SLOT_ID,
  HOME_TAB_CHANGE_EVENT,
  HomeWorkspaceTab,
  LIVE_ACTIVITY_EVENT,
  LiveActivityEvent,
  PET_CARE_SYNC_EVENT,
  PET_DOZE_THRESHOLD,
  PET_HUNGER_STORAGE_KEY,
  PET_MOOD_STORAGE_KEY,
  PET_STAGE_OWNER_EVENT,
  PetShortcutCommand,
  PetStageOwner,
  PetStatusSnapshot,
  dispatchPetShortcut,
  getActiveHomeTab,
  getLatestLiveActivity,
  getPetStageOwner,
  grantPetCareRewards,
  readPetStatus,
  setPetStageOwner,
  stepPetInactivityDecay,
  writePetStatus,
} from '../utils/petBridge';

export interface AssistantPulseEvent {
  nonce: number;
  emote: Assistant3DEmote;
  message?: string;
  moodDelta?: number;
}

type ProactiveAction = AssistantNavTarget | 'feed' | 'soothe' | 'speak-word' | 'hint-word';

interface ProactiveBubblePrompt {
  id: string;
  text: string;
  primary?: {
    label: string;
    action: ProactiveAction;
  };
  secondary?: {
    label: string;
    action: ProactiveAction;
  };
}

interface VirtualAssistant3DProps {
  routeView: string;
  mode: PracticeMode;
  user: User | null;
  role: UserRole;
  companion: CloudCompanionState;
  guidance: CompanionGuidance;
  activeDeck: VocabDeck | null;
  currentItem: VocabItem | null;
  vocabPool: VocabItem[];
  score: number;
  streak: number;
  pulse: AssistantPulseEvent | null;
  onTriggerGuidanceAction: () => void;
  onNavigateAction?: (target: AssistantNavTarget) => void;
  onSpeakWord: (text: string) => void;
  onUpdateCompanionProfile: (type: CompanionType, name: string) => void;
  onAwardMiniXp?: (xpAmount: number, taskId: string) => void;
  onGoHome: () => void;
}

const PREF_KEY = 'flyers_3d_assistant_prefs_v2';
const MOOD_STORAGE_KEY = PET_MOOD_STORAGE_KEY;
const HUNGER_STORAGE_KEY = PET_HUNGER_STORAGE_KEY;

interface StoredPrefs {
  minimized: boolean;
  roamEnabled: boolean;
  muted: boolean;
  voiceReply: boolean;
  posXRatio: number;
  posYRatio: number;
}

function loadPrefs(): StoredPrefs {
  const defaults: StoredPrefs = {
    minimized: false,
    roamEnabled: false,
    muted: false,
    voiceReply: true,
    posXRatio: 0.97,
    posYRatio: 0.96,
  };
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<StoredPrefs>;
    return {
      minimized: Boolean(parsed.minimized),
      roamEnabled: Boolean(parsed.roamEnabled),
      muted: Boolean(parsed.muted),
      voiceReply: parsed.voiceReply === undefined ? true : Boolean(parsed.voiceReply),
      posXRatio: 0.97,
      posYRatio: 0.96,
    };
  } catch {
    return defaults;
  }
}

function describeMoodState(
  happiness: number,
  satiety: number,
  isSulky: boolean
): {
  label: string;
  barColor: string;
  textColor: string;
} {
  if (happiness < PET_DOZE_THRESHOLD || satiety < PET_DOZE_THRESHOLD) {
    return {
      label: 'Đang ngủ gật',
      barColor: 'bg-[#6366F1]',
      textColor: 'text-[#4F46E5]',
    };
  }
  if (isSulky || happiness < 35) {
    return {
      label: 'Đang giận dỗi',
      barColor: 'bg-[#DC2626]',
      textColor: 'text-[#B91C1C]',
    };
  }
  if (happiness >= 80) {
    return {
      label: 'Rất vui vẻ',
      barColor: 'bg-[#158D64]',
      textColor: 'text-[#158D64]',
    };
  }
  if (happiness >= 50) {
    return {
      label: 'Hào hứng',
      barColor: 'bg-[#0EA5E9]',
      textColor: 'text-[#0284C7]',
    };
  }
  return {
    label: 'Hơi buồn nhẹ',
    barColor: 'bg-[#D97706]',
    textColor: 'text-[#B45309]',
  };
}

interface MiniQuizQuestion {
  target: VocabItem;
  options: VocabItem[];
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  englishPhrase?: string;
  suggestedAction?: AssistantNavTarget | 'none';
  suggestedActionLabel?: string;
}

interface AssistantChatResponsePayload {
  replyVi?: string;
  englishPhrase?: string;
  emotion?: string;
  action?: string;
  moodDelta?: number;
  suggestedAction?: string;
  suggestedActionLabel?: string;
  code?: string;
  error?: string;
}

// Proactivity 2.0: LLM viết lời nhắc chủ động — dùng chung route chat; lỗi/sai shape → engine fallback template.
async function generateProactiveLine(prompt: string): Promise<string> {
  const res = await fetch('/api/assistant/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: prompt, history: [], context: {} }),
  });
  if (!res.ok) throw new Error(`proactive llm HTTP ${res.status}`);
  const data = (await res.json()) as { replyVi?: unknown; englishPhrase?: unknown };
  if (typeof data.replyVi !== 'string' || !data.replyVi.trim()) throw new Error('proactive llm empty reply');
  return JSON.stringify({
    text: data.replyVi,
    englishPhrase: typeof data.englishPhrase === 'string' ? data.englishPhrase : undefined,
  });
}

const NAV_ACTION_DEFAULT_LABEL: Record<AssistantNavTarget, string> = {
  'next-quest': 'Làm nhiệm vụ tiếp theo',
  classroom: 'Mở Lộ trình lớp',
  grammar: 'Mở Phòng Ngữ pháp',
  games: 'Chơi Mini Game',
  minigame: 'Vào Mini Game',
  part1: 'Luyện Part 1',
  part2: 'Luyện Part 2',
  flashcards: 'Mở Thẻ ghi nhớ',
  dictation: 'Luyện Nghe chính tả',
  'pet-play': 'Chơi đố từ (+XP)',
};

function mapEmoteToSound(nextEmote: Assistant3DEmote): AssistantSoundKind {
  switch (nextEmote) {
    case 'dance':
    case 'sing':
    case 'spin_flip':
      return 'dance';
    case 'celebrate':
    case 'cheer':
      return 'celebrate';
    case 'happy':
    case 'eat':
    case 'cuddle':
      return 'happy';
    case 'sulky':
    case 'sad':
      return 'sulky';
    case 'think':
      return 'think';
    case 'wave':
      return 'greet';
    default:
      return 'talk';
  }
}

function buildMiniQuizQuestion(pool: VocabItem[]): MiniQuizQuestion | null {
  const valid = pool.filter((item) => item.en.trim() && item.vi.trim());
  if (valid.length < 3) return null;
  const target = valid[Math.floor(Math.random() * valid.length)];
  const distractors = valid
    .filter((item) => item.id !== target.id && item.vi.toLowerCase() !== target.vi.toLowerCase())
    .sort(() => Math.random() - 0.5)
    .slice(0, 2);
  if (distractors.length < 2) return null;
  const options = [target, ...distractors].sort(() => Math.random() - 0.5);
  return { target, options };
}

export function VirtualAssistant3D({
  routeView,
  mode,
  user,
  role,
  companion,
  guidance,
  activeDeck,
  currentItem,
  vocabPool,
  score,
  streak,
  pulse,
  onTriggerGuidanceAction,
  onNavigateAction,
  onSpeakWord,
  onUpdateCompanionProfile,
  onAwardMiniXp,
  onGoHome,
}: VirtualAssistant3DProps) {
  const initialPrefs = useMemo(() => loadPrefs(), []);
  const [minimized, setMinimized] = useState(initialPrefs.minimized);
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'play'>('chat');
  const [roamEnabled, setRoamEnabled] = useState(initialPrefs.roamEnabled);
  const [muted, setMuted] = useState(initialPrefs.muted);
  const [voiceReply, setVoiceReply] = useState(initialPrefs.voiceReply);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [voiceDiagText, setVoiceDiagText] = useState<string | null>(null);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<{
    code?: string;
    message: string;
    retryText?: string;
  } | null>(null);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);

  const initialPet = useMemo(() => readPetStatus(), []);
  const [happiness, setHappiness] = useState<number>(initialPet.happiness);
  const [satiety, setSatiety] = useState<number>(initialPet.satiety);
  const [treats, setTreats] = useState<number>(initialPet.treats);
  const [pats, setPats] = useState<number>(initialPet.pats);
  const [dances, setDances] = useState<number>(initialPet.dances);
  const initialDozing =
    initialPet.happiness < PET_DOZE_THRESHOLD || initialPet.satiety < PET_DOZE_THRESHOLD;
  const [emote, setEmote] = useState<Assistant3DEmote>(
    initialDozing ? 'nap' : initialPet.happiness < 35 ? 'sulky' : 'wave'
  );
  const [reactionNonce, setReactionNonce] = useState(0);
  const [facingYaw, setFacingYaw] = useState(-0.18);
  const [floatingLine, setFloatingLine] = useState<string | null>(null);
  const [proactivePrompt, setProactivePrompt] = useState<ProactiveBubblePrompt | null>(null);
  const [homeTab, setHomeTab] = useState<HomeWorkspaceTab>(() => getActiveHomeTab());
  const [stageOwner, setStageOwnerState] = useState<PetStageOwner>(() => getPetStageOwner());
  const [isWalkingHome, setIsWalkingHome] = useState(false);
  const [revealedHintWordId, setRevealedHintWordId] = useState<string | null>(null);
  const [liveActivity, setLiveActivity] = useState<LiveActivityEvent | null>(() =>
    getLatestLiveActivity()
  );

  const [miniQuestion, setMiniQuestion] = useState<MiniQuizQuestion | null>(null);
  const [miniFeedback, setMiniFeedback] = useState<{
    correct: boolean;
    message: string;
  } | null>(null);
  const [miniWins, setMiniWins] = useState(0);

  const stageInfo = useMemo(() => getCompanionStage(companion.xp), [companion.xp]);
  const isDozing = happiness < PET_DOZE_THRESHOLD || satiety < PET_DOZE_THRESHOLD;
  const isSulky = !isDozing && happiness < 35;

  const resolveRestEmote = useCallback(
    (h: number, s: number): Assistant3DEmote =>
      h < PET_DOZE_THRESHOLD || s < PET_DOZE_THRESHOLD ? 'nap' : h < 35 ? 'sulky' : 'idle',
    []
  );

  const isCompactCornerMode = !(routeView === 'home' && homeTab === 'pet');
  const getCharSize = useCallback(
    () =>
      typeof window !== 'undefined' && window.innerWidth < 640
        ? isCompactCornerMode
          ? 88
          : 112
        : isCompactCornerMode
        ? 108
        : 138,
    [isCompactCornerMode]
  );

  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 800, y: 500 };
    const size = getCharSize();
    return {
      x: Math.max(12, window.innerWidth - size - 16),
      y: Math.max(72, window.innerHeight - size - 16),
    };
  });

  const posRef = useRef(position);
  posRef.current = position;
  const restPosRef = useRef(position);
  const manualFloatRef = useRef(false);
  const returningHomeRef = useRef(false);
  const walkHomeRafRef = useRef(0);
  const draggingRef = useRef<{
    active: boolean;
    moved: boolean;
    startPointerX: number;
    startPointerY: number;
    startPosX: number;
    startPosY: number;
  }>({
    active: false,
    moved: false,
    startPointerX: 0,
    startPointerY: 0,
    startPosX: 0,
    startPosY: 0,
  });

  const emoteTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const wrongStreakRef = useRef<number>(0);
  const miniNextTimerRef = useRef<number | null>(null);
  const awardedLiveTaskIdsRef = useRef<Set<string>>(new Set());
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);
  // Spec A proactivity engine (thuần logic) + activity tracking cho snapshot
  const proactivityRef = useRef<ProactivityEngine | null>(null);
  if (!proactivityRef.current) proactivityRef.current = createProactivityEngine({ llmGenerate: generateProactiveLine });
  const lastActivityAtRef = useRef<number>(Date.now());
  const awaySinceRef = useRef<number | null>(null);

  // Spec B: gia sư — state buổi học + mirror ref cho event closures
  const [tutorSession, setTutorSession] = useState<TutorSessionState>(() => readTutorSession());
  const tutorSessionRef = useRef(tutorSession);
  useEffect(() => {
    tutorSessionRef.current = tutorSession;
  }, [tutorSession]);
  const [duelScore, setDuelScore] = useState({ user: 0, bubo: 0 });
  const duelScoreRef = useRef(duelScore);
  const offPlanCommentedRef = useRef(false);
  const [feynmanQuiz, setFeynmanQuiz] = useState<{ word: VocabItem; options: VocabItem[]; done: boolean } | null>(null);
  const tutorStepDoneRef = useRef<number>(-1);
  const duelSoftTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setSpeechSupported(isSpeechRecognitionSupported());
    }
    return () => {
      if (miniNextTimerRef.current) window.clearTimeout(miniNextTimerRef.current);
      if (emoteTimerRef.current) window.clearTimeout(emoteTimerRef.current);
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      chatAbortRef.current?.abort();
      speechRecRef.current?.stop();
    };
  }, []);

  const lastLiveEventSigRef = useRef<string>('');
  const livePrevKindPhaseRef = useRef<string>('');
  const liveStatusRef = useRef({
    happiness,
    satiety,
    treats,
    pats,
    dances,
    muted,
    voiceReply,
    expanded,
    minimized,
    stageOwner,
    isWalkingHome,
    onAwardMiniXp,
  });
  liveStatusRef.current = {
    happiness,
    satiety,
    treats,
    pats,
    dances,
    muted,
    voiceReply,
    expanded,
    minimized,
    stageOwner,
    isWalkingHome,
    onAwardMiniXp,
  };

  const clampToViewport = useCallback(
    (x: number, y: number) => {
      const size = getCharSize();
      const minX = 10;
      const minY = 64;
      const maxX = Math.max(minX, window.innerWidth - size - 12);
      const maxY = Math.max(minY, window.innerHeight - size - 14);
      return {
        x: Math.min(maxX, Math.max(minX, x)),
        y: Math.min(maxY, Math.max(minY, y)),
      };
    },
    [getCharSize]
  );

  useEffect(() => {
    try {
      const size = getCharSize();
      const prefs: StoredPrefs = {
        minimized,
        roamEnabled,
        muted,
        voiceReply,
        posXRatio: (position.x + size) / Math.max(320, window.innerWidth),
        posYRatio: (position.y + size) / Math.max(320, window.innerHeight),
      };
      localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage errors
    }
  }, [minimized, roamEnabled, muted, voiceReply, position]);

  useEffect(() => {
    try {
      localStorage.setItem(MOOD_STORAGE_KEY, String(happiness));
      localStorage.setItem(HUNGER_STORAGE_KEY, String(satiety));
    } catch {
      // ignore
    }
  }, [happiness, satiety]);

  useEffect(() => {
    const onResize = () => setPosition((prev) => clampToViewport(prev.x, prev.y));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [clampToViewport]);

  useEffect(() => {
    manualFloatRef.current = false;
  }, [routeView, homeTab]);

  useEffect(() => {
    const onHomeTab = (ev: Event) => {
      const detail = (ev as CustomEvent<{ tab: HomeWorkspaceTab }>).detail;
      if (detail?.tab) setHomeTab(detail.tab);
    };
    const onOwnerSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{ owner: PetStageOwner }>).detail;
      if (detail?.owner) setStageOwnerState(detail.owner);
    };
    window.addEventListener(HOME_TAB_CHANGE_EVENT, onHomeTab);
    window.addEventListener(PET_STAGE_OWNER_EVENT, onOwnerSync);
    return () => {
      window.removeEventListener(HOME_TAB_CHANGE_EVENT, onHomeTab);
      window.removeEventListener(PET_STAGE_OWNER_EVENT, onOwnerSync);
    };
  }, []);

  // Strict Single-Character Ownership + Smooth Walk-Home to Hero Slot on Scroll Up
  useEffect(() => {
    const cancelWalkHome = (restoreEmote = true) => {
      if (!returningHomeRef.current) return;
      returningHomeRef.current = false;
      window.cancelAnimationFrame(walkHomeRafRef.current);
      setIsWalkingHome(false);
      if (restoreEmote) {
        setEmote(resolveRestEmote(liveStatusRef.current.happiness, liveStatusRef.current.satiety));
      }
    };

    const reconcile = () => {
      const slotEl =
        routeView === 'home' && homeTab === 'pet'
          ? document.getElementById(HERO_SLOT_ID)
          : null;

      if (!slotEl) {
        cancelWalkHome(false);
        const size = getCharSize();
        const cornerPos = clampToViewport(
          window.innerWidth - size - 16,
          window.innerHeight - size - 16
        );
        if (getPetStageOwner() !== 'floating') {
          if (!manualFloatRef.current) {
            restPosRef.current = cornerPos;
            setPosition(cornerPos);
            setFacingYaw(-0.22);
          } else {
            setPosition(clampToViewport(restPosRef.current.x, restPosRef.current.y));
          }
          setPetStageOwner('floating');
        } else if (!manualFloatRef.current) {
          restPosRef.current = cornerPos;
          setPosition(cornerPos);
        }
        return;
      }

      const rect = slotEl.getBoundingClientRect();
      const size = getCharSize();

      if (getPetStageOwner() === 'hero') {
        if (rect.bottom <= 105 || rect.top >= window.innerHeight - 24) {
          setPosition(clampToViewport(restPosRef.current.x, restPosRef.current.y));
          setEmote('wave');
          setPetStageOwner('floating');
        }
        return;
      }

      const homeVisible =
        rect.width > 0 &&
        rect.height > 0 &&
        rect.bottom > 125 &&
        rect.top >= 44 &&
        rect.top < window.innerHeight - 50;

      if (!homeVisible) {
        if (returningHomeRef.current && (rect.bottom <= 95 || rect.top >= window.innerHeight - 20)) {
          cancelWalkHome(true);
        }
        return;
      }

      if (manualFloatRef.current) return;

      if (minimized) {
        setPetStageOwner('hero');
        return;
      }

      if (returningHomeRef.current) return;

      returningHomeRef.current = true;
      setIsWalkingHome(true);
      setProactivePrompt(null);
      const startX = posRef.current.x;
      const startY = posRef.current.y;
      const durationMs = 560;
      const startTs = performance.now();

      const stepWalk = (now: number) => {
        if (!returningHomeRef.current) return;
        const liveSlot = document.getElementById(HERO_SLOT_ID);
        if (!liveSlot) {
          cancelWalkHome(false);
          return;
        }
        const liveRect = liveSlot.getBoundingClientRect();
        if (liveRect.bottom <= 95 || liveRect.top >= window.innerHeight - 20) {
          cancelWalkHome(true);
          return;
        }

        const targetX = liveRect.left + (liveRect.width - size) / 2;
        const targetY = liveRect.top + (liveRect.height - size) / 2;
        const p = Math.min(1, (now - startTs) / durationMs);
        const eased = 1 - Math.pow(1 - p, 3);
        const dx = targetX - startX;
        const arcY = -Math.sin(p * Math.PI) * 20;

        setEmote('walk');
        setFacingYaw(dx < -10 ? -0.45 : dx > 10 ? 0.45 : 0);
        setPosition({
          x: startX + dx * eased,
          y: startY + (targetY - startY) * eased + arcY,
        });

        if (p < 1) {
          walkHomeRafRef.current = window.requestAnimationFrame(stepWalk);
        } else {
          returningHomeRef.current = false;
          setIsWalkingHome(false);
          setFacingYaw(-0.18);
          setEmote('wave');
          setPetStageOwner('hero');
        }
      };

      walkHomeRafRef.current = window.requestAnimationFrame(stepWalk);
    };

    const rafInit = window.requestAnimationFrame(reconcile);
    window.addEventListener('scroll', reconcile, { passive: true });
    window.addEventListener('resize', reconcile);
    return () => {
      window.cancelAnimationFrame(rafInit);
      window.removeEventListener('scroll', reconcile);
      window.removeEventListener('resize', reconcile);
      cancelWalkHome(false);
    };
  }, [routeView, homeTab, minimized, clampToViewport, getCharSize, happiness]);

  // Periodic inactivity decay so Vui vẻ & No bụng drop over time and trigger nap below 20%
  useEffect(() => {
    const timer = window.setInterval(() => {
      const updated = stepPetInactivityDecay();
      if (updated) {
        setHappiness(updated.happiness);
        setSatiety(updated.satiety);
        if (updated.happiness < PET_DOZE_THRESHOLD || updated.satiety < PET_DOZE_THRESHOLD) {
          setEmote('nap');
        }
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onCareSync = (ev: Event) => {
      const detail = (ev as CustomEvent<PetStatusSnapshot>).detail;
      if (!detail || detail.source === 'floating') return;
      setHappiness(detail.happiness);
      setSatiety(detail.satiety);
      setTreats(detail.treats);
      setPats(detail.pats);
      setDances(detail.dances);
      const nextDozing =
        detail.happiness < PET_DOZE_THRESHOLD || detail.satiety < PET_DOZE_THRESHOLD;
      if (detail.lastAction === 'decay') {
        if (nextDozing) {
          setEmote('nap');
        }
      } else if (detail.lastAction === 'chat') {
        setEmote(detail.emote || (nextDozing ? 'nap' : 'talk'));
      } else if (nextDozing) {
        setEmote('nap');
      } else if (detail.lastAction === 'tease') {
        setEmote('sulky');
      } else if (detail.lastAction === 'pet' || detail.lastAction === 'reward') {
        setEmote('celebrate');
      } else if (detail.lastAction === 'feed') {
        setEmote('happy');
      } else if (detail.lastAction === 'dance') {
        setEmote('dance');
      }
    };
    const onOpenPanel = (ev: Event) => {
      const detail = (ev as CustomEvent<AssistantOpenDetail | undefined>).detail;
      const requestedTab = detail?.tab === 'play' ? 'play' : 'chat';
      setMinimized(false);
      setActiveTab(requestedTab);
      setExpanded(true);
      setProactivePrompt(null);
    };
    window.addEventListener(PET_CARE_SYNC_EVENT, onCareSync);
    window.addEventListener(ASSISTANT_OPEN_EVENT, onOpenPanel);
    return () => {
      window.removeEventListener(PET_CARE_SYNC_EVENT, onCareSync);
      window.removeEventListener(ASSISTANT_OPEN_EVENT, onOpenPanel);
    };
  }, []);

  const showFloatingLine = useCallback((line: string, durationMs = 4600) => {
    setFloatingLine(line);
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setFloatingLine(null), durationMs);
  }, []);

  const triggerEmoteAction = useCallback(
    (
      nextEmote: Assistant3DEmote,
      options?: {
        durationMs?: number;
        jumpSpin?: boolean;
        sound?: 'greet' | 'happy' | 'celebrate' | 'dance' | 'sulky' | 'think' | 'talk' | 'step';
        line?: string;
        speakLine?: boolean;
        followUp?: { text: string; rate?: number };
        moodDelta?: number;
        satietyDelta?: number;
        autoReset?: boolean;
      }
    ) => {
      const snap = liveStatusRef.current;
      setEmote(nextEmote);
      if (options?.jumpSpin) {
        setReactionNonce((n) => n + 1);
      }
      if (options?.sound) {
        playAssistantChime(options.sound, snap.muted);
      }
      let nextHappiness = snap.happiness;
      let nextSatiety = snap.satiety;
      if (typeof options?.moodDelta === 'number' && options.moodDelta !== 0) {
        nextHappiness = Math.max(0, Math.min(100, snap.happiness + options.moodDelta));
        setHappiness(nextHappiness);
      }
      if (typeof options?.satietyDelta === 'number' && options.satietyDelta !== 0) {
        nextSatiety = Math.max(0, Math.min(100, snap.satiety + options.satietyDelta));
        setSatiety(nextSatiety);
      }
      if (
        (typeof options?.moodDelta === 'number' && options.moodDelta !== 0) ||
        (typeof options?.satietyDelta === 'number' && options.satietyDelta !== 0)
      ) {
        writePetStatus({
          happiness: nextHappiness,
          satiety: nextSatiety,
          source: 'floating',
        });
      }
      // Mirror emote về habitat canvas (trang chủ hero slot vẽ pet riêng) qua event 'chat'
      writePetStatus({
        happiness: nextHappiness,
        satiety: nextSatiety,
        lastAction: 'chat',
        emote: nextEmote,
        jumpSpin: options?.jumpSpin,
        source: 'floating',
      });
      if (options?.line) {
        showFloatingLine(options.line, options.durationMs ? Math.max(3200, options.durationMs) : 4600);
        if (options.speakLine) {
          if (canSpeakVietnamese()) {
            speakVietnameseOrMixed(options.line, {
              muted: snap.muted || !snap.voiceReply,
              followUp: options.followUp,
            });
          } else if (options.followUp?.text) {
            // Máy KHÔNG có giọng vi nào: nói English thay vì đọc vi kiểu Anh.
            // Bubble text vẫn tiếng Việt.
            speakVietnameseOrMixed(options.followUp.text, {
              muted: snap.muted || !snap.voiceReply,
            });
          }
        }
      }

      if (emoteTimerRef.current) window.clearTimeout(emoteTimerRef.current);
      const persistEmote =
        !options?.autoReset &&
        (nextEmote === 'sulky' || nextEmote === 'sad' || nextEmote === 'nap')
          ? nextEmote
          : null;
      if (!persistEmote && nextEmote !== 'idle') {
        emoteTimerRef.current = window.setTimeout(() => {
          setEmote((curr) =>
            curr === nextEmote
              ? resolveRestEmote(liveStatusRef.current.happiness, liveStatusRef.current.satiety)
              : curr
          );
        }, options?.durationMs || 3200);
      }
    },
    [resolveRestEmote, showFloatingLine]
  );

  // Hiển thị message engine: bubble + emote + TTS qua pipeline có sẵn, markFired tại đây
  const displayProactiveMessage = useCallback(
    (msg: ProactiveMessage) => {
      const now = Date.now();
      proactivityRef.current?.markFired(msg.trigger, now);
      proactiveCooldownRef.current = now; // giữ idle scheduler 14s sau message engine
      setProactivePrompt({
        id: `pro-${now}`,
        text: msg.text,
        primary: msg.suggestedAction
          ? {
              label: msg.chips?.[0] || NAV_ACTION_DEFAULT_LABEL[msg.suggestedAction],
              action: msg.suggestedAction,
            }
          : undefined,
      });
      triggerEmoteAction(msg.emote, {
        line: msg.text,
        speakLine: true,
        sound: mapEmoteToSound(msg.emote),
        autoReset: true,
      });
    },
    [triggerEmoteAction]
  );
  // Ref giữ callback mới nhất cho interval 45s — interval không bị reset khi displayProactiveMessage đổi identity
  const displayProactiveMsgRef = useRef(displayProactiveMessage);
  displayProactiveMsgRef.current = displayProactiveMessage;

  // Clear live activity banner when back on home pet habitat tab
  useEffect(() => {
    if (routeView === 'home' && homeTab === 'pet') {
      setLiveActivity(null);
      livePrevKindPhaseRef.current = '';
    }
  }, [routeView, homeTab]);

  // Live activity telemetry subscription (all 5 mini-games + flashcards + video + grammar + review + worksheet)
  useEffect(() => {
    const FAST_GAME_KINDS = new Set(['memory', 'boss', 'blitz', 'rain', 'scramble']);

    const resolveEmote = (ev: LiveActivityEvent): Assistant3DEmote => {
      if (ev.emote) return ev.emote;
      if (ev.phase === 'win') return 'dance';
      if (ev.phase === 'lose') return 'sad';
      if (ev.outcome === 'combo' || ev.outcome === 'great') return 'dance';
      if (ev.outcome === 'good') return 'celebrate';
      if (ev.outcome === 'miss') return 'shake_head';
      if (ev.outcome === 'danger') return 'sulky';
      if (ev.phase === 'menu' || ev.phase === 'paused') return 'think';
      return 'nod';
    };

    const resolveDuration = (nextEmote: Assistant3DEmote, ev: LiveActivityEvent): number => {
      if (ev.phase === 'win' || nextEmote === 'dance') return 3600;
      if (ev.phase === 'lose' || nextEmote === 'sad') return 3400;
      if (nextEmote === 'celebrate') return 2600;
      if (nextEmote === 'sulky') return 2200;
      if (nextEmote === 'shake_head') return 1200;
      if (nextEmote === 'think') return 1800;
      return 1400;
    };

    const onLiveActivity = (rawEvent: Event) => {
      const ev = (rawEvent as CustomEvent<LiveActivityEvent>).detail;
      if (!ev) return;

      const sig = `${ev.activityKind}:${ev.phase}:${ev.timestamp ?? ''}`;
      if (ev.timestamp && lastLiveEventSigRef.current === sig) return;
      lastLiveEventSigRef.current = sig;

      if (ev.phase === 'exit') {
        setLiveActivity(null);
        livePrevKindPhaseRef.current = '';
        if (!liveStatusRef.current.expanded) {
          setEmote(
            resolveRestEmote(liveStatusRef.current.happiness, liveStatusRef.current.satiety)
          );
        }
        return;
      }

      setLiveActivity(ev);
      if (!ev.silentSpeech || ev.phase === 'win' || ev.phase === 'lose' || ev.outcome === 'combo') {
        setProactivePrompt(null);
      }

      if (ev.xpReward && !awardedLiveTaskIdsRef.current.has(ev.xpReward.taskId)) {
        awardedLiveTaskIdsRef.current.add(ev.xpReward.taskId);
        liveStatusRef.current.onAwardMiniXp?.(ev.xpReward.amount, ev.xpReward.taskId);
      }

      if (ev.careReward) {
        const updated = grantPetCareRewards({
          treats: ev.careReward.treats,
          pats: ev.careReward.pats,
          dances: ev.careReward.dances,
          happinessDelta: ev.moodDelta || 0,
          satietyDelta: ev.satietyDelta || 0,
          caption: ev.careReward.caption,
          source: 'floating',
        });
        setTreats(updated.treats);
        setPats(updated.pats);
        setDances(updated.dances);
        setHappiness(updated.happiness);
        setSatiety(updated.satiety);
      }

      const snap = liveStatusRef.current;
      const key = `${ev.activityKind}:${ev.phase}`;
      const enteringPlaying = ev.phase === 'playing' && livePrevKindPhaseRef.current !== key;
      livePrevKindPhaseRef.current = key;

      // Tuck gently to bottom corner watch spot when entering a game if currently blocking center board
      if (
        enteringPlaying &&
        snap.stageOwner === 'floating' &&
        !snap.expanded &&
        !snap.minimized &&
        !draggingRef.current.active &&
        !returningHomeRef.current &&
        typeof window !== 'undefined'
      ) {
        const cur = posRef.current;
        const size = getCharSize();
        const inMiddleArea =
          cur.x > window.innerWidth * 0.18 &&
          cur.x < window.innerWidth * 0.72 &&
          cur.y < window.innerHeight * 0.72;
        if (inMiddleArea) {
          const cornerPos = clampToViewport(
            window.innerWidth - size - 16,
            window.innerHeight - size - 16
          );
          restPosRef.current = cornerPos;
          setPosition(cornerPos);
          setFacingYaw(-0.32);
        }
      }

      // Face toward center game board when cheering or reacting strongly
      if (typeof window !== 'undefined' && (ev.outcome === 'combo' || ev.phase === 'win' || ev.jumpSpin)) {
        const curX = posRef.current.x;
        setFacingYaw(curX + getCharSize() / 2 > window.innerWidth / 2 ? -0.34 : 0.34);
      }

      const nextEmote = resolveEmote(ev);
      const isFastGame = FAST_GAME_KINDS.has(ev.activityKind);
      let sound: 'greet' | 'happy' | 'celebrate' | 'dance' | 'sulky' | 'think' | 'talk' | undefined;
      if (isFastGame) {
        if (ev.phase === 'win') sound = 'dance';
        else if (ev.phase === 'lose') sound = 'sulky';
        else if (ev.outcome === 'combo') sound = 'celebrate';
      } else if (!ev.silentSpeech) {
        if (ev.phase === 'win' || ev.outcome === 'great') sound = 'dance';
        else if (ev.outcome === 'good') sound = 'celebrate';
        else if (ev.outcome === 'miss' || ev.phase === 'lose') sound = 'think';
        else if (nextEmote === 'talk') sound = 'talk';
      }

      triggerEmoteAction(nextEmote, {
        durationMs: resolveDuration(nextEmote, ev),
        jumpSpin: ev.jumpSpin ?? (ev.phase === 'win' || ev.outcome === 'combo'),
        sound,
        line: !ev.silentSpeech ? ev.message : undefined,
        moodDelta: ev.careReward ? undefined : ev.moodDelta,
        satietyDelta: ev.careReward ? undefined : ev.satietyDelta,
        autoReset: true,
      });

      // Spec A: comment trận game (chỉ khi đang focus, engine tự giữ cooldown + cap)
      const gameOutcome =
        ev.phase === 'win' ? 'win' : ev.outcome === 'combo' ? 'combo' : ev.outcome === 'miss' ? 'miss' : null;
      if (gameOutcome) {
        const comment = proactivityRef.current?.evaluateGameComment(gameOutcome);
        if (comment) displayProactiveMessage(comment);
      }
    };

    window.addEventListener(LIVE_ACTIVITY_EVENT, onLiveActivity);
    return () => window.removeEventListener(LIVE_ACTIVITY_EVENT, onLiveActivity);
  }, [clampToViewport, displayProactiveMessage, triggerEmoteAction]);

  // Initial welcome wave
  useEffect(() => {
    if (isDozing) {
      setEmote('nap');
      return;
    }
    if (isSulky) {
      setEmote('sulky');
      return;
    }
    const t = window.setTimeout(() => {
      setEmote('wave');
      emoteTimerRef.current = window.setTimeout(() => setEmote('idle'), 2600);
    }, 450);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // React to study feedback pulses from App.tsx
  useEffect(() => {
    if (!pulse) return;
    if (pulse.emote === 'celebrate' || pulse.emote === 'happy' || pulse.emote === 'dance') {
      wrongStreakRef.current = 0;
      const delta = typeof pulse.moodDelta === 'number' ? pulse.moodDelta : 12;
      triggerEmoteAction(pulse.emote, {
        jumpSpin: true,
        sound: pulse.emote === 'dance' ? 'dance' : 'celebrate',
        line: pulse.message,
        durationMs: 3200,
        moodDelta: delta,
        satietyDelta: 4,
      });
    } else if (pulse.emote === 'think' || pulse.emote === 'shake_head' || pulse.emote === 'sulky') {
      wrongStreakRef.current += 1;
      const escalateSulky = wrongStreakRef.current >= 3 || pulse.emote === 'sulky';
      const targetEmote: Assistant3DEmote = escalateSulky ? 'sulky' : pulse.emote;
      const line = escalateSulky
        ? `Hứ! Sai ${wrongStreakRef.current} câu rồi nha, ${companion.companionName} giận dỗi chút xíu đây — bấm Gợi ý để mình giúp nào!`
        : pulse.message;
      triggerEmoteAction(targetEmote, {
        sound: escalateSulky ? 'sulky' : 'think',
        line,
        durationMs: escalateSulky ? 5000 : 2800,
        moodDelta: escalateSulky ? -18 : -6,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pulse?.nonce]);

  // Auto-roaming across screen edges when idle & floating owns the character
  const isActivelyPlayingGame =
    Boolean(liveActivity) &&
    ['memory', 'boss', 'blitz', 'rain', 'scramble'].includes(liveActivity!.activityKind) &&
    liveActivity!.phase === 'playing';

  useEffect(() => {
    if (
      minimized ||
      expanded ||
      !roamEnabled ||
      isSulky ||
      isDozing ||
      stageOwner !== 'floating' ||
      isWalkingHome ||
      isActivelyPlayingGame
    ) {
      return;
    }
    let cancelled = false;
    let stepRaf = 0;

    const timer = window.setInterval(() => {
      if (
        cancelled ||
        draggingRef.current.active ||
        returningHomeRef.current ||
        document.hidden
      ) {
        return;
      }
      const size = getCharSize();
      const minX = 16;
      const maxX = Math.max(minX + 20, window.innerWidth - size - 18);
      const bottomY = Math.max(96, window.innerHeight - size - 16);

      const cur = posRef.current;
      const targetX =
        cur.x > (minX + maxX) / 2
          ? Math.max(minX, maxX - 180)
          : maxX;
      const targetY = bottomY;

      const dx = targetX - cur.x;
      const dy = targetY - cur.y;
      if (Math.hypot(dx, dy) < 40) return;

      setFacingYaw(dx >= 0 ? 0.52 : -0.52);
      setEmote('walk');

      const startX = cur.x;
      const startY = cur.y;
      const durationMs = 2000;
      const startTs = performance.now();

      const animateMove = (now: number) => {
        if (cancelled || draggingRef.current.active || returningHomeRef.current) return;
        const p = Math.min(1, (now - startTs) / durationMs);
        const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        const nextPos = clampToViewport(startX + dx * eased, startY + dy * eased);
        restPosRef.current = nextPos;
        setPosition(nextPos);
        if (p < 1) {
          stepRaf = window.requestAnimationFrame(animateMove);
        } else {
          setFacingYaw(targetX > window.innerWidth * 0.5 ? -0.18 : 0.18);
          setEmote('idle');
        }
      };
      stepRaf = window.requestAnimationFrame(animateMove);
    }, 15000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.cancelAnimationFrame(stepRaf);
    };
  }, [
    minimized,
    expanded,
    roamEnabled,
    isSulky,
    stageOwner,
    isWalkingHome,
    isActivelyPlayingGame,
    clampToViewport,
  ]);

  // Keyboard shortcuts to control the 3D companion (guarded against text inputs & active study/game routes)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const isEditable = (el: HTMLElement | null) =>
        Boolean(
          el &&
            (el.tagName === 'INPUT' ||
              el.tagName === 'TEXTAREA' ||
              el.tagName === 'SELECT' ||
              el.isContentEditable ||
              el.getAttribute('role') === 'textbox')
        );

      if (
        isEditable(e.target as HTMLElement | null) ||
        isEditable(document.activeElement as HTMLElement | null)
      ) {
        return;
      }

      const inInteractiveStudy =
        routeView === 'study' ||
        routeView === 'review' ||
        routeView === 'worksheet' ||
        isActivelyPlayingGame;
      if (inInteractiveStudy) return;

      const snap = liveStatusRef.current;
      const key = e.key.toLowerCase();

      if (e.key === '?') {
        e.preventDefault();
        setMinimized(false);
        setExpanded(true);
        setShowShortcuts((v) => !v);
        return;
      }

      let dx = 0;
      let dy = 0;
      if (key === 'a' || (e.shiftKey && e.key === 'ArrowLeft')) dx = -36;
      else if (key === 'd' || (e.shiftKey && e.key === 'ArrowRight')) dx = 36;
      else if (key === 'w' || (e.shiftKey && e.key === 'ArrowUp')) dy = -36;
      else if (key === 's' || (e.shiftKey && e.key === 'ArrowDown')) dy = 36;

      if (dx !== 0 || dy !== 0) {
        e.preventDefault();
        setMinimized(false);
        setProactivePrompt(null);

        let basePos = posRef.current;
        if (snap.stageOwner === 'hero') {
          const slotEl = document.getElementById(HERO_SLOT_ID);
          if (slotEl) {
            const rect = slotEl.getBoundingClientRect();
            const charSz = getCharSize();
            basePos = clampToViewport(
              rect.left + (rect.width - charSz) / 2,
              rect.top + (rect.height - charSz) / 2
            );
          }
          manualFloatRef.current = true;
          setPetStageOwner('floating');
        }

        const nextPos = clampToViewport(basePos.x + dx, basePos.y + dy);
        restPosRef.current = nextPos;
        setPosition(nextPos);
        setFacingYaw(dx < 0 ? -0.56 : dx > 0 ? 0.56 : dy < 0 ? 0.2 : 0);
        triggerEmoteAction('walk', { durationMs: 650, autoReset: true });
        return;
      }

      if (key === 'q') {
        e.preventDefault();
        if (snap.stageOwner === 'hero') {
          dispatchPetShortcut('turn-left');
        } else {
          setFacingYaw((y) => Math.max(-1.4, y - 0.42));
        }
      } else if (key === 'e') {
        e.preventDefault();
        if (snap.stageOwner === 'hero') {
          dispatchPetShortcut('turn-right');
        } else {
          setFacingYaw((y) => Math.min(1.4, y + 0.42));
        }
      } else if (key === 'j') {
        e.preventDefault();
        setMinimized(false);
        if (snap.stageOwner === 'hero') {
          dispatchPetShortcut('jump');
        } else {
          triggerEmoteAction('celebrate', {
            jumpSpin: true,
            sound: 'celebrate',
            line: 'Nhảy cao xoay vòng nào!',
            durationMs: 2000,
          });
        }
      } else if (key === 'r') {
        e.preventDefault();
        setMinimized(false);
        manualFloatRef.current = false;
        if (snap.stageOwner === 'hero') {
          dispatchPetShortcut('reset-pose');
        } else {
          const slotEl =
            routeView === 'home' && homeTab === 'pet'
              ? document.getElementById(HERO_SLOT_ID)
              : null;
          const slotRect = slotEl?.getBoundingClientRect();
          const canReturnHero =
            Boolean(slotRect) &&
            slotRect!.width > 0 &&
            slotRect!.bottom > 125 &&
            slotRect!.top >= 44 &&
            slotRect!.top < window.innerHeight - 50;
          if (canReturnHero) {
            setPetStageOwner('hero');
            dispatchPetShortcut('reset-pose');
          } else {
            const sz = getCharSize();
            const corner = clampToViewport(
              window.innerWidth - sz - 18,
              window.innerHeight - sz - 18
            );
            restPosRef.current = corner;
            setPosition(corner);
            setFacingYaw(-0.18);
            triggerEmoteAction('wave', { sound: 'greet', durationMs: 1800 });
          }
        }
      } else if (key === 'c') {
        e.preventDefault();
        setMinimized(false);
        setExpanded((v) => !v);
        setProactivePrompt(null);
      } else if (key === 'm') {
        e.preventDefault();
        setMuted((m) => !m);
      } else if (['1', '2', '3', '4', '5', '6'].includes(key)) {
        e.preventDefault();
        setMinimized(false);
        if (snap.stageOwner === 'hero') {
          const heroMap: Record<string, PetShortcutCommand> = {
            '1': 'emote-wave',
            '2': 'emote-dance',
            '3': 'emote-celebrate',
            '4': 'emote-think',
            '5': 'emote-sulky',
            '6': 'emote-happy',
          };
          dispatchPetShortcut(heroMap[key]);
        } else {
          if (key === '1') {
            triggerEmoteAction('wave', { sound: 'greet', line: 'Xin chào cậu!', durationMs: 2400 });
          } else if (key === '2') {
            triggerEmoteAction('dance', {
              jumpSpin: true,
              sound: 'dance',
              line: 'Nhún nhảy cùng nhau nào!',
              durationMs: 3200,
            });
          } else if (key === '3') {
            triggerEmoteAction('celebrate', {
              jumpSpin: true,
              sound: 'celebrate',
              line: 'Tuyệt vời quá!',
              durationMs: 2600,
            });
          } else if (key === '4') {
            triggerEmoteAction('think', {
              sound: 'think',
              line: 'Để mình suy nghĩ chút nhé...',
              durationMs: 2400,
            });
          } else if (key === '5') {
            triggerEmoteAction('sulky', {
              sound: 'sulky',
              line: 'Hứ! Đang làm mặt giận dỗi nè!',
              durationMs: 3000,
            });
          } else if (key === '6') {
            triggerEmoteAction('happy', {
              jumpSpin: true,
              sound: 'happy',
              line: 'Vui ơi là vui!',
              durationMs: 2400,
            });
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [routeView, homeTab, isActivelyPlayingGame, clampToViewport, triggerEmoteAction]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || isWalkingHome) return;
    draggingRef.current = {
      active: true,
      moved: false,
      startPointerX: e.clientX,
      startPointerY: e.clientY,
      startPosX: posRef.current.x,
      startPosY: posRef.current.y,
    };

    const onMove = (ev: PointerEvent) => {
      const st = draggingRef.current;
      if (!st.active) return;
      const dx = ev.clientX - st.startPointerX;
      const dy = ev.clientY - st.startPointerY;
      if (!st.moved && Math.hypot(dx, dy) > 6) {
        st.moved = true;
        setEmote('walk');
      }
      if (st.moved) {
        manualFloatRef.current = true;
        const nextPos = clampToViewport(st.startPosX + dx, st.startPosY + dy);
        restPosRef.current = nextPos;
        setPosition(nextPos);
      }
    };

    const onUp = () => {
      const wasMoved = draggingRef.current.moved;
      draggingRef.current.active = false;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (wasMoved) {
        setEmote(resolveRestEmote(liveStatusRef.current.happiness, liveStatusRef.current.satiety));
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleCharacterClick = () => {
    if (draggingRef.current.moved) return;
    setExpanded((prev) => {
      const next = !prev;
      if (next) {
        if (isDozing) {
          triggerEmoteAction('nap', {
            sound: 'think',
            line: `${companion.companionName} đang buồn ngủ dưới 20%... Cho mình ăn hoặc xoa đầu nha!`,
          });
        } else if (isSulky) {
          triggerEmoteAction('sulky', { sound: 'sulky' });
        } else {
          triggerEmoteAction('wave', { sound: 'greet', durationMs: 2200 });
        }
      }
      return next;
    });
  };

  const promptEarnCare = useCallback(
    (neededLabel: string) => {
      const hint = `Chưa có ${neededLabel}! Thắng 1 câu đố từ hoặc hoàn thành bài tập để nhận ngay nhé!`;
      setMinimized(false);
      setExpanded(true);
      showFloatingLine(hint);
      triggerEmoteAction('think', { sound: 'think', durationMs: 2200 });
    },
    [showFloatingLine, triggerEmoteAction]
  );

  const handleSootheOrPet = () => {
    if (pats <= 0) {
      promptEarnCare(isSulky ? 'Lượt dỗ giận' : 'Lượt xoa đầu');
      return;
    }
    wrongStreakRef.current = 0;
    const nextPats = Math.max(0, pats - 1);
    const nextHappiness = Math.min(100, happiness + (isDozing ? 26 : isSulky ? 48 : 24));
    const nextSatiety = Math.min(100, satiety + 6);
    setPats(nextPats);
    setHappiness(nextHappiness);
    setSatiety(nextSatiety);
    const cheerMsg = isDozing
      ? `Ưm... được cậu xoa đầu là ${companion.companionName} tỉnh táo liền!`
      : isSulky
      ? `Hì hì, được cậu xoa đầu là ${companion.companionName} hết giận liền! Mình học tiếp nhé!`
      : `Thích quá! Cảm ơn cậu đã xoa đầu ${companion.companionName} nha!`;
    writePetStatus({
      happiness: nextHappiness,
      satiety: nextSatiety,
      pats: nextPats,
      lastAction: 'pet',
      caption: cheerMsg,
      source: 'floating',
    });
    triggerEmoteAction('cuddle', {
      sound: 'celebrate',
      line: cheerMsg,
      speakLine: true,
    });
  };

  const handleFeedTreat = () => {
    if (treats <= 0) {
      promptEarnCare('Bánh sao (Cho ăn)');
      return;
    }
    wrongStreakRef.current = 0;
    const nextTreats = Math.max(0, treats - 1);
    const nextHappiness = Math.min(100, happiness + (isDozing ? 20 : isSulky ? 38 : 16));
    const nextSatiety = Math.min(100, satiety + 28);
    setTreats(nextTreats);
    setHappiness(nextHappiness);
    setSatiety(nextSatiety);
    const msg = `Ngon tuyệt! Bánh sao giúp ${companion.companionName} tràn đầy năng lượng!`;
    writePetStatus({
      happiness: nextHappiness,
      satiety: nextSatiety,
      treats: nextTreats,
      lastAction: 'feed',
      caption: msg,
      source: 'floating',
    });
    triggerEmoteAction('eat', {
      sound: 'happy',
      line: msg,
      speakLine: true,
    });
  };

  const handleDanceCare = () => {
    if (dances <= 0) {
      promptEarnCare('Vé nhảy vui');
      return;
    }
    const nextDances = Math.max(0, dances - 1);
    const nextHappiness = Math.min(100, happiness + 18);
    const nextSatiety = Math.min(100, satiety + 4);
    setDances(nextDances);
    setHappiness(nextHappiness);
    setSatiety(nextSatiety);
    const msg = 'Nhún nhảy theo điệu nhạc thôi nào!';
    writePetStatus({
      happiness: nextHappiness,
      satiety: nextSatiety,
      dances: nextDances,
      lastAction: 'dance',
      caption: msg,
      source: 'floating',
    });
    triggerEmoteAction('dance', {
      jumpSpin: true,
      sound: 'dance',
      line: msg,
      durationMs: 3600,
    });
  };

  const handleTeaseSulky = () => {
    const poutMsg = `Hứ! Đừng trêu ${companion.companionName} nữa mà! Làm bài hoặc đố từ để dỗ mình nha!`;
    const nextHappiness = Math.max(PET_DOZE_THRESHOLD + 2, Math.min(28, happiness - 38));
    setHappiness(nextHappiness);
    writePetStatus({
      happiness: nextHappiness,
      satiety,
      lastAction: 'tease',
      caption: poutMsg,
      source: 'floating',
    });
    triggerEmoteAction('sulky', {
      sound: 'sulky',
      line: poutMsg,
      speakLine: true,
    });
  };

  const startNextMiniQuiz = useCallback(() => {
    if (miniNextTimerRef.current) window.clearTimeout(miniNextTimerRef.current);
    const q = buildMiniQuizQuestion(vocabPool);
    setMiniQuestion(q);
    setMiniFeedback(null);
    if (q) {
      onSpeakWord(q.target.en);
      triggerEmoteAction('think', { sound: 'think', durationMs: 2200 });
    }
  }, [vocabPool, onSpeakWord, triggerEmoteAction]);

  useEffect(() => {
    if (expanded && activeTab === 'play' && !miniQuestion) {
      startNextMiniQuiz();
    }
  }, [expanded, activeTab, miniQuestion, startNextMiniQuiz]);

  useEffect(() => {
    if (expanded && activeTab === 'chat') {
      const id = window.requestAnimationFrame(() => {
        if (chatScrollRef.current) {
          chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
        }
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [expanded, activeTab, chatMessages, chatLoading, chatError]);

  const handleAnswerMiniQuiz = (chosen: VocabItem) => {
    if (!miniQuestion || miniFeedback) return;
    if (miniNextTimerRef.current) window.clearTimeout(miniNextTimerRef.current);
    const isRight = chosen.id === miniQuestion.target.id;
    if (isRight) {
      const nextWins = miniWins + 1;
      setMiniWins(nextWins);
      const rewardKinds = ['feed', 'pet', 'dance'] as const;
      const picked = rewardKinds[Math.floor(Math.random() * rewardKinds.length)];
      const pickedLabel =
        picked === 'feed'
          ? '+1 Bánh sao (Cho ăn)'
          : picked === 'pet'
          ? '+1 Lượt xoa đầu'
          : '+1 Vé nhảy';
      const updated = grantPetCareRewards({
        treats: picked === 'feed' ? 1 : 0,
        pats: picked === 'pet' ? 1 : 0,
        dances: picked === 'dance' ? 1 : 0,
        happinessDelta: 15,
        satietyDelta: picked === 'feed' ? 10 : 0,
        caption: `${pickedLabel}!`,
        source: 'floating',
      });
      setTreats(updated.treats);
      setPats(updated.pats);
      setDances(updated.dances);
      setHappiness(updated.happiness);
      setSatiety(updated.satiety);
      setMiniFeedback({
        correct: true,
        message: '',
      });
      onAwardMiniXp?.(5, `pet-mini-${new Date().toISOString().slice(0, 10)}-${nextWins}`);
      triggerEmoteAction(picked === 'dance' ? 'dance' : 'celebrate', {
        jumpSpin: true,
        sound: picked === 'dance' ? 'dance' : 'celebrate',
      });
      miniNextTimerRef.current = window.setTimeout(() => {
        startNextMiniQuiz();
      }, 480);
    } else {
      setMiniFeedback({
        correct: false,
        message: '',
      });
      triggerEmoteAction('shake_head', {
        sound: 'think',
        moodDelta: -4,
      });
      miniNextTimerRef.current = window.setTimeout(() => {
        startNextMiniQuiz();
      }, 650);
    }
  };

  const charSize = getCharSize();
  const isOnRightHalf =
    typeof window === 'undefined' ? true : position.x + charSize / 2 > window.innerWidth / 2;
  const moodStatus = describeMoodState(happiness, satiety, isSulky);

  const inVocabPractice =
    Boolean(activeDeck && currentItem) &&
    (mode === 'typing' || mode === 'dictation' || mode === 'choice' || mode === 'flashcards');

  const careHandlersRef = useRef({
    handleFeedTreat,
    handleSootheOrPet,
  });
  careHandlersRef.current = {
    handleFeedTreat,
    handleSootheOrPet,
  };

  const executeNavOrCare = useCallback(
    (action: AssistantNavTarget | 'feed' | 'soothe' | 'speak-word' | 'hint-word') => {
      setProactivePrompt(null);
      if (action === 'feed') {
        careHandlersRef.current.handleFeedTreat();
        return;
      }
      if (action === 'soothe') {
        careHandlersRef.current.handleSootheOrPet();
        return;
      }
      if (action === 'speak-word') {
        if (currentItem) {
          onSpeakWord(currentItem.en);
          triggerEmoteAction('talk', { durationMs: 1600 });
        }
        return;
      }
      if (action === 'hint-word') {
        if (currentItem) {
          setRevealedHintWordId(currentItem.id);
          setActiveTab('play');
          setExpanded(true);
          triggerEmoteAction('think', { sound: 'think', durationMs: 2000 });
        }
        return;
      }
      if (action === 'pet-play') {
        setMinimized(false);
        setActiveTab('play');
        setExpanded(true);
        triggerEmoteAction('happy', { jumpSpin: true, sound: 'happy' });
        return;
      }

      setExpanded(false);
      triggerEmoteAction('wave', { jumpSpin: true, sound: 'greet', durationMs: 2000 });
      if (onNavigateAction) {
        onNavigateAction(action);
      } else if (action === 'next-quest') {
        onTriggerGuidanceAction();
      }
    },
    [currentItem, onNavigateAction, onSpeakWord, onTriggerGuidanceAction, triggerEmoteAction]
  );

  // — Spec B: gia sư lesson runner —
  const commitTutor = useCallback((next: TutorSessionState) => {
    tutorSessionRef.current = next;
    setTutorSession(next);
  }, []);

  const driveTutorStep = useCallback(
    (state: TutorSessionState, stepIdx: number) => {
      if (!state.plan) return;
      tutorStepDoneRef.current = -1; // bước mới: mở khoá completion
      const step = orderedStepIndexes(state)[stepIdx];
      if (step === 0) {
        const w = state.plan.warmup.word;
        triggerEmoteAction('talk', {
          line: `Khởi động nhé: '${w.en}' nghĩa là '${w.vi}'. Mình đọc cùng cậu nè!`,
          speakLine: true,
          sound: 'greet',
          autoReset: true,
        });
        onSpeakWord(w.en);
      } else if (step === 1) {
        triggerEmoteAction('happy', {
          line: 'Giờ học từ mới, mình mở thẻ ghi nhớ cho cậu nè!',
          speakLine: true,
          sound: 'greet',
          autoReset: true,
        });
        executeNavOrCare('flashcards');
      } else if (step === 2) {
        triggerEmoteAction('happy', {
          line: 'Tới phần Luyện, mình mở bài cho cậu nè!',
          speakLine: true,
          sound: 'greet',
          autoReset: true,
        });
        executeNavOrCare(state.plan.practice.tool === 'part1' ? 'part1' : 'dictation');
      } else if (step === 3) {
        duelScoreRef.current = { user: 0, bubo: 0 };
        setDuelScore({ user: 0, bubo: 0 });
        // Feynman teach (spec §6a): mỗi 3 buổi — Bubo "giả quên" 1 từ yếu, chip chọn nghĩa, không LLM
        const weak =
          state.plan.review.weakWords[1] || state.plan.review.weakWords[0] || null;
        if (shouldTriggerFeynman(state.completedSessions) && weak) {
          const distractors = vocabPool
            .filter((w) => w.en !== weak.en)
            .sort(() => Math.random() - 0.5)
            .slice(0, 2);
          setFeynmanQuiz({
            word: weak,
            options: [weak, ...distractors].sort(() => Math.random() - 0.5),
            done: false,
          });
          triggerEmoteAction('think', {
            line: `Ủa mình quên mất '${weak.en}' rồi... Nghĩa là gì nhỉ? Chọn giúp mình với!`,
            speakLine: true,
            sound: 'think',
            autoReset: true,
          });
        } else {
          setFeynmanQuiz(null);
          triggerEmoteAction('cheer', {
            line: 'Đấu trí thôi! Thắng mình thử xem 😏',
            speakLine: true,
            sound: 'celebrate',
            autoReset: true,
          });
        }
        executeNavOrCare('minigame');
        // 10 phút không thấy LIVE_ACTIVITY → hỏi chơi tiếp không (soft timeout)
        if (duelSoftTimerRef.current) window.clearTimeout(duelSoftTimerRef.current);
        duelSoftTimerRef.current = window.setTimeout(() => {
          duelSoftTimerRef.current = null;
          const cur = tutorSessionRef.current;
          if (cur.plan && orderedStepIndexes(cur)[cur.stepIndex] === 3) {
            triggerEmoteAction('think', {
              line: 'Chơi tiếp không hay mình chốt buổi học nè? Chốt thì mở khung chat bấm "Xong bước" nha.',
              speakLine: true,
              sound: 'think',
              autoReset: true,
            });
          }
        }, 10 * 60 * 1000);
      } else if (step === 4) {
        triggerEmoteAction('happy', {
          line: 'Sắp đến rồi, chỉ còn chốt thôi! Bấm "Xong bước" để mình chốt buổi học nè.',
          speakLine: true,
          sound: 'happy',
          autoReset: true,
        });
      }
    },
    [executeNavOrCare, onSpeakWord, triggerEmoteAction, vocabPool]
  );

  const startTutorPlan = useCallback(() => {
    try {
      const patternBoost = topErrorPatternBoosts(); // Autonomy: tự chèn từ hay sai vào buổi học
      const inputs = collectPlanInputs({
        uid: user?.uid,
        poolItems: vocabPool,
        masteryMap: {},
        patternBoost,
      });
      const boosted = patternBoost.length > 0;
      const next = startSession(tutorSessionRef.current, inputs, Date.now());
      commitTutor(next);
      offPlanCommentedRef.current = false;
      tutorStepDoneRef.current = -1;
      triggerEmoteAction('cheer', {
        line: boosted
          ? 'Mình để ý cậu hay sai mấy từ cũ nên chèn vào buổi này luôn — coi như ôn lại nha!'
          : checkDuelDebt(next)
            ? 'Còn nợ mình một trận đó nha! Buổi này trả nợ thôi, mình dẫn đường nhé.'
            : 'Bắt đầu buổi học nè! Mình dẫn đường nhé.',
        speakLine: true,
        sound: 'celebrate',
        autoReset: true,
      });
      driveTutorStep(next, 0);
    } catch {
      triggerEmoteAction('sad', {
        line: 'Hôm nay chưa đủ từ để lập buổi học, mình học Flashcard trước nha?',
        speakLine: true,
        sound: 'sulky',
        autoReset: true,
      });
    }
  }, [commitTutor, driveTutorStep, triggerEmoteAction, user?.uid, vocabPool]);

  const completeTutorStep = useCallback(() => {
    const state = tutorSessionRef.current;
    if (!state.plan) return;
    if (tutorStepDoneRef.current === state.stepIndex) return; // chống advance đôi (event + chip)
    tutorStepDoneRef.current = state.stepIndex;
    const step = orderedStepIndexes(state)[state.stepIndex];
    if (step === 3 && duelSoftTimerRef.current) {
      window.clearTimeout(duelSoftTimerRef.current);
      duelSoftTimerRef.current = null;
    }
    // thưởng mỗi bước + variable reward ~20% ×2 bánh sau bước 2/3
    const double = (step === 1 || step === 2) && Math.random() < 0.2;
    const updated = grantPetCareRewards({
      treats: double ? 2 : 1,
      happinessDelta: 5,
      satietyDelta: 3,
      caption: double ? 'Thưởng bước học — nhân đôi bánh!' : `Hoàn thành "${LESSON_STEP_LABELS[step]}"!`,
      source: 'study',
    });
    setTreats(updated.treats);
    setPats(updated.pats);
    setDances(updated.dances);
    setHappiness(updated.happiness);
    setSatiety(updated.satiety);
    // Spec B: bước đấu trí xong → chốt tỷ số (Bubo thắng ghi nợ, user thắng ở buổi sau xoá nợ) + tease
    let base = state;
    let teaseSpoken = false;
    if (step === 3) {
      const settle = settleDuel(state, {
        userScore: duelScoreRef.current.user,
        buboScore: duelScoreRef.current.bubo,
        now: Date.now(),
      });
      base = settle.state;
      if (settle.outcome !== 'draw') {
        const won = settle.outcome === 'user-win';
        const templates = TEASE_TEMPLATES[won ? 'user-win' : 'bubo-win'];
        triggerEmoteAction(won ? 'sulky' : 'cheer', {
          line: templates[Math.floor(Math.random() * templates.length)],
          speakLine: true,
          sound: won ? 'sulky' : 'celebrate',
          autoReset: true,
        });
        teaseSpoken = true;
      }
    }
    const donePlan = base.plan;
    const doneScore = { ...duelScoreRef.current };
    const next = advanceStep(base, Date.now());
    commitTutor(next);
    if (next.plan) {
      const nextStep = orderedStepIndexes(next)[next.stepIndex];
      if (!teaseSpoken) {
        triggerEmoteAction('cheer', {
          line:
            next.stepIndex === STEP_COUNT - 1
              ? 'Xong bước này, chỉ còn chốt thôi! Cố lên nè.'
              : `Xong bước "${LESSON_STEP_LABELS[step]}"! Sang "${LESSON_STEP_LABELS[nextStep]}" nè.`,
          speakLine: true,
          sound: 'celebrate',
          autoReset: true,
        });
      }
      driveTutorStep(next, next.stepIndex);
    } else {
      // peak-end: kết buổi — recap bằng dữ liệu thật của buổi vừa xong
      let recapLine = `Buổi học hoàn thành! Cậu vừa xong ${next.completedSessions} buổi rồi đó. Nghỉ tí rồi học tiếp nha!`;
      if (donePlan) {
        const newCount = donePlan.newWords.length;
        const weak = donePlan.review.weakWords.slice(0, 2).map((w) => `'${w.en}'`);
        const outcome = duelOutcomeOf(doneScore.user, doneScore.bubo);
        const duelPart =
          outcome === 'draw' || (doneScore.user === 0 && doneScore.bubo === 0)
            ? ''
            : outcome === 'user-win'
              ? ` Trận đấu cậu thắng ${doneScore.user}–${doneScore.bubo} luôn, đỉnh quá!`
              : ` Trận đấu mình thắng ${doneScore.bubo}–${doneScore.user} nè, trả gươm buổi sau nha!`;
        const weakPart = weak.length ? ` Từ cần nhớ lại: ${weak.join(', ')}.` : '';
        recapLine = `Buổi học hoàn thành! Cậu học ${newCount} từ mới.${weakPart}${duelPart} Nghỉ tí rồi học tiếp nha!`;
      }
      triggerEmoteAction('dance', {
        line: recapLine,
        speakLine: true,
        sound: 'dance',
        jumpSpin: true,
        autoReset: true,
      });
    }
  }, [commitTutor, driveTutorStep, triggerEmoteAction]);

  const swapTutorSteps = useCallback(
    (swap: boolean) => {
      commitTutor(setStepOrder(tutorSessionRef.current, swap));
    },
    [commitTutor]
  );

  // Spec B §6a: Feynman teach — user chọn nghĩa cho từ Bubo "quên", đúng → khen, sai → reveal
  const handleFeynmanAnswer = useCallback(
    (option: VocabItem) => {
      if (!feynmanQuiz || feynmanQuiz.done) return;
      setFeynmanQuiz((q) => (q && !q.done ? { ...q, done: true } : q));
      if (option.en === feynmanQuiz.word.en) {
        triggerEmoteAction('cheer', {
          line: `Chuẩn luôn! '${option.en}' là '${option.vi}'. Cảm ơn cậu nha!`,
          speakLine: true,
          sound: 'celebrate',
          autoReset: true,
        });
      } else {
        triggerEmoteAction('happy', {
          line: `À đúng rồi, '${feynmanQuiz.word.en}' là '${feynmanQuiz.word.vi}'! Mình nhớ rồi đó.`,
          speakLine: true,
          sound: 'happy',
          autoReset: true,
        });
      }
    },
    [feynmanQuiz, triggerEmoteAction]
  );

  // Spec B: LIVE_ACTIVITY → cộng điểm đấu + completion event + nhận xét off-plan (1×/buổi)
  useEffect(() => {
    const onTutorLiveActivity = (eventObj: Event) => {
      const ev = (eventObj as CustomEvent<LiveActivityEvent>).detail;
      const tutor = tutorSessionRef.current;
      if (!tutor.plan) return;
      const step = orderedStepIndexes(tutor)[tutor.stepIndex];
      const isGameKind =
        ev.activityKind === 'memory' ||
        ev.activityKind === 'boss' ||
        ev.activityKind === 'blitz' ||
        ev.activityKind === 'rain' ||
        ev.activityKind === 'scramble' ||
        ev.activityKind === 'game-hub';
      const expectedKind =
        step === 1
          ? ev.activityKind === 'flashcards'
            // Luyện dùng dictation/part1 — không emit LIVE_ACTIVITY nên mọi event lúc này là off-plan
          : step === 3
            ? isGameKind
            : false;

      if (!expectedKind && (ev.phase === 'playing' || ev.phase === 'win')) {
        // off-plan: user mở tool khác khi buổi dở — nhận xét đúng 1 lần/buổi
        if (!offPlanCommentedRef.current) {
          offPlanCommentedRef.current = true;
          triggerEmoteAction('think', {
            line: 'Công cụ đó cũng hay, mà buổi học của mình đang dở nè. Xong bước này rồi chơi tiếp nha?',
            speakLine: true,
            sound: 'think',
            autoReset: true,
          });
        }
        return;
      }

      if (step === 3) {
        if (
          isGameKind &&
          (ev.outcome === 'good' || ev.outcome === 'great' || ev.outcome === 'combo')
        ) {
          // model KHÔNG bịa tỷ số — client tự tính: user +1, Bubo roll theo accuracy level
          const buboPoint = rollBuboAnswer(buboAccuracyForLevel(stageInfo.stage.level)) ? 1 : 0;
          const nextScore = {
            user: duelScoreRef.current.user + 1,
            bubo: duelScoreRef.current.bubo + buboPoint,
          };
          duelScoreRef.current = nextScore;
          setDuelScore(nextScore);
        }
        if (isGameKind && (ev.phase === 'win' || ev.phase === 'lose' || ev.phase === 'exit')) {
          completeTutorStep();
        }
      } else if (expectedKind && (ev.phase === 'win' || ev.phase === 'exit')) {
        completeTutorStep();
      }
    };
    window.addEventListener(LIVE_ACTIVITY_EVENT, onTutorLiveActivity);
    return () => window.removeEventListener(LIVE_ACTIVITY_EVENT, onTutorLiveActivity);
  }, [completeTutorStep, stageInfo, triggerEmoteAction]);

  const sendChatMessage = useCallback(
    async (rawText: string, options?: { isRetry?: boolean }) => {
      const trimmed = rawText.trim().slice(0, 600);
      if (!trimmed || chatLoading) return;

      chatAbortRef.current?.abort();
      const controller = new AbortController();
      chatAbortRef.current = controller;

      const historyPayload = chatMessages.slice(-6).map((m) => ({
        sender: m.sender,
        text: m.text,
      }));

      if (!options?.isRetry) {
        const userMsg: ChatMessage = {
          id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sender: 'user',
          text: trimmed,
        };
        setChatMessages((prev) => [...prev.slice(-24), userMsg]);
        setChatInput('');
      }
      setChatError(null);
      setChatLoading(true);
      triggerEmoteAction('think', { durationMs: 5000, autoReset: true });

      try {
        const snap = liveStatusRef.current;
        const nextMoodLabel =
          snap.happiness < PET_DOZE_THRESHOLD || snap.satiety < PET_DOZE_THRESHOLD
            ? 'nap'
            : snap.happiness < 35
            ? 'sulky'
            : 'happy';

        // Máy không có giọng vi nào → xin LLM bản dịch tiếng Anh đầy đủ,
        // bubble + speech dùng bản dịch đó. Chrome có Google Tiếng Việt remote
        // thì canSpeakVietnamese() đã true → đọc tiếng Việt thật.
        const voiceEnglish = !canSpeakVietnamese();

        const response = await fetch('/api/assistant/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            message: trimmed,
            history: historyPayload,
            voiceEnglish,
            context: {
              companionName: companion.companionName,
              companionType: companion.companionType,
              level: stageInfo.stage.level,
              streak: companion.streak,
              xp: companion.xp,
              happiness: snap.happiness,
              satiety: snap.satiety,
              currentMood: nextMoodLabel,
              role,
              screen: routeView === 'home' ? `home:${homeTab}` : `${routeView}:${mode}`,
              deckTitle: activeDeck?.title,
              guidanceHeadline: guidance.headline,
              liveActivityTitle: liveActivity?.title,
              currentWord: currentItem
                ? {
                    en: currentItem.en,
                    vi: currentItem.vi,
                    example: currentItem.example,
                  }
                : null,
              memory: (() => {
                const mem = readCompanionMemory();
                return {
                  nickname: resolveNickname(mem.nickname, user?.displayName),
                  preferences: mem.preferences.length ? mem.preferences : undefined,
                  digest: mem.chatDigest.length
                    ? mem.chatDigest.slice(-3)
                    : undefined,
                };
              })(),
              journey: {
                srsDueCount: guidance?.srsSummary?.dueCount ?? 0,
                weakWords: guidance?.weakness?.weakVocabItems?.length
                  ? guidance.weakness.weakVocabItems
                      .slice(0, 3)
                      .map((w) => ({ en: w.en, vi: w.vi }))
                  : undefined,
                deckSummary: activeDeck?.title,
                errorPatterns: buildErrorPatternContext(),
              },
              tutor: (() => {
                const t = tutorSessionRef.current;
                if (!t.plan) return undefined;
                return {
                  lessonStep: LESSON_STEP_LABELS[orderedStepIndexes(t)[t.stepIndex]],
                  stepProgress: `Bước ${t.stepIndex + 1}/5`,
                  currentWords: currentPlanWords(t.plan)
                    .slice(0, 6)
                    .map((w) => ({ en: w.en, vi: w.vi })),
                  duel: {
                    userScore: duelScoreRef.current.user,
                    buboScore: duelScoreRef.current.bubo,
                  },
                };
              })(),
            },
          }),
        });

        const data = (await response.json().catch(() => ({}))) as AssistantChatResponsePayload;
        if (!response.ok) {
          setChatError({
            code: data.code,
            message:
              data.error ||
              'Trợ lý 3D tạm thời không phản hồi được. Cậu thử lại sau giây lát nhé.',
            retryText: trimmed,
          });
          setEmote(resolveRestEmote(liveStatusRef.current.happiness, liveStatusRef.current.satiety));
          return;
        }

        const replyText =
          (data.replyVi || '').trim() || 'Mình nghe rõ rồi nè! Cậu muốn học tiếp phần nào?';
        // voiceEnglish: englishPhrase là bản dịch đầy đủ → bubble + speech dùng nó,
        // tắt chip luyện ngắn (nội dung trùng bubble), vẫn giữ followUp để client nói.
        const englishText = data.englishPhrase?.trim() || '';
        const displayText = voiceEnglish && englishText ? englishText : replyText;
        const nextEmote = (data.action || data.emotion || 'talk') as Assistant3DEmote;
        const delta =
          typeof data.moodDelta === 'number' && Number.isFinite(data.moodDelta)
            ? Math.max(-25, Math.min(25, Math.round(data.moodDelta)))
            : 4;
        const nextHappiness = Math.max(0, Math.min(100, liveStatusRef.current.happiness + delta));
        const shouldJump =
          nextEmote === 'celebrate' ||
          nextEmote === 'dance' ||
          nextEmote === 'happy' ||
          nextEmote === 'wave';
        const suggestedAction =
          data.suggestedAction && data.suggestedAction !== 'none'
            ? (data.suggestedAction as AssistantNavTarget)
            : 'none';

        const assistantMsg: ChatMessage = {
          id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sender: 'assistant',
          text: displayText,
          englishPhrase: !voiceEnglish && englishText ? englishText : undefined,
          suggestedAction,
          suggestedActionLabel: data.suggestedActionLabel?.trim() || undefined,
        };
        setChatMessages((prev) => [...prev.slice(-24), assistantMsg]);
        setHappiness(nextHappiness);

        writePetStatus({
          happiness: nextHappiness,
          satiety: liveStatusRef.current.satiety,
          lastAction: 'chat',
          emote: nextEmote,
          jumpSpin: shouldJump,
          caption: displayText,
          source: 'floating',
        });

        triggerEmoteAction(nextEmote, {
          durationMs: nextEmote === 'dance' || nextEmote === 'sulky' ? 3600 : 2800,
          jumpSpin: shouldJump,
          sound: mapEmoteToSound(nextEmote),
          line: displayText,
          speakLine: liveStatusRef.current.voiceReply,
          // Khi voiceEnglish, speech chỉ chạy qua followUp (branch !canSpeakVietnamese
          // không đọc line) — không được bỏ followUp dù bubble đã là tiếng Anh.
          followUp: englishText ? { text: englishText } : undefined,
        });
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        setChatError({
          code: 'NETWORK_ERROR',
          message: 'Không thể kết nối tới trợ lý 3D. Vui lòng kiểm tra mạng và thử lại.',
          retryText: trimmed,
        });
        setEmote(resolveRestEmote(liveStatusRef.current.happiness, liveStatusRef.current.satiety));
      } finally {
        setChatLoading(false);
      }
    },
    [
      activeDeck?.title,
      chatLoading,
      chatMessages,
      companion.companionName,
      companion.companionType,
      companion.streak,
      companion.xp,
      currentItem,
      guidance.headline,
      homeTab,
      liveActivity?.title,
      mode,
      resolveRestEmote,
      role,
      routeView,
      stageInfo.stage.level,
      triggerEmoteAction,
    ]
  );

  const handleToggleVoiceInput = useCallback(() => {
    if (isListening) {
      speechRecRef.current?.stop();
      setIsListening(false);
      return;
    }
    const rec = createSpeechRecognizer({
      onInterim: (text) => {
        setChatInput(text);
        chatInputRef.current?.focus();
      },
      onFinal: (text) => {
        // JARVIS: nghe xong tự gửi luôn, không cần bấm nút
        void sendChatMessage(text);
      },
      onError: (code) => {
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          showFloatingLine('Cậu ơi, mình cần quyền microphone để nghe cậu. Cho phép mic rồi thử lại nhé!');
        } else if (code === 'no-speech') {
          showFloatingLine('Mình không nghe rõ — cậu thử nói lại giúp mình nhé!');
        }
        setIsListening(false);
      },
      onEnd: () => setIsListening(false),
    });
    if (!rec) return;

    // Ngừng TTS đang phát để không chồng tiếng khi nói
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    speechRecRef.current = rec;
    setIsListening(true);
    rec.start();
  }, [isListening, sendChatMessage, showFloatingLine]);

  const starterPrompts = useMemo(() => {
    const name = companion.companionName || 'Bubo';
    if (isSulky) {
      return [
        `Xin lỗi ${name}, đừng giận mình nữa nha!`,
        'Mình cùng học ngoan để kiếm sao nhé?',
        `Hôm nay có gì vui không ${name}?`,
      ];
    }
    if (inVocabPractice && currentItem) {
      return [
        `Giải thích giúp mình từ "${currentItem.en}"`,
        `Đặt 1 câu Flyers với "${currentItem.en}"`,
        `Mẹo nhớ nhanh từ "${currentItem.en}"`,
      ];
    }
    return [
      'Hôm nay mình nên học phần nào tiếp?',
      'Dạy mình 1 mẹo nhớ từ vựng Flyers!',
      `${name} ơi, nhảy ăn mừng cùng mình nào!`,
    ];
  }, [companion.companionName, currentItem, inVocabPractice, isSulky]);

  // Proactive communication & interactive suggestion engine
  const proactiveCountRef = useRef(0);
  const lastWordIdRef = useRef<string | null>(null);
  const proactiveCooldownRef = useRef<number>(0);

  const launchProactiveSuggestion = useCallback(
    (reason: 'idle' | 'word-pause' | 'scroll') => {
      if (minimized || expanded || document.hidden) return;
      if (
        reason === 'idle' &&
        liveActivity &&
        (liveActivity.phase === 'playing' ||
          liveActivity.phase === 'paused' ||
          liveActivity.phase === 'round_end')
      ) {
        return;
      }
      const activeEl = document.activeElement;
      if (
        reason !== 'word-pause' &&
        activeEl &&
        (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')
      ) {
        return;
      }
      const now = Date.now();
      if (now - proactiveCooldownRef.current < 14000) return;
      proactiveCooldownRef.current = now;

      const name = companion.companionName || 'Bubo';
      const idx = proactiveCountRef.current;
      proactiveCountRef.current += 1;

      if (isDozing) {
        setProactivePrompt({
          id: `pro-${now}`,
          text: `${name} buồn ngủ gật rồi (<20%)... ${
            treats > 0 || pats > 0
              ? 'Cho mình ăn hoặc xoa đầu để tỉnh táo nhé!'
              : 'Thắng 1 câu đố từ để đánh thức mình nhé!'
          }`,
          primary:
            treats > 0
              ? { label: 'Cho ăn ngay', action: 'feed' }
              : pats > 0
              ? { label: 'Xoa đầu ngay', action: 'soothe' }
              : { label: 'Đố từ (+Quà)', action: 'pet-play' },
          secondary: pats > 0 && treats > 0 ? { label: 'Xoa đầu', action: 'soothe' } : undefined,
        });
        triggerEmoteAction('nap', { sound: 'think' });
        return;
      }

      if (isSulky) {
        setProactivePrompt({
          id: `pro-${now}`,
          text: `${name} đang dỗi đấy... ${
            pats > 0 || treats > 0
              ? 'Dỗ mình hoặc cho ăn bánh sao đi nào!'
              : 'Thắng 1 câu đố từ để dỗ mình hết giận nha!'
          }`,
          primary:
            pats > 0
              ? { label: 'Dỗ hết giận', action: 'soothe' }
              : { label: 'Đố từ dỗ giận', action: 'pet-play' },
          secondary: treats > 0 ? { label: 'Cho ăn bánh', action: 'feed' } : undefined,
        });
        triggerEmoteAction('sulky', { sound: 'sulky', durationMs: 3600 });
        return;
      }

      if (satiety < 45) {
        setProactivePrompt({
          id: `pro-${now}`,
          text: `Bụng ${name} hơi đói meo rồi! ${
            treats > 0
              ? 'Thưởng mình chiếc bánh sao ngay nhé?'
              : 'Giải 1 câu đố từ để kiếm Bánh sao nhé?'
          }`,
          primary:
            treats > 0
              ? { label: 'Cho ăn ngay', action: 'feed' }
              : { label: 'Thách đố (+Bánh)', action: 'pet-play' },
          secondary: { label: 'Đố từ (+XP)', action: 'pet-play' },
        });
        triggerEmoteAction('sad', { sound: 'think', durationMs: 3000 });
        return;
      }

      if (inVocabPractice && currentItem) {
        setProactivePrompt({
          id: `pro-${now}`,
          text: `Từ "${currentItem.en}" thế nào rồi? Nghe mình đọc lại hoặc xem gợi ý nhé!`,
          primary: { label: 'Đọc từ này', action: 'speak-word' },
          secondary: { label: 'Gợi ý 2 chữ', action: 'hint-word' },
        });
        triggerEmoteAction('think', { sound: 'think', durationMs: 2600 });
        return;
      }

      if (routeView === 'home') {
        if (homeTab !== 'pet') {
          return;
        }
        if (role === 'student' && idx % 3 === 0) {
          setProactivePrompt({
            id: `pro-${now}`,
            text: `Cùng ${name} mở "${guidance.headline}" ngay nhé?`,
            primary: { label: `${guidance.ctaLabel} →`, action: 'next-quest' },
            secondary: { label: 'Chơi đố từ', action: 'pet-play' },
          });
          triggerEmoteAction('wave', { jumpSpin: true, sound: 'greet', durationMs: 2800 });
          return;
        }
        if (idx % 3 === 1) {
          setProactivePrompt({
            id: `pro-${now}`,
            text: `Đổi gió làm 1 ván Mini Game hay ôn Ngữ pháp Flyers cùng ${name} nào!`,
            primary: { label: 'Mini Game', action: 'minigame' },
            secondary: { label: 'Ngữ pháp', action: 'grammar' },
          });
          triggerEmoteAction('dance', { jumpSpin: true, sound: 'happy', durationMs: 2800 });
          return;
        }
        setProactivePrompt({
          id: `pro-${now}`,
          text: `Cậu muốn luyện Part 1 chính tả hay kiểm tra Part 2 cùng ${name}?`,
          primary: { label: 'Làm Part 1', action: 'part1' },
          secondary: { label: 'Làm Part 2', action: 'part2' },
        });
        triggerEmoteAction('happy', { jumpSpin: true, sound: 'happy', durationMs: 2600 });
        return;
      }

      setProactivePrompt({
        id: `pro-${now}`,
        text: `${name} đang cổ vũ cậu nè! Cần gợi ý hay chơi nhanh 1 câu không?`,
        primary: { label: 'Đố từ (+XP)', action: 'pet-play' },
        secondary: { label: 'Về lớp học', action: 'classroom' },
      });
      triggerEmoteAction('wave', { jumpSpin: true, sound: 'greet', durationMs: 2400 });
    },
    [
      companion.companionName,
      currentItem,
      expanded,
      guidance.ctaLabel,
      guidance.headline,
      homeTab,
      inVocabPractice,
      isDozing,
      isSulky,
      liveActivity,
      minimized,
      pats,
      role,
      routeView,
      satiety,
      treats,
      triggerEmoteAction,
    ]
  );
  // Ref giữ callback mới nhất cho interval 32s — satiety/treats churn (decay poller ~8s/lần) không được reset timer
  const launchProactiveSuggestionRef = useRef(launchProactiveSuggestion);
  launchProactiveSuggestionRef.current = launchProactiveSuggestion;

  // Dismiss stale proactive prompt when switching tabs/routes or auth state; only run periodic check-ins on Pet tab
  useEffect(() => {
    setProactivePrompt(null);
    if (routeView !== 'home' || homeTab !== 'pet') {
      return;
    }
    const interval = window.setInterval(() => {
      launchProactiveSuggestionRef.current('idle');
    }, 32000);
    return () => {
      window.clearInterval(interval);
    };
  }, [routeView, homeTab, user?.uid]);

  // Auto-dismiss proactive prompt after 9.5s if untouched
  useEffect(() => {
    if (!proactivePrompt) return;
    const t = window.setTimeout(() => {
      setProactivePrompt((curr) => (curr?.id === proactivePrompt.id ? null : curr));
    }, 9500);
    return () => window.clearTimeout(t);
  }, [proactivePrompt]);

  // Proactive hint if student pauses >18s on the same vocabulary word
  useEffect(() => {
    if (!inVocabPractice || !currentItem) {
      lastWordIdRef.current = null;
      return;
    }
    lastWordIdRef.current = currentItem.id;
    const wordId = currentItem.id;
    const pauseTimer = window.setTimeout(() => {
      if (lastWordIdRef.current === wordId) {
        launchProactiveSuggestionRef.current('word-pause');
      }
    }, 18000);
    return () => window.clearTimeout(pauseTimer);
  }, [inVocabPractice, currentItem]);

  // Spec A: focus/away tracking — engine cần biết user còn nhìn tab không
  useEffect(() => {
    const syncFocus = () => {
      const now = Date.now();
      const focused = document.visibilityState === 'visible' && document.hasFocus();
      if (!focused) {
        if (awaySinceRef.current === null) awaySinceRef.current = now;
      } else {
        awaySinceRef.current = null;
      }
      proactivityRef.current?.setFocus(focused, now);
      if (focused) {
        const engine = proactivityRef.current;
        if (engine) void engine.pendingFocusMessage().then((msg) => { if (msg) displayProactiveMessage(msg); });
      }
    };
    const onUserActivity = () => {
      const now = Date.now();
      lastActivityAtRef.current = now;
      proactivityRef.current?.noteActivity(now);
    };
    document.addEventListener('visibilitychange', syncFocus);
    window.addEventListener('focus', syncFocus);
    window.addEventListener('blur', syncFocus);
    window.addEventListener('pointerdown', onUserActivity, true);
    window.addEventListener('keydown', onUserActivity, true);
    syncFocus();
    return () => {
      document.removeEventListener('visibilitychange', syncFocus);
      window.removeEventListener('focus', syncFocus);
      window.removeEventListener('blur', syncFocus);
      window.removeEventListener('pointerdown', onUserActivity, true);
      window.removeEventListener('keydown', onUserActivity, true);
    };
  }, [displayProactiveMessage]);

  // Spec A: snapshot cho engine + tick 45s evaluateScheduled (welcome/srs/care/check-in/streak-save)
  useEffect(() => {
    proactivityRef.current?.setChatPanelOpen(expanded && activeTab === 'chat');
    const syncSnapshot = () => {
      const now = Date.now();
      let duelDebtOwed = false;
      let planInProgress = false;
      let remainingSteps = 0;
      let studiedToday = true;
      try {
        const tutor = readTutorSession();
        duelDebtOwed = tutor.duelDebtOwedAt !== null;
        planInProgress = tutor.plan !== null;
        remainingSteps = tutor.plan ? Math.max(0, STEP_COUNT - tutor.stepIndex) : 0;
        if (tutor.lastCompletedAt > 0) {
          const doneDay = new Date(tutor.lastCompletedAt);
          const today = new Date(now);
          studiedToday =
            doneDay.getFullYear() === today.getFullYear() &&
            doneDay.getMonth() === today.getMonth() &&
            doneDay.getDate() === today.getDate();
        } else {
          studiedToday = false;
        }
      } catch {
        // storage chặn (private mode) — giữ default
      }
      proactivityRef.current?.setSnapshot({
        srsDueCount: guidance?.srsSummary?.dueCount ?? 0,
        happiness: liveStatusRef.current.happiness,
        satiety: liveStatusRef.current.satiety,
        streak,
        duelDebtOwed,
        planInProgress,
        remainingSteps,
        minutesIdle: Math.floor((now - lastActivityAtRef.current) / 60000),
        minutesAway:
          awaySinceRef.current === null ? 0 : Math.floor((now - awaySinceRef.current) / 60000),
        studiedToday,
        topConfusion: buildErrorPatternContext(1)[0],
      });
    };
    syncSnapshot();
    const tick = window.setInterval(() => {
      syncSnapshot();
      const engine = proactivityRef.current;
      if (engine) void engine.evaluateScheduled(Date.now()).then((msg) => { if (msg) displayProactiveMsgRef.current(msg); });
    }, 45000);
    return () => window.clearInterval(tick);
  }, [activeTab, expanded, guidance?.srsSummary, streak]);

  const revealedHintText = useMemo(() => {
    if (!currentItem || revealedHintWordId !== currentItem.id) return null;
    const clean = currentItem.en.trim();
    const prefix = clean.slice(0, Math.min(2, clean.length));
    return `${prefix}... (${clean.length} chữ cái · nghĩa: ${currentItem.vi})`;
  }, [currentItem, revealedHintWordId]);

  const isDrawerOpenWithoutFloatingPet = stageOwner === 'hero' || minimized;

  const renderDrawerContent = () => (
    <div
      role="dialog"
      aria-label={`Trợ lý 3D và đố từ cùng ${companion.companionName}`}
      className={
        isDrawerOpenWithoutFloatingPet
          ? 'w-[min(390px,calc(100vw-24px))] max-h-[min(580px,calc(100vh-96px))] bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl shadow-xl p-4 flex flex-col gap-2.5 overflow-hidden text-[#0F2744]'
          : `absolute bottom-2 w-[min(390px,calc(100vw-24px))] max-h-[min(580px,calc(100vh-96px))] bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl shadow-xl p-4 flex flex-col gap-2.5 overflow-hidden text-[#0F2744] ${
              isOnRightHalf ? 'right-[calc(100%+10px)]' : 'left-[calc(100%+10px)]'
            } max-sm:fixed max-sm:bottom-32 max-sm:right-3 max-sm:left-3 max-sm:w-auto max-sm:max-h-[calc(100vh-150px)]`
      }
    >
      {/* Header + Pet Care Meters (Happiness & Satiety) */}
      <div className="shrink-0 pb-2 border-b border-[#DCE7F5] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-1.5">
            <span className="font-display text-sm font-extrabold text-[#0F2744] truncate">
              {companion.companionName}
            </span>
            <span className={`text-[11px] font-bold ${moodStatus.textColor} whitespace-nowrap`}>
              · {moodStatus.label}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setVoiceReply((v) => !v)}
              title={voiceReply ? 'Đọc câu trả lời: Bật' : 'Đọc câu trả lời: Tắt'}
              className={`p-1.5 rounded-lg border transition-colors ${
                voiceReply
                  ? 'bg-[#E0F2FE] border-[#7DD3FC] text-[#0369A1]'
                  : 'bg-[#F8FBFF] border-[#DCE7F5] text-[#64748B]'
              }`}
            >
              {voiceReply ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                if (voiceDiagText !== null) {
                  setVoiceDiagText(null);
                  return;
                }
                speakVietnameseOrMixed('Bubo thử giọng nói đây. Bạn nghe rõ không?');
                setVoiceDiagText(formatVoiceDiagnostics(voiceDiagnostics()));
              }}
              title={voiceDiagText !== null ? 'Ẩn kiểm tra giọng nói' : 'Kiểm tra giọng nói (bấm để nghe thử + xem báo cáo)'}
              className={`p-1.5 rounded-lg border transition-colors ${
                voiceDiagText !== null
                  ? 'bg-amber-50 border-amber-300 text-amber-700'
                  : 'bg-[#F8FBFF] border-[#DCE7F5] text-[#5A6577] hover:text-[#0284C7]'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setRoamEnabled((r) => !r)}
              title={roamEnabled ? 'Tự dạo quanh màn hình: Bật' : 'Tự dạo: Tắt'}
              className={`p-1.5 rounded-lg border transition-colors ${
                roamEnabled
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-[#F8FBFF] border-[#DCE7F5] text-[#64748B]'
              }`}
            >
              <Footprints className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowShortcuts((s) => !s)}
              title="Phím tắt điều khiển nhân vật 3D (?)"
              className={`p-1.5 rounded-lg border transition-colors ${
                showShortcuts
                  ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] border-transparent text-white'
                  : 'bg-[#F8FBFF] border-[#DCE7F5] text-[#5A6577] hover:text-[#0284C7]'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setExpanded(false);
                setMinimized(true);
              }}
              title="Thu gọn nhân vật 3D"
              className="p-1.5 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#5A6577] transition-colors"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              title="Đóng bảng"
              className="p-1.5 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#5A6577] transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {voiceDiagText !== null && (
          <div className="bg-[#FFFBEB] border border-[#FCD34D] rounded-xl p-2.5 text-[11px] text-[#334155]">
            <div className="font-bold text-[#92400E] mb-1">Kiểm tra giọng nói — chụp màn hình / copy gửi lại thầy nếu vẫn không nghe được</div>
            <pre className="whitespace-pre-wrap font-mono leading-relaxed max-h-32 overflow-y-auto">{voiceDiagText}</pre>
          </div>
        )}

        {showShortcuts && (
          <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl p-2.5 text-[11px] text-[#334155] grid grid-cols-2 gap-x-2.5 gap-y-1">
            <span>
              <kbd className="px-1 py-0.5 font-mono font-bold bg-white border border-[#BFDBFE] rounded">
                W A S D
              </kbd>{' '}
              Di chuyển
            </span>
            <span>
              <kbd className="px-1 py-0.5 font-mono font-bold bg-white border border-[#BFDBFE] rounded">
                Q / E
              </kbd>{' '}
              Xoay người
            </span>
            <span>
              <kbd className="px-1 py-0.5 font-mono font-bold bg-white border border-[#BFDBFE] rounded">
                J
              </kbd>{' '}
              Nhảy xoay
            </span>
            <span>
              <kbd className="px-1 py-0.5 font-mono font-bold bg-white border border-[#BFDBFE] rounded">
                1 – 6
              </kbd>{' '}
              Biểu cảm
            </span>
            <span>
              <kbd className="px-1 py-0.5 font-mono font-bold bg-white border border-[#BFDBFE] rounded">
                C / M
              </kbd>{' '}
              Mở trợ lý · SFX
            </span>
            <span>
              <kbd className="px-1 py-0.5 font-mono font-bold bg-white border border-[#BFDBFE] rounded">
                R
              </kbd>{' '}
              Về góc chuẩn
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 text-[10px] font-semibold">
          <div>
            <div className="flex items-center justify-between mb-1 text-[#475569]">
              <span>{happiness < PET_DOZE_THRESHOLD ? 'Buồn ngủ' : 'Vui vẻ'}</span>
              <span className="tabular-nums">{happiness}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  happiness < PET_DOZE_THRESHOLD ? 'bg-[#6366F1]' : moodStatus.barColor
                }`}
                style={{ width: `${happiness}%` }}
              />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1 text-[#475569]">
              <span>{satiety < PET_DOZE_THRESHOLD ? 'Đói lả' : 'No bụng'}</span>
              <span className="tabular-nums">{satiety}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  satiety < PET_DOZE_THRESHOLD ? 'bg-[#EF4444]' : 'bg-[#F59E0B]'
                }`}
                style={{ width: `${satiety}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Mode Switcher: Trò chuyện AI vs Đố từ (+XP) */}
      <div className="shrink-0 grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#E8F1FC] border border-[#C7E0FA]">
        <button
          type="button"
          onClick={() => setActiveTab('chat')}
          className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'chat'
              ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
              : 'text-[#334155] hover:bg-white/60'
          }`}
        >
          <MessageCircle className="w-3.5 h-3.5" />
          <span>Trò chuyện</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('play')}
          className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'play'
              ? 'bg-gradient-to-r from-[#10B981] to-[#059669] text-white shadow-xs'
              : 'text-[#334155] hover:bg-white/60'
          }`}
        >
          <Gamepad2 className="w-3.5 h-3.5" />
          <span>Đố từ (+XP)</span>
        </button>
      </div>

      {/* Earned Pet-Care Actions Bar */}
      <div className="shrink-0 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={handleFeedTreat}
          className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            treats > 0
              ? 'bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100'
              : 'bg-[#F8FBFF] text-[#64748B] border border-dashed border-[#BFDBFE] hover:text-amber-700'
          }`}
        >
          <Cookie className="w-3 h-3" />
          <span>Cho ăn ({treats})</span>
        </button>
        <button
          type="button"
          onClick={handleSootheOrPet}
          className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            pats > 0
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100'
              : 'bg-[#F8FBFF] text-[#64748B] border border-dashed border-[#BFDBFE] hover:text-emerald-700'
          }`}
        >
          <Heart className="w-3 h-3" />
          <span>
            {isSulky ? 'Dỗ giận' : 'Xoa đầu'} ({pats})
          </span>
        </button>
        <button
          type="button"
          onClick={handleDanceCare}
          className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            dances > 0
              ? 'bg-[#E0F2FE] border border-[#7DD3FC] text-[#0369A1] hover:bg-[#BAE6FD]'
              : 'bg-[#F8FBFF] text-[#64748B] border border-dashed border-[#BFDBFE] hover:text-[#0284C7]'
          }`}
        >
          <Music className="w-3 h-3" />
          <span>Nhảy ({dances})</span>
        </button>
        {!isSulky && !isDozing && (
          <button
            type="button"
            onClick={handleTeaseSulky}
            className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 transition-colors whitespace-nowrap shrink-0"
          >
            Chọc giận
          </button>
        )}
      </div>

      {activeTab === 'chat' ? (
        <div className="min-h-0 flex-1 flex flex-col gap-2 overflow-hidden">
          {/* Active Study Context Strip */}
          {inVocabPractice && currentItem && (
            <div className="shrink-0 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-[#0F2744] truncate">
                Từ đang học: <span className="text-[#0284C7]">{currentItem.en}</span> ({currentItem.vi})
              </span>
              <button
                type="button"
                onClick={() => {
                  onSpeakWord(currentItem.en);
                  triggerEmoteAction('talk', { durationMs: 1200 });
                }}
                aria-label="Nghe từ đang học"
                className="p-1 rounded-lg bg-white border border-[#BFDBFE] text-[#0369A1] hover:bg-[#E0F2FE] shrink-0"
              >
                <Volume2 className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* Spec B: thanh buổi học gia sư — tiến độ + chip hoàn tất bước */}
          {tutorSession.plan ? (
            <div className="shrink-0 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl px-2.5 py-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-bold text-[#0F2744]">
                Buổi học: {LESSON_STEP_LABELS[orderedStepIndexes(tutorSession)[tutorSession.stepIndex]]}{' '}
                <span className="text-[#0284C7]">Bước {tutorSession.stepIndex + 1}/5</span>
              </span>
              <span className="flex items-center gap-0.5">
                {Array.from({ length: STEP_COUNT }, (_, i) => (
                  <span
                    key={i}
                    className={`w-1.5 h-1.5 rounded-full ${i < tutorSession.stepIndex ? 'bg-[#0284C7]' : 'bg-[#BFDBFE]'}`}
                  />
                ))}
              </span>
              {tutorSession.stepIndex === 1 && !tutorSession.swap34 && (
                <button
                  type="button"
                  onClick={() => swapTutorSteps(true)}
                  className="px-2 py-0.5 rounded-lg bg-white border border-[#BFDBFE] text-[#0369A1] hover:bg-[#E0F2FE] font-bold"
                >
                  Đấu luôn
                </button>
              )}
              {tutorSession.stepIndex === 1 && tutorSession.swap34 && (
                <button
                  type="button"
                  onClick={() => swapTutorSteps(false)}
                  className="px-2 py-0.5 rounded-lg bg-white border border-[#BFDBFE] text-[#0369A1] hover:bg-[#E0F2FE] font-bold"
                >
                  Học từ mới trước
                </button>
              )}
              {tutorSession.stepIndex === 3 &&
                (feynmanQuiz && !feynmanQuiz.done ? (
                  <span className="flex items-center gap-1 flex-wrap">
                    <span className="text-[#92400E] font-bold">
                      Bubo quên '{feynmanQuiz.word.en}' — nghĩa là?
                    </span>
                    {feynmanQuiz.options.map((opt) => (
                      <button
                        key={opt.en}
                        type="button"
                        onClick={() => handleFeynmanAnswer(opt)}
                        className="px-2 py-0.5 rounded-lg bg-white border border-[#BFDBFE] text-[#0369A1] hover:bg-[#E0F2FE] font-bold"
                      >
                        {opt.vi}
                      </button>
                    ))}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-lg bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] font-bold">
                    Cậu {duelScore.user} — Bubo {duelScore.bubo}
                  </span>
                ))}
              <button
                type="button"
                onClick={completeTutorStep}
                className="ml-auto px-2.5 py-0.5 rounded-lg bg-[#0284C7] text-white font-bold hover:bg-[#0369A1]"
              >
                Xong bước!
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={startTutorPlan}
              className="shrink-0 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-[#0F2744] hover:bg-[#E0F2FE] self-start"
            >
              🦉 Học cùng Bubo
            </button>
          )}

          {/* Conversation Scroll Area */}
          <div
            ref={chatScrollRef}
            className="min-h-[160px] flex-1 overflow-y-auto pr-1 space-y-2.5"
          >
            {chatMessages.length === 0 && !chatError && (
              <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-3 space-y-2.5">
                <p className="text-xs font-medium text-[#1E293B] leading-relaxed">
                  Chào {role === 'teacher' ? 'Cô giáo' : 'cậu'}! Mình là{' '}
                  <span className="font-extrabold text-[#0284C7]">{companion.companionName}</span>.
                  Hỏi mình về từ vựng, ngữ pháp Flyers, hoặc trò chuyện cùng mình nhé!
                </p>
                <div className="flex flex-col gap-1.5">
                  {starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendChatMessage(prompt)}
                      className="text-left px-2.5 py-1.5 rounded-xl bg-white border border-[#DCE7F5] hover:border-[#0EA5E9] hover:bg-[#F0F9FF] text-[11px] font-bold text-[#0F2744] transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {chatMessages.map((msg) => {
              const isUser = msg.sender === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-3 py-2 text-xs leading-relaxed shadow-2xs ${
                      isUser
                        ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white rounded-br-sm'
                        : 'bg-white border border-[#DCE7F5] text-[#0F2744] rounded-bl-sm'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>

                    {!isUser && msg.englishPhrase && (
                      <div className="mt-2 flex items-center justify-between gap-2 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl px-2.5 py-1.5">
                        <span className="font-bold text-[#0369A1] text-[11px]">
                          {msg.englishPhrase}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onSpeakWord(msg.englishPhrase!);
                            triggerEmoteAction('talk', { durationMs: 1400 });
                          }}
                          aria-label="Nghe cụm tiếng Anh"
                          className="p-1 rounded-lg bg-white border border-[#BFDBFE] text-[#0284C7] hover:bg-[#E0F2FE] shrink-0"
                        >
                          <Volume2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    {!isUser && msg.suggestedAction && msg.suggestedAction !== 'none' && (
                      <button
                        type="button"
                        onClick={() => executeNavOrCare(msg.suggestedAction as AssistantNavTarget)}
                        className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white text-[11px] font-bold hover:brightness-105 transition-all"
                      >
                        <span>
                          {msg.suggestedActionLabel ||
                            NAV_ACTION_DEFAULT_LABEL[msg.suggestedAction as AssistantNavTarget] ||
                            'Mở ngay'}
                        </span>
                        <span>→</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {chatLoading && (
              <div className="flex items-start">
                <div className="bg-white border border-[#DCE7F5] rounded-2xl rounded-bl-sm px-3 py-2 text-xs font-semibold text-[#64748B]">
                  {companion.companionName} đang suy nghĩ...
                </div>
              </div>
            )}

            {chatError && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-2.5 text-xs text-amber-900 space-y-1.5">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="leading-snug font-medium">{chatError.message}</p>
                </div>
                {chatError.retryText && (
                  <button
                    type="button"
                    onClick={() => void sendChatMessage(chatError.retryText!, { isRetry: true })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Thử lại</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Chat Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendChatMessage(chatInput);
            }}
            className="shrink-0 pt-2 border-t border-[#DCE7F5] flex items-center gap-1.5"
          >
            {chatMessages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setChatMessages([]);
                  setChatError(null);
                }}
                title="Cuộc trò chuyện mới"
                className="p-2 rounded-xl bg-[#F8FBFF] border border-[#DCE7F5] text-[#64748B] hover:text-[#0F2744] shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            {speechSupported && (
              <button
                type="button"
                onClick={handleToggleVoiceInput}
                title={isListening ? 'Dừng ghi âm' : 'Nói bằng giọng nói'}
                className={`p-2 rounded-xl border transition-colors shrink-0 ${
                  isListening
                    ? 'bg-rose-500 border-rose-500 text-white animate-pulse'
                    : 'bg-[#F8FBFF] border-[#DCE7F5] text-[#475569] hover:text-[#0284C7]'
                }`}
              >
                {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              </button>
            )}
            <input
              ref={chatInputRef}
              type="text"
              value={chatInput}
              maxLength={600}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={`Nhắn với ${companion.companionName}...`}
              disabled={chatLoading}
              className="min-w-0 flex-1 px-3 py-2 text-xs bg-white border border-[#CBD5E1] focus:border-[#0EA5E9] rounded-xl outline-none text-[#0F2744] placeholder:text-[#94A3B8] disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={chatLoading || !chatInput.trim()}
              aria-label="Gửi tin nhắn"
              className="p-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white hover:brightness-105 disabled:opacity-50 transition-all shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto pr-1 space-y-2.5">
          {/* Switch Character Compact Bar */}
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-[#64748B]">Thú cưng:</span>
            <div className="flex items-center gap-1">
              {(['owl', 'fox', 'dragon'] as CompanionType[]).map((typeKey) => {
                const info = COMPANION_CATALOG[typeKey];
                const active = companion.companionType === typeKey;
                return (
                  <button
                    key={typeKey}
                    type="button"
                    onClick={() => onUpdateCompanionProfile(typeKey, info.defaultName)}
                    className={`px-2 py-0.5 font-bold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white border-transparent'
                        : 'bg-white text-[#475569] border-[#DCE7F5] hover:border-[#7DD3FC]'
                    }`}
                  >
                    {info.defaultName}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="px-2 py-0.5 font-semibold rounded-lg border border-[#DCE7F5] bg-white text-[#5A6577] hover:text-[#0284C7] whitespace-nowrap shrink-0"
              >
                {muted ? 'Bật SFX' : 'Tắt SFX'}
              </button>
            </div>
          </div>

          {/* Local Context-Aware Quick Study Helper */}
          {inVocabPractice && currentItem && (
            <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#0F2744] truncate">
                  Đang luyện: {activeDeck?.title} ({score} đúng · chuỗi {streak})
                </span>
              </div>
              {revealedHintText && (
                <p className="text-xs font-bold text-[#0369A1] bg-white border border-[#BFDBFE] rounded-lg px-2.5 py-1.5">
                  Gợi ý: {revealedHintText}
                </p>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSpeakWord(currentItem.en);
                    triggerEmoteAction('talk', { durationMs: 1400 });
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-lg transition-all whitespace-nowrap"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Đọc từ này</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRevealedHintWordId(currentItem.id);
                    triggerEmoteAction('think', { sound: 'think', durationMs: 2000 });
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#0F2744] bg-white border border-[#DCE7F5] hover:border-[#0EA5E9] rounded-lg transition-colors whitespace-nowrap"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-amber-500" />
                  <span>Gợi ý 2 chữ</span>
                </button>
              </div>
            </div>
          )}

          {!inVocabPractice && liveActivity?.word && (
            <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#0F2744] truncate">
                  {liveActivity.word.en}
                </p>
                <p className="text-[11px] text-[#5A6577] truncate">
                  {liveActivity.word.vi}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSpeakWord(liveActivity.word!.en);
                  triggerEmoteAction('talk', { durationMs: 1400 });
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-lg transition-all whitespace-nowrap shrink-0"
              >
                <Volume2 className="w-3 h-3" />
                <span>Nghe từ</span>
              </button>
            </div>
          )}

          <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-3 space-y-2.5">
            {miniQuestion ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#059669]">
                    Thắng câu đố (+1 lượt · Thắng {miniWins} lượt)
                  </span>
                  <button
                    type="button"
                    onClick={() => onSpeakWord(miniQuestion.target.en)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold bg-white border border-[#BFDBFE] rounded-lg text-[#0369A1] hover:bg-[#E0F2FE]"
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>Nghe từ</span>
                  </button>
                </div>

                <div className="bg-white border border-[#DCE7F5] rounded-xl px-3 py-2 text-center">
                  <p className="text-[11px] text-[#64748B]">Chọn nghĩa đúng của từ:</p>
                  <p className="font-display text-lg font-extrabold text-[#0F2744] mt-0.5">
                    {miniQuestion.target.en}
                  </p>
                </div>

                <div className="space-y-1.5">
                  {miniQuestion.options.map((opt) => {
                    const isTarget = opt.id === miniQuestion.target.id;
                    const showResult = Boolean(miniFeedback);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={showResult}
                        onClick={() => handleAnswerMiniQuiz(opt)}
                        className={`w-full text-left px-3 py-2 text-xs font-bold rounded-xl border transition-colors ${
                          showResult
                            ? isTarget
                              ? 'bg-emerald-50 border-emerald-400 text-emerald-700'
                              : 'bg-white border-[#DCE7F5] text-slate-400'
                            : 'bg-white border-[#DCE7F5] hover:border-[#0EA5E9] text-[#0F2744]'
                        }`}
                      >
                        {opt.vi}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="text-xs text-[#5A6577]">
                Chưa có đủ từ vựng trong lớp của bạn để tạo câu đố nhanh.
              </p>
            )}
          </div>
        </div>
      )}

      {routeView !== 'home' && !user && (
        <button
          type="button"
          onClick={onGoHome}
          className="shrink-0 text-[11px] font-bold text-[#0284C7] hover:underline self-start"
        >
          Về trang chủ
        </button>
      )}
    </div>
  );

  if (isDrawerOpenWithoutFloatingPet) {
    return (
      <div className="no-print fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2">
        {!minimized && expanded && renderDrawerContent()}

        {!minimized && !expanded && proactivePrompt && (
          <div className="w-64 bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-2xl p-3 text-xs text-[#0F2744] shadow-lg atelier-card-enter">
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium leading-snug">{proactivePrompt.text}</p>
              <button
                type="button"
                onClick={() => setProactivePrompt(null)}
                aria-label="Đóng gợi ý"
                className="text-[#94A3B8] hover:text-[#0F2744] shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {(proactivePrompt.primary || proactivePrompt.secondary) && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {proactivePrompt.primary && (
                  <button
                    type="button"
                    onClick={() => executeNavOrCare(proactivePrompt.primary!.action)}
                    className="px-2.5 py-1 text-[11px] font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-lg transition-all whitespace-nowrap"
                  >
                    {proactivePrompt.primary.label}
                  </button>
                )}
                {proactivePrompt.secondary && (
                  <button
                    type="button"
                    onClick={() => executeNavOrCare(proactivePrompt.secondary!.action)}
                    className="px-2.5 py-1 text-[11px] font-bold text-[#0F2744] bg-[#EFF6FF] border border-[#BFDBFE] hover:bg-[#DBEAFE] rounded-lg transition-colors whitespace-nowrap"
                  >
                    {proactivePrompt.secondary.label}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {!expanded && (
          <button
            type="button"
            onClick={() => {
              // Gesture đầu tiên của trợ lý: mở khóa speechSynthesis cho Safari
              // (speak sau await fetch không nằm trong gesture → bị im lặng).
              primeSpeechSynthesis();
              setMinimized(false);
              setExpanded(true);
              setProactivePrompt(null);
              triggerEmoteAction(isSulky ? 'sulky' : 'wave', {
                sound: isSulky ? 'sulky' : 'greet',
                durationMs: 2600,
              });
            }}
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-2xl border-2 shadow-md transition-colors whitespace-nowrap shrink-0 ${
              isSulky
                ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                : 'bg-white border-[#BFDBFE] hover:border-[#0EA5E9] text-[#0F2744]'
            }`}
            title={`Mở trợ lý ${companion.companionName}`}
          >
            {isSulky ? (
              <Smile className="w-4 h-4 shrink-0" />
            ) : (
              <MessageCircle className="w-4 h-4 text-[#0284C7] shrink-0" />
            )}
            <span className="text-xs font-bold">
              {isSulky
                ? `${companion.companionName} đang dỗi`
                : `Trợ lý ${companion.companionName}`}
            </span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className="no-print fixed z-40 select-none"
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
        width: `${charSize}px`,
        height: `${charSize}px`,
      }}
    >
      {expanded && renderDrawerContent()}

      {/* Floating Compact Speech Toast / Proactive Prompt above 3D Character when Dialog is closed */}
      {!expanded && !isWalkingHome && (floatingLine || proactivePrompt) && (
        <div
          className={`absolute bottom-[calc(100%+2px)] w-64 bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-2xl px-3.5 py-2.5 text-xs font-medium text-[#0F2744] shadow-md pointer-events-auto atelier-card-enter ${
            isOnRightHalf ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              {!proactivePrompt && liveActivity && (
                <p className="text-[10px] font-bold text-[#0284C7] truncate mb-0.5 tabular-nums">
                  {liveActivity.title}
                  {liveActivity.progressLabel ? ` · ${liveActivity.progressLabel}` : ''}
                </p>
              )}
              <p className="leading-snug">
                {proactivePrompt ? proactivePrompt.text : floatingLine}
              </p>
            </div>
            {proactivePrompt && (
              <button
                type="button"
                onClick={() => setProactivePrompt(null)}
                aria-label="Đóng gợi ý"
                className="text-[#94A3B8] hover:text-[#0F2744] shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {proactivePrompt && (proactivePrompt.primary || proactivePrompt.secondary) ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {proactivePrompt.primary && (
                <button
                  type="button"
                  onClick={() => executeNavOrCare(proactivePrompt.primary!.action)}
                  className="px-2.5 py-1 text-[11px] font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-lg transition-all whitespace-nowrap"
                >
                  {proactivePrompt.primary.label}
                </button>
              )}
              {proactivePrompt.secondary && (
                <button
                  type="button"
                  onClick={() => executeNavOrCare(proactivePrompt.secondary!.action)}
                  className="px-2.5 py-1 text-[11px] font-bold text-[#0F2744] bg-[#EFF6FF] border border-[#BFDBFE] hover:bg-[#DBEAFE] rounded-lg transition-colors whitespace-nowrap"
                >
                  {proactivePrompt.secondary.label}
                </button>
              )}
            </div>
          ) : (
            isSulky && (
              <button
                type="button"
                onClick={handleSootheOrPet}
                className="mt-1.5 text-[11px] font-bold text-[#059669] hover:underline"
              >
                {pats > 0
                  ? `Nhấn để dỗ ${companion.companionName} hết giận →`
                  : `Thắng thử thách để dỗ ${companion.companionName} →`}
              </button>
            )
          )}
        </div>
      )}

      {/* Direct 3D Character Avatar Stage (Transparent over viewport, draggable) */}
      <div
        onPointerDown={handlePointerDown}
        title={`Kéo để di chuyển · Nhấn để chăm sóc & đố từ cùng ${companion.companionName}`}
        className="relative w-full h-full cursor-grab active:cursor-grabbing"
      >
        <Companion3DCanvas
          companionType={companion.companionType}
          level={stageInfo.stage.level}
          emote={emote}
          reactionNonce={reactionNonce}
          facingYaw={facingYaw}
          trackGlobalPointer={true}
          paused={minimized}
          fallbackSize="md"
          ariaLabel={`Thú cưng trợ lý 3D ${companion.companionName}`}
          onCharacterClick={handleCharacterClick}
          onCharacterDoubleClick={handleSootheOrPet}
        />

        {!isWalkingHome && (
          <button
            type="button"
            onClick={handleCharacterClick}
            className={`absolute -bottom-1 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-bold shadow-xs transition-colors whitespace-nowrap ${
              isSulky
                ? 'bg-rose-50 border-rose-200 text-rose-700'
                : 'bg-white border-[#BFDBFE] text-[#0F2744] hover:border-[#0EA5E9] hover:text-[#0284C7]'
            }`}
          >
            {isSulky ? (
              <Smile className="w-3 h-3" />
            ) : (
              <MessageCircle className="w-3 h-3 text-[#0284C7]" />
            )}
            <span>{isSulky ? 'Đang dỗi...' : 'Trợ lý 3D'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
