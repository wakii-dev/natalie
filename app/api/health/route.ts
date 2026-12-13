export async function GET() {
  const hasCcDriverKey = Boolean(
    process.env.CC_DRIVER_GLM_AUTH_TOKEN?.trim() ||
      process.env.ANTHROPIC_AUTH_TOKEN?.trim()
  );
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const llmProvider = hasCcDriverKey ? 'wakii-cc-driver' : hasGeminiKey ? 'gemini' : 'none';
  return Response.json({
    ok: true,
    hasLlmKey: hasCcDriverKey || hasGeminiKey,
    hasCcDriverKey,
    hasGeminiKey,
    llmProvider,
  });
}
