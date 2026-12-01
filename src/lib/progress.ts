import { readLocal, writeLocal } from './storage';

// Where the technician stopped in a card, saved on the device so a reload, a sleeping phone or the camera
// does not lose it. Safety gates are not saved: on resume the gate of the current step is asked again.
export type Progress = { step: number; path?: string[]; stepId?: string; at: number };

const KEY = (id: string) => `uv.progress.${id}`;
const MAX_AGE_MS = 3 * 864e5; // older progress is ignored

export function loadProgress(id: string): Progress | null {
  try {
    const raw = readLocal(KEY(id));
    if (!raw) return null;
    const p = JSON.parse(raw) as Progress;
    if (typeof p.step !== 'number' || Date.now() - p.at > MAX_AGE_MS) return null;
    return p;
  } catch {
    return null;
  }
}

export function saveProgress(id: string, p: Omit<Progress, 'at'>): void {
  writeLocal(KEY(id), JSON.stringify({ ...p, at: Date.now() }));
}

export function clearProgress(id: string): void {
  writeLocal(KEY(id), null);
}
