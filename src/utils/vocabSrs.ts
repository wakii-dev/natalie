import { VocabDeck, VocabItem } from '../data/flyersDecks';
import { LearningSignalsState, readLearningSignals } from './companion';

export const VOCAB_SRS_UPDATED_EVENT = 'flyers:vocab-srs-updated';
const SRS_STORAGE_PREFIX = 'flyers_vocab_srs_v1_';
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

export type SrsMemoryStatus = 'due' | 'soon' | 'learning' | 'strong';

export interface VocabSrsCard {
  wordKey: string;
  item: VocabItem;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  totalReviews: number;
  lastQuality: number;
  lastReviewedAt: number;
  nextReviewAt: number;
}

export interface VocabSrsEntry {
  wordKey: string;
  item: VocabItem;
  card: VocabSrsCard;
  recallPercent: number;
  status: SrsMemoryStatus;
  statusLabel: string;
  dueLabel: string;
  priorityScore: number;
  isDue: boolean;
}

export interface VocabSrsSummary {
  trackedCount: number;
  dueCount: number;
  soonCount: number;
  learningCount: number;
  strongCount: number;
  averageRecallPercent: number;
  nextDueAt: number | null;
  nextDueLabel: string;
  dueEntries: VocabSrsEntry[];
  upcomingEntries: VocabSrsEntry[];
  allEntries: VocabSrsEntry[];
  dueItems: VocabItem[];
}

export function normalizeSrsWordKey(en: string): string {
  return en.trim().toLowerCase().replace(/\s+/g, ' ');
}

function getStorageKey(uid?: string): string {
  return `${SRS_STORAGE_PREFIX}${uid || 'guest'}`;
}

export function readVocabSrsMap(uid?: string): Record<string, VocabSrsCard> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, VocabSrsCard>;
  } catch {
    return {};
  }
}

function writeVocabSrsMap(uid: string | undefined, map: Record<string, VocabSrsCard>): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Object.entries(map);
    if (entries.length > 400) {
      entries.sort((a, b) => b[1].lastReviewedAt - a[1].lastReviewedAt);
      map = Object.fromEntries(entries.slice(0, 400));
    }
    localStorage.setItem(getStorageKey(uid), JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(VOCAB_SRS_UPDATED_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * SM-2 spaced repetition interval scheduler:
 * quality: 0-5 (0-2 = forgotten / needs review, 3 = hard pass, 4 = good, 5 = perfect recall)
 */
export function applySm2Step(
  prev: VocabSrsCard | undefined,
  item: VocabItem,
  quality: 0 | 1 | 2 | 3 | 4 | 5,
  now: number = Date.now()
): VocabSrsCard {
  const wordKey = normalizeSrsWordKey(item.en);
  const prevEase = prev?.easeFactor ?? 2.5;
  const prevRep = prev?.repetitions ?? 0;
  const prevInterval = prev?.intervalDays ?? 0;
  const prevLapses = prev?.lapses ?? 0;
  const prevTotal = prev?.totalReviews ?? 0;

  let nextEase =
    prevEase + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  nextEase = Math.max(1.3, Math.min(2.8, Math.round(nextEase * 100) / 100));

  let nextRepetitions = prevRep;
  let nextIntervalDays = prevInterval;
  let nextLapses = prevLapses;
  let nextReviewAt = now;

  if (quality < 3) {
    // Forgotten or missed: reset repetition streak & queue immediately for targeted review
    nextRepetitions = 0;
    nextIntervalDays = 0;
    nextLapses = prevLapses + 1;
    nextReviewAt = now;
  } else {
    nextRepetitions = prevRep + 1;
    if (nextRepetitions === 1) {
      nextIntervalDays = quality >= 5 ? 1 : 0.5;
    } else if (nextRepetitions === 2) {
      nextIntervalDays = quality >= 5 ? 3 : 2;
    } else {
      const base = Math.max(1, prevInterval || 1);
      const bonus = quality >= 5 ? 1.15 : 1.0;
      nextIntervalDays = Math.min(90, Math.round(base * nextEase * bonus));
    }
    nextReviewAt = now + Math.round(nextIntervalDays * DAY_MS);
  }

  return {
    wordKey,
    item,
    easeFactor: nextEase,
    intervalDays: nextIntervalDays,
    repetitions: nextRepetitions,
    lapses: nextLapses,
    totalReviews: prevTotal + 1,
    lastQuality: quality,
    lastReviewedAt: now,
    nextReviewAt,
  };
}

export function recordSrsReview(
  uid: string | undefined,
  item: VocabItem,
  quality: 0 | 1 | 2 | 3 | 4 | 5,
  now: number = Date.now()
): VocabSrsCard | null {
  const wordKey = normalizeSrsWordKey(item.en);
  if (!wordKey) return null;
  const map = readVocabSrsMap(uid);
  const updated = applySm2Step(map[wordKey], item, quality, now);
  map[wordKey] = updated;
  writeVocabSrsMap(uid, map);
  return updated;
}

/**
 * Seeds newly studied lesson vocabulary into SRS without overwriting already-tracked cards.
 * First review is scheduled 12 hours after reading the lesson.
 */
export function seedLessonVocabIntoSrs(
  uid: string | undefined,
  items: VocabItem[],
  now: number = Date.now()
): void {
  if (!items.length) return;
  const map = readVocabSrsMap(uid);
  let changed = false;

  for (const item of items) {
    const wordKey = normalizeSrsWordKey(item.en);
    if (!wordKey || map[wordKey]) continue;
    map[wordKey] = {
      wordKey,
      item,
      easeFactor: 2.5,
      intervalDays: 0.5,
      repetitions: 0,
      lapses: 0,
      totalReviews: 0,
      lastQuality: 3,
      lastReviewedAt: now,
      nextReviewAt: now + 12 * HOUR_MS,
    };
    changed = true;
  }

  if (changed) {
    writeVocabSrsMap(uid, map);
  }
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Bootstraps SRS records for words already mastered before SRS tracking existed,
 * using recorded learningSignals timestamps when available or a deterministic schedule.
 */
export function ensureBootstrapSrsForPool(
  uid: string | undefined,
  poolItems: VocabItem[],
  masteryMap: Record<string, boolean>,
  learningSignals?: LearningSignalsState,
  now: number = Date.now()
): Record<string, VocabSrsCard> {
  const map = readVocabSrsMap(uid);
  const signals = learningSignals || readLearningSignals(uid);
  let changed = false;

  const masteredByWord = new Set<string>();
  for (const item of poolItems) {
    if (masteryMap[item.id]) {
      const k = normalizeSrsWordKey(item.en);
      if (k) masteredByWord.add(k);
    }
  }

  for (const item of poolItems) {
    const wordKey = normalizeSrsWordKey(item.en);
    if (!wordKey || map[wordKey]) continue;

    const sig = signals.vocab[wordKey];
    const isMastered = Boolean(masteryMap[item.id]) || masteredByWord.has(wordKey);

    if (sig) {
      const hasWrong = sig.wrongCount > 0 && sig.wrongCount >= sig.correctCount;
      const reps = hasWrong ? 0 : Math.max(1, Math.min(4, sig.correctCount));
      const intervalDays = hasWrong ? 0 : reps === 1 ? 1 : reps === 2 ? 3 : 6;
      const nextReviewAt = hasWrong
        ? sig.lastPracticedAt
        : sig.lastPracticedAt + intervalDays * DAY_MS;

      map[wordKey] = {
        wordKey,
        item,
        easeFactor: hasWrong ? 2.1 : 2.5,
        intervalDays,
        repetitions: reps,
        lapses: sig.wrongCount,
        totalReviews: Math.max(1, sig.correctCount + sig.wrongCount),
        lastQuality: hasWrong ? 2 : 4,
        lastReviewedAt: sig.lastPracticedAt,
        nextReviewAt,
      };
      changed = true;
    } else if (isMastered) {
      // Deterministically stagger previously mastered words so returning students
      // immediately see due reviews and upcoming spaced intervals without faking chaos.
      const bucket = hashString(wordKey) % 5;
      if (bucket <= 1) {
        // Due for first spaced reinforcement today
        map[wordKey] = {
          wordKey,
          item,
          easeFactor: 2.5,
          intervalDays: 1,
          repetitions: 1,
          lapses: 0,
          totalReviews: 1,
          lastQuality: 4,
          lastReviewedAt: now - 26 * HOUR_MS,
          nextReviewAt: now - 2 * HOUR_MS,
        };
      } else if (bucket === 2) {
        // Upcoming tomorrow
        map[wordKey] = {
          wordKey,
          item,
          easeFactor: 2.5,
          intervalDays: 1,
          repetitions: 1,
          lapses: 0,
          totalReviews: 1,
          lastQuality: 4,
          lastReviewedAt: now - 6 * HOUR_MS,
          nextReviewAt: now + 18 * HOUR_MS,
        };
      } else {
        // Stronger retention scheduled 2-3 days out
        const days = bucket === 3 ? 2 : 3;
        map[wordKey] = {
          wordKey,
          item,
          easeFactor: 2.5,
          intervalDays: days,
          repetitions: 2,
          lapses: 0,
          totalReviews: 2,
          lastQuality: 5,
          lastReviewedAt: now - 8 * HOUR_MS,
          nextReviewAt: now + days * DAY_MS - 8 * HOUR_MS,
        };
      }
      changed = true;
    }
  }

  if (changed) {
    writeVocabSrsMap(uid, map);
  }
  return map;
}

/**
 * Ebbinghaus forgetting-curve retention estimate: R = exp(-t / S)
 */
export function computeMemoryStrength(
  card: VocabSrsCard,
  now: number = Date.now()
): {
  recallPercent: number;
  status: SrsMemoryStatus;
  statusLabel: string;
  dueLabel: string;
  isDue: boolean;
  priorityScore: number;
} {
  const elapsedDays = Math.max(0, (now - card.lastReviewedAt) / DAY_MS);
  const stabilityDays = Math.max(0.45, (card.intervalDays || 0.5) * 1.45);
  const rawRecall =
    card.intervalDays === 0 && card.lapses > 0
      ? Math.max(0.18, Math.exp(-elapsedDays / 0.35) * 0.55)
      : Math.exp(-elapsedDays / stabilityDays);
  const recallPercent = Math.max(8, Math.min(100, Math.round(rawRecall * 100)));

  const deltaMs = card.nextReviewAt - now;
  const isDue = deltaMs <= 0;
  const overdueHours = Math.max(0, -deltaMs / HOUR_MS);

  let status: SrsMemoryStatus;
  let statusLabel: string;

  if (isDue) {
    status = 'due';
    statusLabel = card.lapses > 0 && card.repetitions === 0 ? 'Hay quên · Ôn ngay' : 'Đến hạn ôn';
  } else if (deltaMs <= DAY_MS) {
    status = 'soon';
    statusLabel = 'Sắp đến hạn';
  } else if (card.repetitions >= 3 && recallPercent >= 75) {
    status = 'strong';
    statusLabel = 'Nhớ vững';
  } else {
    status = 'learning';
    statusLabel = 'Đang ghi nhớ';
  }

  const dueLabel = formatSrsTimingVi(card.nextReviewAt, now, card);
  const priorityScore =
    (isDue ? 1000 : 0) +
    overdueHours * 4 +
    card.lapses * 35 +
    (100 - recallPercent);

  return {
    recallPercent,
    status,
    statusLabel,
    dueLabel,
    isDue,
    priorityScore,
  };
}

export function formatSrsTimingVi(
  nextReviewAt: number,
  now: number = Date.now(),
  card?: Pick<VocabSrsCard, 'lapses' | 'repetitions'>
): string {
  const diffMs = nextReviewAt - now;
  if (diffMs <= 0) {
    const overdueHours = Math.floor(-diffMs / HOUR_MS);
    if (card && card.lapses > 0 && card.repetitions === 0) {
      return 'Cần ôn lại ngay';
    }
    if (overdueHours >= 24) {
      const days = Math.floor(overdueHours / 24);
      return `Quá hạn ${days} ngày`;
    }
    if (overdueHours >= 2) {
      return `Đến hạn ${overdueHours} giờ trước`;
    }
    return 'Đến hạn ngay hôm nay';
  }

  const hoursLeft = Math.ceil(diffMs / HOUR_MS);
  if (hoursLeft < 24) {
    return hoursLeft <= 1 ? 'Sau 1 giờ nữa' : `Sau ${hoursLeft} giờ nữa`;
  }
  const daysLeft = Math.round(diffMs / DAY_MS);
  if (daysLeft <= 1) return 'Ngày mai';
  return `Sau ${daysLeft} ngày`;
}

export function buildSrsReviewSummary(params: {
  uid?: string;
  poolItems: VocabItem[];
  masteryMap: Record<string, boolean>;
  learningSignals?: LearningSignalsState;
  now?: number;
}): VocabSrsSummary {
  const { uid, poolItems, masteryMap, learningSignals, now = Date.now() } = params;

  const uniqueByWord = new Map<string, VocabItem>();
  for (const item of poolItems) {
    const k = normalizeSrsWordKey(item.en);
    if (k && !uniqueByWord.has(k)) {
      uniqueByWord.set(k, item);
    }
  }

  const dedupedPool = Array.from(uniqueByWord.values());
  const srsMap = ensureBootstrapSrsForPool(uid, dedupedPool, masteryMap, learningSignals, now);

  const allEntries: VocabSrsEntry[] = [];
  for (const item of dedupedPool) {
    const wordKey = normalizeSrsWordKey(item.en);
    const card = srsMap[wordKey];
    if (!card) continue;
    const strength = computeMemoryStrength(card, now);
    allEntries.push({
      wordKey,
      item,
      card,
      ...strength,
    });
  }

  allEntries.sort((a, b) => b.priorityScore - a.priorityScore);

  const dueEntries = allEntries.filter((e) => e.isDue);
  const upcomingEntries = allEntries
    .filter((e) => !e.isDue)
    .sort((a, b) => a.card.nextReviewAt - b.card.nextReviewAt);

  const soonCount = allEntries.filter((e) => e.status === 'soon').length;
  const learningCount = allEntries.filter((e) => e.status === 'learning').length;
  const strongCount = allEntries.filter((e) => e.status === 'strong').length;

  const averageRecallPercent =
    allEntries.length > 0
      ? Math.round(
          allEntries.reduce((sum, e) => sum + e.recallPercent, 0) / allEntries.length
        )
      : 100;

  const nextUpcoming = upcomingEntries[0] || null;
  const nextDueAt =
    dueEntries.length > 0
      ? dueEntries[0].card.nextReviewAt
      : nextUpcoming
      ? nextUpcoming.card.nextReviewAt
      : null;

  const nextDueLabel =
    dueEntries.length > 0
      ? 'Cần ôn ngay hôm nay'
      : nextUpcoming
      ? formatSrsTimingVi(nextUpcoming.card.nextReviewAt, now, nextUpcoming.card)
      : 'Chưa có lịch ôn';

  return {
    trackedCount: allEntries.length,
    dueCount: dueEntries.length,
    soonCount,
    learningCount,
    strongCount,
    averageRecallPercent,
    nextDueAt,
    nextDueLabel,
    dueEntries,
    upcomingEntries,
    allEntries,
    dueItems: dueEntries.map((e) => e.item),
  };
}

export function buildSrsReviewDeck(
  summary: VocabSrsSummary,
  className?: string,
  maxItems = 12
): VocabDeck | null {
  const chosenEntries =
    summary.dueEntries.length > 0
      ? summary.dueEntries.slice(0, maxItems)
      : summary.upcomingEntries.slice(0, Math.min(8, maxItems));

  if (chosenEntries.length === 0) return null;

  const isDueReview = summary.dueEntries.length > 0;
  const items = chosenEntries.map((e) => e.item);
  return {
    id: `srs-review-${isDueReview ? 'due' : 'ahead'}-${items.length}`,
    title: isDueReview
      ? `Ôn ${items.length} từ đến hạn nhớ lại · ${className || 'Lớp học'}`
      : `Ôn sớm ${items.length} từ sắp quên · ${className || 'Lớp học'}`,
    subtitle: isDueReview
      ? 'Bộ từ được thuật toán SRS chọn theo đường cong trí nhớ (Spaced Repetition).'
      : 'Củng cố trước những từ có thời điểm ôn gần nhất để giữ trí nhớ bền vững.',
    isCustom: true,
    items,
  };
}

/**
 * Selects a target word for quick challenges, biasing 75% toward due or low-recall SRS words.
 */
export function pickSrsWeightedChallengeTarget(
  uid: string | undefined,
  candidates: VocabItem[],
  now: number = Date.now()
): { item: VocabItem; isSrsDue: boolean } | null {
  if (candidates.length === 0) return null;
  const srsMap = readVocabSrsMap(uid);

  const dueCandidates: VocabItem[] = [];
  const lowRecallCandidates: VocabItem[] = [];

  for (const item of candidates) {
    const key = normalizeSrsWordKey(item.en);
    const card = key ? srsMap[key] : undefined;
    if (!card) continue;
    const strength = computeMemoryStrength(card, now);
    if (strength.isDue) {
      dueCandidates.push(item);
    } else if (strength.recallPercent < 80 || card.lapses > 0) {
      lowRecallCandidates.push(item);
    }
  }

  if (dueCandidates.length > 0 && Math.random() < 0.75) {
    const picked = dueCandidates[Math.floor(Math.random() * dueCandidates.length)];
    return { item: picked, isSrsDue: true };
  }
  if (lowRecallCandidates.length > 0 && Math.random() < 0.55) {
    const picked =
      lowRecallCandidates[Math.floor(Math.random() * lowRecallCandidates.length)];
    return { item: picked, isSrsDue: false };
  }

  return {
    item: candidates[Math.floor(Math.random() * candidates.length)],
    isSrsDue: false,
  };
}

/**
 * Pure helper: orders candidates by SRS priority (due & high-lapse & low-recall first),
 * then unseen words, then strong words.
 */
export function sortItemsBySrsPriority(
  candidates: VocabItem[],
  srsMap: Record<string, VocabSrsCard>,
  now: number = Date.now()
): { item: VocabItem; priority: number; isDue: boolean }[] {
  const seen = new Set<string>();
  const scored: { item: VocabItem; priority: number; isDue: boolean }[] = [];

  for (const item of candidates) {
    const key = normalizeSrsWordKey(item.en);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const card = srsMap[key];
    if (!card) {
      // Unseen words get moderate priority so new vocabulary still mixes into games
      scored.push({ item, priority: 260, isDue: false });
      continue;
    }

    const strength = computeMemoryStrength(card, now);
    scored.push({
      item,
      priority: strength.priorityScore,
      isDue: strength.isDue,
    });
  }

  scored.sort((a, b) => b.priority - a.priority);
  return scored;
}

/**
 * Picks up to `count` items prioritizing due/weak SRS words while keeping variety
 * with slight randomization within priority tiers.
 */
export function pickSrsPrioritizedPool(
  uid: string | undefined,
  candidates: VocabItem[],
  count: number,
  now: number = Date.now()
): VocabItem[] {
  if (candidates.length === 0 || count <= 0) return [];
  const srsMap = readVocabSrsMap(uid);
  const ranked = sortItemsBySrsPriority(candidates, srsMap, now);
  const take = Math.min(count, ranked.length);
  const poolWindow = Math.min(ranked.length, Math.max(take + 4, Math.ceil(take * 1.4)));
  const topSlice = ranked.slice(0, poolWindow).map((entry) => entry.item);

  // Light Fisher-Yates shuffle on top priority slice so consecutive rounds stay fresh
  for (let i = topSlice.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [topSlice[i], topSlice[j]] = [topSlice[j], topSlice[i]];
  }
  return topSlice.slice(0, take);
}

/**
 * Bookmarks a word (e.g. from assistant chat or active practice) directly into
 * the user's SRS deck so it shows up as due for spaced review.
 */
export function bookmarkWordIntoSrs(
  uid: string | undefined,
  rawItem: { id?: string; en: string; vi?: string; example?: string },
  now: number = Date.now()
): { added: boolean; card: VocabSrsCard | null } {
  const cleanEn = rawItem.en.trim();
  const wordKey = normalizeSrsWordKey(cleanEn);
  if (!wordKey) return { added: false, card: null };

  const map = readVocabSrsMap(uid);
  const existing = map[wordKey];

  if (existing) {
    const updated: VocabSrsCard = {
      ...existing,
      item: {
        ...existing.item,
        vi: existing.item.vi || rawItem.vi?.trim() || '',
        example: existing.item.example || rawItem.example?.trim(),
      },
      nextReviewAt: Math.min(existing.nextReviewAt, now),
    };
    map[wordKey] = updated;
    writeVocabSrsMap(uid, map);
    return { added: false, card: updated };
  }

  const item: VocabItem = {
    id: rawItem.id?.trim() || `srs-bookmark-${wordKey.replace(/[^a-z0-9]+/g, '-')}`,
    en: cleanEn,
    vi: rawItem.vi?.trim() || 'Từ đã lưu từ trợ lý',
    example: rawItem.example?.trim(),
  };

  const created: VocabSrsCard = {
    wordKey,
    item,
    easeFactor: 2.5,
    intervalDays: 0,
    repetitions: 0,
    lapses: 0,
    totalReviews: 0,
    lastQuality: 3,
    lastReviewedAt: now,
    nextReviewAt: now,
  };
  map[wordKey] = created;
  writeVocabSrsMap(uid, map);
  return { added: true, card: created };
}

