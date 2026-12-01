// Shared helpers for all UV RZ104 Edge Functions.

const ALLOWED_ORIGINS = [
  'https://menim5050-byte.github.io',
  'http://localhost:5173',
  'http://localhost:4173',
];

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-access-token',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

export function json(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export function requireEnv(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`Missing secret: ${name}`);
  return v;
}

// Token signing key. TOKEN_SECRET is used if set; otherwise the key is derived on the server from the
// service-role key, which never leaves Supabase. The team code is part of the key, so changing
// ACCESS_CODE invalidates every token issued with the old code (no version bump needed).
export async function tokenSecret(): Promise<string> {
  const base = Deno.env.get('TOKEN_SECRET') ?? requireEnv('SUPABASE_SERVICE_ROLE_KEY');
  const data = new TextEncoder().encode(`uv-rz104/token:${base}:${requireEnv('ACCESS_CODE')}`);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

// Optional extra switch: raising ACCESS_CODE_VERSION also logs every device out.
export function codeVersion(): string {
  return Deno.env.get('ACCESS_CODE_VERSION') ?? '1';
}

export function clientIp(req: Request): string {
  return (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
}
