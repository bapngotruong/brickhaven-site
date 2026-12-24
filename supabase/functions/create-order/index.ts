// POST {items:[{sku,qty}], shipping?, consent:true, lang:'vi'|'en'}  (signed-in customers only)
// Prices are recomputed here; the browser's numbers are ignored. Returns {order_code, checkout_url} for the payOS page.
import { admin, cors, json, setting, siteUrl, userOf } from '../_shared/http.ts';
import { loadCatalog } from '../_shared/catalog.ts';
import { cleanShipping, OrderError, quote } from '../_shared/pricing.ts';
import { createPaymentLink, keysFromEnv } from '../_shared/payos.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return json(req, { error: 'method' }, 405);
  const db = admin();
  const user = await userOf(req, db);
  if (!user) return json(req, { error: 'login' }, 401);
  let body: { items?: { sku: string; qty: number }[]; shipping?: Record<string, string>; consent?: boolean; lang?: string };
  try { body = await req.json(); } catch { return json(req, { error: 'bad_json' }, 400); }
  if (body.consent !== true) return json(req, { error: 'consent' }, 400);
  const lang = body.lang === 'en' ? 'en' : 'vi';

  // a few unpaid orders at a time is plenty
  const since = new Date(Date.now() - 30 * 60_000).toISOString();
  const { count } = await db.from('orders').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('status', 'pending').gte('created_at', since);
  if ((count ?? 0) >= 3) return json(req, { error: 'too_many_pending' }, 429);

  let q, ship = null;
  try {
    const cat = await loadCatalog(db, true);
    q = quote(body.items ?? [], cat, {
      shipFee: Number(await setting(db, 'ship_fee_vnd', 30000)),
      freeShipFrom: Number(await setting(db, 'free_ship_from_vnd', 300000)),
    });
    if (q.hasPrint) ship = cleanShipping(body.shipping);
  } catch (e) {
    if (e instanceof OrderError) return json(req, { error: e.code, sku: e.sku }, 400);
    console.error(e); return json(req, { error: 'unavailable' }, 503);
  }

  const minutes = Number(await setting(db, 'payment_minutes', 15));
  const expires = new Date(Date.now() + minutes * 60_000);
  const { data: order, error } = await db.from('orders').insert({
    user_id: user.id, email: user.email, lang, has_print: q.hasPrint, subtotal: q.subtotal, shipping: q.shipping, total: q.total,
    ship_name: ship?.name, ship_phone: ship?.phone, ship_address: ship?.address, ship_province: ship?.province, note: ship?.note || null,
    expires_at: expires.toISOString(),
  }).select('id, order_code').single();
  if (error || !order) { console.error(error); return json(req, { error: 'unavailable' }, 503); }
  await db.from('order_items').insert(q.lines.map((l) => ({ ...l, order_id: order.id })));

  const page = siteUrl() + (lang === 'vi' ? 'vi/' : '') + 'account.html';
  try {
    const link = await createPaymentLink({
      orderCode: order.order_code, amount: q.total,
      description: `BH${order.order_code}`,             // short: some banks keep only a few characters of the transfer note
      returnUrl: `${page}?order=${order.order_code}`, cancelUrl: `${page}?order=${order.order_code}&cancel=1`,
      expiredAt: Math.floor(expires.getTime() / 1000),
      items: [...q.lines.map((l) => ({ name: l.sku, quantity: l.qty, price: l.unit_price })), ...(q.shipping ? [{ name: 'SHIP', quantity: 1, price: q.shipping }] : [])],
      buyerEmail: user.email ?? undefined,
    }, keysFromEnv());
    await db.from('orders').update({ payment_link_id: link.paymentLinkId, checkout_url: link.checkoutUrl }).eq('id', order.id);
    return json(req, { order_code: order.order_code, checkout_url: link.checkoutUrl, total: q.total });
  } catch (e) {
    console.error(e);
    await db.from('orders').update({ status: 'cancelled', closed_at: new Date().toISOString() }).eq('id', order.id);
    return json(req, { error: 'payment_unavailable' }, 502);
  }
});
