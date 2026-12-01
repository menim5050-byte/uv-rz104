import { useCallback, useState } from 'react';
import { useVoice } from '../hooks/useVoice';
import { go } from '../lib/router';
import { MicIcon } from './ui';

// Question bar: type and press "שלח", or tap the microphone and speak.
export function AskBar({ token, online }: { token: string; online: boolean }) {
  const [q, setQ] = useState('');
  const send = useCallback((text: string, voice = false) => {
    const t = text.trim();
    if (t) go(`ask/${encodeURIComponent(t)}${voice ? '?voice' : ''}`);
  }, []);
  const voice = useVoice(token, (text) => {
    setQ(text);
    send(text, true);
  });

  return (
    <div className="space-y-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(q);
        }}
        className="flex items-center gap-2 rounded-2xl border border-line bg-card p-2"
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={online ? 'שאל שאלה…' : 'הצ׳אט דורש רשת'}
          disabled={!online}
          className="min-h-12 min-w-0 flex-1 bg-transparent px-2 text-lg text-ink placeholder:text-quiet disabled:opacity-50"
        />
        <button
          type="button"
          disabled={!online}
          onClick={voice.start}
          aria-label={voice.state === 'listening' ? 'עצור הקלטה' : 'שאלה בקול'}
          className={`flex min-h-12 min-w-12 items-center justify-center rounded-lg border disabled:opacity-40 ${
            voice.state === 'listening' ? 'animate-pulse border-danger bg-danger/20 text-danger' : 'border-line text-ink'
          }`}
        >
          <MicIcon />
        </button>
        <button
          type="submit"
          disabled={!online || !q.trim()}
          className="min-h-12 shrink-0 rounded-lg bg-accent px-4 text-lg font-semibold text-white disabled:opacity-40"
        >
          שלח
        </button>
      </form>
      {voice.state === 'listening' && <p className="row-iso px-2 text-sm text-danger">מקשיב… דבר עכשיו. לחיצה נוספת עוצרת.</p>}
      {voice.state === 'working' && <p className="row-iso px-2 text-sm text-quiet">ממיר דיבור לטקסט…</p>}
      {voice.error && <p className="row-iso px-2 text-sm text-warn">{voice.error}</p>}
    </div>
  );
}
