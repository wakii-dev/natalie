import { GoogleGenAI } from '@google/genai';

const DEFAULT_HEADERS = {
  'User-Agent': 'aistudio-build',
};

let cachedAi: GoogleGenAI | null = null;
let cachedAudioAi: GoogleGenAI | null = null;
let cachedKey = '';

export function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
}

export function getGeminiClients(): { ai: GoogleGenAI; audioAi: GoogleGenAI } | null {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;

  if (!cachedAi || !cachedAudioAi || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: DEFAULT_HEADERS },
    });
    // Audio transcription and TTS require v1beta (SDK 3.0+ defaults to v1).
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: DEFAULT_HEADERS },
    });
  }

  return { ai: cachedAi, audioAi: cachedAudioAi };
}

export function extractJsonObject<T>(rawText: string): T | null {
  if (!rawText) return null;
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}
