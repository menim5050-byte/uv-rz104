// Gemini REST helpers (no SDK). The API key comes from the GEMINI_API_KEY secret, or from
// app_settings when Meni entered it inside the app. It never reaches the browser.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

const API = 'https://generativelanguage.googleapis.com/v1beta';
export const EMBED_MODEL = 'gemini-embedding-001';
export const EMBED_DIM = 768;
// Stable Flash models, newest first. A 404 moves to the next one.
const GEN_MODELS = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-2.5-flash'];
let workingModel: string | null = null;

export class GeminiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
  get keyProblem(): boolean {
    return this.status === 401 || this.status === 403 || /API key|API_KEY|permission/i.test(this.message);
  }
}

export async function geminiKey(db: SupabaseClient): Promise<{ key: string; source: 'env' | 'app' } | null> {
  const env = Deno.env.get('GEMINI_API_KEY');
  if (env) return { key: env, source: 'env' };
  const { data } = await db.from('app_settings').select('value').eq('key', 'gemini_api_key').maybeSingle();
  return data?.value ? { key: data.value as string, source: 'app' } : null;
}

async function post(path: string, key: string, body: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(`${API}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new GeminiError(text.slice(0, 600), res.status);
  return JSON.parse(text);
}

export async function embed(
  key: string,
  text: string,
  taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY',
  title?: string,
): Promise<number[]> {
  const cfg = { taskType, outputDimensionality: EMBED_DIM, ...(title && taskType === 'RETRIEVAL_DOCUMENT' ? { title } : {}) };
  const content = { parts: [{ text: text.slice(0, 8000) }] };
  let r: Record<string, unknown>;
  try {
    r = await post(`models/${EMBED_MODEL}:embedContent`, key, { content, embedContentConfig: cfg });
  } catch (e) {
    // older request shape (top-level fields), in case the config object is not accepted
    if (e instanceof GeminiError && e.status === 400 && !e.keyProblem) {
      r = await post(`models/${EMBED_MODEL}:embedContent`, key, { model: `models/${EMBED_MODEL}`, content, ...cfg });
    } else throw e;
  }
  const values = (r.embedding as { values?: number[] } | undefined)?.values;
  if (!Array.isArray(values) || values.length !== EMBED_DIM) throw new GeminiError('bad embedding size', 502);
  return values;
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
      const modelMissing = e instanceof GeminiError && (e.status === 404 || (e.status === 400 && /model/i.test(e.message) && !e.keyProblem));
      if (!modelMissing) throw e;
    }
  }
  throw last;
}

// Embeds chunks that have no embedding yet. Safe to call repeatedly.
export async function embedMissing(db: SupabaseClient, key: string, limit = 120): Promise<{ done: number; failed: number }> {
  const { data, error } = await db.from('doc_chunks').select('id, title, section, text').is('embedding', null).limit(limit);
  if (error) throw error;
  const rows = (data ?? []) as { id: string; title: string | null; section: string | null; text: string }[];
  let done = 0;
  let failed = 0;
  const queue = [...rows];
  const worker = async () => {
    for (let row = queue.shift(); row; row = queue.shift()) {
      try {
        const vec = await embed(key, row.text, 'RETRIEVAL_DOCUMENT', row.section ?? row.title ?? undefined);
        const { error: upErr } = await db.from('doc_chunks').update({ embedding: JSON.stringify(vec) }).eq('id', row.id);
        if (upErr) throw upErr;
        done++;
      } catch (e) {
        failed++;
        if (e instanceof GeminiError && e.keyProblem) throw e;
        console.error('embed', row.id, e);
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return { done, failed };
}
