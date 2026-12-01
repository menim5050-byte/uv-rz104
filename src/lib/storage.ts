import { get, set, del } from 'idb-keyval';
import type { ContentBundle, LogEntry } from '../types/content';

// Small settings live in localStorage. Browsers can refuse storage, so every call is guarded.
export function readLocal(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeLocal(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: the app keeps working for this session */
  }
}

export function getDeviceId(): string {
  const existing = readLocal('uv.deviceId');
  if (existing) return existing;
  const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `dev-${Date.now()}`;
  writeLocal('uv.deviceId', id);
  return id;
}

// Larger data (content bundle, pending log queue) lives in IndexedDB.
const BUNDLE_KEY = 'uv.bundle';
const QUEUE_KEY = 'uv.logQueue';

export async function loadCachedBundle(): Promise<ContentBundle | null> {
  try {
    return ((await get(BUNDLE_KEY)) as ContentBundle | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function saveCachedBundle(bundle: ContentBundle): Promise<void> {
  try {
    await set(BUNDLE_KEY, bundle);
  } catch {
    /* ignore: content will be fetched again next time */
  }
}

export async function clearCachedBundle(): Promise<void> {
  try {
    await del(BUNDLE_KEY);
  } catch {
    /* ignore */
  }
}

export async function loadQueue(): Promise<LogEntry[]> {
  try {
    return ((await get(QUEUE_KEY)) as LogEntry[] | undefined) ?? [];
  } catch {
    return [];
  }
}

export async function saveQueue(queue: LogEntry[]): Promise<void> {
  try {
    await set(QUEUE_KEY, queue);
  } catch {
    /* ignore */
  }
}
