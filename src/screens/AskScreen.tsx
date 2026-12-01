import { useEffect, useState } from 'react';
import { BidiText } from '../components/BidiText';
import { AskBar } from '../components/AskBar';
import { Card, PrimaryButton, RoleTag, SourceDrawer } from '../components/ui';
import { assist, AuthError } from '../lib/api';
import { go } from '../lib/router';
import { getDeviceId } from '../lib/storage';
import type { AskAnswer, SafetyGate, SourceDocument } from '../types/content';
import { SafetyGateCheck } from './FaultCardScreen';

type State = { kind: 'loading' } | { kind: 'done'; a: AskAnswer } | { kind: 'error'; message: string };

export function AskScreen({
  q,
  online,
  token,
  documents,
  inputType,
}: {
  q: string;
  online: boolean;
  token: string;
  documents: SourceDocument[];
  inputType: 'text' | 'voice';
}) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [gatesDone, setGatesDone] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setGatesDone(0);
    if (!q) return setState({ kind: 'error', message: 'לא נכתבה שאלה.' });
    if (!online) return setState({ kind: 'error', message: 'הצ׳אט דורש רשת. כרטיסי התקלה עובדים גם בלי רשת.' });
    setState({ kind: 'loading' });
    assist<AskAnswer>(token, { action: 'ask', question: q, inputType, deviceId: getDeviceId() })
      .then((a) => !cancelled && setState({ kind: 'done', a }))
      .catch((e) => {
        if (cancelled) return;
        setState({
          kind: 'error',
          message: e instanceof AuthError ? 'צריך להיכנס מחדש עם קוד הצוות (הגדרות ← יציאה).' : 'השרת לא ענה. בדוק חיבור ונסה שוב.',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [q, online, token, inputType]);

  const docTitle = (id: string) => {
    const d = documents.find((x) => x.id === id);
    return d ? `${d.code} ${d.revision}` : undefined;
  };

  return (
    <div className="space-y-4">
      <Card>
        <div className="text-sm text-quiet">השאלה</div>
        <p className="row-iso mt-1 text-lg">
          <BidiText text={q} />
        </p>
      </Card>

      {state.kind === 'loading' && (
        <Card>
          <p className="row-iso animate-pulse text-lg">מחפש בספר היצרן…</p>
        </Card>
      )}

      {state.kind === 'error' && (
        <p role="alert" className="row-iso rounded-lg border border-warn/50 bg-warn/10 p-4 text-warn">
          {state.message}
        </p>
      )}

      {state.kind === 'done' && <Answer a={state.a} docTitle={docTitle} gatesDone={gatesDone} onGate={() => setGatesDone((n) => n + 1)} />}

      <div className="pt-2">
        <div className="mb-2 text-sm text-quiet">שאלה נוספת</div>
        <AskBar token={token} online={online} />
      </div>
    </div>
  );
}

function Answer({
  a,
  docTitle,
  gatesDone,
  onGate,
}: {
  a: AskAnswer;
  docTitle: (id: string) => string | undefined;
  gatesDone: number;
  onGate: () => void;
}) {
  if (a.status === 'no_key' || a.status === 'key_invalid') {
    return (
      <Card className="space-y-3">
        <p className="row-iso text-lg">{a.status === 'no_key' ? 'מפתח Gemini עוד לא הוזן.' : 'מפתח Gemini לא תקין.'}</p>
        <p className="row-iso text-quiet">מני מזין אותו פעם אחת: הגדרות ← מפתח Gemini.</p>
        <PrimaryButton onClick={() => go('settings')}>להגדרות</PrimaryButton>
      </Card>
    );
  }
  if (a.status === 'limit_reached') {
    return (
      <Card>
        <p className="row-iso">הגעת למגבלת השאלות היומית במכשיר הזה. כרטיסי התקלה ממשיכים לעבוד.</p>
      </Card>
    );
  }
  if (a.status === 'busy') {
    return (
      <Card>
        <p className="row-iso">השירות עמוס כרגע. נסה שוב בעוד דקה.</p>
      </Card>
    );
  }

  const deviation = a.sampleFirst && (
    <div className="row-iso rounded-xl border-2 border-danger/60 bg-danger/10 p-4 text-danger">
      <div className="font-bold">ייתכן שעברו מים בלי חיטוי מספק</div>
      <div className="mt-1">קודם כל: דגימת מים לבדיקת מעבדה, לפי נוהל האתר.</div>
    </div>
  );

  if (a.status === 'not_found') {
    return (
      <>
        {deviation}
        <Card className="space-y-2">
          <p className="row-iso text-lg font-semibold">לא נמצא בספר היצרן</p>
          {a.missingHe && (
            <p className="row-iso text-quiet">
              <BidiText text={a.missingHe} />
            </p>
          )}
          <p className="row-iso text-sm text-quiet">נסה לנסח אחרת, לציין את מספר הקוד, או לפנות לאחראי.</p>
        </Card>
      </>
    );
  }

  const gates = (a.safetyGates ?? []) as Exclude<SafetyGate, 'none'>[];
  const gatesOpen = gatesDone < gates.length;

  return (
    <>
      {deviation}
      {a.nowHe && (
        <Card className="border-accent/60">
          <div className="text-sm text-quiet">מה עושים עכשיו</div>
          <p className="row-iso mt-1 text-xl font-semibold">
            <BidiText text={a.nowHe} />
          </p>
        </Card>
      )}

      {gatesOpen ? (
        <SafetyGateCheck key={gates[gatesDone]} gate={gates[gatesDone]} onConfirmed={onGate} />
      ) : (
        <ol className="space-y-3">
          {(a.steps ?? []).map((s, i) => (
            <li key={i}>
              <Card className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-quiet">שלב {i + 1}</span>
                  <RoleTag role={s.role} />
                </div>
                <p className="row-iso text-lg">
                  <BidiText text={s.textHe} />
                </p>
                <SourceDrawer source={s.source} docTitle={docTitle(s.source.documentId)} />
              </Card>
            </li>
          ))}
        </ol>
      )}

      {!gatesOpen && a.doneWhenHe && (
        <Card className="border-ok/50">
          <div className="text-sm text-quiet">איך יודעים שזה הסתיים</div>
          <p className="row-iso mt-1">
            <BidiText text={a.doneWhenHe} />
          </p>
        </Card>
      )}

      <p className="row-iso text-sm text-quiet">
        התשובה נבנתה מתוך ספר היצרן ולא אושרה סופית באתר. לחץ על "מקור" בכל שלב כדי לראות עמוד בספר.
      </p>
    </>
  );
}
