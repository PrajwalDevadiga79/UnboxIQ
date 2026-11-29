import type { Language } from '@/types';

export interface AudioCaptureCallbacks {
  onLevel?: (level: number) => void;
  onComplete: (audioDataUrl: string | null, hadSpeech: boolean) => void;
  onError?: (message: string) => void;
  silenceTimeoutMs?: number;
  maxDurationMs?: number;
}

export interface AudioCaptureSession {
  stop: () => void;
  cancel: () => void;
}

function downsampleTo16kHz(samples: Float32Array, inputSampleRate: number): Int16Array {
  const targetRate = 16000;
  if (inputSampleRate === targetRate) {
    const out = new Int16Array(samples.length);
    for (let i = 0; i < samples.length; i++) {
      const clamped = Math.max(-1, Math.min(1, samples[i]));
      out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    }
    return out;
  }

  const ratio = inputSampleRate / targetRate;
  const outLength = Math.max(1, Math.floor(samples.length / ratio));
  const out = new Int16Array(outLength);

  for (let i = 0; i < outLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(samples.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    const count = Math.max(1, end - start);
    for (let j = start; j < end; j++) {
      sum += samples[j];
    }
    const clamped = Math.max(-1, Math.min(1, sum / count));
    out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }

  return out;
}

function encodeWavBase64(pcm16: Int16Array, sampleRate = 16000): string {
  const dataSize = pcm16.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < pcm16.length; i++, offset += 2) {
    view.setInt16(offset, pcm16[i], true);
  }

  const bytes = new Uint8Array(buffer);
  const chunks: string[] = [];
  const step = 8192;
  for (let i = 0; i < bytes.length; i += step) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + step)));
  }
  return `data:audio/wav;base64,${btoa(chunks.join(''))}`;
}

export async function startWavAudioCapture(
  callbacks: AudioCaptureCallbacks
): Promise<AudioCaptureSession> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone access is not available in this browser.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const silenceTimeoutMs = callbacks.silenceTimeoutMs ?? 900;
  const maxDurationMs = callbacks.maxDurationMs ?? 20000;

  let finished = false;
  let cancelled = false;
  let audioCtx: AudioContext | null = null;
  let processor: ScriptProcessorNode | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let silentGain: GainNode | null = null;
  let maxTimer: ReturnType<typeof setTimeout> | null = null;

  const pcmChunks: Float32Array[] = [];
  const chunkPeaks: number[] = [];
  let maxPeak = 0;
  let heardSpeech = false;
  let lastSpeechAt = Date.now();
  let inputSampleRate = 48000;

  const teardown = () => {
    if (maxTimer) {
      clearTimeout(maxTimer);
      maxTimer = null;
    }
    if (processor) {
      processor.onaudioprocess = null;
      try {
        processor.disconnect();
      } catch {
        // ignore
      }
      processor = null;
    }
    if (silentGain) {
      try {
        silentGain.disconnect();
      } catch {
        // ignore
      }
      silentGain = null;
    }
    if (source) {
      try {
        source.disconnect();
      } catch {
        // ignore
      }
      source = null;
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    stream.getTracks().forEach((tr) => tr.stop());
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    teardown();

    if (cancelled) {
      callbacks.onComplete(null, false);
      return;
    }

    if (pcmChunks.length === 0 || maxPeak < 0.0025) {
      callbacks.onComplete(null, false);
      return;
    }

    // Trim leading/trailing silence chunks (with ~170ms padding) to shrink WAV payload & Gemini tokens
    let firstIdx = -1;
    let lastIdx = -1;
    for (let i = 0; i < chunkPeaks.length; i++) {
      if (chunkPeaks[i] > 0.012) {
        if (firstIdx === -1) firstIdx = i;
        lastIdx = i;
      }
    }

    const startChunk = firstIdx === -1 ? 0 : Math.max(0, firstIdx - 2);
    const endChunk = lastIdx === -1 ? pcmChunks.length - 1 : Math.min(pcmChunks.length - 1, lastIdx + 2);
    const slicedChunks = pcmChunks.slice(startChunk, endChunk + 1);
    const trimmedSamples = slicedChunks.reduce((sum, c) => sum + c.length, 0);

    if (trimmedSamples < inputSampleRate * 0.2) {
      callbacks.onComplete(null, false);
      return;
    }

    const merged = new Float32Array(trimmedSamples);
    let offset = 0;
    for (const chunk of slicedChunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }

    const pcm16 = downsampleTo16kHz(merged, inputSampleRate);
    const dataUrl = encodeWavBase64(pcm16, 16000);
    callbacks.onComplete(dataUrl, heardSpeech || maxPeak >= 0.004);
  };

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }
    inputSampleRate = audioCtx.sampleRate || 48000;

    source = audioCtx.createMediaStreamSource(stream);
    processor = audioCtx.createScriptProcessor(4096, 1, 1);
    silentGain = audioCtx.createGain();
    silentGain.gain.value = 0;

    processor.onaudioprocess = (ev) => {
      if (finished) return;
      const input = ev.inputBuffer.getChannelData(0);
      const copy = new Float32Array(input.length);
      copy.set(input);

      let peak = 0;
      for (let i = 0; i < copy.length; i++) {
        const abs = Math.abs(copy[i]);
        if (abs > peak) peak = abs;
      }
      if (peak > maxPeak) maxPeak = peak;

      pcmChunks.push(copy);
      chunkPeaks.push(peak);

      const normalizedLevel = Math.min(1, peak * 4);
      callbacks.onLevel?.(normalizedLevel);

      if (peak > 0.015) {
        heardSpeech = true;
        lastSpeechAt = Date.now();
      } else if (heardSpeech && Date.now() - lastSpeechAt > silenceTimeoutMs) {
        finish();
      }
    };

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(audioCtx.destination);

    maxTimer = setTimeout(() => finish(), maxDurationMs);
  } catch (err) {
    teardown();
    const message = err instanceof Error ? err.message : 'Unable to start audio capture';
    callbacks.onError?.(message);
    throw err;
  }

  return {
    stop: finish,
    cancel: () => {
      cancelled = true;
      finish();
    },
  };
}

export async function transcribeAudioClip(
  audioBase64: string,
  lang: Language,
  orderId = ''
): Promise<{ transcript: string; detectedLang: Language }> {
  const res = await fetch('/api/buyer-assistant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      orderId,
      audioBase64,
      mode: 'transcribe',
      lang,
      demoMode: false,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Speech transcription failed');
  }

  const transcript = typeof data.transcript === 'string' ? data.transcript.trim() : '';
  const detectedLang: Language =
    data.detectedLang === 'kn' || data.detectedLang === 'hi' || data.detectedLang === 'en'
      ? data.detectedLang
      : lang;

  return { transcript, detectedLang };
}
