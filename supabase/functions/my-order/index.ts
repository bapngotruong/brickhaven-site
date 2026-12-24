// POST {order_code}  (signed-in owner of the order only)
// Returns the order, its items and, once paid, short-lived download links for digital items.
// If the order still looks unpaid, asks payOS directly: a missed webhook must never cost a customer their download.
import { admin, cors, json, userOf } from '../_shared/http.ts';
import { getPaymentInfo, keysFromEnv } from '../_shared/payos.ts';
import { markPaid } from '../_shared/orders.ts';

const PAID = ['paid', 'processing', 'shipped', 'completed'];
const LINK_HOURS = 24;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  const db = admin();
  const user = await userOf(req, db);
  if (!user) return json(req, { error: 'login' }, 401);
  let body: { order_code?: number };
  try { body = await req.json(); } catch { return json(req, { error: 'bad_json' }, 400); }
  const oc = Number(body.order_code);
  const sel = 'id, order_code, status, has_print, subtotal, shipping, total, tracking, created_at, paid_at, shipped_at, expires_at, checkout_url, ship_name, ship_phone, ship_address, ship_province, late_payment, order_items(sku, name, kind, qty, unit_price)';
  let { data: o } = await db.from('orders').select(sel).eq('order_code', oc).eq('user_id', user.id).maybeSingle();
  if (!o) return json(req, { error: 'not_found' }, 404);

  if (['pending', 'expired'].includes(o.status)) {
    try {
      const info = await getPaymentInfo(oc, keysFromEnv());
      if (info.status === 'PAID' && await markPaid(db, oc, info.amountPaid ?? info.amount, info.transactions?.[0]?.reference ?? null)) {
        ({ data: o } = await db.from('orders').select(sel).eq('id', o.id).single());
      }
    } catch (e) { console.error('payOS check failed', e); }
  }

  const downloads: { sku: string; name: string; url: string; file: string }[] = [];
  if (o && PAID.includes(o.status)) {
    const skus = o.order_items.filter((i: { kind: string }) => i.kind === 'digital').map((i: { sku: string }) => i.sku);
    if (skus.length) {
      const { data: cat } = await db.from('catalog_items').select('sku, name, files').in('sku', skus);
      for (const c of cat ?? []) for (const f of c.files ?? []) {
        const { data: s } = await db.storage.from('digital').createSignedUrl(f, LINK_HOURS * 3600, { download: f.split('/').pop() });
        if (s?.signedUrl) downloads.push({ sku: c.sku, name: c.name, url: s.signedUrl, file: f.split('/').pop()! });
      }
    }
  }
  return json(req, { order: o, downloads, link_hours: LINK_HOURS });
});
