// Pure order maths: the server never trusts a price or a total sent by the browser.
export type CatalogEntry = { sku: string; kind: 'digital' | 'print' | 'tip'; name: string; price: number | null; available: number | null; active: boolean };
export type Settings = { shipFee: number; freeShipFrom: number };
export type Line = { sku: string; name: string; kind: 'digital' | 'print' | 'tip'; qty: number; unit_price: number };
export type Shipping = { name: string; phone: string; address: string; province: string; note?: string };
export type Quote = { lines: Line[]; subtotal: number; printSubtotal: number; shipping: number; total: number; hasPrint: boolean };

export class OrderError extends Error {
  constructor(public code: string, public sku?: string) { super(code); }
}

const PHONE = /^(\+84|0)(3|5|7|8|9)\d{8}$/;   // Vietnamese mobile numbers

export function cleanShipping(s: Partial<Shipping> | undefined): Shipping {
  const t = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const out = { name: t(s?.name, 80), phone: t(s?.phone, 20).replace(/[ .-]/g, ''), address: t(s?.address, 300), province: t(s?.province, 60), note: t(s?.note, 300) };
  if (out.name.length < 2) throw new OrderError('ship_name');
  if (!PHONE.test(out.phone)) throw new OrderError('ship_phone');
  if (out.address.length < 8) throw new OrderError('ship_address');
  if (out.province.length < 2) throw new OrderError('ship_province');
  return out;
}

export function quote(items: { sku: string; qty: number }[], catalog: Map<string, CatalogEntry>, settings: Settings): Quote {
  if (!Array.isArray(items) || items.length === 0) throw new OrderError('empty');
  if (items.length > 50) throw new OrderError('too_many');
  const merged = new Map<string, number>();
  for (const it of items) {
    const qty = Number(it?.qty);
    if (typeof it?.sku !== 'string' || !Number.isInteger(qty) || qty < 1 || qty > 20) throw new OrderError('bad_item', String(it?.sku));
    merged.set(it.sku, (merged.get(it.sku) ?? 0) + qty);
  }
  const lines: Line[] = [];
  for (const [sku, qty0] of merged) {
    const c = catalog.get(sku);
    if (!c || !c.active) throw new OrderError('unknown_sku', sku);
    if (c.price == null || !Number.isInteger(c.price) || c.price <= 0) throw new OrderError('no_price', sku);
    const qty = c.kind === 'digital' ? 1 : qty0;                 // a download is bought once; tips (coffees) keep their count
    if (qty > 20) throw new OrderError('bad_item', sku);
    if (c.kind === 'print' && (c.available ?? 0) < qty) throw new OrderError('out_of_stock', sku);
    lines.push({ sku, name: c.name, kind: c.kind, qty, unit_price: c.price });
  }
  const subtotal = lines.reduce((a, l) => a + l.qty * l.unit_price, 0);
  const printSubtotal = lines.filter((l) => l.kind === 'print').reduce((a, l) => a + l.qty * l.unit_price, 0);
  const hasPrint = printSubtotal > 0;
  const shipping = hasPrint && printSubtotal < settings.freeShipFrom ? settings.shipFee : 0;
  return { lines, subtotal, printSubtotal, shipping, total: subtotal + shipping, hasPrint };
}

/** status names used in the sheet tab 'Đơn hàng' */
export const SHEET_STATUS: Record<string, string> = {
  processing: 'Chờ xử lý', paid: 'Chờ xử lý', shipped: 'Đã gửi', completed: 'Hoàn thành', cancelled: 'Hủy', refunded: 'Hoàn hàng',
};
