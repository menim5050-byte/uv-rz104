// Access checks shared by the functions.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { codeVersion, requireEnv, tokenSecret } from './http.ts';
import { type TokenPayload, verifyToken } from './token.ts';

export function serviceClient(): SupabaseClient {
  return createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false },
  });
}

// Team-code token sent by the app in the x-access-token header.
export async function teamToken(req: Request): Promise<TokenPayload | null> {
  return verifyToken(req.headers.get('x-access-token'), await tokenSecret(), codeVersion());
}

export async function sha256Hex(text: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}

// One-time admin token for loading content: only its SHA-256 hash is stored, with an expiry.
export async function adminNonceValid(db: SupabaseClient, req: Request): Promise<boolean> {
  const nonce = req.headers.get('x-admin-nonce');
  if (!nonce || nonce.length < 32) return false;
  const { data } = await db
    .from('admin_tokens')
    .select('token_hash')
    .eq('token_hash', await sha256Hex(nonce))
    .gt('expires_at', new Date().toISOString())
    .maybeSingle();
  return Boolean(data);
}
