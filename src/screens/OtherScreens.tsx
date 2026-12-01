import { useState } from 'react';
import { BidiText } from '../components/BidiText';
import { Card, PrimaryButton, RoleTag } from '../components/ui';
import { readLocal, writeLocal } from '../lib/storage';
import type { Procedure, UnitProfile } from '../types/content';

export function HowtoScreen({ procedures, unit }: { procedures: Procedure[]; unit: UnitProfile }) {
  return (
    <ul className="space-y-2">
      {procedures.map((p) => {
        const notRelevant = p.condition === 'if_ultrasonic_installed' && unit.hasUltrasonicCleaner === false;
        return (
          <li key={p.key}>
            <div className="row-iso flex min-h-16 items-center gap-3 rounded-xl border border-line bg-card px-4 py-3">
              <span className="flex-1">
                <span className="block font-semibold"><BidiText text={p.titleHe} /></span>
                {p.condition === 'if_ultrasonic_installed' && (
                  <span className="text-sm text-quiet">{notRelevant ? 'הנוהל לא רלוונטי ליחידה שלך' : 'רק אם מותקן'}</span>
                )}
              </span>
              <RoleTag role={p.role} />
            </div>
          </li>
        );
      })}
      <li className="row-iso pt-2 text-sm text-quiet">
        {procedures.length === 0
          ? 'הנהלים עוד לא נטענו לאפליקציה. הם ממתינים לאישור התוכן.'
          : 'שלבי הנהלים ייטענו מהשרת אחרי אישור התוכן.'}
      </li>
    </ul>
  );
}

export function AskScreen({ q, online }: { q: string; online: boolean }) {
  return (
    <div className="space-y-4">
      <Card>
        <div className="text-sm text-quiet">השאלה שלך</div>
        <p className="row-iso mt-1 text-lg">{q ? <BidiText text={q} /> : '—'}</p>
      </Card>
      <Card>
        <p className="row-iso">
          {online
            ? 'הצ׳אט יחובר לשרת ול־Gemini בשלב הבא של הבנייה. בינתיים אפשר להשתמש בכרטיסי התקלה.'
            : 'הצ׳אט דורש רשת. כרטיסי התקלה זמינים גם בלי רשת.'}
        </p>
      </Card>
    </div>
  );
}

export function SettingsScreen({ userName, onSignOut }: { userName: string; onSignOut: () => void }) {
  const [hc, setHc] = useState(() => readLocal('uv.highContrast') === '1');
  return (
    <div className="space-y-4">
      <Card>
        <div className="text-sm text-quiet">שם ביומן</div>
        <div className="mt-1 text-lg">{userName}</div>
      </Card>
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
      <PrimaryButton tone="plain" onClick={onSignOut}>
        יציאה (יהיה צורך להקליד שוב את קוד הצוות)
      </PrimaryButton>
    </div>
  );
}
