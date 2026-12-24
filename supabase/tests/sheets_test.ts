// The sheet writer must never touch the ARRAYFORMULA columns G, J, K of 'Đơn hàng'.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { appendOrder, printCatalog, setOrderStatus } from '../functions/_shared/sheets.ts';

const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey));
const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...pkcs8))}\n-----END PRIVATE KEY-----\n`;
Deno.env.set('GOOGLE_SERVICE_ACCOUNT', JSON.stringify({ client_email: 'shop@test.iam.gserviceaccount.com', private_key: pem }));
Deno.env.set('SHEET_ID', 'SHEET');

type Call = { url: string; body: unknown };
function mock(handler: (url: string, body: unknown) => unknown) {
  const calls: Call[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith('https://oauth2.googleapis.com/token')) {
      const jwt = new URLSearchParams(String(init?.body)).get('assertion')!.split('.');
      const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', kp.publicKey, Uint8Array.from(atob(jwt[2].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)), new TextEncoder().encode(jwt[0] + '.' + jwt[1]));
      return new Response(JSON.stringify(ok ? { access_token: 'T', expires_in: 3600 } : { error: 'bad_sig' }), { status: ok ? 200 : 400 });
    }
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url: decodeURIComponent(url), body });
    return new Response(JSON.stringify(handler(decodeURIComponent(url), body)), { status: 200 });
  }) as typeof fetch;
  return calls;
}

Deno.test('appendOrder writes A:F by append, then only H:I and L:M', async () => {
  const calls = mock((url) => url.includes(':append') ? { updates: { updatedRange: "'Đơn hàng'!A7:F8" } } : {});
  const row = await appendOrder({ date: '2026-12-24', code: 'BH-100001', status: 'Chờ xử lý', fee: 0, note: 'Khách trả ship 30.000đ',
    lines: [{ sku: 'KEY-MILO', qty: 2, unit_price: 60000 }, { sku: 'MUG-CAST', qty: 1, unit_price: 150000 }] });
  assertEquals(row, 7);
  assert(calls[0].url.includes("'Đơn hàng'!A:F:append"));
  assertEquals((calls[0].body as { values: unknown[][] }).values, [['2026-12-24', 'BH-100001', 'Website', 'KEY-MILO', 2, 60000], ['2026-12-24', 'BH-100001', 'Website', 'MUG-CAST', 1, 150000]]);
  const ranges = (calls[1].body as { data: { range: string }[] }).data.map((d) => d.range);
  assertEquals(ranges, ["'Đơn hàng'!H7:I7", "'Đơn hàng'!L7:M7", "'Đơn hàng'!H8:I8", "'Đơn hàng'!L8:M8"]);
  assert(!ranges.some((r) => /![GJK]\d/.test(r)));
});

Deno.test('setOrderStatus changes column L of every row of the order', async () => {
  const calls = mock((url) => url.includes('batchGet') ? { valueRanges: [{ values: [['BH-1'], ['BH-100001'], [''], ['BH-100001']] }] } : {});
  assertEquals(await setOrderStatus('BH-100001', 'Đã gửi', 'Mã vận đơn: X'), 2);
  assertEquals((calls[1].body as { data: { range: string }[] }).data.map((d) => d.range), ["'Đơn hàng'!L3", "'Đơn hàng'!L5", "'Đơn hàng'!M3"]);
});

Deno.test('printCatalog: price from Sản phẩm!I, stock = Tồn minus orders still Chờ xử lý', async () => {
  mock(() => ({ valueRanges: [
    { values: [['KEY-MILO', '', '', '', '', '', 20000, 3000, 60000], ['PC-MILO', '', '', '', '', '', '', '', '']] },
    { values: [['KEY-MILO', '', '', 10, 2, 8], ['PC-MILO', '', '', 0, 0, 0]] },
    { values: [['KEY-MILO', 3, '', '', '', '', '', '', 'Chờ xử lý'], ['KEY-MILO', 1, '', '', '', '', '', '', 'Đã gửi']] },
  ] }));
  const m = await printCatalog();
  assertEquals(m.get('KEY-MILO'), { price: 60000, available: 5 });
  assertEquals(m.get('PC-MILO'), { price: null, available: 0 });
});
