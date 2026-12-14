import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { hasLocalClaudeBinary } from '@/src/utils/lessonAutoGenServer';

export async function GET() {
  const hasCcDriverKey = Boolean(
    process.env.CC_DRIVER_GLM_AUTH_TOKEN?.trim() ||
      process.env.ANTHROPIC_AUTH_TOKEN?.trim()
  );
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const cwd = process.cwd();
  const hasClaudeCli = hasLocalClaudeBinary(cwd);
  const hasLessonSkill = existsSync(
    join(cwd, '.claude', 'skills', 'lesson-architect', 'SKILL.md')
  );
  const hasResearchKit = existsSync(join(cwd, 'tools', 'lesson-kit', 'research.mjs'));
  const llmProvider = hasCcDriverKey ? 'wakii-cc-driver' : hasGeminiKey ? 'gemini' : 'none';
  return Response.json({
    ok: true,
    hasLlmKey: hasCcDriverKey || hasGeminiKey,
    hasCcDriverKey,
    hasGeminiKey,
    hasClaudeCli,
    hasLessonSkill,
    hasResearchKit,
    llmProvider,
  });
}
