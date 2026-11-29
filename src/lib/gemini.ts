import { GoogleGenAI } from '@google/genai';

let ai: GoogleGenAI | null = null;
let cachedKey = '';

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) return null;
  if (!ai || cachedKey !== apiKey) {
    ai = new GoogleGenAI({ apiKey });
    cachedKey = apiKey;
  }
  return ai;
}

export const PRIMARY_MODEL = 'gemini-3.5-flash';
export const FALLBACK_MODEL = 'gemini-3.5-flash-lite';
