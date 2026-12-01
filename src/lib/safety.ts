import type { SafetyGate } from '../types/content';

export type Gate = Exclude<SafetyGate, 'none'>;
const KNOWN: Gate[] = ['electrical_isolation', 'pressure_release', 'hot_lamp', 'uv_exposure'];

// Site rule set by Meni (1.12.2026): before any physical work on the unit – a general power disconnect.
// So any step that needs a safety gate asks for electrical isolation first, then its own gates.
export function gatesFor(...gates: (SafetyGate | string | undefined)[]): Gate[] {
  const list = gates.filter((g): g is Gate => KNOWN.includes(g as Gate));
  if (list.length === 0) return [];
  return ['electrical_isolation', ...Array.from(new Set(list.filter((g) => g !== 'electrical_isolation')))];
}

// A procedure step can ask for its own gate with {gate:<name>} in its text; the gate opens before that step.
const GATE_TOKEN = /\{gate:([a-z_]+)\}/g;

export function stepGates(text: string): Gate[] {
  return gatesFor(...Array.from(text.matchAll(GATE_TOKEN), (m) => m[1]));
}

export function stripGateTokens(text: string): string {
  return text.replace(GATE_TOKEN, '').replace(/\s{2,}/g, ' ').trim();
}
