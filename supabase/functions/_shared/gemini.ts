// Gemini REST helpers (no SDK). The API key comes from the GEMINI_API_KEY secret, or from
// app_settings when Meni entered it inside the app. It never reaches the browser.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

const API = 'https://generativelanguage.googleapis.com/v1beta';
// gemini-embedding-2 is the current stable embedding model. Older models were reported to reject the new
// "AQ." auth keys (401 ACCESS_TOKEN_TYPE_UNSUPPORTED), so the newest model is used; gemini-embedding-001 only
// if the newer one does not exist (404). Documents and questions always go through the same choice.
export const EMBED_MODEL = 'gemini-embedding-2';
const EMBED_FALLBACK = 'gemini-embedding-001';
export const EMBED_DIM = 768;
// Stable Flash models, newest first; the last one is a lighter model kept as a backup when the others are busy
// (approved by Meni, 1.12.2026). 404, 5xx and 429 move to the next one. (2.x models are retired.)
const GEN_MODELS = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];
let workingModel: string | null = null;

// What went wrong with a Gemini call, in terms the app can explain:
//   key_invalid    – Google does not accept the key (wrong, deleted, or not a Gemini key)
//   key_permission – the key is real but may not call the Gemini API (API disabled, key restricted, blocked, region)
//   quota          – the key works but its quota / rate limit is used up
//   service        – Google's service failed or did not answer
//   request        – our request was wrong (should not happen; logged)
export type GeminiProblem = 'key_invalid' | 'key_permission' | 'quota' | 'service' | 'request';

export class GeminiError extends Error {
  constructor(message: string, public status: number, public apiStatus = '', public reason = '') {
    super(message);
  }
  get problem(): GeminiProblem {
    if (this.status === 429 || this.apiStatus === 'RESOURCE_EXHAUSTED') return 'quota';
    if (this.status >= 500 || this.status === 0) return 'service';
    if (this.reason === 'API_KEY_INVALID' || this.status === 401 || this.apiStatus === 'UNAUTHENTICATED') return 'key_invalid';
    if (this.status === 403 || this.apiStatus === 'PERMISSION_DENIED' || this.apiStatus === 'FAILED_PRECONDITION') return 'key_permission';
    return 'request';
  }
  get keyProblem(): boolean {
    return this.problem === 'key_invalid' || this.problem === 'key_permission';
  }
}

export async function geminiKey(db: SupabaseClient): Promise<{ key: string; source: 'env' | 'app' } | null> {
  const env = Deno.env.get('GEMINI_API_KEY');
  if (env) return { key: env, source: 'env' };
  const { data } = await db.from('app_settings').select('value').eq('key', 'gemini_api_key').maybeSingle();
  return data?.value ? { key: data.value as string, source: 'app' } : null;
}

async function post(path: string, key: string, body: unknown): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(`${API}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
    });
  } catch {
    throw new GeminiError('network error reaching Gemini', 0);
  }
  const text = await res.text();
  if (!res.ok) {
    let apiStatus = '';
    let reason = '';
    let message = text;
    try {
      const e = (JSON.parse(text) as { error?: { status?: string; message?: string; details?: { reason?: string }[] } }).error;
      apiStatus = e?.status ?? '';
      reason = e?.details?.find((d) => d.reason)?.reason ?? '';
      message = e?.message ?? text;
    } catch {
      // not JSON: keep the raw text
    }
    // never let the key reach a log line
    message = message.split(key).join('[key]').slice(0, 300);
    throw new GeminiError(message, res.status, apiStatus, reason);
  }
  return JSON.parse(text);
}

async function embedShapes(key: string, model: string, shapes: Record<string, unknown>[]): Promise<number[]> {
  let last: unknown = null;
  for (const body of shapes) {
    try {
      const r = await post(`models/${model}:embedContent`, key, body);
      const values = (r.embedding as { values?: number[] } | undefined)?.values;
      if (!Array.isArray(values) || values.length !== EMBED_DIM) throw new GeminiError('bad embedding size', 502);
      return values;
    } catch (e) {
      last = e;
      // only a rejected request shape tries the next shape; key, quota, service and 404 errors go up
      if (!(e instanceof GeminiError && e.problem === 'request' && e.status !== 404)) throw e;
    }
  }
  throw last;
}

export async function embed(
  key: string,
  text: string,
  taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY',
  title?: string,
): Promise<number[]> {
  const t = text.slice(0, 8000);
  // gemini-embedding-2 takes the task inside the text (documented prefixes)
  const prefixed = taskType === 'RETRIEVAL_QUERY' ? `task: question answering | query: ${t}` : `title: ${title || 'none'} | text: ${t}`;
  try {
    return await embedShapes(key, EMBED_MODEL, [
      { model: `models/${EMBED_MODEL}`, content: { parts: [{ text: prefixed }] }, output_dimensionality: EMBED_DIM },
      { content: { parts: [{ text: prefixed }] }, embedContentConfig: { outputDimensionality: EMBED_DIM } },
    ]);
  } catch (e) {
    if (!(e instanceof GeminiError && e.status === 404)) throw e;
  }
  const cfg = { taskType, outputDimensionality: EMBED_DIM, ...(title && taskType === 'RETRIEVAL_DOCUMENT' ? { title } : {}) };
  const content = { parts: [{ text: t }] };
  return embedShapes(key, EMBED_FALLBACK, [
    { content, embedContentConfig: cfg },
    { model: `models/${EMBED_FALLBACK}`, content, ...cfg },
  ]);
}

type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

export async function generateJson<T>(
  key: string,
  system: string,
  parts: Part[],
  schema: Record<string, unknown>,
  temperature = 0.2,
): Promise<{ model: string; data: T }> {
  const models = workingModel ? [workingModel, ...GEN_MODELS.filter((m) => m !== workingModel)] : GEN_MODELS;
  let last: unknown = null;
  for (const model of models) {
    try {
      const r = await post(`models/${model}:generateContent`, key, {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts }],
        generationConfig: { temperature, responseMimeType: 'application/json', responseSchema: schema },
      });
      const cand = (r.candidates as { content?: { parts?: { text?: string; thought?: boolean }[] } }[] | undefined)?.[0];
      const text = (cand?.content?.parts ?? [])
        .filter((p) => !p.thought)
        .map((p) => p.text ?? '')
        .join('')
        .replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '');
      if (!text) throw new GeminiError('empty answer', 502);
      workingModel = model;
      return { model, data: JSON.parse(text) as T };
    } catch (e) {
      last = e;
      // the next model is tried when this one is missing (404), cannot be served right now (5xx / no answer)
      // or has used up its own quota (429): Gemini limits are per model. A key problem stops at once.
      const tryNext =
        e instanceof GeminiError &&
        (e.status === 404 || e.problem === 'service' || e.problem === 'quota' || (e.problem === 'request' && /model/i.test(e.message)));
      console.error('gemini generate failed', model, e instanceof GeminiError ? `${e.status} ${e.apiStatus} ${e.message.slice(0, 160)}` : String(e));
      if (workingModel === model) workingModel = null;
      if (!tryNext) throw e;
    }
  }
  throw last;
}

// Embeds chunks that have no embedding yet. Safe to call repeatedly.
// Only 2 requests run in parallel, so the job stays under Google's per-minute limit and leaves room
// for the technician's questions. A key or quota problem stops every worker at once.
const EMBED_WORKERS = 2;

export async function embedMissing(db: SupabaseClient, key: string, limit = 120): Promise<{ done: number; failed: number }> {
  const { data, error } = await db.from('doc_chunks').select('id, title, section, text').is('embedding', null).limit(limit);
  if (error) throw error;
  const rows = (data ?? []) as { id: string; title: string | null; section: string | null; text: string }[];
  let done = 0;
  let failed = 0;
  let stop: GeminiError | null = null;
  const queue = [...rows];
  const worker = async () => {
    for (let row = queue.shift(); row && !stop; row = queue.shift()) {
      try {
        const vec = await embed(key, row.text, 'RETRIEVAL_DOCUMENT', row.section ?? row.title ?? undefined);
        const { error: upErr } = await db.from('doc_chunks').update({ embedding: JSON.stringify(vec) }).eq('id', row.id);
        if (upErr) throw upErr;
        done++;
      } catch (e) {
        failed++;
        // key or quota problems stop the whole job; other errors skip one chunk
        if (e instanceof GeminiError && (e.keyProblem || e.problem === 'quota')) {
          stop = e;
          return;
        }
        console.error('embed', row.id, e instanceof GeminiError ? `${e.problem} ${e.status} ${e.reason}` : e);
      }
    }
  };
  await Promise.all(Array.from({ length: EMBED_WORKERS }, worker));
  if (stop) throw stop;
  return { done, failed };
}
