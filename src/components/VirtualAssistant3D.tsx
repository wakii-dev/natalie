import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowRight,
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
  Send,
  Smile,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { VocabDeck, VocabItem } from '../data/flyersDecks';
import { Assistant3DEmote } from '../three/companionBuilder';
import { playAssistantChime, speakVietnameseOrMixed } from '../utils/assistantAudio';
import { COMPANION_CATALOG, CompanionGuidance, getCompanionStage } from '../utils/companion';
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

interface ChatMessageEntry {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  englishPhrase?: string;
  emotionLabel?: string;
  navTarget?: AssistantNavTarget;
  navLabel?: string;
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
      roamEnabled: false,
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

function getEmoteBadgeLabel(emote: Assistant3DEmote): string {
  switch (emote) {
    case 'sulky':
      return 'Đang dỗi';
    case 'celebrate':
      return 'Ăn mừng';
    case 'dance':
      return 'Đang nhảy';
    case 'sing':
      return 'Đang hát';
    case 'spin_flip':
      return 'Nhào lộn';
    case 'cheer':
      return 'Cổ vũ';
    case 'nap':
      return 'Đang ngủ gật';
    case 'happy':
      return 'Vui vẻ';
    case 'eat':
      return 'Đang ăn';
    case 'cuddle':
      return 'Được cưng';
    case 'wave':
      return 'Vẫy tay';
    case 'think':
      return 'Suy nghĩ';
    case 'talk':
      return 'Đang nói';
    case 'nod':
      return 'Gật đầu';
    case 'shake_head':
      return 'Lắc đầu';
    case 'walk':
      return 'Đang đi dạo';
    case 'sad':
      return 'Hơi buồn';
    default:
      return 'Sẵn sàng';
  }
}

interface MiniQuizQuestion {
  target: VocabItem;
  options: VocabItem[];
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

  const [chatHistory, setChatHistory] = useState<ChatMessageEntry[]>([]);
  const [draftMessage, setDraftMessage] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [listeningMic, setListeningMic] = useState(false);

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
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<unknown>(null);
  const awardedLiveTaskIdsRef = useRef<Set<string>>(new Set());
  const lastLiveEventSigRef = useRef<string>('');
  const livePrevKindPhaseRef = useRef<string>('');
  const liveStatusRef = useRef({
    happiness,
    satiety,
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
    muted,
    voiceReply,
    expanded,
    minimized,
    stageOwner,
    isWalkingHome,
    onAwardMiniXp,
  };

  const clampToViewport = useCallback((x: number, y: number) => {
    const size = getCharSize();
    const minX = 10;
    const minY = 64;
    const maxX = Math.max(minX, window.innerWidth - size - 12);
    const maxY = Math.max(minY, window.innerHeight - size - 14);
    return {
      x: Math.min(maxX, Math.max(minX, x)),
      y: Math.min(maxY, Math.max(minY, y)),
    };
  }, []);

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
      const detail = (ev as CustomEvent<AssistantOpenDetail>).detail;
      setMinimized(false);
      setExpanded(true);
      setProactivePrompt(null);
      if (detail?.tab === 'play') {
        setActiveTab('play');
      } else {
        setActiveTab('chat');
      }
    };
    window.addEventListener(PET_CARE_SYNC_EVENT, onCareSync);
    window.addEventListener(ASSISTANT_OPEN_EVENT, onOpenPanel);
    return () => {
      window.removeEventListener(PET_CARE_SYNC_EVENT, onCareSync);
      window.removeEventListener(ASSISTANT_OPEN_EVENT, onOpenPanel);
    };
  }, []);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatHistory, expanded, activeTab]);

  useEffect(() => {
    const name = companion.companionName || 'Bubo';
    const welcomeText = isDozing
      ? `${name} mệt lả dưới 20% nên đang ngủ gật nè... Cho mình ăn bánh sao hoặc xoa đầu để đánh thức nha!`
      : isSulky
      ? `Hứ! Cậu bỏ quên ${name} nãy giờ rồi đấy... Cho mình ăn bánh sao hoặc dỗ dành đi thì mình mới hết giận nha!`
      : role === 'teacher'
      ? `Chào Cô Ms.Như! Em là thú cưng 3D ${name} đây ạ. Cô cần em nhảy vui, làm mẫu hay mở mục bài giảng nào không ạ?`
      : `Chào cậu! Mình là ${name}. Mình có thể đưa cậu tới bài tập, ngữ pháp hoặc chơi Mini Game ngay nhé!`;

    const nextWelcome: ChatMessageEntry = {
      id: 'welcome-0',
      sender: 'assistant',
      text: welcomeText,
      emotionLabel: isDozing ? 'Đang ngủ gật' : isSulky ? 'Đang dỗi' : 'Vui vẻ',
      navTarget: role === 'student' ? 'next-quest' : undefined,
      navLabel:
        role === 'student'
          ? user && guidance.actionKind === 'signin'
            ? 'Mở lớp học'
            : guidance.ctaLabel
          : undefined,
    };

    setChatHistory((prev) => {
      if (prev.length === 0) return [nextWelcome];
      let changed = false;
      const updated = prev.map((entry) => {
        if (entry.id !== 'welcome-0') return entry;
        if (
          entry.text === nextWelcome.text &&
          entry.emotionLabel === nextWelcome.emotionLabel &&
          entry.navTarget === nextWelcome.navTarget &&
          entry.navLabel === nextWelcome.navLabel
        ) {
          return entry;
        }
        changed = true;
        return nextWelcome;
      });
      return changed ? updated : prev;
    });
  }, [companion.companionName, guidance.actionKind, guidance.ctaLabel, isDozing, isSulky, role, user]);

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
      setActiveTab('play');
      showFloatingLine(hint);
      setChatHistory((prev) => [
        ...prev.slice(-14),
        {
          id: `need-${Date.now()}`,
          sender: 'assistant',
          text: hint,
          emotionLabel: 'Thách đố',
        },
      ]);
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
    setChatHistory((prev) => [
      ...prev.slice(-14),
      {
        id: `pet-${Date.now()}`,
        sender: 'assistant',
        text: cheerMsg,
        emotionLabel: 'Vui vẻ',
      },
    ]);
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
    setChatHistory((prev) => [
      ...prev.slice(-14),
      {
        id: `feed-${Date.now()}`,
        sender: 'assistant',
        text: msg,
        emotionLabel: 'Đang ăn',
      },
    ]);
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
    setChatHistory((prev) => [
      ...prev.slice(-14),
      {
        id: `sulky-${Date.now()}`,
        sender: 'assistant',
        text: poutMsg,
        emotionLabel: 'Đang dỗi',
      },
    ]);
    triggerEmoteAction('sulky', {
      sound: 'sulky',
      line: poutMsg,
      speakLine: true,
    });
  };

  const startNextMiniQuiz = useCallback(() => {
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

  const handleAnswerMiniQuiz = (chosen: VocabItem) => {
    if (!miniQuestion || miniFeedback) return;
    const isRight = chosen.id === miniQuestion.target.id;
    if (isRight) {
      const nextWins = miniWins + 1;
      setMiniWins(nextWins);
      const earnedDance = nextWins % 2 === 0 ? 1 : 0;
      const updated = grantPetCareRewards({
        treats: 1,
        pats: 1,
        dances: earnedDance,
        happinessDelta: 15,
        satietyDelta: 10,
        caption: earnedDance
          ? '+1 Cho ăn, +1 Xoa đầu, +1 Nhảy!'
          : '+1 Cho ăn, +1 Xoa đầu!',
        source: 'floating',
      });
      setTreats(updated.treats);
      setPats(updated.pats);
      setDances(updated.dances);
      setHappiness(updated.happiness);
      setSatiety(updated.satiety);
      setMiniFeedback({
        correct: true,
        message: `Chính xác! Thưởng +5 XP, +1 Bánh sao, +1 Xoa đầu${
          earnedDance ? ', +1 Vé nhảy' : ''
        }!`,
      });
      onAwardMiniXp?.(5, `pet-mini-${new Date().toISOString().slice(0, 10)}-${nextWins}`);
      triggerEmoteAction(earnedDance ? 'dance' : 'celebrate', {
        jumpSpin: true,
        sound: earnedDance ? 'dance' : 'celebrate',
      });
    } else {
      setMiniFeedback({
        correct: false,
        message: `Suýt đúng rồi! "${miniQuestion.target.en}" nghĩa là "${miniQuestion.target.vi}".`,
      });
      triggerEmoteAction('shake_head', {
        sound: 'think',
        moodDelta: -4,
      });
    }
  };

  const sendMessageToAssistant = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || chatBusy) return;

    const userMsg: ChatMessageEntry = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: trimmed,
    };
    const nextHistory = [...chatHistory.slice(-12), userMsg];
    setChatHistory(nextHistory);
    setDraftMessage('');
    setChatError(null);
    setChatBusy(true);
    setActiveTab('chat');
    setEmote('think');

    const activeWordContext = currentItem
      ? { en: currentItem.en, vi: currentItem.vi, example: currentItem.example }
      : liveActivity?.word
      ? { en: liveActivity.word.en, vi: liveActivity.word.vi, example: liveActivity.word.example }
      : null;

    const payloadBody = JSON.stringify({
      message: trimmed,
      history: nextHistory.slice(-6).map((m) => ({
        sender: m.sender,
        text: m.text,
      })),
      context: {
        companionName: companion.companionName,
        companionType: companion.companionType,
        level: stageInfo.stage.level,
        xp: companion.xp,
        streak: companion.streak,
        happiness,
        currentMood: isDozing ? 'nap' : isSulky ? 'sulky' : 'normal',
        role,
        screen: liveActivity
          ? `${liveActivity.title}${liveActivity.progressLabel ? ` (${liveActivity.progressLabel})` : ''}`
          : routeView === 'home'
          ? 'Trang chủ'
          : `${routeView} (${mode})`,
        deckTitle: activeDeck?.title || liveActivity?.title,
        currentWord: activeWordContext,
      },
    });

    try {
      let res: Response | null = null;
      let fetchErr: unknown = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          res = await fetch('/api/assistant/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payloadBody,
          });
          if ((res.status === 502 || res.status === 504) && attempt === 0) {
            await new Promise((r) => setTimeout(r, 500));
            continue;
          }
          break;
        } catch (err) {
          fetchErr = err;
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 500));
            continue;
          }
          throw err;
        }
      }

      if (!res) {
        throw fetchErr || new Error('No response');
      }

      const rawResponseText = await res.text();
      let data: {
        replyVi?: string;
        englishPhrase?: string;
        emotion?: Assistant3DEmote;
        action?: Assistant3DEmote;
        moodDelta?: number;
        suggestedAction?: AssistantNavTarget | 'none';
        suggestedActionLabel?: string;
        code?: string;
        error?: string;
      } = {};

      if (rawResponseText) {
        try {
          data = JSON.parse(rawResponseText) as typeof data;
        } catch {
          data = {};
        }
      }

      if (!res.ok || !data.replyVi) {
        setChatError(
          data.error ||
            (res.status === 404
              ? 'Không tìm thấy dịch vụ trò chuyện (/api/assistant/chat).'
              : `Máy chủ hội thoại đang phản hồi lỗi (${res.status}). Vui lòng thử lại sau ít giây.`)
        );
        setEmote(isSulky ? 'sulky' : 'sad');
        return;
      }

      const targetEmote = data.action || data.emotion || 'talk';
      const delta = typeof data.moodDelta === 'number' ? data.moodDelta : 6;
      const shouldJump =
        targetEmote === 'celebrate' || targetEmote === 'dance' || targetEmote === 'happy';
      const validNavTarget =
        data.suggestedAction && data.suggestedAction !== 'none'
          ? data.suggestedAction
          : undefined;

      setChatHistory((prev) => [
        ...prev.slice(-14),
        {
          id: `a-${Date.now()}`,
          sender: 'assistant',
          text: data.replyVi!,
          englishPhrase: data.englishPhrase || undefined,
          emotionLabel: getEmoteBadgeLabel(targetEmote),
          navTarget: validNavTarget,
          navLabel: validNavTarget ? data.suggestedActionLabel || 'Mở ngay →' : undefined,
        },
      ]);

      const soundMap: Partial<
        Record<
          Assistant3DEmote,
          'greet' | 'happy' | 'celebrate' | 'dance' | 'sulky' | 'think' | 'talk'
        >
      > = {
        celebrate: 'celebrate',
        dance: 'dance',
        happy: 'happy',
        wave: 'greet',
        sulky: 'sulky',
        think: 'think',
        talk: 'talk',
      };

      triggerEmoteAction(targetEmote, {
        jumpSpin: shouldJump,
        sound: soundMap[targetEmote] || 'talk',
        durationMs: targetEmote === 'sulky' ? 6000 : 3800,
        moodDelta: delta,
      });

      if (voiceReply && !muted) {
        setEmote('talk');
        speakVietnameseOrMixed(data.replyVi, {
          muted: false,
          onEnd: () => {
            setEmote(targetEmote === 'sulky' ? 'sulky' : 'idle');
          },
        });
      } else if (data.englishPhrase && !muted) {
        onSpeakWord(data.englishPhrase);
      }
    } catch {
      setChatError(
        'Không kết nối được tới máy chủ hội thoại lúc này. Vui lòng tải lại trang hoặc thử lại sau ít giây.'
      );
      setEmote('sad');
    } finally {
      setChatBusy(false);
    }
  };

  const handleToggleVoiceMic = () => {
    const SpeechRec =
      typeof window !== 'undefined'
        ? (
            window as unknown as {
              SpeechRecognition?: new () => {
                lang: string;
                interimResults: boolean;
                maxAlternatives: number;
                start: () => void;
                stop: () => void;
                onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
                onerror: (() => void) | null;
                onend: (() => void) | null;
              };
              webkitSpeechRecognition?: new () => {
                lang: string;
                interimResults: boolean;
                maxAlternatives: number;
                start: () => void;
                stop: () => void;
                onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
                onerror: (() => void) | null;
                onend: (() => void) | null;
              };
            }
          ).SpeechRecognition ||
          (
            window as unknown as {
              webkitSpeechRecognition?: new () => {
                lang: string;
                interimResults: boolean;
                maxAlternatives: number;
                start: () => void;
                stop: () => void;
                onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
                onerror: (() => void) | null;
                onend: (() => void) | null;
              };
            }
          ).webkitSpeechRecognition
        : undefined;

    if (!SpeechRec) {
      setChatError('Trình duyệt chưa hỗ trợ micro nhận giọng nói. Cậu hãy gõ tin nhắn nhé!');
      return;
    }

    if (listeningMic && recognitionRef.current) {
      (recognitionRef.current as { stop: () => void }).stop();
      setListeningMic(false);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'vi-VN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      recognitionRef.current = rec;
      setListeningMic(true);
      setChatError(null);
      setEmote('nod');

      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        setListeningMic(false);
        if (transcript) {
          void sendMessageToAssistant(transcript);
        }
      };
      rec.onerror = () => {
        setListeningMic(false);
        setEmote('idle');
      };
      rec.onend = () => {
        setListeningMic(false);
      };
      rec.start();
    } catch {
      setListeningMic(false);
    }
  };

  const quickPrompts = useMemo(() => {
    if (isSulky) {
      return [
        'Xin lỗi đừng giận nữa mà!',
        'Khen bạn ngoan nè, cười lên đi!',
        'Cùng học 1 từ vui nhé',
      ];
    }
    const targetWord = currentItem || liveActivity?.word;
    if (targetWord) {
      return [
        `Giải thích từ "${targetWord.en}" cho mình`,
        `Đặt 1 câu với "${targetWord.en}"`,
        'Bày mình mẹo nhớ từ này',
      ];
    }
    if (liveActivity) {
      return [
        `Đang chơi "${liveActivity.title}", bày mình mẹo hay đi!`,
        'Cổ vũ mình thắng ván này nhé!',
        'Đố vui 1 từ Cambridge Flyers',
      ];
    }
    return [
      'Chào bạn! Hôm nay học gì thế?',
      'Nhảy một điệu cổ vũ đi!',
      'Đố vui 1 từ Cambridge Flyers',
    ];
  }, [isSulky, currentItem, liveActivity]);

  const charSize = getCharSize();
  const isOnRightHalf =
    typeof window === 'undefined' ? true : position.x + charSize / 2 > window.innerWidth / 2;
  const moodStatus = describeMoodState(happiness, satiety, isSulky);

  const inVocabPractice =
    Boolean(activeDeck && currentItem) &&
    (mode === 'typing' || mode === 'dictation' || mode === 'choice' || mode === 'flashcards');

  const executeNavOrCare = useCallback(
    (action: AssistantNavTarget | 'feed' | 'soothe' | 'speak-word' | 'hint-word') => {
      setProactivePrompt(null);
      if (action === 'feed') {
        handleFeedTreat();
        return;
      }
      if (action === 'soothe') {
        handleSootheOrPet();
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
          setExpanded(true);
          setActiveTab('chat');
          triggerEmoteAction('think', { sound: 'think', durationMs: 2000 });
        }
        return;
      }
      if (action === 'pet-play') {
        setMinimized(false);
        setExpanded(true);
        setActiveTab('play');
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentItem, onNavigateAction, onSpeakWord, onTriggerGuidanceAction]
  );

  // Proactive communication & interactive suggestion engine
  const proactiveCountRef = useRef(0);
  const lastWordIdRef = useRef<string | null>(null);
  const proactiveCooldownRef = useRef<number>(0);

  const launchProactiveSuggestion = useCallback(
    (reason: 'idle' | 'word-pause' | 'scroll') => {
      if (minimized || expanded || chatBusy || document.hidden) return;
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
      chatBusy,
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

  // Dismiss stale proactive prompt when switching tabs/routes or auth state; only run periodic check-ins on Pet tab
  useEffect(() => {
    setProactivePrompt(null);
    if (routeView !== 'home' || homeTab !== 'pet') {
      return;
    }
    const interval = window.setInterval(() => {
      launchProactiveSuggestion('idle');
    }, 32000);
    return () => {
      window.clearInterval(interval);
    };
  }, [routeView, homeTab, user?.uid, launchProactiveSuggestion]);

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

  const isDrawerOpenWithoutFloatingPet = stageOwner === 'hero' || minimized;

  const renderDrawerContent = () => (
    <div
      role="dialog"
      aria-label={`Chăm sóc và trò chuyện cùng ${companion.companionName}`}
      className={
        isDrawerOpenWithoutFloatingPet
          ? 'w-[min(370px,calc(100vw-24px))] bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl shadow-xl p-4 flex flex-col gap-3 text-[#0F2744]'
          : `absolute bottom-2 w-[min(370px,calc(100vw-24px))] bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl shadow-xl p-4 flex flex-col gap-3 text-[#0F2744] ${
              isOnRightHalf ? 'right-[calc(100%+10px)]' : 'left-[calc(100%+10px)]'
            } max-sm:fixed max-sm:bottom-32 max-sm:right-3 max-sm:left-3 max-sm:w-auto`
      }
    >
      {/* Header + Pet Care Meters (Happiness & Satiety) */}
      <div className="pb-2.5 border-b border-[#DCE7F5] space-y-2">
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
              Chat · SFX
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

      {/* Earned Pet-Care Actions Bar */}
      <div className="flex flex-wrap items-center gap-1.5">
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

          {/* Mode Tabs: Trò chuyện vs Chơi đố từ cùng thú cưng */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE]">
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                activeTab === 'chat'
                  ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                  : 'text-[#334155] hover:text-[#0369A1] hover:bg-white/75'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Trò chuyện</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('play');
                if (!miniQuestion) startNextMiniQuiz();
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                activeTab === 'play'
                  ? 'bg-gradient-to-r from-[#10B981] to-[#059669] text-white shadow-xs'
                  : 'text-[#334155] hover:text-[#059669] hover:bg-white/75'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Chơi đố từ (+XP)</span>
            </button>
          </div>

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

          {activeTab === 'play' ? (
            <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-3 space-y-2.5">
              {miniQuestion ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#059669]">
                      Thắng {miniWins} lượt cùng {companion.companionName}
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

                  {miniFeedback && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <p
                        className={`text-[11px] font-semibold leading-snug ${
                          miniFeedback.correct ? 'text-[#059669]' : 'text-amber-700'
                        }`}
                      >
                        {miniFeedback.message}
                      </p>
                      <button
                        type="button"
                        onClick={startNextMiniQuiz}
                        className="px-2.5 py-1.5 text-[11px] font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-lg whitespace-nowrap shrink-0"
                      >
                        Câu tiếp
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs text-[#5A6577]">
                  Chưa có đủ từ vựng trong lớp của bạn để tạo câu đố nhanh.
                </p>
              )}
            </div>
          ) : (
            <>
              {/* Context-Aware Quick Study Helper (Word Hint / Guidance CTA) */}
              {inVocabPractice && currentItem ? (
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
              ) : liveActivity ? (
                <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-2.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-[#0F2744] truncate">
                      {liveActivity.title}
                    </span>
                    {liveActivity.progressLabel && (
                      <span className="font-bold text-[#0284C7] tabular-nums shrink-0">
                        {liveActivity.progressLabel}
                      </span>
                    )}
                  </div>
                  {liveActivity.word ? (
                    <div className="flex items-center justify-between gap-2 bg-white border border-[#DCE7F5] rounded-xl px-2.5 py-1.5">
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
                  ) : (
                    <button
                      type="button"
                      disabled={chatBusy}
                      onClick={() =>
                        void sendMessageToAssistant(
                          `Mình đang chơi/làm "${liveActivity.title}" (${
                            liveActivity.progressLabel || 'đang thực hành'
                          }), nhận xét hoặc gợi ý nhanh giúp mình nhé!`
                        )
                      }
                      className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-[#0369A1] bg-white border border-[#BFDBFE] hover:border-[#0EA5E9] rounded-lg transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      <span>Hỏi {companion.companionName} mẹo chơi ngay</span>
                    </button>
                  )}
                </div>
              ) : (
                routeView === 'home' && (
                  <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0F2744] truncate">
                        {guidance.headline}
                      </span>
                      <button
                        type="button"
                        onClick={() => executeNavOrCare('next-quest')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-lg transition-all whitespace-nowrap shrink-0"
                      >
                        <span>Đi học</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => executeNavOrCare('classroom')}
                        className="px-2 py-1 text-[10px] font-bold bg-white border border-[#DCE7F5] hover:border-[#0EA5E9] rounded-lg text-[#0F2744] whitespace-nowrap"
                      >
                        Lớp học
                      </button>
                      <button
                        type="button"
                        onClick={() => executeNavOrCare('grammar')}
                        className="px-2 py-1 text-[10px] font-bold bg-white border border-[#DCE7F5] hover:border-emerald-400 rounded-lg text-emerald-700 whitespace-nowrap"
                      >
                        Ngữ pháp
                      </button>
                      <button
                        type="button"
                        onClick={() => executeNavOrCare('minigame')}
                        className="px-2 py-1 text-[10px] font-bold bg-white border border-[#DCE7F5] hover:border-amber-400 rounded-lg text-amber-700 whitespace-nowrap"
                      >
                        Mini Game
                      </button>
                      <button
                        type="button"
                        onClick={() => executeNavOrCare('part1')}
                        className="px-2 py-1 text-[10px] font-bold bg-white border border-[#DCE7F5] hover:border-violet-400 rounded-lg text-violet-700 whitespace-nowrap"
                      >
                        Part 1
                      </button>
                    </div>
                  </div>
                )
              )}

              {/* Conversation History */}
              <div
                ref={chatScrollRef}
                className="max-h-40 overflow-y-auto space-y-2 pr-1 text-xs leading-relaxed"
              >
                {chatHistory.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.sender === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-3 py-2 ${
                        msg.sender === 'user'
                          ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white'
                          : 'bg-[#F8FBFF] text-[#0F2744] border border-[#DCE7F5]'
                      }`}
                    >
                      {msg.emotionLabel && msg.sender === 'assistant' && (
                        <span className="block text-[10px] font-bold text-amber-600 mb-0.5">
                          {companion.companionName} · {msg.emotionLabel}
                        </span>
                      )}
                      <p>{msg.text}</p>
                      {(msg.englishPhrase || msg.navTarget) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {msg.englishPhrase && (
                            <button
                              type="button"
                              onClick={() => onSpeakWord(msg.englishPhrase!)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-[#BFDBFE] text-[11px] font-bold text-[#0369A1] hover:bg-[#E0F2FE]"
                            >
                              <Volume2 className="w-3 h-3 shrink-0" />
                              <span>{msg.englishPhrase}</span>
                            </button>
                          )}
                          {msg.navTarget && (
                            <button
                              type="button"
                              onClick={() => executeNavOrCare(msg.navTarget!)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 text-white text-[11px] font-bold transition-all whitespace-nowrap"
                            >
                              <span>{msg.navLabel || 'Đi tới bài tập'}</span>
                              <ArrowRight className="w-3 h-3 shrink-0" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {chatBusy && (
                  <p className="text-[11px] text-[#64748B] italic px-1">
                    {companion.companionName} đang suy nghĩ câu trả lời...
                  </p>
                )}
              </div>

              {chatError && (
                <p className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5">
                  {chatError}
                </p>
              )}

              {/* Quick Conversation Prompts */}
              <div className="flex flex-wrap gap-1.5">
                {quickPrompts.map((promptText) => (
                  <button
                    key={promptText}
                    type="button"
                    disabled={chatBusy}
                    onClick={() => void sendMessageToAssistant(promptText)}
                    className="px-2.5 py-1 text-[11px] font-medium bg-white border border-[#DCE7F5] hover:border-[#7DD3FC] hover:text-[#0369A1] rounded-lg transition-colors text-left"
                  >
                    {promptText}
                  </button>
                ))}
              </div>

              {/* Chat Input + Voice Mic */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessageToAssistant(draftMessage);
                }}
                className="flex items-center gap-1.5 pt-1"
              >
                <button
                  type="button"
                  onClick={handleToggleVoiceMic}
                  title={listeningMic ? 'Đang nghe giọng nói...' : 'Nói chuyện bằng micro'}
                  className={`p-2 rounded-xl border transition-colors shrink-0 ${
                    listeningMic
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#0369A1] hover:bg-[#DBEAFE]'
                  }`}
                >
                  {listeningMic ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <input
                  type="text"
                  value={draftMessage}
                  onChange={(e) => setDraftMessage(e.target.value)}
                  maxLength={400}
                  placeholder={
                    listeningMic
                      ? 'Đang nghe cậu nói...'
                      : `Nhắn cho ${companion.companionName}...`
                  }
                  className="flex-1 min-w-0 px-3 py-2 text-xs bg-white border border-[#BFDBFE] rounded-xl focus:border-[#0EA5E9] focus:ring-2 focus:ring-[#0EA5E9]/20 outline-none"
                />
                <button
                  type="submit"
                  disabled={chatBusy || !draftMessage.trim()}
                  title="Gửi tin nhắn"
                  className="p-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 text-white transition-all disabled:opacity-50 shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}

          {routeView !== 'home' && !user && (
            <button
              type="button"
              onClick={onGoHome}
              className="text-[11px] font-bold text-[#0284C7] hover:underline self-start"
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
            title={`Mở ${companion.companionName}`}
          >
            {isSulky ? (
              <Smile className="w-4 h-4 shrink-0" />
            ) : (
              <MessageCircle className="w-4 h-4 text-[#0284C7] shrink-0" />
            )}
            <span className="text-xs font-bold">
              {isSulky ? `${companion.companionName} đang dỗi` : `Hỏi ${companion.companionName}`}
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
        title={`Kéo để di chuyển · Nhấn để trò chuyện & chơi cùng ${companion.companionName}`}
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
            <span>{isSulky ? 'Đang dỗi...' : 'Chăm & Hỏi'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
