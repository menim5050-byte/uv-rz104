import { useCallback, useState } from 'react';
import { useVoice } from '../hooks/useVoice';
import { codeOnly } from '../lib/codeQuery';
import { go } from '../lib/router';
import type { EventCode } from '../types/content';
import { Ltr, MicIcon } from './ui';

// Question bar: type and press "שלח", or tap the microphone and speak.
// A question that is only an event code opens its fault card from the local list (no Gemini).
export function AskBar({ token, online, codes }: { token: string; online: boolean; codes: EventCode[] }) {
  const [q, setQ] = useState('');
  const [notFound, setNotFound] = useState<{ code: number; listEmpty: boolean } | null>(null);
  const send = useCallback(
    (text: string, voice = false) => {
      const t = text.trim();
      if (!t) return;
      const code = codeOnly(t);
      if (code !== null) {
        if (codes.some((c) => c.code === code)) {
          setNotFound(null);
          go(`fault/event:${code}`);
        } else {
          setNotFound({ code, listEmpty: codes.length === 0 });
        }
        return;
      }
      go(`ask/${encodeURIComponent(t)}${voice ? '?voice' : ''}`);
    },
    [codes],
  );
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
          onChange={(e) => {
            setQ(e.target.value);
            setNotFound(null);
          }}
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
      {notFound && (
        <p role="alert" className="row-iso px-2 text-sm text-warn">
          {notFound.listEmpty ? (
            'רשימת קודי האירוע עוד לא נטענה לאפליקציה.'
          ) : (
            <>
              קוד <Ltr className="font-mono font-bold">{notFound.code}</Ltr> לא נמצא ברשימה. בדוק את המספר על מסך הבקר.
            </>
          )}
        </p>
      )}
      {voice.state === 'listening' && <p className="row-iso px-2 text-sm text-danger">מקשיב… דבר עכשיו. לחיצה נוספת עוצרת.</p>}
      {voice.state === 'working' && <p className="row-iso px-2 text-sm text-quiet">ממיר דיבור לטקסט…</p>}
      {voice.error && <p className="row-iso px-2 text-sm text-warn">{voice.error}</p>}
    </div>
  );
}
