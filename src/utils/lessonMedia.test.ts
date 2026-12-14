import { EventEmitter } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  buildSafeYouTubeEmbedUrl,
  extractJsonObjectFromAgentOutput,
  extractYouTubeVideoId,
  isSafeExternalHttpUrl,
  parseLessonMediaLine,
  sanitizeLessonMarkdownContent,
  validateGeneratedLessonBundle,
} from './lessonMedia';
import {
  buildLessonArchitectPrompt,
  createLessonClaudeDriver,
  probeGlmClaudeSetup,
  resolveClaudeBinaryPath,
  runLessonAutoGeneration,
  sanitizeLessonAutoGenRequest,
  type LessonSseEvent,
} from './lessonAutoGenServer';

describe('lessonMedia security & parsing', () => {
  it('blocks private/internal/non-http URLs and allows safe https URLs', () => {
    expect(isSafeExternalHttpUrl('https://upload.wikimedia.org/test.jpg')).toBe(true);
    expect(isSafeExternalHttpUrl('https://www.youtube.com/watch?v=w36yxLgwUOc')).toBe(true);
    expect(isSafeExternalHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeExternalHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeExternalHttpUrl('http://localhost:3000/api')).toBe(false);
    expect(isSafeExternalHttpUrl('http://127.0.0.1:8080')).toBe(false);
    expect(isSafeExternalHttpUrl('http://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isSafeExternalHttpUrl('http://192.168.1.10/secret')).toBe(false);
    expect(isSafeExternalHttpUrl('https://user:pass@example.com/a.jpg')).toBe(false);
  });

  it('extracts valid YouTube video IDs across standard URL variants and rejects bad hosts', () => {
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=w36yxLgwUOc')).toBe('w36yxLgwUOc');
    expect(extractYouTubeVideoId('https://youtu.be/e8YzKyot4Pc?t=12')).toBe('e8YzKyot4Pc');
    expect(extractYouTubeVideoId('https://www.youtube.com/embed/ErUZVWUP0c4')).toBe('ErUZVWUP0c4');
    expect(extractYouTubeVideoId('https://evil.example.com/watch?v=w36yxLgwUOc')).toBeNull();
    expect(buildSafeYouTubeEmbedUrl('w36yxLgwUOc')).toBe(
      'https://www.youtube-nocookie.com/embed/w36yxLgwUOc?rel=0'
    );
  });

  it('parses safe markdown image, audio, and video embeds and rejects unsafe ones', () => {
    expect(parseLessonMediaLine('![Planet Mars](https://upload.wikimedia.org/mars.jpg)')).toEqual({
      kind: 'image',
      alt: 'Planet Mars',
      url: 'https://upload.wikimedia.org/mars.jpg',
    });
    expect(
      parseLessonMediaLine('[audio:Phát âm planet](https://upload.wikimedia.org/planet.ogg)')
    ).toEqual({
      kind: 'audio',
      label: 'Phát âm planet',
      url: 'https://upload.wikimedia.org/planet.ogg',
    });
    expect(
      parseLessonMediaLine('[video:Solar System](https://www.youtube.com/watch?v=w36yxLgwUOc)')
    ).toEqual({
      kind: 'video',
      title: 'Solar System',
      url: 'https://www.youtube.com/watch?v=w36yxLgwUOc',
      youtubeId: 'w36yxLgwUOc',
    });
    expect(parseLessonMediaLine('![XSS](javascript:alert(1))')).toBeNull();
    expect(parseLessonMediaLine('[video:Fake](https://evil.com/watch?v=12345678901)')).toBeNull();
  });

  it('sanitizes lesson markdown content and validates generated bundle within Firestore limits', () => {
    const dirtyContent = [
      '# Mục tiêu',
      '![Safe](https://upload.wikimedia.org/a.jpg)',
      '![Bad](http://127.0.0.1/secret.png)',
      '[audio:Bad](javascript:alert(1))',
      '[video:Good](https://youtu.be/w36yxLgwUOc)',
    ].join('\n');

    const cleaned = sanitizeLessonMarkdownContent(dirtyContent);
    expect(cleaned).toContain('![Safe](https://upload.wikimedia.org/a.jpg)');
    expect(cleaned).toContain('[video:Good](https://youtu.be/w36yxLgwUOc)');
    expect(cleaned).not.toContain('127.0.0.1');
    expect(cleaned).not.toContain('javascript:');

    const bundle = validateGeneratedLessonBundle({
      unitLabel: 'Unit 6 · Space',
      title: 'Solar System Adventure',
      summary: 'Khám phá 8 hành tinh cùng từ vựng Flyers.',
      content: dirtyContent,
      vocabItems: [
        {
          en: 'planet',
          vi: 'hành tinh',
          pos: 'n',
          ipa: '/ˈplænət/',
          image: 'https://upload.wikimedia.org/planet.jpg',
        },
        {
          en: 'orbit',
          vi: 'quỹ đạo',
          image: 'javascript:alert(2)',
        },
      ],
      worksheetQuestions: [
        {
          type: 'mcq',
          prompt: 'Which star is at the center of our Solar System?',
          options: ['The Sun', 'Mars', 'The Moon', 'Jupiter'],
          correctAnswer: 'The Sun',
          points: 2,
        },
      ],
      sources: [
        { title: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Solar_System', kind: 'web' },
        { title: 'Internal', url: 'http://localhost:8080/admin', kind: 'web' },
      ],
    });

    expect(bundle.vocabItems).toHaveLength(2);
    expect(bundle.vocabItems[0].image).toBe('https://upload.wikimedia.org/planet.jpg');
    expect(bundle.vocabItems[1].image).toBeUndefined();
    expect(bundle.sources).toHaveLength(1);
    expect(bundle.worksheetQuestions).toHaveLength(1);
  });

  it('extracts JSON from fenced markdown output cleanly', () => {
    const parsed = extractJsonObjectFromAgentOutput(
      'Done researching.\n```json\n{"title":"Space Lesson","content":"# Hello"}\n```'
    );
    expect(parsed.title).toBe('Space Lesson');
  });
});

describe('lessonAutoGenServer', () => {
  it('resolves Claude binary across standalone hosting layout without .bin symlink', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'claude-bin-test-'));
    try {
      const standaloneBinDir = join(
        tempDir,
        'node_modules',
        '@anthropic-ai',
        'claude-code-linux-x64'
      );
      mkdirSync(standaloneBinDir, { recursive: true });
      const binFile = join(standaloneBinDir, 'claude');
      writeFileSync(binFile, '#!/bin/sh\necho ok\n');

      expect(resolveClaudeBinaryPath(tempDir)).toBe(binFile);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('sanitizes request payloads and builds prompt referencing research.mjs', () => {
    const req = sanitizeLessonAutoGenRequest({
      topic: 'Solar System & Planets',
      vocabCount: 50,
      includeWorksheet: true,
    });
    expect(req.vocabCount).toBe(16);
    const prompt = buildLessonArchitectPrompt(req);
    expect(prompt).toContain('research.mjs');
    expect(prompt).toContain('Solar System & Planets');
    expect(prompt).toContain('Worksheet');
  });

  it('streams toolUse, assistantMessage, and validated result from ClaudeDriver', async () => {
    const fakeJob = Object.assign(new EventEmitter(), {
      cancel: vi.fn(),
      done: Promise.resolve({
        ok: true,
        result: JSON.stringify({
          unitLabel: 'Unit 6',
          title: 'The Solar System',
          summary: 'Learn planet names in English',
          content: '# Warm-up\n[video:Dr Binocs](https://www.youtube.com/watch?v=w36yxLgwUOc)',
          vocabItems: [{ en: 'planet', vi: 'hành tinh', ipa: '/ˈplænət/' }],
          sources: [{ title: 'Wiki', url: 'https://en.wikipedia.org/wiki/Solar_System', kind: 'web' }],
        }),
        sessionId: 'sess-1',
        totalCostUsd: 0.01,
        numTurns: 2,
        usage: null,
        raw: {},
      }),
    });

    const fakeDriver = {
      run: vi.fn(() => {
        queueMicrotask(() => {
          fakeJob.emit('toolUse', {
            type: 'toolUse',
            tool: 'Bash',
            input: { command: 'node tools/lesson-kit/research.mjs research --topic "Solar"' },
            raw: {},
          });
          fakeJob.emit('assistantMessage', {
            type: 'assistantMessage',
            text: 'Đã tìm xong tài liệu từ Wikipedia và YouTube.',
            raw: {},
          });
        });
        return fakeJob as never;
      }),
    };

    const events: LessonSseEvent[] = [];
    const req = sanitizeLessonAutoGenRequest({ topic: 'Solar System' });
    const bundle = await runLessonAutoGeneration({
      request: req,
      driver: fakeDriver,
      onEvent: (ev) => events.push(ev),
    });

    expect(bundle.title).toBe('The Solar System');
    expect(events.some((e) => e.type === 'tool')).toBe(true);
    expect(events.some((e) => e.type === 'thought')).toBe(true);
    expect(events.some((e) => e.type === 'result')).toBe(true);
  });

  it('configures ClaudeDriver with Z.AI GLM model aliases and non-essential traffic disabled', () => {
    const driver = createLessonClaudeDriver('test-glm-token') as unknown as {
      options?: {
        provider?: string;
        env?: Record<string, string>;
        providerProfile?: { authToken?: string; model?: string };
      };
    };

    const opts = driver.options ?? (driver as unknown as Record<string, unknown>);
    expect(JSON.stringify(opts)).toContain('glm-4.5-air');
    expect(JSON.stringify(opts)).toContain('CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC');
    expect(JSON.stringify(opts)).toContain('API_TIMEOUT_MS');
  });

  it('reports local Claude CLI, skill, and research kit status when GLM token is absent', async () => {
    const prevCc = process.env.CC_DRIVER_GLM_AUTH_TOKEN;
    const prevAnth = process.env.ANTHROPIC_AUTH_TOKEN;
    delete process.env.CC_DRIVER_GLM_AUTH_TOKEN;
    delete process.env.ANTHROPIC_AUTH_TOKEN;

    try {
      const probe = await probeGlmClaudeSetup();
      expect(probe.ok).toBe(false);
      expect(probe.hasToken).toBe(false);
      expect(probe.hasClaudeCli).toBe(true);
      expect(probe.hasLessonSkill).toBe(true);
      expect(probe.hasResearchKit).toBe(true);
      expect(probe.baseUrl).toBe('https://api.z.ai/api/anthropic');
      expect(probe.error).toContain('CC_DRIVER_GLM_AUTH_TOKEN');
    } finally {
      if (prevCc !== undefined) process.env.CC_DRIVER_GLM_AUTH_TOKEN = prevCc;
      if (prevAnth !== undefined) process.env.ANTHROPIC_AUTH_TOKEN = prevAnth;
    }
  });
});
