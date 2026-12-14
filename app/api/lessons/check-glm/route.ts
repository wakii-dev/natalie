import { probeGlmClaudeSetup } from '@/src/utils/lessonAutoGenServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    const result = await probeGlmClaudeSetup();
    return Response.json(result, { status: 200 });
  } catch (err) {
    return Response.json(
      {
        ok: false,
        hasToken: Boolean(
          process.env.CC_DRIVER_GLM_AUTH_TOKEN?.trim() ||
            process.env.ANTHROPIC_AUTH_TOKEN?.trim()
        ),
        hasClaudeCli: false,
        hasLessonSkill: false,
        hasResearchKit: false,
        baseUrl:
          process.env.CC_DRIVER_GLM_BASE_URL?.trim() ||
          'https://api.z.ai/api/anthropic',
        model: process.env.CC_DRIVER_GLM_MODEL?.trim() || 'glm-4.6',
        error:
          err instanceof Error
            ? err.message
            : 'Không thể kiểm tra kết nối GLM + Claude Code.',
      },
      { status: 500 }
    );
  }
}
