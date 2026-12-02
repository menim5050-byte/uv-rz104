import { useEffect, useState } from 'react';
import { AuthError, fetchContentBundle, isDemoMode } from '../lib/api';
import { syncFigures } from '../lib/figures';
import { loadCachedBundle, saveCachedBundle } from '../lib/storage';
import { demoBundle } from '../data/demoBundle';
import type { ContentBundle } from '../types/content';

export type BundleState =
  | { status: 'loading' }
  | { status: 'ready'; bundle: ContentBundle; source: 'cache' | 'network' | 'demo'; staleNote?: string }
  | { status: 'error'; message: string };

// Cache-first: show what is on the device at once, then check the server for a newer version.
export function useContentBundle(
  token: string | null,
  online: boolean,
  onAuthLost: () => void,
  onAuthExpired: () => void,
): BundleState {
  const [state, setState] = useState<BundleState>({ status: 'loading' });

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    (async () => {
      if (isDemoMode) {
        setState({ status: 'ready', bundle: demoBundle, source: 'demo' });
        return;
      }

      const cached = await loadCachedBundle();
      if (cancelled) return;
      if (cached) setState({ status: 'ready', bundle: cached, source: 'cache' });

      if (!online) {
        if (!cached) setState({ status: 'error', message: 'אין תוכן במכשיר עדיין. צריך להתחבר לרשת פעם אחת.' });
        return;
      }

      try {
        const res = await fetchContentBundle(token, cached?.version ?? null);
        if (cancelled) return;
        if (!res.upToDate) {
          await saveCachedBundle(res.bundle);
          setState({ status: 'ready', bundle: res.bundle, source: 'network' });
        } else if (cached) {
          setState({ status: 'ready', bundle: cached, source: 'network' });
        }
        // manual figures: download in the background whatever is missing on the device
        const current = res.upToDate ? cached : res.bundle;
        if (current?.figures?.length) void syncFigures(token, current.figures);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof AuthError) {
          // no content on the device yet: the code screen is the only way in
          if (!cached) return onAuthLost();
          onAuthExpired();
          setState({
            status: 'ready',
            bundle: cached,
            source: 'cache',
            staleNote: 'הכניסה פגה. התוכן שבמכשיר עובד. לעדכונים ולצ׳אט: הגדרות ← כניסה מחדש.',
          });
          return;
        }
        if (cached) {
          const when = new Date(cached.generatedAt).toLocaleDateString('he-IL');
          setState({ status: 'ready', bundle: cached, source: 'cache', staleNote: `עובד מהעותק שבמכשיר, מתאריך ${when}.` });
        } else {
          setState({ status: 'error', message: 'לא הצלחתי לטעון תוכן. בדוק חיבור ונסה שוב.' });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token, online, onAuthLost, onAuthExpired]);

  return state;
}
