// End-to-end UI test of the VietQR flow against a fake Supabase + payOS. To run: put https://test.supabase.co and any anon key
// into site.pay in data/site.json (do not commit that), python3 build.py, serve site/ on 127.0.0.1:8765 with tools/serve.py
// (it maps /x to x.html like GitHub Pages), then: node supabase/tests/ui_e2e.js OUTDIR
// End-to-end UI test of the VietQR flow against a fake Supabase + payOS (Playwright route mocks).
const { chromium, devices } = require('playwright');
const assert = (c, m) => { if (!c) { throw new Error('FAIL: ' + m); } console.log('ok -', m); };
const out = process.argv[2];
const user = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'khach@example.com', email_confirmed_at: '2026-12-24T00:00:00Z', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-12-24T00:00:00Z' };
const sess = () => ({ access_token: 'tok', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user });
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  let created = null, cat = 0, shot = 0;
  const snap = async (n) => p.screenshot({ path: `${out}/vqr_${String(++shot).padStart(2, '0')}_${n}.png`, fullPage: true });
  await ctx.route('https://test.supabase.co/**', async (route) => {
    const r = route.request(), u = new URL(r.url()), path = u.pathname;
    const J = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, body: JSON.stringify(body) });
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } });
    if (path.endsWith('/functions/v1/catalog')) { cat++; return J({ ship_fee: 30000, free_ship_from: 300000, items: {
      'DIG-WALL': { price: 39000, kind: 'digital', in_stock: true }, 'DIG-BUNDLE': { price: 129000, kind: 'digital', in_stock: true },
      'KEY-MILO': { price: 60000, kind: 'print', in_stock: true }, 'KEY-VIV': { price: 60000, kind: 'print', in_stock: false }, 'PC-MILO': { price: null, kind: 'print', in_stock: false } } }); }
    if (path.endsWith('/auth/v1/otp')) return J({});
    if (path.endsWith('/auth/v1/verify')) return J(sess());
    if (path.endsWith('/auth/v1/user')) return J(user);
    if (path.endsWith('/auth/v1/logout')) return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } });
    if (path.endsWith('/rest/v1/orders')) return J(created ? [{ order_code: 100001, status: 'processing', total: 189000, created_at: new Date().toISOString() }] : []);
    if (path.endsWith('/functions/v1/create-order')) {
      const body = JSON.parse(r.postData());
      if (!body.shipping || !/^0\d{9}$/.test(body.shipping.phone.replace(/\s/g, ''))) return J({ error: 'ship_phone' }, 400);
      created = body; return J({ order_code: 100001, checkout_url: 'http://127.0.0.1:8765/vi/account?order=100001', total: 189000 });
    }
    if (path.endsWith('/functions/v1/my-order')) return J({ link_hours: 24, downloads: [{ sku: 'DIG-WALL', name: 'Wallpaper Pack', file: 'brickhaven_wallpapers.zip', url: 'https://test.supabase.co/storage/v1/object/sign/digital/x.zip?token=t' }],
      order: { order_code: 100001, status: 'processing', has_print: true, subtotal: 159000, shipping: 30000, total: 189000, tracking: null, created_at: new Date().toISOString(), late_payment: false,
        ship_name: 'Nguyễn Văn A', ship_phone: '0901234567', ship_address: '12 Lý Thường Kiệt, Hoàn Kiếm', ship_province: 'Hà Nội',
        order_items: [{ sku: 'DIG-WALL', name: 'Wallpaper Pack', kind: 'digital', qty: 1, unit_price: 39000 }, { sku: 'KEY-MILO', name: 'Acrylic Keychains · Milo', kind: 'print', qty: 2, unit_price: 60000 }] } });
    if (path.endsWith('/functions/v1/admin-orders')) {
      const body = JSON.parse(r.postData());
      if (body.action === 'update') return J(body.tracking || body.status !== 'shipped' ? { ok: true } : { error: 'tracking' }, body.tracking || body.status !== 'shipped' ? 200 : 400);
      return J({ orders: [{ order_code: 100001, status: 'processing', email: 'khach@example.com', has_print: true, subtotal: 159000, shipping: 30000, total: 189000, created_at: new Date().toISOString(),
        ship_name: 'Nguyễn Văn A', ship_phone: '0901234567', ship_address: '12 Lý Thường Kiệt', ship_province: 'Hà Nội', note: 'Gói kỹ giúp mình', order_items: [{ sku: 'KEY-MILO', name: 'x', qty: 2, unit_price: 60000 }] }] });
    }
    console.log('unmocked', r.method(), path); return J({ error: 'unmocked' }, 404);
  });
  const base = 'http://127.0.0.1:8765/vi/';
  // product pages show the VND price, per design
  await p.goto(base + 'product-acrylic-keychains.html'); await p.waitForSelector('[data-vnd]:not([hidden])');
  assert((await p.textContent('[data-vnd] b')).includes('60.000'), 'keychain shows 60.000đ');
  await p.click('label:has-text("Viv")'); assert((await p.textContent('[data-vnd] b')).includes('Tạm hết'), 'Viv keychain shows Tạm hết');
  await p.click('label:has-text("Milo")'); await p.fill('input[name=qty]', '2'); await p.click('[data-add]');
  await p.click('label:has-text("Viv")'); await p.fill('input[name=qty]', '1'); await p.click('[data-add]');
  await snap('product');
  await p.goto(base + 'product-phone-wallpapers.html'); await p.waitForSelector('[data-vnd]:not([hidden])');
  assert((await p.textContent('[data-vnd] b')).includes('39.000'), 'wallpaper shows 39.000đ'); await p.click('[data-add]');
  await p.goto(base + 'product-lie-or-not.html'); assert(await p.locator('[data-vnd]').count() === 0, 'game has no VND price (itch.io only)'); await p.click('[data-add]');
  // checkout, signed out
  await p.goto(base + 'checkout.html'); await p.waitForSelector('.vqr');
  const box = await p.textContent('.vqr');
  assert(box.includes('189.000'), 'total 39.000 + 2×60.000 + ship 30.000 = 189.000đ');
  assert(box.includes('Chưa mua được bằng VietQR') && box.includes('Viv'), 'out-of-stock Viv keychain listed as not payable');
  assert(!box.includes('Lie or Not'), 'game not in the VietQR box');
  assert(await p.locator('.vqr a[href="account?next=checkout"]').count() === 1, 'asks to sign in first');
  await snap('checkout_signed_out');
  // sign in with an email code, come back to checkout
  await p.click('.vqr a.btn'); await p.waitForSelector('[data-code-form]'); await snap('login');
  await p.fill('[data-code-form] input[name=email]', 'khach@example.com'); await p.click('[data-code-form] button');
  await p.waitForSelector('[data-verify-form]:not([hidden])'); await p.fill('[data-verify-form] input', '123456'); await p.click('[data-verify-form] button');
  await p.waitForURL(/checkout/); await p.waitForSelector('.payform');
  await snap('checkout_form');
  // validation: consent, then a bad phone (server says no), then good
  await p.click('.payform button[type=submit]'); assert((await p.textContent('.perr')).includes('đồng ý'), 'consent required');
  await p.fill('[name=name]', 'Nguyễn Văn A'); await p.fill('[name=phone]', '12345'); await p.fill('[name=address]', '12 Lý Thường Kiệt, Hoàn Kiếm'); await p.fill('[name=province]', 'Hà Nội');
  await p.check('[name=consent]'); await p.click('.payform button[type=submit]');
  await p.waitForSelector('.perr:not([hidden])'); assert((await p.textContent('.perr')).includes('10 số'), 'server phone error shown in Vietnamese');
  await p.fill('[name=phone]', '0901234567'); await p.click('.payform button[type=submit]');
  await p.waitForURL(/account\?order=100001/);
  assert(created && created.consent === true && created.lang === 'vi', 'create-order got consent and lang');
  assert(JSON.stringify(created.items) === JSON.stringify([{ sku: 'KEY-MILO', qty: 2 }, { sku: 'DIG-WALL', qty: 1 }]), 'create-order got only payable SKUs: ' + JSON.stringify(created.items));
  assert(!('total' in created) && !JSON.stringify(created).includes('price'), 'browser sends no prices');
  // order page after payOS returns
  await p.waitForSelector('.dl a'); await snap('order_paid');
  const op = await p.textContent('[data-view]');
  assert(op.includes('BH-100001') && op.includes('đang đóng gói') && op.includes('189.000'), 'order page shows code, status, total');
  const left = await p.evaluate(() => JSON.parse(localStorage.getItem('bh_cart')).map((i) => i.sku));
  assert(left.includes('KEY-VIV') && left.includes('lie-or-not') && !left.includes('KEY-MILO') && !left.includes('phone-wallpapers'), 'paid items left the cart, others stay: ' + left);
  // account home
  await p.goto(base + 'account.html'); await p.waitForSelector('.orders'); await snap('account');
  assert((await p.textContent('.orders')).includes('BH-100001'), 'order listed in account');
  // owner page
  await p.goto(base + 'admin.html'); await p.waitForSelector('.adm'); await snap('admin');
  await p.click('[data-go=shipped]'); await p.waitForSelector('.adm .perr:not([hidden])'); assert(true, 'shipping without tracking refused');
  await p.fill('[data-track]', 'GHN123456'); await p.click('[data-go=shipped]'); await p.waitForSelector('.okmsg'); assert(true, 'marked shipped with tracking');
  // English checkout still works and has legal links
  await p.goto('http://127.0.0.1:8765/checkout.html'); await p.waitForSelector('.vqr'); assert((await p.textContent('.vqr')).includes('Pay by VietQR'), 'English VietQR box');
  assert(await p.locator('.shoplegal a[href="privacy"]').count() === 1, 'privacy link on checkout');
  await p.goto(base + 'privacy.html'); await snap('privacy');
  assert(errors.length === 0, 'no page errors ' + errors.join(' | '));
  console.log('catalog calls', cat);
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
