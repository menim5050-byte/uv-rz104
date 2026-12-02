import { useEffect, useMemo, useState } from 'react';
import { Card, Ltr, PrimaryButton, RoleTag, SourceDrawer, VerificationTag } from '../components/ui';
import { BidiText } from '../components/BidiText';
import { StepFigure } from '../components/StepFigure';
import { safetyGateLabel, severityLabel } from '../lib/labels';
import { go } from '../lib/router';
import { clearProgress, loadProgress, saveProgress } from '../lib/progress';
import { gatesFor } from '../lib/safety';
import type { EventCode, FaultTree, FaultTreeStep, FigureRef, SafetyGate, SourceDocument } from '../types/content';

type Phase = { kind: 'intro' } | { kind: 'step'; id: string } | { kind: 'resolved' } | { kind: 'stop' };

function severityTone(tree: FaultTree): string {
  if (tree.severity === 'shutdown') return 'border-danger/60 bg-danger/10 text-danger';
  if (tree.severity === 'warning') return 'border-warn/60 bg-warn/10 text-warn';
  return 'border-line bg-card-2 text-ink';
}

export function SafetyGateCheck({ gate, onConfirmed }: { gate: Exclude<SafetyGate, 'none'>; onConfirmed: () => void }) {
  const info = safetyGateLabel[gate];
  const [checked, setChecked] = useState<boolean[]>(() => info.checks.map(() => false));
  const all = checked.every(Boolean);
  return (
    <Card className="border-warn/60">
      <h3 className="mb-1 text-lg font-bold text-warn">לפני שממשיכים: {info.title}</h3>
      <p className="mb-3 text-sm text-quiet">סמן כל שורה רק אחרי שבדקת אותה בפועל.</p>
      <ul className="space-y-2">
        {info.checks.map((c, i) => (
          <li key={c}>
            <label className="row-iso flex min-h-12 items-center gap-3 rounded-lg bg-bg/40 px-3">
              <input
                type="checkbox"
                className="size-6 shrink-0 accent-accent"
                checked={checked[i]}
                onChange={(e) => setChecked((prev) => prev.map((v, j) => (j === i ? e.target.checked : v)))}
              />
              <span>{c}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-4">
        <PrimaryButton disabled={!all} onClick={onConfirmed}>
          בדקתי, ממשיכים
        </PrimaryButton>
      </div>
    </Card>
  );
}

function StepView({
  step,
  index,
  total,
  docTitle,
  onNext,
  figures,
}: {
  step: FaultTreeStep;
  index: number;
  total: number;
  docTitle?: string;
  onNext: (answer: 'yes' | 'no' | 'next') => void;
  figures: FigureRef[];
}) {
  // site rule: a step with physical work opens with a general power disconnect, then its own gate
  const gates = gatesFor(step.safetyGate);
  const [gatesDone, setGatesDone] = useState(0);

  return (
    <div className="space-y-4">
      <div className="row-iso flex items-center justify-between text-sm text-quiet">
        <span>
          שלב {index} מתוך {total}
        </span>
        <span className="flex items-center gap-2">
          <VerificationTag status={step.source.verification} />
          <RoleTag role={step.role} />
        </span>
      </div>

      {gatesDone < gates.length ? (
        <SafetyGateCheck key={gates[gatesDone]} gate={gates[gatesDone]} onConfirmed={() => setGatesDone((n) => n + 1)} />
      ) : (
        <Card>
          {step.isSettingCheck && (
            <p className="row-iso mb-3 rounded-lg border border-accent/50 bg-accent/10 p-2 text-sm">
              זו בדיקה מול ערך האתר המאושר. לא משנים הגדרה כדי שהתראה תיעלם.
            </p>
          )}
          <p className="row-iso text-xl leading-relaxed"><BidiText text={step.instructionHe} /></p>
          {step.figurePage && <StepFigure page={step.figurePage} figure={figures.find((f) => f.page === step.figurePage)} />}
          {step.checkQuestionHe && <p className="row-iso mt-4 text-lg font-semibold"><BidiText text={step.checkQuestionHe} /></p>}

          <div className="mt-5 grid gap-3">
            {step.answerType === 'yes_no' ? (
              <div className="grid grid-cols-2 gap-3">
                <PrimaryButton onClick={() => onNext('yes')}>כן</PrimaryButton>
                <PrimaryButton tone="plain" onClick={() => onNext('no')}>
                  לא
                </PrimaryButton>
              </div>
            ) : (
              <PrimaryButton onClick={() => onNext('next')}>המשך</PrimaryButton>
            )}
          </div>
          <SourceDrawer source={step.source} docTitle={docTitle} />
        </Card>
      )}
    </div>
  );
}

// Code without an approved step-by-step tree yet: show what the code means, and answer "what to do" from the manual.
function CodeCard({ ec, documents }: { ec: EventCode; documents: SourceDocument[] }) {
  const deviation = ['dose', 'uvt', 'flow', 'lamp'].includes(ec.category);
  const d = documents.find((x) => x.id === ec.source.documentId);
  const question = `קוד ${ec.code} "${ec.eventLogText}" מופיע במסך. מה עושים, צעד אחר צעד?`;
  return (
    <div className="space-y-4">
      {deviation && (
        <div className="row-iso rounded-xl border-2 border-danger/60 bg-danger/10 p-4 text-danger">
          אם עברו מים בזמן התקלה: קודם כל דגימת מים לבדיקת מעבדה, לפי נוהל האתר.
        </div>
      )}
      <Card className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Ltr className="font-mono text-sm text-quiet">{ec.eventLogText}</Ltr>
          <VerificationTag status={ec.source.verification} />
        </div>
        <p className="row-iso text-xl font-semibold">
          <BidiText text={ec.nameHe} />
        </p>
        <p className="row-iso">
          <BidiText text={ec.meaningHe} />
        </p>
        <p className="row-iso text-sm text-quiet">חומרה: {severityLabel[ec.severity]}</p>
        <SourceDrawer source={ec.source} docTitle={d ? `${d.code} ${d.revision}` : undefined} />
      </Card>
      <PrimaryButton onClick={() => go(`ask/${encodeURIComponent(question)}?chat`)}>מה עושים? (תשובה מספר היצרן)</PrimaryButton>
      <p className="row-iso text-sm text-quiet">כרטיס צעד־אחר־צעד מאושר לקוד הזה עוד לא נכתב. התשובה תיבנה מפרק 11 בספר, עם מספרי עמודים.</p>
    </div>
  );
}

export function FaultCardScreen({
  tree,
  documents,
  eventCode,
  figures = [],
}: {
  tree: FaultTree | undefined;
  documents: SourceDocument[];
  eventCode?: EventCode;
  figures?: FigureRef[];
}) {
  const [phase, setPhase] = useState<Phase>({ kind: 'intro' });
  const [path, setPath] = useState<string[]>([]);

  const ordered = useMemo(() => (tree ? [...tree.steps].sort((a, b) => a.order - b.order) : []), [tree]);

  // where the technician stopped (reload, sleeping phone); the step's safety gate is asked again on resume
  const progressId = tree ? `fault:${tree.key}` : '';
  const [saved, setSaved] = useState(() => {
    const p = tree ? loadProgress(`fault:${tree.key}`) : null;
    return p?.stepId && tree?.steps.some((s) => s.id === p.stepId) ? p : null;
  });
  useEffect(() => {
    if (!progressId) return;
    if (phase.kind === 'step') saveProgress(progressId, { step: ordered.findIndex((s) => s.id === phase.id), stepId: phase.id, path });
    if (phase.kind === 'resolved' || phase.kind === 'stop') clearProgress(progressId);
  }, [phase, path, progressId, ordered]);

  if (!tree && eventCode) return <CodeCard ec={eventCode} documents={documents} />;
  if (!tree) {
    return (
      <Card>
        <p className="row-iso text-lg">אין עדיין עץ לקוד הזה.</p>
        <p className="row-iso mt-2 text-quiet">פתח את פרק 11 בספר, או שאל בצ'אט.</p>
      </Card>
    );
  }

  const docTitle = (id: string) => {
    const d = documents.find((x) => x.id === id);
    return d ? `${d.code} ${d.revision}` : undefined;
  };

  const goTo = (target: string | undefined, fromId?: string) => {
    if (fromId) setPath((p) => [...p, fromId]);
    if (target === 'resolved') return setPhase({ kind: 'resolved' });
    if (target === 'stop_service') return setPhase({ kind: 'stop' });
    if (target) return setPhase({ kind: 'step', id: target });
    // no explicit branch: next step in order, or resolved at the end
    const idx = fromId ? ordered.findIndex((s) => s.id === fromId) : -1;
    const next = ordered[idx + 1];
    setPhase(next ? { kind: 'step', id: next.id } : { kind: 'resolved' });
  };

  const stepBack = () => {
    const prev = path.at(-1);
    if (!prev) return setPhase({ kind: 'intro' });
    setPath((p) => p.slice(0, -1));
    setPhase({ kind: 'step', id: prev });
  };

  return (
    <div className="space-y-4">
      {phase.kind === 'intro' && (
        <>
          <Card>
            <p className="row-iso text-xl leading-relaxed"><BidiText text={tree.meaningHe} /></p>
            <div className="row-iso mt-3 flex flex-wrap items-center gap-2">
              <span className={`rounded-md border px-2 py-0.5 text-sm font-semibold ${severityTone(tree)}`}>
                <Ltr>{severityLabel[tree.severity]}</Ltr>
              </span>
              {tree.isMapped && <span className="rounded-md border border-line px-2 py-0.5 text-xs text-quiet">שיוך, לא מהספר</span>}
              {eventCode?.coverage === 'mapped' && (
                <span className="rounded-md border border-warn/60 px-2 py-0.5 text-xs text-warn">
                  לקוד <Ltr>{eventCode.code}</Ltr> אין סעיף משלו בספר: מוצג הכרטיס הקרוב (<Ltr>{tree.key.replace('event:', 'קוד ')}</Ltr>), לאימות
                </span>
              )}
              <VerificationTag status={tree.source.verification} />
            </div>
            <p className="row-iso mt-3 text-quiet"><BidiText text={tree.disinfectionNoteHe} /></p>
          </Card>

          <div className="rounded-xl border-2 border-warn/60 bg-warn/10 p-4">
            <div className="mb-1 text-sm font-bold text-warn">קודם כל</div>
            <p className="row-iso text-lg"><BidiText text={tree.firstActionHe} /></p>
          </div>

          {saved?.stepId && (
            <Card className="space-y-3 border-accent/60">
              <p className="row-iso">עצרת בבדיקה הזו באמצע. בהמשך נבקש שוב את בדיקת הבטיחות של השלב.</p>
              <div className="grid grid-cols-2 gap-3">
                <PrimaryButton
                  onClick={() => {
                    setPath(saved.path ?? []);
                    setPhase({ kind: 'step', id: saved.stepId as string });
                  }}
                >
                  המשך מאיפה שעצרתי
                </PrimaryButton>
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
          <PrimaryButton tone={saved?.stepId ? 'plain' : 'accent'} onClick={() => ordered[0] && setPhase({ kind: 'step', id: ordered[0].id })}>
            התחל בדיקה
          </PrimaryButton>
          <SourceDrawer source={tree.source} docTitle={docTitle(tree.source.documentId)} />
        </>
      )}

      {phase.kind === 'step' &&
        (() => {
          const step = ordered.find((s) => s.id === phase.id);
          if (!step) return <Card>שגיאה בעץ: צעד חסר.</Card>;
          return (
            <>
              <StepView
                key={step.id}
                step={step}
                index={ordered.indexOf(step) + 1}
                total={ordered.length}
                docTitle={docTitle(step.source.documentId)}
                figures={figures}
                onNext={(a) => goTo(a === 'yes' ? step.onYes : a === 'no' ? step.onNo : undefined, step.id)}
              />
              <button type="button" onClick={stepBack} className="min-h-12 w-full text-quiet underline">
                חזרה לצעד הקודם
              </button>
            </>
          );
        })()}

      {phase.kind === 'resolved' && (
        <Card className="border-ok/60">
          <h3 className="mb-2 text-xl font-bold text-ok">בדיקת חזרה לתקינות</h3>
          <p className="row-iso text-lg"><BidiText text={tree.returnToNormalHe} /></p>
          <div className="mt-4 grid gap-3">
            <PrimaryButton disabled>רשום ביומן (בקרוב)</PrimaryButton>
            <PrimaryButton tone="plain" onClick={() => go('')}>
              חזרה למסך הבית
            </PrimaryButton>
          </div>
        </Card>
      )}

      {phase.kind === 'stop' && (
        <Card className="border-warn/60">
          <h3 className="mb-2 text-xl font-bold text-warn">מכאן ממשיך טכנאי מורשה או אטלנטיום</h3>
          <p className="row-iso text-lg">אל תמשיך לבד. הכן את הפרטים לפנייה: קוד, שעה, וערכי המסך בזמן האירוע.</p>
          <div className="mt-4 grid gap-3">
            <PrimaryButton disabled>הכן חבילת תמיכה (בקרוב)</PrimaryButton>
            <PrimaryButton tone="plain" onClick={stepBack}>
              חזרה לצעד הקודם
            </PrimaryButton>
          </div>
        </Card>
      )}
    </div>
  );
}
