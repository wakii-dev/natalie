import type { Assistant3DEmote } from '../three/companionBuilder';

export const PET_MOOD_STORAGE_KEY = 'flyers_3d_assistant_happiness_v1';
export const PET_HUNGER_STORAGE_KEY = 'flyers_3d_assistant_satiety_v1';
export const PET_TREATS_STORAGE_KEY = 'flyers_3d_pet_treats_v1';
export const PET_PATS_STORAGE_KEY = 'flyers_3d_pet_pats_v1';
export const PET_DANCES_STORAGE_KEY = 'flyers_3d_pet_dances_v1';

export const PET_CARE_SYNC_EVENT = 'flyers-pet-care-sync';
export const ASSISTANT_OPEN_EVENT = 'flyers-assistant-open';
export const HOME_TAB_CHANGE_EVENT = 'flyers-home-tab-change';
export const PET_STAGE_OWNER_EVENT = 'flyers-pet-stage-owner';
export const LIVE_ACTIVITY_EVENT = 'flyers-live-activity';

export const HERO_SLOT_ID = 'companion-3d-home-slot';

export type HomeWorkspaceTab = 'pet' | 'classroom' | 'grammar' | 'games';
export type PetStageOwner = 'hero' | 'floating';

export type AssistantNavTarget =
  | 'next-quest'
  | 'classroom'
  | 'grammar'
  | 'games'
  | 'minigame'
  | 'part1'
  | 'part2'
  | 'flashcards'
  | 'dictation'
  | 'pet-play';

export type PetCareActionKind = 'feed' | 'pet' | 'dance' | 'tease' | 'reward';

export type LiveActivityKind =
  | 'memory'
  | 'boss'
  | 'blitz'
  | 'rain'
  | 'scramble'
  | 'game-hub'
  | 'flashcards'
  | 'video'
  | 'grammar'
  | 'review'
  | 'worksheet'
  | 'lesson'
  | 'spotlight';

export type LiveActivityPhase =
  | 'menu'
  | 'playing'
  | 'paused'
  | 'round_end'
  | 'win'
  | 'lose'
  | 'exit';

export type LiveActivityOutcome = 'info' | 'good' | 'great' | 'combo' | 'miss' | 'danger';

export interface LiveActivityEvent {
  activityKind: LiveActivityKind;
  title: string;
  phase: LiveActivityPhase;
  outcome?: LiveActivityOutcome;
  emote?: Assistant3DEmote;
  message?: string;
  silentSpeech?: boolean;
  word?: { en: string; vi: string; example?: string } | null;
  score?: number;
  combo?: number;
  progressLabel?: string;
  moodDelta?: number;
  satietyDelta?: number;
  jumpSpin?: boolean;
  xpReward?: { amount: number; taskId: string };
  careReward?: {
    treats?: number;
    pats?: number;
    dances?: number;
    caption?: string;
  };
  timestamp?: number;
}

export interface PetStatusSnapshot {
  happiness: number;
  satiety: number;
  treats: number;
  pats: number;
  dances: number;
  lastAction?: PetCareActionKind;
  caption?: string;
  source?: 'hero' | 'floating' | 'study';
}

export interface AssistantOpenDetail {
  tab: 'chat' | 'play';
}

let currentHomeTab: HomeWorkspaceTab = 'pet';
let currentStageOwner: PetStageOwner = 'hero';
let latestLiveActivity: LiveActivityEvent | null = null;

export function getLatestLiveActivity(): LiveActivityEvent | null {
  return latestLiveActivity;
}

export function emitLiveActivityEvent(event: LiveActivityEvent): void {
  const normalized: LiveActivityEvent = {
    ...event,
    timestamp: event.timestamp ?? Date.now(),
  };
  latestLiveActivity = normalized.phase === 'exit' ? null : normalized;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<LiveActivityEvent>(LIVE_ACTIVITY_EVENT, {
        detail: normalized,
      })
    );
  }
}

export function getActiveHomeTab(): HomeWorkspaceTab {
  return currentHomeTab;
}

export function setActiveHomeTab(tab: HomeWorkspaceTab): void {
  currentHomeTab = tab;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<{ tab: HomeWorkspaceTab }>(HOME_TAB_CHANGE_EVENT, {
        detail: { tab },
      })
    );
  }
}

export function getPetStageOwner(): PetStageOwner {
  return currentStageOwner;
}

export function setPetStageOwner(owner: PetStageOwner): void {
  if (currentStageOwner === owner) return;
  currentStageOwner = owner;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<{ owner: PetStageOwner }>(PET_STAGE_OWNER_EVENT, {
        detail: { owner },
      })
    );
  }
}

export function clampPercent(value: number, fallback = 80): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function clampTokenCount(value: number, fallback = 0): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(99, Math.round(value)));
}

export function readPetStatus(): {
  happiness: number;
  satiety: number;
  treats: number;
  pats: number;
  dances: number;
} {
  try {
    const rawMood = localStorage.getItem(PET_MOOD_STORAGE_KEY);
    const rawHunger = localStorage.getItem(PET_HUNGER_STORAGE_KEY);
    const rawTreats = localStorage.getItem(PET_TREATS_STORAGE_KEY);
    const rawPats = localStorage.getItem(PET_PATS_STORAGE_KEY);
    const rawDances = localStorage.getItem(PET_DANCES_STORAGE_KEY);
    return {
      happiness: rawMood !== null ? clampPercent(Number(rawMood), 82) : 82,
      satiety: rawHunger !== null ? clampPercent(Number(rawHunger), 78) : 78,
      treats: rawTreats !== null ? clampTokenCount(Number(rawTreats), 0) : 0,
      pats: rawPats !== null ? clampTokenCount(Number(rawPats), 0) : 0,
      dances: rawDances !== null ? clampTokenCount(Number(rawDances), 0) : 0,
    };
  } catch {
    return { happiness: 82, satiety: 78, treats: 0, pats: 0, dances: 0 };
  }
}

export function writePetStatus(
  partial: Partial<PetStatusSnapshot> & { happiness: number; satiety: number }
): void {
  const prev = readPetStatus();
  const happiness = clampPercent(partial.happiness, prev.happiness);
  const satiety = clampPercent(partial.satiety, prev.satiety);
  const treats = clampTokenCount(
    typeof partial.treats === 'number' ? partial.treats : prev.treats,
    prev.treats
  );
  const pats = clampTokenCount(
    typeof partial.pats === 'number' ? partial.pats : prev.pats,
    prev.pats
  );
  const dances = clampTokenCount(
    typeof partial.dances === 'number' ? partial.dances : prev.dances,
    prev.dances
  );

  try {
    localStorage.setItem(PET_MOOD_STORAGE_KEY, String(happiness));
    localStorage.setItem(PET_HUNGER_STORAGE_KEY, String(satiety));
    localStorage.setItem(PET_TREATS_STORAGE_KEY, String(treats));
    localStorage.setItem(PET_PATS_STORAGE_KEY, String(pats));
    localStorage.setItem(PET_DANCES_STORAGE_KEY, String(dances));
  } catch {
    // ignore storage errors
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<PetStatusSnapshot>(PET_CARE_SYNC_EVENT, {
        detail: {
          happiness,
          satiety,
          treats,
          pats,
          dances,
          lastAction: partial.lastAction,
          caption: partial.caption,
          source: partial.source,
        },
      })
    );
  }
}

export function grantPetCareRewards(options: {
  treats?: number;
  pats?: number;
  dances?: number;
  happinessDelta?: number;
  satietyDelta?: number;
  caption?: string;
  source?: 'hero' | 'floating' | 'study';
}): PetStatusSnapshot {
  const curr = readPetStatus();
  const addTreats = Math.max(0, Math.round(options.treats || 0));
  const addPats = Math.max(0, Math.round(options.pats || 0));
  const addDances = Math.max(0, Math.round(options.dances || 0));

  const next: PetStatusSnapshot = {
    happiness: clampPercent(curr.happiness + (options.happinessDelta || 0), curr.happiness),
    satiety: clampPercent(curr.satiety + (options.satietyDelta || 0), curr.satiety),
    treats: clampTokenCount(curr.treats + addTreats, curr.treats),
    pats: clampTokenCount(curr.pats + addPats, curr.pats),
    dances: clampTokenCount(curr.dances + addDances, curr.dances),
    lastAction: 'reward',
    caption: options.caption,
    source: options.source || 'study',
  };
  writePetStatus(next);
  return next;
}

export function openAssistantPanel(tab: 'chat' | 'play' = 'chat'): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<AssistantOpenDetail>(ASSISTANT_OPEN_EVENT, {
      detail: { tab },
    })
  );
}
