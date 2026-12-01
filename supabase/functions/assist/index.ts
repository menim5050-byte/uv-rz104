// assist: the app's AI features, all behind the team-code token.
//   status        – is the Gemini key set, is the manual searchable
//   set_key       – Meni enters the Gemini key from the app (needs the manager code); stored server-side only
//   ask           – answers ONLY from retrieved manual excerpts, with page citations and the safety rules
//   read_screen   – reads a photo of the controller screen (code and values), for the technician to confirm
//   transcribe    – speech to text, when the phone cannot recognise Hebrew speech by itself
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { serviceClient, teamToken } from '../_shared/auth.ts';
import { embed, embedMissing, GeminiError, generateJson, geminiKey } from '../_shared/gemini.ts';
import { corsHeaders, json, requireEnv } from '../_shared/http.ts';
import { safeEqualText } from '../_shared/token.ts';

type Row = Record<string, unknown>;
const ROLES = ['operator', 'authorized', 'electrician', 'atlantium'];
const GATES = ['electrical_isolation', 'pressure_release', 'hot_lamp', 'uv_exposure'];
// a deviation in these categories may mean water passed without enough UV dose
const DEVIATION_CATEGORIES = ['dose', 'uvt', 'flow', 'lamp'];
// Hebrew verbs of physical work on the unit (pull out, remove, dismantle, clean, wipe, drain, open a cover or cabinet,
// replace a part, loosen a nut, screw). A step with one of them gets the power-disconnect gate.
// The verb must start a word (optionally after ו), so "מנקה" (the cleaner) or "נפרק" inside other words do not match.
const PHYSICAL_WORK =
  /(?:^|[\s,.:;()"'־-])ו?(?:שלוף|שליפת|הוצא |הוצאת|פרק|פירוק|נקה|ניקוי|נגב|ניגוב|נקז|ניקוז|פתח את (?:ה)?(?:ארון|מכסה|מכסי|דלת|תיבת|יחידה)|החלף את (?:ה)?(?:מנורה|חיישן|שרוול|נתיך|כרטיס|מאוורר)|שחרר את (?:ה)?(?:אום|בורג|מחבר)|הברג)/;

function dailyLimit(): number {
  const n = Number(Deno.env.get('DAILY_QUESTION_LIMIT') ?? '30');
  return Number.isFinite(n) && n > 0 ? n : 30;
}

async function countUse(db: SupabaseClient, deviceId: string): Promise<number> {
  const { data, error } = await db.rpc('bump_usage', { p_device: deviceId, p_limit: dailyLimit() });
  if (error) throw error;
  return data as number;
}

function background(p: Promise<unknown>) {
  const rt = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;
  if (rt) rt.waitUntil(p.catch((e) => console.error('background', e)));
}

// Background embedding of the manual: one job at a time. After Google's rate limit (429) it waits a minute,
// so a background job never keeps the limit used up and blocks the technician's questions.
// The lock is a row in job_locks, taken in one SQL statement (try_job_lock), because each request may run
// in a different function instance.
const EMBED_LOCK = 'embed';
const EMBED_LEASE_S = 180; // longest expected job (150 chunks, 2 at a time); a job that was cut off frees the lock after this
const QUOTA_PAUSE_S = 60;

async function setEmbedLock(db: SupabaseClient, seconds: number) {
  const { error } = await db.rpc('set_job_lock', { p_name: EMBED_LOCK, p_seconds: seconds });
  if (error) console.error('embed lock not saved', error.message);
}

function backgroundEmbed(db: SupabaseClient, key: string, limit: number) {
  background(
    (async () => {
      const { data: got, error } = await db.rpc('try_job_lock', { p_name: EMBED_LOCK, p_seconds: EMBED_LEASE_S });
      if (error) throw error;
      if (!got) return; // a job is running, or Google asked to wait
      try {
        await embedMissing(db, key, limit);
        await setEmbedLock(db, 0);
      } catch (e) {
        if (e instanceof GeminiError && e.problem === 'quota') {
          await setEmbedLock(db, QUOTA_PAUSE_S);
          console.error('embed paused 60s: Google rate limit');
          return;
        }
        await setEmbedLock(db, 0);
        throw e;
      }
    })(),
  );
}

const pagesOf = (c: Row) => (c.page_start === c.page_end ? `${c.page_start}` : `${c.page_start}-${c.page_end}`);

// ---------------------------------------------------------------- ask
const ASK_SCHEMA = {
  type: 'OBJECT',
  properties: {
    status: { type: 'STRING', enum: ['answered', 'not_found'] },
    nowHe: { type: 'STRING', description: 'One short Hebrew line: what to do now.' },
    steps: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          textHe: { type: 'STRING' },
          role: { type: 'STRING', enum: ROLES },
          cite: { type: 'STRING', description: 'Excerpt id, e.g. C3' },
        },
        required: ['textHe', 'role', 'cite'],
      },
    },
    doneWhenHe: { type: 'STRING', description: 'How the technician knows it is done / back to normal.' },
    missingHe: { type: 'STRING', description: 'When not_found: what is missing, in Hebrew.' },
    safetyGates: { type: 'ARRAY', items: { type: 'STRING', enum: GATES } },
    sampleFirst: { type: 'BOOLEAN' },
    citesNow: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['status', 'nowHe', 'steps', 'safetyGates', 'sampleFirst'],
};

function askSystem(siteValues: string, unitLine: string, codeLine: string): string {
  return `You are the field assistant for ONE Atlantium RZ104 UV water-treatment unit. ${unitLine}
You answer a field technician in simple, short Hebrew. The technician may not know the system well.

Hard rules:
1. Use ONLY the numbered excerpts [C1]..[Cn] given in the message. No outside knowledge. Never guess values, part numbers, settings or procedures.
   If the excerpts do not answer the question, return status "not_found", steps [], and explain in missingHe (Hebrew) what is missing.
2. Every step cites exactly one excerpt id in "cite". citesNow lists the excerpt ids that support nowHe.
3. Keep controller screen texts, button names, menu names, event texts, codes and units in English exactly as written in the excerpts.
4. NEVER suggest changing a threshold, set point, dose limit, flow limit, UVT limit, temperature limit, model, lamp count or polarity, and never suggest resetting lamp hours, to clear an alarm.
   If the manual's solution is a setting, write it as a CHECK: "בדוק שהערך תואם לערך המאושר באתר" and name the site value. If that site value is "לא נקבע", say it must be checked with the person in charge (מני).
5. "Ready", "On" or a lit lamp is NOT proof of disinfection. "Screen Off" and Tech Monitor "Lamp Off" are NOT electrical isolation.
6. If any step involves opening the unit or cabinets, electrical parts, the lamp, the quartz sleeve, sensors, or draining, list the needed safetyGates
   (electrical_isolation, pressure_release, hot_lamp, uv_exposure). Otherwise safetyGates is [].
   Site rule: before ANY physical work on the unit a general power disconnect is required, so such an answer always includes electrical_isolation.
7. If the situation may have let water pass with too little UV dose (dose / UVT / flow above limit / lamp failure while water flowed), set sampleFirst=true:
   the first action is a water sample for lab testing according to the site procedure.
8. role per step: operator = reading screens, acknowledging, simple checks; authorized = trained technician work on the unit (lamp, sleeve, sensors, CIP);
   electrician = electrical work in cabinets / power; atlantium = work the manual reserves for Atlantium service.
9. Prefer manufacturer excerpts (PE12A000E). Excerpts from the Hebrew guide are a summary; if they conflict, follow the manufacturer and say so.
10. Do not invent site values. Approved site values for this unit: ${siteValues}
${codeLine}`;
}

async function ask(req: Request, db: SupabaseClient, key: string, body: Row) {
  const question = String(body.question ?? '').trim().slice(0, 600);
  const deviceId = String(body.deviceId ?? '');
  const inputType = ['text', 'voice', 'photo'].includes(String(body.inputType)) ? String(body.inputType) : 'text';
  if (question.length < 2 || !deviceId) return json(req, { error: 'bad_request' }, 400);

  const used = await countUse(db, deviceId);
  if (used === -1) {
    await db.from('chat_log').insert({ device_id: deviceId, question, input_type: inputType, status: 'limit_reached' });
    return json(req, { status: 'limit_reached', sources: [] });
  }

  // code mentioned in the question, or passed by the fault card
  const m = question.match(/(?:קוד|code|event|אירוע|תקלה)\s*(?:מס(?:פר|')?\s*)?#?\s*(\d{1,3})\b/i);
  const code = Number.isInteger(body.code) ? (body.code as number) : m ? Number(m[1]) : null;

  const qVec = await embed(key, question, 'RETRIEVAL_QUERY');
  const [matches, codeChunks, codeRow, sv, unit] = await Promise.all([
    db.rpc('match_doc_chunks', { query_embedding: JSON.stringify(qVec), match_count: 8 }),
    code !== null
      ? db.from('doc_chunks').select('id, source_document_id, section, title, page_start, page_end, text, source_type, verification_status, has_contradiction, contradiction_note').contains('codes', [code]).limit(4)
      : Promise.resolve({ data: [], error: null }),
    code !== null ? db.from('event_codes').select('code, event_log_text, name_he, meaning_he, category').eq('code', code).maybeSingle() : Promise.resolve({ data: null, error: null }),
    db.from('site_values').select('key, value, unit, status'),
    db.from('unit_profile').select('model, lamp_count, ballast_version, has_ultrasonic_cleaner').eq('id', 1).maybeSingle(),
  ]);
  if (matches.error) throw matches.error;

  const chunks: Row[] = [];
  for (const c of [...((codeChunks.data ?? []) as Row[]), ...((matches.data ?? []) as Row[])]) {
    if (!chunks.some((x) => x.id === c.id)) chunks.push(c);
  }
  const relevant = chunks.filter((c) => c.similarity === undefined || (c.similarity as number) > 0.45).slice(0, 10);

  const siteValues = ((sv.data ?? []) as Row[])
    .map((s) => `${s.key} = ${s.status === 'not_set' || s.value === null ? 'לא נקבע' : `${s.value} ${s.unit}`}`)
    .join('; ');
  const u = (unit.data ?? {}) as Row;
  const unitLine = `Model ${u.model ?? 'RZ104'} with ${u.lamp_count ?? 2} lamps. Ultrasonic cleaner installed: ${u.has_ultrasonic_cleaner === null || u.has_ultrasonic_cleaner === undefined ? 'unknown' : u.has_ultrasonic_cleaner ? 'yes' : 'no'}.`;
  const cr = codeRow.data as Row | null;
  const codeLine = cr ? `The question is about event code ${cr.code} "${cr.event_log_text}" (${cr.name_he}): ${cr.meaning_he}` : '';

  const codeDeviation = cr !== null && DEVIATION_CATEGORIES.includes(String(cr.category));

  if (relevant.length === 0) {
    const out = { status: 'not_found', missingHe: 'לא נמצא קטע מתאים בספר היצרן לשאלה הזו.', sampleFirst: codeDeviation, sources: [] };
    await db.from('chat_log').insert({ device_id: deviceId, question, input_type: inputType, status: 'not_found', answer: out });
    return json(req, { ...out, remaining: dailyLimit() - used });
  }

  const label = (i: number) => `C${i + 1}`;
  const excerpts = relevant
    .map((c, i) => `[${label(i)}] ${c.source_document_id === 'pe12a000e' ? 'PE12A000E' : 'Hebrew guide'} p.${pagesOf(c)}${c.section ? ` · ${c.section}` : ''}\n${c.text}`)
    .join('\n\n---\n\n');

  type Out = {
    status: 'answered' | 'not_found';
    nowHe: string;
    steps: { textHe: string; role: string; cite: string }[];
    doneWhenHe?: string;
    missingHe?: string;
    safetyGates: string[];
    sampleFirst: boolean;
    citesNow?: string[];
  };
  const byLabel = new Map(relevant.map((c, i) => [label(i), c]));
  const sourceOf = (c: Row) => ({
    documentId: c.source_document_id as string,
    pages: pagesOf(c),
    section: (c.section as string | null) ?? undefined,
    sourceType: c.source_type as string,
    verification: c.verification_status as string,
    ...(c.contradiction_note ? { contradictionNote: c.contradiction_note as string } : {}),
  });

  let gen: { model: string; data: Out };
  try {
    gen = await generateJson<Out>(
      key,
      askSystem(siteValues, unitLine, codeLine),
      [{ text: `Question from the technician (Hebrew): ${question}\n\nExcerpts:\n\n${excerpts}` }],
      ASK_SCHEMA,
    );
  } catch (e) {
    // Gemini cannot write an answer right now (busy or out of quota), but the manual was found:
    // return the matching manual excerpts with their pages instead of an error (book first, Meni 1.12.2026).
    if (e instanceof GeminiError && (e.problem === 'service' || e.problem === 'quota')) {
      console.error('assist gemini ask -> manual excerpts', e.problem, e.status, e.apiStatus);
      const found = relevant.slice(0, 4);
      await db.from('chat_log').insert({
        device_id: deviceId,
        question,
        input_type: inputType,
        status: 'unverified',
        answer: { kind: 'excerpts', problem: e.problem },
        chunk_ids: found.map((c) => c.id as string),
      });
      return json(req, {
        status: 'excerpts',
        problem: e.problem,
        sampleFirst: codeDeviation,
        excerpts: found.map((c) => ({ ...sourceOf(c), text: String(c.text ?? '').slice(0, 1500) })),
        remaining: dailyLimit() - used,
      });
    }
    throw e;
  }
  const { data: out, model } = gen;

  const steps = (out.steps ?? [])
    .filter((s) => byLabel.has(String(s.cite).replace(/[[\]]/g, '')) && s.textHe?.trim())
    .map((s) => ({
      textHe: s.textHe.trim(),
      role: ROLES.includes(s.role) ? s.role : 'authorized',
      source: sourceOf(byLabel.get(String(s.cite).replace(/[[\]]/g, '')) as Row),
    }));
  const cited = new Set<string>([
    ...(out.steps ?? []).map((s) => String(s.cite).replace(/[[\]]/g, '')),
    ...(out.citesNow ?? []).map((c) => String(c).replace(/[[\]]/g, '')),
  ]);
  const sources = [...cited].filter((l) => byLabel.has(l)).map((l) => sourceOf(byLabel.get(l) as Row));

  const answered = out.status === 'answered' && sources.length > 0;
  const sampleFirst = Boolean(out.sampleFirst) || codeDeviation;

  // Site rule (Meni, 1.12.2026): before any physical work on the unit – a general power disconnect.
  // The model's gates are not trusted alone: a physical action in any step also adds electrical isolation.
  let gates = (out.safetyGates ?? []).filter((g) => GATES.includes(g));
  if (gates.length > 0 || steps.some((st) => PHYSICAL_WORK.test(st.textHe))) {
    gates = ['electrical_isolation', ...gates.filter((g) => g !== 'electrical_isolation')];
  }
  // the "what to do now" line is shown only when it cites a real excerpt
  const nowCited = (out.citesNow ?? []).some((c) => byLabel.has(String(c).replace(/[[\]]/g, '')));
  const result = answered
    ? {
        status: 'answered',
        nowHe: nowCited ? out.nowHe : undefined,
        steps,
        doneWhenHe: out.doneWhenHe || undefined,
        safetyGates: gates,
        sampleFirst,
        sources,
      }
    : {
        status: 'not_found',
        missingHe: out.missingHe || 'הספר לא עונה על השאלה הזו בצורה ברורה.',
        sampleFirst,
        sources: [],
      };

  const { data: logRow } = await db
    .from('chat_log')
    .insert({
      device_id: deviceId,
      question,
      input_type: inputType,
      status: result.status,
      answer: { ...result, model },
      chunk_ids: relevant.map((c) => c.id as string),
    })
    .select('id')
    .single();

  return json(req, { ...result, chatLogId: logRow?.id, remaining: dailyLimit() - used });
}

// ---------------------------------------------------------------- read_screen
const SCREEN_SCHEMA = {
  type: 'OBJECT',
  properties: {
    isControllerScreen: { type: 'BOOLEAN' },
    screen: { type: 'STRING', enum: ['main', 'event_log', 'monitor', 'other'] },
    code: { type: 'INTEGER', nullable: true },
    messageText: { type: 'STRING', nullable: true },
    dose: { type: 'NUMBER', nullable: true },
    uvt: { type: 'NUMBER', nullable: true },
    flow: { type: 'NUMBER', nullable: true },
    power: { type: 'NUMBER', nullable: true },
    temp: { type: 'NUMBER', nullable: true },
    ready: { type: 'BOOLEAN', nullable: true },
    confidence: { type: 'STRING', enum: ['high', 'low'] },
    noteHe: { type: 'STRING', nullable: true },
  },
  required: ['isControllerScreen', 'screen', 'confidence'],
};

async function readScreen(req: Request, db: SupabaseClient, key: string, body: Row) {
  const deviceId = String(body.deviceId ?? '');
  const image = String(body.imageBase64 ?? '');
  const mimeType = ['image/jpeg', 'image/png', 'image/webp'].includes(String(body.mimeType)) ? String(body.mimeType) : 'image/jpeg';
  if (!deviceId || image.length < 100) return json(req, { error: 'bad_request' }, 400);
  if (image.length > 2_500_000) return json(req, { error: 'too_large' }, 413);

  const used = await countUse(db, deviceId);
  if (used === -1) return json(req, { status: 'limit_reached' });

  const { data: codes } = await db.from('event_codes').select('code, event_log_text, popup_title');
  const list = ((codes ?? []) as Row[]).map((c) => `${c.code}: ${c.event_log_text}${c.popup_title ? ` / ${c.popup_title}` : ''}`).join('\n');

  const system = `You read a photo of the touch-screen controller (HMI) of an Atlantium RZ104 UV unit.
Return only what is clearly visible. Never guess a number: if a value is unreadable, return null and confidence "low".
Known event codes and their texts (match a visible message to its code only if the text clearly matches):
${list}
Values: dose in mJ/cm², UVT in %, flow as shown, power in %, temperature in °C, ready = whether the screen shows the system Ready.
If the photo is not a controller screen, set isControllerScreen=false. noteHe: one short Hebrew note for the technician (optional).`;

  type Reading = Record<string, unknown> & { code?: number | null; confidence: string; isControllerScreen: boolean };
  const { data } = await generateJson<Reading>(key, system, [
    { inlineData: { mimeType, data: image } },
    { text: 'Read this controller screen.' },
  ], SCREEN_SCHEMA, 0);

  const known = ((codes ?? []) as Row[]).some((c) => c.code === data.code);
  const reading = { ...data, code: known ? data.code : null, unknownCode: !known && data.code != null ? data.code : undefined };
  await db.from('chat_log').insert({ device_id: deviceId, question: '[צילום מסך הבקר]', input_type: 'photo', status: 'answered', answer: reading });
  return json(req, { status: 'ok', reading, remaining: dailyLimit() - used });
}

// ---------------------------------------------------------------- transcribe
async function transcribe(req: Request, key: string, body: Row) {
  const audio = String(body.audioBase64 ?? '');
  const mimeType = String(body.mimeType ?? 'audio/webm').split(';')[0];
  if (audio.length < 100) return json(req, { error: 'bad_request' }, 400);
  if (audio.length > 3_000_000) return json(req, { error: 'too_large' }, 413);
  const { data } = await generateJson<{ text: string }>(
    key,
    'Transcribe the spoken Hebrew question exactly as said. Keep English technical words (screen texts, codes, units) in English. Return JSON {"text": "..."}.',
    [{ inlineData: { mimeType, data: audio } }, { text: 'Transcribe.' }],
    { type: 'OBJECT', properties: { text: { type: 'STRING' } }, required: ['text'] },
    0,
  );
  return json(req, { status: 'ok', text: (data.text ?? '').trim() });
}

// ---------------------------------------------------------------- status / set_key
async function status(req: Request, db: SupabaseClient) {
  const k = await geminiKey(db);
  const total = await db.from('doc_chunks').select('id', { count: 'exact', head: true });
  const missing = await db.from('doc_chunks').select('id', { count: 'exact', head: true }).is('embedding', null);
  if (k && (missing.count ?? 0) > 0) backgroundEmbed(db, k.key, 150);
  return json(req, {
    geminiKey: k ? 'set' : 'missing',
    keySource: k?.source,
    keyHint: k ? `…${k.key.slice(-4)}` : undefined,
    adminCodeSet: Boolean(Deno.env.get('ADMIN_CODE')),
    chunks: total.count ?? 0,
    searchable: (total.count ?? 0) - (missing.count ?? 0),
    dailyLimit: dailyLimit(),
  });
}

// Gemini keys: AI Studio now issues authorization keys ("AQ." + token, may contain dots);
// older standard keys started with "AIza". No prefix is required: Google itself decides below.
const KEY_FORMAT = /^[A-Za-z0-9._~+/=-]{20,2048}$/;
const ADMIN_ATTEMPTS = 'admin:set_key';

async function setKey(req: Request, db: SupabaseClient, body: Row) {
  const code = String(body.code ?? '').trim();
  const newKey = String(body.key ?? '').replace(/\s+/g, '').replace(/^["']+|["']+$/g, '');
  const name = String(body.name ?? '').slice(0, 80);
  // Only Meni changes the key: ADMIN_CODE (a server secret). Until it is set, the team code still works.
  // 5 wrong codes within 10 minutes lock key changes for everyone for 10 minutes.
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count: wrong } = await db
    .from('access_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('device_id', ADMIN_ATTEMPTS)
    .eq('ok', false)
    .gte('attempted_at', since);
  if ((wrong ?? 0) >= 5) return json(req, { ok: false, reason: 'locked' });
  const adminCode = Deno.env.get('ADMIN_CODE') || requireEnv('ACCESS_CODE');
  if (!safeEqualText(code, adminCode)) {
    await db.from('access_attempts').insert({ device_id: ADMIN_ATTEMPTS, ok: false });
    return json(req, { ok: false, reason: 'wrong_code' });
  }
  if (!KEY_FORMAT.test(newKey)) return json(req, { ok: false, reason: 'bad_format' });

  // real check against Google: the same embedding call the manual search needs
  let warning: 'quota' | undefined;
  try {
    await embed(newKey, 'בדיקת מפתח', 'RETRIEVAL_QUERY');
  } catch (e) {
    const problem = e instanceof GeminiError ? e.problem : 'service';
    // log the kind of failure only, never the key
    console.error('set_key check failed', problem, e instanceof GeminiError ? `${e.status} ${e.apiStatus} ${e.reason}` : '');
    if (problem === 'quota') warning = 'quota'; // the key authenticated; only its quota is used up
    else return json(req, { ok: false, reason: problem === 'request' ? 'service' : problem });
  }

  const { error } = await db.from('app_settings').upsert({ key: 'gemini_api_key', value: newKey, updated_by: name, updated_at: new Date().toISOString() });
  if (error) throw error;
  if (!warning) backgroundEmbed(db, newKey, 150);
  return json(req, { ok: true, keyHint: `…${newKey.slice(-4)}`, warning });
}

// ---------------------------------------------------------------- entry
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, { error: 'method' }, 405);

  try {
    if (!(await teamToken(req))) return json(req, { error: 'unauthorized' }, 401);
    const body = (await req.json().catch(() => ({}))) as Row;
    const db = serviceClient();

    if (body.action === 'status') return await status(req, db);
    if (body.action === 'set_key') return await setKey(req, db, body);

    const k = await geminiKey(db);
    if (!k) return json(req, { status: 'no_key' });
    try {
      if (body.action === 'ask') return await ask(req, db, k.key, body);
      if (body.action === 'read_screen') return await readScreen(req, db, k.key, body);
      if (body.action === 'transcribe') return await transcribe(req, k.key, body);
    } catch (e) {
      if (e instanceof GeminiError && e.problem !== 'request') {
        console.error('assist gemini', body.action, e.problem, e.status, e.apiStatus, e.reason);
        // key_invalid | key_permission | quota | service
        return json(req, { status: e.problem });
      }
      throw e;
    }
    return json(req, { error: 'bad_request' }, 400);
  } catch (err) {
    console.error('assist', err instanceof GeminiError ? `${err.problem} ${err.status} ${err.message}` : err);
    return json(req, { error: 'server' }, 500);
  }
});
