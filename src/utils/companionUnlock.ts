import { COMPANION_CATALOG } from './companion';
import {
  CompanionSpecies,
  UNLOCK_DRAGON_SESSIONS,
  UNLOCK_FOX_SESSIONS,
  unlockedSpecies,
} from './companionTutor';

export const UNLOCKED_SPECIES_NOTIFIED_KEY = 'flyers_unlocked_species_notified_v1';
export const SPECIES_UNLOCK_EVENT = 'flyers-companion-species-unlock';

export interface SpeciesUnlockMilestone {
  species: CompanionSpecies;
  speciesLabel: string;
  companionName: string;
  requiredSessions: number;
  headline: string;
  message: string;
}

export function getSpeciesUnlockMilestone(
  completedSessions: number
): SpeciesUnlockMilestone | null {
  const unlocked = unlockedSpecies(completedSessions);
  if (unlocked.includes('dragon')) {
    const info = COMPANION_CATALOG.dragon;
    return {
      species: 'dragon',
      speciesLabel: info.speciesLabel,
      companionName: info.defaultName,
      requiredSessions: UNLOCK_DRAGON_SESSIONS,
      headline: `Mở khóa Huy hiệu ${info.defaultName} (${info.speciesLabel})!`,
      message: `Hoàn thành ${UNLOCK_DRAGON_SESSIONS} buổi học! Cậu đã mở khóa đồng hành Rồng Nhỏ ${info.defaultName} — đổi nhân vật bất cứ lúc nào nhé!`,
    };
  }
  if (unlocked.includes('fox')) {
    const info = COMPANION_CATALOG.fox;
    return {
      species: 'fox',
      speciesLabel: info.speciesLabel,
      companionName: info.defaultName,
      requiredSessions: UNLOCK_FOX_SESSIONS,
      headline: `Mở khóa Huy hiệu ${info.defaultName} (${info.speciesLabel})!`,
      message: `Hoàn thành ${UNLOCK_FOX_SESSIONS} buổi học! Cậu đã mở khóa đồng hành Cáo Nhanh Nhẹn ${info.defaultName} rồi đó!`,
    };
  }
  return null;
}

export function detectUnnotifiedSpeciesUnlock(
  completedSessions: number
): SpeciesUnlockMilestone | null {
  const unlocked = unlockedSpecies(completedSessions).filter((s) => s !== 'owl');
  if (unlocked.length === 0) return null;

  let seen: string[] = [];
  try {
    const raw = globalThis.localStorage?.getItem(UNLOCKED_SPECIES_NOTIFIED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) seen = parsed.filter((x) => typeof x === 'string');
    }
  } catch {
    seen = [];
  }

  // Prefer notifying the highest newly unlocked species first
  const newest = [...unlocked].reverse().find((sp) => !seen.includes(sp));
  if (!newest) return null;

  const requiredSessions = newest === 'dragon' ? UNLOCK_DRAGON_SESSIONS : UNLOCK_FOX_SESSIONS;
  const info = COMPANION_CATALOG[newest];
  return {
    species: newest,
    speciesLabel: info.speciesLabel,
    companionName: info.defaultName,
    requiredSessions,
    headline: `Mở khóa Huy hiệu ${info.defaultName} (${info.speciesLabel})!`,
    message: `Chúc mừng cậu hoàn thành ${completedSessions} buổi học! Đồng hành ${info.defaultName} (${info.speciesLabel}) đã sẵn sàng xuất hiện!`,
  };
}

export function markSpeciesUnlockNotified(species: CompanionSpecies): void {
  try {
    const raw = globalThis.localStorage?.getItem(UNLOCKED_SPECIES_NOTIFIED_KEY);
    const seen: string[] = raw ? (JSON.parse(raw) as string[]) : [];
    if (!Array.isArray(seen)) return;
    if (!seen.includes(species)) {
      seen.push(species);
      globalThis.localStorage?.setItem(UNLOCKED_SPECIES_NOTIFIED_KEY, JSON.stringify(seen));
    }
  } catch {
    // ignore storage errors
  }
}

export function emitSpeciesUnlockMilestone(milestone: SpeciesUnlockMilestone): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<SpeciesUnlockMilestone>(SPECIES_UNLOCK_EVENT, {
      detail: milestone,
    })
  );
}
