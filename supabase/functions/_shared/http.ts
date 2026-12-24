import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2';

// ALLOWED_ORIGINS: comma-separated, e.g. "https://brickhaventales.com,http://localhost:8765"
const allowed = () => (Deno.env.get('ALLOWED_ORIGINS') ?? 'https://brickhaventales.com').split(',').map((s) => s.trim()).filter(Boolean);

export function cors(req: Request): Record<string, string> {
  const o = req.headers.get('Origin') ?? '';
  return {
    'Access-Control-Allow-Origin': allowed().includes(o) ? o : allowed()[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    Vary: 'Origin',
  };
}

export function json(req: Request, body: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors(req), ...extra } });
}

export function admin(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
}

/** the signed-in customer, from the Authorization header (null when missing or invalid) */
export async function userOf(req: Request, db: SupabaseClient): Promise<User | null> {
  const t = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!t) return null;
  const { data, error } = await db.auth.getUser(t);
  return error ? null : data.user;
}

export async function setting<T>(db: SupabaseClient, key: string, fallback: T): Promise<T> {
  const { data } = await db.from('settings').select('value').eq('key', key).maybeSingle();
  return (data?.value ?? fallback) as T;
}

export const siteUrl = () => (Deno.env.get('SITE_URL') ?? 'https://brickhaventales.com/').replace(/\/?$/, '/');
