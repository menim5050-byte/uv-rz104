import type { ContentBundle } from '../types/content';

// Public values only. The Supabase publishable key is meant to be visible;
// the tables are locked (RLS) and only the server functions read them.
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
const PUBLISHABLE_KEY = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ?? '';

export const isDemoMode = !SUPABASE_URL || !PUBLISHABLE_KEY;

export class AuthError extends Error {}
export class ServerError extends Error {}

async function callFunction<T>(name: string, body: unknown, token?: string, timeoutMs = 45_000): Promise<T> {
  if (isDemoMode) throw new ServerError('demo');
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
      signal: AbortSignal.timeout(timeoutMs),
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: PUBLISHABLE_KEY,
        Authorization: `Bearer ${PUBLISHABLE_KEY}`,
        ...(token ? { 'x-access-token': token } : {}),
      },
      body: JSON.stringify(body),
    });
  } catch (e) {
    // no answer in time (weak signal, Gemini slow): a clear error instead of an endless spinner
    if (e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError')) throw new ServerError('timeout');
    throw e;
  }
  if (res.status === 401) throw new AuthError('unauthorized');
  if (!res.ok) throw new ServerError(`http ${res.status}`);
  return (await res.json()) as T;
}

export type VerifyAccessResult =
  | { ok: true; token: string; expiresAt: string; open?: boolean } // open = entry without the team code
  | { ok: false; reason: 'wrong_code' | 'locked'; retryAfterSec?: number };

export function verifyAccess(code: string, deviceId: string): Promise<VerifyAccessResult> {
  return callFunction<VerifyAccessResult>('verify-access', { code, deviceId });
}

export type BundleResult = { upToDate: true } | { upToDate: false; bundle: ContentBundle };

export function fetchContentBundle(token: string, currentVersion: string | null): Promise<BundleResult> {
  return callFunction<BundleResult>('content-bundle', { currentVersion }, token);
}

export interface FigureData {
  page: number;
  hash: string;
  mime: string;
  data: string; // base64
}

// Up to 12 figure images per call (manual screens and photos).
export function fetchFigures(token: string, pages: number[]): Promise<{ figures: FigureData[] }> {
  return callFunction<{ figures: FigureData[] }>('content-bundle', { figurePages: pages }, token, 60_000);
}

// AI features (chat, screen photo, voice, Gemini key). All need the team token.
export function assist<T>(token: string, body: Record<string, unknown>, timeoutMs?: number): Promise<T> {
  return callFunction<T>('assist', body, token, timeoutMs);
}
