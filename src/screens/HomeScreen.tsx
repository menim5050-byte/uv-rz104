import { useState } from 'react';
import { CameraIcon, MicIcon } from '../components/ui';
import { go } from '../lib/router';
import type { UnitProfile } from '../types/content';

export function HomeScreen({ unit, online }: { unit: UnitProfile; online: boolean }) {
  const [q, setQ] = useState('');

  return (
    <div className="space-y-5">
      <p className="row-iso text-quiet">
        יחידה <span dir="ltr" className="inline-block font-semibold text-ink">{unit.model}</span> · {unit.lampCount} מנורות
      </p>

      <div className="grid gap-4">
        <button
          type="button"
          onClick={() => go('faults')}
          className="min-h-28 rounded-2xl border-2 border-danger/60 bg-danger/10 px-5 text-start"
        >
          <div className="text-2xl font-bold">יש תקלה</div>
          <div className="mt-1 text-quiet">בחר מה כתוב על המסך, הקלד קוד או צלם</div>
        </button>

        <button
          type="button"
          onClick={() => go('howto')}
          className="min-h-28 rounded-2xl border-2 border-accent/60 bg-accent/10 px-5 text-start"
        >
          <div className="text-2xl font-bold">איך עושים</div>
          <div className="mt-1 text-quiet">נהלים צעד אחר צעד: תחזוקה, מנורה, <span dir="ltr" className="inline-block">CIP</span>, דיגום</div>
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) go(`ask/${encodeURIComponent(q.trim())}`);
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
        <button type="button" disabled className="flex min-h-12 min-w-12 items-center justify-center rounded-lg text-quiet disabled:opacity-40" aria-label="שאלה בקול (בקרוב)">
          <MicIcon />
        </button>
        <button type="button" disabled className="flex min-h-12 min-w-12 items-center justify-center rounded-lg text-quiet disabled:opacity-40" aria-label="צילום מסך הבקר (בקרוב)">
          <CameraIcon />
        </button>
      </form>

      <nav className="flex flex-wrap gap-2 pt-2 text-sm">
        <span className="rounded-lg border border-line px-3 py-2 text-quiet">לוח תחזוקה · בקרוב</span>
        <span className="rounded-lg border border-line px-3 py-2 text-quiet">היסטוריה · בקרוב</span>
        <button type="button" onClick={() => go('settings')} className="rounded-lg border border-line px-3 py-2 text-ink">
          הגדרות
        </button>
      </nav>
    </div>
  );
}
