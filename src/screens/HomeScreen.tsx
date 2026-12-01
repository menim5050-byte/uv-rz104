import { AskBar } from '../components/AskBar';
import { ScreenPhoto } from '../components/ScreenPhoto';
import { go } from '../lib/router';
import type { EventCode, UnitProfile } from '../types/content';

export function HomeScreen({
  unit,
  online,
  token,
  codes,
}: {
  unit: UnitProfile;
  online: boolean;
  token: string;
  codes: EventCode[];
}) {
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
          <div className="mt-1 text-quiet">בחר את הקוד שמופיע על מסך הבקר, הקלד אותו או צלם את המסך</div>
        </button>

        <button
          type="button"
          onClick={() => go('howto')}
          className="min-h-28 rounded-2xl border-2 border-accent/60 bg-accent/10 px-5 text-start"
        >
          <div className="text-2xl font-bold">איך עושים</div>
          <div className="mt-1 text-quiet">החלפת מנורה, ניקוי שרוול, <span dir="ltr" className="inline-block">CIP</span>, דיגום ועוד</div>
        </button>
      </div>

      <AskBar token={token} online={online} codes={codes} />
      <ScreenPhoto token={token} codes={codes} online={online} />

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
