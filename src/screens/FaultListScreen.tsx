import { useMemo, useState } from 'react';
import { BidiText } from '../components/BidiText';
import { ScreenPhoto } from '../components/ScreenPhoto';
import { Ltr } from '../components/ui';
import { categoryLabel, categoryOrder } from '../lib/labels';
import { go } from '../lib/router';
import type { EventCode } from '../types/content';

function matches(ec: EventCode, q: string): boolean {
  if (!q) return true;
  const t = q.trim().toLowerCase();
  if (/^\d+$/.test(t)) return String(ec.code) === t;
  return ec.eventLogText.toLowerCase().includes(t) || ec.nameHe.includes(q.trim());
}

export function FaultListScreen({ codes, token, online }: { codes: EventCode[]; token: string; online: boolean }) {
  const [q, setQ] = useState('');
  const filtered = useMemo(() => codes.filter((c) => matches(c, q)), [codes, q]);

  return (
    <div className="space-y-4">
      <ScreenPhoto token={token} codes={codes} online={online} />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        inputMode="search"
        placeholder="מספר קוד או מילה מהמסך"
        className="min-h-14 w-full rounded-xl border border-line bg-card px-4 text-lg text-ink placeholder:text-quiet"
      />

      {codes.length === 0 && (
        <p className="row-iso rounded-lg border border-line bg-card p-4 text-quiet">
          רשימת קודי האירוע עוד לא נטענה לאפליקציה. היא ממתינה לאישור התוכן.
        </p>
      )}

      {codes.length > 0 && filtered.length === 0 && (
        <p className="row-iso rounded-lg border border-line bg-card p-4 text-quiet">
          לא נמצא קוד תואם. בדוק שוב את המספר שעל מסך הבקר.
        </p>
      )}

      {categoryOrder.map((cat) => {
        const group = filtered.filter((c) => c.category === cat).sort((a, b) => a.code - b.code);
        if (group.length === 0) return null;
        return (
          <section key={cat}>
            <h2 className="mb-2 text-sm font-semibold text-quiet">{categoryLabel[cat]}</h2>
            <ul className="space-y-2">
              {group.map((c) => (
                <li key={c.code}>
                  <button
                    type="button"
                    onClick={() => go(`fault/event:${c.code}`)}
                    className="row-iso flex min-h-16 w-full items-center gap-3 rounded-xl border border-line bg-card px-4 text-start"
                  >
                    <Ltr className="min-w-10 rounded-md bg-card-2 px-2 py-1 text-center font-mono font-bold">{c.code}</Ltr>
                    <span className="flex-1">
                      <span className="block font-semibold"><BidiText text={c.nameHe} /></span>
                      <Ltr className="text-sm text-quiet">{c.eventLogText}</Ltr>
                    </span>
                    {c.source.verification !== 'verified' && <span className="text-xs text-quiet">לאימות</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
