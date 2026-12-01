import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BidiText } from '../components/BidiText';
import { AskBar } from '../components/AskBar';
import { Card, Ltr, PrimaryButton, RoleTag, SourceDrawer } from '../components/ui';
import { assist, AuthError } from '../lib/api';
import { searchLocal } from '../lib/localSearch';
import { go } from '../lib/router';
import { keyProblems, problemText } from '../lib/problems';
import { getDeviceId } from '../lib/storage';
import type { AskAnswer, ContentBundle, SourceDocument } from '../types/content';
import { SafetyGateCheck } from './FaultCardScreen';
import { gatesFor } from '../lib/safety';

type State = { kind: 'idle' } | { kind: 'loading' } | { kind: 'done'; a: AskAnswer } | { kind: 'error'; message: string };

// Book first (Meni, 1.12.2026): the question is matched first against the cards on the phone.
// Gemini is asked only when the technician presses the button, or when he chose a chat topic explicitly.
export function AskScreen({
  q,
  online,
  token,
  documents,
  bundle,
  inputType,
  chat,
}: {
  q: string;
  online: boolean;
  token: string;
  documents: SourceDocument[];
  bundle: ContentBundle;
  inputType: 'text' | 'voice';
  chat: boolean;
}) {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [gatesDone, setGatesDone] = useState(0);
  const hits = useMemo(() => searchLocal(q, bundle), [q, bundle]);
  const asked = useRef<string | null>(null);

  const askGemini = useCallback(() => {
    if (!q || !online) return;
    asked.current = q;
    setGatesDone(0);
    setState({ kind: 'loading' });
    assist<AskAnswer>(token, { action: 'ask', question: q, inputType, deviceId: getDeviceId() }, 120_000)
      .then((a) => asked.current === q && setState({ kind: 'done', a }))
      .catch((e) => {
        if (asked.current !== q) return;
        setState({
          kind: 'error',
          message:
            e instanceof AuthError
              ? 'הכניסה פגה. הגדרות ← כניסה מחדש, ואז נסה שוב.'
              : e instanceof Error && e.message === 'timeout'
                ? 'Gemini לא ענה תוך שתי דקות. נסה שוב, או השתמש בכרטיסים שלמעלה.'
                : 'השרת לא ענה. בדוק חיבור ונסה שוב.',
        });
      });
  }, [q, online, token, inputType]);

  // each question mounts a fresh screen (keyed by the question in App); an explicit chat request asks once,
  // not again when the signal comes back
  useEffect(() => {
    if (chat && online && asked.current !== q) askGemini();
  }, [chat, online, q, askGemini]);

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

      {!chat && (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-quiet">מהספר שבטלפון (עובד גם בלי רשת)</h2>
          {hits.length === 0 ? (
            <p className="row-iso rounded-xl border border-line bg-card p-4 text-quiet">לא נמצא כרטיס מתאים בטלפון.</p>
          ) : (
            <ul className="space-y-2">
              {hits.map((h) => (
                <li key={h.path}>
                  <button
                    type="button"
                    onClick={() => go(h.path)}
                    disabled={h.needsNetwork && !online}
                    className="row-iso flex min-h-16 w-full items-center gap-3 rounded-xl border border-line bg-card px-4 py-3 text-start disabled:opacity-50"
                  >
                    <span className="flex-1">
                      <span className="block font-semibold">
                        <BidiText text={h.title} />
                      </span>
                      {h.sub && (
                        <span className="text-sm text-quiet">
                          <BidiText text={h.sub} />
                        </span>
                      )}
                    </span>
                    {h.needsNetwork && <span className="text-xs text-quiet">{online ? 'דורש רשת' : 'אין רשת'}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {state.kind === 'idle' &&
        (online ? (
          <div className="space-y-1">
            <PrimaryButton tone={hits.length > 0 ? 'plain' : 'accent'} onClick={askGemini}>
              שאל את <Ltr>Gemini</Ltr> (דורש רשת)
            </PrimaryButton>
            <p className="row-iso text-sm text-quiet">התשובה נבנית מקטעי ספר היצרן. יכולה לקחת עד דקה.</p>
          </div>
        ) : (
          <p className="row-iso rounded-lg border border-line bg-card p-4 text-quiet">
            בלי רשת אין צ׳אט. הכרטיסים שלמעלה, "יש תקלה" ו"איך עושים" עובדים בלי רשת.
          </p>
        ))}

      {state.kind === 'loading' && (
        <Card>
          <p className="row-iso animate-pulse text-lg">מחפש בספר היצרן ושואל את <Ltr>Gemini</Ltr>… (עד דקה)</p>
        </Card>
      )}

      {state.kind === 'error' && (
        <div className="space-y-2">
          <p role="alert" className="row-iso rounded-lg border border-warn/50 bg-warn/10 p-4 text-warn">
            {state.message}
          </p>
          {online && <PrimaryButton onClick={askGemini}>נסה שוב</PrimaryButton>}
        </div>
      )}

      {state.kind === 'done' && <Answer a={state.a} docTitle={docTitle} gatesDone={gatesDone} onGate={() => setGatesDone((n) => n + 1)} />}

      <div className="pt-2">
        <div className="mb-2 text-sm text-quiet">שאלה נוספת</div>
        <AskBar token={token} online={online} codes={bundle.eventCodes} />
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
  if (a.status === 'excerpts') return <Excerpts a={a} docTitle={docTitle} />;

  if (a.status !== 'answered' && a.status !== 'not_found') {
    return (
      <Card className="space-y-3">
        <p className="row-iso text-lg">{problemText[a.status]}</p>
        {keyProblems.includes(a.status) && <PrimaryButton onClick={() => go('settings')}>להגדרות</PrimaryButton>}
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

  // site rule: any gate means a general power disconnect first. Nothing to do is shown before the gates are confirmed.
  const gates = gatesFor(...(a.safetyGates ?? []));
  const gatesOpen = gatesDone < gates.length;

  return (
    <>
      {deviation}
      {gatesOpen ? (
        <>
          <p className="row-iso text-quiet">לפני ההוראות: בדיקות בטיחות ({gatesDone + 1} מתוך {gates.length}).</p>
          <SafetyGateCheck key={gates[gatesDone]} gate={gates[gatesDone]} onConfirmed={onGate} />
        </>
      ) : (
        <>
        {a.nowHe && (
          <Card className="border-accent/60">
            <div className="text-sm text-quiet">מה עושים עכשיו</div>
            <p className="row-iso mt-1 text-xl font-semibold">
              <BidiText text={a.nowHe} />
            </p>
          </Card>
        )}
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
        </>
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

// Gemini could not write an answer (busy or out of quota): the matching manual pages, as written in the manual.
function Excerpts({ a, docTitle }: { a: AskAnswer; docTitle: (id: string) => string | undefined }) {
  return (
    <>
      {a.sampleFirst && (
        <div className="row-iso rounded-xl border-2 border-danger/60 bg-danger/10 p-4 text-danger">
          <div className="font-bold">ייתכן שעברו מים בלי חיטוי מספק</div>
          <div className="mt-1">קודם כל: דגימת מים לבדיקת מעבדה, לפי נוהל האתר.</div>
        </div>
      )}
      <Card className="space-y-2 border-warn/50">
        <p className="row-iso text-lg font-semibold">
          <Ltr>Gemini</Ltr> לא זמין כרגע ({a.problem === 'quota' ? 'המכסה נגמרה' : 'עומס אצל Google'}).
        </p>
        <p className="row-iso">אלה הקטעים מספר היצרן שמתאימים לשאלה, כמו שהם כתובים בספר:</p>
        <p className="row-iso text-sm text-warn">לפני כל עבודה פיזית ביחידה – ניתוק כללי של החשמל (נוהל האתר).</p>
      </Card>
      {(a.excerpts ?? []).map((x, i) => (
        <Card key={i} className="space-y-2">
          <div className="row-iso text-sm text-quiet">
            עמ׳ <Ltr>{x.pages}</Ltr>
            {x.section && (
              <>
                {' · '}
                <Ltr>{x.section}</Ltr>
              </>
            )}
          </div>
          <p dir="ltr" className="whitespace-pre-wrap text-left text-sm leading-relaxed">
            {x.text}
          </p>
          <SourceDrawer source={x} docTitle={docTitle(x.documentId)} />
        </Card>
      ))}
    </>
  );
}
