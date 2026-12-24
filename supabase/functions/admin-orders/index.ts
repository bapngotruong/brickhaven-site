// Owner only (emails listed in settings.admin_emails).
// POST {action:'list', status?}                       -> recent orders with items and addresses
// POST {action:'update', order_code, status, tracking?} -> shipped / completed / cancelled / refunded; mirrors the sheet
import { admin, cors, json, setting, userOf } from '../_shared/http.ts';
import { syncSheetStatus } from '../_shared/orders.ts';

const NEXT: Record<string, string[]> = {
  processing: ['shipped', 'cancelled'],
  paid: ['shipped', 'cancelled'],
  shipped: ['completed', 'refunded'],
  completed: ['refunded'],
  pending: ['cancelled'],
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  const db = admin();
  const user = await userOf(req, db);
  const admins = (await setting<string[]>(db, 'admin_emails', [])).map((e) => e.toLowerCase());
  if (!user?.email || !user.email_confirmed_at || !admins.includes(user.email.toLowerCase())) return json(req, { error: 'forbidden' }, 403);
  let body: { action?: string; status?: string; order_code?: number; tracking?: string };
  try { body = await req.json(); } catch { return json(req, { error: 'bad_json' }, 400); }

  if (body.action === 'list') {
    let q = db.from('orders').select('order_code, status, email, has_print, subtotal, shipping, total, tracking, created_at, paid_at, ship_name, ship_phone, ship_address, ship_province, note, late_payment, order_items(sku, name, qty, unit_price)')
      .order('created_at', { ascending: false }).limit(200);
    q = body.status ? q.eq('status', body.status) : q.neq('status', 'expired');
    const { data, error } = await q;
    if (error) return json(req, { error: 'db' }, 500);
    return json(req, { orders: data });
  }

  if (body.action === 'update') {
    const { data: o } = await db.from('orders').select('id, order_code, status, shipping').eq('order_code', Number(body.order_code)).maybeSingle();
    if (!o) return json(req, { error: 'not_found' }, 404);
    const to = String(body.status ?? '');
    if (!(NEXT[o.status] ?? []).includes(to)) return json(req, { error: 'bad_transition', from: o.status }, 400);
    const tracking = String(body.tracking ?? '').trim().slice(0, 60) || null;
    if (to === 'shipped' && !tracking) return json(req, { error: 'tracking' }, 400);
    const now = new Date().toISOString();
    const patch: Record<string, unknown> = { status: to };
    if (to === 'shipped') { patch.tracking = tracking; patch.shipped_at = now; }
    if (['completed', 'cancelled', 'refunded'].includes(to)) patch.closed_at = now;
    const { error } = await db.from('orders').update(patch).eq('id', o.id).eq('status', o.status);
    if (error) return json(req, { error: 'db' }, 500);
    const note = [o.shipping ? `Khách trả ship ${o.shipping.toLocaleString('vi-VN')}đ` : '', tracking ? `Mã vận đơn: ${tracking}` : ''].filter(Boolean).join('; ');
    if (o.status !== 'pending') await syncSheetStatus(o.order_code, to, note || undefined);
    return json(req, { ok: true });
  }
  return json(req, { error: 'action' }, 400);
});
