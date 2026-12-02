// verify-access: returns a signed device token valid for 30 days.
// Open access (Meni, 2.12.2026): anyone with the link gets a token without the team code. To require the code
// again, set OPEN_ACCESS to false and redeploy: the app then shows the code screen by itself.
// Lockout: 5 wrong attempts within 10 minutes (per device or per IP) blocks for 10 minutes.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { clientIp, codeVersion, corsHeaders, json, requireEnv, tokenSecret } from '../_shared/http.ts';
import { safeEqualText, signToken } from '../_shared/token.ts';

const TOKEN_DAYS = 30;
const LOCK_WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILS = 5;
const OPEN_ACCESS = true;
const OPEN_MAX_PER_IP = 20; // open mode: tokens per IP within the lock window

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, { error: 'method' }, 405);

  try {
    const { code, deviceId } = (await req.json()) as { code?: string; deviceId?: string };
    if (typeof deviceId !== 'string' || !deviceId || deviceId.length > 100) return json(req, { error: 'bad_request' }, 400);

    const db = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'));
    const ip = clientIp(req);
    const since = new Date(Date.now() - LOCK_WINDOW_MS).toISOString();

    if (OPEN_ACCESS) {
      // no code; only a cap on how many tokens one network address can take in 10 minutes
      const { count } = await db
        .from('access_attempts')
        .select('id', { count: 'exact', head: true })
        .eq('device_id', `ip:${ip}`)
        .eq('ok', true)
        .gte('attempted_at', since);
      if ((count ?? 0) >= OPEN_MAX_PER_IP) return json(req, { ok: false, reason: 'locked', retryAfterSec: LOCK_WINDOW_MS / 1000 });
      await db.from('access_attempts').insert([{ device_id: deviceId, ok: true }, { device_id: `ip:${ip}`, ok: true }]);
      const exp = Date.now() + TOKEN_DAYS * 864e5;
      const token = await signToken({ v: codeVersion(), exp, d: deviceId }, await tokenSecret());
      return json(req, { ok: true, token, expiresAt: new Date(exp).toISOString(), open: true });
    }
    if (typeof code !== 'string') return json(req, { error: 'bad_request' }, 400);

    const fails = async (column: 'device_id', value: string) => {
      const { count } = await db
        .from('access_attempts')
        .select('id', { count: 'exact', head: true })
        .eq(column, value)
        .eq('ok', false)
        .gte('attempted_at', since);
      return count ?? 0;
    };

    // device id and IP are both checked; the IP is stored in device_id with an "ip:" prefix
    if ((await fails('device_id', deviceId)) >= MAX_FAILS || (await fails('device_id', `ip:${ip}`)) >= MAX_FAILS) {
      return json(req, { ok: false, reason: 'locked', retryAfterSec: LOCK_WINDOW_MS / 1000 });
    }

    const ok = safeEqualText(code.trim(), requireEnv('ACCESS_CODE'));
    await db.from('access_attempts').insert([
      { device_id: deviceId, ok },
      { device_id: `ip:${ip}`, ok },
    ]);

    if (!ok) return json(req, { ok: false, reason: 'wrong_code' });

    const exp = Date.now() + TOKEN_DAYS * 864e5;
    const token = await signToken({ v: codeVersion(), exp, d: deviceId }, await tokenSecret());
    return json(req, { ok: true, token, expiresAt: new Date(exp).toISOString() });
  } catch (err) {
    console.error('verify-access', err);
    return json(req, { error: 'server' }, 500);
  }
});
