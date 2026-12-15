import { describe, expect, it } from 'vitest';
import type { ProactiveMessage } from './companionProactivity';
import { mapProactiveMessageToPrompt } from './proactivePromptMapper';

describe('mapProactiveMessageToPrompt', () => {
  it('maps welcome-back with duel debt to minigame + tutor-session', () => {
    const msg: ProactiveMessage = {
      trigger: 'welcome-back',
      kind: 'question',
      text: 'Còn nợ mình 1 trận đó, giờ trả nợ không?',
      englishPhrase: 'Welcome back!',
      emote: 'wave',
      priority: 1,
    };
    const mapped = mapProactiveMessageToPrompt(msg, {
      duelDebtOwed: true,
      planInProgress: false,
      treats: 0,
      pats: 0,
    });
    expect(mapped.primary?.action).toBe('minigame');
    expect(mapped.secondary?.action).toBe('tutor-session');
    expect(mapped.englishPhrase).toBe('Welcome back!');
  });

  it('maps welcome-back with unfinished tutor plan to tutor-session + daily-briefing', () => {
    const msg: ProactiveMessage = {
      trigger: 'welcome-back',
      kind: 'question',
      text: 'Buổi trước còn 2 bước chưa xong đó!',
      emote: 'wave',
      priority: 1,
    };
    const mapped = mapProactiveMessageToPrompt(msg, {
      duelDebtOwed: false,
      planInProgress: true,
      treats: 1,
      pats: 1,
    });
    expect(mapped.primary?.action).toBe('tutor-session');
    expect(mapped.secondary?.action).toBe('daily-briefing');
  });

  it('maps srs-due to srs-review + error-drill', () => {
    const msg: ProactiveMessage = {
      trigger: 'srs-due',
      kind: 'info',
      text: 'Có 6 từ sắp quên!',
      emote: 'think',
      suggestedAction: 'next-quest',
      priority: 2,
    };
    const mapped = mapProactiveMessageToPrompt(msg, {
      duelDebtOwed: false,
      planInProgress: false,
      treats: 0,
      pats: 0,
    });
    expect(mapped.primary?.action).toBe('srs-review');
    expect(mapped.secondary?.action).toBe('error-drill');
  });

  it('maps streak-save to streak-challenge + next-quest', () => {
    const msg: ProactiveMessage = {
      trigger: 'streak-save',
      kind: 'question',
      text: 'Lưu chuỗi ngay!',
      emote: 'cheer',
      priority: 1,
    };
    const mapped = mapProactiveMessageToPrompt(msg, {
      duelDebtOwed: false,
      planInProgress: false,
      treats: 0,
      pats: 0,
    });
    expect(mapped.primary?.action).toBe('streak-challenge');
    expect(mapped.secondary?.action).toBe('next-quest');
  });

  it('maps care-nudge dynamically based on available treats/pats', () => {
    const msg: ProactiveMessage = {
      trigger: 'care-nudge',
      kind: 'question',
      text: 'Mình đói quá!',
      emote: 'sad',
      priority: 2,
    };
    const noTokens = mapProactiveMessageToPrompt(msg, {
      duelDebtOwed: false,
      planInProgress: false,
      treats: 0,
      pats: 0,
    });
    expect(noTokens.primary?.action).toBe('earn-treat-quest');

    const withTreat = mapProactiveMessageToPrompt(msg, {
      duelDebtOwed: false,
      planInProgress: false,
      treats: 2,
      pats: 1,
    });
    expect(withTreat.primary?.action).toBe('feed');
    expect(withTreat.secondary?.action).toBe('soothe');
  });

  it('maps check-in to mini-quiz-chat + mood-check', () => {
    const msg: ProactiveMessage = {
      trigger: 'check-in',
      kind: 'question',
      text: 'Cậu đang làm gì vậy?',
      emote: 'talk',
      priority: 3,
    };
    const mapped = mapProactiveMessageToPrompt(msg, {
      duelDebtOwed: false,
      planInProgress: false,
      treats: 0,
      pats: 0,
    });
    expect(mapped.primary?.action).toBe('mini-quiz-chat');
    expect(mapped.secondary?.action).toBe('mood-check');
  });

  it('maps leaderboard-nudge to next-quest + pet-play', () => {
    const msg: ProactiveMessage = {
      trigger: 'leaderboard-nudge',
      kind: 'cheer',
      text: 'Còn 20 XP nữa vượt bạn trên!',
      emote: 'cheer',
      priority: 3,
    };
    const mapped = mapProactiveMessageToPrompt(msg, {
      duelDebtOwed: false,
      planInProgress: false,
      treats: 0,
      pats: 0,
    });
    expect(mapped.primary?.action).toBe('next-quest');
    expect(mapped.secondary?.action).toBe('pet-play');
  });
});
