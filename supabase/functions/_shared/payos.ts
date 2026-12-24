// payOS (https://payos.vn): creates a VietQR payment link per order and signs its webhooks.
// Keys come from Supabase secrets: PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY. Never from the repo.
const API = 'https://api-merchant.payos.vn';
const enc = new TextEncoder();

export async function hmacHex(key: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** constant-time compare of two hex strings */
export function sameHex(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** signature payOS expects when creating a payment link */
export function createSignatureData(p: { amount: number; cancelUrl: string; description: string; orderCode: number; returnUrl: string }): string {
  return `amount=${p.amount}&cancelUrl=${p.cancelUrl}&description=${p.description}&orderCode=${p.orderCode}&returnUrl=${p.returnUrl}`;
}

/** payOS webhook signature: data keys sorted, key=value joined by &, null/undefined as empty, objects as JSON */
export function webhookSignatureData(data: Record<string, unknown>): string {
  return Object.keys(data).sort().map((k) => {
    let v = data[k];
    if (v === null || v === undefined || v === 'null' || v === 'undefined') v = '';
    else if (typeof v === 'object') v = JSON.stringify(v);
    return `${k}=${v}`;
  }).join('&');
}

export async function verifyWebhook(body: { data?: Record<string, unknown>; signature?: string }, checksumKey: string): Promise<boolean> {
  if (!body || typeof body.data !== 'object' || !body.data || typeof body.signature !== 'string') return false;
  return sameHex(await hmacHex(checksumKey, webhookSignatureData(body.data)), body.signature.toLowerCase());
}

type Keys = { clientId: string; apiKey: string; checksumKey: string };
export function keysFromEnv(): Keys {
  const k = { clientId: Deno.env.get('PAYOS_CLIENT_ID') ?? '', apiKey: Deno.env.get('PAYOS_API_KEY') ?? '', checksumKey: Deno.env.get('PAYOS_CHECKSUM_KEY') ?? '' };
  if (!k.clientId || !k.apiKey || !k.checksumKey) throw new Error('payOS keys are not set');
  return k;
}

export type LinkRequest = {
  orderCode: number; amount: number; description: string; returnUrl: string; cancelUrl: string; expiredAt: number;
  items: { name: string; quantity: number; price: number }[]; buyerEmail?: string;
};

export async function createPaymentLink(req: LinkRequest, keys: Keys, fetcher = fetch) {
  const signature = await hmacHex(keys.checksumKey, createSignatureData(req));
  const r = await fetcher(`${API}/v2/payment-requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-client-id': keys.clientId, 'x-api-key': keys.apiKey },
    body: JSON.stringify({ ...req, signature }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.code !== '00' || !j.data?.checkoutUrl) throw new Error(`payOS create failed: ${j.code ?? r.status} ${j.desc ?? ''}`);
  return j.data as { checkoutUrl: string; paymentLinkId: string; qrCode: string; status: string };
}

/** current state of a payment link: PENDING, PAID, CANCELLED, EXPIRED, ... (fallback when a webhook was missed) */
export async function getPaymentInfo(orderCode: number, keys: Keys, fetcher = fetch) {
  const r = await fetcher(`${API}/v2/payment-requests/${orderCode}`, { headers: { 'x-client-id': keys.clientId, 'x-api-key': keys.apiKey } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.code !== '00') throw new Error(`payOS status failed: ${j.code ?? r.status}`);
  return j.data as { status: string; amount: number; amountPaid: number; orderCode: number; transactions?: { reference?: string }[] };
}
