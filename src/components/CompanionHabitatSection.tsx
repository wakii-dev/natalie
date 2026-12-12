import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Cookie,
  Flame,
  Frown,
  Heart,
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
} from '../utils/companion';
import { CloudCompanionState, CompanionType, UserRole } from '../utils/firestoreSync';
import { Assistant3DEmote } from '../three/companionBuilder';
import { playAssistantChime } from '../utils/assistantAudio';
import { speakEnglish } from '../utils/speech';
import {
  HERO_SLOT_ID,
  PET_CARE_SYNC_EVENT,
  PET_STAGE_OWNER_EVENT,
  PetStageOwner,
  PetStatusSnapshot,
  getPetStageOwner,
  openAssistantPanel,
  readPetStatus,
  setPetStageOwner,
  writePetStatus,
} from '../utils/petBridge';
import { Companion3DCanvas } from './Companion3DCanvas';
import { CompanionMascot } from './CompanionMascot';
import heroStudentImg from '../assets/images/hero_student_atelier_1797048595404.jpg';

interface CompanionHabitatSectionProps {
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

interface QuickChallengeState {
  forAction: CareRewardKind;
  target: VocabItem;
  options: VocabItem[];
  wrongChoiceId: string | null;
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
  forAction: CareRewardKind
): QuickChallengeState | null {
  const valid = pool.filter((item) => item.en.trim() && item.vi.trim());
  if (valid.length < 3) return null;
  const target = valid[Math.floor(Math.random() * valid.length)];
  const distractors = valid
    .filter((item) => item.id !== target.id && item.vi.toLowerCase() !== target.vi.toLowerCase())
    .sort(() => Math.random() - 0.5)
    .slice(0, 2);
  if (distractors.length < 2) return null;
  return {
    forAction,
    target,
    options: [target, ...distractors].sort(() => Math.random() - 0.5),
    wrongChoiceId: null,
  };
}

const CHALLENGE_ACTION_LABEL: Record<CareRewardKind, string> = {
  feed: 'Cho ăn bánh sao',
  pet: 'Xoa đầu vui vẻ',
  dance: 'Nhảy ăn mừng',
};

export function CompanionHabitatSection({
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
  const [heroEmote, setHeroEmote] = useState<Assistant3DEmote>(() =>
    initialPet.happiness < 35 ? 'sulky' : 'wave'
  );
  const [heroReactionNonce, setHeroReactionNonce] = useState(0);
  const heroEmoteResetRef = useRef<number | null>(null);

  const companionStage = useMemo(() => getCompanionStage(companion.xp), [companion.xp]);
  const streakInfo = useMemo(() => getEffectiveStreakInfo(companion), [companion]);
  const companionMeta = COMPANION_CATALOG[companion.companionType];
  const isSulky = happiness < 35;

  const effectiveChallengePool = useMemo(() => {
    if (vocabPool && vocabPool.length >= 3) return vocabPool;
    return DEFAULT_DECKS.flatMap((d) => d.items);
  }, [vocabPool]);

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
      if (detail.lastAction === 'tease' || detail.happiness < 35) {
        setHeroEmote('sulky');
      } else if (detail.lastAction === 'feed') {
        setHeroEmote('happy');
        setHeroReactionNonce((n) => n + 1);
      } else if (detail.lastAction === 'pet' || detail.lastAction === 'reward') {
        setHeroEmote('celebrate');
        setHeroReactionNonce((n) => n + 1);
      } else if (detail.lastAction === 'dance') {
        setHeroEmote('dance');
        setHeroReactionNonce((n) => n + 1);
      }
    };
    window.addEventListener(PET_CARE_SYNC_EVENT, onCareSync);
    return () => window.removeEventListener(PET_CARE_SYNC_EVENT, onCareSync);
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
      let nextEmote: Assistant3DEmote = 'happy';
      let badgeText = '★ Vui quá!';
      let caption = 'Cảm ơn cậu!';

      if (action === 'feed') {
        nextTreats = Math.max(0, nextTreats - 1);
        nextHappiness = Math.min(100, happiness + (isSulky ? 38 : 14));
        nextSatiety = Math.min(100, satiety + 24);
        nextEmote = 'happy';
        badgeText = '★ Ngon quá!';
        caption = 'Bánh sao ngon tuyệt!';
        playAssistantChime('happy', false);
      } else if (action === 'pet') {
        nextPats = Math.max(0, nextPats - 1);
        nextHappiness = Math.min(100, happiness + (isSulky ? 48 : 15));
        nextEmote = 'celebrate';
        badgeText = isSulky ? '♥ Hết giận!' : '♥ Thích quá!';
        caption = isSulky ? 'Hết giận rồi, học tiếp nha!' : 'Cậu thật dễ thương!';
        playAssistantChime('celebrate', false);
      } else if (action === 'dance') {
        nextDances = Math.max(0, nextDances - 1);
        nextHappiness = Math.min(100, happiness + 10);
        nextEmote = 'dance';
        badgeText = '♪ Nhảy vui!';
        caption = 'Cùng nhảy thôi nào!';
        playAssistantChime('dance', false);
      } else {
        nextHappiness = Math.min(26, Math.max(12, happiness - 38));
        nextEmote = 'sulky';
        badgeText = '☁ Dỗi rồi!';
        caption = 'Hứ! Thắng thử thách hoặc học từ để dỗ mình nha!';
        playAssistantChime('sulky', false);
      }

      setHappiness(nextHappiness);
      setSatiety(nextSatiety);
      setTreats(nextTreats);
      setPats(nextPats);
      setDances(nextDances);
      setHeroEmote(nextEmote);
      setHeroReactionNonce((n) => n + 1);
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
          setHeroEmote(guidance.mood === 'sleepy' ? 'sleepy' : 'idle');
        }, 3200);
      }
    },
    [dances, guidance.mood, happiness, isSulky, pats, satiety, treats]
  );

  const launchChallenge = useCallback(
    (forAction: CareRewardKind) => {
      const challenge = buildQuickChallenge(effectiveChallengePool, forAction);
      if (!challenge) return;
      setQuickChallenge(challenge);
      setHeroEmote('think');
      setPetCaption(`Thách đố 1 từ để nhận ${CHALLENGE_ACTION_LABEL[forAction]}!`);
      speakEnglish(challenge.target.en);
    },
    [effectiveChallengePool]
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
    if (!quickChallenge) return;
    const isCorrect = chosen.id === quickChallenge.target.id;
    if (!isCorrect) {
      setQuickChallenge({ ...quickChallenge, wrongChoiceId: chosen.id });
      setHeroEmote('shake_head');
      playAssistantChime('think', false);
      setPetCaption('Chưa đúng rồi! Chọn lại đáp án khác nhé!');
      return;
    }

    const rewardKind = quickChallenge.forAction;
    const bonusTreats = treats + (rewardKind === 'feed' ? 1 : 0);
    const bonusPats = pats + (rewardKind === 'pet' ? 1 : 0);
    const bonusDances = dances + (rewardKind === 'dance' ? 1 : 0);

    setQuickChallenge(null);
    onAwardChallengeXp?.(5, `hero-challenge-${getLocalDateKey()}-${Date.now()}`);

    executeCareAnimation(rewardKind, {
      treats: bonusTreats,
      pats: bonusPats,
      dances: bonusDances,
    });
  };

  const ringRadius = 28;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (companionStage.progressPercent / 100) * ringCircumference;

  const liveLine =
    petCaption ||
    (isSulky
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
      {/* Left: Centerpiece 3D Virtual Pet Habitat */}
      <div className="lg:col-span-7 relative overflow-hidden bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-xs">
        <img
          src={heroStudentImg}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-18"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#FFFDF8]/95 via-[#FFFDF8]/88 to-[#F5EFE2]/78"
        />

        {/* Top Clean Metadata & Actions */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold min-w-0">
            <span className="font-display text-base font-extrabold text-[#182945] truncate">
              {companion.companionName}
            </span>
            <span className="text-[#94A3B8]">·</span>
            <span className="text-[#1769AA] whitespace-nowrap">
              {companionMeta.speciesLabel} · Cấp {companionStage.stage.level}
            </span>
            {syncing && <span className="text-[#64748B]">· Đang lưu</span>}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => launchChallenge('feed')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#B45309] bg-[#FEF3DE] hover:bg-[#FDE68A]/75 rounded-xl transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Thách đố</span>
            </button>
            <button
              type="button"
              onClick={() => openAssistantPanel('chat')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1769AA] bg-[#E8F3FC] hover:bg-[#D7ECFB] rounded-xl transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Nói chuyện</span>
            </button>
            <button
              type="button"
              onClick={handleOpenBuddyEditor}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#182945] bg-[#FFFDF8] border border-[#E6DEC8] hover:border-[#1769AA]/45 rounded-xl transition-colors whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>{editingBuddy ? 'Đóng' : 'Đổi bạn'}</span>
            </button>
          </div>
        </div>

        {editingBuddy ? (
          <form onSubmit={handleSaveBuddy} className="relative z-10 space-y-4 py-2">
            <div className="grid grid-cols-3 gap-3">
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
                    className={`p-3 rounded-2xl border flex flex-col items-center text-center gap-2 transition-colors ${
                      selected
                        ? `${info.softBgClass} border-[#1769AA] text-[#182945]`
                        : 'bg-[#FFFDF8] border-[#E6DEC8] hover:border-[#1769AA]/40'
                    }`}
                  >
                    <CompanionMascot
                      type={typeKey}
                      level={companionStage.stage.level}
                      mood="happy"
                      size="sm"
                    />
                    <span className="font-display text-xs sm:text-sm font-bold text-[#182945]">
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
                className="flex-1 px-3.5 py-2.5 text-sm bg-[#FFFDF8] border border-[#D8CEB8] rounded-xl focus:border-[#1769AA] outline-none"
              />
              <button
                type="submit"
                className="px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                Lưu bạn mới
              </button>
            </div>
          </form>
        ) : (
          <div className="relative z-10 flex flex-col gap-4">
            {/* Interactive 3D Stage */}
            <div className="relative w-full h-56 sm:h-64 rounded-3xl bg-[#FBF8F1] border border-[#E6DEC8] overflow-hidden flex items-center justify-center">
              <svg
                viewBox="0 0 400 220"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <rect width="400" height="220" fill="#FBF8F1" />
                <circle cx="336" cy="44" r="24" fill="#FEF3DE" />
                <path d="M46 52c14-11 34-11 48 0H46Z" fill="#E8F3FC" />
                <path d="M250 38c10-8 24-8 34 0h-34Z" fill="#E8F3FC" />
                <circle cx="84" cy="74" r="3" fill="#F59E0B" />
                <path
                  d="m310 82 2 4 4.5.7-3.2 3.1.8 4.4-4.1-2.1-4.1 2.1.8-4.4-3.2-3.1 4.5-.7 2-4Z"
                  fill="#FBBF24"
                />
                <path d="M0 162c95-24 235-24 400 0v58H0v-58Z" fill="#EAE2CF" opacity="0.65" />
              </svg>

              {burstBadge && (
                <div
                  key={burstBadge.nonce}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-4 z-20"
                >
                  <span className="atelier-pop-burst absolute left-1/2 top-0 text-xs font-extrabold text-[#D97706] bg-[#FFFDF8] border border-[#F59E0B]/40 px-2.5 py-1 rounded-xl shadow-xs whitespace-nowrap">
                    {burstBadge.text}
                  </span>
                </div>
              )}

              {/* Authoritative Single-Character Home Slot */}
              <div
                id={HERO_SLOT_ID}
                className="relative z-10 w-56 h-52 sm:w-64 sm:h-60 flex items-center justify-center"
              >
                {stageOwner === 'hero' ? (
                  <Companion3DCanvas
                    companionType={companion.companionType}
                    level={companionStage.stage.level}
                    emote={isSulky && heroEmote === 'idle' ? 'sulky' : heroEmote}
                    reactionNonce={heroReactionNonce}
                    trackGlobalPointer={true}
                    fallbackSize="lg"
                    ariaLabel={`Thú cưng 3D ${companion.companionName}`}
                    onCharacterClick={() => handleCareButtonClick('pet')}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-end h-32 pb-4 text-center">
                    <div className="w-24 h-6 rounded-full border-2 border-dashed border-[#D8CEB4] bg-[#F3EDE0]/60" />
                    <span className="mt-2 text-[11px] font-semibold text-[#94A3B8]">
                      Chỗ đứng của {companion.companionName}
                    </span>
                  </div>
                )}
              </div>

              {/* Compact Quick Challenge Overlay (Earned Care Rewards!) */}
              {quickChallenge && (
                <div className="absolute inset-0 z-30 bg-[#FFFDF8]/96 backdrop-blur-xs p-3.5 sm:p-4 flex flex-col justify-between atelier-card-enter">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#1769AA]">
                      <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
                      <span>Thách đố: {CHALLENGE_ACTION_LABEL[quickChallenge.forAction]}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickChallenge(null);
                        setHeroEmote(isSulky ? 'sulky' : 'idle');
                      }}
                      aria-label="Đóng thách đố"
                      className="p-1 text-[#64748B] hover:text-[#182945] rounded-lg"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center justify-center gap-2 py-1">
                    <span className="font-display text-xl sm:text-2xl font-extrabold text-[#182945]">
                      {quickChallenge.target.en}
                    </span>
                    <button
                      type="button"
                      onClick={() => speakEnglish(quickChallenge.target.en)}
                      aria-label="Nghe phát âm"
                      className="p-1.5 rounded-lg bg-[#E8F3FC] text-[#1769AA] hover:bg-[#D7ECFB]"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {quickChallenge.options.map((opt) => {
                      const isWrong = quickChallenge.wrongChoiceId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleAnswerQuickChallenge(opt)}
                          className={`px-3 py-2 text-xs font-bold rounded-xl border transition-colors text-center truncate ${
                            isWrong
                              ? 'bg-rose-50 border-rose-300 text-rose-700'
                              : 'bg-[#FFFDF8] border-[#D8CEB4] hover:border-[#1769AA] hover:bg-[#E8F3FC]/40 text-[#182945]'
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
                <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-10 bg-[#FFFDF8]/92 border border-[#E6DEC8] px-3 py-1 rounded-xl text-xs font-semibold text-[#182945] whitespace-nowrap max-w-[90%] truncate">
                  {liveLine}
                </span>
              )}
            </div>

            {/* Pet Mood & Satiety Gauges + Earned Care Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="grid grid-cols-2 gap-3 flex-1 min-w-0">
                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#475569] mb-1">
                    <span>{isSulky ? 'Đang dỗi' : 'Vui vẻ'}</span>
                    <span className="tabular-nums">{happiness}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#EFE8D8] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        isSulky ? 'bg-[#DC2626]' : 'bg-[#158D64]'
                      }`}
                      style={{ width: `${happiness}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#475569] mb-1">
                    <span>No bụng</span>
                    <span className="tabular-nums">{satiety}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#EFE8D8] overflow-hidden">
                    <div
                      className="h-full transition-all duration-300 bg-[#F59E0B]"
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
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                    treats > 0
                      ? 'bg-[#FEF3DE] text-[#B45309] hover:bg-[#FDE68A]/70'
                      : 'bg-[#F5EFE2] text-[#64748B] border border-dashed border-[#D8CEB4] hover:border-[#F59E0B] hover:text-[#B45309]'
                  }`}
                >
                  <Cookie className="w-3.5 h-3.5" />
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
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                    pats > 0
                      ? 'bg-[#E7F7EF] text-[#158D64] hover:bg-[#D1FAE5]'
                      : 'bg-[#F5EFE2] text-[#64748B] border border-dashed border-[#D8CEB4] hover:border-[#158D64] hover:text-[#158D64]'
                  }`}
                >
                  <Heart className="w-3.5 h-3.5" />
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
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                    dances > 0
                      ? 'bg-[#E8F3FC] text-[#1769AA] hover:bg-[#DBEAFE]'
                      : 'bg-[#F5EFE2] text-[#64748B] border border-dashed border-[#D8CEB4] hover:border-[#1769AA] hover:text-[#1769AA]'
                  }`}
                >
                  <Music className="w-3.5 h-3.5" />
                  <span>Nhảy ({dances})</span>
                </button>
                {!isSulky && (
                  <button
                    type="button"
                    onClick={() => executeCareAnimation('tease')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[#FEE2E2] text-[#B91C1C] hover:bg-[#FECACA] rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    <Frown className="w-3.5 h-3.5" />
                    <span>Chọc</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Right: Concise Next Quest + Visual Progress Meters */}
      <div className="lg:col-span-5 bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-xs">
        {/* Crisp Next Action (1 headline + 1 CTA, zero wall-of-text) */}
        <div className="pb-4 border-b border-[#EAE2CF] space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#64748B]">
            <span className="text-[#1769AA] truncate">
              {activeClassName ? `Lớp ${activeClassName}` : 'Nhiệm vụ tiếp theo'}
            </span>
            <span className="tabular-nums text-[#D97706] shrink-0">
              +{guidance.rewardXpHint} XP
            </span>
          </div>

          <h1
            className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[#182945] leading-snug"
            style={{ textWrap: 'balance' }}
          >
            {guidance.headline}
          </h1>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={onPrimaryAction}
              disabled={authLoading}
              className="atelier-btn-shimmer group inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] rounded-xl transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <span>{guidance.ctaLabel}</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>

            {onOpenClassroomTab && (
              <button
                type="button"
                onClick={onOpenClassroomTab}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#182945] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-4 h-4 text-[#1769AA]" />
                <span>Lớp học</span>
              </button>
            )}

            {role === 'teacher' && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1 px-2 py-2 text-xs font-semibold text-[#1769AA] hover:underline whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Góc Cô giáo</span>
              </button>
            )}
          </div>
        </div>

        {/* Visual XP Ring + 5 Mini Stage Badges */}
        <div className="flex items-center gap-4">
          <div className="relative w-16 h-16 shrink-0">
            <svg viewBox="0 0 68 68" className="w-full h-full -rotate-90" aria-hidden="true">
              <circle cx="34" cy="34" r={ringRadius} fill="none" stroke="#EFE8D8" strokeWidth="6" />
              <circle
                cx="34"
                cy="34"
                r={ringRadius}
                fill="none"
                stroke="#1769AA"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-[stroke-dashoffset] duration-700 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="font-display text-xs font-extrabold text-[#182945] tabular-nums">
                Lv.{companionStage.stage.level}
              </span>
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-center gap-1">
                <Star className="w-4 h-4 text-[#F59E0B] shrink-0" />
                <span className="font-display text-xl font-extrabold text-[#182945] tabular-nums">
                  {companion.xp} XP
                </span>
              </div>
              <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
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
                    className={`h-7 rounded-lg border flex items-center justify-center text-[11px] font-bold tabular-nums ${
                      isCurrent
                        ? 'bg-[#E8F3FC] border-[#1769AA] text-[#1769AA]'
                        : unlocked
                        ? 'bg-[#F5EFE2] border-[#D8CEB4] text-[#182945]'
                        : 'bg-[#FBF8F1] border-[#E6DEC8] text-[#94A3B8]'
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
        <div className="pt-3 border-t border-[#EAE2CF] space-y-2.5">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-[#182945]">Chuỗi 7 ngày</span>
            <span className="text-[#D97706] tabular-nums">
              {streakInfo.displayStreak} ngày · Kỷ lục {companion.bestStreak}
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {sevenDays.map((day) => (
              <div
                key={day.key}
                className={`flex flex-col items-center justify-center py-1.5 rounded-xl border ${
                  day.lit
                    ? 'bg-[#FEF3DE] border-[#D97706]/40 text-[#B45309]'
                    : day.isToday
                    ? 'bg-[#FFFDF8] border-dashed border-[#1769AA] text-[#1769AA]'
                    : 'bg-[#FBF8F1] border-[#E6DEC8] text-[#94A3B8]'
                }`}
              >
                <Flame
                  className={`w-3.5 h-3.5 ${
                    day.lit
                      ? 'text-[#D97706] fill-[#F59E0B]'
                      : day.isToday
                      ? 'text-[#1769AA]'
                      : 'text-[#CBD5E1]'
                  }`}
                />
                <span className="mt-0.5 text-[10px] font-bold tabular-nums">{day.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Shields + Daily Goal */}
        <div className="pt-3 border-t border-[#EAE2CF] grid grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between text-xs font-bold mb-1.5">
              <span className="text-[#182945]">Khiên</span>
              <span className="text-[#1769AA] tabular-nums">{companion.shields}/5</span>
            </div>
            <div className="flex items-center gap-1">
              {[0, 1, 2, 3, 4].map((slot) => {
                const hasShield = slot < companion.shields;
                return (
                  <div
                    key={slot}
                    className={`w-6 h-6 rounded-lg flex items-center justify-center border ${
                      hasShield
                        ? 'bg-[#E8F3FC] border-[#1769AA]/35 text-[#1769AA]'
                        : 'bg-[#FBF8F1] border-dashed border-[#D8CEB4] text-[#CBD5E1]'
                    }`}
                  >
                    <Shield className={`w-3.5 h-3.5 ${hasShield ? 'fill-[#1769AA]/20' : ''}`} />
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-bold mb-1.5">
              <span className="text-[#182945]">Hôm nay</span>
              <span className="text-[#158D64] tabular-nums">
                {guidance.dailyGoalDone}/{guidance.dailyGoalTarget}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {[0, 1, 2].map((slot) => {
                const done = slot < guidance.dailyGoalDone;
                return (
                  <div
                    key={slot}
                    className={`flex-1 h-6 rounded-lg border flex items-center justify-center text-xs font-bold tabular-nums ${
                      done
                        ? 'bg-[#E7F7EF] border-[#158D64]/40 text-[#158D64]'
                        : 'bg-[#FBF8F1] border-dashed border-[#D8CEB4] text-[#94A3B8]'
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
