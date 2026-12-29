import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { appendOrder, setOrderStatus } from './sheets.ts';
import { SHEET_STATUS } from './pricing.ts';
import { siteUrl } from './http.ts';

export const code = (n: number) => `BH-${n}`;

/**
 * Marks an order paid exactly once (the conditional update is the lock: a second webhook finds nothing to update).
 * Digital-only orders go straight to 'completed'; orders with printed goods wait in 'processing' (= Chờ xử lý).
 * Returns false when the amount does not match or the order was already handled.
 */
export async function markPaid(db: SupabaseClient, orderCode: number, amount: number, reference: string | null): Promise<boolean> {
  const { data: cur } = await db.from('orders').select('id, total, status, has_print').eq('order_code', orderCode).maybeSingle();
  if (!cur) return false;
  if (amount !== cur.total) { console.error('amount mismatch', orderCode, amount, cur.total); return false; }
  const now = new Date().toISOString();
  const { data: rows } = await db.from('orders')
    .update({ status: cur.has_print ? 'processing' : 'completed', paid_at: now, closed_at: cur.has_print ? null : now, payos_reference: reference, late_payment: cur.status === 'expired' })
    .eq('id', cur.id).in('status', ['pending', 'expired', 'cancelled']).is('paid_at', null).select('id');
  if (!rows?.length) return false;
  await afterPaid(db, cur.id).catch((e) => console.error('afterPaid', e));
  return true;
}

async function afterPaid(db: SupabaseClient, id: string) {
  const { data: o } = await db.from('orders').select('*, order_items(*)').eq('id', id).single();
  if (!o) return;
  // 1) the sheet: one row per SKU, Kênh = Website; payOS fee 0 until payOS bills one
  try {
    const d = new Date(o.paid_at);
    const date = new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);   // GMT+7 calendar day
    const notes = [o.shipping ? `Khách trả ship ${o.shipping.toLocaleString('vi-VN')}đ` : '', o.late_payment ? 'Trả sau khi QR hết hạn' : ''].filter(Boolean).join('; ');
    const row = await appendOrder({ date, code: code(o.order_code), status: o.has_print ? SHEET_STATUS.processing : SHEET_STATUS.completed, fee: 0, note: notes,
      lines: o.order_items.map((l: { sku: string; qty: number; unit_price: number }) => ({ sku: l.sku, qty: l.qty, unit_price: l.unit_price })) });
    await db.from('orders').update({ sheet_row: row }).eq('id', id);
  } catch (e) { console.error('sheet append failed', e); }
  // 2) a receipt email (optional: only when RESEND_API_KEY is set)
  await receipt(o).catch((e) => console.error('receipt failed', e));
}

export async function syncSheetStatus(orderCode: number, status: string, note?: string) {
  const s = SHEET_STATUS[status];
  if (!s) return;
  try { await setOrderStatus(code(orderCode), s, note); } catch (e) { console.error('sheet status failed', e); }
}

type Item = { name: string; qty: number; unit_price: number; kind: string };
async function receipt(o: { email: string; lang: string; order_code: number; total: number; shipping: number; has_print: boolean; order_items: Item[] }) {
  const key = Deno.env.get('RESEND_API_KEY'), from = Deno.env.get('MAIL_FROM');
  if (!key || !from || !o.email) return;
  const vi = o.lang === 'vi', vnd = (n: number) => n.toLocaleString('vi-VN') + 'đ';
  const page = siteUrl() + (vi ? 'vi/' : '') + `account?order=${o.order_code}`;
  const card = `<p><img src="${siteUrl()}assets/email/thanks.jpg" width="600" alt="${vi ? 'Cảm ơn bạn đã ủng hộ Brickhaven Tales' : 'Thank you for supporting Brickhaven Tales'}" style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:12px"></p>`;   // thank-you card served by the website
  const dl = o.order_items.some((l) => l.kind === 'digital');
  const lines = o.order_items.map((l) => `<li>${esc(l.name)} × ${l.qty}: ${vnd(l.qty * l.unit_price)}</li>`).join('');
  const html = vi
    ? card + `<p>Cảm ơn bạn đã ủng hộ Brickhaven Tales. Đơn <b>${code(o.order_code)}</b> đã được thanh toán.</p><ul>${lines}</ul>${o.shipping ? `<p>Phí ship: ${vnd(o.shipping)}</p>` : ''}<p>Tổng: <b>${vnd(o.total)}</b></p>` +
      `<p>${o.has_print ? 'Đồ in sẽ được đóng gói và gửi đi; mã vận đơn hiện trong trang đơn hàng.' : ''}${dl ? ' Đồ tải về nằm trong trang đơn hàng:' : ' Xem lại đơn trong trang đơn hàng:'}</p><p><a href="${page}">${page}</a></p><p>Brickhaven Tales</p>`
    : card + `<p>Thank you for supporting Brickhaven Tales. Order <b>${code(o.order_code)}</b> is paid.</p><ul>${lines}</ul>${o.shipping ? `<p>Shipping: ${vnd(o.shipping)}</p>` : ''}<p>Total: <b>${vnd(o.total)}</b></p>` +
      `<p>${o.has_print ? 'We will pack and ship your printed items; the tracking number appears on your order page.' : ''}${dl ? ' Downloads are on your order page:' : ' Your order page:'}</p><p><a href="${page}">${page}</a></p><p>Brickhaven Tales</p>`;
  await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [o.email], subject: vi ? `Brickhaven Tales: đơn ${code(o.order_code)} đã thanh toán` : `Brickhaven Tales: order ${code(o.order_code)} is paid`, html }),
  });
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
