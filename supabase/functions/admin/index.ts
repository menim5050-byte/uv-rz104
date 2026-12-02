// admin: loads reviewed content from the private repository into the locked tables.
// Every call needs a one-time admin token (x-admin-nonce) whose hash was placed in admin_tokens.
// Actions: load_chunks, load_codes, embed, set_version, test_token, status.
import { adminNonceValid, serviceClient } from '../_shared/auth.ts';
import { embed, embedMissing, GeminiError, geminiKey } from '../_shared/gemini.ts';
import { codeVersion, corsHeaders, json, tokenSecret } from '../_shared/http.ts';
import { signToken } from '../_shared/token.ts';

type Row = Record<string, unknown>;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, { error: 'method' }, 405);

  try {
    const db = serviceClient();
    if (!(await adminNonceValid(db, req))) return json(req, { error: 'unauthorized' }, 401);
    const body = (await req.json()) as { action?: string; rows?: Row[]; limit?: number; version?: string; deviceId?: string; key?: string; table?: string };

    switch (body.action) {
      case 'load_chunks': {
        const rows = body.rows ?? [];
        const { error } = await db.from('doc_chunks').upsert(rows, { onConflict: 'id' });
        if (error) throw error;
        return json(req, { ok: true, upserted: rows.length });
      }
      case 'upsert': {
        // reviewed content tables only (never logs or settings)
        const keys: Record<string, string> = {
          fault_trees: 'key',
          fault_tree_steps: 'id',
          event_codes: 'code',
          voltage_codes: 'code',
          procedures: 'key',
          procedure_steps: 'id',
          maintenance_tasks: 'id',
          parts: 'part_number',
          figures: 'page', // manual figures under procedure steps (2.12.2026)
        };
        const table = String(body.table ?? '');
        if (!keys[table]) return json(req, { error: 'bad_table' }, 400);
        const rows = body.rows ?? [];
        const { error } = await db.from(table).upsert(rows, { onConflict: keys[table] });
        if (error) throw error;
        return json(req, { ok: true, table, upserted: rows.length });
      }
      case 'load_codes': {
        const rows = body.rows ?? [];
        const { error } = await db.from('event_codes').upsert(rows, { onConflict: 'code' });
        if (error) throw error;
        return json(req, { ok: true, upserted: rows.length });
      }
      case 'embed': {
        const k = await geminiKey(db);
        if (!k) return json(req, { ok: false, reason: 'no_key' });
        const r = await embedMissing(db, k.key, Math.min(body.limit ?? 120, 300));
        const { count } = await db.from('doc_chunks').select('id', { count: 'exact', head: true }).is('embedding', null);
        return json(req, { ok: true, ...r, remaining: count ?? null });
      }
      case 'set_version': {
        if (!body.version) return json(req, { error: 'bad_request' }, 400);
        const { error } = await db.from('content_meta').upsert({ id: 1, version: body.version, updated_at: new Date().toISOString() });
        if (error) throw error;
        return json(req, { ok: true, version: body.version });
      }
      case 'check_key': {
        // test only: runs the same Google check as set_key and reports the result; never stores or logs the key
        const k = String(body.key ?? '').replace(/\s+/g, '');
        try {
          await embed(k, 'בדיקת מפתח', 'RETRIEVAL_QUERY');
          return json(req, { ok: true, problem: null });
        } catch (e) {
          return json(req, { ok: false, problem: e instanceof GeminiError ? e.problem : 'service', status: e instanceof GeminiError ? e.status : 0, reason: e instanceof GeminiError ? e.reason : '' });
        }
      }
      case 'test_token': {
        // short-lived app token for end-to-end testing (15 minutes)
        const exp = Date.now() + 15 * 60 * 1000;
        const token = await signToken({ v: codeVersion(), exp, d: body.deviceId ?? 'admin-test' }, await tokenSecret());
        return json(req, { ok: true, token, expiresAt: new Date(exp).toISOString() });
      }
      case 'status': {
        const total = await db.from('doc_chunks').select('id', { count: 'exact', head: true });
        const missing = await db.from('doc_chunks').select('id', { count: 'exact', head: true }).is('embedding', null);
        const codes = await db.from('event_codes').select('code', { count: 'exact', head: true });
        const k = await geminiKey(db);
        return json(req, {
          ok: true,
          chunks: total.count,
          chunksWithoutEmbedding: missing.count,
          eventCodes: codes.count,
          geminiKey: k ? k.source : 'missing',
        });
      }
      default:
        return json(req, { error: 'bad_request' }, 400);
    }
  } catch (err) {
    console.error('admin', err);
    return json(req, { error: 'server', detail: String((err as Error)?.message ?? err).slice(0, 300) }, 500);
  }
});
