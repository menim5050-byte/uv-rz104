import { useCallback, useRef, useState } from 'react';
import { assist } from '../lib/api';
import { blobToBase64 } from '../lib/media';
import { problemText } from '../lib/problems';
import type { AssistProblem } from '../types/content';

// Voice question: the phone's own Hebrew speech recognition when it has one,
// otherwise a short recording that the server turns into text.

type Recognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};

function recognitionCtor(): (new () => Recognition) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export type VoiceState = 'idle' | 'listening' | 'working';

export function useVoice(token: string, onText: (text: string) => void) {
  const [state, setState] = useState<VoiceState>('idle');
  const [error, setError] = useState<string | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  const start = useCallback(async () => {
    setError(null);
    if (state !== 'idle') {
      stopRef.current?.();
      return;
    }
    const Ctor = recognitionCtor();
    if (Ctor) {
      const rec = new Ctor();
      rec.lang = 'he-IL';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      let got = false;
      rec.onresult = (e) => {
        const text = e.results[0]?.[0]?.transcript?.trim();
        if (text) {
          got = true;
          onText(text);
        }
      };
      rec.onerror = (e) => {
        if (e.error === 'not-allowed') setError('צריך לאשר גישה למיקרופון בדפדפן.');
        else if (e.error !== 'aborted' && e.error !== 'no-speech') setError('לא הצלחתי לשמוע. נסה שוב או הקלד.');
      };
      rec.onend = () => {
        setState('idle');
        if (!got) stopRef.current = null;
      };
      stopRef.current = () => rec.stop();
      setState('listening');
      rec.start();
      return;
    }

    // fallback: record up to 15 seconds and send to the server
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('הטלפון הזה לא תומך בהקלטה. אפשר להקליד.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const parts: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setState('working');
        try {
          const blob = new Blob(parts, { type: rec.mimeType || 'audio/webm' });
          const res = await assist<{ status: string; text?: string }>(token, {
            action: 'transcribe',
            audioBase64: await blobToBase64(blob),
            mimeType: blob.type,
          });
          if (res.status === 'ok' && res.text) onText(res.text);
          else if (res.status in problemText) setError(problemText[res.status as AssistProblem]);
          else setError('לא הצלחתי להבין את ההקלטה. נסה שוב או הקלד.');
        } catch {
          setError('השרת לא ענה. נסה שוב.');
        } finally {
          setState('idle');
        }
      };
      const timer = window.setTimeout(() => rec.state === 'recording' && rec.stop(), 15000);
      stopRef.current = () => {
        window.clearTimeout(timer);
        if (rec.state === 'recording') rec.stop();
      };
      rec.start();
      setState('listening');
    } catch {
      setError('צריך לאשר גישה למיקרופון בדפדפן.');
    }
  }, [state, token, onText]);

  return { state, error, start };
}
