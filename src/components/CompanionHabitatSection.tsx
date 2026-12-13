import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Brain,
  Camera,
  ChevronDown,
  ChevronUp,
  Cookie,
  Frown,
  Gamepad2,
  Heart,
  Keyboard,
  Layers,
  LogOut,
  MessageCircle,
  Music,
  Pencil,
  Plus,
  Puzzle,
  ShieldAlert,
  Sparkles,
  Swords,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { DEFAULT_DECKS, VocabItem } from '../data/flyersDecks';
import {
  COMPANION_CATALOG,
  CompanionGuidance,
  getCompanionStage,
  getLocalDateKey,
  recordVocabSignal,
} from '../utils/companion';
import type { CompanionBriefing } from '../utils/companionBriefing';
import type { CompanionRingStats } from '../utils/companionRing';
import {
  pickSrsWeightedChallengeTarget,
  recordSrsReview,
} from '../utils/vocabSrs';
import { CloudCompanionState, CompanionType, UserRole } from '../utils/firestoreSync';
import { Assistant3DEmote } from '../three/companionBuilder';
import {
  SanctuaryCameraPreset,
  SanctuaryPortalId,
  SanctuarySkyMood,
} from '../three/homeSanctuaryScene';
import { playAssistantChime } from '../utils/assistantAudio';
import { speakEnglish } from '../utils/speech';
import {
  ASSISTANT_OPEN_EVENT,
  HERO_ASSISTANT_SLOT_EVENT,
  HERO_ASSISTANT_SLOT_ID,
  HERO_SLOT_ID,
  HomeWorkspaceTab,
  PET_CARE_SYNC_EVENT,
  PET_DOZE_THRESHOLD,
  PET_LEVEL_UP_EVENT,
  PET_SHORTCUT_COMMAND_EVENT,
  PET_STAGE_OWNER_EVENT,
  PetLevelUpDetail,
  PetShortcutCommand,
  PetStageOwner,
  PetStatusSnapshot,
  SelectedMinigameId,
  getPetStageOwner,
  grantPetCareRewards,
  launchMinigame,
  openAssistantPanel,
  readPetStatus,
  setPetStageOwner,
  stepPetInactivityDecay,
  writePetStatus,
} from '../utils/petBridge';
import { StudySanctuary3DCanvas } from './StudySanctuary3DCanvas';
import { CompanionMascot } from './CompanionMascot';
import { StatusRing } from './StatusRing';

interface HabitatAccountUser {
  uid?: string;
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
}

interface CompanionHabitatSectionProps {
  uid?: string;
  accountUser?: HabitatAccountUser | null;
  authReady?: boolean;
  companion: CloudCompanionState;
  briefing: CompanionBriefing;
  ringStats: CompanionRingStats;
  guidance: CompanionGuidance;
  activeClassName?: string;
  authLoading?: boolean;
  vocabPool?: VocabItem[];
  role: UserRole;
  syncing: boolean;
  sceneObscured?: boolean;
  onUpdateCompanionProfile: (type: CompanionType, name: string) => void;
  onAwardChallengeXp?: (xpAmount: number, taskId: string) => void;
  onPrimaryGuidanceAction: () => void;
  onSwitchTab: (tab: HomeWorkspaceTab) => void;
  onOpenAdmin: () => void;
  onSignIn?: () => void;
  onSignOut?: () => void;
}

type CareRewardKind = 'feed' | 'pet' | 'dance';
type ChallengeActionTarget = CareRewardKind | 'random';

const CARE_ACTIONS: CareRewardKind[] = ['feed', 'pet', 'dance'];
function pickRandomCareAction(): CareRewardKind {
  return CARE_ACTIONS[Math.floor(Math.random() * CARE_ACTIONS.length)];
}

type HabitatStateFx =
  | 'idle'
  | 'feed'
  | 'pet'
  | 'dance'
  | 'wave'
  | 'nap'
  | 'sulky';

interface QuickChallengeState {
  forAction: ChallengeActionTarget;
  target: VocabItem;
  isSrsDue?: boolean;
  options: VocabItem[];
  feedback: {
    correct: boolean;
    chosenId: string;
    message: string;
  } | null;
}

const MINIGAME_DOCK_ITEMS: Array<{
  id: SelectedMinigameId;
  label: string;
  icon: typeof Layers;
  iconClass: string;
}> = [
  {
    id: 'memory',
    label: 'Lật Thẻ',
    icon: Layers,
    iconClass: 'text-[#0284C7]',
  },
  {
    id: 'boss',
    label: 'Đấu Boss',
    icon: Swords,
    iconClass: 'text-rose-600',
  },
  {
    id: 'blitz',
    label: 'Đua 60s',
    icon: Zap,
    iconClass: 'text-amber-600',
  },
  {
    id: 'rain',
    label: 'Mưa Từ',
    icon: ShieldAlert,
    iconClass: 'text-emerald-600',
  },
  {
    id: 'scramble',
    label: 'Xếp Chữ',
    icon: Puzzle,
    iconClass: 'text-violet-600',
  },
];

function buildQuickChallenge(
  pool: VocabItem[],
  forAction: ChallengeActionTarget,
  uid?: string
): QuickChallengeState | null {
  const dedupedByEn = new Map<string, VocabItem>();
  for (const item of pool) {
    const enKey = item.en.trim().toLowerCase();
    const viKey = item.vi.trim().toLowerCase();
    if (!enKey || !viKey) continue;
    if (!dedupedByEn.has(enKey)) {
      dedupedByEn.set(enKey, item);
    }
  }
  const valid = Array.from(dedupedByEn.values());
  if (valid.length < 3) return null;

  const picked = pickSrsWeightedChallengeTarget(uid, valid);
  const target = picked?.item || valid[Math.floor(Math.random() * valid.length)];
  const targetVi = target.vi.trim().toLowerCase();
  const seenVi = new Set<string>([targetVi]);
  const distractors: VocabItem[] = [];
  const shuffled = [...valid].sort(() => Math.random() - 0.5);
  for (const candidate of shuffled) {
    const vi = candidate.vi.trim().toLowerCase();
    if (candidate.id === target.id || seenVi.has(vi)) continue;
    seenVi.add(vi);
    distractors.push(candidate);
    if (distractors.length >= 2) break;
  }
  if (distractors.length < 2) return null;

  return {
    forAction,
    target,
    isSrsDue: Boolean(picked?.isSrsDue),
    options: [target, ...distractors].sort(() => Math.random() - 0.5),
    feedback: null,
  };
}

const CHALLENGE_ACTION_LABEL: Record<ChallengeActionTarget, string> = {
  random: 'Ngẫu nhiên +1 lượt hành động',
  feed: '+1 Cho ăn bánh sao',
  pet: '+1 Xoa đầu vui vẻ',
  dance: '+1 Nhảy ăn mừng',
};

export function CompanionHabitatSection({
  uid,
  accountUser = null,
  authReady = true,
  companion,
  briefing,
  ringStats,
  guidance,
  activeClassName,
  authLoading = false,
  vocabPool,
  role,
  syncing,
  sceneObscured = false,
  onUpdateCompanionProfile,
  onAwardChallengeXp,
  onPrimaryGuidanceAction,
  onSwitchTab,
  onOpenAdmin,
  onSignIn,
  onSignOut,
}: CompanionHabitatSectionProps) {
  const initialPet = useMemo(() => readPetStatus(), []);
  const [editingBuddy, setEditingBuddy] = useState(false);
  const [draftBuddyType, setDraftBuddyType] = useState<CompanionType>(companion.companionType);
  const [draftBuddyName, setDraftBuddyName] = useState<string>(companion.companionName);
  const [happiness, setHappiness] = useState<number>(initialPet.happiness);
  const [satiety, setSatiety] = useState<number>(initialPet.satiety);
  const [treats, setTreats] = useState<number>(initialPet.treats);
  const [pats, setPats] = useState<number>(initialPet.pats);
  const [dances, setDances] = useState<number>(initialPet.dances);
  const [stageOwner, setStageOwnerState] = useState<PetStageOwner>(() => getPetStageOwner());
  const [quickChallenge, setQuickChallenge] = useState<QuickChallengeState | null>(null);
  const [burstBadge, setBurstBadge] = useState<{ nonce: number; text: string } | null>(null);
  const [petCaption, setPetCaption] = useState<string | null>(null);
  const [cameraPreset, setCameraPreset] = useState<SanctuaryCameraPreset>('overview');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [assistantCardOpen, setAssistantCardOpen] = useState(true);

  const initialIsDozing =
    initialPet.happiness < PET_DOZE_THRESHOLD || initialPet.satiety < PET_DOZE_THRESHOLD;
  const [heroEmote, setHeroEmote] = useState<Assistant3DEmote>(() =>
    initialIsDozing ? 'nap' : initialPet.happiness < 35 ? 'sulky' : 'wave'
  );
  const [activeStateFx, setActiveStateFx] = useState<HabitatStateFx>(() =>
    initialIsDozing ? 'nap' : initialPet.happiness < 35 ? 'sulky' : 'idle'
  );
  const [heroFacingYaw, setHeroFacingYaw] = useState(-0.1);
  const [heroReactionNonce, setHeroReactionNonce] = useState(0);
  const [showShortcutsHint, setShowShortcutsHint] = useState(false);
  const heroEmoteResetRef = useRef<number | null>(null);
  const challengeNextTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (heroEmoteResetRef.current) window.clearTimeout(heroEmoteResetRef.current);
      if (challengeNextTimerRef.current) window.clearTimeout(challengeNextTimerRef.current);
    };
  }, []);

  const companionStage = useMemo(() => getCompanionStage(companion.xp), [companion.xp]);
  const companionMeta = COMPANION_CATALOG[companion.companionType];
  const isDozing = happiness < PET_DOZE_THRESHOLD || satiety < PET_DOZE_THRESHOLD;
  const isSulky = !isDozing && happiness < 35;

  const skyMood: SanctuarySkyMood = useMemo(() => {
    if (activeStateFx === 'nap' || isDozing) return 'nap';
    if (activeStateFx === 'sulky' || isSulky) return 'sulky';
    if (activeStateFx === 'dance' || heroEmote === 'celebrate') return 'celebrate';
    return 'day';
  }, [activeStateFx, heroEmote, isDozing, isSulky]);

  const effectiveChallengePool = useMemo(() => {
    const classPool = (vocabPool || []).filter((item) => item.en.trim() && item.vi.trim());
    const uniqueClassVi = new Set(classPool.map((item) => item.vi.trim().toLowerCase()));
    if (classPool.length >= 3 && uniqueClassVi.size >= 3) {
      return classPool;
    }
    const builtInPool = DEFAULT_DECKS.flatMap((d) => d.items).filter(
      (item) => item.en.trim() && item.vi.trim()
    );
    return classPool.length > 0 ? [...classPool, ...builtInPool] : builtInPool;
  }, [vocabPool]);

  const resolveRestAppearance = useCallback(
    (h: number, s: number): { emote: Assistant3DEmote; fx: HabitatStateFx } => {
      if (h < PET_DOZE_THRESHOLD || s < PET_DOZE_THRESHOLD) {
        return { emote: 'nap', fx: 'nap' };
      }
      if (h < 35) {
        return { emote: 'sulky', fx: 'sulky' };
      }
      return { emote: 'idle', fx: 'idle' };
    },
    []
  );

  useEffect(() => {
    const onOwnerChange = (ev: Event) => {
      const detail = (ev as CustomEvent<{ owner: PetStageOwner }>).detail;
      if (detail?.owner) {
        setStageOwnerState(detail.owner);
      }
    };
    const onAssistantOpen = () => {
      setAssistantCardOpen(true);
    };
    window.addEventListener(PET_STAGE_OWNER_EVENT, onOwnerChange);
    window.addEventListener(ASSISTANT_OPEN_EVENT, onAssistantOpen);
    return () => {
      window.removeEventListener(PET_STAGE_OWNER_EVENT, onOwnerChange);
      window.removeEventListener(ASSISTANT_OPEN_EVENT, onAssistantOpen);
      if (getPetStageOwner() === 'hero') {
        setPetStageOwner('floating');
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(HERO_ASSISTANT_SLOT_EVENT));
    }
  }, [assistantCardOpen]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const updated = stepPetInactivityDecay();
      if (updated) {
        setHappiness(updated.happiness);
        setSatiety(updated.satiety);
        if (updated.happiness < PET_DOZE_THRESHOLD || updated.satiety < PET_DOZE_THRESHOLD) {
          setHeroEmote('nap');
          setActiveStateFx('nap');
          setPetCaption(
            `${companion.companionName} tụt dưới 20% và đang ngủ gật rồi! Cho ăn hoặc xoa đầu để đánh thức nha.`
          );
        }
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [companion.companionName]);

  useEffect(() => {
    const onCareSync = (ev: Event) => {
      const detail = (ev as CustomEvent<PetStatusSnapshot>).detail;
      if (!detail || detail.source === 'hero') return;
      setHappiness(detail.happiness);
      setSatiety(detail.satiety);
      setTreats(detail.treats);
      setPats(detail.pats);
      setDances(detail.dances);
      if (detail.caption) {
        setPetCaption(detail.caption);
      }
      const nextDozing =
        detail.happiness < PET_DOZE_THRESHOLD || detail.satiety < PET_DOZE_THRESHOLD;
      if (detail.lastAction === 'decay') {
        if (nextDozing) {
          setHeroEmote('nap');
          setActiveStateFx('nap');
        }
      } else if (detail.lastAction === 'chat') {
        const chatEmote = detail.emote || (nextDozing ? 'nap' : 'talk');
        setHeroEmote(chatEmote);
        setActiveStateFx(
          chatEmote === 'dance'
            ? 'dance'
            : chatEmote === 'sulky'
            ? 'sulky'
            : chatEmote === 'wave'
            ? 'wave'
            : nextDozing
            ? 'nap'
            : 'idle'
        );
        if (detail.jumpSpin) {
          setHeroReactionNonce((n) => n + 1);
        }
        if (heroEmoteResetRef.current) window.clearTimeout(heroEmoteResetRef.current);
        if (chatEmote !== 'sulky' && chatEmote !== 'nap') {
          heroEmoteResetRef.current = window.setTimeout(() => {
            const latest = readPetStatus();
            const rest = resolveRestAppearance(latest.happiness, latest.satiety);
            setHeroEmote(rest.emote);
            setActiveStateFx(rest.fx);
          }, 3200);
        }
      } else if (nextDozing) {
        setHeroEmote('nap');
        setActiveStateFx('nap');
      } else if (detail.lastAction === 'tease' || detail.happiness < 35) {
        setHeroEmote('sulky');
        setActiveStateFx('sulky');
      } else if (detail.lastAction === 'feed') {
        setHeroEmote('eat');
        setActiveStateFx('feed');
      } else if (detail.lastAction === 'pet') {
        setHeroEmote('cuddle');
        setActiveStateFx('pet');
      } else if (detail.lastAction === 'reward') {
        setHeroEmote('celebrate');
        setActiveStateFx('idle');
        setHeroReactionNonce((n) => n + 1);
      } else if (detail.lastAction === 'dance') {
        setHeroEmote('dance');
        setActiveStateFx('dance');
        setHeroReactionNonce((n) => n + 1);
      }
    };
    const onLevelUp = (ev: Event) => {
      const detail = (ev as CustomEvent<PetLevelUpDetail>).detail;
      if (!detail) return;
      if (heroEmoteResetRef.current) window.clearTimeout(heroEmoteResetRef.current);
      setHeroEmote('celebrate');
      setActiveStateFx('dance');
      setHeroReactionNonce((n) => n + 1);
      setBurstBadge({ nonce: Date.now(), text: `🎉 Cấp ${detail.level}!` });
      setPetCaption(
        `Tuyệt vời! ${detail.companionName || companion.companionName} vừa thăng lên Cấp ${detail.level}!`
      );
      heroEmoteResetRef.current = window.setTimeout(() => {
        const latest = readPetStatus();
        const rest = resolveRestAppearance(latest.happiness, latest.satiety);
        setHeroEmote(rest.emote);
        setActiveStateFx(rest.fx);
      }, 3600);
    };
    window.addEventListener(PET_CARE_SYNC_EVENT, onCareSync);
    window.addEventListener(PET_LEVEL_UP_EVENT, onLevelUp);
    return () => {
      window.removeEventListener(PET_CARE_SYNC_EVENT, onCareSync);
      window.removeEventListener(PET_LEVEL_UP_EVENT, onLevelUp);
    };
  }, [companion.companionName, resolveRestAppearance]);

  useEffect(() => {
    const onShortcut = (ev: Event) => {
      if (getPetStageOwner() !== 'hero') return;
      const cmd = (ev as CustomEvent<{ command: PetShortcutCommand }>).detail?.command;
      if (!cmd) return;

      if (heroEmoteResetRef.current) window.clearTimeout(heroEmoteResetRef.current);

      const scheduleReset = (delayMs = 2600) => {
        heroEmoteResetRef.current = window.setTimeout(() => {
          const latest = readPetStatus();
          const rest = resolveRestAppearance(latest.happiness, latest.satiety);
          setHeroEmote(rest.emote);
          setActiveStateFx(rest.fx);
        }, delayMs);
      };

      switch (cmd) {
        case 'turn-left':
          setHeroFacingYaw((y) => Math.max(-1.4, y - 0.42));
          break;
        case 'turn-right':
          setHeroFacingYaw((y) => Math.min(1.4, y + 0.42));
          break;
        case 'jump':
          setHeroEmote('celebrate');
          setHeroReactionNonce((n) => n + 1);
          setPetCaption('Nhảy cao xoay vòng nào!');
          playAssistantChime('celebrate');
          scheduleReset(2200);
          break;
        case 'reset-pose': {
          setHeroFacingYaw(-0.1);
          setCameraPreset('overview');
          const latest = readPetStatus();
          const rest = resolveRestAppearance(latest.happiness, latest.satiety);
          setHeroEmote(rest.emote);
          setActiveStateFx(rest.fx);
          setPetCaption('Đã về góc nhìn toàn cảnh!');
          break;
        }
        case 'emote-wave':
          setHeroEmote('wave');
          setActiveStateFx('wave');
          setPetCaption('Xin chào cậu!');
          playAssistantChime('greet');
          scheduleReset(2600);
          break;
        case 'emote-dance':
          setHeroEmote('dance');
          setActiveStateFx('dance');
          setHeroReactionNonce((n) => n + 1);
          setPetCaption('Nhún nhảy cùng nhau nào!');
          playAssistantChime('dance');
          scheduleReset(3200);
          break;
        case 'emote-celebrate':
          setHeroEmote('celebrate');
          setHeroReactionNonce((n) => n + 1);
          setPetCaption('Tuyệt vời quá!');
          playAssistantChime('celebrate');
          scheduleReset(2800);
          break;
        case 'emote-think':
          setHeroEmote('think');
          setPetCaption('Để mình suy nghĩ chút nhé...');
          playAssistantChime('think');
          scheduleReset(2600);
          break;
        case 'emote-sulky':
          setHeroEmote('sulky');
          setActiveStateFx('sulky');
          setPetCaption('Hứ! Đang làm mặt giận dỗi nè!');
          playAssistantChime('sulky');
          scheduleReset(3200);
          break;
        case 'emote-happy':
          setHeroEmote('happy');
          setHeroReactionNonce((n) => n + 1);
          setPetCaption('Vui ơi là vui!');
          playAssistantChime('happy');
          scheduleReset(2600);
          break;
      }
    };

    window.addEventListener(PET_SHORTCUT_COMMAND_EVENT, onShortcut);
    return () => window.removeEventListener(PET_SHORTCUT_COMMAND_EVENT, onShortcut);
  }, [resolveRestAppearance]);

  const handleOpenBuddyEditor = () => {
    setDraftBuddyType(companion.companionType);
    setDraftBuddyName(companion.companionName);
    setQuickChallenge(null);
    setEditingBuddy((prev) => !prev);
  };

  const handleSaveBuddy = (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackName = COMPANION_CATALOG[draftBuddyType].defaultName;
    onUpdateCompanionProfile(draftBuddyType, draftBuddyName.trim() || fallbackName);
    setEditingBuddy(false);
  };

  const executeCareAnimation = useCallback(
    (
      action: 'feed' | 'pet' | 'dance' | 'tease',
      overrideTokens?: { treats?: number; pats?: number; dances?: number }
    ) => {
      if (heroEmoteResetRef.current) window.clearTimeout(heroEmoteResetRef.current);

      let nextHappiness = happiness;
      let nextSatiety = satiety;
      let nextTreats = overrideTokens?.treats ?? treats;
      let nextPats = overrideTokens?.pats ?? pats;
      let nextDances = overrideTokens?.dances ?? dances;
      let nextEmote: Assistant3DEmote = 'eat';
      let badgeText = '★ Ngon quá!';
      let caption = 'Cảm ơn cậu!';
      let shouldJumpSpin = false;

      if (action === 'feed') {
        nextTreats = Math.max(0, nextTreats - 1);
        nextHappiness = Math.min(100, happiness + (isSulky || isDozing ? 30 : 16));
        nextSatiety = Math.min(100, satiety + 28);
        nextEmote = 'eat';
        badgeText = '🍪 Măm măm!';
        caption = `${companion.companionName} ăn bánh sao no bụng và tỉnh táo hẳn!`;
        playAssistantChime('feed');
      } else if (action === 'pet') {
        nextPats = Math.max(0, nextPats - 1);
        nextHappiness = Math.min(100, happiness + (isSulky || isDozing ? 42 : 24));
        nextSatiety = Math.min(100, satiety + 6);
        nextEmote = 'cuddle';
        badgeText = isSulky ? '♥ Hết giận!' : '♥ Êm quá đi!';
        caption = isSulky
          ? 'Được xoa đầu là hết giận ngay, học tiếp nha!'
          : `${companion.companionName} nheo mắt cạ đầu thích thú!`;
        playAssistantChime('celebrate');
      } else if (action === 'dance') {
        nextDances = Math.max(0, nextDances - 1);
        nextHappiness = Math.min(100, happiness + (isDozing ? 26 : 18));
        nextSatiety = Math.min(100, satiety + 4);
        nextEmote = 'dance';
        badgeText = '♪ Nhảy vui!';
        caption = `${companion.companionName} xoay vòng nhảy múa tưng bừng!`;
        shouldJumpSpin = true;
        playAssistantChime('dance');
      } else {
        nextHappiness = Math.min(28, Math.max(22, happiness - 38));
        nextEmote = 'sulky';
        badgeText = '☁ Dỗi rồi!';
        caption = 'Hứ! Học từ hoặc thắng Thách đố để dỗ mình nha!';
        playAssistantChime('sulky');
      }

      setHappiness(nextHappiness);
      setSatiety(nextSatiety);
      setTreats(nextTreats);
      setPats(nextPats);
      setDances(nextDances);
      setHeroEmote(nextEmote);
      setActiveStateFx(action === 'tease' ? 'sulky' : action);
      if (shouldJumpSpin) {
        setHeroReactionNonce((n) => n + 1);
      }
      setBurstBadge({ nonce: Date.now(), text: badgeText });
      setPetCaption(caption);

      writePetStatus({
        happiness: nextHappiness,
        satiety: nextSatiety,
        treats: nextTreats,
        pats: nextPats,
        dances: nextDances,
        lastAction: action,
        caption,
        source: 'hero',
      });

      if (action !== 'tease') {
        heroEmoteResetRef.current = window.setTimeout(() => {
          const latest = readPetStatus();
          const rest = resolveRestAppearance(latest.happiness, latest.satiety);
          setHeroEmote(rest.emote);
          setActiveStateFx(rest.fx);
        }, 3400);
      }
    },
    [
      companion.companionName,
      dances,
      happiness,
      isDozing,
      isSulky,
      pats,
      resolveRestAppearance,
      satiety,
      treats,
    ]
  );

  const handleWakeOrWave = useCallback(() => {
    if (heroEmoteResetRef.current) window.clearTimeout(heroEmoteResetRef.current);
    const wasNapping = heroEmote === 'nap' || activeStateFx === 'nap';
    setHeroEmote('wave');
    setActiveStateFx('wave');
    setBurstBadge({ nonce: Date.now(), text: wasNapping ? '☀ Tỉnh dậy chút!' : '👋 Xin chào!' });
    setPetCaption(
      isDozing
        ? `${companion.companionName} đang dưới 20% nên buồn ngủ quá... Cho ăn hoặc xoa đầu để hồi sức nha!`
        : `${companion.companionName} vẫy tay chào cậu đó! Nhấn đúp để xoay vòng hoặc bấm các cổng 3D nhé!`
    );
    playAssistantChime('greet');
    heroEmoteResetRef.current = window.setTimeout(() => {
      const latest = readPetStatus();
      const rest = resolveRestAppearance(latest.happiness, latest.satiety);
      setHeroEmote(rest.emote);
      setActiveStateFx(rest.fx);
    }, 2800);
  }, [activeStateFx, companion.companionName, heroEmote, isDozing, resolveRestAppearance]);

  const launchChallenge = useCallback(
    (forAction: ChallengeActionTarget) => {
      if (heroEmoteResetRef.current) window.clearTimeout(heroEmoteResetRef.current);
      if (challengeNextTimerRef.current) window.clearTimeout(challengeNextTimerRef.current);
      const challenge = buildQuickChallenge(effectiveChallengePool, forAction, uid);
      if (!challenge) {
        setHeroEmote('wave');
        setActiveStateFx('wave');
        setPetCaption('Chưa có đủ từ vựng để tạo Thách đố lúc này!');
        return;
      }
      setEditingBuddy(false);
      setQuickChallenge(challenge);
      setHeroEmote('think');
      setActiveStateFx('idle');
      setPetCaption(`Thắng Thách đố để nhận ${CHALLENGE_ACTION_LABEL[forAction]}!`);
      speakEnglish(challenge.target.en);
    },
    [effectiveChallengePool, uid]
  );

  const handleCareButtonClick = (action: CareRewardKind) => {
    const count = action === 'feed' ? treats : action === 'pet' ? pats : dances;
    if (count > 0) {
      executeCareAnimation(action);
      return;
    }
    launchChallenge(action);
  };

  const handleAnswerQuickChallenge = (chosen: VocabItem) => {
    if (!quickChallenge || quickChallenge.feedback) return;
    if (heroEmoteResetRef.current) window.clearTimeout(heroEmoteResetRef.current);
    if (challengeNextTimerRef.current) window.clearTimeout(challengeNextTimerRef.current);

    const nextForAction = quickChallenge.forAction;
    const isCorrect = chosen.id === quickChallenge.target.id;
    recordVocabSignal(uid, quickChallenge.target, isCorrect, 'choice');
    recordSrsReview(uid, quickChallenge.target, isCorrect ? 4 : 1);
    if (!isCorrect) {
      setQuickChallenge({
        ...quickChallenge,
        feedback: {
          correct: false,
          chosenId: chosen.id,
          message: '',
        },
      });
      setHeroEmote('shake_head');
      playAssistantChime('think');
      setPetCaption(`Chưa đúng rồi! "${quickChallenge.target.en}" = "${quickChallenge.target.vi}".`);
      challengeNextTimerRef.current = window.setTimeout(() => {
        launchChallenge(nextForAction);
      }, 650);
      return;
    }

    const awardedAction: CareRewardKind =
      quickChallenge.forAction === 'random'
        ? pickRandomCareAction()
        : quickChallenge.forAction;
    const rewardTreats = awardedAction === 'feed' ? 1 : 0;
    const rewardPats = awardedAction === 'pet' ? 1 : 0;
    const rewardDances = awardedAction === 'dance' ? 1 : 0;

    const rewardCaption =
      awardedAction === 'feed'
        ? '+1 Bánh sao! Bấm Cho ăn để dùng ngay nha!'
        : awardedAction === 'pet'
        ? '+1 Lượt xoa đầu! Bấm Xoa đầu để dùng ngay nha!'
        : '+1 Vé nhảy! Bấm Nhảy để dùng ngay nha!';

    const updated = grantPetCareRewards({
      treats: rewardTreats,
      pats: rewardPats,
      dances: rewardDances,
      happinessDelta: 6,
      satietyDelta: awardedAction === 'feed' ? 4 : 0,
      caption: rewardCaption,
      source: 'hero',
    });

    setHappiness(updated.happiness);
    setSatiety(updated.satiety);
    setTreats(updated.treats);
    setPats(updated.pats);
    setDances(updated.dances);
    setHeroEmote('celebrate');
    setActiveStateFx('idle');
    setHeroReactionNonce((n) => n + 1);
    setBurstBadge({
      nonce: Date.now(),
      text: `✨ ${CHALLENGE_ACTION_LABEL[awardedAction]}!`,
    });
    setPetCaption(rewardCaption);
    playAssistantChime(
      rewardTreats > 0 ? 'reward' : awardedAction === 'dance' ? 'dance' : 'celebrate'
    );
    onAwardChallengeXp?.(5, `hero-challenge-${getLocalDateKey()}-${Date.now()}`);

    setQuickChallenge({
      ...quickChallenge,
      feedback: {
        correct: true,
        chosenId: chosen.id,
        message: '',
      },
    });
    challengeNextTimerRef.current = window.setTimeout(() => {
      launchChallenge(nextForAction);
    }, 480);
  };

  const handlePortalSelect = useCallback(
    (portalId: SanctuaryPortalId) => {
      playAssistantChime('greet');
      if (portalId === 'classroom') {
        onSwitchTab('classroom');
      } else if (portalId === 'grammar') {
        onSwitchTab('grammar');
      } else if (portalId === 'games') {
        onSwitchTab('games');
      } else {
        openAssistantPanel('chat');
      }
    },
    [onSwitchTab]
  );

  const liveLine = petCaption || briefing.line;

  const statusLabel =
    activeStateFx === 'feed'
      ? 'Đang ăn ngon'
      : activeStateFx === 'pet'
      ? 'Được cưng nựng'
      : activeStateFx === 'dance'
      ? 'Đang nhảy múa'
      : activeStateFx === 'wave'
      ? 'Vẫy tay chào'
      : activeStateFx === 'nap' || isDozing
      ? 'Đang ngủ gật'
      : activeStateFx === 'sulky' || isSulky
      ? 'Đang giận dỗi'
      : 'Sẵn sàng đồng hành';

  const glassSurfaceClass =
    skyMood === 'nap'
      ? 'bg-[#F5F3FF]/38 hover:bg-[#F5F3FF]/52 border border-[#DDD6FE]/55 ring-1 ring-white/25'
      : skyMood === 'celebrate'
      ? 'bg-[#FFFBEB]/42 hover:bg-[#FFFBEB]/56 border border-[#FDE68A]/65 ring-1 ring-white/35'
      : skyMood === 'sulky'
      ? 'bg-[#F1F5F9]/42 hover:bg-[#F1F5F9]/56 border border-white/55 ring-1 ring-[#0F2744]/[0.05]'
      : 'bg-white/40 hover:bg-white/54 border border-white/60 ring-1 ring-[#0F2744]/[0.05]';

  const missionGlassClass =
    skyMood === 'nap'
      ? 'bg-gradient-to-br from-[#1E1B4B]/58 via-[#312E81]/50 to-[#581C87]/46 border border-[#C4B5FD]/35'
      : skyMood === 'celebrate'
      ? 'bg-gradient-to-br from-[#172554]/58 via-[#1E3A8A]/50 to-[#78350F]/44 border border-[#FDE047]/40'
      : skyMood === 'sulky'
      ? 'bg-gradient-to-br from-[#0F172A]/58 via-[#1E293B]/52 to-[#334155]/46 border border-white/30'
      : 'bg-gradient-to-br from-[#0B1B34]/56 via-[#12335C]/50 to-[#0E4A7B]/44 border border-white/35';

  const companionBeaconClass =
    activeStateFx === 'nap' || isDozing
      ? 'bg-[#818CF8]'
      : activeStateFx === 'sulky' || isSulky
      ? 'bg-[#F43F5E]'
      : activeStateFx === 'dance' || heroEmote === 'celebrate'
      ? 'bg-[#FACC15]'
      : 'bg-[#10B981]';

  return (
    <section
      id="companion-hub"
      aria-label="Thế giới 3D và trợ lý học tập Bubo"
      className="relative w-full min-h-[100dvh] lg:h-[100dvh] overflow-hidden bg-[#BAE6FD] flex flex-col justify-between"
    >
      {/* Full-Bleed Interactive 3D Sky-Meadow Sanctuary Canvas */}
      <div className="relative w-full h-[380px] sm:h-[440px] lg:absolute lg:inset-0 lg:h-full">
        <StudySanctuary3DCanvas
          companionType={companion.companionType}
          level={companionStage.stage.level}
          emote={isSulky && heroEmote === 'idle' ? 'sulky' : heroEmote}
          skyMood={skyMood}
          reactionNonce={heroReactionNonce}
          facingYaw={heroFacingYaw}
          cameraPreset={cameraPreset}
          showCompanion={stageOwner === 'hero'}
          hidePortalBadges={Boolean(sceneObscured || quickChallenge || editingBuddy)}
          paused={sceneObscured}
          ariaLabel={`Thế giới 3D của ${companion.companionName}`}
          onCharacterClick={handleWakeOrWave}
          onCharacterDoubleClick={() => {
            setHeroEmote('celebrate');
            setBurstBadge({ nonce: Date.now(), text: '★ Xoay vòng!' });
          }}
          onPortalSelect={handlePortalSelect}
        />

        {/* Authoritative Single-Character Home Slot Anchor centered on 3D Sanctuary Dais */}
        <div
          id={HERO_SLOT_ID}
          className="pointer-events-none absolute left-1/2 top-[52%] -translate-x-1/2 -translate-y-1/2 w-56 h-56"
        />

        {/* Celebratory Burst Floating Badge */}
        {burstBadge && (
          <div
            key={burstBadge.nonce}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-[24%] z-20"
          >
            <span className="atelier-pop-burst absolute left-1/2 top-0 text-xs font-extrabold text-[#B45309] bg-[#FEF3C7] border-2 border-[#F59E0B] px-3 py-1 rounded-xl shadow-md whitespace-nowrap">
              {burstBadge.text}
            </span>
          </div>
        )}
      </div>

      {/* SPATIAL HUD LAYER (Ultra-translucent sky-synced crystal HUD; unobstructed 3D center stage) */}
      <div className="relative z-20 pointer-events-none flex-1 flex flex-col justify-between gap-3 p-3 sm:p-4 lg:p-5 bg-[#EFF8FF] lg:bg-transparent">
        {/* Top Spatial Row: Left Companion Widget + Center Vitals Capsule + Right Progress & Mission */}
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
          {/* TOP-LEFT WING: Unified Collapsible Companion & Assistant Widget */}
          <div className="pointer-events-auto w-full lg:w-[320px] xl:w-[364px] shrink-0">
            <div
              id="bubo-assistant-wing-card"
              className={`relative overflow-hidden w-full ${glassSurfaceClass} backdrop-blur-md backdrop-saturate-150 rounded-[22px] p-3.5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.68),0_14px_38px_-10px_rgba(12,35,64,0.16)] space-y-2.5 transition-colors duration-300 atelier-card-enter`}
            >
              {/* Decorative Sanctuary Light Mote */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-2.5 right-14 w-1.5 h-1.5 rounded-full bg-amber-300/80 sanctuary-mote-drift"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-full shrink-0 sanctuary-orb-pulse ${companionBeaconClass}`}
                    />
                    <span className="font-display text-[15px] font-extrabold text-[#091830] truncate">
                      {companion.companionName}
                    </span>
                    <span className="text-[11px] font-medium text-[#334155] whitespace-nowrap shrink-0 tabular-nums">
                      {companionMeta.speciesLabel} · Lv.{companionStage.stage.level}
                    </span>
                    {syncing && (
                      <span className="text-[10px] font-medium text-[#475569] shrink-0">· Lưu</span>
                    )}
                  </div>
                  {!assistantCardOpen && (
                    <p className="text-[11px] font-medium text-[#334155] truncate mt-0.5 pl-3.5">
                      {statusLabel}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {assistantCardOpen && (
                    <>
                      <button
                        type="button"
                        onClick={() => speakEnglish(briefing.spokenLine)}
                        title="Nghe lời chào tiếng Anh"
                        aria-label="Nghe lời chào của Bubo"
                        className="sanctuary-btn-spring w-7 h-7 rounded-full flex items-center justify-center text-[#0F2744] hover:bg-white/65"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowShortcutsHint((v) => !v)}
                        title="Phím tắt 3D"
                        aria-label="Phím tắt điều khiển 3D"
                        className={`sanctuary-btn-spring w-7 h-7 rounded-full flex items-center justify-center ${
                          showShortcutsHint
                            ? 'bg-[#0F2744] text-white'
                            : 'text-[#334155] hover:bg-white/65 hover:text-[#0F2744]'
                        }`}
                      >
                        <Keyboard className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenBuddyEditor}
                        className={`sanctuary-btn-spring inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-full whitespace-nowrap ${
                          editingBuddy
                            ? 'bg-[#0F2744] text-white'
                            : 'bg-white/45 hover:bg-white/75 text-[#0F2744]'
                        }`}
                      >
                        <Pencil className="w-3 h-3" />
                        <span>{editingBuddy ? 'Đóng' : 'Đổi bạn'}</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setAssistantCardOpen((v) => !v)}
                    aria-expanded={assistantCardOpen}
                    aria-controls="bubo-assistant-wing-body"
                    aria-label={
                      assistantCardOpen
                        ? `Thu gọn bảng ${companion.companionName}`
                        : `Mở bảng ${companion.companionName}`
                    }
                    className={`sanctuary-btn-spring inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F2744] hover:bg-white/65 rounded-full whitespace-nowrap ${
                      assistantCardOpen ? 'w-7 h-7 justify-center' : 'px-2.5 py-1 bg-white/45'
                    }`}
                  >
                    {assistantCardOpen ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <>
                        <span>Mở</span>
                        <ChevronDown className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>

              {assistantCardOpen && (
                <div id="bubo-assistant-wing-body" className="space-y-2.5 atelier-card-enter">
                  <div className="pt-0.5 space-y-0.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-[#0369A1] truncate">{briefing.headline}</span>
                      <span className="text-[#334155] font-semibold shrink-0">{statusLabel}</span>
                    </div>
                    <p className="text-xs font-medium text-[#0F2744] leading-snug line-clamp-2">
                      {liveLine}
                    </p>
                  </div>

                  {/* Unified Assistant Body (Chat · Đố từ · Nhớ) Portaled here from VirtualAssistant3D */}
                  <div id={HERO_ASSISTANT_SLOT_ID} className="w-full" />
                </div>
              )}
            </div>
          </div>

          {/* TOP-CENTER HEADER: Floating Crystal Vitals Capsule (Happiness & Satiety) */}
          <header
            aria-label="Thông số thú cưng"
            className={`pointer-events-auto order-first lg:order-none w-full lg:w-auto lg:min-w-[264px] lg:max-w-[336px] lg:flex-1 mx-auto ${glassSurfaceClass} backdrop-blur-md backdrop-saturate-150 rounded-full px-4 py-2 shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_10px_30px_-8px_rgba(12,35,64,0.16)] transition-colors duration-300 atelier-card-enter`}
          >
            <div className="grid grid-cols-2 divide-x divide-[#0F2744]/[0.1] items-center">
              <div className="pr-3 min-w-0 group">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#1E293B] mb-1">
                  <span className="inline-flex items-center gap-1 min-w-0 truncate">
                    <Heart
                      className={`w-3 h-3 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                        happiness < PET_DOZE_THRESHOLD
                          ? 'text-[#6366F1] animate-pulse'
                          : isSulky
                          ? 'text-[#EF4444] animate-pulse'
                          : 'text-[#10B981] fill-[#10B981]/25'
                      }`}
                    />
                    <span className="truncate">
                      {happiness < PET_DOZE_THRESHOLD ? 'Buồn ngủ' : 'Vui vẻ'}
                    </span>
                  </span>
                  <span className="tabular-nums font-bold text-[#091830] ml-1 shrink-0">
                    {happiness}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#0F2744]/[0.12] overflow-hidden">
                  <div
                    className={`sanctuary-meter-bar h-full rounded-full transition-all duration-500 ease-out ${
                      happiness < PET_DOZE_THRESHOLD
                        ? 'bg-[#6366F1]'
                        : isSulky
                        ? 'bg-[#EF4444]'
                        : 'bg-[#10B981]'
                    }`}
                    style={{ width: `${happiness}%` }}
                  />
                </div>
              </div>

              <div className="pl-3 min-w-0 group">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#1E293B] mb-1">
                  <span className="inline-flex items-center gap-1 min-w-0 truncate">
                    <Cookie
                      className={`w-3 h-3 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                        satiety < PET_DOZE_THRESHOLD ? 'text-[#EF4444] animate-pulse' : 'text-[#D97706]'
                      }`}
                    />
                    <span className="truncate">
                      {satiety < PET_DOZE_THRESHOLD ? 'Đói lả' : 'No bụng'}
                    </span>
                  </span>
                  <span className="tabular-nums font-bold text-[#091830] ml-1 shrink-0">
                    {satiety}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#0F2744]/[0.12] overflow-hidden">
                  <div
                    className={`sanctuary-meter-bar h-full rounded-full transition-all duration-500 ease-out ${
                      satiety < PET_DOZE_THRESHOLD ? 'bg-[#EF4444]' : 'bg-[#F59E0B]'
                    }`}
                    style={{ width: `${satiety}%` }}
                  />
                </div>
              </div>
            </div>
          </header>

          {/* TOP-RIGHT WING: Compact StatusRing + Inline Account/Teacher Actions + Twilight Crystal Mission Card */}
          <div className="pointer-events-auto w-full lg:w-[320px] xl:w-[364px] shrink-0 flex flex-col gap-2.5">
            <div
              className={`relative overflow-hidden ${glassSurfaceClass} backdrop-blur-md backdrop-saturate-150 rounded-[22px] p-3.5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.68),0_14px_38px_-10px_rgba(12,35,64,0.16)] space-y-2.5 transition-colors duration-300 atelier-card-enter`}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3 right-3 w-1.5 h-1.5 rounded-full bg-sky-400/75 sanctuary-mote-drift-delayed"
              />
              <StatusRing stats={ringStats} compact />

              <div className="pt-2 border-t border-[#0F2744]/[0.08] flex items-center justify-between gap-2">
                {!authReady ? (
                  <div aria-hidden="true" className="h-7 w-28 rounded-full bg-[#0F2744]/[0.08]" />
                ) : accountUser ? (
                  <div className="flex items-center gap-2 min-w-0">
                    {accountUser.photoURL ? (
                      <img
                        src={accountUser.photoURL}
                        alt={accountUser.displayName || 'Ảnh đại diện'}
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded-full object-cover ring-1 ring-white/80 shrink-0"
                      />
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-[#0F2744] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                        {(accountUser.displayName || accountUser.email || 'U')
                          .trim()
                          .slice(0, 2)
                          .toUpperCase()}
                      </span>
                    )}
                    <span className="text-xs font-semibold text-[#091830] truncate max-w-[140px]">
                      {accountUser.displayName || accountUser.email}
                    </span>
                  </div>
                ) : onSignIn ? (
                  <button
                    type="button"
                    onClick={onSignIn}
                    disabled={authLoading}
                    className="sanctuary-btn-spring inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-[#091830] hover:bg-white/60 rounded-full whitespace-nowrap disabled:opacity-60"
                  >
                    <span>{authLoading ? 'Đang kết nối...' : 'Đăng nhập Google'}</span>
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-1 shrink-0">
                  {(!accountUser || role === 'teacher') && (
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      className="sanctuary-btn-spring inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#091830] hover:bg-white/60 rounded-full whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3 text-[#0284C7]" />
                      <span>{role === 'teacher' ? 'Quản trị' : 'Góc Cô giáo'}</span>
                    </button>
                  )}
                  {accountUser && onSignOut && (
                    <button
                      type="button"
                      onClick={onSignOut}
                      disabled={authLoading}
                      title="Đăng xuất"
                      className="sanctuary-btn-spring inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#334155] hover:bg-white/60 hover:text-[#091830] rounded-full whitespace-nowrap disabled:opacity-60"
                    >
                      <LogOut className="w-3 h-3" />
                      <span>Đăng xuất</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div
              className={`sanctuary-glass-sheen relative overflow-hidden rounded-[22px] p-4 ${missionGlassClass} backdrop-blur-md backdrop-saturate-150 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_20px_44px_-12px_rgba(8,22,44,0.36)] space-y-2.5 transition-colors duration-300 atelier-card-enter`}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3 right-16 w-1.5 h-1.5 rounded-full bg-amber-300/80 sanctuary-mote-drift"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-sky-100/95 truncate">
                  {activeClassName ? `Lớp ${activeClassName}` : 'Nhiệm vụ tiếp theo'}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {guidance.urgentNote && (
                    <span className="inline-flex items-center gap-1 text-[#FCA5A5] font-semibold animate-pulse">
                      <AlertCircle className="w-3 h-3 shrink-0" />
                      <span>{guidance.urgentNote}</span>
                    </span>
                  )}
                  <span className="tabular-nums text-[#FDE047] font-bold drop-shadow-xs">
                    +{guidance.rewardXpHint} XP
                  </span>
                </div>
              </div>

              <div>
                <h1 className="font-display text-base sm:text-[17px] font-extrabold text-white leading-snug text-balance drop-shadow-xs">
                  {guidance.headline}
                </h1>
                <p className="text-xs text-slate-100/90 font-normal line-clamp-2 mt-1 leading-relaxed">
                  {guidance.message}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={onPrimaryGuidanceAction}
                  disabled={authLoading}
                  className="atelier-btn-shimmer sanctuary-btn-spring flex-1 group inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold text-[#0B1B34] bg-[#FACC15] hover:bg-[#FDE047] rounded-full shadow-sm whitespace-nowrap disabled:opacity-60"
                >
                  <span>{guidance.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                </button>

                {(guidance.actionKind === 'signin' || guidance.actionKind === 'focus-join') && (
                  <button
                    type="button"
                    onClick={() => onSwitchTab('games')}
                    className="sanctuary-btn-spring group inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-white/12 hover:bg-white/24 border border-white/25 rounded-full whitespace-nowrap shrink-0"
                  >
                    <Gamepad2 className="w-3.5 h-3.5 text-sky-300 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6" />
                    <span>Vào khu chơi</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* CENTER OVERLAYS ON DEMAND (Shortcuts / Buddy Picker / Quick Challenge) */}
        {showShortcutsHint && !editingBuddy && !quickChallenge && (
          <div className="pointer-events-auto mx-auto max-w-2xl bg-white/64 backdrop-blur-lg backdrop-saturate-150 border border-white/70 ring-1 ring-[#0F2744]/[0.06] rounded-full px-4 py-2 text-[11px] text-[#091830] flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_16px_40px_-12px_rgba(12,35,64,0.2)] atelier-card-enter">
            <span className="font-extrabold">Phím tắt 3D:</span>
            <span>
              <kbd className="px-1.5 py-0.5 font-mono font-bold bg-[#0F2744]/[0.06] border border-[#0F2744]/[0.1] rounded-md">
                Q / E
              </kbd>{' '}
              Xoay Bubo
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 font-mono font-bold bg-[#0F2744]/[0.06] border border-[#0F2744]/[0.1] rounded-md">
                J
              </kbd>{' '}
              Nhảy xoay
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 font-mono font-bold bg-[#0F2744]/[0.06] border border-[#0F2744]/[0.1] rounded-md">
                1–6
              </kbd>{' '}
              Biểu cảm
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 font-mono font-bold bg-[#0F2744]/[0.06] border border-[#0F2744]/[0.1] rounded-md">
                Kéo chuột
              </kbd>{' '}
              Xoay đảo 3D
            </span>
            <button
              type="button"
              onClick={() => setShowShortcutsHint(false)}
              className="w-5 h-5 rounded-full flex items-center justify-center text-[#64748B] hover:text-[#0F2744] hover:bg-[#0F2744]/[0.07]"
              aria-label="Đóng phím tắt"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {editingBuddy && (
          <form
            onSubmit={handleSaveBuddy}
            className="pointer-events-auto mx-auto w-full max-w-lg bg-white/64 backdrop-blur-lg backdrop-saturate-150 border border-white/70 ring-1 ring-[#0F2744]/[0.06] rounded-[22px] p-4 sm:p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_20px_48px_-12px_rgba(12,35,64,0.22)] space-y-4 atelier-card-enter"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-extrabold text-[#0F2744]">
                Chọn bạn đồng hành 3D
              </h2>
              <button
                type="button"
                onClick={() => setEditingBuddy(false)}
                aria-label="Đóng chọn bạn"
                className="w-7 h-7 rounded-full flex items-center justify-center text-[#64748B] hover:text-[#0F2744] hover:bg-[#0F2744]/[0.07]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {(['owl', 'fox', 'dragon', 'bird', 'fish', 'frog'] as CompanionType[]).map((typeKey) => {
                const info = COMPANION_CATALOG[typeKey];
                const selected = draftBuddyType === typeKey;
                return (
                  <button
                    key={typeKey}
                    type="button"
                    onClick={() => {
                      setDraftBuddyType(typeKey);
                      if (
                        draftBuddyName === COMPANION_CATALOG[draftBuddyType].defaultName ||
                        !draftBuddyName.trim()
                      ) {
                        setDraftBuddyName(info.defaultName);
                      }
                    }}
                    className={`p-3 rounded-2xl border flex flex-col items-center text-center gap-2 transition-all ${
                      selected
                        ? 'bg-[#EFF8FF] border-[#0284C7] text-[#0F2744] shadow-xs scale-[1.02]'
                        : 'bg-white/70 border-[#0F2744]/[0.08] hover:border-[#0EA5E9]/50 hover:bg-white'
                    }`}
                  >
                    <CompanionMascot
                      type={typeKey}
                      level={companionStage.stage.level}
                      mood="happy"
                      size="sm"
                    />
                    <span className="font-display text-xs sm:text-sm font-bold text-[#0F2744]">
                      {info.speciesLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <input
                id="companion-name-input"
                type="text"
                maxLength={40}
                value={draftBuddyName}
                onChange={(e) => setDraftBuddyName(e.target.value)}
                aria-label="Đặt tên thú cưng"
                placeholder="Tên thú cưng..."
                className="flex-1 px-4 py-2 text-sm bg-white/90 border border-[#CBD5E1] rounded-full focus:border-[#0284C7] outline-none"
              />
              <button
                type="submit"
                className="px-5 py-2 text-xs sm:text-sm font-bold text-white bg-[#0F2744] hover:bg-[#17355B] rounded-full transition-colors whitespace-nowrap shrink-0"
              >
                Lưu bạn mới
              </button>
            </div>
          </form>
        )}

        {quickChallenge && (
          <div className="pointer-events-auto mx-auto w-full max-w-xl bg-white/64 backdrop-blur-lg backdrop-saturate-150 border border-white/70 ring-1 ring-[#0F2744]/[0.06] rounded-[22px] p-4 sm:p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_20px_48px_-12px_rgba(12,35,64,0.22)] space-y-3 atelier-card-enter">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F2744] min-w-0 truncate">
                <Sparkles className="w-4 h-4 text-[#D97706] shrink-0" />
                <span className="truncate">
                  {quickChallenge.isSrsDue ? 'Ôn từ sắp quên · ' : 'Thách đố: '}
                  {CHALLENGE_ACTION_LABEL[quickChallenge.forAction]}
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  if (challengeNextTimerRef.current) {
                    window.clearTimeout(challengeNextTimerRef.current);
                  }
                  const rest = resolveRestAppearance(happiness, satiety);
                  setQuickChallenge(null);
                  setHeroEmote(rest.emote);
                  setActiveStateFx(rest.fx);
                }}
                aria-label="Đóng thách đố"
                className="w-7 h-7 rounded-full flex items-center justify-center text-[#64748B] hover:text-[#0F2744] hover:bg-[#0F2744]/[0.07] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-2.5 py-1">
              <span className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F2744] text-center">
                {quickChallenge.target.en}
              </span>
              <button
                type="button"
                onClick={() => speakEnglish(quickChallenge.target.en)}
                aria-label="Nghe phát âm"
                className="w-9 h-9 rounded-full flex items-center justify-center bg-[#0F2744] text-white hover:bg-[#17355B] shadow-xs shrink-0"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {quickChallenge.options.map((opt) => {
                const fb = quickChallenge.feedback;
                const isChosen = fb?.chosenId === opt.id;
                const isTarget = opt.id === quickChallenge.target.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={Boolean(fb)}
                    onClick={() => handleAnswerQuickChallenge(opt)}
                    className={`sanctuary-btn-spring px-3.5 py-2.5 text-xs font-bold rounded-full border text-center truncate ${
                      fb
                        ? isTarget
                          ? 'bg-emerald-50/90 border-emerald-500 text-emerald-800'
                          : isChosen
                          ? 'bg-rose-50/90 border-rose-400 text-rose-700'
                          : 'bg-white/45 border-white/50 text-[#64748B]'
                        : 'bg-white/55 border-white/75 hover:border-[#0284C7] hover:bg-white/85 text-[#091830]'
                    }`}
                  >
                    {opt.vi}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* BOTTOM COLLAPSIBLE SPATIAL COMMAND DOCK */}
        <div className="pointer-events-auto mx-auto w-auto max-w-[min(96vw,980px)] flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className={`sanctuary-btn-spring inline-flex items-center gap-1.5 px-3.5 py-1 text-[11px] font-semibold text-[#091830] ${glassSurfaceClass} backdrop-blur-md backdrop-saturate-150 rounded-full shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_8px_20px_-6px_rgba(12,35,64,0.16)]`}
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>Mở thanh điều khiển {companion.companionName}</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5 text-[#334155]" />
                <span>Thu gọn bảng · Ngắm thế giới 3D</span>
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div
              className={`sanctuary-dock-enter w-fit max-w-full ${glassSurfaceClass} backdrop-blur-md backdrop-saturate-150 rounded-[24px] px-3 py-2 sm:px-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_18px_46px_-12px_rgba(12,35,64,0.2)] space-y-1.5 transition-colors duration-300`}
            >
              {/* Row 1: Single-line Care Actions + Camera Angles + Quick Assistant */}
              <div className="flex flex-wrap lg:flex-nowrap items-center justify-center gap-x-2 gap-y-1.5">
                {/* Care Buttons */}
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleCareButtonClick('feed')}
                    className={`sanctuary-btn-spring group inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full whitespace-nowrap ${
                      treats > 0
                        ? 'bg-[#FEF3C7]/75 text-[#92400E] hover:bg-[#FEF3C7]/95 ring-1 ring-[#F59E0B]/35'
                        : 'text-[#091830] hover:bg-white/65'
                    }`}
                  >
                    <Cookie className="w-3.5 h-3.5 text-[#D97706] transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-12" />
                    <span className="tabular-nums">Cho ăn ({treats})</span>
                    {treats > 0 && (
                      <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#F59E0B] sanctuary-orb-pulse" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCareButtonClick('pet')}
                    className={`sanctuary-btn-spring group inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full whitespace-nowrap ${
                      pats > 0
                        ? 'bg-[#FFE4E6]/75 text-[#9F1239] hover:bg-[#FFE4E6]/95 ring-1 ring-[#F43F5E]/35'
                        : 'text-[#091830] hover:bg-white/65'
                    }`}
                  >
                    <Heart className="w-3.5 h-3.5 text-[#E11D48] transition-transform duration-200 group-hover:scale-115" />
                    <span className="tabular-nums">
                      {isSulky ? 'Dỗ giận' : 'Xoa đầu'} ({pats})
                    </span>
                    {pats > 0 && (
                      <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#F43F5E] sanctuary-orb-pulse" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCareButtonClick('dance')}
                    className={`sanctuary-btn-spring group inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full whitespace-nowrap ${
                      dances > 0
                        ? 'bg-[#EDE9FE]/75 text-[#5B21B6] hover:bg-[#EDE9FE]/95 ring-1 ring-[#8B5CF6]/35'
                        : 'text-[#091830] hover:bg-white/65'
                    }`}
                  >
                    <Music className="w-3.5 h-3.5 text-[#7C3AED] transition-transform duration-200 group-hover:scale-110 group-hover:rotate-12" />
                    <span className="tabular-nums">Nhảy ({dances})</span>
                    {dances > 0 && (
                      <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#8B5CF6] sanctuary-orb-pulse" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => launchChallenge('random')}
                    className="atelier-btn-shimmer sanctuary-btn-spring group inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold text-white bg-[#0B1B34]/82 hover:bg-[#0B1B34] border border-white/25 rounded-full shadow-xs whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#FACC15] transition-transform duration-200 group-hover:rotate-12 group-hover:scale-110" />
                    <span>Thách đố</span>
                  </button>

                  {!isSulky && !isDozing && (
                    <button
                      type="button"
                      onClick={() => executeCareAnimation('tease')}
                      className="sanctuary-btn-spring group inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#991B1B] hover:bg-rose-50/75 rounded-full whitespace-nowrap"
                    >
                      <Frown className="w-3.5 h-3.5 text-[#E11D48] transition-transform duration-200 group-hover:scale-110" />
                      <span>Chọc</span>
                    </button>
                  )}
                </div>

                <span aria-hidden="true" className="hidden lg:block h-4 w-px bg-[#0F2744]/[0.14] shrink-0" />

                {/* Camera Angle Presets + Assistant Drawer Shortcuts */}
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-center gap-1 shrink-0">
                  <div
                    role="group"
                    aria-label="Góc nhìn 3D"
                    className="inline-flex items-center gap-0.5 p-0.5 bg-white/35 border border-white/50 rounded-full"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#334155] ml-2 mr-1 shrink-0" />
                    {(
                      [
                        { id: 'overview', label: 'Toàn cảnh' },
                        { id: 'companion', label: 'Gần' },
                        { id: 'desk', label: 'Bàn học' },
                      ] as const
                    ).map((cam) => (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => setCameraPreset(cam.id)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-full transition-all duration-200 whitespace-nowrap ${
                          cameraPreset === cam.id
                            ? 'bg-white/85 text-[#091830] shadow-xs font-bold scale-[1.02]'
                            : 'text-[#334155] hover:text-[#091830] hover:bg-white/40'
                        }`}
                      >
                        {cam.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => openAssistantPanel('chat')}
                    className="sanctuary-btn-spring group inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#091830] hover:bg-white/65 rounded-full whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[#0284C7] transition-transform duration-200 group-hover:scale-110" />
                    <span>Trò chuyện</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openAssistantPanel('memory')}
                    title="Xem & chỉnh những gì Bubo nhớ về mình"
                    className="sanctuary-btn-spring group inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#091830] hover:bg-white/65 rounded-full whitespace-nowrap"
                  >
                    <Brain className="w-3.5 h-3.5 text-[#7C3AED] transition-transform duration-200 group-hover:scale-110" />
                    <span>Nhớ</span>
                  </button>
                </div>
              </div>

              {/* Row 2: Centered Minigames & Mobile Quick Spaces */}
              <div className="pt-1.5 border-t border-[#0F2744]/[0.08] flex flex-col items-center gap-1.5">
                <div className="flex flex-wrap items-center justify-center gap-1">
                  <span className="text-[11px] font-medium text-[#334155] mr-1 whitespace-nowrap">
                    Chơi nhanh:
                  </span>
                  {MINIGAME_DOCK_ITEMS.map((g) => {
                    const Icon = g.icon;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => launchMinigame(g.id)}
                        className="sanctuary-btn-spring group inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-[#091830] hover:bg-white/70 rounded-full whitespace-nowrap"
                      >
                        <Icon
                          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 group-hover:scale-115 group-hover:-rotate-6 ${g.iconClass}`}
                        />
                        <span>{g.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Mobile quick space links when projected 3D portal tags are hidden on <640px */}
                <div className="flex sm:hidden items-center gap-1.5 w-full pt-0.5">
                  <button
                    type="button"
                    onClick={() => onSwitchTab('classroom')}
                    className="flex-1 py-1.5 text-[11px] font-semibold text-[#091830] bg-white/55 hover:bg-white/80 rounded-full"
                  >
                    Lớp học
                  </button>
                  <button
                    type="button"
                    onClick={() => onSwitchTab('grammar')}
                    className="flex-1 py-1.5 text-[11px] font-semibold text-[#091830] bg-white/55 hover:bg-white/80 rounded-full"
                  >
                    Ngữ pháp
                  </button>
                  <button
                    type="button"
                    onClick={() => onSwitchTab('games')}
                    className="flex-1 py-1.5 text-[11px] font-semibold text-[#091830] bg-white/55 hover:bg-white/80 rounded-full"
                  >
                    Kho từ & Game
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
