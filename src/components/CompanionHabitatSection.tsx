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
  MessageCircle,
  Music,
  Pencil,
  Plus,
  Puzzle,
  Send,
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
  HERO_SLOT_ID,
  HomeWorkspaceTab,
  PET_CARE_SYNC_EVENT,
  PET_DOZE_THRESHOLD,
  PET_SHORTCUT_COMMAND_EVENT,
  PET_STAGE_OWNER_EVENT,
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

interface CompanionHabitatSectionProps {
  uid?: string;
  companion: CloudCompanionState;
  briefing: CompanionBriefing;
  ringStats: CompanionRingStats;
  guidance: CompanionGuidance;
  activeClassName?: string;
  authLoading?: boolean;
  vocabPool?: VocabItem[];
  role: UserRole;
  syncing: boolean;
  onUpdateCompanionProfile: (type: CompanionType, name: string) => void;
  onAwardChallengeXp?: (xpAmount: number, taskId: string) => void;
  onPrimaryGuidanceAction: () => void;
  onSwitchTab: (tab: HomeWorkspaceTab) => void;
  onOpenAdmin: () => void;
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
  accentClass: string;
}> = [
  {
    id: 'memory',
    label: 'Lật Thẻ',
    icon: Layers,
    accentClass: 'bg-[#EFF6FF] border-[#BAE6FD] text-[#0369A1] hover:border-[#0284C7]',
  },
  {
    id: 'boss',
    label: 'Đấu Boss',
    icon: Swords,
    accentClass: 'bg-rose-50 border-rose-200 text-rose-700 hover:border-rose-400',
  },
  {
    id: 'blitz',
    label: 'Đua 60s',
    icon: Zap,
    accentClass: 'bg-amber-50 border-amber-200 text-amber-800 hover:border-amber-400',
  },
  {
    id: 'rain',
    label: 'Mưa Từ',
    icon: ShieldAlert,
    accentClass: 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:border-emerald-400',
  },
  {
    id: 'scramble',
    label: 'Xếp Chữ',
    icon: Puzzle,
    accentClass: 'bg-violet-50 border-violet-200 text-violet-700 hover:border-violet-400',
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
  companion,
  briefing,
  ringStats,
  guidance,
  activeClassName,
  authLoading = false,
  vocabPool,
  role,
  syncing,
  onUpdateCompanionProfile,
  onAwardChallengeXp,
  onPrimaryGuidanceAction,
  onSwitchTab,
  onOpenAdmin,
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
  const [askDraft, setAskDraft] = useState('');
  const [cameraPreset, setCameraPreset] = useState<SanctuaryCameraPreset>('overview');
  const [dockCollapsed, setDockCollapsed] = useState(false);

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
    window.addEventListener(PET_STAGE_OWNER_EVENT, onOwnerChange);
    return () => {
      window.removeEventListener(PET_STAGE_OWNER_EVENT, onOwnerChange);
      if (getPetStageOwner() === 'hero') {
        setPetStageOwner('floating');
      }
    };
  }, []);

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
      } else if (detail.lastAction === 'dance') {
        setHeroEmote('dance');
        setActiveStateFx('dance');
        setHeroReactionNonce((n) => n + 1);
      }
    };
    window.addEventListener(PET_CARE_SYNC_EVENT, onCareSync);
    return () => window.removeEventListener(PET_CARE_SYNC_EVENT, onCareSync);
  }, [resolveRestAppearance]);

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
          playAssistantChime('celebrate', false);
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
          playAssistantChime('greet', false);
          scheduleReset(2600);
          break;
        case 'emote-dance':
          setHeroEmote('dance');
          setActiveStateFx('dance');
          setHeroReactionNonce((n) => n + 1);
          setPetCaption('Nhún nhảy cùng nhau nào!');
          playAssistantChime('dance', false);
          scheduleReset(3200);
          break;
        case 'emote-celebrate':
          setHeroEmote('celebrate');
          setHeroReactionNonce((n) => n + 1);
          setPetCaption('Tuyệt vời quá!');
          playAssistantChime('celebrate', false);
          scheduleReset(2800);
          break;
        case 'emote-think':
          setHeroEmote('think');
          setPetCaption('Để mình suy nghĩ chút nhé...');
          playAssistantChime('think', false);
          scheduleReset(2600);
          break;
        case 'emote-sulky':
          setHeroEmote('sulky');
          setActiveStateFx('sulky');
          setPetCaption('Hứ! Đang làm mặt giận dỗi nè!');
          playAssistantChime('sulky', false);
          scheduleReset(3200);
          break;
        case 'emote-happy':
          setHeroEmote('happy');
          setHeroReactionNonce((n) => n + 1);
          setPetCaption('Vui ơi là vui!');
          playAssistantChime('happy', false);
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
        playAssistantChime('happy', false);
      } else if (action === 'pet') {
        nextPats = Math.max(0, nextPats - 1);
        nextHappiness = Math.min(100, happiness + (isSulky || isDozing ? 42 : 24));
        nextSatiety = Math.min(100, satiety + 6);
        nextEmote = 'cuddle';
        badgeText = isSulky ? '♥ Hết giận!' : '♥ Êm quá đi!';
        caption = isSulky
          ? 'Được xoa đầu là hết giận ngay, học tiếp nha!'
          : `${companion.companionName} nheo mắt cạ đầu thích thú!`;
        playAssistantChime('celebrate', false);
      } else if (action === 'dance') {
        nextDances = Math.max(0, nextDances - 1);
        nextHappiness = Math.min(100, happiness + (isDozing ? 26 : 18));
        nextSatiety = Math.min(100, satiety + 4);
        nextEmote = 'dance';
        badgeText = '♪ Nhảy vui!';
        caption = `${companion.companionName} xoay vòng nhảy múa tưng bừng!`;
        shouldJumpSpin = true;
        playAssistantChime('dance', false);
      } else {
        nextHappiness = Math.min(28, Math.max(22, happiness - 38));
        nextEmote = 'sulky';
        badgeText = '☁ Dỗi rồi!';
        caption = 'Hứ! Học từ hoặc thắng Thách đố để dỗ mình nha!';
        playAssistantChime('sulky', false);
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
    playAssistantChime('greet', false);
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
      playAssistantChime('think', false);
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
    playAssistantChime('celebrate', false);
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
      playAssistantChime('greet', false);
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

  const handleAskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = askDraft.trim();
    if (!trimmed) {
      openAssistantPanel('chat');
      return;
    }
    setAskDraft('');
    openAssistantPanel('chat', trimmed);
  };

  const liveLine = petCaption || briefing.line;

  const statusDotClass =
    activeStateFx === 'sulky' || isSulky
      ? 'bg-[#EF4444]'
      : activeStateFx === 'nap' || isDozing
      ? 'bg-[#6366F1]'
      : activeStateFx === 'feed'
      ? 'bg-[#F59E0B]'
      : activeStateFx === 'pet'
      ? 'bg-[#F43F5E]'
      : activeStateFx === 'dance'
      ? 'bg-[#8B5CF6]'
      : 'bg-[#10B981]';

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

  return (
    <section
      id="companion-hub"
      aria-label="Thế giới 3D và trợ lý học tập Bubo"
      className="relative w-full min-h-[calc(100dvh-108px)] md:min-h-[calc(100dvh-64px)] lg:h-[calc(100dvh-64px)] overflow-hidden bg-[#BAE6FD] flex flex-col justify-between"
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
          hidePortalBadges={Boolean(quickChallenge || editingBuddy)}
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

      {/* SPATIAL HUD LAYER (No backdrop-blur over WebGL; unobstructed center) */}
      <div className="relative z-20 pointer-events-none flex-1 flex flex-col justify-between gap-3 p-3 sm:p-4 lg:p-5 bg-[#EFF8FF] lg:bg-transparent">
        {/* Top Spatial Wings: Left Conversational Assistant + Right StatusRing & Primary Mission */}
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
          {/* TOP-LEFT WING: Bubo Conversational Assistant + Inline Ask Input */}
          <div className="pointer-events-auto w-full lg:w-[356px] xl:w-[380px] bg-white/95 border border-[#BAE6FD] rounded-3xl p-3.5 sm:p-4 shadow-lg space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${statusDotClass}`} />
                <span className="font-display text-base font-extrabold text-[#0F2744] truncate">
                  {companion.companionName}
                </span>
                <span className="text-[11px] font-bold text-[#0284C7] whitespace-nowrap shrink-0 tabular-nums">
                  {companionMeta.speciesLabel} · Lv.{companionStage.stage.level}
                </span>
                {syncing && <span className="text-[10px] text-[#64748B]">· Lưu</span>}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => speakEnglish(briefing.spokenLine)}
                  title="Nghe lời chào tiếng Anh"
                  aria-label="Nghe lời chào của Bubo"
                  className="p-1.5 rounded-xl bg-[#EFF6FF] border border-[#BAE6FD] text-[#0284C7] hover:bg-[#E0F2FE] transition-colors"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowShortcutsHint((v) => !v)}
                  title="Phím tắt 3D"
                  aria-label="Phím tắt điều khiển 3D"
                  className={`p-1.5 rounded-xl border transition-colors ${
                    showShortcutsHint
                      ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                      : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:border-[#0EA5E9]'
                  }`}
                >
                  <Keyboard className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleOpenBuddyEditor}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-[#0F2744] bg-[#F8FAFC] border border-[#CBD5E1] hover:border-[#0EA5E9] rounded-xl transition-colors whitespace-nowrap"
                >
                  <Pencil className="w-3 h-3" />
                  <span>{editingBuddy ? 'Đóng' : 'Đổi bạn'}</span>
                </button>
              </div>
            </div>

            <div className="bg-[#F0F9FF] border border-[#BAE6FD] rounded-2xl p-3 space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold text-[#0369A1]">
                <span className="truncate">{briefing.headline}</span>
                <span className="text-[#475569] font-semibold shrink-0">{statusLabel}</span>
              </div>
              <p className="text-xs sm:text-[13px] font-semibold text-[#0F2744] leading-relaxed">
                {liveLine}
              </p>
            </div>

            {/* Direct Inline Ask Bubo Input + 2 Quick Starter Prompts */}
            <form onSubmit={handleAskSubmit} className="flex items-center gap-1.5">
              <input
                type="text"
                value={askDraft}
                onChange={(e) => setAskDraft(e.target.value)}
                placeholder={`Hỏi ${companion.companionName} bất cứ điều gì...`}
                aria-label={`Hỏi trợ lý ${companion.companionName}`}
                className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#0F2744] placeholder:text-[#64748B] focus:outline-none focus:border-[#0284C7] focus:bg-white"
              />
              <button
                type="submit"
                aria-label="Gửi câu hỏi cho Bubo"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Hỏi</span>
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => openAssistantPanel('chat', 'Hôm nay mình nên ôn từ nào trước?')}
                className="px-2.5 py-1 text-[11px] font-bold text-[#0369A1] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] rounded-xl transition-colors"
              >
                Ôn từ nào hôm nay?
              </button>
              <button
                type="button"
                onClick={() => openAssistantPanel('chat', 'Gợi ý cho mình 1 Mini Game vui nhé!')}
                className="px-2.5 py-1 text-[11px] font-bold text-[#6D28D9] bg-[#F5F3FF] hover:bg-[#EDE9FE] border border-[#DDD6FE] rounded-xl transition-colors"
              >
                Chơi game gì vui?
              </button>
              {role === 'teacher' && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-[#0369A1] bg-white border border-[#BAE6FD] hover:bg-[#E0F2FE] rounded-xl transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  <span>Góc Cô giáo</span>
                </button>
              )}
            </div>
          </div>

          {/* TOP-RIGHT WING: Compact StatusRing + Single Primary Guidance CTA */}
          <div className="pointer-events-auto w-full lg:w-[356px] xl:w-[380px] flex flex-col gap-2.5">
            <div className="bg-white/95 border border-[#BAE6FD] rounded-3xl p-3.5 shadow-lg">
              <StatusRing stats={ringStats} compact />
            </div>

            <div className="relative overflow-hidden rounded-3xl p-4 bg-gradient-to-br from-[#0284C7] via-[#1769AA] to-[#4338CA] text-white shadow-lg space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-bold">
                <span className="text-sky-100 truncate">
                  {activeClassName ? `Lớp ${activeClassName}` : 'Nhiệm vụ tiếp theo'}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="tabular-nums bg-[#FDE047] text-[#78350F] px-2 py-0.5 rounded-lg font-extrabold">
                    +{guidance.rewardXpHint} XP
                  </span>
                  {guidance.urgentNote && (
                    <span className="inline-flex items-center gap-1 bg-[#FEE2E2] text-[#991B1B] px-2 py-0.5 rounded-lg font-extrabold">
                      <AlertCircle className="w-3 h-3 shrink-0" />
                      <span>{guidance.urgentNote}</span>
                    </span>
                  )}
                </div>
              </div>

              <div>
                <h1 className="font-display text-base sm:text-lg font-extrabold text-white leading-snug">
                  {guidance.headline}
                </h1>
                <p className="text-xs text-sky-100 font-medium line-clamp-2 mt-0.5 leading-relaxed">
                  {guidance.message}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={onPrimaryGuidanceAction}
                  disabled={authLoading}
                  className="atelier-btn-shimmer flex-1 group inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold text-[#0F2744] bg-[#FACC15] hover:bg-[#FDE047] rounded-2xl shadow-sm transition-all whitespace-nowrap disabled:opacity-60"
                >
                  <span>{guidance.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </button>

                {(guidance.actionKind === 'signin' || guidance.actionKind === 'focus-join') && (
                  <button
                    type="button"
                    onClick={() => onSwitchTab('games')}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold text-[#0F2744] bg-[#FEF3C7] hover:bg-[#FDE68A] rounded-2xl transition-colors whitespace-nowrap shrink-0"
                  >
                    <Gamepad2 className="w-3.5 h-3.5 text-[#B45309]" />
                    <span>Vào khu chơi</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* CENTER OVERLAYS ON DEMAND (Shortcuts / Buddy Picker / Quick Challenge) */}
        {showShortcutsHint && !editingBuddy && !quickChallenge && (
          <div className="pointer-events-auto mx-auto max-w-2xl bg-[#EEF2FF] border-2 border-[#C7D2FE] rounded-2xl px-4 py-2.5 text-[11px] text-[#1E1B4B] flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 shadow-lg">
            <span className="font-extrabold">Phím tắt 3D:</span>
            <span>
              <kbd className="px-1.5 py-0.5 font-mono font-bold bg-white border border-[#C7D2FE] rounded">
                Q / E
              </kbd>{' '}
              Xoay Bubo
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 font-mono font-bold bg-white border border-[#C7D2FE] rounded">
                J
              </kbd>{' '}
              Nhảy xoay
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 font-mono font-bold bg-white border border-[#C7D2FE] rounded">
                1–6
              </kbd>{' '}
              Biểu cảm
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 font-mono font-bold bg-white border border-[#C7D2FE] rounded">
                Kéo chuột
              </kbd>{' '}
              Xoay đảo 3D
            </span>
            <button
              type="button"
              onClick={() => setShowShortcutsHint(false)}
              className="p-0.5 text-[#4338CA] hover:text-[#1E1B4B]"
              aria-label="Đóng phím tắt"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {editingBuddy && (
          <form
            onSubmit={handleSaveBuddy}
            className="pointer-events-auto mx-auto w-full max-w-lg bg-white/97 border-2 border-[#7DD3FC] rounded-3xl p-4 sm:p-5 shadow-2xl space-y-4 atelier-card-enter"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-extrabold text-[#0F2744]">
                Chọn bạn đồng hành 3D
              </h2>
              <button
                type="button"
                onClick={() => setEditingBuddy(false)}
                aria-label="Đóng chọn bạn"
                className="p-1 text-[#64748B] hover:text-[#0F2744] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {(['owl', 'fox', 'dragon'] as CompanionType[]).map((typeKey) => {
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
                    className={`p-3 rounded-2xl border-2 flex flex-col items-center text-center gap-2 transition-all ${
                      selected
                        ? `${info.softBgClass} border-[#0284C7] text-[#0F2744] shadow-xs scale-[1.02]`
                        : 'bg-white border-[#E2E8F0] hover:border-[#7DD3FC]'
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
                className="flex-1 px-3.5 py-2 text-sm bg-white border-2 border-[#CBD5E1] rounded-xl focus:border-[#0284C7] outline-none"
              />
              <button
                type="submit"
                className="px-5 py-2 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl transition-all whitespace-nowrap shrink-0"
              >
                Lưu bạn mới
              </button>
            </div>
          </form>
        )}

        {quickChallenge && (
          <div className="pointer-events-auto mx-auto w-full max-w-xl bg-white/97 border-2 border-[#F59E0B] rounded-3xl p-4 sm:p-5 shadow-2xl space-y-3 atelier-card-enter">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0369A1] min-w-0 truncate">
                <Sparkles className="w-4 h-4 text-[#F59E0B] shrink-0" />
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
                className="p-1 text-[#64748B] hover:text-[#0F2744] rounded-lg shrink-0"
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
                className="p-2 rounded-xl bg-[#0EA5E9] text-white hover:bg-[#0284C7] shadow-xs shrink-0"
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
                    className={`px-3 py-2.5 text-xs font-bold rounded-xl border-2 transition-all text-center truncate ${
                      fb
                        ? isTarget
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                          : isChosen
                          ? 'bg-rose-50 border-rose-400 text-rose-700'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8]'
                        : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-[#0EA5E9] hover:bg-[#E0F2FE] text-[#0F2744]'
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
        <div className="pointer-events-auto mx-auto w-full max-w-5xl flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-extrabold text-[#0F2744] bg-white/95 border border-[#BAE6FD] hover:border-[#0284C7] rounded-xl shadow-sm transition-colors"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>Mở thanh điều khiển Bubo</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>Thu gọn bảng · Ngắm thế giới 3D</span>
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div className="w-full bg-white/95 border border-[#BAE6FD] rounded-3xl px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-xl space-y-2.5">
              {/* Row 1: Mood/Hunger Gauges + Care Actions + Camera Angles */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <div className="grid grid-cols-2 gap-3 lg:w-64 shrink-0">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#334155] mb-1">
                      <span className="inline-flex items-center gap-1">
                        <Heart
                          className={`w-3 h-3 ${
                            happiness < PET_DOZE_THRESHOLD
                              ? 'text-[#6366F1]'
                              : isSulky
                              ? 'text-[#EF4444]'
                              : 'text-[#10B981] fill-[#10B981]/20'
                          }`}
                        />
                        <span>{happiness < PET_DOZE_THRESHOLD ? 'Buồn ngủ' : 'Vui vẻ'}</span>
                      </span>
                      <span className="tabular-nums text-[#0F2744]">{happiness}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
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

                  <div>
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#334155] mb-1">
                      <span className="inline-flex items-center gap-1">
                        <Cookie
                          className={`w-3 h-3 ${
                            satiety < PET_DOZE_THRESHOLD ? 'text-[#EF4444]' : 'text-[#F59E0B]'
                          }`}
                        />
                        <span>{satiety < PET_DOZE_THRESHOLD ? 'Đói lả' : 'No bụng'}</span>
                      </span>
                      <span className="tabular-nums text-[#0F2744]">{satiety}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          satiety < PET_DOZE_THRESHOLD ? 'bg-[#EF4444]' : 'bg-[#F59E0B]'
                        }`}
                        style={{ width: `${satiety}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Care Buttons */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCareButtonClick('feed')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-xl border transition-all whitespace-nowrap ${
                      treats > 0
                        ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#92400E] hover:bg-[#FDE68A]'
                        : 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309] hover:bg-[#FEF3C7]'
                    }`}
                  >
                    <Cookie className="w-3.5 h-3.5 text-[#D97706]" />
                    <span>Cho ăn ({treats})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCareButtonClick('pet')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-xl border transition-all whitespace-nowrap ${
                      pats > 0
                        ? 'bg-[#FFE4E6] border-[#F43F5E] text-[#9F1239] hover:bg-[#FECDD3]'
                        : 'bg-[#FFF1F2] border-[#FDA4AF] text-[#BE123C] hover:bg-[#FFE4E6]'
                    }`}
                  >
                    <Heart className="w-3.5 h-3.5 text-[#E11D48]" />
                    <span>
                      {isSulky ? 'Dỗ giận' : 'Xoa đầu'} ({pats})
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCareButtonClick('dance')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-xl border transition-all whitespace-nowrap ${
                      dances > 0
                        ? 'bg-[#EDE9FE] border-[#8B5CF6] text-[#5B21B6] hover:bg-[#DDD6FE]'
                        : 'bg-[#F5F3FF] border-[#C4B5FD] text-[#6D28D9] hover:bg-[#EDE9FE]'
                    }`}
                  >
                    <Music className="w-3.5 h-3.5 text-[#7C3AED]" />
                    <span>Nhảy ({dances})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => launchChallenge('random')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#F59E0B] to-[#EA580C] hover:brightness-105 rounded-xl shadow-xs whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Thách đố</span>
                  </button>

                  {!isSulky && !isDozing && (
                    <button
                      type="button"
                      onClick={() => executeCareAnimation('tease')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[#FEE2E2] border border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FECACA] rounded-xl transition-colors whitespace-nowrap"
                    >
                      <Frown className="w-3.5 h-3.5" />
                      <span>Chọc</span>
                    </button>
                  )}
                </div>

                {/* Camera Angle Presets + Assistant Drawer Shortcuts */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <div
                    role="group"
                    aria-label="Góc nhìn 3D"
                    className="inline-flex items-center gap-0.5 p-0.5 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#0284C7] mx-1.5 shrink-0" />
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
                        className={`px-2 py-1 text-[11px] font-bold rounded-lg transition-colors whitespace-nowrap ${
                          cameraPreset === cam.id
                            ? 'bg-[#0284C7] text-white'
                            : 'text-[#334155] hover:bg-white'
                        }`}
                      >
                        {cam.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => openAssistantPanel('chat')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Trò chuyện</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openAssistantPanel('memory')}
                    title="Xem & chỉnh những gì Bubo nhớ về mình"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#5B21B6] bg-[#F5F3FF] hover:bg-[#EDE9FE] border border-[#DDD6FE] rounded-xl whitespace-nowrap"
                  >
                    <Brain className="w-3.5 h-3.5" />
                    <span>Nhớ</span>
                  </button>
                </div>
              </div>

              {/* Row 2: Direct Minigames & Quick Spaces Dock */}
              <div className="pt-2 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-extrabold text-[#475569] mr-0.5 whitespace-nowrap">
                    Chơi cùng {companion.companionName}:
                  </span>
                  {MINIGAME_DOCK_ITEMS.map((g) => {
                    const Icon = g.icon;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => launchMinigame(g.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-xl border transition-all whitespace-nowrap ${g.accentClass}`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{g.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Mobile quick space links when projected 3D portal tags are hidden on <640px */}
                <div className="flex sm:hidden items-center gap-1.5 w-full pt-1">
                  <button
                    type="button"
                    onClick={() => onSwitchTab('classroom')}
                    className="flex-1 py-1.5 text-[11px] font-bold text-[#0369A1] bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl"
                  >
                    Lớp học
                  </button>
                  <button
                    type="button"
                    onClick={() => onSwitchTab('grammar')}
                    className="flex-1 py-1.5 text-[11px] font-bold text-[#065F46] bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl"
                  >
                    Ngữ pháp
                  </button>
                  <button
                    type="button"
                    onClick={() => onSwitchTab('games')}
                    className="flex-1 py-1.5 text-[11px] font-bold text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl"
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
