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
      'DIG-WALL': { price: 90300, kind: 'digital', in_stock: true }, 'DIG-BUNDLE': { price: 257800, kind: 'digital', in_stock: true },
      'DIG-CARDS': { price: 147900, kind: 'digital', in_stock: true }, 'TIP-COFFEE': { price: 97898, kind: 'tip', in_stock: true } } }); }
    if (path.endsWith('/auth/v1/otp')) return J({});
    if (path.endsWith('/auth/v1/verify')) return J(sess());
    if (path.endsWith('/auth/v1/user')) return J(user);
    if (path.endsWith('/auth/v1/logout')) return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } });
    if (path.endsWith('/rest/v1/orders')) return J(created ? [{ order_code: 100001, status: 'completed', total: 348100, created_at: new Date().toISOString() }] : []);
    if (path.endsWith('/functions/v1/create-order')) {
      const body = JSON.parse(r.postData());
      if (body.shipping) return J({ error: 'no shipping for downloads' }, 400);
      created = body; return J({ order_code: 100001, checkout_url: 'http://127.0.0.1:8765/vi/account?order=100001', total: 348100 });
    }
    if (path.endsWith('/functions/v1/my-order')) return J({ link_hours: 24, downloads: [{ sku: 'DIG-WALL', name: 'Wallpaper Pack', file: 'brickhaven_wallpapers.zip', url: 'https://test.supabase.co/storage/v1/object/sign/digital/x.zip?token=t' }],
      order: { order_code: 100001, status: 'completed', has_print: false, subtotal: 348100, shipping: 0, total: 348100, tracking: null, created_at: new Date().toISOString(), late_payment: false,
        order_items: [{ sku: 'DIG-WALL', name: 'Wallpaper Pack', kind: 'digital', qty: 1, unit_price: 90300 }, { sku: 'DIG-BUNDLE', name: 'Brickhaven Digital Bundle', kind: 'digital', qty: 1, unit_price: 257800 }] } });
    if (path.endsWith('/functions/v1/admin-orders')) {
      const body = JSON.parse(r.postData());
      if (body.action === 'update') return J(body.tracking || body.status !== 'shipped' ? { ok: true } : { error: 'tracking' }, body.tracking || body.status !== 'shipped' ? 200 : 400);
      return J({ orders: [{ order_code: 100001, status: 'processing', email: 'khach@example.com', has_print: true, subtotal: 159000, shipping: 30000, total: 189000, created_at: new Date().toISOString(),
        ship_name: 'Nguyễn Văn A', ship_phone: '0901234567', ship_address: '12 Lý Thường Kiệt', ship_province: 'Hà Nội', note: 'Gói kỹ giúp mình', order_items: [{ sku: 'KEY-MILO', name: 'x', qty: 2, unit_price: 60000 }] }] });
    }
    console.log('unmocked', r.method(), path); return J({ error: 'unmocked' }, 404);
  });
  const base = 'http://127.0.0.1:8765/vi/';
  // product pages show the VND price, per design (printed goods and the game are off sale: downloads only)
  await p.goto(base + 'product-phone-wallpapers.html'); await p.waitForSelector('[data-vnd]:not([hidden])');
  assert((await p.textContent('[data-vnd] b')).includes('90.300'), 'wallpaper shows 90.300đ'); await p.click('[data-add]');
  await p.goto(base + 'product-digital-bundle.html'); await p.waitForSelector('[data-vnd]:not([hidden])');
  assert((await p.textContent('[data-vnd] b')).includes('257.800'), 'bundle shows 257.800đ'); await p.click('[data-add]');
  await p.goto(base + 'product-coffee.html'); await p.waitForSelector('[data-vnd]:not([hidden])');
  assert((await p.textContent('[data-vnd] b')).includes('97.898'), 'coffee shows 97.898đ'); await p.fill('input[name=qty]', '2'); await p.click('[data-add]');
  await p.goto(base + 'product-digital-stickers.html'); await p.click('[data-add]');   // not in the server catalog: not payable by VietQR
  await snap('product');
  // checkout, signed out
  await p.goto(base + 'checkout.html'); await p.waitForSelector('.vqr');
  const box = await p.textContent('.vqr');
  assert(box.includes('543.896'), 'total 90.300 + 257.800 + 2×97.898 = 543.896đ, no shipping');
  assert(box.includes('Chưa mua được bằng VietQR'), 'item missing from the catalog listed as not payable');
  assert(await p.locator('.vqr a[href="account?next=checkout"]').count() === 1, 'asks to sign in first');
  await snap('checkout_signed_out');
  // sign in with an email code (no Google button while Google sign-in is off), come back to checkout
  await p.click('.vqr a.btn'); await p.waitForSelector('[data-code-form]'); await snap('login');
  assert(await p.locator('[data-google]').count() === 0, 'no Google button while site.pay.google is off');
  await p.fill('[data-code-form] input[name=email]', 'khach@example.com'); await p.click('[data-code-form] button');
  await p.waitForSelector('[data-verify-form]:not([hidden])'); await p.fill('[data-verify-form] input', '123456'); await p.click('[data-verify-form] button');
  await p.waitForURL(/checkout/); await p.waitForSelector('.payform');
  await snap('checkout_form');
  assert(await p.locator('.payform [name=address]').count() === 0, 'no delivery address for downloads');
  // consent first, then pay
  await p.click('.payform button[type=submit]'); assert((await p.textContent('.perr')).includes('đồng ý'), 'consent required');
  await p.check('[name=consent]'); await p.click('.payform button[type=submit]');
  await p.waitForURL(/account\?order=100001/);
  assert(created && created.consent === true && created.lang === 'vi', 'create-order got consent and lang');
  const skus = created.items.map((i) => i.sku + 'x' + i.qty).sort().join(',');
  assert(skus === 'DIG-BUNDLEx1,DIG-WALLx1,TIP-COFFEEx2', 'create-order got only payable SKUs: ' + JSON.stringify(created.items));
  assert(!('total' in created) && !JSON.stringify(created).includes('price'), 'browser sends no prices');
  // order page after payOS returns
  await p.waitForSelector('.dl a'); await snap('order_paid');
  const op = await p.textContent('[data-view]');
  assert(op.includes('BH-100001') && op.includes('348.100'), 'order page shows code and total');
  const left = await p.evaluate(() => JSON.parse(localStorage.getItem('bh_cart')).map((i) => i.sku || i.slug));
  assert(left.includes('digital-stickers') && !left.includes('phone-wallpapers') && !left.includes('digital-bundle') && !left.includes('coffee'), 'paid items left the cart, others stay: ' + left);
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
