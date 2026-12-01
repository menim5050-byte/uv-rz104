import { useCallback, useState } from 'react';
import { isDemoMode, verifyAccess } from '../lib/api';
import { getDeviceId, readLocal, writeLocal } from '../lib/storage';

export type AccessState =
  | { status: 'needs_code'; error?: string }
  | { status: 'checking' }
  | { status: 'granted'; token: string; userName: string; expired: boolean };

function readStoredAccess(): AccessState {
  const token = readLocal('uv.token');
  const expiresAt = readLocal('uv.tokenExpires');
  const userName = readLocal('uv.userName') ?? '';
  // An expired token still opens the content saved on the device (fault cards must work in a plant room
  // without signal). Only server calls need a valid token; the app then asks to renew it.
  if (token && userName) {
    return { status: 'granted', token, userName, expired: !(expiresAt && Date.parse(expiresAt) > Date.now()) };
  }
  return { status: 'needs_code' };
}

export function useAccess() {
  const [state, setState] = useState<AccessState>(readStoredAccess);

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
    if (!trimmed) return 'יש להקליד את קוד הצוות.';
    try {
      const res = await verifyAccess(trimmed, getDeviceId());
      if (!res.ok) return res.reason === 'locked' ? 'יותר מדי ניסיונות. נסה שוב בעוד 10 דקות.' : 'הקוד שגוי. נסה שוב.';
      writeLocal('uv.token', res.token);
      writeLocal('uv.tokenExpires', res.expiresAt);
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

  return { state, submit, signOut, markExpired, renew };
}
