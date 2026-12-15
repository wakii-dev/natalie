import type { Assistant3DEmote } from '../three/companionBuilder';
import { playAssistantChime } from './assistantAudio';

export const PET_MOOD_STORAGE_KEY = 'flyers_3d_assistant_happiness_v1';
export const PET_HUNGER_STORAGE_KEY = 'flyers_3d_assistant_satiety_v1';
export const PET_TREATS_STORAGE_KEY = 'flyers_3d_pet_treats_v1';
export const PET_PATS_STORAGE_KEY = 'flyers_3d_pet_pats_v1';
export const PET_DANCES_STORAGE_KEY = 'flyers_3d_pet_dances_v1';
export const PET_LAST_ACTION_AT_STORAGE_KEY = 'flyers_3d_pet_last_action_at_v1';
export const PET_LAST_DECAY_AT_STORAGE_KEY = 'flyers_3d_pet_last_decay_at_v1';

export const PET_CARE_SYNC_EVENT = 'flyers-pet-care-sync';
export const PET_LEVEL_UP_EVENT = 'flyers-pet-level-up';
export const DECK_COMPLETE_CELEBRATION_EVENT = 'flyers-deck-complete-celebration';
export const ASSISTANT_OPEN_EVENT = 'flyers-assistant-open';
export const HOME_TAB_CHANGE_EVENT = 'flyers-home-tab-change';
export const PET_STAGE_OWNER_EVENT = 'flyers-pet-stage-owner';
export const LIVE_ACTIVITY_EVENT = 'flyers-live-activity';
export const MINIGAME_SELECT_EVENT = 'flyers-minigame-select';
export const ASSISTANT_COACH_COMMAND_EVENT = 'flyers-assistant-coach-command';

export const HERO_SLOT_ID = 'companion-3d-home-slot';
export const HERO_ASSISTANT_SLOT_ID = 'bubo-hero-assistant-slot';
export const HERO_ASSISTANT_SLOT_EVENT = 'flyers-hero-assistant-slot-change';

export const PET_DOZE_THRESHOLD = 20;
const DECAY_GRACE_MS = 12_000;
const DECAY_INTERVAL_MS = 8_000;

export type HomeWorkspaceTab = 'pet' | 'classroom' | 'grammar' | 'games';
export type PetStageOwner = 'hero' | 'floating';
export type SelectedMinigameId = 'memory' | 'boss' | 'blitz' | 'rain' | 'scramble';

export type AssistantNavTarget =
  | 'next-quest'
  | 'srs-review'
  | 'error-drill'
  | 'tutor-session'
  | 'daily-briefing'
  | 'classroom'
  | 'grammar'
  | 'games'
  | 'minigame'
  | 'game-memory'
  | 'game-boss'
  | 'game-blitz'
  | 'game-rain'
  | 'game-scramble'
  | 'part1'
  | 'part2'
  | 'typing'
  | 'choice'
  | 'flashcards'
  | 'dictation'
  | 'video'
  | 'coach-hint'
  | 'coach-powerup'
  | 'pronounce-slow'
  | 'pronounce-check'
  | 'spell-word'
  | 'show-example'
  | 'mini-quiz-chat'
  | 'bookmark-word'
  | 'streak-challenge'
  | 'earn-treat-quest'
  | 'break-celebration'
  | 'feynman-teach'
  | 'leaderboard-nudge'
  | 'session-recap'
  | 'mood-check'
  | 'roleplay-mini'
  | 'unlock-species-fox'
  | 'unlock-species-dragon'
  | 'pet-play';

export type PetCareActionKind = 'feed' | 'pet' | 'dance' | 'tease' | 'reward' | 'decay' | 'chat';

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
  hintText?: string;
  canHint?: boolean;
  assistLabel?: string;
  assistKind?: 'hint' | 'fifty-fifty' | 'freeze' | 'reveal-tile' | 'boss-assist' | 'peek-pair';
  assistReady?: boolean;
  timestamp?: number;
}

export interface PetStatusSnapshot {
  happiness: number;
  satiety: number;
  treats: number;
  pats: number;
  dances: number;
  lastAction?: PetCareActionKind;
  emote?: Assistant3DEmote;
  jumpSpin?: boolean;
  caption?: string;
  source?: 'hero' | 'floating' | 'study' | 'decay';
}

export interface AssistantOpenDetail {
  tab: 'chat' | 'play' | 'memory';
  prefillQuestion?: string;
}

export type AssistantCoachCommandKind =
  | 'hint'
  | 'speak-slow'
  | 'speak-normal'
  | 'powerup'
  | 'next';

export interface AssistantCoachCommandDetail {
  command: AssistantCoachCommandKind;
  payload?: string;
  timestamp: number;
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
  if (normalized.outcome === 'good' || normalized.outcome === 'great' || normalized.outcome === 'combo') {
    markPetReplenishTimestamp();
  }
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

export function markPetReplenishTimestamp(now = Date.now()): void {
  try {
    localStorage.setItem(PET_LAST_ACTION_AT_STORAGE_KEY, String(now));
    localStorage.setItem(PET_LAST_DECAY_AT_STORAGE_KEY, String(now));
  } catch {
    // ignore storage errors
  }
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

    let happiness = rawMood !== null ? clampPercent(Number(rawMood), 82) : 82;
    let satiety = rawHunger !== null ? clampPercent(Number(rawHunger), 78) : 78;

    const rawLastAction = localStorage.getItem(PET_LAST_ACTION_AT_STORAGE_KEY);
    const now = Date.now();
    if (rawLastAction) {
      const lastActionMs = Number(rawLastAction);
      const elapsedMin = Number.isFinite(lastActionMs) ? Math.max(0, (now - lastActionMs) / 60_000) : 0;
      // Gentle away decay (~1% every 3 minutes away) when returning after an absence
      if (elapsedMin >= 3) {
        const drop = Math.min(70, Math.floor(elapsedMin / 3));
        happiness = clampPercent(happiness - drop, happiness);
        satiety = clampPercent(satiety - Math.round(drop * 1.15), satiety);
        localStorage.setItem(PET_MOOD_STORAGE_KEY, String(happiness));
        localStorage.setItem(PET_HUNGER_STORAGE_KEY, String(satiety));
        localStorage.setItem(PET_LAST_DECAY_AT_STORAGE_KEY, String(now));
      }
    } else {
      localStorage.setItem(PET_LAST_ACTION_AT_STORAGE_KEY, String(now));
      localStorage.setItem(PET_LAST_DECAY_AT_STORAGE_KEY, String(now));
    }

    return {
      happiness,
      satiety,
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
    const isReplenishing =
      partial.lastAction !== 'decay' &&
      partial.lastAction !== 'tease' &&
      !(partial.lastAction === 'chat' && (partial.emote === 'sulky' || partial.emote === 'sad'));
    if (isReplenishing) {
      markPetReplenishTimestamp();
    } else if (partial.lastAction === 'decay') {
      localStorage.setItem(PET_LAST_DECAY_AT_STORAGE_KEY, String(Date.now()));
    }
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
          emote: partial.emote,
          jumpSpin: partial.jumpSpin,
          caption: partial.caption,
          source: partial.source,
        },
      })
    );
  }
}

/**
 * Periodically reduces Happiness and Satiety when no replenishing actions happen.
 * Uses localStorage timestamps so multiple mounted views never double-decay.
 */
export function stepPetInactivityDecay(): PetStatusSnapshot | null {
  try {
    const now = Date.now();
    const rawLastAction = Number(localStorage.getItem(PET_LAST_ACTION_AT_STORAGE_KEY) || now);
    const rawLastDecay = Number(localStorage.getItem(PET_LAST_DECAY_AT_STORAGE_KEY) || rawLastAction);
    if (!Number.isFinite(rawLastAction) || !Number.isFinite(rawLastDecay)) {
      markPetReplenishTimestamp(now);
      return null;
    }
    if (now - rawLastAction < DECAY_GRACE_MS) return null;
    if (now - rawLastDecay < DECAY_INTERVAL_MS) return null;

    const rawMood = localStorage.getItem(PET_MOOD_STORAGE_KEY);
    const rawHunger = localStorage.getItem(PET_HUNGER_STORAGE_KEY);
    const rawTreats = localStorage.getItem(PET_TREATS_STORAGE_KEY);
    const rawPats = localStorage.getItem(PET_PATS_STORAGE_KEY);
    const rawDances = localStorage.getItem(PET_DANCES_STORAGE_KEY);

    const prevHappiness = rawMood !== null ? clampPercent(Number(rawMood), 82) : 82;
    const prevSatiety = rawHunger !== null ? clampPercent(Number(rawHunger), 78) : 78;
    const treats = rawTreats !== null ? clampTokenCount(Number(rawTreats), 0) : 0;
    const pats = rawPats !== null ? clampTokenCount(Number(rawPats), 0) : 0;
    const dances = rawDances !== null ? clampTokenCount(Number(rawDances), 0) : 0;

    if (prevHappiness === 0 && prevSatiety === 0) {
      localStorage.setItem(PET_LAST_DECAY_AT_STORAGE_KEY, String(now));
      return null;
    }

    const nextHappiness = Math.max(0, prevHappiness - 2);
    const nextSatiety = Math.max(0, prevSatiety - 3);
    const isDozing = nextHappiness < PET_DOZE_THRESHOLD || nextSatiety < PET_DOZE_THRESHOLD;

    localStorage.setItem(PET_MOOD_STORAGE_KEY, String(nextHappiness));
    localStorage.setItem(PET_HUNGER_STORAGE_KEY, String(nextSatiety));
    localStorage.setItem(PET_LAST_DECAY_AT_STORAGE_KEY, String(now));

    const snapshot: PetStatusSnapshot = {
      happiness: nextHappiness,
      satiety: nextSatiety,
      treats,
      pats,
      dances,
      lastAction: 'decay',
      caption: isDozing
        ? 'Vui vẻ hoặc No bụng dưới 20%... Gật gù buồn ngủ quá!'
        : undefined,
      source: 'decay',
    };

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent<PetStatusSnapshot>(PET_CARE_SYNC_EVENT, {
          detail: snapshot,
        })
      );
    }

    return snapshot;
  } catch {
    return null;
  }
}

export interface PetLevelUpDetail {
  level: number;
  companionName?: string;
}

let lastLevelUpDispatchAt = 0;

export function emitPetLevelUp(level: number, companionName?: string): void {
  if (!Number.isFinite(level) || level <= 1) return;
  const now = Date.now();
  if (now - lastLevelUpDispatchAt < 250) return;
  lastLevelUpDispatchAt = now;

  playAssistantChime('levelup');
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<PetLevelUpDetail>(PET_LEVEL_UP_EVENT, {
        detail: { level, companionName },
      })
    );
  }
}

export interface DeckCelebrationDetail {
  deckTitle?: string;
  score?: number;
  total?: number;
  headline?: string;
  subtitle?: string;
  isPerfect?: boolean;
  timestamp: number;
}

let lastDeckCelebrationAt = 0;

export function resetDeckCelebrationCooldown(): void {
  lastDeckCelebrationAt = 0;
}

export function emitDeckCelebration(
  detail?: Omit<DeckCelebrationDetail, 'timestamp'>
): void {
  const now = Date.now();
  if (now - lastDeckCelebrationAt < 1200) return;
  lastDeckCelebrationAt = now;

  playAssistantChime('deck_complete');
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<DeckCelebrationDetail>(DECK_COMPLETE_CELEBRATION_EVENT, {
        detail: {
          ...detail,
          timestamp: now,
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

  if (addTreats > 0) {
    playAssistantChime('reward');
  } else if (addPats > 0 || addDances > 0) {
    playAssistantChime('celebrate');
  }

  return next;
}

export function openAssistantPanel(
  tab: 'chat' | 'play' | 'memory' = 'chat',
  prefillQuestion?: string
): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<AssistantOpenDetail>(ASSISTANT_OPEN_EVENT, {
      detail: { tab, prefillQuestion },
    })
  );
}

export function launchMinigame(gameId: SelectedMinigameId): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<{ gameId: SelectedMinigameId; timestamp: number }>(MINIGAME_SELECT_EVENT, {
      detail: { gameId, timestamp: Date.now() },
    })
  );
}

export function dispatchAssistantCoachCommand(
  command: AssistantCoachCommandKind,
  payload?: string
): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<AssistantCoachCommandDetail>(ASSISTANT_COACH_COMMAND_EVENT, {
      detail: { command, payload, timestamp: Date.now() },
    })
  );
}

export type PetShortcutCommand =
  | 'turn-left'
  | 'turn-right'
  | 'jump'
  | 'reset-pose'
  | 'emote-wave'
  | 'emote-dance'
  | 'emote-celebrate'
  | 'emote-think'
  | 'emote-sulky'
  | 'emote-happy';

export const PET_SHORTCUT_COMMAND_EVENT = 'flyers_pet_shortcut_command_v1';

export function dispatchPetShortcut(command: PetShortcutCommand): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<{ command: PetShortcutCommand }>(PET_SHORTCUT_COMMAND_EVENT, {
      detail: { command },
    })
  );
}
