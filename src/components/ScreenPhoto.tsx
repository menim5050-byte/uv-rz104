import { useRef, useState } from 'react';
import { assist, AuthError } from '../lib/api';
import { photoToJpegBase64 } from '../lib/media';
import { go } from '../lib/router';
import { getDeviceId } from '../lib/storage';
import type { EventCode, ScreenReadResult, ScreenReading } from '../types/content';
import { BidiText } from './BidiText';
import { Card, CameraIcon, Ltr, PrimaryButton } from './ui';

// "Photograph the controller screen": reads the code and values, and the technician confirms before acting.
export function ScreenPhoto({ token, codes, online }: { token: string; codes: EventCode[]; online: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState<ScreenReading | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setReading(null);
    try {
      const imageBase64 = await photoToJpegBase64(file);
      const res = await assist<ScreenReadResult>(token, { action: 'read_screen', imageBase64, mimeType: 'image/jpeg', deviceId: getDeviceId() });
      if (res.status === 'ok' && res.reading) setReading(res.reading);
      else if (res.status === 'no_key') setError('מפתח Gemini עוד לא הוזן. הגדרות ← מפתח Gemini.');
      else if (res.status === 'key_invalid') setError('מפתח Gemini לא תקין. הגדרות ← מפתח Gemini.');
      else if (res.status === 'limit_reached') setError('הגעת למגבלת השאלות היומית. אפשר לבחור את הקוד מהרשימה.');
      else setError('השירות עמוס כרגע. נסה שוב בעוד דקה.');
    } catch (e) {
      setError(e instanceof AuthError ? 'צריך להיכנס מחדש עם קוד הצוות.' : 'לא הצלחתי לשלוח את התמונה. בדוק חיבור ונסה שוב.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  const ec = reading?.code != null ? codes.find((c) => c.code === reading.code) : undefined;
  const values: [string, string][] = [];
  if (reading) {
    if (reading.dose != null) values.push(['Dose', `${reading.dose} mJ/cm²`]);
    if (reading.uvt != null) values.push(['UVT', `${reading.uvt} %`]);
    if (reading.flow != null) values.push(['Flow', `${reading.flow}`]);
    if (reading.power != null) values.push(['Power', `${reading.power} %`]);
    if (reading.temp != null) values.push(['Temp', `${reading.temp} °C`]);
    if (reading.ready != null) values.push(['Ready', reading.ready ? 'Yes' : 'No']);
  }

  return (
    <div className="space-y-3">
      <input ref={input} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      <button
        type="button"
        disabled={!online || busy}
        onClick={() => input.current?.click()}
        className="flex min-h-14 w-full items-center justify-center gap-3 rounded-xl border-2 border-accent/60 bg-accent/10 px-4 text-lg font-semibold disabled:opacity-50"
      >
        <CameraIcon />
        {busy ? 'קורא את המסך…' : online ? 'צלם את מסך הבקר' : 'צילום דורש רשת'}
      </button>

      {error && <p role="alert" className="row-iso rounded-lg border border-warn/50 bg-warn/10 p-3 text-warn">{error}</p>}

      {reading && (
        <Card className="space-y-3">
          {reading.isControllerScreen === false ? (
            <p className="row-iso">התמונה לא נראית כמו מסך הבקר. צלם שוב מקרוב, בלי השתקפות.</p>
          ) : (
            <>
              {ec ? (
                <p className="row-iso text-lg">
                  זיהיתי קוד <Ltr className="font-mono font-bold">{ec.code}</Ltr> · <BidiText text={ec.nameHe} />
                </p>
              ) : reading.unknownCode != null ? (
                <p className="row-iso">
                  זיהיתי מספר <Ltr className="font-mono">{reading.unknownCode}</Ltr>, אבל הוא לא ברשימת הקודים. בדוק שוב במסך.
                </p>
              ) : (
                <p className="row-iso">לא זוהה קוד אירוע בתמונה.</p>
              )}
              {reading.messageText && (
                <p className="text-sm text-quiet">
                  הודעה במסך: <Ltr>{reading.messageText}</Ltr>
                </p>
              )}
              {values.length > 0 && (
                <ul className="grid grid-cols-2 gap-2 text-sm">
                  {values.map(([k, v]) => (
                    <li key={k} className="rounded-lg bg-card-2 px-3 py-2">
                      <Ltr className="text-quiet">{k}</Ltr> <Ltr className="font-semibold">{v}</Ltr>
                    </li>
                  ))}
                </ul>
              )}
              <p className="row-iso text-sm text-quiet">
                {reading.confidence === 'low' ? 'הקריאה לא בטוחה. ' : ''}השווה למסך לפני שממשיכים. קריאה מתמונה יכולה לטעות.
              </p>
              {reading.noteHe && <p className="row-iso text-sm"><BidiText text={reading.noteHe} /></p>}
              <div className="grid gap-2">
                {ec && <PrimaryButton onClick={() => go(`fault/event:${ec.code}`)}>נכון, פתח את הקוד</PrimaryButton>}
                {!ec && reading.messageText && (
                  <PrimaryButton onClick={() => go(`ask/${encodeURIComponent(`במסך הבקר כתוב: "${reading.messageText}". מה זה אומר ומה עושים?`)}`)}>
                    שאל מה עושים
                  </PrimaryButton>
                )}
                <PrimaryButton tone="plain" onClick={() => go('faults')}>
                  בחירה ידנית מהרשימה
                </PrimaryButton>
              </div>
            </>
          )}
        </Card>
      )}
    </div>
  );
}
