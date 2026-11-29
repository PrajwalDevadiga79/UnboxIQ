import type { Language } from '@/types';

export interface SpeakOptions {
  voiceURI?: string;
  rate?: number;
  pitch?: number;
  onStart?: () => void;
  onEnd?: () => void;
}

const BCP47_MAP: Record<Language, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  kn: 'kn-IN',
};

const ROBOTIC_VOICE_RE =
  /\b(david|zira|mark|ravi|heera|hemant|kalpana|hazel|george|susan|espeak|festival)\b/i;

const NATURAL_VOICE_RE =
  /\b(natural|online|neural|wavenet|studio|enhanced|premium|siri)\b/i;

const PREFERRED_NAMES_RE =
  /\b(neerja|swara|sapna|aria|jenny|sonia|libby|ava|emma|samantha|veena|lekha|kanya|prabhat|madhur|gagan|rishi|google uk english female|google us english|google हिन्दी|google ಕನ್ನಡ)\b/i;

export function cleanSpeechText(text: string, lang: Language = 'en'): string {
  const currencyWord = lang === 'hi' ? ' रुपये' : lang === 'kn' ? ' ರೂಪಾಯಿ' : ' rupees';

  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_~`#]+/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/₹\s?([\d,]+(?:\.\d+)?)/g, `$1${currencyWord}`)
    .replace(/\bORD-(\d+)\b/gi, lang === 'en' ? 'Order $1' : 'ऑर्डर $1')
    .replace(/%/g, ' percent')
    .replace(/\s+/g, ' ')
    .trim();
}

export function scoreVoice(voice: SpeechSynthesisVoice, lang: Language): number {
  const voiceLang = voice.lang.toLowerCase();
  const prefix = lang === 'hi' ? 'hi' : lang === 'kn' ? 'kn' : 'en';
  if (!voiceLang.startsWith(prefix)) return -1000;

  let score = 0;
  const name = voice.name;

  if (NATURAL_VOICE_RE.test(name)) score += 120;
  if (/^google\b/i.test(name)) score += 95;
  if (PREFERRED_NAMES_RE.test(name)) score += 65;
  if (!voice.localService) score += 25;
  if (/female|woman|girl/i.test(name)) score += 15;
  if (ROBOTIC_VOICE_RE.test(name)) score -= 85;

  const target = BCP47_MAP[lang].toLowerCase();
  if (voiceLang === target) {
    score += 30;
  } else if (lang === 'en' && (voiceLang === 'en-gb' || voiceLang === 'en-us')) {
    score += 22;
  }

  return score;
}

export function getVoicesForLanguage(lang: Language): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const all = window.speechSynthesis.getVoices();
  if (!all || all.length === 0) return [];

  return all
    .filter((v) => scoreVoice(v, lang) > -500)
    .sort((a, b) => scoreVoice(b, lang) - scoreVoice(a, lang));
}

export function getBestVoice(
  lang: Language,
  preferredVoiceURI?: string
): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const all = window.speechSynthesis.getVoices();
  if (!all || all.length === 0) return null;

  if (preferredVoiceURI) {
    const prefix = lang === 'hi' ? 'hi' : lang === 'kn' ? 'kn' : 'en';
    const chosen = all.find(
      (v) => v.voiceURI === preferredVoiceURI && v.lang.toLowerCase().startsWith(prefix)
    );
    if (chosen) return chosen;
  }

  const ranked = getVoicesForLanguage(lang);
  return ranked[0] || null;
}

export function formatVoiceLabel(voice: SpeechSynthesisVoice): string {
  return voice.name
    .replace(/^Microsoft\s+/i, '')
    .replace(/\s+Online\s+\(Natural\)\s*/i, ' (Natural) ')
    .replace(/\s*-\s*English\s*\([^)]+\)/i, '')
    .replace(/\s*-\s*Hindi\s*\([^)]+\)/i, '')
    .replace(/\s*-\s*Kannada\s*\([^)]+\)/i, '')
    .trim();
}

export function stopSpeaking() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

function speakWithLoadedVoices(
  cleanedText: string,
  lang: Language,
  options?: SpeakOptions
) {
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(cleanedText);
  const targetBcp47 = BCP47_MAP[lang];
  const bestVoice = getBestVoice(lang, options?.voiceURI);

  if (bestVoice) {
    utterance.voice = bestVoice;
    utterance.lang = bestVoice.lang;
  } else {
    utterance.lang = targetBcp47;
  }

  utterance.rate = options?.rate ?? 1.0;
  utterance.pitch = options?.pitch ?? 1.02;
  if (options?.onStart) utterance.onstart = options.onStart;
  if (options?.onEnd) {
    utterance.onend = options.onEnd;
    utterance.onerror = options.onEnd;
  }

  window.speechSynthesis.speak(utterance);
}

export function speakText(
  text: string,
  lang: Language = 'en',
  options?: SpeakOptions
) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return;

  const cleaned = cleanSpeechText(text, lang);
  if (!cleaned) return;

  try {
    const existingVoices = window.speechSynthesis.getVoices();
    if (existingVoices && existingVoices.length > 0) {
      speakWithLoadedVoices(cleaned, lang, options);
      return;
    }

    let spoken = false;
    const triggerSpeak = () => {
      if (spoken) return;
      spoken = true;
      window.speechSynthesis.removeEventListener?.('voiceschanged', triggerSpeak);
      speakWithLoadedVoices(cleaned, lang, options);
    };

    window.speechSynthesis.addEventListener?.('voiceschanged', triggerSpeak);
    setTimeout(triggerSpeak, 250);
  } catch (e) {
    console.warn('Speech synthesis error:', e);
  }
}
