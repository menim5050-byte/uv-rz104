import { useCallback, useEffect, useState } from 'react';
import { isDemoMode, verifyAccess } from '../lib/api';
import { getDeviceId, readLocal, writeLocal } from '../lib/storage';

export type AccessState =
  | { status: 'needs_code'; error?: string; retry?: boolean } // retry: open entry failed (no network), no code needed
  | { status: 'checking' }
  | { status: 'granted'; token: string; userName: string; expired: boolean };

function readStoredAccess(): AccessState {
  const token = readLocal('uv.token');
  const expiresAt = readLocal('uv.tokenExpires');
  const userName = readLocal('uv.userName') ?? '';
  // An expired token still opens the content saved on the device (fault cards must work in a plant room
  // without signal). Only server calls need a valid token; the app then asks to renew it.
  if (token && (userName || readLocal('uv.openAccess') === '1')) {
    return { status: 'granted', token, userName, expired: !(expiresAt && Date.parse(expiresAt) > Date.now()) };
  }
  return { status: 'checking' };
}

// Open entry (Meni, 2.12.2026): whoever has the link gets in without the team code. If the server asks for
// the code again, the code screen comes back by itself. Only the manager section (Gemini key) keeps a code.
export function isOpenAccess(): boolean {
  return readLocal('uv.openAccess') === '1';
}

export function useAccess() {
  const [state, setState] = useState<AccessState>(readStoredAccess);

  const connect = useCallback(async () => {
    if (isDemoMode) {
      writeLocal('uv.token', 'demo');
      writeLocal('uv.tokenExpires', new Date(Date.now() + 30 * 864e5).toISOString());
      writeLocal('uv.openAccess', '1');
      return setState({ status: 'granted', token: 'demo', userName: readLocal('uv.userName') ?? '', expired: false });
    }
    if (!navigator.onLine) return setState({ status: 'needs_code', retry: true, error: 'בפעם הראשונה צריך חיבור לרשת.' });
    setState({ status: 'checking' });
    try {
      const res = await verifyAccess('', getDeviceId());
      if (res.ok) {
        writeLocal('uv.token', res.token);
        writeLocal('uv.tokenExpires', res.expiresAt);
        writeLocal('uv.openAccess', res.open ? '1' : null);
        setState({ status: 'granted', token: res.token, userName: readLocal('uv.userName') ?? '', expired: false });
      } else if (res.reason === 'locked') {
        setState({ status: 'needs_code', retry: true, error: 'יותר מדי כניסות מהרשת הזו. נסה שוב בעוד 10 דקות.' });
      } else {
        writeLocal('uv.openAccess', null);
        setState({ status: 'needs_code' }); // the server asks for the team code again
      }
    } catch {
      setState({ status: 'needs_code', retry: true, error: 'השרת לא ענה. בדוק חיבור ונסה שוב.' });
    }
  }, []);

  // first open: get in at once, no code (started after render, so the effect itself sets no state)
  useEffect(() => {
    if (readLocal('uv.token')) return;
    const t = setTimeout(() => void connect(), 0);
    return () => clearTimeout(t);
  }, [connect]);

  const submit = useCallback(async (code: string, userName: string, online: boolean) => {
    const name = userName.trim();
    const trimmed = code.trim();
    if (!name) return setState({ status: 'needs_code', error: 'יש להקליד שם, כדי שיופיע ביומן.' });
    if (!trimmed) return setState({ status: 'needs_code', error: 'יש להקליד את קוד הצוות.' });

    if (isDemoMode) {
      // Demo mode has no server: any code opens the placeholder content.
      const expires = new Date(Date.now() + 30 * 864e5).toISOString();
      writeLocal('uv.token', 'demo');
      writeLocal('uv.tokenExpires', expires);
      writeLocal('uv.userName', name);
      return setState({ status: 'granted', token: 'demo', userName: name, expired: false });
    }

    if (!online) return setState({ status: 'needs_code', error: 'בפעם הראשונה צריך חיבור לרשת.' });

    setState({ status: 'checking' });
    try {
      const res = await verifyAccess(trimmed, getDeviceId());
      if (res.ok) {
        writeLocal('uv.token', res.token);
        writeLocal('uv.tokenExpires', res.expiresAt);
        writeLocal('uv.userName', name);
        setState({ status: 'granted', token: res.token, userName: name, expired: false });
      } else if (res.reason === 'locked') {
        setState({ status: 'needs_code', error: 'יותר מדי ניסיונות. נסה שוב בעוד 10 דקות.' });
      } else {
        setState({ status: 'needs_code', error: 'הקוד שגוי. נסה שוב.' });
      }
    } catch {
      setState({ status: 'needs_code', error: 'השרת לא ענה. בדוק חיבור ונסה שוב.' });
    }
  }, []);

  // The server refused the token (expired or code changed): keep the device content, mark the access as expired.
  const markExpired = useCallback(() => {
    setState((s) => (s.status === 'granted' && !s.expired ? { ...s, expired: true } : s));
  }, []);

  // Renew the token with the team code without leaving the app or losing the device content.
  const renew = useCallback(async (code: string): Promise<string | null> => {
    const trimmed = code.trim();
    if (!trimmed && !isOpenAccess()) return 'יש להקליד את קוד הצוות.';
    try {
      const res = await verifyAccess(trimmed, getDeviceId());
      if (!res.ok) return res.reason === 'locked' ? 'יותר מדי ניסיונות. נסה שוב בעוד 10 דקות.' : 'הקוד שגוי. נסה שוב.';
      writeLocal('uv.token', res.token);
      writeLocal('uv.tokenExpires', res.expiresAt);
      writeLocal('uv.openAccess', res.open ? '1' : null);
      setState((s) => (s.status === 'granted' ? { ...s, token: res.token, expired: false } : s));
      return null;
    } catch {
      return 'השרת לא ענה. בדוק חיבור ונסה שוב.';
    }
  }, []);

  const signOut = useCallback(() => {
    writeLocal('uv.token', null);
    writeLocal('uv.tokenExpires', null);
    setState({ status: 'needs_code' });
  }, []);

  return { state, submit, signOut, markExpired, renew, connect };
}
