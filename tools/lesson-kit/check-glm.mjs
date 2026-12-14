#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ClaudeDriver } from 'wakii-cc-driver';

const cwd = process.cwd();

function resolveClaudeBin() {
  const candidates = [
    join(cwd, 'node_modules', '.bin', 'claude'),
    join(cwd, 'node_modules', '@anthropic-ai', 'claude-code-linux-x64', 'claude'),
    join(cwd, 'node_modules', '@anthropic-ai', 'claude-code-linux-arm64', 'claude'),
    join(cwd, 'node_modules', '@anthropic-ai', 'claude-code-darwin-arm64', 'claude'),
    join(cwd, 'node_modules', '@anthropic-ai', 'claude-code-darwin-x64', 'claude'),
  ];
  return candidates.find((p) => existsSync(p)) || 'claude';
}

async function main() {
  const settingsPath = join(cwd, '.claude', 'settings.json');
  const skillPath = join(cwd, '.claude', 'skills', 'lesson-architect', 'SKILL.md');
  const researchPath = join(cwd, 'tools', 'lesson-kit', 'research.mjs');

  const token =
    process.env.CC_DRIVER_GLM_AUTH_TOKEN?.trim() ||
    process.env.ANTHROPIC_AUTH_TOKEN?.trim() ||
    '';
  const baseUrl =
    process.env.CC_DRIVER_GLM_BASE_URL?.trim() || 'https://api.z.ai/api/anthropic';
  const model = process.env.CC_DRIVER_GLM_MODEL?.trim() || 'glm-4.6';
  const haikuModel =
    process.env.ANTHROPIC_DEFAULT_HAIKU_MODEL?.trim() || 'glm-4.5-air';

  let settingsValid = false;
  if (existsSync(settingsPath)) {
    try {
      const parsed = JSON.parse(readFileSync(settingsPath, 'utf8'));
      settingsValid = Boolean(parsed?.env?.ANTHROPIC_DEFAULT_HAIKU_MODEL);
    } catch {
      settingsValid = false;
    }
  }

  const claudeCommand = resolveClaudeBin();
  const driver = new ClaudeDriver({
    provider: 'glm',
    providerProfile: {
      authToken: token || 'probe-placeholder',
      baseUrl,
      model,
    },
    workdir: cwd,
    claudeCommand,
    skills: ['lesson-architect'],
    permissions: {
      mode: 'default',
      allowedTools: ['Bash', 'Read'],
      disallowedTools: ['Edit', 'Write', 'WebFetch', 'WebSearch'],
    },
    env: {
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
      API_TIMEOUT_MS: '300000',
      ANTHROPIC_DEFAULT_HAIKU_MODEL: haikuModel,
      ANTHROPIC_DEFAULT_SONNET_MODEL: model,
      ANTHROPIC_DEFAULT_OPUS_MODEL: model,
    },
  });

  const health = await driver.checkHealth();
  let livePing = null;
  let error = null;

  if (!token) {
    error = 'Missing CC_DRIVER_GLM_AUTH_TOKEN / ANTHROPIC_AUTH_TOKEN in environment.';
  } else if (!health.ok) {
    error = health.error || 'Claude CLI health check failed.';
  } else {
    try {
      const job = driver.run({
        task: 'Reply with exact word OK and nothing else.',
      });
      const timer = setTimeout(() => {
        try {
          job.cancel();
        } catch {
          // ignore
        }
      }, 20_000);
      const res = await job.done.finally(() => clearTimeout(timer));
      livePing = Boolean(res?.ok);
      if (!livePing) {
        error = 'Claude Code returned empty response from GLM endpoint.';
      }
    } catch (err) {
      livePing = false;
      error = err instanceof Error ? err.message : String(err);
    }
  }

  const report = {
    ok: Boolean(health.ok && settingsValid && livePing),
    claudeCommand,
    claudeVersion: health.version || null,
    hasClaudeSettings: settingsValid,
    hasLessonSkill: existsSync(skillPath),
    hasResearchKit: existsSync(researchPath),
    hasToken: Boolean(token),
    baseUrl,
    model,
    haikuModel,
    livePing,
    ...(error ? { error } : {}),
  };

  console.log(JSON.stringify(report, null, 2));
  if (process.argv.includes('--strict') && !report.ok) {
    process.exitCode = 1;
  }
}

void main();
