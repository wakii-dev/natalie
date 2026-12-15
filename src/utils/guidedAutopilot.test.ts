import { describe, expect, it } from 'vitest';
import { buildGuidedNextStep } from './guidedAutopilot';

describe('buildGuidedNextStep', () => {
  it('prioritizes feynman teach-back when session milestone is due', () => {
    const step = buildGuidedNextStep({
      srsDueCount: 4,
      errorCount: 2,
      completedSessions: 2, // shouldTriggerFeynman(2) === true
      moodCheckedToday: true,
      inVocabPractice: false,
    });
    expect(step.action).toBe('feynman-teach');
  });

  it('routes to SRS review when due words exist and no feynman milestone', () => {
    const step = buildGuidedNextStep({
      srsDueCount: 3,
      errorCount: 2,
      completedSessions: 1,
      moodCheckedToday: true,
      inVocabPractice: false,
    });
    expect(step.action).toBe('srs-review');
  });

  it('routes to error drill when mistakes exist and no SRS due', () => {
    const step = buildGuidedNextStep({
      srsDueCount: 0,
      errorCount: 3,
      completedSessions: 1,
      moodCheckedToday: true,
      inVocabPractice: false,
    });
    expect(step.action).toBe('error-drill');
  });

  it('alternates smoothly after next-quest to roleplay or grammar without choice overload', () => {
    const oddStep = buildGuidedNextStep({
      srsDueCount: 0,
      errorCount: 0,
      completedSessions: 1,
      moodCheckedToday: true,
      inVocabPractice: false,
      lastGuidedAction: 'next-quest',
    });
    expect(oddStep.action).toBe('roleplay-mini');

    const evenStep = buildGuidedNextStep({
      srsDueCount: 0,
      errorCount: 0,
      completedSessions: 4,
      moodCheckedToday: true,
      inVocabPractice: false,
      lastGuidedAction: 'next-quest',
    });
    expect(evenStep.action).toBe('grammar');
  });
});
