// deno test supabase/tests   (no network, no database)
import { assert, assertEquals, assertThrows } from 'jsr:@std/assert@1';
import { createSignatureData, hmacHex, sameHex, verifyWebhook, webhookSignatureData } from '../functions/_shared/payos.ts';
import { type CatalogEntry, cleanShipping, OrderError, quote } from '../functions/_shared/pricing.ts';

Deno.test('HMAC-SHA256 matches the RFC test vector', async () => {
  assertEquals(await hmacHex('key', 'The quick brown fox jumps over the lazy dog'), 'f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8');
});

Deno.test('payment link signature string is in payOS order', () => {
  assertEquals(createSignatureData({ amount: 39000, cancelUrl: 'https://x/c', description: 'BH100001', orderCode: 100001, returnUrl: 'https://x/r' }),
    'amount=39000&cancelUrl=https://x/c&description=BH100001&orderCode=100001&returnUrl=https://x/r');
});

Deno.test('webhook: sorted keys, nulls empty, valid and tampered', async () => {
  const data = { orderCode: 100001, amount: 39000, description: 'BH100001', code: '00', counterAccountName: null, reference: 'FT1' };
  assertEquals(webhookSignatureData(data), 'amount=39000&code=00&counterAccountName=&description=BH100001&orderCode=100001&reference=FT1');
  const signature = await hmacHex('secret', webhookSignatureData(data));
  assert(await verifyWebhook({ data, signature }, 'secret'));
  assert(!(await verifyWebhook({ data: { ...data, amount: 1000 }, signature }, 'secret')));
  assert(!(await verifyWebhook({ data, signature }, 'other')));
  assert(!(await verifyWebhook({ data } as never, 'secret')));
  assert(!sameHex('ab', 'abc'));
});

const cat = new Map<string, CatalogEntry>([
  ['DIG-WALL', { sku: 'DIG-WALL', kind: 'digital', name: 'Wallpaper Pack', price: 39000, available: null, active: true }],
  ['KEY-MILO', { sku: 'KEY-MILO', kind: 'print', name: 'Milo Keychain', price: 60000, available: 5, active: true }],
  ['MUG-CAST', { sku: 'MUG-CAST', kind: 'print', name: 'Mug', price: 150000, available: 1, active: true }],
  ['PC-MILO', { sku: 'PC-MILO', kind: 'print', name: 'Postcard', price: null, available: 9, active: true }],
  ['OLD', { sku: 'OLD', kind: 'digital', name: 'Old', price: 1000, available: null, active: false }],
]);
const S = { shipFee: 30000, freeShipFrom: 300000 };

Deno.test('digital only: no shipping, quantity forced to 1, browser total ignored', () => {
  const q = quote([{ sku: 'DIG-WALL', qty: 3 }], cat, S);
  assertEquals([q.subtotal, q.shipping, q.total, q.hasPrint, q.lines[0].qty], [39000, 0, 39000, false, 1]);
});

Deno.test('print under the threshold pays shipping; duplicates merge', () => {
  const q = quote([{ sku: 'KEY-MILO', qty: 1 }, { sku: 'KEY-MILO', qty: 2 }, { sku: 'DIG-WALL', qty: 1 }], cat, S);
  assertEquals([q.printSubtotal, q.shipping, q.total], [180000, 30000, 39000 + 180000 + 30000]);
});

Deno.test('free shipping counts printed goods only', () => {
  assertEquals(quote([{ sku: 'MUG-CAST', qty: 1 }, { sku: 'KEY-MILO', qty: 3 }], cat, S).shipping, 0);         // 330.000 print
  assertEquals(quote([{ sku: 'KEY-MILO', qty: 4 }, { sku: 'DIG-WALL', qty: 1 }], cat, S).shipping, 30000);       // 240.000 print + digital
});

Deno.test('refuses unknown, inactive, unpriced, out of stock and bad quantities', () => {
  const code = (items: { sku: string; qty: number }[]) => { try { quote(items, cat, S); return 'ok'; } catch (e) { return (e as OrderError).code; } };
  assertEquals(code([]), 'empty');
  assertEquals(code([{ sku: 'NOPE', qty: 1 }]), 'unknown_sku');
  assertEquals(code([{ sku: 'OLD', qty: 1 }]), 'unknown_sku');
  assertEquals(code([{ sku: 'PC-MILO', qty: 1 }]), 'no_price');
  assertEquals(code([{ sku: 'MUG-CAST', qty: 2 }]), 'out_of_stock');
  assertEquals(code([{ sku: 'KEY-MILO', qty: 0 }]), 'bad_item');
  assertEquals(code([{ sku: 'KEY-MILO', qty: 1.5 }]), 'bad_item');
  assertEquals(code([{ sku: 'KEY-MILO', qty: 12 }, { sku: 'KEY-MILO', qty: 12 }]), 'bad_item');
});

Deno.test('shipping details are checked and trimmed', () => {
  const s = cleanShipping({ name: '  Nguyễn  Văn A ', phone: '090 123 4567', address: '12 Lý Thường Kiệt, P. Cửa Nam', province: 'Hà Nội' });
  assertEquals([s.name, s.phone], ['Nguyễn Văn A', '0901234567']);
  assertThrows(() => cleanShipping({ name: 'A B', phone: '12345', address: '12 Lý Thường Kiệt', province: 'Hà Nội' }), OrderError, 'ship_phone');
  assertThrows(() => cleanShipping({ name: 'A B', phone: '0901234567', address: 'x', province: 'Hà Nội' }), OrderError, 'ship_address');
});
