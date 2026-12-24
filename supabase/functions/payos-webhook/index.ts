// payOS calls this when money arrives. Deployed with --no-verify-jwt: the payOS signature is the authentication.
import { admin, json } from '../_shared/http.ts';
import { verifyWebhook } from '../_shared/payos.ts';
import { markPaid } from '../_shared/orders.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(req, { ok: true });   // payOS may probe the URL
  let body: { code?: string; success?: boolean; data?: Record<string, unknown>; signature?: string };
  try { body = await req.json(); } catch { return json(req, { error: 'bad_json' }, 400); }
  const db = admin();
  const valid = await verifyWebhook(body, Deno.env.get('PAYOS_CHECKSUM_KEY') ?? '');
  const orderCode = Number(body.data?.orderCode);
  await db.from('payment_events').insert({ order_code: Number.isFinite(orderCode) ? orderCode : null, valid, payload: body });
  if (!valid) return json(req, { error: 'signature' }, 401);
  // payOS's own test call (when the webhook URL is saved) uses an order that does not exist: answer 200
  if (body.code === '00' && body.data?.code === '00') {
    await markPaid(db, orderCode, Number(body.data.amount), String(body.data.reference ?? '') || null);
  }
  return json(req, { success: true });
});
