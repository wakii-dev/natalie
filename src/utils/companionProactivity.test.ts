import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class MemoryStorage {
  private store = new Map<string, string>();
  getItem(k: string) { return this.store.get(k) ?? null; }
  setItem(k: string, v: string) { this.store.set(k, v); }
  removeItem(k: string) { this.store.delete(k); }
  clear() { this.store.clear(); }
}

const BASE = new Date('2026-12-13T20:00:00').getTime(); // 20:00 → còn 4h tới nửa đêm

function baseSnapshot() {
  return {
    srsDueCount: 0,
    happiness: 80,
    satiety: 80,
    streak: 5,
    duelDebtOwed: false,
    planInProgress: false,
    remainingSteps: 0,
    minutesIdle: 0,
    minutesAway: 0,
    studiedToday: true,
    chatPanelOpen: false,
  };
}

describe('companionProactivity', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', new MemoryStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('check-in bắn khi focus + im lặng ≥10 phút, cooldown 15 phút', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine = createProactivityEngine({ getNow: () => BASE });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE);
    engine.setSnapshot({ minutesIdle: 12 });
    const msg = await engine.evaluateScheduled(BASE);
    expect(msg?.trigger).toBe('check-in');
    engine.markFired('check-in', BASE);
    expect(await engine.evaluateScheduled(BASE + 14 * 60_000)).toBeNull();
    engine.setSnapshot({ minutesIdle: 30 });
    expect((await engine.evaluateScheduled(BASE + 15.5 * 60_000))?.trigger).toBe('check-in');
  });

  it('mất focus chặn mọi trigger scheduled', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine = createProactivityEngine({ getNow: () => BASE });
    engine.setSnapshot({ minutesIdle: 20, srsDueCount: 6, happiness: 10 });
    expect(await engine.evaluateScheduled(BASE)).toBeNull();
  });

  it('welcome-back không focus → hoãn vào pendingFocusMessage', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine = createProactivityEngine({ getNow: () => BASE });
    engine.setSnapshot({ minutesAway: 300 });
    expect(await engine.evaluateScheduled(BASE)).toBeNull();
    const pending = await engine.pendingFocusMessage();
    expect(pending?.trigger).toBe('welcome-back');
    expect(pending?.text).toContain('quay lại');
    expect(await engine.pendingFocusMessage()).toBeNull(); // clear sau 1 lần đọc
  });

  it('welcome-back có focus + activity → bắn luôn, kèm biến thể buổi dở', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine = createProactivityEngine({ getNow: () => BASE });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE);
    engine.setSnapshot({ minutesAway: 300, planInProgress: true, remainingSteps: 2 });
    const msg = await engine.evaluateScheduled(BASE);
    expect(msg?.trigger).toBe('welcome-back');
    expect(msg?.text).toContain('2 bước chưa xong');
    engine.markFired('welcome-back', BASE);
  });

  it('welcome-back gate 1 lần/ngày qua flyers_last_welcome_at', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine1 = createProactivityEngine({ getNow: () => BASE });
    engine1.setFocus(true, BASE);
    engine1.noteActivity(BASE);
    engine1.setSnapshot({ minutesAway: 300 });
    await engine1.evaluateScheduled(BASE);
    engine1.markFired('welcome-back', BASE);

    const engine2 = createProactivityEngine({ getNow: () => BASE + 60_000 });
    engine2.setFocus(true, BASE + 60_000);
    engine2.noteActivity(BASE + 60_000);
    engine2.setSnapshot({ minutesAway: 400 });
    expect(await engine2.evaluateScheduled(BASE + 60_000)).toBeNull();
  });

  it('chưa activity 60s gần nhất → chặn (trừ welcome đã focus)', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine = createProactivityEngine({ getNow: () => BASE + 10 * 60_000 });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE); // 10 phút trước — ngoài window 60s
    engine.setSnapshot({ minutesIdle: 12 });
    expect(await engine.evaluateScheduled(BASE + 10 * 60_000)).toBeNull();
    engine.noteActivity(BASE + 10 * 60_000);
    expect((await engine.evaluateScheduled(BASE + 10 * 60_000))?.trigger).toBe('check-in');
  });

  it('priority: welcome (1) > srs-due/care (2) > check-in (3)', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine = createProactivityEngine({ getNow: () => BASE });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE);
    engine.setSnapshot({ minutesAway: 300, srsDueCount: 6, happiness: 10, minutesIdle: 20 });
    expect((await engine.evaluateScheduled(BASE))?.trigger).toBe('welcome-back');
  });

  it('trần khối lượng 6/giờ', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    let now = BASE;
    const engine = createProactivityEngine({ getNow: () => now });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE);
    for (let i = 0; i < 6; i += 1) {
      engine.markFired('check-in', now);
      now += 2 * 60_000;
    }
    engine.setSnapshot({ minutesIdle: 30 });
    expect(await engine.evaluateScheduled(now)).toBeNull();
  });

  it('srs-due: due ≥5, 1 lần/session, gợi ý next-quest', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine = createProactivityEngine({ getNow: () => BASE });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE);
    engine.setSnapshot({ srsDueCount: 5 });
    const msg = await engine.evaluateScheduled(BASE);
    expect(msg?.trigger).toBe('srs-due');
    expect(msg?.suggestedAction).toBe('next-quest');
    engine.markFired('srs-due', BASE);
    expect(await engine.evaluateScheduled(BASE + 5 * 60_000)).toBeNull();
  });

  it('snapshot topConfusion → prompt LLM chứa pattern lỗi', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const llmGenerate = vi.fn().mockResolvedValue(JSON.stringify({ text: 'ok' }));
    const engine = createProactivityEngine({ getNow: () => BASE, llmGenerate });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE);
    engine.setSnapshot({ srsDueCount: 6, topConfusion: 'backyard: hay nhầm với garden (3 lần)' });
    await engine.evaluateScheduled(BASE);
    expect(llmGenerate.mock.calls[0][0]).toContain('backyard: hay nhầm với garden');
  });

  it('streak-save: chưa học hôm nay + <2h tới nửa đêm, gate ngày', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine = createProactivityEngine({ getNow: () => BASE });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE);
    engine.setSnapshot({ studiedToday: false, streak: 5 });
    const msg = await engine.evaluateScheduled(BASE);
    expect(msg?.trigger).toBe('streak-save');
    expect(msg?.text).toContain('5 ngày');
    engine.markFired('streak-save', BASE);
    expect(await engine.evaluateScheduled(BASE + 60_000)).toBeNull();
  });

  it('game-comment: cooldown riêng 20s + toàn cục 90s', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    let now = BASE;
    const engine = createProactivityEngine({ getNow: () => now });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE);
    const msg = engine.evaluateGameComment('win');
    expect(msg?.trigger).toBe('game-comment');
    expect(msg?.priority).toBe(3);
    engine.markFired('game-comment', now);
    now += 10_000;
    expect(engine.evaluateGameComment('combo')).toBeNull();
    now += 10_000; // đủ 20s cooldown riêng nhưng mới 20s từ global
    expect(engine.evaluateGameComment('combo')).toBeNull();
    now += 70_000;
    expect(engine.evaluateGameComment('combo')?.text).toContain('Combo');
  });

  it('check-in bị chặn khi chat panel đang mở (pri 3 chờ)', async () => {
    const { createProactivityEngine } = await import('./companionProactivity');
    const engine = createProactivityEngine({ getNow: () => BASE });
    engine.setFocus(true, BASE);
    engine.noteActivity(BASE);
    engine.setChatPanelOpen(true);
    engine.setSnapshot({ minutesIdle: 12 });
    expect(await engine.evaluateScheduled(BASE)).toBeNull();
  });

  describe('Proactivity 2.0 — LLM sinh lời nhắc', () => {
    it('welcome-back gọi llmGenerate với snapshot, dùng text trả về', async () => {
      const { createProactivityEngine } = await import('./companionProactivity');
      const llmGenerate = vi.fn().mockResolvedValue(
        JSON.stringify({ kind: 'question', text: 'Chào cậu quay lại! Ôn hedgehog không?', emote: 'wave' }),
      );
      const engine = createProactivityEngine({ getNow: () => BASE, llmGenerate });
      engine.setFocus(true, BASE);
      engine.noteActivity(BASE);
      engine.setSnapshot({ minutesAway: 300 });
      const msg = await engine.evaluateScheduled(BASE);
      expect(llmGenerate).toHaveBeenCalledOnce();
      expect(llmGenerate.mock.calls[0][0]).toContain('300');
      expect(msg?.trigger).toBe('welcome-back');
      expect(msg?.text).toBe('Chào cậu quay lại! Ôn hedgehog không?');
    });

    it('srs-due gọi llmGenerate, fallback template khi LLM ném lỗi', async () => {
      const { createProactivityEngine } = await import('./companionProactivity');
      const llmGenerate = vi.fn().mockRejectedValue(new Error('timeout'));
      const engine = createProactivityEngine({ getNow: () => BASE, llmGenerate });
      engine.setFocus(true, BASE);
      engine.noteActivity(BASE);
      engine.setSnapshot({ srsDueCount: 6 });
      const msg = await engine.evaluateScheduled(BASE);
      expect(llmGenerate).toHaveBeenCalledOnce();
      expect(msg?.trigger).toBe('srs-due');
      expect(msg?.text).toContain('sắp quên');
    });

    it('LLM trả JSON hỏng → fallback template', async () => {
      const { createProactivityEngine } = await import('./companionProactivity');
      const llmGenerate = vi.fn().mockResolvedValue('không phải json');
      const engine = createProactivityEngine({ getNow: () => BASE, llmGenerate });
      engine.setFocus(true, BASE);
      engine.noteActivity(BASE);
      engine.setSnapshot({ streak: 5, studiedToday: false });
      const msg = await engine.evaluateScheduled(BASE);
      expect(llmGenerate).toHaveBeenCalledOnce();
      expect(msg?.trigger).toBe('streak-save');
      expect(msg?.text).toContain('5 ngày');
    });

    it('guard in-flight: tick chồng trong lúc LLM đang sinh → null, không gọi LLM lần 2', async () => {
      const { createProactivityEngine } = await import('./companionProactivity');
      let releaseLlm!: (v: string) => void;
      const llmGenerate = vi.fn().mockImplementation(
        () => new Promise<string>((resolve) => { releaseLlm = resolve; })
      );
      const engine = createProactivityEngine({ getNow: () => BASE, llmGenerate });
      engine.setFocus(true, BASE);
      engine.noteActivity(BASE);
      engine.setSnapshot({ minutesAway: 300 });
      const first = engine.evaluateScheduled(BASE);
      expect(await engine.evaluateScheduled(BASE + 1000)).toBeNull();
      releaseLlm(JSON.stringify({ text: 'Chào cậu!' }));
      const msg = await first;
      expect(llmGenerate).toHaveBeenCalledOnce();
      expect(msg?.text).toBe('Chào cậu!');
    });

    it('care-nudge + game-comment không gọi llmGenerate (template tức thì)', async () => {
      const { createProactivityEngine } = await import('./companionProactivity');
      const llmGenerate = vi.fn().mockResolvedValue(JSON.stringify({ text: 'x' }));
      const engine = createProactivityEngine({ getNow: () => BASE, llmGenerate });
      engine.setFocus(true, BASE);
      engine.noteActivity(BASE);
      engine.setSnapshot({ happiness: 10 });
      const care = await engine.evaluateScheduled(BASE);
      expect(llmGenerate).not.toHaveBeenCalled();
      expect(care?.trigger).toBe('care-nudge');
      expect(care?.text).toContain('ăn');

      llmGenerate.mockClear();
      const game = engine.evaluateGameComment('win');
      expect(llmGenerate).not.toHaveBeenCalled();
      expect(game?.trigger).toBe('game-comment');
    });
  });
});
