// POST {}  (signed-in customer): removes the account and the personal data on their orders.
// Order amounts stay (accounting needs them) but are no longer linked to a person.
// Refused while a printed order is still on its way, so the parcel can still reach them.
import { admin, cors, json, userOf } from '../_shared/http.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return json(req, { error: 'method' }, 405);
  const db = admin();
  const user = await userOf(req, db);
  if (!user) return json(req, { error: 'login' }, 401);
  const { count } = await db.from('orders').select('id', { count: 'exact', head: true }).eq('user_id', user.id).in('status', ['paid', 'processing', 'shipped']);
  if ((count ?? 0) > 0) return json(req, { error: 'open_orders' }, 409);
  const { error: e1 } = await db.from('orders').update({ email: null, ship_name: null, ship_phone: null, ship_address: null, ship_province: null, note: null, personal_purged: true, user_id: null }).eq('user_id', user.id);
  if (e1) return json(req, { error: 'db' }, 500);
  const { error: e2 } = await db.auth.admin.deleteUser(user.id);
  if (e2) return json(req, { error: 'auth' }, 500);
  return json(req, { ok: true });
});
