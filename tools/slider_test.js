// Browser test of the featured slider on the shop home. Serve site/ with: python3 tools/serve.py site 8765 ; then: node tools/slider_test.js OUTDIR
const { chromium, devices } = require('playwright');
const S = process.argv[2]; const ok = (c, m) => { console.log((c ? 'ok - ' : 'FAIL - ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const cur = p => p.$eval('.sl-card[data-pos="0"]', e => +e.dataset.i);
  // desktop
  let p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:8765/vi/shop'); await p.mouse.move(5, 880); await p.waitForTimeout(900);
  await p.screenshot({ path: S + '/sl_d1.png' });
  ok(await cur(p) === 0, 'starts on first product');
  await p.waitForTimeout(5300); ok(await cur(p) === 1, 'autoplay moved to product 2 after 5 s');
  await p.waitForTimeout(700); await p.screenshot({ path: S + '/sl_d2.png' });
  await p.click('.sl-next'); await p.waitForTimeout(700); ok(await cur(p) === 2, 'next arrow');
  await p.click('.sl-prev'); await p.waitForTimeout(700); ok(await cur(p) === 1, 'prev arrow');
  await p.click('.sl-card[data-pos="1"]', { force: true }); await p.waitForTimeout(700); ok(await cur(p) === 2 && p.url().endsWith('/vi/shop'), 'side card brings itself to the middle, no navigation');
  await p.click('.sl-play'); ok(await p.$eval('.sl-play', e => e.hasAttribute('data-paused') && e.getAttribute('aria-label').includes('Chạy')), 'pause button: paused state and label');
  await p.mouse.move(5, 880); await p.waitForTimeout(5600); ok(await cur(p) === 2, 'stays put while paused');
  await p.click('.sl-play'); await p.mouse.move(5, 880); await p.waitForTimeout(5600); ok(await cur(p) === 3, 'plays again');
  await p.hover('.sl-stage'); const h0 = await cur(p); await p.waitForTimeout(5600); ok(await cur(p) === h0, 'hover pauses autoplay');
  await p.focus('.sl-next'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(700); ok(await cur(p) === (h0 + 1) % 8, 'arrow key');
  ok(await p.$eval('.sl-titles', e => e.getAttribute('aria-live')) === 'polite', 'live region on user action');
  ok(await p.$$eval('.sl-title.on', e => e.length) === 1, 'one visible title');
  await p.click('.sl-card[data-pos="0"]'); await p.waitForLoadState('load'); ok(/product-/.test(p.url()), 'middle card opens the product: ' + new URL(p.url()).pathname);
  // mobile + swipe
  const c = await b.newContext({ ...devices['iPhone 13'] }); p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:8765/vi/shop'); await p.waitForTimeout(900); await p.screenshot({ path: S + '/sl_m1.png' });
  const box = await p.$eval('.sl-stage', e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await p.dispatchEvent('.sl-stage', 'pointerdown', { clientX: box.x + 100, clientY: box.y, pointerType: 'touch' });
  await p.dispatchEvent('.sl-stage', 'pointerup', { clientX: box.x - 60, clientY: box.y, pointerType: 'touch' });
  await p.waitForTimeout(700); ok(await cur(p) === 1, 'swipe left = next'); await p.screenshot({ path: S + '/sl_m2.png' });
  const ow = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth); ok(ow, 'no sideways page scroll on phone');
  // reduced motion
  const r = await b.newContext({ reducedMotion: 'reduce', viewport: { width: 1200, height: 800 } }); p = await r.newPage();
  await p.goto('http://127.0.0.1:8765/shop'); await p.mouse.move(5, 790); await p.waitForTimeout(5600);
  ok(await cur(p) === 0 && await p.$eval('.sl-play', e => e.hasAttribute('data-paused')), 'reduced motion: no autoplay, button shows play');
  // no JS
  const nj = await b.newContext({ javaScriptEnabled: false, viewport: { width: 1200, height: 800 } }); p = await nj.newPage();
  await p.goto('http://127.0.0.1:8765/shop'); await p.screenshot({ path: S + '/sl_nojs.png' });
  ok(await p.$$eval('.sl-card', e => e.filter(x => x.getBoundingClientRect().width > 100).length) >= 4, 'without JS the cards show as a row');
  for (const w of [1910, 1280, 390]) {
    const q = await b.newPage({ viewport: { width: w, height: 900 } }); await q.goto('http://127.0.0.1:8765/shop'); await q.waitForTimeout(800);
    const m = await q.evaluate(() => { const s = document.querySelector('.sl-stage'), c = document.querySelector('.sl-card[data-pos="0"]').getBoundingClientRect(), r = s.getBoundingClientRect();
      return { sl: s.scrollLeft, off: Math.abs((c.left + c.width / 2) - (r.left + r.width / 2)) }; });
    ok(m.sl === 0 && m.off < 4, `middle card centred on load at ${w}px (scrollLeft ${m.sl}, off ${m.off.toFixed(1)}px)`); await q.close();
  }
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await b.close();
})();
