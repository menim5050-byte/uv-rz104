import { useCallback, useEffect, useState } from 'react';
import { BidiText } from '../components/BidiText';
import { Card, Ltr, PrimaryButton, RoleTag, VerificationTag } from '../components/ui';
import { assist, AuthError } from '../lib/api';
import { figuresOnDevice, onFiguresChanged, syncFigures } from '../lib/figures';
import { go } from '../lib/router';
import { readLocal, writeLocal } from '../lib/storage';
import { isOpenAccess } from '../hooks/useAccess';
import type { AssistStatus, FigureRef, Procedure, UnitProfile } from '../types/content';
import { isSettingsCard } from './ProcedureScreen';
import { TOPICS } from '../lib/topics';

function ProcedureList({ items, unit }: { items: Procedure[]; unit: UnitProfile }) {
  return (
    <ul className="space-y-2">
      {items.map((p) => {
        const notRelevant = p.condition === 'if_ultrasonic_installed' && unit.hasUltrasonicCleaner === false;
        return (
          <li key={p.key}>
            <button
              type="button"
              onClick={() => go(`proc/${p.key}`)}
              className="row-iso flex min-h-16 w-full items-center gap-3 rounded-xl border border-line bg-card px-4 py-3 text-start"
            >
              <span className="flex-1">
                <span className="block font-semibold"><BidiText text={p.titleHe} /></span>
                <span className="text-sm text-quiet">
                  {p.steps.length} שלבים
                  {p.condition === 'if_ultrasonic_installed' && (notRelevant ? ' · לא רלוונטי ליחידה שלך' : ' · רק אם מותקן')}
                </span>
              </span>
              <span className="flex flex-col items-end gap-1">
                <RoleTag role={p.role} />
                <VerificationTag status={p.source.verification} />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function HowtoScreen({ procedures, unit }: { procedures: Procedure[]; unit: UnitProfile }) {
  const byKey = (a: Procedure, b: Procedure) => a.key.localeCompare(b.key);
  const maintenance = procedures.filter((p) => !isSettingsCard(p.key)).sort(byKey);
  const settings = procedures.filter((p) => isSettingsCard(p.key)).sort(byKey);
  const topics = TOPICS.filter((t) => !t.card || !procedures.some((p) => p.key === t.card));

  return (
    <div className="space-y-6">
      {maintenance.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-quiet">תחזוקה ובדיקות</h2>
          <ProcedureList items={maintenance} unit={unit} />
        </section>
      )}

      {settings.length > 0 && (
        <section>
          <h2 className="mb-1 text-sm font-semibold text-quiet">הגדרות וכיול בבקר</h2>
          <p className="row-iso mb-2 text-sm text-warn">רק לטכנאי מורשה. לפני שינוי הגדרה – גיבוי תצורה.</p>
          <ProcedureList items={settings} unit={unit} />
        </section>
      )}

      <section>
        <h2 className="mb-2 text-sm font-semibold text-quiet">נושאים נוספים – תשובה מספר היצרן דרך הצ׳אט</h2>
        <ul className="space-y-2">
          {topics.map((t) => (
            <li key={t.title}>
              <button
                type="button"
                onClick={() => go(`ask/${encodeURIComponent(t.q)}?chat`)}
                className="row-iso flex min-h-16 w-full items-center rounded-xl border border-line bg-card px-4 text-start font-semibold"
              >
                {t.title}
                {t.ltr && (
                  <>
                    {' '}
                    <span dir="ltr" className="inline-block text-quiet">({t.ltr})</span>
                  </>
                )}
              </button>
            </li>
          ))}
        </ul>
        <p className="row-iso mt-2 text-sm text-quiet">נושא מהרשימה הזו נענה דרך הצ׳אט, עם מספרי עמודים. הוא דורש רשת ומפתח Gemini פעיל.</p>
      </section>
    </div>
  );
}

const KEY_ERRORS: Record<string, string> = {
  wrong_code: 'קוד המנהל שגוי.',
  locked: 'יותר מדי ניסיונות שגויים. נסה שוב בעוד 10 דקות.',
  bad_format: 'זה לא נראה כמו מפתח מלא. העתק מ־Google AI Studio את כל המפתח, בלי רווחים או מירכאות.',
  key_invalid: 'Google לא מכירה את המפתח. העתק אותו שוב במלואו מ־Google AI Studio, או צור מפתח חדש.',
  key_permission: 'Google מכירה את המפתח, אבל אין לו הרשאה ל־Gemini API. ב־AI Studio בדוק שהמפתח פעיל ומוגבל ל־Gemini API בלבד.',
  service: 'השירות של Google לא ענה, ולכן המפתח לא נבדק ולא נשמר. נסה שוב בעוד כמה דקות.',
};

function GeminiKeyCard({ token, userName }: { token: string; userName: string }) {
  const [status, setStatus] = useState<AssistStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [key, setKey] = useState('');
  const [code, setCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(() => {
    assist<AssistStatus>(token, { action: 'status' })
      .then((s) => {
        setStatus(s);
        setLoadError(null);
      })
      .catch((e) => setLoadError(e instanceof AuthError ? 'צריך להיכנס מחדש עם קוד הצוות.' : 'אין חיבור לשרת.'));
  }, [token]);

  useEffect(load, [load]);
  useEffect(() => {
    // the manual becomes searchable in the background after the key is saved
    if (status?.geminiKey === 'set' && status.searchable < status.chunks) {
      const t = window.setTimeout(load, 5000);
      return () => window.clearTimeout(t);
    }
  }, [status, load]);

  // keys are often pasted with a space, line break or quotes: remove them
  const cleanKey = key.replace(/\s+/g, '').replace(/^["']+|["']+$/g, '');

  const save = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const r = await assist<{ ok: boolean; reason?: string; keyHint?: string; warning?: 'quota' }>(token, {
        action: 'set_key',
        key: cleanKey,
        code: code.trim(),
        name: userName,
      });
      if (r.ok) {
        setMsg(
          r.warning === 'quota'
            ? { ok: true, text: 'המפתח תקין ונשמר, אבל המכסה שלו ב־Google נגמרה כרגע. הצ׳אט יעבוד כשהמכסה תתחדש.' }
            : { ok: true, text: 'המפתח נבדק מול Google ונשמר בשרת. הספר נטען לחיפוש ברקע, זה לוקח כדקה.' },
        );
        setKey('');
        setCode('');
        load();
      } else setMsg({ ok: false, text: KEY_ERRORS[r.reason ?? ''] ?? KEY_ERRORS.service });
    } catch {
      setMsg({ ok: false, text: 'השרת לא ענה. נסה שוב.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="space-y-3">
      <div>
        <span className="block font-semibold">
          מפתח <span dir="ltr" className="inline-block">Gemini</span> (לצ׳אט, צילום וקול)
        </span>
        <span className="text-sm text-quiet">מוזן פעם אחת בידי מני. נשמר רק בשרת, לא בטלפון.</span>
      </div>

      {loadError && <p className="row-iso text-sm text-warn">{loadError}</p>}
      {status && (
        <ul className="space-y-1 text-sm">
          <li className="row-iso">
            מצב המפתח:{' '}
            {status.geminiKey === 'set' ? (
              <span className="text-ok">
                מוגדר <span dir="ltr" className="inline-block">{status.keyHint}</span>
              </span>
            ) : (
              <span className="text-warn">לא הוזן</span>
            )}
          </li>
          <li className="row-iso">
            ספר היצרן לחיפוש:{' '}
            <span dir="ltr" className="inline-block">
              {status.searchable} / {status.chunks}
            </span>{' '}
            קטעים
            {status.geminiKey === 'set' && status.searchable < status.chunks && <span className="text-quiet"> · נטען…</span>}
          </li>
          <li className="row-iso text-quiet">
            מגבלה: <span dir="ltr" className="inline-block">{status.dailyLimit}</span> שאלות ביום לכל טלפון
          </li>
        </ul>
      )}

      {status?.keySource !== 'env' && (
        <div className="space-y-2">
          <label className="block">
            <span className="mb-1 block text-sm">{status?.geminiKey === 'set' ? 'החלפת מפתח' : 'המפתח'}</span>
            <input
              value={key}
              onChange={(e) => setKey(e.target.value)}
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              placeholder="הדבק כאן את המפתח (למשל AQ.…)"
              className="min-h-12 w-full rounded-lg border border-line bg-bg px-3 font-mono text-ink"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm">קוד מנהל (לאישור)</span>
            {status?.adminCodeSet === false && (
              <span className="mb-1 block text-xs text-warn">קוד מנהל עוד לא הוגדר בשרת. עד שיוגדר, מאשרים עם קוד הצוות.</span>
            )}
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              type="password"
              autoComplete="off"
              className="min-h-12 w-full rounded-lg border border-line bg-bg px-3 text-ink"
            />
          </label>
          <PrimaryButton disabled={saving || cleanKey.length < 20 || !code.trim()} onClick={save}>
            {saving ? 'בודק את המפתח מול Google…' : 'בדוק ושמור מפתח'}
          </PrimaryButton>
          <p className="row-iso text-xs text-quiet">
            מפתח חדש: <span dir="ltr" className="inline-block">aistudio.google.com/apikey</span> ← Create API key. מפתחות חדשים מתחילים ב־<span dir="ltr" className="inline-block">AQ.</span>
          </p>
        </div>
      )}
      {msg && <p className={`row-iso text-sm ${msg.ok ? 'text-ok' : 'text-warn'}`}>{msg.text}</p>}
    </Card>
  );
}

function RenewCard({ online, onRenew }: { online: boolean; onRenew: (code: string) => Promise<string | null> }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Card className="space-y-3 border-warn/60">
      <div>
        <span className="block font-semibold">כניסה מחדש</span>
        <span className="text-sm text-quiet">הכניסה פגה. כרטיסי התקלה והנהלים שבמכשיר ממשיכים לעבוד. קוד הצוות נדרש רק לעדכונים ולצ׳אט.</span>
      </div>
      <input
        value={code}
        onChange={(e) => setCode(e.target.value)}
        type="password"
        autoComplete="off"
        aria-label="קוד הצוות"
        placeholder="קוד הצוות"
        className="min-h-12 w-full rounded-lg border border-line bg-bg px-3 text-lg"
      />
      <PrimaryButton
        disabled={!online || busy || !code.trim()}
        onClick={async () => {
          setBusy(true);
          setError(await onRenew(code));
          setBusy(false);
        }}
      >
        {online ? (busy ? 'בודק…' : 'כניסה מחדש') : 'כניסה מחדש דורשת רשת'}
      </PrimaryButton>
      {error && <p className="row-iso text-sm text-warn">{error}</p>}
    </Card>
  );
}

export function SettingsScreen({
  userName,
  token,
  expired,
  online,
  onRenew,
  onSignOut,
  contentVersion,
  figures = [],
}: {
  userName: string;
  token: string;
  expired: boolean;
  online: boolean;
  onRenew: (code: string) => Promise<string | null>;
  onSignOut: () => void;
  contentVersion?: string;
  figures?: FigureRef[];
}) {
  const [hc, setHc] = useState(() => readLocal('uv.highContrast') === '1');
  const [showAdmin, setShowAdmin] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);
  // open entry (no team code): no sign-out and no code renewal; only the manager section keeps a code
  const open = isOpenAccess();
  return (
    <div className="space-y-4">
      {expired && !open && <RenewCard online={online} onRenew={onRenew} />}
      {userName && (
        <Card>
          <div className="text-sm text-quiet">שם ביומן</div>
          <div className="mt-1 text-lg">{userName}</div>
        </Card>
      )}
      <FiguresCard token={token} online={online} figures={figures} contentVersion={contentVersion} />
      <Card>
        <label className="row-iso flex min-h-12 items-center justify-between gap-3">
          <span>
            <span className="block font-semibold">ניגודיות גבוהה</span>
            <span className="text-sm text-quiet">לקריאה באור שמש חזק</span>
          </span>
          <input
            type="checkbox"
            className="size-6 accent-accent"
            checked={hc}
            onChange={(e) => {
              setHc(e.target.checked);
              writeLocal('uv.highContrast', e.target.checked ? '1' : '0');
              document.documentElement.classList.toggle('hc', e.target.checked);
            }}
          />
        </label>
      </Card>

      {/* only Meni changes the Gemini key: the form opens on request and needs the manager code */}
      {showAdmin ? (
        <GeminiKeyCard token={token} userName={userName} />
      ) : (
        <PrimaryButton tone="plain" onClick={() => setShowAdmin(true)}>
          למנהל בלבד: מפתח <span dir="ltr" className="inline-block">Gemini</span>
        </PrimaryButton>
      )}

      {open ? null : confirmOut ? (
        <Card className="space-y-3 border-warn/60">
          <p className="row-iso">
            ביציאה צריך להקליד שוב את קוד הצוות, <span className="font-semibold">ובלי רשת אי אפשר להיכנס</span> ולפתוח את הכרטיסים.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <PrimaryButton tone="plain" onClick={() => setConfirmOut(false)}>
              ביטול
            </PrimaryButton>
            <PrimaryButton onClick={onSignOut}>כן, יציאה</PrimaryButton>
          </div>
        </Card>
      ) : (
        <PrimaryButton tone="plain" onClick={() => setConfirmOut(true)}>
          יציאה
        </PrimaryButton>
      )}
    </div>
  );
}

// Content version and how many manual figures are on the phone, with a button to download the rest now.
function FiguresCard({ token, online, figures, contentVersion }: { token: string; online: boolean; figures: FigureRef[]; contentVersion?: string }) {
  const [have, setHave] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    const count = () => void figuresOnDevice(figures).then((n) => alive && setHave(n));
    count();
    const off = onFiguresChanged(count);
    return () => {
      alive = false;
      off();
    };
  }, [figures]);
  const missing = have !== null && have < figures.length;
  return (
    <Card>
      <div className="text-sm text-quiet">תוכן מהספר</div>
      <div className="row-iso mt-1">
        גרסת תוכן: <Ltr>{contentVersion ?? '—'}</Ltr>
      </div>
      <div className="row-iso mt-1">
        תמונות מהספר בטלפון: <Ltr>{have ?? '…'}</Ltr> מתוך <Ltr>{figures.length}</Ltr>
      </div>
      {figures.length === 0 && <div className="mt-1 text-sm text-quiet">אין עדיין תמונות בתוכן שבטלפון. פתח את האפליקציה כשיש רשת.</div>}
      {missing && (
        <div className="mt-3">
        <PrimaryButton
          disabled={!online || busy || token === 'demo'}
          onClick={() => {
            setBusy(true);
            void syncFigures(token, figures).finally(() => setBusy(false));
          }}
        >
          {busy ? 'מוריד תמונות…' : online ? 'הורד את התמונות עכשיו' : 'אין רשת – התמונות יירדו כשתחזור'}
        </PrimaryButton>
        </div>
      )}
    </Card>
  );
}
