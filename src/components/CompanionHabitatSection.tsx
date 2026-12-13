import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Cookie,
  Flame,
  Frown,
  Heart,
  Keyboard,
  MessageCircle,
  Music,
  Pencil,
  Plus,
  Shield,
  Sparkles,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import { DEFAULT_DECKS, VocabItem } from '../data/flyersDecks';
import {
  COMPANION_CATALOG,
  COMPANION_STAGES,
  CompanionGuidance,
  diffDaysBetweenKeys,
  getCompanionStage,
  getEffectiveStreakInfo,
  getLocalDateKey,
  recordVocabSignal,
} from '../utils/companion';
import {
  UNLOCK_DRAGON_SESSIONS,
  UNLOCK_FOX_SESSIONS,
  readTutorSession,
  unlockedSpecies,
} from '../utils/companionTutor';
import {
  pickSrsWeightedChallengeTarget,
  recordSrsReview,
} from '../utils/vocabSrs';
import { CloudCompanionState, CompanionType, UserRole } from '../utils/firestoreSync';
import { Assistant3DEmote } from '../three/companionBuilder';
import { playAssistantChime } from '../utils/assistantAudio';
import { speakEnglish } from '../utils/speech';
import {
  HERO_SLOT_ID,
  PET_CARE_SYNC_EVENT,
  PET_DOZE_THRESHOLD,
  PET_SHORTCUT_COMMAND_EVENT,
  PET_STAGE_OWNER_EVENT,
  PetShortcutCommand,
  PetStageOwner,
  PetStatusSnapshot,
  getPetStageOwner,
  grantPetCareRewards,
  openAssistantPanel,
  readPetStatus,
  setPetStageOwner,
  stepPetInactivityDecay,
  writePetStatus,
} from '../utils/petBridge';
import { Companion3DCanvas } from './Companion3DCanvas';
import { CompanionMascot } from './CompanionMascot';
import { assetUrl } from '../utils/assetUrl';
import petMeadowArtAsset from '../assets/images/pet_meadow_art_1797078496581.jpg';

const petMeadowArt = assetUrl(petMeadowArtAsset);

interface CompanionHabitatSectionProps {
  uid?: string;
  companion: CloudCompanionState;
  guidance: CompanionGuidance;
  activeClassName?: string;
  vocabPool?: VocabItem[];
  role: UserRole;
  authLoading: boolean;
  syncing: boolean;
  onUpdateCompanionProfile: (type: CompanionType, name: string) => void;
  onPrimaryAction: () => void;
  onOpenClassroomTab?: () => void;
  onAwardChallengeXp?: (xpAmount: number, taskId: string) => void;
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

const WEEKDAY_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function buildLastSevenDays(
  lastActiveDate: string,
  displayStreak: number,
  activeToday: boolean
): Array<{ key: string; label: string; isToday: boolean; lit: boolean }> {
  const today = new Date();
  const todayKey = getLocalDateKey(today);
  const days: Array<{ key: string; label: string; isToday: boolean; lit: boolean }> = [];

  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const key = getLocalDateKey(d);
    const isToday = offset === 0;
    let lit = false;

    if (displayStreak > 0 && lastActiveDate) {
      if (activeToday) {
        lit = offset < displayStreak;
      } else {
        const gapFromToday = diffDaysBetweenKeys(lastActiveDate, todayKey);
        if (gapFromToday >= 1) {
          lit = offset >= gapFromToday && offset < gapFromToday + displayStreak;
        }
      }
    }

    days.push({
      key,
      label: isToday ? 'Nay' : WEEKDAY_VI[d.getDay()],
      isToday,
      lit,
    });
  }

  return days;
}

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
  guidance,
  activeClassName,
  vocabPool,
  role,
  authLoading,
  syncing,
  onUpdateCompanionProfile,
  onPrimaryAction,
  onOpenClassroomTab,
  onAwardChallengeXp,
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
  const initialIsDozing =
    initialPet.happiness < PET_DOZE_THRESHOLD || initialPet.satiety < PET_DOZE_THRESHOLD;
  const [heroEmote, setHeroEmote] = useState<Assistant3DEmote>(() =>
    initialIsDozing ? 'nap' : initialPet.happiness < 35 ? 'sulky' : 'wave'
  );
  const [activeStateFx, setActiveStateFx] = useState<HabitatStateFx>(() =>
    initialIsDozing ? 'nap' : initialPet.happiness < 35 ? 'sulky' : 'idle'
  );
  const [heroFacingYaw, setHeroFacingYaw] = useState(-0.12);
  const [heroReactionNonce, setHeroReactionNonce] = useState(0);
  const [showShortcutsHint, setShowShortcutsHint] = useState(false);
  const heroEmoteResetRef = useRef<number | null>(null);
  const challengeNextTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (challengeNextTimerRef.current) window.clearTimeout(challengeNextTimerRef.current);
    };
  }, []);

  const companionStage = useMemo(() => getCompanionStage(companion.xp), [companion.xp]);
  const streakInfo = useMemo(() => getEffectiveStreakInfo(companion), [companion]);
  const companionMeta = COMPANION_CATALOG[companion.companionType];
  const isDozing = happiness < PET_DOZE_THRESHOLD || satiety < PET_DOZE_THRESHOLD;
  const isSulky = !isDozing && happiness < 35;
  // Species unlock dựa trên số buổi học tutor hoàn thành — re-read khi mở editor
  const tutorSessionsDone = useMemo(() => readTutorSession().completedSessions, [editingBuddy]);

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

  // Periodic decay of Happiness & Satiety when idle without replenishing actions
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
          setHeroFacingYaw(-0.12);
          const latest = readPetStatus();
          const rest = resolveRestAppearance(latest.happiness, latest.satiety);
          setHeroEmote(rest.emote);
          setActiveStateFx(rest.fx);
          setPetCaption('Đã về tư thế chuẩn!');
          break;
        }
        case 'emote-wave':
          setHeroEmote('wave');
          setPetCaption('Xin chào cậu!');
          playAssistantChime('greet', false);
          scheduleReset(2600);
          break;
        case 'emote-dance':
          setHeroEmote('dance');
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
  }, []);

  const sevenDays = useMemo(
    () =>
      buildLastSevenDays(
        companion.lastActiveDate,
        streakInfo.displayStreak,
        streakInfo.activeToday
      ),
    [companion.lastActiveDate, streakInfo.displayStreak, streakInfo.activeToday]
  );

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
        // Keep tease at 26% (20–34% triggers sulky, while <20% from decay triggers ngủ gật)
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
        : `${companion.companionName} vẫy tay chào cậu đó!`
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

    // At 0 turns, do NOT execute the action; require winning Thách đố first!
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

  const ringRadius = 28;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (companionStage.progressPercent / 100) * ringCircumference;

  const liveLine =
    petCaption ||
    (isDozing
      ? `${companion.companionName} tụt dưới 20% và đang ngủ gật rồi! Cho ăn hoặc xoa đầu để đánh thức nha.`
      : isSulky
      ? `${companion.companionName} đang giận dỗi...`
      : satiety < 40
      ? `${companion.companionName} hơi đói rồi!`
      : `Học bài & thách đố để chăm ${companion.companionName} nha!`);

  return (
    <section
      id="companion-hub"
      aria-label="Ngôi nhà thú cưng 3D"
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
    >
      {/* Left: Vibrant Centerpiece 3D Virtual Pet Habitat */}
      <div className="lg:col-span-7 relative overflow-hidden bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFF9EB] border-2 border-[#C7E2FA] rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-sm">
        {/* Top Clean Metadata & Colorful Actions */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold min-w-0">
            <span className="font-display text-lg font-extrabold text-[#0F2744] truncate">
              {companion.companionName}
            </span>
            <span className="text-[#94A3B8]">·</span>
            <span className="text-[#0284C7] font-bold whitespace-nowrap">
              {companionMeta.speciesLabel} · Cấp {companionStage.stage.level}
            </span>
            {syncing && <span className="text-[#64748B]">· Đang lưu</span>}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => openAssistantPanel('chat')}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all duration-150 hover:-translate-y-0.5 whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Trò chuyện</span>
            </button>
            <button
              type="button"
              onClick={() => launchChallenge('random')}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#F59E0B] to-[#EA580C] hover:brightness-105 rounded-xl shadow-xs transition-all duration-150 hover:-translate-y-0.5 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Thách đố</span>
            </button>
            <button
              type="button"
              onClick={() => setShowShortcutsHint((v) => !v)}
              title="Xem phím tắt điều khiển nhân vật 3D"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap ${
                showShortcutsHint
                  ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                  : 'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE] hover:bg-[#E0E7FF]'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Phím tắt</span>
            </button>
            <button
              type="button"
              onClick={handleOpenBuddyEditor}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#1E293B] bg-white border border-[#CBD5E1] hover:border-[#0EA5E9] hover:text-[#0369A1] rounded-xl transition-colors whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>{editingBuddy ? 'Đóng' : 'Đổi bạn'}</span>
            </button>
          </div>
        </div>

        {showShortcutsHint && !editingBuddy && (
          <div className="relative z-10 bg-[#EEF2FF] border border-[#C7D2FE] rounded-2xl px-3.5 py-2.5 text-[11px] text-[#312E81] flex flex-wrap items-center gap-x-4 gap-y-1.5 atelier-card-enter">
            <span className="font-bold text-[#1E1B4B]">Điều khiển nhanh:</span>
            <span>
              <kbd className="px-1.5 py-0.5 font-mono font-bold bg-white border border-[#C7D2FE] rounded text-[#3730A3]">
                W A S D
              </kbd>{' '}
              Bước ra đi dạo
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 font-mono font-bold bg-white border border-[#C7D2FE] rounded text-[#3730A3]">
                Q / E
              </kbd>{' '}
              Xoay trái/phải
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 font-mono font-bold bg-white border border-[#C7D2FE] rounded text-[#3730A3]">
                J
              </kbd>{' '}
              Nhảy xoay vòng
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 font-mono font-bold bg-white border border-[#C7D2FE] rounded text-[#3730A3]">
                1–6
              </kbd>{' '}
              Vẫy · Nhảy · Mừng · Nghĩ · Dỗi · Vui
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 font-mono font-bold bg-white border border-[#C7D2FE] rounded text-[#3730A3]">
                C / R / M
              </kbd>{' '}
              Đố từ · Về góc · Âm thanh
            </span>
          </div>
        )}

        {editingBuddy ? (
          <form onSubmit={handleSaveBuddy} className="relative z-10 space-y-4 py-2">
            <div className="grid grid-cols-3 gap-3">
              {(['owl', 'fox', 'dragon'] as CompanionType[]).map((typeKey) => {
                const info = COMPANION_CATALOG[typeKey];
                const selected = draftBuddyType === typeKey;
                const locked = !unlockedSpecies(tutorSessionsDone).includes(typeKey);
                const milestone =
                  typeKey === 'fox'
                    ? UNLOCK_FOX_SESSIONS
                    : typeKey === 'dragon'
                      ? UNLOCK_DRAGON_SESSIONS
                      : 0;
                return (
                  <button
                    key={typeKey}
                    type="button"
                    disabled={locked}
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
                      locked
                        ? 'bg-[#F8FAFC] border-[#E2E8F0] opacity-60 cursor-not-allowed'
                        : selected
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
                    {locked && (
                      <span className="text-[10px] font-bold text-[#94A3B8]">
                        🔒 Hoàn thành {milestone} buổi học
                      </span>
                    )}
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
                className="flex-1 px-3.5 py-2.5 text-sm bg-white border-2 border-[#CBD5E1] rounded-xl focus:border-[#0284C7] outline-none"
              />
              <button
                type="submit"
                className="px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl transition-all whitespace-nowrap shrink-0 shadow-xs"
              >
                Lưu bạn mới
              </button>
            </div>
          </form>
        ) : (
          <div className="relative z-10 flex flex-col gap-3.5">
            {/* Interactive Storybook Meadow 3D Stage with Per-State Visual FX */}
            <div
              className={`relative w-full h-64 sm:h-72 lg:h-[300px] rounded-3xl overflow-hidden flex items-center justify-center border-2 shadow-inner transition-colors duration-500 ${
                activeStateFx === 'nap'
                  ? 'bg-[#C7D2FE] border-[#818CF8]'
                  : isSulky || activeStateFx === 'sulky'
                  ? 'bg-[#CBD5E1] border-[#94A3B8]'
                  : 'bg-[#BAE6FD] border-[#7DD3FC]'
              }`}
            >
              {/* Rich Watercolor Storybook Landscape Artwork */}
              <img
                src={petMeadowArt}
                alt=""
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 w-full h-full object-cover object-center transition-all duration-700 ${
                  activeStateFx === 'nap'
                    ? 'brightness-75 saturate-75 hue-rotate-[200deg]'
                    : isSulky || activeStateFx === 'sulky'
                    ? 'brightness-90 saturate-50 contrast-95'
                    : 'brightness-100 saturate-105'
                }`}
              />

              {/* Subtle Soft Sky-Tint Vignette for Crisp Character Separation */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 transition-colors duration-500 ${
                  activeStateFx === 'nap'
                    ? 'bg-indigo-950/35'
                    : isSulky || activeStateFx === 'sulky'
                    ? 'bg-slate-900/22'
                    : activeStateFx === 'feed'
                    ? 'bg-amber-300/12'
                    : activeStateFx === 'pet'
                    ? 'bg-rose-300/12'
                    : activeStateFx === 'dance'
                    ? 'bg-violet-400/12'
                    : 'bg-sky-200/8'
                }`}
              />

              {/* Ambient Animated SVG Sky & Meadow Layer (Sunbeams, Hot-Air Balloon, Butterflies, Sparkles) */}
              <svg
                viewBox="0 0 400 220"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                {!isSulky && activeStateFx !== 'sulky' && activeStateFx !== 'nap' && (
                  <>
                    {/* Rotating Gentle Sunbeams */}
                    <g transform="translate(222 54)">
                      <g className="atelier-sun-spin" opacity="0.32">
                        <line x1="-42" y1="0" x2="42" y2="0" stroke="#FEF08A" strokeWidth="3" strokeLinecap="round" />
                        <line x1="0" y1="-42" x2="0" y2="42" stroke="#FEF08A" strokeWidth="3" strokeLinecap="round" />
                        <line x1="-30" y1="-30" x2="30" y2="30" stroke="#FDE047" strokeWidth="2.5" strokeLinecap="round" />
                        <line x1="-30" y1="30" x2="30" y2="-30" stroke="#FDE047" strokeWidth="2.5" strokeLinecap="round" />
                      </g>
                    </g>

                    {/* Floating Hot-Air Balloon in Left Sky */}
                    <g className="atelier-balloon-bob" transform="translate(76 48)">
                      <line x1="-4" y1="12" x2="-2" y2="19" stroke="#78350F" strokeWidth="0.9" />
                      <line x1="4" y1="12" x2="2" y2="19" stroke="#78350F" strokeWidth="0.9" />
                      <rect x="-3.5" y="19" width="7" height="5" rx="1.2" fill="#D97706" />
                      <ellipse cx="0" cy="4" rx="10" ry="11.5" fill="#FB7185" />
                      <ellipse cx="0" cy="4" rx="5.5" ry="11.5" fill="#FDE047" />
                      <ellipse cx="0" cy="4" rx="1.8" ry="11.5" fill="#38BDF8" />
                    </g>

                    {/* Fluttering Butterflies Over Meadow Flowers */}
                    <g className="atelier-butterfly-flight" transform="translate(88 158)">
                      <g className="atelier-butterfly-wings">
                        <ellipse cx="-3.5" cy="-1.5" rx="3.8" ry="2.8" fill="#F472B6" />
                        <ellipse cx="3.5" cy="-1.5" rx="3.8" ry="2.8" fill="#F472B6" />
                        <ellipse cx="-2.5" cy="2" rx="2.6" ry="2" fill="#FBCFE8" />
                        <ellipse cx="2.5" cy="2" rx="2.6" ry="2" fill="#FBCFE8" />
                      </g>
                      <line x1="0" y1="-3" x2="0" y2="3" stroke="#4C1D95" strokeWidth="1" />
                    </g>

                    <g className="atelier-butterfly-flight-alt" transform="translate(308 164)">
                      <g className="atelier-butterfly-wings">
                        <ellipse cx="-3.5" cy="-1.5" rx="3.8" ry="2.8" fill="#38BDF8" />
                        <ellipse cx="3.5" cy="-1.5" rx="3.8" ry="2.8" fill="#38BDF8" />
                        <ellipse cx="-2.5" cy="2" rx="2.6" ry="2" fill="#FDE047" />
                        <ellipse cx="2.5" cy="2" rx="2.6" ry="2" fill="#FDE047" />
                      </g>
                      <line x1="0" y1="-3" x2="0" y2="3" stroke="#1E3A8A" strokeWidth="1" />
                    </g>

                    {/* Twinkling Starlight Sparkles */}
                    <path
                      d="m146 66 2 4.2 4.6.6-3.3 3.2.8 4.6-4.1-2.2-4.1 2.2.8-4.6-3.3-3.2 4.6-.6 2-4.2Z"
                      fill="#FEF08A"
                      className="atelier-twinkle"
                    />
                    <path
                      d="m286 58 1.8 3.6 4 .6-2.9 2.8.7 4-3.6-1.9-3.6 1.9.7-4-2.9-2.8 4-.6 1.8-3.6Z"
                      fill="#FFFFFF"
                      className="atelier-twinkle-delayed"
                    />
                  </>
                )}

                {/* Grassy Contact Shadow Platform under Character */}
                <ellipse
                  cx="200"
                  cy="182"
                  rx="62"
                  ry="12"
                  fill={isSulky ? '#334155' : '#14532D'}
                  opacity="0.28"
                />
              </svg>

              {/* Distinct Per-State Status Effect Layer */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-15 overflow-hidden">
                {activeStateFx === 'feed' && (
                  <>
                    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-56 h-56 rounded-full bg-amber-300/25 blur-xl" />
                    <span className="atelier-float absolute left-[28%] top-[30%] text-lg text-[#F59E0B] drop-shadow-xs">
                      ★
                    </span>
                    <span className="atelier-float-delayed absolute right-[28%] top-[24%] text-xl text-[#FBBF24] drop-shadow-xs">
                      🍪
                    </span>
                    <span className="atelier-twinkle absolute left-[35%] bottom-[32%] text-base text-[#F59E0B]">
                      ✦
                    </span>
                    <span className="atelier-twinkle-delayed absolute right-[33%] bottom-[28%] text-base text-[#EA580C]">
                      ★
                    </span>
                  </>
                )}

                {activeStateFx === 'pet' && (
                  <>
                    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-56 h-56 rounded-full bg-rose-400/22 blur-xl" />
                    <span className="atelier-float absolute left-[29%] top-[28%] text-xl text-[#F43F5E] drop-shadow-xs">
                      ♥
                    </span>
                    <span className="atelier-float-delayed absolute right-[29%] top-[24%] text-2xl text-[#EC4899] drop-shadow-xs">
                      ♥
                    </span>
                    <span className="atelier-twinkle absolute left-[36%] bottom-[32%] text-base text-[#FB7185]">
                      ♥
                    </span>
                    <span className="atelier-twinkle-delayed absolute right-[36%] bottom-[34%] text-lg text-[#F43F5E]">
                      ✨
                    </span>
                  </>
                )}

                {activeStateFx === 'dance' && (
                  <>
                    <div className="absolute left-1/2 bottom-8 -translate-x-1/2 w-52 h-14 rounded-full bg-violet-400/30 blur-md" />
                    <span className="atelier-float absolute left-[26%] top-[26%] text-2xl font-bold text-[#7C3AED] drop-shadow-xs">
                      ♫
                    </span>
                    <span className="atelier-float-delayed absolute right-[27%] top-[22%] text-2xl font-bold text-[#EC4899] drop-shadow-xs">
                      ♪
                    </span>
                    <span className="atelier-twinkle absolute left-[34%] top-[56%] text-lg font-bold text-[#0EA5E9]">
                      ♩
                    </span>
                    <span className="atelier-twinkle-delayed absolute right-[34%] top-[54%] text-lg font-bold text-[#F59E0B]">
                      ♬
                    </span>
                  </>
                )}

                {activeStateFx === 'wave' && (
                  <>
                    <div className="atelier-aura-pulse absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-44 h-44 rounded-full border-2 border-[#38BDF8]/75" />
                    <span className="atelier-float absolute left-[28%] top-[26%] text-lg text-[#0284C7]">
                      ✨
                    </span>
                    <span className="atelier-float-delayed right-[28%] top-[26%] absolute text-lg text-[#0EA5E9]">
                      👋
                    </span>
                  </>
                )}

                {activeStateFx === 'nap' && (
                  <>
                    <span className="atelier-float absolute right-[30%] top-[22%] font-display text-2xl font-extrabold text-white drop-shadow-sm">
                      Z
                    </span>
                    <span className="atelier-float-delayed absolute right-[25%] top-[14%] font-display text-lg font-extrabold text-[#E0E7FF] drop-shadow-sm">
                      z
                    </span>
                    <span className="atelier-twinkle absolute left-[28%] top-[26%] text-base text-[#FDE047]">
                      ☾
                    </span>
                  </>
                )}

                {(activeStateFx === 'sulky' || isSulky) && activeStateFx !== 'nap' && (
                  <>
                    <span className="atelier-float absolute left-[29%] top-[22%] text-xl text-[#475569]">
                      ☁
                    </span>
                    <span className="atelier-twinkle absolute right-[30%] top-[24%] text-lg text-[#EF4444]">
                      💢
                    </span>
                  </>
                )}
              </div>

              {/* Live Active State Indicator (Top-Left of Stage) */}
              {!quickChallenge && (
                <div className="pointer-events-none absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/92 border border-white/80 shadow-xs text-[11px] font-extrabold text-[#0F2744]">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      activeStateFx === 'sulky' || isSulky
                        ? 'bg-[#EF4444]'
                        : activeStateFx === 'nap'
                        ? 'bg-[#6366F1]'
                        : activeStateFx === 'feed'
                        ? 'bg-[#F59E0B]'
                        : activeStateFx === 'pet'
                        ? 'bg-[#F43F5E]'
                        : activeStateFx === 'dance'
                        ? 'bg-[#8B5CF6]'
                        : 'bg-[#10B981]'
                    }`}
                  />
                  <span>
                    {activeStateFx === 'feed'
                      ? 'Đang ăn ngon'
                      : activeStateFx === 'pet'
                      ? 'Được cưng nựng'
                      : activeStateFx === 'dance'
                      ? 'Đang nhảy múa'
                      : activeStateFx === 'wave'
                      ? 'Vẫy tay chào'
                      : activeStateFx === 'nap'
                      ? 'Đang ngủ gật · Chạm để đánh thức'
                      : activeStateFx === 'sulky' || isSulky
                      ? 'Đang giận dỗi'
                      : 'Vui vẻ · Sẵn sàng'}
                  </span>
                </div>
              )}

              {burstBadge && (
                <div
                  key={burstBadge.nonce}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-4 z-20"
                >
                  <span className="atelier-pop-burst absolute left-1/2 top-0 text-xs font-extrabold text-[#B45309] bg-[#FEF3C7] border-2 border-[#F59E0B] px-3 py-1 rounded-xl shadow-sm whitespace-nowrap">
                    {burstBadge.text}
                  </span>
                </div>
              )}

              {/* Authoritative Single-Character Home Slot */}
              <div
                id={HERO_SLOT_ID}
                className="relative z-10 w-60 h-56 sm:w-68 sm:h-64 lg:w-72 lg:h-68 flex items-center justify-center"
              >
                {stageOwner === 'hero' ? (
                  <Companion3DCanvas
                    companionType={companion.companionType}
                    level={companionStage.stage.level}
                    emote={isSulky && heroEmote === 'idle' ? 'sulky' : heroEmote}
                    reactionNonce={heroReactionNonce}
                    facingYaw={heroFacingYaw}
                    trackGlobalPointer={true}
                    fallbackSize="lg"
                    ariaLabel={`Thú cưng 3D ${companion.companionName}`}
                    onCharacterClick={handleWakeOrWave}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-end h-32 pb-4 text-center">
                    <div className="w-24 h-6 rounded-full border-2 border-dashed border-[#15803D]/40 bg-white/60" />
                    <span className="mt-2 text-[11px] font-bold text-[#0F2744] bg-white/85 px-2.5 py-0.5 rounded-lg shadow-2xs">
                      Chỗ đứng của {companion.companionName}
                    </span>
                  </div>
                )}
              </div>

              {/* Compact Quick Challenge Overlay (Earned Care Rewards!) */}
              {quickChallenge && (
                <div className="absolute inset-0 z-30 bg-white/95 backdrop-blur-xs p-3.5 sm:p-4 flex flex-col justify-between gap-2 atelier-card-enter">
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

              {!quickChallenge && (
                <div className="pointer-events-none absolute bottom-3 inset-x-3 z-20 flex items-center justify-center gap-2">
                  <span className="bg-white/95 border border-[#7DD3FC] px-3.5 py-1 rounded-xl text-xs font-bold text-[#0F2744] shadow-sm whitespace-nowrap max-w-[90%] truncate">
                    {liveLine}
                  </span>
                </div>
              )}
            </div>

            {/* Pet Mood & Satiety Gauges + Earned Care Actions */}
            <div className="space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="grid grid-cols-2 gap-3 flex-1 min-w-0">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#334155] mb-1.5">
                      <span className="inline-flex items-center gap-1">
                        <Heart
                          className={`w-3.5 h-3.5 ${
                            happiness < PET_DOZE_THRESHOLD
                              ? 'text-[#6366F1]'
                              : isSulky
                              ? 'text-[#EF4444]'
                              : 'text-[#10B981] fill-[#10B981]/20'
                          }`}
                        />
                        <span>
                          {happiness < PET_DOZE_THRESHOLD
                            ? 'Buồn ngủ'
                            : isSulky
                            ? 'Đang dỗi'
                            : 'Vui vẻ'}
                        </span>
                      </span>
                      <span
                        className={`tabular-nums ${
                          happiness < PET_DOZE_THRESHOLD ? 'text-[#4F46E5]' : 'text-[#0F2744]'
                        }`}
                      >
                        {happiness}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          happiness < PET_DOZE_THRESHOLD
                            ? 'bg-gradient-to-r from-[#6366F1] to-[#818CF8]'
                            : isSulky
                            ? 'bg-gradient-to-r from-[#EF4444] to-[#F97316]'
                            : 'bg-gradient-to-r from-[#10B981] to-[#14B8A6]'
                        }`}
                        style={{ width: `${happiness}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#334155] mb-1.5">
                      <span className="inline-flex items-center gap-1">
                        <Cookie
                          className={`w-3.5 h-3.5 ${
                            satiety < PET_DOZE_THRESHOLD ? 'text-[#EF4444]' : 'text-[#F59E0B]'
                          }`}
                        />
                        <span>
                          {satiety < PET_DOZE_THRESHOLD ? 'Đói lả' : 'No bụng'}
                        </span>
                      </span>
                      <span
                        className={`tabular-nums ${
                          satiety < PET_DOZE_THRESHOLD ? 'text-[#DC2626]' : 'text-[#0F2744]'
                        }`}
                      >
                        {satiety}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          satiety < PET_DOZE_THRESHOLD
                            ? 'bg-gradient-to-r from-[#EF4444] to-[#6366F1]'
                            : 'bg-gradient-to-r from-[#F59E0B] to-[#F97316]'
                        }`}
                        style={{ width: `${satiety}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCareButtonClick('feed')}
                    title={
                      treats > 0
                        ? 'Dùng 1 Bánh sao để cho ăn'
                        : 'Thách đố nhanh hoặc học từ mới để nhận Bánh sao'
                    }
                    className={`group inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-xl border transition-all hover:-translate-y-0.5 whitespace-nowrap shrink-0 ${
                      activeStateFx === 'feed'
                        ? 'bg-[#FDE68A] border-[#D97706] text-[#78350F] ring-2 ring-[#F59E0B]/40'
                        : treats > 0
                        ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#92400E] hover:bg-[#FDE68A]'
                        : 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309] hover:bg-[#FEF3C7]'
                    }`}
                  >
                    <Cookie className="w-3.5 h-3.5 text-[#D97706] transition-transform group-hover:rotate-12" />
                    <span>Cho ăn ({treats})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCareButtonClick('pet')}
                    title={
                      pats > 0
                        ? 'Dùng 1 Lượt xoa đầu'
                        : 'Thách đố nhanh hoặc hoàn thành bài tập để nhận Lượt xoa đầu'
                    }
                    className={`group inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-xl border transition-all hover:-translate-y-0.5 whitespace-nowrap shrink-0 ${
                      activeStateFx === 'pet'
                        ? 'bg-[#FECDD3] border-[#E11D48] text-[#881337] ring-2 ring-[#F43F5E]/40'
                        : pats > 0
                        ? 'bg-[#FFE4E6] border-[#F43F5E] text-[#9F1239] hover:bg-[#FECDD3]'
                        : 'bg-[#FFF1F2] border-[#FDA4AF] text-[#BE123C] hover:bg-[#FFE4E6]'
                    }`}
                  >
                    <Heart className="w-3.5 h-3.5 text-[#E11D48] transition-transform group-hover:scale-115" />
                    <span>
                      {isSulky ? 'Dỗ giận' : 'Xoa đầu'} ({pats})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCareButtonClick('dance')}
                    title={
                      dances > 0
                        ? 'Dùng 1 Vé nhảy vui'
                        : 'Đạt chuỗi đúng hoặc thắng thách đố để nhận Vé nhảy'
                    }
                    className={`group inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-xl border transition-all hover:-translate-y-0.5 whitespace-nowrap shrink-0 ${
                      activeStateFx === 'dance'
                        ? 'bg-[#DDD6FE] border-[#7C3AED] text-[#4C1D95] ring-2 ring-[#8B5CF6]/40'
                        : dances > 0
                        ? 'bg-[#EDE9FE] border-[#8B5CF6] text-[#5B21B6] hover:bg-[#DDD6FE]'
                        : 'bg-[#F5F3FF] border-[#C4B5FD] text-[#6D28D9] hover:bg-[#EDE9FE]'
                    }`}
                  >
                    <Music className="w-3.5 h-3.5 text-[#7C3AED] transition-transform group-hover:-rotate-12" />
                    <span>Nhảy ({dances})</span>
                  </button>
                  {!isSulky && !isDozing && (
                    <button
                      type="button"
                      onClick={() => executeCareAnimation('tease')}
                      className="group inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[#FEE2E2] border border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FECACA] rounded-xl transition-all hover:-translate-y-0.5 whitespace-nowrap shrink-0"
                    >
                      <Frown className="w-3.5 h-3.5 transition-transform group-hover:scale-110" />
                      <span>Chọc</span>
                    </button>
                  )}
                </div>
              </div>

              <p className="text-[11px] font-semibold text-[#64748B]">
                Cách tăng số lượt: Học từ mới, hoàn thành Ngữ pháp/Bài tập, chơi Game hoặc thắng Thách đố (+1 lượt).
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Right: Vibrant Featured Quest + Progress Meters */}
      <div className="lg:col-span-5 bg-gradient-to-br from-[#FFFFFF] via-[#F8FBFF] to-[#FFFDF4] border-2 border-[#DBEAFE] rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-sm">
        {/* Featured Next Action Hero Card */}
        <div className="relative overflow-hidden rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-[#0284C7] via-[#1769AA] to-[#4338CA] text-white shadow-md space-y-3">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-6 -top-6 w-28 h-28 rounded-full bg-white/10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-10 -bottom-8 w-20 h-20 rounded-full bg-[#38BDF8]/20"
          />

          <div className="relative z-10 flex items-center justify-between gap-2 text-xs font-bold">
            <span className="text-sky-100 truncate">
              {activeClassName ? `Lớp ${activeClassName}` : 'Nhiệm vụ tiếp theo'}
            </span>
            <span className="tabular-nums bg-[#FDE047] text-[#78350F] px-2.5 py-0.5 rounded-lg font-extrabold shrink-0 shadow-xs">
              +{guidance.rewardXpHint} XP
            </span>
          </div>

          <h1
            className="relative z-10 font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white leading-snug"
            style={{ textWrap: 'balance' }}
          >
            {guidance.headline}
          </h1>

          {guidance.srsSummary &&
            guidance.srsSummary.dueCount > 0 &&
            guidance.actionKind !== 'srs-review' && (
              <p className="relative z-10 text-xs font-semibold text-[#FEF08A] tabular-nums">
                Nhắc lịch SRS: Còn {guidance.srsSummary.dueCount} từ sắp quên cần ôn hôm nay
              </p>
            )}

          <div className="relative z-10 flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={onPrimaryAction}
              disabled={authLoading}
              className="atelier-btn-shimmer group inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-[#0F2744] bg-[#FACC15] hover:bg-[#FDE047] rounded-xl shadow-xs transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <span>{guidance.ctaLabel}</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>

            {onOpenClassroomTab && (
              <button
                type="button"
                onClick={onOpenClassroomTab}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold text-white bg-white/16 hover:bg-white/25 border border-white/30 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-4 h-4 text-[#BAE6FD]" />
                <span>Lớp học</span>
              </button>
            )}

            {role === 'teacher' && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-bold text-[#FEF08A] hover:underline whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Góc Cô giáo</span>
              </button>
            )}
          </div>
        </div>

        {/* Visual Gradient XP Ring + 5 Colorful Stage Badges */}
        <div className="flex items-center gap-4">
          <div className="relative w-16 h-16 shrink-0">
            <svg viewBox="0 0 68 68" className="w-full h-full -rotate-90" aria-hidden="true">
              <defs>
                <linearGradient id="xpRingGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#0EA5E9" />
                  <stop offset="100%" stopColor="#6366F1" />
                </linearGradient>
              </defs>
              <circle cx="34" cy="34" r={ringRadius} fill="#F0F9FF" stroke="#DBEAFE" strokeWidth="6" />
              <circle
                cx="34"
                cy="34"
                r={ringRadius}
                fill="none"
                stroke="url(#xpRingGrad)"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-[stroke-dashoffset] duration-700 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="font-display text-xs font-extrabold text-[#1E3A8A] tabular-nums">
                Lv.{companionStage.stage.level}
              </span>
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Star className="w-4 h-4 text-[#F59E0B] fill-[#FDE047] shrink-0" />
                <span className="font-display text-xl font-extrabold text-[#0F2744] tabular-nums">
                  {companion.xp} XP
                </span>
              </div>
              <span className="text-[11px] font-bold text-[#475569] tabular-nums">
                {companionStage.stage.nextXp !== null
                  ? `+${companionStage.xpForNextLevel} lên cấp`
                  : 'Tối đa'}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1">
              {COMPANION_STAGES.map((stage) => {
                const unlocked = companion.xp >= stage.minXp;
                const isCurrent = companionStage.stage.level === stage.level;
                return (
                  <div
                    key={stage.level}
                    title={`Cấp ${stage.level}: ${stage.title}`}
                    className={`h-7 rounded-lg border flex items-center justify-center text-[11px] font-extrabold tabular-nums transition-colors ${
                      isCurrent
                        ? 'bg-gradient-to-b from-[#0EA5E9] to-[#2563EB] border-[#1D4ED8] text-white shadow-xs'
                        : unlocked
                        ? 'bg-[#DCFCE7] border-[#4ADE80] text-[#15803D]'
                        : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#64748B]'
                    }`}
                  >
                    C{stage.level}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 7-Day Flame Trail */}
        <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-[#0F2744]">Chuỗi 7 ngày</span>
            <span className="text-[#EA580C] tabular-nums">
              {streakInfo.displayStreak} ngày · Kỷ lục {companion.bestStreak}
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {sevenDays.map((day) => (
              <div
                key={day.key}
                className={`flex flex-col items-center justify-center py-1.5 rounded-xl border transition-colors ${
                  day.lit
                    ? 'bg-gradient-to-b from-[#FEF3C7] to-[#FDE68A] border-[#F59E0B] text-[#92400E] shadow-xs'
                    : day.isToday
                    ? 'bg-[#EFF6FF] border-2 border-dashed border-[#3B82F6] text-[#1D4ED8]'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
                }`}
              >
                <Flame
                  className={`w-3.5 h-3.5 ${
                    day.lit
                      ? `text-[#EA580C] fill-[#F59E0B] ${day.isToday ? 'atelier-flame-flicker' : ''}`
                      : day.isToday
                      ? 'text-[#2563EB]'
                      : 'text-[#CBD5E1]'
                  }`}
                />
                <span className="mt-0.5 text-[10px] font-bold tabular-nums">{day.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Shields + Daily Goal */}
        <div className="pt-3 border-t border-[#E2E8F0] grid grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between text-xs font-bold mb-1.5">
              <span className="text-[#0F2744]">Khiên</span>
              <span className="text-[#2563EB] tabular-nums">{companion.shields}/5</span>
            </div>
            <div className="flex items-center gap-1">
              {[0, 1, 2, 3, 4].map((slot) => {
                const hasShield = slot < companion.shields;
                return (
                  <div
                    key={slot}
                    className={`w-6 h-6 rounded-lg flex items-center justify-center border ${
                      hasShield
                        ? 'bg-gradient-to-b from-[#DBEAFE] to-[#BFDBFE] border-[#60A5FA] text-[#1D4ED8] shadow-2xs'
                        : 'bg-[#F8FAFC] border-dashed border-[#CBD5E1] text-[#CBD5E1]'
                    }`}
                  >
                    <Shield className={`w-3.5 h-3.5 ${hasShield ? 'fill-[#3B82F6]/25' : ''}`} />
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-bold mb-1.5">
              <span className="text-[#0F2744]">Hôm nay</span>
              <span className="text-[#059669] tabular-nums">
                {guidance.dailyGoalDone}/{guidance.dailyGoalTarget}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {[0, 1, 2].map((slot) => {
                const done = slot < guidance.dailyGoalDone;
                return (
                  <div
                    key={slot}
                    className={`flex-1 h-6 rounded-lg border flex items-center justify-center text-xs font-extrabold tabular-nums ${
                      done
                        ? 'bg-gradient-to-b from-[#DCFCE7] to-[#BBF7D0] border-[#22C55E] text-[#15803D] shadow-2xs'
                        : 'bg-[#F0FDF4] border-dashed border-[#86EFAC] text-[#15803D]'
                    }`}
                  >
                    {done ? '★' : slot + 1}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
