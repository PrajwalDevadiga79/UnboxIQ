'use client';

import { useState, useRef, useEffect } from 'react';
import {
  Send,
  Mic,
  Square,
  Bot,
  User,
  Lightbulb,
  Package,
  ShieldCheck,
  AlertCircle,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useTranslation } from '@/i18n/LanguageContext';
import { useStore } from '@/store/useStore';
import {
  speakText,
  stopSpeaking,
  getVoicesForLanguage,
  formatVoiceLabel,
} from '@/lib/speech';
import { startWavAudioCapture, transcribeAudioClip, type AudioCaptureSession } from '@/lib/wav-recorder';
import type { BuyerAssistantMessage, Language } from '@/types';

const LANG_LABELS: Record<Language, string> = {
  en: 'English',
  hi: 'हिन्दी',
  kn: 'ಕನ್ನಡ',
};

export function BuyerAssistant() {
  const { t, language } = useTranslation();
  const orders = useStore((s) => s.orders);
  const demoMode = useStore((s) => s.demoMode);

  const [selectedOrderId, setSelectedOrderId] = useState(orders[0]?.orderId || '');
  const [messages, setMessages] = useState<BuyerAssistantMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceLevel, setVoiceLevel] = useState(0);
  const [voiceDetectedLang, setVoiceDetectedLang] = useState<Language | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return window.localStorage.getItem('unboxiq-assistant-voice') || '';
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const wavSessionRef = useRef<AudioCaptureSession | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);
  const baseInputRef = useRef('');

  const cleanupVoice = () => {
    if (wavSessionRef.current) {
      wavSessionRef.current.cancel();
      wavSessionRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
      } catch {
        // ignore if already stopped
      }
      recognitionRef.current = null;
    }
    setVoiceLevel(0);
  };

  useEffect(() => {
    if (!selectedOrderId && orders.length > 0) {
      setSelectedOrderId(orders[0].orderId);
    }
  }, [orders, selectedOrderId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Clean up audio capture on unmount
  useEffect(() => {
    return () => {
      cleanupVoice();
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const refreshVoices = () => {
      setAvailableVoices(getVoicesForLanguage(language));
    };
    refreshVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', refreshVoices);
    };
  }, [language]);

  const selectedOrder = orders.find((o) => o.orderId === selectedOrderId);

  const combineWithBase = (spoken: string) => {
    const cleanSpoken = spoken.trim();
    const base = baseInputRef.current.trim();
    if (!cleanSpoken) return base;
    return base ? `${base} ${cleanSpoken}` : cleanSpoken;
  };

  const sendPayload = async (
    params: { question?: string; audioBase64?: string },
    speakReply: boolean
  ) => {
    if (!selectedOrder) return;
    if (!params.question?.trim() && !params.audioBase64) return;

    const userMsg: BuyerAssistantMessage = {
      role: 'user',
      content: params.question?.trim() || '🎤 Voice message',
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setVoiceDetectedLang(null);
    setErrorMsg(null);
    setLoading(true);

    try {
      const res = await fetch('/api/buyer-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: selectedOrder.orderId,
          question: params.question?.trim(),
          audioBase64: params.audioBase64,
          mode: 'chat',
          lang: language,
          demoMode,
          orderContext: {
            skuName: selectedOrder.skuName,
            skuCategory: selectedOrder.skuCategory,
            itemValue: selectedOrder.itemValue,
            dispatchWeight: selectedOrder.dispatchWeight,
            tagSealIntact: selectedOrder.tagSealIntact,
            dispatchTimestamp: selectedOrder.dispatchTimestamp,
            returnPolicy: selectedOrder.returnPolicy,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to get response from AI assistant');
      }

      const detectedLang: Language =
        data.detectedLang === 'kn' || data.detectedLang === 'hi' || data.detectedLang === 'en'
          ? data.detectedLang
          : language;

      const assistantMsg: BuyerAssistantMessage = {
        role: 'assistant',
        content: data.answer || 'No response generated.',
        tips: data.tips || [],
        detectedLang,
        timestamp: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, assistantMsg]);

      if ((speakReply || autoSpeak) && data.answer) {
        speakText(data.answer, detectedLang, { voiceURI: selectedVoiceURI || undefined });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong.';
      setErrorMsg(msg);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `Unable to reach Live AI: ${msg}`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const transcribeAudioIntoTextbox = async (audioBase64: string) => {
    setIsTranscribing(true);
    try {
      const { transcript, detectedLang } = await transcribeAudioClip(
        audioBase64,
        language,
        selectedOrder?.orderId || ''
      );

      if (transcript) {
        setInput(combineWithBase(transcript));
        setVoiceDetectedLang(detectedLang);
        setTimeout(() => inputRef.current?.focus(), 20);
      } else {
        setErrorMsg('No speech detected — please tap the mic and speak clearly.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not transcribe voice.');
    } finally {
      setIsTranscribing(false);
    }
  };

  const startBrowserSpeechFallback = () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const win = window as any;
    const SpeechRecognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRecognition) return false;

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = language === 'hi' ? 'hi-IN' : language === 'kn' ? 'kn-IN' : 'en-IN';
      recognition.interimResults = true;
      recognition.continuous = true;

      recognition.onstart = () => setIsListening(true);
      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
        setVoiceDetectedLang(language);
        setTimeout(() => inputRef.current?.focus(), 20);
      };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      recognition.onresult = (event: any) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          combined += event.results[i][0].transcript + ' ';
        }
        const cleaned = combined.trim();
        if (cleaned) {
          setInput(combineWithBase(cleaned));
        }
      };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      recognition.onerror = (event: any) => {
        setIsListening(false);
        if (event?.error === 'not-allowed') {
          setErrorMsg('Microphone permission denied. Allow mic access in browser settings.');
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
      return true;
    } catch {
      return false;
    }
  };

  const handleSend = () => sendPayload({ question: input }, false);

  const stopRecording = () => {
    if (wavSessionRef.current) {
      wavSessionRef.current.stop();
      wavSessionRef.current = null;
      return;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
    setVoiceLevel(0);
  };

  const handleVoice = async () => {
    if (isListening) {
      stopRecording();
      return;
    }

    setErrorMsg(null);
    setVoiceDetectedLang(null);
    baseInputRef.current = input.trim();

    // In Live AI mode, capture lossless 16kHz PCM WAV WITHOUT launching Chrome SpeechRecognition
    // (SpeechRecognition forces a single language like en-IN and conflicts on Windows audio capture).
    if (!demoMode) {
      try {
        setIsListening(true);
        const session = await startWavAudioCapture({
          onLevel: (lvl) => setVoiceLevel(lvl),
          onComplete: (audioDataUrl, hadSpeech) => {
            wavSessionRef.current = null;
            setIsListening(false);
            setVoiceLevel(0);
            if (!audioDataUrl || !hadSpeech) {
              setErrorMsg('No speech detected — tap the mic and speak clearly into your microphone.');
              return;
            }
            transcribeAudioIntoTextbox(audioDataUrl);
          },
          onError: (msg) => {
            wavSessionRef.current = null;
            setIsListening(false);
            setVoiceLevel(0);
            setErrorMsg(msg);
          },
        });
        wavSessionRef.current = session;
        return;
      } catch (err) {
        wavSessionRef.current = null;
        setIsListening(false);
        setVoiceLevel(0);
        const msg = err instanceof Error ? err.message : '';
        if (/denied|permission|notallowed/i.test(msg)) {
          setErrorMsg('Microphone permission denied. Please allow mic access in your browser.');
          return;
        }
        console.warn('WAV recorder unavailable, falling back to browser SpeechRecognition:', err);
      }
    }

    // Demo Mode (or browser audio fallback): Web Speech API in currently selected header language
    const started = startBrowserSpeechFallback();
    if (!started) {
      setErrorMsg('Microphone permission denied or voice input is not supported in this browser.');
    }
  };

  const starterQuestions = [
    'Can I return this item?',
    'How many orders are returned — fake vs genuine?',
    'क्या मैं बिना टैग के वापस कर सकता हूँ?',
    'ನಾನು ಇದನ್ನು ವಾಪಸ್ ಕೊಡಬಹುದಾ?',
  ];

  return (
    <div className="space-y-8">
      <div className="border-b border-border pb-5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
          Multilingual Order &amp; Policy Support
        </span>
        <h1 className="font-display text-3xl font-semibold text-foreground mt-1">
          {t('buyerTitle')}
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Speak or type in <strong>English</strong>, <strong>हिन्दी</strong>, or <strong>ಕನ್ನಡ</strong> — automatically detects your language and answers in the same language.
        </p>
      </div>

      {orders.length === 0 ? (
        <div className="bg-card border border-border rounded-3xl p-10 text-center text-sm text-muted-foreground">
          No orders logged yet. Add a Dispatch Digital Twin in Warehouse Scan first so the assistant can ground answers in your order&apos;s SKU policy.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-card border border-border rounded-3xl p-6 space-y-5">
            <div>
              <label className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
                <Package className="w-4 h-4 text-primary" />
                {t('selectYourOrder')}
              </label>
              <select
                value={selectedOrderId}
                onChange={(e) => {
                  setSelectedOrderId(e.target.value);
                  setMessages([]);
                  setErrorMsg(null);
                }}
                className="w-full bg-card-elevated border border-border rounded-xl px-3.5 py-2.5 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-secondary"
              >
                {orders.map((o) => (
                  <option key={o.orderId} value={o.orderId}>
                    {o.orderId} — {o.skuName} (₹{o.itemValue.toLocaleString('en-IN')})
                  </option>
                ))}
              </select>
            </div>

            {selectedOrder && (
              <div className="space-y-4">
                <div className="bg-card-elevated border border-border rounded-2xl p-4 flex items-center gap-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={selectedOrder.dispatchImageBase64}
                    alt={selectedOrder.skuName}
                    className="w-20 h-20 rounded-xl border border-border object-cover bg-white shrink-0"
                  />
                  <div className="space-y-1">
                    <div className="font-mono-tabular text-xs font-bold text-primary">
                      {selectedOrder.orderId}
                    </div>
                    <div className="text-sm font-semibold text-foreground">
                      {selectedOrder.skuName}
                    </div>
                    <div className="inline-flex items-center gap-1 text-[11px] font-medium text-success bg-success-bg px-2 py-0.5 rounded-full">
                      <ShieldCheck className="w-3 h-3" />
                      {selectedOrder.tagSealIntact ? 'Tag Logged Intact' : 'Logged'} ({selectedOrder.dispatchWeight}g)
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-secondary/15 border border-secondary/35 rounded-2xl text-xs space-y-1.5">
                  <p className="font-bold uppercase tracking-wider text-primary text-[11px]">
                    Store SKU Return Policy
                  </p>
                  <p className="text-foreground leading-relaxed">{selectedOrder.returnPolicy}</p>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-card border border-border rounded-3xl overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 border-b border-border bg-card-elevated flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-secondary/25 text-primary flex items-center justify-center">
                  <Bot className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-foreground">Shopper Policy Assistant</p>
                  <p className="text-[11px] text-muted-foreground">
                    Auto-Detect (EN / हि / ಕ) • {selectedOrderId}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {availableVoices.length > 0 && (
                  <select
                    value={selectedVoiceURI}
                    onChange={(e) => {
                      const nextUri = e.target.value;
                      setSelectedVoiceURI(nextUri);
                      if (typeof window !== 'undefined') {
                        if (nextUri) {
                          window.localStorage.setItem('unboxiq-assistant-voice', nextUri);
                        } else {
                          window.localStorage.removeItem('unboxiq-assistant-voice');
                        }
                      }
                      const sampleText =
                        language === 'hi'
                          ? 'नमस्ते, मैं आपकी ऑर्डर और रिटर्न नीति में मदद करने के लिए तैयार हूँ।'
                          : language === 'kn'
                          ? 'ನಮಸ್ಕಾರ, ನಿಮ್ಮ ಆರ್ಡರ್ ಮತ್ತು ರಿಟರ್ನ್ ನೀತಿಗೆ ಸಹಾಯ ಮಾಡಲು ನಾನು ಸಿದ್ಧನಿದ್ದೇನೆ.'
                          : 'Hello! I am ready to help with your order and return policy.';
                      speakText(sampleText, language, { voiceURI: nextUri || undefined });
                    }}
                    aria-label="Select assistant voice"
                    title="Choose assistant playback voice"
                    className="max-w-[180px] truncate bg-card border border-border rounded-xl px-2.5 py-1 text-[11px] font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-secondary"
                  >
                    <option value="">Voice: Auto (Natural)</option>
                    {availableVoices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {formatVoiceLabel(v)}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (autoSpeak) {
                      stopSpeaking();
                    }
                    setAutoSpeak(!autoSpeak);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-colors ${
                    autoSpeak
                      ? 'bg-secondary/20 text-primary border-secondary/40'
                      : 'bg-card text-muted-foreground border-border'
                  }`}
                  title="Automatically read replies aloud in the detected language"
                >
                  {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  <span>{autoSpeak ? 'Voice Reply ON' : 'Voice Reply OFF'}</span>
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="mx-4 mt-3 p-3 rounded-xl bg-danger-bg border border-danger/30 text-danger text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="h-[340px] overflow-y-auto p-5 space-y-4">
              {messages.length === 0 && (
                <div className="text-center py-6 space-y-4">
                  <Bot className="w-10 h-10 mx-auto text-secondary" />
                  <p className="text-sm text-muted-foreground max-w-md mx-auto">
                    Tap the mic to speak in <strong>English</strong>, <strong>हिन्दी</strong>, or <strong>ಕನ್ನಡ</strong> — or pick a sample below:
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    {starterQuestions.map((q, idx) => (
                      <button
                        key={idx}
                        onClick={() => sendPayload({ question: q }, false)}
                        className="px-3 py-1.5 rounded-full bg-card-elevated border border-border hover:border-secondary text-xs font-medium text-foreground transition-colors"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {msg.role === 'assistant' && (
                    <div className="w-8 h-8 rounded-full bg-secondary/25 flex items-center justify-center shrink-0">
                      <Bot className="w-4 h-4 text-primary" />
                    </div>
                  )}
                  <div className={`max-w-[82%] ${msg.role === 'user' ? 'order-first' : ''}`}>
                    <div
                      className={`px-4 py-3 rounded-2xl text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-primary text-primary-foreground rounded-br-sm'
                          : 'bg-card-elevated border border-border text-foreground rounded-bl-sm'
                      }`}
                    >
                      {msg.content}
                    </div>

                    {msg.role === 'assistant' && (
                      <div className="flex items-center gap-2 mt-1.5">
                        {msg.detectedLang && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-secondary/20 text-primary">
                            {LANG_LABELS[msg.detectedLang]}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            speakText(msg.content, msg.detectedLang || language, {
                              voiceURI: selectedVoiceURI || undefined,
                            })
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                          title="Listen in detected language"
                        >
                          <Volume2 className="w-3 h-3" />
                          Listen
                        </button>
                      </div>
                    )}

                    {msg.tips && msg.tips.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {msg.tips.map((tip, j) => (
                          <span
                            key={j}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-warning-bg text-warning text-[11px] font-medium rounded-full"
                          >
                            <Lightbulb className="w-3 h-3" />
                            {tip}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {msg.role === 'user' && (
                    <div className="w-8 h-8 rounded-full bg-primary/15 flex items-center justify-center shrink-0">
                      <User className="w-4 h-4 text-primary" />
                    </div>
                  )}
                </div>
              ))}

              {loading && (
                <div className="flex gap-3">
                  <div className="w-8 h-8 rounded-full bg-secondary/25 flex items-center justify-center">
                    <Bot className="w-4 h-4 text-primary animate-pulse" />
                  </div>
                  <div className="bg-card-elevated border border-border rounded-2xl rounded-bl-sm px-4 py-3">
                    <div className="flex gap-1.5">
                      <div className="w-2 h-2 bg-secondary rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                      <div className="w-2 h-2 bg-secondary rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                      <div className="w-2 h-2 bg-secondary rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {isListening && (
              <div className="px-4 py-2 bg-danger-bg border-t border-danger/25 text-danger text-xs font-semibold flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-danger animate-ping" />
                  {demoMode
                    ? `Listening in ${LANG_LABELS[language]} (Demo Mode)...`
                    : 'Listening (EN / हिन्दी / ಕನ್ನಡ)... Speak & pause when done'}
                </span>
                {!demoMode && (
                  <div className="flex items-center gap-0.5 h-4" aria-hidden="true">
                    {[0.3, 0.55, 0.85, 1, 0.7, 0.45].map((scale, idx) => (
                      <span
                        key={idx}
                        className="w-1 bg-danger rounded-full transition-all duration-75"
                        style={{
                          height: `${Math.max(4, Math.round(4 + voiceLevel * 12 * scale))}px`,
                        }}
                      />
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={stopRecording}
                  className="px-2.5 py-0.5 rounded bg-danger text-white text-[11px] shrink-0"
                >
                  Stop
                </button>
              </div>
            )}

            {!isListening && isTranscribing && (
              <div className="px-4 py-2 bg-secondary/15 border-t border-secondary/30 text-primary text-xs font-semibold flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                <span>Detecting language &amp; putting spoken text into box...</span>
              </div>
            )}

            {!isListening && !isTranscribing && voiceDetectedLang && input.trim() && (
              <div className="px-4 py-1.5 bg-secondary/10 border-t border-secondary/25 text-primary text-[11px] font-medium flex items-center justify-between">
                <span>
                  Detected language: <strong>{LANG_LABELS[voiceDetectedLang]}</strong> — review text below or press Send
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setInput('');
                    setVoiceDetectedLang(null);
                  }}
                  className="text-muted-foreground hover:text-foreground underline"
                >
                  Clear
                </button>
              </div>
            )}

            <div className="border-t border-border p-3.5 bg-card-elevated flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  if (!e.target.value.trim()) setVoiceDetectedLang(null);
                }}
                onKeyDown={(e) => e.key === 'Enter' && !isListening && !isTranscribing && handleSend()}
                placeholder={
                  isListening
                    ? 'Listening... speak in English, हिन्दी, or ಕನ್ನಡ'
                    : isTranscribing
                    ? 'Transcribing speech into box...'
                    : t('buyerPlaceholder')
                }
                className="flex-1 bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-secondary"
                disabled={loading || !selectedOrder}
              />
              <button
                type="button"
                onClick={handleVoice}
                disabled={loading || !selectedOrder || isTranscribing}
                className={`p-2.5 rounded-xl border transition-colors ${
                  isListening
                    ? 'bg-danger text-white border-danger voice-pulse'
                    : 'bg-card border-border text-primary hover:border-secondary'
                }`}
                title={isListening ? 'Stop voice capture' : 'Speak into text box (EN / हिन्दी / ಕನ್ನಡ)'}
              >
                {isListening ? <Square className="w-5 h-5 fill-current" /> : <Mic className="w-5 h-5" />}
              </button>
              <button
                onClick={handleSend}
                disabled={!input.trim() || loading || !selectedOrder || isListening || isTranscribing}
                className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-40 transition-all text-xs font-semibold flex items-center gap-1.5"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">{t('buyerSend')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
