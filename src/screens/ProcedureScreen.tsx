import { Fragment, useEffect, useMemo, useState } from 'react';
import { BidiText } from '../components/BidiText';
import { Card, Ltr, PrimaryButton, RoleTag, SourceDrawer, VerificationTag } from '../components/ui';
import { safetyGateLabel } from '../lib/labels';
import { loadFigure, onFiguresChanged } from '../lib/figures';
import { clearProgress, loadProgress, saveProgress } from '../lib/progress';
import { gatesFor, stepGates, stripGateTokens } from '../lib/safety';
import { go } from '../lib/router';
import type { FigureRef, Procedure, SiteValue, SourceDocument, UnitProfile } from '../types/content';
import { SafetyGateCheck } from './FaultCardScreen';

// gate: the card-level gates before step 1 (cards without step gates).
// stepgate: the gates of step i, asked right before step i is shown.
type Phase =
  | { kind: 'intro' }
  | { kind: 'gate'; i: number }
  | { kind: 'stepgate'; step: number; g: number }
  | { kind: 'step'; i: number }
  | { kind: 'done' };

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
  const parts = stripGateTokens(text).split(SITE_TOKEN);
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
  figures = [],
}: {
  procedure: Procedure | undefined;
  documents: SourceDocument[];
  siteValues: SiteValue[];
  unit: UnitProfile;
  figures?: FigureRef[];
}) {
  const [phase, setPhase] = useState<Phase>({ kind: 'intro' });
  const [cleared, setCleared] = useState<Set<number>>(() => new Set());
  // saved progress from an earlier visit (reload, sleeping phone); gates are asked again on resume
  const [saved, setSaved] = useState(() => (procedure ? loadProgress(`proc:${procedure.key}`) : null));
  const [target, setTarget] = useState(0);
  const progressId = procedure ? `proc:${procedure.key}` : '';
  useEffect(() => {
    if (!progressId) return;
    if (phase.kind === 'step') saveProgress(progressId, { step: phase.i });
    if (phase.kind === 'done') clearProgress(progressId);
  }, [phase, progressId]);
  const steps = useMemo(() => (procedure ? [...procedure.steps].sort((a, b) => a.order - b.order) : []), [procedure]);
  const perStep = useMemo(() => steps.map((s) => stepGates(s.instructionHe)), [steps]);
  const hasStepGates = perStep.some((g) => g.length > 0);
  // cards with gates inside their steps ask them at those steps; older cards ask the card gates before step 1
  const gates = hasStepGates ? [] : gatesFor(...(procedure?.safetyGates ?? []));
  const allGateTitles = Array.from(new Set([...gatesFor(...(procedure?.safetyGates ?? [])), ...perStep.flat()])).map((g) => safetyGateLabel[g].title);
  const anyGate = allGateTitles.length > 0;

  // moving forward into a step that has its own gates opens them first (once per step)
  const enterStep = (i: number) =>
    setPhase(perStep[i]?.length && !cleared.has(i) ? { kind: 'stepgate', step: i, g: 0 } : { kind: 'step', i });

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
  const start = (from = 0) => {
    setTarget(from);
    return gates.length > 0 ? setPhase({ kind: 'gate', i: 0 }) : enterStep(from);
  };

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
          {anyGate && (
            <p className="row-iso text-sm">
              <span className="text-quiet">{hasStepGates ? 'בדיקות בטיחות בשלבים שדורשים אותן: ' : 'בדיקות בטיחות לפני ההתחלה: '}</span>
              {allGateTitles.join(', ')}
            </p>
          )}
        </Card>

        {saved && saved.step > 0 && saved.step < steps.length && (
          <Card className="space-y-3 border-accent/60">
            <p className="row-iso">
              עצרת בשלב {saved.step + 1} מתוך {steps.length}. בהמשך נבקש שוב את בדיקת הבטיחות של השלב.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <PrimaryButton onClick={() => start(saved.step)}>המשך משלב {saved.step + 1}</PrimaryButton>
              <PrimaryButton
                tone="plain"
                onClick={() => {
                  clearProgress(progressId);
                  setSaved(null);
                }}
              >
                התחל מחדש
              </PrimaryButton>
            </div>
          </Card>
        )}
        {steps.length > 0 ? (
          <PrimaryButton tone={saved && saved.step > 0 ? 'plain' : 'accent'} onClick={() => start(0)}>
            {saved && saved.step > 0 ? 'התחל מהשלב הראשון' : 'התחל'}
          </PrimaryButton>
        ) : (
          <p className="row-iso text-quiet">לנוהל הזה עוד אין שלבים.</p>
        )}

        {/* the full list would show service steps before their safety checks, so only cards without gates have it */}
        {steps.length > 0 && !anyGate && (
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
        onConfirmed={() => (phase.i + 1 < gates.length ? setPhase({ kind: 'gate', i: phase.i + 1 }) : enterStep(target))}
      />
    );
  }

  if (phase.kind === 'stepgate') {
    const g = perStep[phase.step];
    return (
      <div className="space-y-3">
        <p className="row-iso text-quiet">
          לפני שלב {phase.step + 1}: בדיקת בטיחות {phase.g + 1} מתוך {g.length}
        </p>
        <SafetyGateCheck
          key={`${phase.step}-${g[phase.g]}`}
          gate={g[phase.g]}
          onConfirmed={() => {
            if (phase.g + 1 < g.length) return setPhase({ kind: 'stepgate', step: phase.step, g: phase.g + 1 });
            setCleared((prev) => new Set(prev).add(phase.step));
            setPhase({ kind: 'step', i: phase.step });
          }}
        />
        <button
          type="button"
          onClick={() => setPhase(phase.step === 0 ? { kind: 'intro' } : { kind: 'step', i: phase.step - 1 })}
          className="min-h-12 w-full text-quiet underline"
        >
          חזרה לשלב הקודם
        </button>
      </div>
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
        {s.figurePage && <StepFigure page={s.figurePage} figure={figures.find((f) => f.page === s.figurePage)} />}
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
        <div className="mt-5 grid grid-cols-2 gap-3">
          <PrimaryButton tone="plain" onClick={() => setPhase(phase.i === 0 ? { kind: 'intro' } : { kind: 'step', i: phase.i - 1 })}>
            הקודם
          </PrimaryButton>
          <PrimaryButton onClick={() => (last ? setPhase({ kind: 'done' }) : enterStep(phase.i + 1))}>{last ? 'סיום' : 'הבא'}</PrimaryButton>
        </div>
        <SourceDrawer source={s.source} docTitle={docTitle} />
      </Card>
    </div>
  );
}

// The manual's figure for this step: a screen capture or photo, kept on the device. Tap opens it full screen.
function StepFigure({ page, figure }: { page: number; figure: FigureRef | undefined }) {
  const [src, setSrc] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (!figure) return;
    let alive = true;
    const load = () => void loadFigure(figure).then((url) => alive && setSrc(url));
    load();
    const off = onFiguresChanged(load);
    return () => {
      alive = false;
      off();
    };
  }, [figure]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!figure || !src) {
    return (
      <p className="row-iso mt-3 text-sm text-quiet">
        תמונת המסך בספר: עמ׳ <Ltr>{page}</Ltr>
        {figure && ' (התמונה תיטען כשיש רשת)'}
      </p>
    );
  }
  const label = `איור מהספר, עמוד ${page}`;
  return (
    <figure className="mt-4">
      <button
        type="button"
        onClick={() => {
          setZoomed(false);
          setOpen(true);
        }}
        className="block w-full overflow-hidden rounded-lg border border-line bg-white"
        aria-label={`${label} – לחץ להגדלה`}
      >
        <img
          src={src}
          alt={label}
          width={figure.width}
          height={figure.height}
          className="mx-auto h-auto max-h-80 w-auto max-w-full"
        />
      </button>
      <figcaption className="row-iso mt-1 text-sm text-quiet">
        איור מהספר, עמ׳ <Ltr>{page}</Ltr> · לחץ להגדלה
      </figcaption>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={label} className="fixed inset-0 z-50 flex flex-col bg-black/95">
          <div className="flex items-center justify-between gap-3 p-3 text-white">
            <span className="row-iso text-sm">
              עמ׳ <Ltr>{page}</Ltr> · לחץ על התמונה כדי להגדיל או להקטין
            </span>
            <button type="button" onClick={() => setOpen(false)} className="min-h-12 shrink-0 rounded-lg bg-white/15 px-5 text-white">
              סגור
            </button>
          </div>
          <div className="flex-1 overflow-auto" dir="ltr">
            <img
              src={src}
              alt={label}
              onClick={() => setZoomed((z) => !z)}
              className={`mx-auto bg-white ${zoomed ? 'w-[220%] max-w-none' : 'w-full max-w-4xl'}`}
            />
          </div>
        </div>
      )}
    </figure>
  );
}
