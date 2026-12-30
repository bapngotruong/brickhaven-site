/* Brickhaven shop: cart and checkout flow, entirely in the browser.
   No payment is taken and nothing is sent anywhere: the cart and the last order summary live in localStorage.
   Checkout hands each group of items to the store that sells it (itch.io, Ko-fi, Shopee, TikTok Shop);
   while a store link is empty, it says "Checkout opens soon, no payment was taken". */
(function () {
  'use strict';
  var el = document.getElementById('shop-data'); if (!el) return;
  var D = JSON.parse(el.textContent), T = D.ui, ST = D.stores;
  var CART = 'bh_cart', LAST = 'bh_last_order';
  function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function cart() { return load(CART, []).filter(function (i) { return D.products[i.slug]; }); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function fmt(x) { return x == null ? T.price_soon : (x === 0 ? T.free : '$' + Number(x).toFixed(2)); }
  function f(s, o) { return s.replace(/\{(\w+)\}/g, function (_, k) { return o[k]; }); }
  function info(i) {   // product + variant view of a cart line
    var p = D.products[i.slug], v = p.variants[i.sku] || {};
    return {p: p, name: p.name + (v.name && v.name !== p.name ? ' · ' + v.name : ''), price: v.price !== undefined ? v.price : p.price,
            image: v.image || p.image, links: Object.keys(v.links || {}).length ? v.links : p.links};
  }
  function count() {
    var n = cart().reduce(function (a, i) { return a + i.qty; }, 0);
    document.querySelectorAll('[data-cart-count]').forEach(function (e) { e.textContent = n; });
  }
  function groups(items) {   // split by store
    var g = {}, order = ['itch', 'kofi', 'marketplace'];
    items.forEach(function (i) { var x = info(i), k = x.p.platform; (g[k] = g[k] || []).push({i: i, x: x}); });
    return order.filter(function (k) { return g[k]; }).map(function (k) { return {key: k, lines: g[k]}; });
  }
  function storeLinks(g) {   // [{store, href}] for a group; empty while the stores are not open
    var out = [], seen = {};
    g.lines.forEach(function (l) { Object.keys(l.x.links).forEach(function (s) { if (!seen[s]) { seen[s] = 1; out.push({store: s, href: l.x.links[s]}); } }); });
    return out;
  }
  function gname(k) { return k === 'marketplace' ? T.group_print : f(T.group, {store: ST[k]}); }
  function lineHtml(l, editable, idx) {
    var q = l.i.qty, pr = l.x.price;
    return '<li class="line"><img src="' + esc(l.x.image) + '" alt="" width="72" height="72"><div><a href="' + esc(l.x.p.url) + '">' + esc(l.x.name) + '</a>' +
      '<span class="lp">' + esc(fmt(pr)) + (pr ? ' ' + T.each : '') + '</span></div>' +
      (editable ? '<div class="lq"><button type="button" data-dec="' + idx + '" aria-label="-">−</button><span>' + q + '</span><button type="button" data-inc="' + idx + '" aria-label="+">+</button>' +
        '<button type="button" class="rm" data-rm="' + idx + '">' + T.remove + '</button></div>' : '<div class="lq">' + T.qty + ' ' + q + '</div>') + '</li>';
  }
  function subtotal(lines) {
    var s = 0, unknown = false;
    lines.forEach(function (l) { if (l.x.price == null) unknown = true; else s += l.x.price * l.i.qty; });
    return {s: s, unknown: unknown};
  }
  function idxOf(items, l) { return items.indexOf(l.i); }

  // ------------------------------------------------------------------ product page
  var prod = document.querySelector('.product');
  if (prod) {
    var slug = prod.getAttribute('data-slug'), main = prod.querySelector('.mainimg'), P = D.products[slug];
    prod.querySelectorAll('.thumb').forEach(function (b) { b.addEventListener('click', function () { main.src = b.getAttribute('data-img'); }); });
    prod.querySelectorAll('input[name=variant][type=radio]').forEach(function (r) {
      r.addEventListener('change', function () {
        if (r.getAttribute('data-img')) main.src = r.getAttribute('data-img');
        var v = P.variants[r.value], pe = prod.querySelector('[data-price]');
        if (v && v.price != null && P.platform === 'kofi' && pe) pe.textContent = fmt(v.price) + ' ' + (T.per_month || 'per month');
      });
    });
    function chosen() { var r = prod.querySelector('input[name=variant]:checked') || prod.querySelector('input[name=variant]'); return r ? r.value : slug; }
    function qty() { var q = prod.querySelector('input[name=qty]'); return q ? Math.max(1, Math.min(20, parseInt(q.value, 10) || 1)) : 1; }
    var add = prod.querySelector('[data-add]');
    if (add) add.addEventListener('click', function () {
      var c = cart(), sku = chosen(), q = qty(), hit = c.filter(function (i) { return i.slug === slug && i.sku === sku; })[0];
      if (hit) hit.qty = Math.min(20, hit.qty + q); else c.push({slug: slug, sku: sku, qty: q});
      save(CART, c); count(); var m = prod.querySelector('.addmsg'); if (m) m.hidden = false;
    });
    var direct = prod.querySelector('[data-direct]');
    if (direct) direct.addEventListener('click', function () {
      var href = direct.getAttribute('data-href');
      if (href) { window.open(href, '_blank', 'noopener'); return; }
      location.href = 'order?direct=' + encodeURIComponent(slug) + '&sku=' + encodeURIComponent(chosen()) + '&qty=' + qty();
    });
  }

  // ------------------------------------------------------------------ flow pages
  var flow = document.querySelector('.flow'), view = flow && flow.querySelector('[data-view]');
  function render() {
    if (!flow) return;
    var page = flow.getAttribute('data-page'), items = cart(), h = '';
    if (['cart', 'checkout', 'order', 'download', 'track', 'email'].indexOf(page) < 0) return;   // account / admin: assets/pay.js
    if (page === 'cart') {
      if (!items.length) h = '<p>' + T.empty + '</p><p><a class="btn" href="shop">' + T.continue + '</a></p>';
      else {
        groups(items).forEach(function (g) {
          var st = subtotal(g.lines);
          h += '<div class="group"><h2>' + esc(gname(g.key)) + '</h2><ul class="lines">' + g.lines.map(function (l) { return lineHtml(l, true, idxOf(items, l)); }).join('') + '</ul>' +
            '<p class="sub">' + T.subtotal + ': <b>' + (st.s || !st.unknown ? fmt(st.s) : T.price_soon) + '</b>' + (st.unknown && st.s ? ' + ' + T.price_soon : '') + '</p></div>';
        });
        h += '<p class="note">' + T.cart_note + '</p><p>' + (D.closed ? '' : '<a class="btn" href="checkout">' + T.to_checkout + '</a> ') + '<a class="btn ghost" href="shop">' + T.continue + '</a></p>';
      }
    }
    if (page === 'checkout' && D.closed) h = '<p>' + esc(D.closed) + '</p><p><a class="btn" href="cart">' + T.back_cart + '</a></p>';   // site.shop_closed
    else if (page === 'checkout') {
      if (!items.length) h = '<p>' + T.empty + '</p><p><a class="btn" href="shop">' + T.continue + '</a></p>';
      else {
        h = D.pay ? '<p>' + D.pay.ui.checkout_intro + '</p><div data-vietqr></div>' : '<p>' + T.checkout_intro + '</p>';
        groups(items).forEach(function (g) {
          var st = subtotal(g.lines);
          h += '<div class="group"><h2>' + esc(gname(g.key)) + '</h2><ul class="lines">' + g.lines.map(function (l) { return lineHtml(l, false); }).join('') + '</ul>' +
            '<p class="sub">' + T.subtotal + ': <b>' + (st.unknown && !st.s ? T.price_soon : fmt(st.s) + (st.unknown ? ' + ' + T.price_soon : '')) + '</b></p><p class="next">' + T['next_' + (g.key === 'marketplace' ? 'print' : g.key)] + '</p>' +
            (function (L) {   // pay right here, one button per store; no "Place order" step
              return L.length ? L.map(function (x) { return '<a class="btn" href="' + esc(x.href) + '" target="_blank" rel="noopener">' + f(T.pay_on, {store: ST[x.store]}) + '</a>'; }).join(' ')
                : (D.pay ? '' : '<div class="soonbox" role="status"><b>' + T.soon + '</b><p>' + f(T.soon_long, {store: g.key === 'marketplace' ? ST.marketplace : ST[g.key]}) + '</p></div>');
            })(storeLinks(g)) + '</div>';
        });
        h += '<p><a class="btn ghost" href="cart">' + T.back_cart + '</a></p>';
      }
    }
    if (page === 'order') {
      var qs = new URLSearchParams(location.search), o;
      if (qs.get('direct') && D.products[qs.get('direct')]) {   // support / membership button while Ko-fi is not set up
        var di = {slug: qs.get('direct'), sku: qs.get('sku') || qs.get('direct'), qty: Math.max(1, parseInt(qs.get('qty'), 10) || 1)}, dx = info(di);
        h = '<div class="soonbox" role="status"><b>' + T.soon + '</b><p>' + f(T.soon_long, {store: ST[dx.p.platform]}) + '</p></div>' +
          '<ul class="lines">' + lineHtml({i: di, x: dx}, false) + '</ul><p><a class="btn ghost" href="' + esc(dx.p.url) + '">← ' + esc(dx.p.name) + '</a></p>';
      } else if (!(o = load(LAST, null)) || !o.items || !o.items.length) h = '<p>' + T.no_order + '</p><p><a class="btn" href="shop">' + T.continue + '</a></p>';
      else {
        var its = o.items.filter(function (i) { return D.products[i.slug]; });
        h = '<p>' + T.order_intro + '</p><dl class="ref"><dt>' + T.ref + '</dt><dd>' + esc(o.ref) + '</dd><dt>' + T.date + '</dt><dd>' + esc(new Date(o.date).toLocaleDateString(D.lang === 'vi' ? 'vi-VN' : 'en-GB', {day: 'numeric', month: 'long', year: 'numeric'})) + '</dd></dl>';
        var hasDl = false, hasPrint = false;
        groups(its).forEach(function (g) {
          var L = storeLinks(g), st = subtotal(g.lines);
          if (g.key === 'kofi') hasDl = true; if (g.key === 'marketplace') hasPrint = true;
          h += '<div class="group"><h2>' + esc(gname(g.key)) + '</h2><ul class="lines">' + g.lines.map(function (l) { return lineHtml(l, false); }).join('') + '</ul>' +
            '<p class="sub">' + T.subtotal + ': <b>' + (st.unknown && !st.s ? T.price_soon : fmt(st.s) + (st.unknown ? ' + ' + T.price_soon : '')) + '</b></p>';
          if (L.length) h += L.map(function (x) { return '<a class="btn" href="' + esc(x.href) + '" target="_blank" rel="noopener">' + f(T.pay_on, {store: ST[x.store]}) + '</a>'; }).join(' ') + '<p class="note">' + f(T.opens, {store: L.map(function (x) { return ST[x.store]; }).join(' / ')}) + '</p>';
          else h += '<div class="soonbox" role="status"><b>' + T.soon + '</b><p>' + f(T.soon_long, {store: g.key === 'marketplace' ? ST.marketplace : ST[g.key]}) + '</p></div>';
          h += '</div>';
        });
        h += '<h2>' + T.next + '</h2><ul class="nextlinks">' + (hasDl ? '<li><a href="download">' + T.see_download + '</a></li>' : '') + (hasPrint ? '<li><a href="track">' + T.see_track + '</a></li>' : '') +
          '<li><a href="email-sample">' + T.see_email + '</a></li></ul><p><a class="btn ghost" href="cart">' + T.back_cart + '</a></p>';
      }
    }
    if (page === 'download') {
      var lo = load(LAST, null), dl = lo ? lo.items.filter(function (i) { return D.products[i.slug] && D.products[i.slug].platform === 'kofi'; }) : [];
      var kofi = ''; Object.keys(D.products).forEach(function (k) { if (!kofi && D.products[k].links.kofi) kofi = D.products[k].links.kofi; });
      h = '<p>' + T.dl_intro + '</p>' + (dl.length ? '<ul class="lines">' + dl.map(function (i) { return lineHtml({i: i, x: info(i)}, false); }).join('') + '</ul>' : '<p class="note">' + T.dl_none + '</p>') +
        (kofi ? '<p><a class="btn" href="' + esc(kofi) + '" target="_blank" rel="noopener">' + T.dl_kofi + '</a></p>' : '<div class="soonbox"><b>' + T.soon + '</b></div>');
      if (D.products['free-wallpaper']) h += '<h2>' + T.dl_free + '</h2><p><a href="' + esc(D.products['free-wallpaper'].url) + '">' + esc(D.products['free-wallpaper'].name) + '</a></p>';
    }
    if (page === 'track') {
      var to = load(LAST, null), pr2 = to ? to.items.filter(function (i) { return D.products[i.slug] && D.products[i.slug].platform === 'marketplace'; }) : [];
      h = '<p>' + T.tr_intro + '</p>' + (pr2.length ? '<ul class="lines">' + pr2.map(function (i) { return lineHtml({i: i, x: info(i)}, false); }).join('') + '</ul>' : '<p class="note">' + T.tr_none + '</p>') +
        '<div class="example"><span class="badge">' + T.example + '</span><ol class="steps">' + T.tr_steps.map(function (s, n) { return '<li class="' + (n === 0 ? 'done' : '') + '">' + esc(s) + '</li>'; }).join('') + '</ol></div>';
    }
    if (page === 'email') {
      var eo = load(LAST, null), ei = eo && eo.items.length ? eo.items.filter(function (i) { return D.products[i.slug]; }) : [{slug: Object.keys(D.products)[0], sku: Object.keys(D.products)[0], qty: 1}];
      var g2 = groups(ei), hasK = g2.some(function (g) { return g.key === 'kofi'; }), hasM = g2.some(function (g) { return g.key === 'marketplace'; });
      h = '<p class="soonbox">' + T.em_note + '</p><div class="email"><span class="badge">' + T.sample + '</span><p class="subj">' + T.em_subject + '</p><p>' + T.em_hi + '</p><p>' + T.em_body + '</p><ul>' +
        ei.map(function (i) { var x = info(i); return '<li>' + esc(x.name) + ' × ' + i.qty + ' · ' + esc(fmt(x.price)) + '</li>'; }).join('') + '</ul>' +
        (hasK ? '<p>' + T.em_dl + '</p>' : '') + (hasM ? '<p>' + T.em_print + '</p>' : '') + '<p>' + T.em_bye + '</p><p>' + T.em_sig + '</p></div>';
    }
    view.innerHTML = h; count();
    document.dispatchEvent(new Event('bh:render'));
  }
  if (view) view.addEventListener('click', function (e) {
    var t = e.target, c = cart(), i;
    if (t.hasAttribute('data-inc')) { i = +t.getAttribute('data-inc'); c[i].qty = Math.min(20, c[i].qty + 1); }
    else if (t.hasAttribute('data-dec')) { i = +t.getAttribute('data-dec'); c[i].qty -= 1; if (c[i].qty < 1) c.splice(i, 1); }
    else if (t.hasAttribute('data-rm')) { c.splice(+t.getAttribute('data-rm'), 1); }
    else if (t.hasAttribute('data-place')) {   // snapshot only; nothing leaves the browser
      var d = new Date(), ref = 'BH-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
      save(LAST, {ref: ref, date: d.toISOString(), items: c}); location.href = 'order'; return;
    } else return;
    save(CART, c); render();
  });
  render(); count();
})();

/* Featured slider on the shop home: arrows, dots, swipe, arrow keys, autoplay every 5 s.
   Autoplay pauses on hover, keyboard focus, touch (8 s), a hidden tab, and stays off with "reduce motion"; the pause button stops it for good. */
(function () {
  var z = document.querySelector('.sl'); if (!z) return;
  var cards = [].slice.call(z.querySelectorAll('.sl-card')), titles = [].slice.call(z.querySelectorAll('.sl-title')),
      dots = [].slice.call(z.querySelectorAll('.sl-dots button')), box = z.querySelector('.sl-titles'), play = z.querySelector('.sl-play'), N = cards.length;
  if (N < 2) return;
  z.classList.add('sl-on');
  var cur = 0, timer = null, stopped = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, hover = false, focus = false, touchUntil = 0;
  function show(i, dir, byUser) {
    var prev = cur; cur = (i + N) % N;
    box.style.setProperty('--dir', dir < 0 ? -1 : 1);
    box.setAttribute('aria-live', byUser ? 'polite' : 'off');
    cards.forEach(function (c, k) {
      var d = k - cur; if (d > N / 2) d -= N; if (d < -N / 2) d += N;
      c.setAttribute('data-pos', Math.abs(d) > 2 ? (d > 0 ? 3 : -3) : d);
      c.setAttribute('tabindex', d === 0 ? '0' : '-1'); c.setAttribute('aria-hidden', d === 0 ? 'false' : 'true');
    });
    titles.forEach(function (t, k) { t.classList.remove('out'); if (k === prev && prev !== cur) t.classList.add('out'); t.classList.toggle('on', k === cur); t.setAttribute('tabindex', k === cur ? '0' : '-1'); t.setAttribute('aria-hidden', k === cur ? 'false' : 'true'); });
    dots.forEach(function (b, k) { b.setAttribute('aria-current', k === cur ? 'true' : 'false'); });
  }
  function go(step, byUser) { show(cur + step, step, byUser); if (byUser) restart(); }
  function running() { return !stopped && !hover && !focus && Date.now() > touchUntil && !document.hidden; }
  function restart() { clearInterval(timer); timer = setInterval(function () { if (running()) show(cur + 1, 1, false); }, 5000); }
  function setPlay() { play.toggleAttribute('data-paused', stopped); play.setAttribute('aria-label', z.getAttribute(stopped ? 'data-play' : 'data-pause')); }
  z.querySelector('.sl-prev').addEventListener('click', function () { go(-1, true); });
  z.querySelector('.sl-next').addEventListener('click', function () { go(1, true); });
  play.addEventListener('click', function () { stopped = !stopped; focus = false; setPlay(); restart(); });
  dots.forEach(function (b) { b.addEventListener('click', function () { var i = +b.getAttribute('data-i'); if (i !== cur) show(i, i > cur ? 1 : -1, true); restart(); }); });
  cards.forEach(function (c) {   // a side card brings itself to the middle; only the middle card opens the product
    c.addEventListener('click', function (e) { var p = +c.getAttribute('data-pos'); if (moved || p !== 0) { e.preventDefault(); if (!moved) go(p, true); } });
  });
  z.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { go(-1, true); e.preventDefault(); }
    if (e.key === 'ArrowRight') { go(1, true); e.preventDefault(); }
  });
  z.addEventListener('mouseenter', function () { hover = true; }); z.addEventListener('mouseleave', function () { hover = false; });
  z.addEventListener('focusin', function (e) { focus = !!(e.target.matches && e.target.matches(':focus-visible')) && e.target !== play; });   // keyboard focus only, not a mouse click z.addEventListener('focusout', function (e) { if (!z.contains(e.relatedTarget)) focus = false; });
  var st = z.querySelector('.sl-stage'), x0 = null, moved = false;
  st.addEventListener('pointerdown', function (e) { x0 = e.clientX; moved = false; if (e.pointerType !== 'mouse') touchUntil = Date.now() + 8000; });
  st.addEventListener('pointerup', function (e) {
    if (x0 === null) return; var dx = e.clientX - x0; x0 = null;
    if (Math.abs(dx) > 40) { moved = true; go(dx < 0 ? 1 : -1, true); setTimeout(function () { moved = false; }, 0); }
  });
  st.addEventListener('dragstart', function (e) { e.preventDefault(); });
  st.scrollLeft = 0; st.addEventListener('scroll', function () { st.scrollLeft = 0; });   // the no-JS scroll row may have left an offset (scroll snap)
  show(0, 1, false); setPlay(); restart();
})();
