import { Fragment, useMemo, useState } from 'react';
import { BidiText } from '../components/BidiText';
import { Card, Ltr, PrimaryButton, RoleTag, SourceDrawer, VerificationTag } from '../components/ui';
import { safetyGateLabel } from '../lib/labels';
import { go } from '../lib/router';
import type { Procedure, SafetyGate, SiteValue, SourceDocument, UnitProfile } from '../types/content';
import { SafetyGateCheck } from './FaultCardScreen';

type Phase = { kind: 'intro' } | { kind: 'gate'; i: number } | { kind: 'step'; i: number } | { kind: 'done' };

// Procedure keys that start with "cfg-" are controller settings and calibration cards.
export const isSettingsCard = (key: string) => key.startsWith('cfg-');

// A step may show the approved site value through a {site:<key>} token. Missing value = "לא נקבע".
const SITE_TOKEN = /\{site:([a-z_]+)\}/g;

function SiteChip({ v }: { v: SiteValue | undefined }) {
  if (!v || v.value === null) return <span className="rounded-md border border-warn/50 bg-warn/10 px-1.5 font-semibold text-warn">לא נקבע</span>;
  return (
    <span className="rounded-md border border-accent/50 bg-accent/10 px-1.5 font-semibold">
      <Ltr>
        {v.value} {v.unit}
      </Ltr>
      {v.status !== 'verified' && <span className="text-xs text-quiet"> (לא אושר)</span>}
    </span>
  );
}

export function StepText({ text, siteValues }: { text: string; siteValues: SiteValue[] }) {
  const parts = text.split(SITE_TOKEN);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <SiteChip key={i} v={siteValues.find((s) => s.key === part)} />
        ) : (
          <Fragment key={i}>
            <BidiText text={part} />
          </Fragment>
        ),
      )}
    </>
  );
}

export function ProcedureScreen({
  procedure,
  documents,
  siteValues,
  unit,
}: {
  procedure: Procedure | undefined;
  documents: SourceDocument[];
  siteValues: SiteValue[];
  unit: UnitProfile;
}) {
  const [phase, setPhase] = useState<Phase>({ kind: 'intro' });
  const steps = useMemo(() => (procedure ? [...procedure.steps].sort((a, b) => a.order - b.order) : []), [procedure]);
  const gates = (procedure?.safetyGates ?? []).filter((g): g is Exclude<SafetyGate, 'none'> => g !== 'none');

  if (!procedure) {
    return (
      <Card>
        <p className="row-iso">הנוהל לא נמצא. ייתכן שהתוכן באפליקציה ישן: סגור ופתח את האפליקציה כשיש רשת.</p>
      </Card>
    );
  }

  const doc = documents.find((d) => d.id === procedure.source.documentId);
  const docTitle = doc ? `${doc.code} ${doc.revision}` : undefined;
  const settings = isSettingsCard(procedure.key);
  const notRelevant = procedure.condition === 'if_ultrasonic_installed' && unit.hasUltrasonicCleaner === false;
  const start = () => setPhase(gates.length > 0 ? { kind: 'gate', i: 0 } : { kind: 'step', i: 0 });

  if (phase.kind === 'intro') {
    return (
      <div className="space-y-4">
        {settings && (
          <div className="row-iso rounded-xl border-2 border-warn/60 bg-warn/10 p-4 text-warn">
            <div className="font-bold">רק לטכנאי מורשה</div>
            <div className="mt-1">
              לפני שינוי הגדרה – גיבוי תצורה. בשדות סף מוצג הערך המאושר באתר, ולא משנים סף כדי שהתראה תיעלם.
            </div>
          </div>
        )}
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <RoleTag role={procedure.role} />
            <VerificationTag status={procedure.source.verification} />
            {procedure.condition === 'if_ultrasonic_installed' && (
              <span className="text-sm text-quiet">{notRelevant ? 'לא רלוונטי ליחידה שלך' : 'רק אם מותקן מנקה אולטרסוני'}</span>
            )}
          </div>
          <p className="row-iso text-quiet">
            {steps.length} שלבים · מתוך <Ltr>{docTitle ?? procedure.source.documentId}</Ltr>, עמ׳ <Ltr>{procedure.source.pages}</Ltr>
          </p>
          {procedure.toolsHe.length > 0 && (
            <div>
              <div className="text-sm text-quiet">מה צריך להכין</div>
              <ul className="row-iso mt-1 list-disc space-y-1 ps-5">
                {procedure.toolsHe.map((t) => (
                  <li key={t}>
                    <BidiText text={t} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {gates.length > 0 && (
            <p className="row-iso text-sm">
              <span className="text-quiet">בדיקות בטיחות לפני ההתחלה: </span>
              {gates.map((g) => safetyGateLabel[g].title).join(', ')}
            </p>
          )}
        </Card>

        {steps.length > 0 ? (
          <PrimaryButton onClick={start}>התחל</PrimaryButton>
        ) : (
          <p className="row-iso text-quiet">לנוהל הזה עוד אין שלבים.</p>
        )}

        {steps.length > 0 && (
          <details className="rounded-xl border border-line bg-card">
            <summary className="cursor-pointer select-none px-4 py-3 text-quiet">כל השלבים ברשימה אחת</summary>
            <ol className="space-y-3 px-4 pb-4">
              {steps.map((s, i) => (
                <li key={s.order} className="row-iso">
                  <span className="text-quiet">{i + 1}. </span>
                  <StepText text={s.instructionHe} siteValues={siteValues} />
                  {s.cautionHe && (
                    <div className="mt-1 text-sm text-warn">
                      <BidiText text={s.cautionHe} />
                    </div>
                  )}
                  <div className="text-xs text-quiet">
                    עמ׳ <Ltr>{s.source.pages}</Ltr>
                  </div>
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>
    );
  }

  if (phase.kind === 'gate') {
    return (
      <SafetyGateCheck
        key={gates[phase.i]}
        gate={gates[phase.i]}
        onConfirmed={() => setPhase(phase.i + 1 < gates.length ? { kind: 'gate', i: phase.i + 1 } : { kind: 'step', i: 0 })}
      />
    );
  }

  if (phase.kind === 'done') {
    return (
      <div className="space-y-4">
        <Card className="border-ok/50">
          <p className="row-iso text-xl font-semibold">סיימת את כל השלבים.</p>
          <p className="row-iso mt-2 text-quiet">הכרטיס תורגם מהספר ועוד לא אושר סופית באתר. אם משהו לא תאם למה שראית ביחידה, דווח למני.</p>
        </Card>
        <PrimaryButton onClick={() => go('howto')}>חזרה לרשימה</PrimaryButton>
        <PrimaryButton tone="plain" onClick={() => setPhase({ kind: 'step', i: steps.length - 1 })}>
          חזרה לשלב האחרון
        </PrimaryButton>
      </div>
    );
  }

  const s = steps[phase.i];
  const last = phase.i === steps.length - 1;
  return (
    <div className="space-y-4">
      <div className="row-iso flex items-center justify-between text-sm text-quiet">
        <span>
          שלב {phase.i + 1} מתוך {steps.length}
        </span>
        <span className="flex items-center gap-2">
          <VerificationTag status={s.source.verification} />
          <RoleTag role={procedure.role} />
        </span>
      </div>

      <Card>
        <p className="row-iso text-xl leading-relaxed">
          <StepText text={s.instructionHe} siteValues={siteValues} />
        </p>
        {s.cautionHe && (
          <p className="row-iso mt-4 rounded-lg border border-warn/50 bg-warn/10 p-3 text-warn">
            <BidiText text={s.cautionHe} />
          </p>
        )}
        {s.source.contradictionNote && (
          <p className="row-iso mt-3 rounded-lg border border-warn/40 bg-warn/5 p-3 text-sm">
            <span className="font-semibold text-warn">סתירה בספר: </span>
            <BidiText text={s.source.contradictionNote} />
          </p>
        )}
        {s.figurePage && (
          <p className="row-iso mt-3 text-sm text-quiet">
            תמונת המסך בספר: עמ׳ <Ltr>{s.figurePage}</Ltr>
          </p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <PrimaryButton tone="plain" onClick={() => setPhase(phase.i === 0 ? { kind: 'intro' } : { kind: 'step', i: phase.i - 1 })}>
            הקודם
          </PrimaryButton>
          <PrimaryButton onClick={() => setPhase(last ? { kind: 'done' } : { kind: 'step', i: phase.i + 1 })}>{last ? 'סיום' : 'הבא'}</PrimaryButton>
        </div>
        <SourceDrawer source={s.source} docTitle={docTitle} />
      </Card>
    </div>
  );
}
