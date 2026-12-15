import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  Bookmark,
  Brain,
  Check,
  Cookie,
  Footprints,
  Gamepad2,
  Heart,
  HelpCircle,
  Keyboard,
  Layers,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  Music,
  Puzzle,
  RotateCcw,
  Send,
  ShieldAlert,
  Smile,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { VocabDeck, VocabItem } from '../data/flyersDecks';
import { Assistant3DEmote } from '../three/companionBuilder';
import {
  AssistantSoundKind,
  playAssistantChime,
  speakVietnameseOrMixed,
} from '../utils/assistantAudio';
import { speakEnglish, spellEnglishWord } from '../utils/speech';
import { buildBriefing } from '../utils/companionBriefing';
import { buildErrorPatternContext } from '../utils/companionErrorMemory';
import { evaluatePronunciationMatch } from '../utils/pronunciationCheck';
import { ChatInlineQuiz, buildChatMiniQuiz } from '../utils/chatMiniQuiz';
import { bookmarkWordIntoSrs } from '../utils/vocabSrs';
import {
  COMPANION_CATALOG,
  CompanionGuidance,
  getCompanionStage,
  getEffectiveStreakInfo,
} from '../utils/companion';
import { STEP_COUNT, checkDuelDebt, readTutorSession, shouldTriggerFeynman } from '../utils/companionTutor';
import {
  ProactiveMessage,
  ProactivityEngine,
  createProactivityEngine,
} from '../utils/companionProactivity';
import { mapProactiveMessageToPrompt } from '../utils/proactivePromptMapper';
import {
  readCompanionMemory,
  resolveNickname,
  writeCompanionMemory,
} from '../utils/companionMemory';
import { extractAutoMemoryFromMessage } from '../utils/autoMemory';
import {
  FeynmanSessionState,
  evaluateFeynmanExplanation,
  pickFeynmanTarget,
} from '../utils/feynmanTeach';
import { buildGuidedNextStep } from '../utils/guidedAutopilot';
import {
  MOOD_PRESETS,
  MoodPresetId,
  getMoodPreset,
  readTodayLearnerMood,
  writeTodayLearnerMood,
} from '../utils/moodCheck';
import {
  ROLEPLAY_SCENARIOS,
  RoleplaySessionState,
  advanceRoleplaySession,
  startRoleplaySession,
} from '../utils/roleplayMini';
import { buildSessionRecap } from '../utils/sessionRecap';
import {
  SPECIES_UNLOCK_EVENT,
  SpeciesUnlockMilestone,
  detectUnnotifiedSpeciesUnlock,
  markSpeciesUnlockNotified,
} from '../utils/companionUnlock';
import { CloudCompanionState, CompanionType, UserRole } from '../utils/firestoreSync';
import { PracticeMode } from './Header';
import { Companion3DCanvas } from './Companion3DCanvas';
import { CompanionMemoryPanel } from './CompanionMemoryPanel';
import {
  ASSISTANT_OPEN_EVENT,
  AssistantNavTarget,
  AssistantOpenDetail,
  DECK_COMPLETE_CELEBRATION_EVENT,
  DeckCelebrationDetail,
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
  SelectedMinigameId,
  dispatchAssistantCoachCommand,
  dispatchPetShortcut,
  getActiveHomeTab,
  getLatestLiveActivity,
  getPetStageOwner,
  grantPetCareRewards,
  launchMinigame,
  openAssistantPanel,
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
  sound?: AssistantSoundKind;
}

type ProactiveAction = AssistantNavTarget | 'feed' | 'soothe' | 'speak-word' | 'hint-word';

interface ProactiveBubblePrompt {
  id: string;
  text: string;
  englishPhrase?: string;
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
  leaderboardNudge?: {
    rank: number;
    total: number;
    gapToAbove: number | null;
    aboveStudentName: string | null;
    metric: 'xp' | 'streak';
  } | null;
  onTriggerGuidanceAction: () => void;
  onNavigateAction?: (target: AssistantNavTarget) => void;
  onSpeakWord: (text: string) => void;
  onUpdateCompanionProfile: (type: CompanionType, name: string) => void;
  onAwardMiniXp?: (xpAmount: number, taskId: string) => void;
  onGoHome: () => void;
}

const PREF_KEY = 'flyers_3d_assistant_prefs_v1';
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
    voiceReply: false,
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
      voiceReply: Boolean(parsed.voiceReply),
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
  bookmarkedPhrase?: boolean;
  inlineQuiz?: ChatInlineQuiz;
  moodChips?: boolean;
  autoMemoryBadge?: string;
  suggestedAction?: AssistantNavTarget | 'none';
  suggestedActionLabel?: string;
  secondaryAction?: AssistantNavTarget | 'none';
  secondaryActionLabel?: string;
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

const NAV_ACTION_DEFAULT_LABEL: Record<AssistantNavTarget, string> = {
  'next-quest': 'Làm nhiệm vụ tiếp theo',
  'srs-review': 'Ôn từ sắp quên (SRS)',
  'error-drill': 'Luyện từ hay nhầm',
  'tutor-session': 'Buổi học 5 bước',
  'daily-briefing': 'Xem bản tin hôm nay',
  classroom: 'Mở Lộ trình lớp',
  grammar: 'Mở Phòng Ngữ pháp',
  games: 'Chơi Mini Game',
  minigame: 'Vào Mini Game',
  'game-memory': 'Chơi Lật Thẻ Ghép Cặp',
  'game-boss': 'Chơi Đấu Boss Đoán Chữ',
  'game-blitz': 'Chơi Đua Tốc Độ 60s',
  'game-rain': 'Chơi Mưa Từ Vựng',
  'game-scramble': 'Chơi Xếp Chữ Thần Tốc',
  part1: 'Luyện Part 1',
  part2: 'Luyện Part 2',
  typing: 'Luyện Gõ từ',
  choice: 'Luyện Trắc nghiệm',
  flashcards: 'Mở Thẻ ghi nhớ',
  dictation: 'Luyện Nghe chính tả',
  video: 'Xem Video từ vựng',
  'coach-hint': 'Mở gợi ý từ này',
  'coach-powerup': 'Tung chiêu trợ chiến',
  'pronounce-slow': 'Nghe đọc chậm',
  'pronounce-check': 'Đọc thử bằng Micro',
  'spell-word': 'Đánh vần từng chữ',
  'show-example': 'Nghe câu ví dụ',
  'mini-quiz-chat': 'Đố nhanh 1 câu',
  'bookmark-word': 'Lưu từ vào SRS',
  'streak-challenge': 'Thử thách chuỗi 5 đúng',
  'earn-treat-quest': 'Kiếm bánh sao (+Quà)',
  'break-celebration': 'Giải lao 10 giây',
  'feynman-teach': 'Dạy lại cho Bubo (Feynman)',
  'leaderboard-nudge': 'Xem bảng xếp hạng lớp',
  'session-recap': 'Xem tổng kết phiên học',
  'mood-check': 'Chọn tâm trạng hôm nay',
  'roleplay-mini': 'Hội thoại 3 lượt Flyers',
  'unlock-species-fox': 'Đổi sang Cáo Pip ngay',
  'unlock-species-dragon': 'Đổi sang Rồng Draco ngay',
  'pet-play': 'Chơi đố từ (+XP)',
};

const BUBO_MINIGAME_SHORTCUTS: Array<{
  id: SelectedMinigameId;
  label: string;
  desc: string;
  accentClass: string;
  icon: typeof Layers;
}> = [
  {
    id: 'memory',
    label: 'Lật Thẻ',
    desc: 'Ghép cặp + Soi bài',
    accentClass: 'bg-[#EFF6FF] border-[#BAE6FD] text-[#0369A1] hover:border-[#0284C7]',
    icon: Layers,
  },
  {
    id: 'boss',
    label: 'Đấu Boss',
    desc: 'Mở chữ + Trợ chiến',
    accentClass: 'bg-rose-50 border-rose-200 text-rose-700 hover:border-rose-400',
    icon: Swords,
  },
  {
    id: 'blitz',
    label: 'Đua 60s',
    desc: 'Phản xạ +8s',
    accentClass: 'bg-amber-50 border-amber-200 text-amber-800 hover:border-amber-400',
    icon: Zap,
  },
  {
    id: 'rain',
    label: 'Mưa Từ',
    desc: 'Chặn từ + Đóng băng',
    accentClass: 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:border-emerald-400',
    icon: ShieldAlert,
  },
  {
    id: 'scramble',
    label: 'Xếp Chữ',
    desc: 'Ghép từ + Xếp giúp',
    accentClass: 'bg-violet-50 border-violet-200 text-violet-700 hover:border-violet-400',
    icon: Puzzle,
  },
];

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
  leaderboardNudge = null,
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
  const [activeTab, setActiveTab] = useState<'chat' | 'play' | 'memory'>('chat');
  const [roamEnabled, setRoamEnabled] = useState(initialPrefs.roamEnabled);
  const [muted, setMuted] = useState(initialPrefs.muted);
  const [voiceReply, setVoiceReply] = useState(initialPrefs.voiceReply);
  const [showShortcuts, setShowShortcuts] = useState(false);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [pendingPrefillQuestion, setPendingPrefillQuestion] = useState<string | null>(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<{
    code?: string;
    message: string;
    retryText?: string;
  } | null>(null);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [pronounceTarget, setPronounceTarget] = useState<string | null>(null);
  const [learnerMood, setLearnerMood] = useState<MoodPresetId | null>(() => readTodayLearnerMood());
  const [feynmanState, setFeynmanState] = useState<FeynmanSessionState | null>(null);
  const [roleplayState, setRoleplayState] = useState<RoleplaySessionState | null>(null);
  const [showRoleplayHint, setShowRoleplayHint] = useState(false);
  const [roleplayMicBusy, setRoleplayMicBusy] = useState(false);
  const [lastGuidedAction, setLastGuidedAction] = useState<AssistantNavTarget | null>(null);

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
  const lastRecapSigRef = useRef<string>('');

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
  const breakToggleRef = useRef(false);
  const proactivityEngineRef = useRef<ProactivityEngine | null>(null);
  const lastUserActivityAtRef = useRef<number>(Date.now());
  const initialMinutesAwayRef = useRef<number>(0);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const w = window as unknown as {
        SpeechRecognition?: unknown;
        webkitSpeechRecognition?: unknown;
      };
      setSpeechSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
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
      const requestedTab =
        detail?.tab === 'play' || detail?.tab === 'memory' ? detail.tab : 'chat';
      setMinimized(false);
      setActiveTab(requestedTab);
      setExpanded(true);
      setProactivePrompt(null);
      if (detail?.prefillQuestion?.trim()) {
        setPendingPrefillQuestion(detail.prefillQuestion.trim());
      }
    };
    const onDeckCelebration = (ev: Event) => {
      const detail = (ev as CustomEvent<DeckCelebrationDetail>).detail;
      if (!detail) return;
      const isPerfect =
        typeof detail.isPerfect === 'boolean'
          ? detail.isPerfect
          : typeof detail.score === 'number' &&
            typeof detail.total === 'number' &&
            detail.total > 0
          ? detail.score >= detail.total
          : false;
      setEmote('dance');
      setReactionNonce((n) => n + 1);
      if (detail.deckTitle) {
        setFloatingLine(
          isPerfect
            ? `Hoàn thành 100% "${detail.deckTitle}"! Xuất sắc quá!`
            : `Chúc mừng cậu hoàn thành bộ "${detail.deckTitle}"! Tuyệt vời lắm!`
        );
        if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = window.setTimeout(() => setFloatingLine(null), 4600);
      }
      if (emoteTimerRef.current) window.clearTimeout(emoteTimerRef.current);
      emoteTimerRef.current = window.setTimeout(() => {
        setEmote(resolveRestEmote(liveStatusRef.current.happiness, liveStatusRef.current.satiety));
      }, 3800);

      pushSessionRecapRef.current(
        detail.deckTitle || 'Bộ từ vựng vừa xong',
        detail.score,
        detail.total,
        false
      );
    };
    const handleUnlockMilestone = (milestone: SpeciesUnlockMilestone) => {
      const targetAction: AssistantNavTarget =
        milestone.species === 'dragon' ? 'unlock-species-dragon' : 'unlock-species-fox';
      const switchLabel = `Đổi sang ${milestone.companionName} ngay`;
      const unlockMsg: ChatMessage = {
        id: `a-unlock-${milestone.species}-${Date.now()}`,
        sender: 'assistant',
        text: `${milestone.headline}\n${milestone.message}`,
        englishPhrase: `Awesome milestone! ${milestone.companionName} is ready to join you!`,
        suggestedAction: targetAction,
        suggestedActionLabel: switchLabel,
      };
      setChatMessages((prev) => [...prev.slice(-24), unlockMsg]);
      if (!liveStatusRef.current.minimized && !liveStatusRef.current.expanded) {
        setProactivePrompt({
          id: `pro-unlock-${Date.now()}`,
          text: milestone.message,
          primary: { label: switchLabel, action: targetAction },
          secondary: { label: 'Để sau', action: 'pet-play' },
        });
      }
      playAssistantChime('levelup', liveStatusRef.current.muted);
      setEmote('dance');
      setReactionNonce((n) => n + 1);
    };
    const onSpeciesUnlock = (ev: Event) => {
      const milestone = (ev as CustomEvent<SpeciesUnlockMilestone>).detail;
      if (milestone) handleUnlockMilestone(milestone);
    };

    const pendingUnlock = detectUnnotifiedSpeciesUnlock(readTutorSession().completedSessions);
    if (pendingUnlock) {
      markSpeciesUnlockNotified(pendingUnlock.species);
      handleUnlockMilestone(pendingUnlock);
    }

    window.addEventListener(PET_CARE_SYNC_EVENT, onCareSync);
    window.addEventListener(ASSISTANT_OPEN_EVENT, onOpenPanel);
    window.addEventListener(DECK_COMPLETE_CELEBRATION_EVENT, onDeckCelebration);
    window.addEventListener(SPECIES_UNLOCK_EVENT, onSpeciesUnlock);
    return () => {
      window.removeEventListener(PET_CARE_SYNC_EVENT, onCareSync);
      window.removeEventListener(ASSISTANT_OPEN_EVENT, onOpenPanel);
      window.removeEventListener(DECK_COMPLETE_CELEBRATION_EVENT, onDeckCelebration);
      window.removeEventListener(SPECIES_UNLOCK_EVENT, onSpeciesUnlock);
    };
  }, [resolveRestEmote]);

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
        sound?: AssistantSoundKind;
        line?: string;
        speakLine?: boolean;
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
      if (options?.line) {
        showFloatingLine(options.line, options.durationMs ? Math.max(3200, options.durationMs) : 4600);
        if (options.speakLine) {
          speakVietnameseOrMixed(options.line, {
            muted: snap.muted || !snap.voiceReply,
          });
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

  // Clear live activity banner when back on home pet habitat tab
  useEffect(() => {
    if (routeView === 'home' && homeTab === 'pet') {
      setLiveActivity(null);
      livePrevKindPhaseRef.current = '';
      setExpanded(false);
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

      setLiveActivity((prev) => {
        if (
          prev &&
          prev.activityKind === ev.activityKind &&
          ev.phase === 'playing' &&
          prev.phase === 'playing'
        ) {
          return {
            ...ev,
            assistKind: ev.assistKind ?? prev.assistKind,
            assistLabel: ev.assistLabel ?? prev.assistLabel,
            assistReady: ev.assistReady !== undefined ? ev.assistReady : prev.assistReady,
            canHint: ev.canHint !== undefined ? ev.canHint : prev.canHint,
          };
        }
        return ev;
      });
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

      let proactiveLine = !ev.silentSpeech ? ev.message : undefined;
      let resolvedEmote = nextEmote;
      if (
        isFastGame &&
        ev.silentSpeech &&
        (ev.phase === 'win' || ev.outcome === 'combo' || ev.outcome === 'miss')
      ) {
        const outcomeKind =
          ev.phase === 'win' ? 'win' : ev.outcome === 'combo' ? 'combo' : 'miss';
        const gameComment = proactivityEngineRef.current?.evaluateGameComment(outcomeKind);
        if (gameComment) {
          proactivityEngineRef.current?.markFired('game-comment', Date.now());
          proactiveLine = gameComment.text;
          resolvedEmote = gameComment.emote;
        }
      }

      triggerEmoteAction(resolvedEmote, {
        durationMs: resolveDuration(resolvedEmote, ev),
        jumpSpin: ev.jumpSpin ?? (ev.phase === 'win' || ev.outcome === 'combo'),
        sound,
        line: proactiveLine,
        moodDelta: ev.careReward ? undefined : ev.moodDelta,
        satietyDelta: ev.careReward ? undefined : ev.satietyDelta,
        autoReset: true,
      });

      const RECAP_ACTIVITY_KINDS = new Set([
        'grammar',
        'review',
        'worksheet',
        'memory',
        'boss',
        'blitz',
        'rain',
        'scramble',
      ]);
      if (
        RECAP_ACTIVITY_KINDS.has(ev.activityKind) &&
        (ev.phase === 'win' || ev.phase === 'lose' || ev.phase === 'round_end')
      ) {
        pushSessionRecapRef.current(ev.title, ev.score, undefined, false);
      }
    };

    window.addEventListener(LIVE_ACTIVITY_EVENT, onLiveActivity);
    return () => window.removeEventListener(LIVE_ACTIVITY_EVENT, onLiveActivity);
  }, [clampToViewport, triggerEmoteAction]);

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
        sound: pulse.sound ?? (pulse.emote === 'dance' ? 'dance' : 'celebrate'),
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
        if (snap.stageOwner === 'hero') {
          openAssistantPanel('chat');
        } else {
          setExpanded((v) => !v);
        }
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
      sound: 'feed',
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
      const milestoneTreat = nextWins % 3 === 0 ? 1 : 0;
      const pickedLabel =
        picked === 'feed' || milestoneTreat > 0
          ? '+1 Bánh sao (Cho ăn)'
          : picked === 'pet'
          ? '+1 Lượt xoa đầu'
          : '+1 Vé nhảy';
      const updated = grantPetCareRewards({
        treats: picked === 'feed' || milestoneTreat > 0 ? 1 : 0,
        pats: picked === 'pet' ? 1 : 0,
        dances: picked === 'dance' ? 1 : 0,
        happinessDelta: 15,
        satietyDelta: picked === 'feed' ? 10 : 0,
        caption: nextWins % 3 === 0 ? 'Đạt mốc 3 câu đố từ: +1 Bánh sao!' : `${pickedLabel}!`,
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
        sound: picked === 'feed' ? 'reward' : picked === 'dance' ? 'dance' : 'celebrate',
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

  const pushSessionRecap = useCallback(
    (title: string, scoreVal?: number, totalVal?: number, openChat = false) => {
      const sig = `${title}|${scoreVal ?? ''}|${totalVal ?? ''}|${Math.floor(Date.now() / 3000)}`;
      if (!openChat && lastRecapSigRef.current === sig) return;
      lastRecapSigRef.current = sig;

      const tutor = readTutorSession();
      const recap = buildSessionRecap({
        title,
        score: scoreVal,
        total: totalVal,
        vocabPool,
        completedTutorSessions: tutor.completedSessions,
        srsDueCount: guidance.srsSummary?.dueCount ?? 0,
      });

      const recapMsg: ChatMessage = {
        id: `a-recap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sender: 'assistant',
        text: `${recap.headline}\n${recap.summaryVi}`,
        englishPhrase: recap.englishPhrase,
        suggestedAction: recap.primaryAction,
        suggestedActionLabel: recap.primaryLabel,
        secondaryAction: recap.secondaryAction,
        secondaryActionLabel: recap.secondaryLabel,
      };
      setChatMessages((prev) => [...prev.slice(-24), recapMsg]);

      if (openChat) {
        setMinimized(false);
        setExpanded(true);
        setActiveTab('chat');
        triggerEmoteAction('celebrate', { jumpSpin: true, sound: 'celebrate', durationMs: 2400 });
        return;
      }

      if (!liveStatusRef.current.minimized && !liveStatusRef.current.expanded && !document.hidden) {
        setProactivePrompt({
          id: `pro-recap-${Date.now()}`,
          text: `${recap.headline} — ${recap.summaryVi}`,
          englishPhrase: recap.englishPhrase,
          primary: { label: recap.primaryLabel, action: recap.primaryAction },
          secondary: { label: recap.secondaryLabel, action: recap.secondaryAction },
        });
      }
    },
    [guidance.srsSummary?.dueCount, triggerEmoteAction, vocabPool]
  );

  const pushSessionRecapRef = useRef(pushSessionRecap);
  pushSessionRecapRef.current = pushSessionRecap;

  const handlePickMoodPreset = useCallback(
    (moodId: MoodPresetId) => {
      const preset = getMoodPreset(moodId);
      setLearnerMood(moodId);
      writeTodayLearnerMood(moodId);
      const userMsg: ChatMessage = {
        id: `u-mood-${Date.now()}`,
        sender: 'user',
        text: `Hôm nay mình cảm thấy: ${preset.label} (${preset.shortDesc})`,
      };
      const replyMsg: ChatMessage = {
        id: `a-mood-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        sender: 'assistant',
        text: preset.replyVi,
        englishPhrase: preset.englishPhrase,
        suggestedAction: preset.recommendedAction,
        suggestedActionLabel: preset.recommendedLabel,
        secondaryAction: preset.secondaryAction,
        secondaryActionLabel: preset.secondaryLabel,
      };
      setChatMessages((prev) => [...prev.slice(-24), userMsg, replyMsg]);
      triggerEmoteAction(preset.emote, {
        jumpSpin: moodId === 'energetic',
        sound: mapEmoteToSound(preset.emote),
        durationMs: 2600,
      });
    },
    [triggerEmoteAction]
  );

  const handleFeynmanReply = useCallback(
    (rawReply: string) => {
      if (!feynmanState || feynmanState.completed) return;
      const clean = rawReply.trim();
      if (!clean) return;
      const evalRes = evaluateFeynmanExplanation({
        explanation: clean,
        target: feynmanState.target,
      });
      const userMsg: ChatMessage = {
        id: `u-feyn-${Date.now()}`,
        sender: 'user',
        text: clean,
      };

      if (evalRes.passed) {
        onAwardMiniXp?.(evalRes.xpReward, `feynman-${Date.now()}`);
        const updated = grantPetCareRewards({
          treats: 1,
          happinessDelta: 12,
          caption: 'Thầy/cô nhí giảng rất hay! +1 Bánh sao!',
          source: 'floating',
        });
        setTreats(updated.treats);
        setHappiness(updated.happiness);
        setFeynmanState(null);
        const passMsg: ChatMessage = {
          id: `a-feyn-ok-${Date.now()}`,
          sender: 'assistant',
          text: evalRes.feedbackVi,
          englishPhrase: evalRes.englishPhrase,
          suggestedAction: 'next-quest',
          suggestedActionLabel: 'Học nhiệm vụ tiếp',
        };
        setChatMessages((prev) => [...prev.slice(-24), userMsg, passMsg]);
        setChatInput('');
        triggerEmoteAction('cheer', { jumpSpin: true, sound: 'reward', durationMs: 2800 });
      } else {
        const nextAttempts = feynmanState.attempts + 1;
        setFeynmanState({
          ...feynmanState,
          attempts: nextAttempts,
          lastFeedback: evalRes.feedbackVi,
        });
        const hintMsg: ChatMessage = {
          id: `a-feyn-try-${Date.now()}`,
          sender: 'assistant',
          text: evalRes.feedbackVi,
          englishPhrase: evalRes.englishPhrase,
        };
        setChatMessages((prev) => [...prev.slice(-24), userMsg, hintMsg]);
        setChatInput('');
        triggerEmoteAction('think', { sound: 'think', durationMs: 2000 });
      }
    },
    [feynmanState, onAwardMiniXp, triggerEmoteAction]
  );

  const handleRoleplayReply = useCallback(
    (rawReply: string) => {
      if (!roleplayState || roleplayState.completed) return;
      const clean = rawReply.trim();
      if (!clean) return;
      const res = advanceRoleplaySession(roleplayState, clean);
      setShowRoleplayHint(false);

      const userMsg: ChatMessage = {
        id: `u-rp-${Date.now()}`,
        sender: 'user',
        text: clean,
      };

      if (res.nextState.completed) {
        onAwardMiniXp?.(
          res.xpEarned,
          `roleplay-${roleplayState.scenario.id}-${Date.now()}`
        );
        const updated = grantPetCareRewards({
          treats: 1,
          pats: 1,
          happinessDelta: 14,
          caption: 'Hoàn thành hội thoại 3 lượt! +1 Bánh sao!',
          source: 'floating',
        });
        setTreats(updated.treats);
        setPats(updated.pats);
        setHappiness(updated.happiness);
        setRoleplayState(null);
        const doneMsg: ChatMessage = {
          id: `a-rp-done-${Date.now()}`,
          sender: 'assistant',
          text: res.praiseVi,
          englishPhrase: 'Well done! You spoke English naturally!',
          suggestedAction: 'roleplay-mini',
          suggestedActionLabel: 'Chơi tình huống khác',
          secondaryAction: 'next-quest',
          secondaryActionLabel: 'Về nhiệm vụ chính',
        };
        setChatMessages((prev) => [...prev.slice(-24), userMsg, doneMsg]);
        setChatInput('');
        triggerEmoteAction('dance', { jumpSpin: true, sound: 'celebrate', durationMs: 3000 });
      } else {
        setRoleplayState(res.nextState);
        const nextEn = res.nextAssistantEn || '';
        const nextMsg: ChatMessage = {
          id: `a-rp-turn-${Date.now()}`,
          sender: 'assistant',
          text: `${res.praiseVi}\n${res.nextAssistantVi || ''}`,
          englishPhrase: nextEn,
        };
        setChatMessages((prev) => [...prev.slice(-24), userMsg, nextMsg]);
        setChatInput('');
        if (nextEn) onSpeakWord(nextEn);
        triggerEmoteAction('talk', { sound: 'happy', durationMs: 2200 });
      }
    },
    [onAwardMiniXp, onSpeakWord, roleplayState, triggerEmoteAction]
  );

  const startRoleplayMicTurn = useCallback(() => {
    if (!roleplayState || roleplayState.completed) return;
    if (roleplayMicBusy) {
      speechRecRef.current?.stop();
      setRoleplayMicBusy(false);
      return;
    }
    if (typeof window === 'undefined') return;
    type RecInstance = {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    const w = window as unknown as {
      SpeechRecognition?: new () => RecInstance;
      webkitSpeechRecognition?: new () => RecInstance;
    };
    const RecCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!RecCtor) return;
    try {
      const rec = new RecCtor();
      rec.lang = 'en-GB';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setRoleplayMicBusy(true);
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript?.trim() || '';
        setRoleplayMicBusy(false);
        if (transcript) {
          handleRoleplayReply(transcript);
        }
      };
      rec.onerror = () => setRoleplayMicBusy(false);
      rec.onend = () => setRoleplayMicBusy(false);
      speechRecRef.current = rec;
      rec.start();
    } catch {
      setRoleplayMicBusy(false);
    }
  }, [handleRoleplayReply, roleplayMicBusy, roleplayState]);

  const executeNavOrCare = useCallback(
    (action: AssistantNavTarget | 'feed' | 'soothe' | 'speak-word' | 'hint-word') => {
      setProactivePrompt(null);
      if (action !== 'feed' && action !== 'soothe' && action !== 'speak-word' && action !== 'hint-word') {
        setLastGuidedAction(action);
      }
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
      if (action === 'coach-hint') {
        const hasLivePlay = liveActivity?.phase === 'playing';
        if (inVocabPractice || hasLivePlay) {
          dispatchAssistantCoachCommand('hint');
        }
        if (currentItem) {
          setRevealedHintWordId(currentItem.id);
        }
        if (inVocabPractice || hasLivePlay || currentItem) {
          triggerEmoteAction('think', { sound: 'think', durationMs: 2000 });
          return;
        }
        onTriggerGuidanceAction();
        return;
      }
      if (action === 'pronounce-slow') {
        const hasLivePlay = liveActivity?.phase === 'playing';
        const targetWord =
          currentItem?.en || liveActivity?.word?.en || miniQuestion?.target.en || '';
        if (inVocabPractice || hasLivePlay) {
          dispatchAssistantCoachCommand('speak-slow');
        } else if (targetWord) {
          speakEnglish(targetWord, 0.66);
        } else {
          speakEnglish('Take your time and listen carefully.', 0.68);
        }
        triggerEmoteAction('talk', { durationMs: 1800 });
        return;
      }
      if (action === 'spell-word') {
        const targetWord =
          currentItem?.en || liveActivity?.word?.en || miniQuestion?.target.en || '';
        if (targetWord) {
          const spelled = spellEnglishWord(targetWord);
          const spellMsg: ChatMessage = {
            id: `a-spell-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sender: 'assistant',
            text: spelled
              ? `Đánh vần từng chữ từ "${targetWord}":\n${spelled}`
              : `Từ này là "${targetWord}".`,
            englishPhrase: targetWord,
          };
          setChatMessages((prev) => [...prev.slice(-24), spellMsg]);
          setMinimized(false);
          setExpanded(true);
          setActiveTab('chat');
          triggerEmoteAction('nod', {
            sound: 'talk',
            durationMs: 2200,
            line: spelled || targetWord,
          });
        } else {
          const fallbackMsg: ChatMessage = {
            id: `a-spell-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sender: 'assistant',
            text: 'Chưa có từ đang mở để đánh vần — cậu mở một bộ từ hoặc chơi Đố từ nhé!',
            suggestedAction: 'pet-play',
            suggestedActionLabel: 'Chơi đố từ ngay',
          };
          setChatMessages((prev) => [...prev.slice(-24), fallbackMsg]);
          setMinimized(false);
          setExpanded(true);
          setActiveTab('chat');
          triggerEmoteAction('think', { sound: 'think', durationMs: 1800 });
        }
        return;
      }
      if (action === 'show-example') {
        const activeWord = currentItem || liveActivity?.word || miniQuestion?.target || null;
        if (activeWord?.example) {
          onSpeakWord(activeWord.example);
          const exMsg: ChatMessage = {
            id: `a-ex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sender: 'assistant',
            text: `Câu ví dụ cho "${activeWord.en}" (${activeWord.vi}):`,
            englishPhrase: activeWord.example,
          };
          setChatMessages((prev) => [...prev.slice(-24), exMsg]);
          setMinimized(false);
          setExpanded(true);
          setActiveTab('chat');
          triggerEmoteAction('talk', { durationMs: 2200 });
          return;
        }
        if (activeWord) {
          onSpeakWord(activeWord.en);
          const wordMsg: ChatMessage = {
            id: `a-ex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sender: 'assistant',
            text: `Từ đang học là "${activeWord.en}" (${activeWord.vi}). Cậu thử đặt 1 câu Flyers với từ này nhé!`,
            englishPhrase: activeWord.en,
          };
          setChatMessages((prev) => [...prev.slice(-24), wordMsg]);
          setMinimized(false);
          setExpanded(true);
          setActiveTab('chat');
          triggerEmoteAction('talk', { durationMs: 2000 });
          return;
        }
        if (onNavigateAction) {
          onNavigateAction('flashcards');
        } else {
          onTriggerGuidanceAction();
        }
        return;
      }
      if (action === 'daily-briefing') {
        const memory = readCompanionMemory(user?.uid);
        const briefing = buildBriefing({ companion, guidance, memory, user });
        const briefingMsg: ChatMessage = {
          id: `a-brief-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sender: 'assistant',
          text: `${briefing.headline}\n${briefing.line}`,
          englishPhrase: briefing.spokenLine,
          suggestedAction: 'next-quest',
          suggestedActionLabel: 'Làm nhiệm vụ ngay',
        };
        setChatMessages((prev) => [...prev.slice(-24), briefingMsg]);
        setMinimized(false);
        setExpanded(true);
        setActiveTab('chat');
        onSpeakWord(briefing.spokenLine);
        triggerEmoteAction('wave', { jumpSpin: true, sound: 'greet', durationMs: 2400 });
        return;
      }
      if (action === 'pronounce-check') {
        const latestPhrase = [...chatMessages].reverse().find((m) => m.englishPhrase)?.englishPhrase || '';
        const target =
          currentItem?.en || liveActivity?.word?.en || miniQuestion?.target.en || latestPhrase;
        setMinimized(false);
        setExpanded(true);
        setActiveTab('chat');
        if (!target) {
          const askMsg: ChatMessage = {
            id: `a-pron-empty-${Date.now()}`,
            sender: 'assistant',
            text: 'Chưa có từ tiếng Anh nào đang mở để kiểm tra phát âm — cậu thử mở Thẻ ghi nhớ hoặc Đố nhanh nhé!',
            suggestedAction: 'mini-quiz-chat',
            suggestedActionLabel: 'Đố nhanh 1 câu',
          };
          setChatMessages((prev) => [...prev.slice(-24), askMsg]);
          triggerEmoteAction('think', { sound: 'think', durationMs: 1800 });
          return;
        }
        startPronounceCheckRef.current(target);
        return;
      }
      if (action === 'mini-quiz-chat') {
        const targetItem =
          currentItem ||
          (liveActivity?.word
            ? {
                id: 'live-word',
                en: liveActivity.word.en,
                vi: liveActivity.word.vi,
                example: liveActivity.word.example,
              }
            : null) ||
          miniQuestion?.target ||
          null;
        const quiz = buildChatMiniQuiz({ targetItem, pool: vocabPool });
        if (quiz) {
          const quizMsg: ChatMessage = {
            id: `a-quiz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sender: 'assistant',
            text: quiz.prompt,
            englishPhrase: quiz.targetEn,
            inlineQuiz: quiz,
          };
          setChatMessages((prev) => [...prev.slice(-24), quizMsg]);
          setMinimized(false);
          setExpanded(true);
          setActiveTab('chat');
          triggerEmoteAction('think', { sound: 'think', durationMs: 2000 });
          return;
        }
        setMinimized(false);
        setActiveTab('play');
        setExpanded(true);
        triggerEmoteAction('happy', { jumpSpin: true, sound: 'happy' });
        return;
      }
      if (action === 'bookmark-word') {
        const latestPhrase = [...chatMessages].reverse().find((m) => m.englishPhrase)?.englishPhrase;
        const candidate = currentItem
          ? { id: currentItem.id, en: currentItem.en, vi: currentItem.vi, example: currentItem.example }
          : liveActivity?.word
          ? { en: liveActivity.word.en, vi: liveActivity.word.vi, example: liveActivity.word.example }
          : latestPhrase
          ? { en: latestPhrase }
          : null;
        setMinimized(false);
        setExpanded(true);
        setActiveTab('chat');
        if (!candidate) {
          const emptyMsg: ChatMessage = {
            id: `a-bm-empty-${Date.now()}`,
            sender: 'assistant',
            text: 'Chưa có từ nào đang chọn để lưu vào lịch ôn SRS nhé!',
          };
          setChatMessages((prev) => [...prev.slice(-24), emptyMsg]);
          triggerEmoteAction('think', { sound: 'think', durationMs: 1600 });
          return;
        }
        const { added, card } = bookmarkWordIntoSrs(user?.uid, candidate);
        const savedMsg: ChatMessage = {
          id: `a-bm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sender: 'assistant',
          text: card
            ? added
              ? `Đã lưu "${card.item.en}" vào lịch ôn tập SRS! Khi cần cậu có thể bấm ôn ngay.`
              : `Đã đưa "${card.item.en}" lên đầu hàng đợi ôn tập SRS hôm nay!`
            : `Không thể lưu từ "${candidate.en}".`,
          englishPhrase: candidate.en,
          bookmarkedPhrase: true,
          suggestedAction: 'srs-review',
          suggestedActionLabel: 'Ôn từ SRS ngay',
        };
        setChatMessages((prev) => [...prev.slice(-24), savedMsg]);
        triggerEmoteAction('nod', { sound: 'reward', durationMs: 2000 });
        return;
      }
      if (action === 'coach-powerup') {
        if (liveActivity?.phase === 'playing') {
          dispatchAssistantCoachCommand('powerup');
          triggerEmoteAction('spin_flip', {
            jumpSpin: true,
            sound: 'celebrate',
            durationMs: 2600,
          });
          return;
        }
        setExpanded(false);
        if (onNavigateAction) {
          onNavigateAction('minigame');
        } else {
          launchMinigame('memory');
        }
        return;
      }
      if (action === 'streak-challenge') {
        if (inVocabPractice && currentItem) {
          const remaining = Math.max(1, 5 - (streak % 5));
          const challengeMsg: ChatMessage = {
            id: `a-streak-${Date.now()}`,
            sender: 'assistant',
            text: `Thử thách chuỗi 5 đúng! Chuỗi hiện tại của cậu là ${streak} — làm đúng thêm ${remaining} câu nữa để nổ pháo hoa nhé!`,
          };
          setChatMessages((prev) => [...prev.slice(-24), challengeMsg]);
          setMinimized(false);
          setExpanded(true);
          setActiveTab('chat');
          triggerEmoteAction('cheer', { jumpSpin: true, sound: 'celebrate', durationMs: 2600 });
          return;
        }
        setExpanded(false);
        triggerEmoteAction('cheer', { jumpSpin: true, sound: 'celebrate', durationMs: 2400 });
        if (onNavigateAction) {
          onNavigateAction('streak-challenge');
        } else {
          onTriggerGuidanceAction();
        }
        return;
      }
      if (action === 'earn-treat-quest') {
        setMinimized(false);
        setActiveTab('play');
        setExpanded(true);
        startNextMiniQuiz();
        triggerEmoteAction('happy', {
          jumpSpin: true,
          sound: 'happy',
          line: 'Đoán đúng 3 từ để nhận +1 Bánh sao nhé!',
        });
        return;
      }
      if (action === 'break-celebration') {
        const memory = readCompanionMemory(user?.uid);
        const nickname = resolveNickname(memory, user);
        const nextEmote: Assistant3DEmote = breakToggleRef.current ? 'sing' : 'spin_flip';
        breakToggleRef.current = !breakToggleRef.current;
        const nextHappiness = Math.min(100, liveStatusRef.current.happiness + 6);
        setHappiness(nextHappiness);
        writePetStatus({
          happiness: nextHappiness,
          satiety: liveStatusRef.current.satiety,
          lastAction: 'dance',
          emote: nextEmote,
          jumpSpin: true,
          caption: `Giải lao 10 giây cùng ${companion.companionName}!`,
          source: 'floating',
        });
        const breakMsg: ChatMessage = {
          id: `a-break-${Date.now()}`,
          sender: 'assistant',
          text: `Giải lao 10 giây cùng ${companion.companionName} nào ${nickname}! Vươn vai một cái rồi học tiếp thật sung nhé!`,
          englishPhrase: 'Take a deep breath — you are doing great!',
        };
        setChatMessages((prev) => [...prev.slice(-24), breakMsg]);
        setMinimized(false);
        setExpanded(true);
        setActiveTab('chat');
        triggerEmoteAction(nextEmote, {
          jumpSpin: true,
          durationMs: 3600,
          sound: nextEmote === 'sing' ? 'dance' : 'celebrate',
        });
        return;
      }
      if (action === 'feynman-teach') {
        const picked = pickFeynmanTarget({ currentItem, pool: vocabPool });
        setMinimized(false);
        setExpanded(true);
        setActiveTab('chat');
        setRoleplayState(null);
        if (!picked) {
          const emptyMsg: ChatMessage = {
            id: `a-feyn-empty-${Date.now()}`,
            sender: 'assistant',
            text: 'Chưa có từ nào trong bộ để cậu giảng lại cho mình! Mở 1 bộ từ rồi gọi mình nhé.',
            suggestedAction: 'next-quest',
          };
          setChatMessages((prev) => [...prev.slice(-24), emptyMsg]);
          triggerEmoteAction('think', { sound: 'think', durationMs: 1800 });
          return;
        }
        setFeynmanState({ target: picked, attempts: 0, completed: false });
        const inviteMsg: ChatMessage = {
          id: `a-feyn-start-${Date.now()}`,
          sender: 'assistant',
          text: `Vai thầy/cô nhí bắt đầu! Cậu hãy giải thích từ "${picked.en}" nghĩa là gì hoặc dùng khi nào để ${companion.companionName} hiểu với nhé!`,
          englishPhrase: picked.en,
        };
        setChatMessages((prev) => [...prev.slice(-24), inviteMsg]);
        onSpeakWord(picked.en);
        triggerEmoteAction('think', { jumpSpin: true, sound: 'greet', durationMs: 2200 });
        return;
      }
      if (action === 'roleplay-mini') {
        const started = startRoleplaySession();
        const firstTurn = started.scenario.turns[0];
        setFeynmanState(null);
        setShowRoleplayHint(false);
        setRoleplayState(started);
        setMinimized(false);
        setExpanded(true);
        setActiveTab('chat');
        const rpIntro: ChatMessage = {
          id: `a-rp-start-${Date.now()}`,
          sender: 'assistant',
          text: `Nhập vai 3 lượt: ${started.scenario.titleVi}\n${started.scenario.settingVi}\nLượt 1: ${firstTurn.assistantVi}`,
          englishPhrase: firstTurn.assistantEn,
        };
        setChatMessages((prev) => [...prev.slice(-24), rpIntro]);
        onSpeakWord(firstTurn.assistantEn);
        triggerEmoteAction('wave', { jumpSpin: true, sound: 'greet', durationMs: 2400 });
        return;
      }
      if (action === 'mood-check') {
        const moodAsk: ChatMessage = {
          id: `a-mood-ask-${Date.now()}`,
          sender: 'assistant',
          text: `Hôm nay năng lượng và tâm trạng của cậu thế nào? Chọn nhanh để ${companion.companionName} chỉnh bài phù hợp nhé!`,
          moodChips: true,
        };
        setChatMessages((prev) => [...prev.slice(-24), moodAsk]);
        setMinimized(false);
        setExpanded(true);
        setActiveTab('chat');
        triggerEmoteAction('wave', { sound: 'greet', durationMs: 1800 });
        return;
      }
      if (action === 'session-recap') {
        const title = activeDeck?.title || liveActivity?.title || 'Phiên học hôm nay';
        pushSessionRecap(title, score > 0 ? score : undefined, activeDeck?.items.length, true);
        return;
      }
      if (action === 'leaderboard-nudge') {
        setMinimized(false);
        setExpanded(true);
        setActiveTab('chat');
        if (leaderboardNudge) {
          const isTop1 = leaderboardNudge.gapToAbove === null || leaderboardNudge.gapToAbove <= 0;
          const rankMsg: ChatMessage = {
            id: `a-lb-${Date.now()}`,
            sender: 'assistant',
            text: isTop1
              ? `Cậu đang giữ Hạng #${leaderboardNudge.rank}/${leaderboardNudge.total} trên bảng xếp hạng lớp! Tiếp tục giữ vững ngôi đầu nhé!`
              : `Cậu đang ở Hạng #${leaderboardNudge.rank}/${leaderboardNudge.total} — chỉ còn thiếu ${leaderboardNudge.gapToAbove} XP nữa là vượt ${leaderboardNudge.aboveStudentName || 'bạn xếp trên'}!`,
            englishPhrase: isTop1
              ? 'You are at the top of the class!'
              : 'Just a little more XP to climb up!',
            suggestedAction: 'next-quest',
            suggestedActionLabel: 'Cày thêm XP ngay',
            secondaryAction: 'pet-play',
            secondaryActionLabel: 'Đố từ (+5 XP)',
          };
          setChatMessages((prev) => [...prev.slice(-24), rankMsg]);
          triggerEmoteAction('cheer', { jumpSpin: true, sound: 'celebrate', durationMs: 2400 });
          return;
        }
        if (onNavigateAction) {
          onNavigateAction('leaderboard-nudge');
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
      } else if (action.startsWith('game-')) {
        launchMinigame(action.slice(5) as SelectedMinigameId);
      } else if (action === 'next-quest') {
        onTriggerGuidanceAction();
      }
    },
    [
      activeDeck?.items.length,
      activeDeck?.title,
      chatMessages,
      companion,
      currentItem,
      guidance,
      inVocabPractice,
      leaderboardNudge,
      liveActivity,
      miniQuestion,
      onNavigateAction,
      onSpeakWord,
      onTriggerGuidanceAction,
      pushSessionRecap,
      score,
      startNextMiniQuiz,
      streak,
      triggerEmoteAction,
      user,
      vocabPool,
    ]
  );

  const sendChatMessage = useCallback(
    async (rawText: string, options?: { isRetry?: boolean }) => {
      const trimmed = rawText.trim().slice(0, 600);
      if (!trimmed || chatLoading) return;

      if (!options?.isRetry && feynmanState && !feynmanState.completed) {
        handleFeynmanReply(trimmed);
        return;
      }
      if (!options?.isRetry && roleplayState && !roleplayState.completed) {
        handleRoleplayReply(trimmed);
        return;
      }

      chatAbortRef.current?.abort();
      const controller = new AbortController();
      chatAbortRef.current = controller;

      const historyPayload = chatMessages.slice(-6).map((m) => ({
        sender: m.sender,
        text: m.text,
      }));

      const preMemory = readCompanionMemory(user?.uid);
      let autoMemoryBadge: string | undefined;
      if (!options?.isRetry) {
        const extracted = extractAutoMemoryFromMessage(trimmed, preMemory);
        if (extracted.patch) {
          writeCompanionMemory(extracted.patch, { uid: user?.uid });
          const parts = [
            extracted.nickname ? `biệt danh "${extracted.nickname}"` : '',
            ...extracted.addedPreferences,
          ].filter(Boolean);
          if (parts.length > 0) {
            autoMemoryBadge = `Đã tự ghi nhớ: ${parts.join(' · ')}`;
          }
        }
        const userMsg: ChatMessage = {
          id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sender: 'user',
          text: trimmed,
          autoMemoryBadge,
        };
        setChatMessages((prev) => [...prev.slice(-24), userMsg]);
        setChatInput('');
      }
      setChatError(null);
      setChatLoading(true);
      triggerEmoteAction('think', { durationMs: 5000, autoReset: true });

      try {
        const snap = liveStatusRef.current;
        const memory = readCompanionMemory(user?.uid);
        const learnerNickname = resolveNickname(memory, user);
        const nextMoodLabel =
          snap.happiness < PET_DOZE_THRESHOLD || snap.satiety < PET_DOZE_THRESHOLD
            ? 'nap'
            : snap.happiness < 35
            ? 'sulky'
            : 'happy';

        const response = await fetch('/api/assistant/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            message: trimmed,
            history: historyPayload,
            context: {
              companionName: companion.companionName,
              companionType: companion.companionType,
              level: stageInfo.stage.level,
              streak: companion.streak,
              xp: companion.xp,
              happiness: snap.happiness,
              satiety: snap.satiety,
              currentMood: nextMoodLabel,
              learnerMood: learnerMood || undefined,
              role,
              learnerNickname,
              learnerPreferences: memory.preferences,
              errorHints: buildErrorPatternContext(5),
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
        const nextEmote = (data.action || data.emotion || 'talk') as Assistant3DEmote;
        const delta =
          typeof data.moodDelta === 'number' && Number.isFinite(data.moodDelta)
            ? Math.max(-25, Math.min(25, Math.round(data.moodDelta)))
            : 4;
        const nextHappiness = Math.max(0, Math.min(100, liveStatusRef.current.happiness + delta));
        const shouldJump =
          nextEmote === 'celebrate' ||
          nextEmote === 'cheer' ||
          nextEmote === 'dance' ||
          nextEmote === 'spin_flip' ||
          nextEmote === 'happy' ||
          nextEmote === 'wave';
        const durationMs =
          nextEmote === 'dance' ||
          nextEmote === 'sing' ||
          nextEmote === 'spin_flip' ||
          nextEmote === 'sulky'
            ? 3600
            : nextEmote === 'cheer' || nextEmote === 'cuddle' || nextEmote === 'celebrate'
            ? 3000
            : 2800;
        const suggestedAction =
          data.suggestedAction && data.suggestedAction !== 'none'
            ? (data.suggestedAction as AssistantNavTarget)
            : 'none';

        const assistantMsg: ChatMessage = {
          id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sender: 'assistant',
          text: replyText,
          englishPhrase: data.englishPhrase?.trim() || undefined,
          suggestedAction,
          suggestedActionLabel: data.suggestedActionLabel?.trim() || undefined,
        };
        setChatMessages((prev) => [...prev.slice(-24), assistantMsg]);
        setHappiness(nextHappiness);

        writeCompanionMemory(
          { chatTurns: memory.chatTurns + 1 },
          { uid: user?.uid }
        );

        writePetStatus({
          happiness: nextHappiness,
          satiety: liveStatusRef.current.satiety,
          lastAction: 'chat',
          emote: nextEmote,
          jumpSpin: shouldJump,
          caption: replyText,
          source: 'floating',
        });

        triggerEmoteAction(nextEmote, {
          durationMs,
          jumpSpin: shouldJump,
          sound: mapEmoteToSound(nextEmote),
          line: replyText,
          speakLine: liveStatusRef.current.voiceReply,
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
      feynmanState,
      guidance.headline,
      handleFeynmanReply,
      handleRoleplayReply,
      homeTab,
      learnerMood,
      liveActivity?.title,
      mode,
      resolveRestEmote,
      role,
      roleplayState,
      routeView,
      stageInfo.stage.level,
      triggerEmoteAction,
      user,
    ]
  );

  useEffect(() => {
    if (!pendingPrefillQuestion) return;
    const question = pendingPrefillQuestion;
    setPendingPrefillQuestion(null);
    setActiveTab('chat');
    setExpanded(true);
    if (!chatLoading) {
      void sendChatMessage(question);
    } else {
      setChatInput(question);
    }
  }, [pendingPrefillQuestion, chatLoading, sendChatMessage]);

  const handleLaunchMinigameFromBubo = useCallback(
    (gameId: SelectedMinigameId) => {
      setProactivePrompt(null);
      setExpanded(false);
      triggerEmoteAction('dance', {
        jumpSpin: true,
        sound: 'celebrate',
        durationMs: 2400,
      });
      launchMinigame(gameId);
    },
    [triggerEmoteAction]
  );

  const handleTriggerLiveAssist = useCallback(
    (command: 'powerup' | 'hint' | 'speak-slow' | 'speak-normal') => {
      dispatchAssistantCoachCommand(command);
      triggerEmoteAction(command === 'speak-slow' || command === 'speak-normal' ? 'talk' : 'cheer', {
        jumpSpin: command === 'powerup',
        sound: command === 'powerup' ? 'celebrate' : command === 'hint' ? 'think' : 'talk',
        durationMs: 1800,
      });
    },
    [triggerEmoteAction]
  );

  const startPronounceCheck = useCallback(
    (targetPhrase: string) => {
      const cleanTarget = targetPhrase.trim();
      if (!cleanTarget) return;
      if (isListening) {
        speechRecRef.current?.stop();
        setIsListening(false);
        setPronounceTarget(null);
        return;
      }
      if (typeof window === 'undefined') return;
      type RecInstance = {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      const w = window as unknown as {
        SpeechRecognition?: new () => RecInstance;
        webkitSpeechRecognition?: new () => RecInstance;
      };
      const RecCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (!RecCtor) {
        speakEnglish(cleanTarget, 0.74);
        const unsupportedMsg: ChatMessage = {
          id: `a-pron-nosup-${Date.now()}`,
          sender: 'assistant',
          text: `Trình duyệt này chưa hỗ trợ micro tiếng Anh — nghe ${companion.companionName} đọc mẫu "${cleanTarget}" rồi nhẩm theo nhé!`,
          englishPhrase: cleanTarget,
        };
        setChatMessages((prev) => [...prev.slice(-24), unsupportedMsg]);
        triggerEmoteAction('talk', { durationMs: 2000 });
        return;
      }

      try {
        const rec = new RecCtor();
        rec.lang = 'en-GB';
        rec.interimResults = false;
        rec.maxAlternatives = 2;
        setPronounceTarget(cleanTarget);
        setIsListening(true);

        let handledResult = false;
        rec.onresult = (ev) => {
          handledResult = true;
          const transcript = ev.results?.[0]?.[0]?.transcript?.trim() || '';
          setIsListening(false);
          setPronounceTarget(null);
          if (!transcript) return;
          const res = evaluatePronunciationMatch(transcript, cleanTarget);
          if (res.matched) {
            const pct = Math.max(70, Math.round(res.score * 100));
            const nextHappiness = Math.min(100, liveStatusRef.current.happiness + 6);
            setHappiness(nextHappiness);
            onAwardMiniXp?.(15, `pronounce-${Date.now()}`);
            const okMsg: ChatMessage = {
              id: `a-pron-ok-${Date.now()}`,
              sender: 'assistant',
              text: `Chuẩn lắm! Mình nghe rõ "${transcript}" (${pct}%) cho "${cleanTarget}"! +15 XP`,
              englishPhrase: cleanTarget,
            };
            setChatMessages((prev) => [...prev.slice(-24), okMsg]);
            triggerEmoteAction('cheer', {
              jumpSpin: true,
              sound: 'celebrate',
              durationMs: 2800,
            });
          } else {
            speakEnglish(cleanTarget, 0.72);
            const retryMsg: ChatMessage = {
              id: `a-pron-retry-${Date.now()}`,
              sender: 'assistant',
              text: `Mình nghe thành "${transcript}". Nghe lại "${cleanTarget}" chậm hơn rồi thử đọc lại nhé!`,
              englishPhrase: cleanTarget,
              suggestedAction: 'pronounce-check',
              suggestedActionLabel: 'Thử đọc lại',
            };
            setChatMessages((prev) => [...prev.slice(-24), retryMsg]);
            triggerEmoteAction('talk', { durationMs: 2200 });
          }
        };
        rec.onerror = () => {
          setIsListening(false);
          setPronounceTarget(null);
          if (!handledResult) {
            speakEnglish(cleanTarget, 0.74);
          }
        };
        rec.onend = () => {
          setIsListening(false);
          setPronounceTarget(null);
        };
        speechRecRef.current = rec;
        rec.start();
        triggerEmoteAction('nod', { durationMs: 1800 });
      } catch {
        setIsListening(false);
        setPronounceTarget(null);
      }
    },
    [companion.companionName, isListening, onAwardMiniXp, triggerEmoteAction]
  );

  const startPronounceCheckRef = useRef(startPronounceCheck);
  startPronounceCheckRef.current = startPronounceCheck;

  const handleAnswerInlineChatQuiz = useCallback(
    (msgId: string, optionId: string) => {
      setChatMessages((prev) =>
        prev.map((m) => {
          if (m.id !== msgId || !m.inlineQuiz || m.inlineQuiz.selectedOptionId) return m;
          const chosen = m.inlineQuiz.options.find((o) => o.id === optionId);
          if (!chosen) return m;
          if (chosen.isCorrect) {
            onAwardMiniXp?.(10, `chat-quiz-${msgId}`);
            const nextHappiness = Math.min(100, liveStatusRef.current.happiness + 5);
            setHappiness(nextHappiness);
            triggerEmoteAction('cheer', { jumpSpin: true, sound: 'celebrate', durationMs: 2400 });
          } else {
            triggerEmoteAction('shake_head', { sound: 'think', durationMs: 1800 });
          }
          return {
            ...m,
            inlineQuiz: {
              ...m.inlineQuiz,
              selectedOptionId: optionId,
            },
          };
        })
      );
    },
    [onAwardMiniXp, triggerEmoteAction]
  );

  const handleToggleVoiceInput = useCallback(() => {
    if (isListening) {
      speechRecRef.current?.stop();
      setIsListening(false);
      setPronounceTarget(null);
      return;
    }
    if (typeof window === 'undefined') return;
    type RecInstance = {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    const w = window as unknown as {
      SpeechRecognition?: new () => RecInstance;
      webkitSpeechRecognition?: new () => RecInstance;
    };
    const RecCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!RecCtor) return;

    try {
      const rec = new RecCtor();
      rec.lang = 'vi-VN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript?.trim() || '';
        if (transcript) {
          setChatInput((prev) => (prev ? `${prev.trim()} ${transcript}` : transcript));
          chatInputRef.current?.focus();
        }
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      speechRecRef.current = rec;
      setPronounceTarget(null);
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
    }
  }, [isListening]);

  const guidedNextStep = useMemo(
    () =>
      buildGuidedNextStep({
        srsDueCount: guidance.srsSummary?.dueCount ?? 0,
        errorCount: buildErrorPatternContext(5).length,
        completedSessions: readTutorSession().completedSessions,
        moodCheckedToday: Boolean(learnerMood),
        inVocabPractice,
        currentWord: currentItem ? { en: currentItem.en, vi: currentItem.vi } : null,
        leaderboardGap: leaderboardNudge,
        lastGuidedAction,
      }),
    [
      currentItem,
      guidance.srsSummary?.dueCount,
      inVocabPractice,
      lastGuidedAction,
      leaderboardNudge,
      learnerMood,
    ]
  );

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
              : 'Thắng 3 câu đố từ để kiếm bánh đánh thức mình nhé!'
          }`,
          primary:
            treats > 0
              ? { label: 'Cho ăn ngay', action: 'feed' }
              : pats > 0
              ? { label: 'Xoa đầu ngay', action: 'soothe' }
              : { label: 'Kiếm bánh sao', action: 'earn-treat-quest' },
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
              : 'Thắng câu đố từ để dỗ mình hết giận nha!'
          }`,
          primary:
            pats > 0
              ? { label: 'Dỗ hết giận', action: 'soothe' }
              : { label: 'Đố từ dỗ giận', action: 'earn-treat-quest' },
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
              : 'Giải đố từ để kiếm thêm Bánh sao nhé?'
          }`,
          primary:
            treats > 0
              ? { label: 'Cho ăn ngay', action: 'feed' }
              : { label: 'Kiếm bánh sao', action: 'earn-treat-quest' },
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

  const proactivityStateRef = useRef({
    companion,
    guidance,
    happiness,
    satiety,
    treats,
    pats,
    expanded,
    activeTab,
    minimized,
    routeView,
    homeTab,
    liveActivity,
    leaderboardNudge,
    launchProactiveSuggestion,
  });
  proactivityStateRef.current = {
    companion,
    guidance,
    happiness,
    satiety,
    treats,
    pats,
    expanded,
    activeTab,
    minimized,
    routeView,
    homeTab,
    liveActivity,
    leaderboardNudge,
    launchProactiveSuggestion,
  };

  const syncProactivitySnapshot = useCallback((engine: ProactivityEngine) => {
    const s = proactivityStateRef.current;
    const now = Date.now();
    const tutor = readTutorSession();
    const streakInfo = getEffectiveStreakInfo(s.companion);
    const remainingSteps = tutor.plan ? Math.max(1, STEP_COUNT - tutor.stepIndex) : 0;
    const topConfusion = buildErrorPatternContext(1)[0];

    engine.setSnapshot({
      srsDueCount: s.guidance.srsSummary?.dueCount ?? 0,
      happiness: s.happiness,
      satiety: s.satiety,
      streak: streakInfo.displayStreak,
      duelDebtOwed: checkDuelDebt(tutor),
      planInProgress: Boolean(tutor.plan),
      remainingSteps,
      minutesIdle: Math.max(0, (now - lastUserActivityAtRef.current) / 60_000),
      minutesAway: initialMinutesAwayRef.current,
      studiedToday: streakInfo.activeToday,
      chatPanelOpen: s.expanded && s.activeTab === 'chat',
      topConfusion,
      leaderboardNudge:
        s.leaderboardNudge &&
        s.leaderboardNudge.gapToAbove !== null &&
        s.leaderboardNudge.gapToAbove > 0
          ? {
              rank: s.leaderboardNudge.rank,
              gapToAbove: s.leaderboardNudge.gapToAbove,
              aboveStudentName: s.leaderboardNudge.aboveStudentName || 'bạn phía trên',
              metric: s.leaderboardNudge.metric,
            }
          : undefined,
    });
  }, []);

  const presentEngineProactiveMessage = useCallback(
    (msg: ProactiveMessage, engine: ProactivityEngine) => {
      const s = proactivityStateRef.current;
      if (s.minimized || s.expanded || document.hidden) return false;
      if (
        s.liveActivity &&
        (s.liveActivity.phase === 'playing' ||
          s.liveActivity.phase === 'paused' ||
          s.liveActivity.phase === 'round_end')
      ) {
        return false;
      }
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
        return false;
      }

      const now = Date.now();
      const tutor = readTutorSession();
      const mapped = mapProactiveMessageToPrompt(msg, {
        duelDebtOwed: checkDuelDebt(tutor),
        planInProgress: Boolean(tutor.plan),
        treats: s.treats,
        pats: s.pats,
      });

      engine.markFired(msg.trigger, now);
      proactiveCooldownRef.current = now;
      setProactivePrompt({
        id: `pro-${now}`,
        text: mapped.text,
        englishPhrase: mapped.englishPhrase,
        primary: mapped.primary,
        secondary: mapped.secondary,
      });
      triggerEmoteAction(msg.emote, {
        jumpSpin: msg.priority === 1,
        sound: mapEmoteToSound(msg.emote),
        durationMs: 2800,
      });
      return true;
    },
    [triggerEmoteAction]
  );

  // Initialize & run the Spec-A/2.0 Proactivity Engine (welcome-back, streak-save, srs-due, care-nudge, check-in)
  useEffect(() => {
    const LAST_SEEN_KEY = 'flyers_assistant_last_seen_at_v1';
    const now0 = Date.now();
    try {
      const prevSeen = Number(localStorage.getItem(LAST_SEEN_KEY) || 0);
      if (Number.isFinite(prevSeen) && prevSeen > 0) {
        initialMinutesAwayRef.current = Math.max(0, (now0 - prevSeen) / 60_000);
      }
      localStorage.setItem(LAST_SEEN_KEY, String(now0));
    } catch {
      initialMinutesAwayRef.current = 0;
    }

    const engine = createProactivityEngine({
      llmGenerate: async (prompt: string) => {
        const res = await fetch('/api/assistant/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ proactivePrompt: prompt }),
        });
        if (!res.ok) {
          throw new Error(`Proactive LLM HTTP ${res.status}`);
        }
        const json = (await res.json()) as Record<string, unknown>;
        return JSON.stringify(json);
      },
    });
    proactivityEngineRef.current = engine;

    const initialFocus = typeof document !== 'undefined' ? document.hasFocus() && !document.hidden : true;
    engine.setFocus(initialFocus, now0);
    engine.noteActivity(now0);
    lastUserActivityAtRef.current = now0;
    syncProactivitySnapshot(engine);

    let lastActivityPing = now0;
    const recordActivity = () => {
      const now = Date.now();
      if (now - lastActivityPing < 2000) return;
      lastActivityPing = now;
      lastUserActivityAtRef.current = now;
      engine.noteActivity(now);
    };

    const persistLastSeen = () => {
      try {
        localStorage.setItem(LAST_SEEN_KEY, String(Date.now()));
      } catch {
        // ignore
      }
    };

    const handleFocusChange = () => {
      const focused = document.hasFocus() && !document.hidden;
      const now = Date.now();
      engine.setFocus(focused, now);
      if (focused) {
        lastUserActivityAtRef.current = now;
        syncProactivitySnapshot(engine);
        void engine.pendingFocusMessage().then((msg) => {
          if (msg) presentEngineProactiveMessage(msg, engine);
        });
      } else {
        persistLastSeen();
      }
    };

    window.addEventListener('focus', handleFocusChange);
    window.addEventListener('blur', handleFocusChange);
    document.addEventListener('visibilitychange', handleFocusChange);
    window.addEventListener('pointerdown', recordActivity, { passive: true });
    window.addEventListener('keydown', recordActivity, { passive: true });
    window.addEventListener('scroll', recordActivity, { passive: true });
    window.addEventListener('beforeunload', persistLastSeen);

    let cancelled = false;
    const runScheduledTick = async (allowPetFallback: boolean) => {
      if (cancelled) return;
      syncProactivitySnapshot(engine);
      const msg = await engine.evaluateScheduled(Date.now());
      if (cancelled) return;
      if (msg) {
        presentEngineProactiveMessage(msg, engine);
        return;
      }
      const s = proactivityStateRef.current;
      if (
        allowPetFallback &&
        s.routeView === 'home' &&
        s.homeTab === 'pet' &&
        Date.now() - proactiveCooldownRef.current >= 32_000
      ) {
        s.launchProactiveSuggestion('idle');
      }
    };

    const initialTimer = window.setTimeout(() => {
      void runScheduledTick(false);
    }, 2500);

    const interval = window.setInterval(() => {
      void runScheduledTick(true);
    }, 20_000);

    return () => {
      cancelled = true;
      persistLastSeen();
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      window.removeEventListener('focus', handleFocusChange);
      window.removeEventListener('blur', handleFocusChange);
      document.removeEventListener('visibilitychange', handleFocusChange);
      window.removeEventListener('pointerdown', recordActivity);
      window.removeEventListener('keydown', recordActivity);
      window.removeEventListener('scroll', recordActivity);
      window.removeEventListener('beforeunload', persistLastSeen);
    };
  }, [presentEngineProactiveMessage, syncProactivitySnapshot]);

  // Keep chatPanelOpen synced with proactivity engine
  useEffect(() => {
    proactivityEngineRef.current?.setChatPanelOpen(expanded && activeTab === 'chat');
  }, [expanded, activeTab]);

  // Dismiss stale proactive prompt when switching tabs/routes or auth state
  useEffect(() => {
    setProactivePrompt(null);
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
        launchProactiveSuggestion('word-pause');
      }
    }, 18000);
    return () => window.clearTimeout(pauseTimer);
  }, [inVocabPractice, currentItem, launchProactiveSuggestion]);

  const revealedHintText = useMemo(() => {
    if (!currentItem || revealedHintWordId !== currentItem.id) return null;
    const clean = currentItem.en.trim();
    const prefix = clean.slice(0, Math.min(2, clean.length));
    return `${prefix}... (${clean.length} chữ cái · nghĩa: ${currentItem.vi})`;
  }, [currentItem, revealedHintWordId]);

  const renderTabPanels = (dockedHero: boolean) => (
    <>
      {/* Mode Switcher: Trò chuyện vs Đố từ vs Nhớ */}
      <div className="shrink-0 flex items-center gap-1.5">
        <div className="flex-1 grid grid-cols-3 gap-0.5 p-0.5 rounded-full bg-white/35 border border-white/50">
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-full text-xs font-bold transition-all duration-200 whitespace-nowrap ${
              activeTab === 'chat'
                ? 'bg-white/85 text-[#091830] shadow-xs scale-[1.01]'
                : 'text-[#334155] hover:text-[#091830] hover:bg-white/45'
            }`}
          >
            <MessageCircle className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'chat' ? 'text-[#0284C7]' : ''}`} />
            <span>Trò chuyện</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('play')}
            className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-full text-xs font-bold transition-all duration-200 whitespace-nowrap ${
              activeTab === 'play'
                ? 'bg-white/85 text-[#091830] shadow-xs scale-[1.01]'
                : 'text-[#334155] hover:text-[#091830] hover:bg-white/45'
            }`}
          >
            <Gamepad2 className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'play' ? 'text-[#059669]' : ''}`} />
            <span>Đố từ</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('memory')}
            className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-full text-xs font-bold transition-all duration-200 whitespace-nowrap ${
              activeTab === 'memory'
                ? 'bg-white/85 text-[#091830] shadow-xs scale-[1.01]'
                : 'text-[#334155] hover:text-[#091830] hover:bg-white/45'
            }`}
          >
            <Brain className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'memory' ? 'text-[#7C3AED]' : ''}`} />
            <span>Nhớ</span>
          </button>
        </div>

        {dockedHero && (
          <button
            type="button"
            onClick={() => setVoiceReply((v) => !v)}
            title={voiceReply ? 'Đọc câu trả lời: Bật' : 'Đọc câu trả lời: Tắt'}
            aria-label={voiceReply ? 'Tắt đọc câu trả lời' : 'Bật đọc câu trả lời'}
            className={`sanctuary-btn-spring w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
              voiceReply
                ? 'bg-[#0B1B34]/85 text-white'
                : 'bg-white/40 border border-white/55 text-[#334155] hover:text-[#091830] hover:bg-white/65'
            }`}
          >
            {voiceReply ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>

      {/* Earned Pet-Care Actions Bar (shown only when NOT docked in Sanctuary, since bottom dock already displays it) */}
      {!dockedHero && (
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
      )}

      {activeTab === 'chat' ? (
        <div className="min-h-0 flex-1 flex flex-col gap-2 overflow-hidden">
          {inVocabPractice && currentItem && (
            <div className="shrink-0 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl px-2.5 py-1.5 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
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
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => executeNavOrCare('pronounce-slow')}
                  className="px-2.5 py-0.5 rounded-md bg-white border border-[#BFDBFE] text-[#0369A1] font-semibold hover:bg-[#E0F2FE] transition-colors"
                >
                  Đọc chậm
                </button>
                <button
                  type="button"
                  onClick={() => executeNavOrCare('coach-hint')}
                  className="px-2.5 py-0.5 rounded-md bg-white border border-amber-200 text-amber-700 font-semibold hover:bg-amber-50 transition-colors"
                >
                  Gợi ý
                </button>
              </div>
            </div>
          )}

          {pronounceTarget && (
            <div className="shrink-0 flex items-center justify-between gap-2 rounded-xl bg-rose-50 border border-rose-200 px-2.5 py-1.5 text-[11px] text-rose-700 font-bold">
              <span className="truncate">
                Đang nghe phát âm: &ldquo;{pronounceTarget}&rdquo;
              </span>
              <button
                type="button"
                onClick={() => {
                  speechRecRef.current?.stop();
                  setIsListening(false);
                  setPronounceTarget(null);
                }}
                className="px-2 py-0.5 rounded-md bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 shrink-0"
              >
                Dừng
              </button>
            </div>
          )}

          <div className="shrink-0 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#0369A1]">
                {companion.companionName} dẫn bài
              </p>
              <p className="text-xs font-bold text-[#0F2744] truncate">{guidedNextStep.headline}</p>
            </div>
            <button
              type="button"
              onClick={() => executeNavOrCare(guidedNextStep.action)}
              className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white text-[11px] font-bold hover:brightness-105 whitespace-nowrap shrink-0 transition-all"
            >
              {guidedNextStep.label}
            </button>
          </div>

          {feynmanState && !feynmanState.completed && (
            <div className="shrink-0 rounded-2xl bg-teal-50/90 border border-teal-200 p-2.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-teal-800">
                  Dạy lại cho {companion.companionName}: &ldquo;{feynmanState.target.en}&rdquo;
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const nextTarget = pickFeynmanTarget({ pool: vocabPool });
                      if (nextTarget) {
                        setFeynmanState({ target: nextTarget, attempts: 0, completed: false });
                        onSpeakWord(nextTarget.en);
                      }
                    }}
                    className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-white border border-teal-200 text-teal-700 hover:bg-teal-100"
                  >
                    Đổi từ
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeynmanState(null)}
                    aria-label="Đóng chế độ dạy lại"
                    className="p-0.5 text-teal-700 hover:text-teal-900"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-teal-900 leading-snug">
                Gõ nghĩa tiếng Việt hoặc ví dụ ngắn bằng tiếng Anh vào ô chat bên dưới để giảng cho{' '}
                {companion.companionName} hiểu nhé (+15 XP)!
              </p>
            </div>
          )}

          {roleplayState && !roleplayState.completed && (
            <div className="shrink-0 rounded-2xl bg-indigo-50/90 border border-indigo-200 p-2.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-indigo-800 truncate">
                  {roleplayState.scenario.titleVi} · Lượt {roleplayState.turnIndex + 1}/3
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setRoleplayState(null);
                    setShowRoleplayHint(false);
                  }}
                  aria-label="Đóng hội thoại 3 lượt"
                  className="p-0.5 text-indigo-700 hover:text-indigo-900 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {ROLEPLAY_SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      const next = startRoleplaySession(sc.id);
                      setRoleplayState(next);
                      setShowRoleplayHint(false);
                      onSpeakWord(next.scenario.turns[0].assistantEn);
                    }}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                      roleplayState.scenario.id === sc.id
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-white border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                    }`}
                  >
                    {sc.id === 'airport' ? 'Sân bay' : sc.id === 'museum' ? 'Bảo tàng' : 'Quán ăn'}
                  </button>
                ))}
              </div>
              <p className="text-[11px] font-bold text-indigo-950">
                &ldquo;{roleplayState.scenario.turns[roleplayState.turnIndex]?.assistantEn}&rdquo;
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onSpeakWord(
                      roleplayState.scenario.turns[roleplayState.turnIndex]?.assistantEn || ''
                    )
                  }
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-indigo-200 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100"
                >
                  <Volume2 className="w-3 h-3" />
                  <span>Nghe lại</span>
                </button>
                {speechSupported && (
                  <button
                    type="button"
                    onClick={startRoleplayMicTurn}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                      roleplayMicBusy
                        ? 'bg-rose-500 border-rose-500 text-white'
                        : 'bg-white border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                    }`}
                  >
                    <Mic className="w-3 h-3" />
                    <span>{roleplayMicBusy ? 'Đang nghe...' : 'Nói tiếng Anh'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowRoleplayHint((v) => !v)}
                  className="px-2 py-0.5 rounded-md bg-white border border-indigo-200 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100"
                >
                  {showRoleplayHint ? 'Ẩn gợi ý' : 'Gợi ý câu trả lời'}
                </button>
              </div>
              {showRoleplayHint && (
                <p className="text-[11px] italic text-indigo-800 bg-white/80 border border-indigo-200 rounded-lg px-2 py-1">
                  Mẫu gợi ý: {roleplayState.scenario.turns[roleplayState.turnIndex]?.hintReplyEn}
                </p>
              )}
            </div>
          )}

          <div
            ref={chatScrollRef}
            className={`${
              dockedHero ? 'min-h-[84px] max-h-[155px]' : 'min-h-[160px] flex-1'
            } overflow-y-auto pr-1 space-y-2`}
          >
            {chatMessages.length === 0 && !chatError && (
              <div className="space-y-2.5 rounded-2xl bg-white/75 border border-[#DCE7F5] p-3">
                <p className="text-xs font-medium text-[#1E293B] leading-relaxed">
                  Chào {role === 'teacher' ? 'Cô giáo' : 'cậu'}! Mình là{' '}
                  <span className="font-extrabold text-[#0284C7]">{companion.companionName}</span>.{' '}
                  {guidedNextStep.reasonVi}
                </p>
                <button
                  type="button"
                  onClick={() => executeNavOrCare(guidedNextStep.action)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white text-xs font-bold hover:brightness-105 transition-all"
                >
                  <span>{guidedNextStep.label}</span>
                </button>
                <p className="text-[11px] text-[#64748B]">
                  Hoặc gõ / nói câu hỏi bất kỳ ở ô bên dưới để hỏi riêng mình nhé.
                </p>
              </div>
            )}

            {chatMessages.map((msg) => {
              const isUser = msg.sender === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col atelier-card-enter ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-3 py-2 text-xs leading-relaxed shadow-2xs ${
                      isUser
                        ? 'bg-[#0B1B34]/82 text-white rounded-br-sm'
                        : 'bg-white/65 backdrop-blur-sm border border-white/75 text-[#091830] rounded-bl-sm'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>

                    {isUser && msg.autoMemoryBadge && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('memory')}
                        className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/20 hover:bg-white/30 text-[10px] font-semibold text-sky-100 transition-colors"
                      >
                        <Brain className="w-2.5 h-2.5 shrink-0" />
                        <span>{msg.autoMemoryBadge}</span>
                      </button>
                    )}

                    {!isUser && msg.moodChips && (
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        {MOOD_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handlePickMoodPreset(preset.id)}
                            className={`text-left px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-colors ${
                              learnerMood === preset.id
                                ? 'bg-[#E0F2FE] border-[#0EA5E9] text-[#0369A1]'
                                : 'bg-white border-[#DCE7F5] text-[#0F2744] hover:border-[#0EA5E9] hover:bg-[#F0F9FF]'
                            }`}
                          >
                            <p>{preset.label}</p>
                            <p className="text-[10px] font-medium text-[#64748B]">
                              {preset.shortDesc}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}

                    {!isUser && msg.englishPhrase && (
                      <div className="mt-2 flex items-center justify-between gap-1.5 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl px-2.5 py-1.5">
                        <span className="font-bold text-[#0369A1] text-[11px] min-w-0">
                          {msg.englishPhrase}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onSpeakWord(msg.englishPhrase!);
                              triggerEmoteAction('talk', { durationMs: 1400 });
                            }}
                            aria-label="Nghe cụm tiếng Anh"
                            className="p-1 rounded-lg bg-white border border-[#BFDBFE] text-[#0284C7] hover:bg-[#E0F2FE]"
                          >
                            <Volume2 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => startPronounceCheck(msg.englishPhrase!)}
                            aria-label="Đọc thử cụm tiếng Anh"
                            title="Đọc thử bằng Micro"
                            className="p-1 rounded-lg bg-white border border-[#BFDBFE] text-[#0369A1] hover:bg-[#E0F2FE]"
                          >
                            <Mic className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              bookmarkWordIntoSrs(user?.uid, { en: msg.englishPhrase! });
                              setChatMessages((prev) =>
                                prev.map((m) =>
                                  m.id === msg.id ? { ...m, bookmarkedPhrase: true } : m
                                )
                              );
                              triggerEmoteAction('nod', { sound: 'reward', durationMs: 1600 });
                            }}
                            aria-label="Lưu từ vào lịch ôn SRS"
                            title={msg.bookmarkedPhrase ? 'Đã lưu SRS' : 'Lưu vào lịch ôn SRS'}
                            className={`p-1 rounded-lg border ${
                              msg.bookmarkedPhrase
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                                : 'bg-white border-[#BFDBFE] text-violet-700 hover:bg-violet-50'
                            }`}
                          >
                            {msg.bookmarkedPhrase ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Bookmark className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                    {!isUser && msg.inlineQuiz && (
                      <div className="mt-2 space-y-1">
                        {msg.inlineQuiz.options.map((opt) => {
                          const answered = Boolean(msg.inlineQuiz?.selectedOptionId);
                          const isSelected = msg.inlineQuiz?.selectedOptionId === opt.id;
                          const stateClass = !answered
                            ? 'bg-white border-[#DCE7F5] text-[#0F2744] hover:border-[#0EA5E9] hover:bg-[#F0F9FF]'
                            : opt.isCorrect
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                            : isSelected
                            ? 'bg-rose-50 border-rose-400 text-rose-700'
                            : 'bg-white/60 border-[#E2E8F0] text-[#64748B] opacity-70';
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={answered}
                              onClick={() => handleAnswerInlineChatQuiz(msg.id, opt.id)}
                              className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${stateClass}`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                        {msg.inlineQuiz.selectedOptionId && (
                          <p className="text-[10px] font-bold text-[#0369A1] pt-0.5">
                            {msg.inlineQuiz.options.find(
                              (o) => o.id === msg.inlineQuiz?.selectedOptionId
                            )?.isCorrect
                              ? 'Chính xác! +10 XP'
                              : `Đáp án đúng: ${msg.inlineQuiz.targetVi}`}
                          </p>
                        )}
                      </div>
                    )}

                    {!isUser && msg.suggestedAction && msg.suggestedAction !== 'none' && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            executeNavOrCare(msg.suggestedAction as AssistantNavTarget)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white text-[11px] font-bold hover:brightness-105 transition-all"
                        >
                          <span>
                            {msg.suggestedActionLabel ||
                              NAV_ACTION_DEFAULT_LABEL[
                                msg.suggestedAction as AssistantNavTarget
                              ] ||
                              'Làm theo ngay'}
                          </span>
                          <span>→</span>
                        </button>
                      </div>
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

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendChatMessage(chatInput);
            }}
            className="shrink-0 pt-2 border-t border-[#0F2744]/[0.08] flex items-center gap-1.5"
          >
            {chatMessages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setChatMessages([]);
                  setChatError(null);
                  setFeynmanState(null);
                  setRoleplayState(null);
                  setShowRoleplayHint(false);
                }}
                title="Cuộc trò chuyện mới"
                className="sanctuary-btn-spring w-7 h-7 rounded-full flex items-center justify-center bg-white/45 hover:bg-white/75 text-[#334155] hover:text-[#091830] shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            {speechSupported && (
              <button
                type="button"
                onClick={handleToggleVoiceInput}
                title={isListening ? 'Dừng ghi âm' : 'Nói bằng giọng nói'}
                className={`sanctuary-btn-spring w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                  isListening
                    ? 'bg-rose-500 text-white animate-pulse'
                    : 'bg-white/45 hover:bg-white/75 text-[#334155] hover:text-[#091830]'
                }`}
              >
                {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              </button>
            )}
            <div className="min-w-0 flex-1 flex items-center gap-1 rounded-full bg-white/52 focus-within:bg-white/80 border border-white/65 focus-within:border-[#0284C7] pl-3.5 pr-1 py-1 transition-all duration-200">
              <input
                ref={chatInputRef}
                type="text"
                value={chatInput}
                maxLength={600}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={
                  feynmanState && !feynmanState.completed
                    ? `Giải thích từ "${feynmanState.target.en}" cho ${companion.companionName}...`
                    : roleplayState && !roleplayState.completed
                    ? 'Nhập câu trả lời tiếng Anh của cậu...'
                    : `Nhắn với ${companion.companionName}...`
                }
                disabled={chatLoading}
                className="min-w-0 flex-1 bg-transparent text-xs outline-none text-[#091830] placeholder:text-[#475569] disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                aria-label="Gửi tin nhắn"
                className="sanctuary-btn-spring w-7 h-7 rounded-full flex items-center justify-center bg-[#0B1B34]/85 hover:bg-[#0B1B34] text-white disabled:opacity-35 shrink-0"
              >
                <Send className="w-3 h-3" />
              </button>
            </div>
          </form>
        </div>
      ) : activeTab === 'play' ? (
        <div
          className={`${
            dockedHero ? 'max-h-[210px]' : 'min-h-0 flex-1'
          } overflow-y-auto pr-1 space-y-2.5`}
        >
          {!dockedHero && (
            <div className="flex items-start justify-between gap-2 text-[11px]">
              <span className="font-semibold text-[#64748B] pt-1 shrink-0">Thú cưng:</span>
              <div className="flex flex-wrap items-center justify-end gap-1">
                {(['owl', 'fox', 'dragon', 'bird', 'fish', 'frog'] as CompanionType[]).map((typeKey) => {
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
          )}

          {liveActivity && liveActivity.phase === 'playing' && (
            <div className="bg-gradient-to-br from-[#F0F9FF] via-[#EFF6FF] to-[#FFFDF4] border-2 border-[#7DD3FC] rounded-2xl p-2.5 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#0369A1] truncate">
                  <Sparkles className="w-3.5 h-3.5 text-[#0EA5E9] shrink-0" />
                  <span>Đang cùng chơi: {liveActivity.title}</span>
                </span>
                {liveActivity.progressLabel && (
                  <span className="text-[10px] font-bold text-[#475569] tabular-nums shrink-0">
                    {liveActivity.progressLabel}
                  </span>
                )}
              </div>

              {liveActivity.word && (
                <div className="flex items-center justify-between gap-2 bg-white border border-[#DCE7F5] rounded-xl px-2.5 py-1.5">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#0F2744] truncate">
                      Nghe phát âm từ đang luyện
                    </p>
                    <p className="text-[11px] text-[#5A6577] truncate">
                      Hỗ trợ nghe thường hoặc đọc chậm cùng {companion.companionName}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTriggerLiveAssist('speak-normal')}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-lg transition-all whitespace-nowrap"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>Nghe</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTriggerLiveAssist('speak-slow')}
                      className="px-2 py-1 text-[11px] font-bold text-[#0369A1] bg-[#E0F2FE] border border-[#BAE6FD] hover:bg-[#BAE6FD] rounded-lg transition-colors whitespace-nowrap"
                    >
                      Chậm
                    </button>
                  </div>
                </div>
              )}

              {(liveActivity.assistReady || liveActivity.canHint) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {liveActivity.assistReady && liveActivity.assistLabel && (
                    <button
                      type="button"
                      onClick={() => handleTriggerLiveAssist('powerup')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-105 rounded-xl shadow-2xs transition-all whitespace-nowrap"
                    >
                      <Wand2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{liveActivity.assistLabel}</span>
                    </button>
                  )}
                  {liveActivity.canHint && (
                    <button
                      type="button"
                      onClick={() => handleTriggerLiveAssist('hint')}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-300 hover:bg-amber-100 rounded-xl transition-colors whitespace-nowrap"
                    >
                      <HelpCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>Gợi ý</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {!dockedHero && (
            <div className="bg-white border border-[#DCE7F5] rounded-2xl p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#0F2744]">
                  <Gamepad2 className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>Mở Mini Game trực tiếp cùng {companion.companionName}</span>
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {BUBO_MINIGAME_SHORTCUTS.map((game, idx) => {
                  const Icon = game.icon;
                  return (
                    <button
                      key={game.id}
                      type="button"
                      onClick={() => handleLaunchMinigameFromBubo(game.id)}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left transition-all ${game.accentClass} ${
                        idx === BUBO_MINIGAME_SHORTCUTS.length - 1 ? 'col-span-2' : ''
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold leading-tight truncate">{game.label}</p>
                        <p className="text-[10px] opacity-80 leading-tight truncate">{game.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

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

          {!inVocabPractice && liveActivity?.phase !== 'playing' && liveActivity?.word && (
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

          <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-2.5 space-y-2">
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
                  <p className="font-display text-base font-extrabold text-[#0F2744] mt-0.5">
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
                        className={`w-full text-left px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors ${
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
      ) : (
        <div className={dockedHero ? 'max-h-[210px] overflow-y-auto pr-1' : 'min-h-0 flex-1 overflow-y-auto'}>
          <CompanionMemoryPanel
            uid={user?.uid}
            companionName={companion.companionName}
            user={user}
          />
        </div>
      )}
    </>
  );

  const isDrawerOpenWithoutFloatingPet = stageOwner === 'hero' || minimized;

  const renderDrawerContent = () => (
    <div
      role="dialog"
      aria-label={`Trợ lý 3D và đố từ cùng ${companion.companionName}`}
      className={
        isDrawerOpenWithoutFloatingPet
          ? 'w-[min(390px,calc(100vw-24px))] max-h-[min(580px,calc(100vh-96px))] bg-white/62 backdrop-blur-xl backdrop-saturate-150 border border-white/70 ring-1 ring-[#0F2744]/[0.06] rounded-[24px] shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_22px_52px_-12px_rgba(12,35,64,0.26)] p-4 flex flex-col gap-2.5 overflow-hidden text-[#0F2744] atelier-card-enter'
          : `absolute bottom-2 w-[min(390px,calc(100vw-24px))] max-h-[min(580px,calc(100vh-96px))] bg-white/62 backdrop-blur-xl backdrop-saturate-150 border border-white/70 ring-1 ring-[#0F2744]/[0.06] rounded-[24px] shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_22px_52px_-12px_rgba(12,35,64,0.26)] p-4 flex flex-col gap-2.5 overflow-hidden text-[#0F2744] atelier-card-enter ${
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

      {renderTabPanels(false)}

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
            {proactivePrompt.primary && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => executeNavOrCare(proactivePrompt.primary!.action)}
                  className="px-2.5 py-1 text-[11px] font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-lg transition-all whitespace-nowrap"
                >
                  {proactivePrompt.primary.label}
                </button>
              </div>
            )}
          </div>
        )}

        {!expanded && !(routeView === 'home' && homeTab === 'pet') && (
          <button
            type="button"
            onClick={() => {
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

      {/* Floating Compact Speech Toast / Proactive Prompt / Quick Co-op Assist above 3D Character when Dialog is closed */}
      {!expanded &&
        !isWalkingHome &&
        (floatingLine ||
          proactivePrompt ||
          (liveActivity?.phase === 'playing' &&
            (liveActivity.assistReady || liveActivity.canHint))) && (
          <div
            className={`absolute bottom-[calc(100%+2px)] w-64 bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-2xl px-3.5 py-2.5 text-xs font-medium text-[#0F2744] shadow-md pointer-events-auto atelier-card-enter ${
              isOnRightHalf ? 'right-0' : 'left-0'
            }`}
          >
            {(proactivePrompt || floatingLine) && (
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
                  {proactivePrompt?.englishPhrase && (
                    <button
                      type="button"
                      onClick={() => onSpeakWord(proactivePrompt.englishPhrase!)}
                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold italic text-[#0369A1] hover:underline text-left"
                    >
                      <Volume2 className="w-3 h-3 shrink-0" />
                      <span>{proactivePrompt.englishPhrase}</span>
                    </button>
                  )}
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
            )}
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
            ) : !proactivePrompt &&
              liveActivity?.phase === 'playing' &&
              (liveActivity.assistReady || liveActivity.canHint || liveActivity.word) ? (
              <div
                className={`${
                  floatingLine ? 'mt-2 pt-2 border-t border-[#DCE7F5] ' : ''
                }flex flex-wrap items-center gap-1.5`}
              >
                {liveActivity.assistReady && liveActivity.assistLabel && (
                  <button
                    type="button"
                    onClick={() => handleTriggerLiveAssist('powerup')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-105 rounded-lg transition-all whitespace-nowrap"
                  >
                    <Wand2 className="w-3 h-3 shrink-0" />
                    <span>{liveActivity.assistLabel}</span>
                  </button>
                )}
                {liveActivity.canHint && (
                  <button
                    type="button"
                    onClick={() => handleTriggerLiveAssist('hint')}
                    className="px-2 py-1 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-300 hover:bg-amber-100 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Gợi ý
                  </button>
                )}
                {liveActivity.word && (
                  <button
                    type="button"
                    onClick={() => handleTriggerLiveAssist('speak-slow')}
                    className="px-2 py-1 text-[11px] font-bold text-[#0369A1] bg-[#EFF6FF] border border-[#BFDBFE] hover:bg-[#DBEAFE] rounded-lg transition-colors whitespace-nowrap"
                  >
                    Nghe chậm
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
