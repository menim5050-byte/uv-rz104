import type { ContentBundle } from '../types/content';
import { TOPICS } from './topics';

// Book first (Meni, 1.12.2026): a question is first matched against what is already on the phone –
// event codes, fault cards, procedure cards and how-to topics. Works without network and without Gemini.

export type LocalHit = {
  kind: 'code' | 'fault' | 'procedure' | 'topic';
  title: string;
  sub?: string;
  path: string; // hash route to open
  needsNetwork: boolean; // topics are answered through the chat
  score: number;
};

const STOP = new Set([
  'איך', 'מה', 'את', 'של', 'על', 'עם', 'זה', 'זו', 'זאת', 'יש', 'אין', 'לא', 'אם', 'או', 'גם', 'כל', 'כדי', 'צריך', 'צריכים',
  'לעשות', 'עושים', 'עושה', 'מתי', 'למה', 'האם', 'אני', 'הוא', 'היא', 'הם', 'אל', 'לי', 'כי', 'רק', 'עוד', 'שוב', 'אחרי', 'לפני',
  'the', 'a', 'an', 'of', 'to', 'and', 'how', 'what', 'is', 'in', 'on', 'for',
]);
// Hebrew prefix letters (ו ה ב ל מ ש כ): "המנורה" also searches "מנורה"
const PREFIX = /^[והבלמשכ]/;
// Common verb forms a technician types, mapped to the noun stem used in card titles ("מחליפים" → "החלפ" finds "החלפת").
const STEMS: Record<string, string> = {
  מחליפים: 'החלפ', מחליף: 'החלפ', להחליף: 'החלפ', החלפה: 'החלפ',
  מכיילים: 'כיול', מכייל: 'כיול', לכייל: 'כיול',
  מנקים: 'ניקוי', מנקה: 'ניקוי', לנקות: 'ניקוי',
  בודקים: 'בדיק', בודק: 'בדיק', לבדוק: 'בדיק',
  מכבים: 'כיבוי', לכבות: 'כיבוי', מפעילים: 'הפעל', להפעיל: 'הפעל',
  מגדירים: 'הגדר', להגדיר: 'הגדר', מכווננים: 'כוונון', לכוונן: 'כוונון',
  נדלקת: 'הצת', נדלק: 'הצת', נדלקות: 'הצת', דולקת: 'הצת',
  מגבים: 'גיבוי', לגבות: 'גיבוי', דוגמים: 'דיגום', לדגום: 'דיגום', דגימה: 'דיגום',
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[׳'"״]/g, '')
    .replace(/[^\p{L}\p{N}\s.-]/gu, ' ');

function queryGroups(q: string): string[][] {
  return norm(q)
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP.has(t))
    .map((t) => {
      const v = new Set([t]);
      if (t.length > 3 && PREFIX.test(t)) v.add(t.slice(1));
      for (const w of [...v]) {
        if (STEMS[w]) v.add(STEMS[w]);
        // construct state: "מנורה" also matches "מנורת", and the other way round
        if (w.length > 3 && /[הת]$/.test(w)) v.add(w.slice(0, -1));
      }
      return [...v];
    });
}

// title words count double; a hit needs at least one word in the title, or two in the body
function score(groups: string[][], title: string, body: string): number {
  let inTitle = 0;
  let inBody = 0;
  for (const g of groups) {
    if (g.some((v) => title.includes(v))) inTitle++;
    else if (body && g.some((v) => body.includes(v))) inBody++;
  }
  if (inTitle === 0 && inBody < 2) return 0;
  return inTitle * 2 + inBody;
}

export function searchLocal(q: string, bundle: Pick<ContentBundle, 'eventCodes' | 'faultTrees' | 'procedures'>): LocalHit[] {
  const groups = queryGroups(q);
  if (groups.length === 0) return [];
  const hits: LocalHit[] = [];

  for (const ec of bundle.eventCodes) {
    const s = score(groups, norm(`${ec.nameHe} ${ec.eventLogText} ${ec.code}`), norm(ec.meaningHe));
    if (s) hits.push({ kind: 'code', title: ec.nameHe, sub: `קוד ${ec.code} · ${ec.eventLogText}`, path: `fault/event:${ec.code}`, needsNetwork: false, score: s });
  }
  // trees linked to a code are already reached through the code
  for (const t of bundle.faultTrees.filter((t) => !t.key.startsWith('event:'))) {
    const s = score(groups, norm(t.titleHe), norm(t.meaningHe));
    if (s) hits.push({ kind: 'fault', title: t.titleHe, path: `fault/${t.key}`, needsNetwork: false, score: s });
  }
  for (const p of bundle.procedures) {
    const body = norm(p.steps.map((st) => st.instructionHe).join(' ')).slice(0, 6000);
    const s = score(groups, norm(p.titleHe), body);
    if (s) hits.push({ kind: 'procedure', title: p.titleHe, sub: `${p.steps.length} שלבים`, path: `proc/${p.key}`, needsNetwork: false, score: s });
  }
  for (const t of TOPICS.filter((t) => !t.card || !bundle.procedures.some((p) => p.key === t.card))) {
    const s = score(groups, norm(`${t.title} ${t.ltr ?? ''}`), '');
    if (s) hits.push({ kind: 'topic', title: t.title, sub: 'תשובה מהספר דרך הצ׳אט', path: `ask/${encodeURIComponent(t.q)}?chat`, needsNetwork: true, score: s });
  }

  // best match first; on a tie, a card that works offline comes before a chat topic
  return hits.sort((a, b) => b.score - a.score || Number(a.needsNetwork) - Number(b.needsNetwork)).slice(0, 6);
}
