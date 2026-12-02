// Manual figures (screen captures and photos) under procedure steps.
// The bundle carries an index (page + hash); each image is fetched once and kept in IndexedDB,
// so it shows without network, and a text-only content update does not download it again.
import { del, get, keys, set } from 'idb-keyval';
import { fetchFigures } from './api';
import type { FigureRef } from '../types/content';

const PREFIX = 'uv.fig.';
const keyOf = (f: Pick<FigureRef, 'page' | 'hash'>) => `${PREFIX}${f.page}.${f.hash}`;
const BATCH = 8;

let syncing: Promise<void> | null = null;
const listeners = new Set<() => void>();

// Lets a step that is open while images arrive show its picture without reopening.
export function onFiguresChanged(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export async function loadFigure(f: FigureRef): Promise<string | null> {
  try {
    return ((await get(keyOf(f))) as string | undefined) ?? null;
  } catch {
    return null;
  }
}

// Downloads the figures that are missing on the device and removes ones that are no longer in the index.
// Safe to call often: one run at a time, and a failure only means the images come next time.
export function syncFigures(token: string, index: FigureRef[]): Promise<void> {
  if (syncing) return syncing;
  syncing = (async () => {
    try {
      const wanted = new Set(index.map(keyOf));
      const have = new Set(((await keys()) as IDBValidKey[]).map(String).filter((k) => k.startsWith(PREFIX)));
      for (const k of have) if (!wanted.has(k)) await del(k);
      const missing = index.filter((f) => !have.has(keyOf(f)));
      for (let i = 0; i < missing.length; i += BATCH) {
        const res = await fetchFigures(token, missing.slice(i, i + BATCH).map((f) => f.page));
        for (const f of res.figures) {
          // only an image that matches the index is kept (a newer upload waits for the next bundle)
          if (wanted.has(keyOf(f)) && /^image\/(webp|png|jpeg)$/.test(f.mime)) await set(keyOf(f), `data:${f.mime};base64,${f.data}`);
        }
        listeners.forEach((fn) => fn());
      }
    } catch {
      /* weak signal or storage refused: the step shows the page number until the next try */
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}
