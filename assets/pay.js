/* Brickhaven shop: VietQR checkout, customer accounts and the owner's order page.
   Loaded only when site.pay (Supabase URL + public anon key) is filled in. The anon key is public by design:
   row level security lets a customer read only their own orders, and every write goes through the Edge Functions.
   Money never passes through this page: payOS shows the QR and the customer pays in their own banking app. */
(function () {
  'use strict';
  var el = document.getElementById('shop-data'); if (!el) return;
  var D = JSON.parse(el.textContent), P = D.pay; if (!P) return;
  var T = P.ui, VI = D.lang === 'vi', B = P.base || '';
  var sb = window.supabase && window.supabase.createClient ? window.supabase.createClient(P.url, P.key, {auth: {persistSession: true, detectSessionInUrl: true, flowType: 'pkce'}}) : null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function f(s, o) { return String(s).replace(/\{(\w+)\}/g, function (_, k) { return o[k] == null ? '' : o[k]; }); }
  function vnd(n) { return Number(n).toLocaleString('vi-VN') + 'đ'; }
  function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function cart() { return load('bh_cart', []).filter(function (i) { return D.products[i.slug]; }); }
  function skuOf(i) { var p = D.products[i.slug]; return p.variants[i.sku] ? i.sku : p.vsku; }
  function nameOf(i) { var p = D.products[i.slug], v = p.variants[i.sku]; return p.name + (v && v.name !== p.name ? ' · ' + v.name : ''); }
  function code(n) { return 'BH-' + n; }
  var NAMES = {};   // SKU -> name in this page's language (the server keeps English names)
  Object.keys(D.products).forEach(function (k) { var p = D.products[k]; if (p.vsku) NAMES[p.vsku] = p.name;
    Object.keys(p.variants).forEach(function (s) { var v = p.variants[s]; NAMES[s] = p.name + (v.name !== p.name ? ' · ' + v.name : ''); }); });
  function nm(l) { return NAMES[l.sku] || l.name; }
  function day(s) { return s ? new Date(s).toLocaleDateString(VI ? 'vi-VN' : 'en-GB', {day: 'numeric', month: 'short', year: 'numeric'}) : ''; }

  async function session() { if (!sb) return null; var r = await sb.auth.getSession(); return r.data.session; }
  async function call(name, body) {
    var s = await session();
    var r = await fetch(P.url + '/functions/v1/' + name, {method: body ? 'POST' : 'GET',
      headers: {'Content-Type': 'application/json', apikey: P.key, Authorization: 'Bearer ' + (s ? s.access_token : P.key)},
      body: body ? JSON.stringify(body) : undefined});
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) { var e2 = new Error(j.error || 'http_' + r.status); e2.info = j; throw e2; }
    return j;
  }
  var catP = null;
  function catalog() {
    if (!catP) {
      try { var c = JSON.parse(sessionStorage.getItem('bh_cat') || 'null'); if (c && Date.now() - c.at < 60000) catP = Promise.resolve(c.data); } catch (e) {}
      if (!catP) catP = call('catalog').then(function (d) { try { sessionStorage.setItem('bh_cat', JSON.stringify({at: Date.now(), data: d})); } catch (e) {} return d; });
    }
    return catP;
  }

  // ------------------------------------------------------------------ product page: the VND price of the chosen design
  var prod = document.querySelector('.product'), vEl = prod && prod.querySelector('[data-vnd]');
  if (vEl) {
    var slug = prod.getAttribute('data-slug');
    var show = function (cat) {
      var r = prod.querySelector('input[name=variant]:checked') || prod.querySelector('input[name=variant]');
      var it = cat.items[skuOf({slug: slug, sku: r ? r.value : slug})];
      if (!it || it.price == null) { vEl.hidden = true; return; }
      vEl.querySelector('b').textContent = it.in_stock ? vnd(it.price) : vnd(it.price) + ' · ' + T.out;
      vEl.hidden = false;
      var pe = prod.querySelector('[data-price]'); if (pe && pe.getAttribute('data-usd') === '') pe.hidden = true;   // no USD price: the VND one is enough
    };
    catalog().then(function (cat) { show(cat); prod.querySelectorAll('input[name=variant]').forEach(function (r) { r.addEventListener('change', function () { show(cat); }); }); }).catch(function () {});
  }

  // ------------------------------------------------------------------ checkout: the VietQR box
  function errText(e, lines) {
    var k = 'err_' + (e.message || 'generic'), item = '';
    if (e.info && e.info.sku) lines.forEach(function (l) { if (l.sku === e.info.sku) item = l.name; });
    return f(T[k] || T.err_generic, {item: item || (e.info && e.info.sku) || ''});
  }
  async function vietqr(box) {
    var cat; try { cat = await catalog(); } catch (e) { box.innerHTML = ''; return; }
    var lines = [], skipped = [];
    cart().forEach(function (i) {
      var p = D.products[i.slug], s = skuOf(i), it = s && cat.items[s];
      if (it && it.price != null && it.in_stock && (p.category === 'digital' || p.category === 'print' || it.kind === 'tip')) lines.push({sku: s, name: nameOf(i), qty: it.kind === 'digital' ? 1 : i.qty, price: it.price, kind: it.kind});
      else if (p.category === 'digital' || p.category === 'print') skipped.push(nameOf(i) + (it && !it.in_stock ? ' (' + T.out + ')' : ''));
    });
    if (!lines.length) { box.innerHTML = skipped.length ? '<div class="group vqr"><h2>' + esc(T.group) + '</h2><p class="hint">' + esc(T.not_vqr) + ': ' + esc(skipped.join(', ')) + '</p></div>' : ''; return; }
    var sub = 0, psub = 0; lines.forEach(function (l) { sub += l.qty * l.price; if (l.kind === 'print') psub += l.qty * l.price; });
    var ship = psub > 0 && psub < cat.free_ship_from ? cat.ship_fee : 0, total = sub + ship, hasPrint = psub > 0, s = await session();
    var h = '<div class="group vqr"><h2>' + esc(T.group) + '</h2><p class="hint">' + esc(T.group_note) + '</p><ul class="lines vlines">' +
      lines.map(function (l) { return '<li><span>' + esc(l.name) + ' × ' + l.qty + '</span><b>' + vnd(l.qty * l.price) + '</b></li>'; }).join('') +
      (hasPrint ? '<li><span>' + esc(T.shipping) + '</span><b>' + (ship ? vnd(ship) : esc(T.ship_free)) + '</b></li>' : '') +
      '<li class="tot"><span>' + esc(T.total) + '</span><b>' + vnd(total) + '</b></li></ul>' +
      (hasPrint ? '<p class="hint">' + esc(f(T.free_from, {amount: vnd(cat.free_ship_from)})) + '</p>' : '') +
      (skipped.length ? '<p class="hint">' + esc(T.not_vqr) + ': ' + esc(skipped.join(', ')) + '</p>' : '');
    if (!s) {
      h += '<p>' + esc(T.login_first) + '</p><p><a class="btn" href="account?next=checkout">' + esc(T.login_btn) + '</a></p><p class="hint">' + esc(T.intl) + '</p></div>';
      box.innerHTML = h; return;
    }
    var fld = function (n, label, type, auto, extra) { return '<label class="fld">' + esc(label) + '<input name="' + n + '" type="' + (type || 'text') + '" autocomplete="' + auto + '"' + (extra || '') + '></label>'; };
    h += '<form class="payform" novalidate>' + (hasPrint ? '<fieldset><legend>' + esc(T.ship_title) + '</legend>' +
        fld('name', T.name, 'text', 'name', ' required maxlength="80"') + fld('phone', T.phone, 'tel', 'tel', ' required inputmode="tel" maxlength="20"') +
        fld('address', T.address, 'text', 'street-address', ' required maxlength="300"') + fld('province', T.province, 'text', 'address-level1', ' required maxlength="60"') +
        '<label class="fld">' + esc(T.note) + '<textarea name="note" maxlength="300" rows="2"></textarea></label></fieldset>' : '') +
      '<label class="consent"><input type="checkbox" name="consent"> <span>' + f(esc(T.consent), {terms: '<a href="terms" target="_blank">' + esc(D.lang === 'vi' ? 'điều khoản' : 'terms') + '</a>', privacy: '<a href="privacy" target="_blank">' + esc(D.lang === 'vi' ? 'chính sách bảo mật' : 'privacy policy') + '</a>'}) + '</span></label>' +
      '<p class="perr" role="alert" hidden></p><button type="submit" class="btn">' + esc(f(T.pay_btn, {amount: vnd(total)})) + '</button><p class="hint">' + esc(T.redirect) + '</p></form><p class="hint">' + esc(T.intl) + '</p></div>';
    box.innerHTML = h;
    var form = box.querySelector('form'), err = box.querySelector('.perr'), btn = form.querySelector('button');
    form.addEventListener('submit', async function (ev) {
      ev.preventDefault(); err.hidden = true;
      var v = function (n) { var x = form.elements[n]; return x ? x.value : ''; };
      if (!form.elements.consent.checked) { err.textContent = T.err_consent; err.hidden = false; return; }
      btn.disabled = true; btn.textContent = T.paying;
      try {
        var r = await call('create-order', {lang: D.lang, consent: true, items: lines.map(function (l) { return {sku: l.sku, qty: l.qty}; }),
          shipping: hasPrint ? {name: v('name'), phone: v('phone'), address: v('address'), province: v('province'), note: v('note')} : undefined});
        save('bh_pending', {order: r.order_code, skus: lines.map(function (l) { return l.sku; })});
        location.href = r.checkout_url;
      } catch (e) {
        err.textContent = errText(e, lines); err.hidden = false; btn.disabled = false; btn.textContent = f(T.pay_btn, {amount: vnd(total)});
        if (e.message === 'out_of_stock' || e.message === 'no_price') { catP = null; try { sessionStorage.removeItem('bh_cat'); } catch (x) {} }
      }
    });
  }
  var vbox = document.querySelector('[data-vietqr]');
  if (vbox) vietqr(vbox);   // shop.js (earlier in the page) has already drawn the checkout
  document.addEventListener('bh:render', function () { var b = document.querySelector('[data-vietqr]'); if (b) vietqr(b); });

  // ------------------------------------------------------------------ account page
  var flow = document.querySelector('.flow'), page = flow && flow.getAttribute('data-page'), view = flow && flow.querySelector('[data-view]');
  var qs = new URLSearchParams(location.search);

  function clearPaid(order) {   // take what was just paid out of the cart
    var pend = load('bh_pending', null); if (!pend || pend.order !== order) return;
    var set = {}; pend.skus.forEach(function (s) { set[s] = 1; });
    save('bh_cart', cart().filter(function (i) { return !set[skuOf(i)]; })); localStorage.removeItem('bh_pending');
    document.querySelectorAll('[data-cart-count]').forEach(function (e) { e.textContent = cart().reduce(function (a, i) { return a + i.qty; }, 0); });
  }

  function loginView(msg) {
    var mode = qs.get('mode') === 'password' ? 'password' : 'code';
    var h = (msg ? '<p class="okmsg" role="status">' + esc(msg) + '</p>' : '') + '<div class="authbox">' +
      (P.google ? '<button type="button" class="btn google" data-google>' + esc(T.google) + '</button><p class="or"><span>' + esc(T.or) + '</span></p>' : '');   // site.pay.google: only once Google sign-in is set up in Supabase
    if (mode === 'code') h += '<form data-code-form><label class="fld">' + esc(T.email) + '<input type="email" name="email" autocomplete="email" required></label><button class="btn" type="submit">' + esc(T.send_code) + '</button></form>' +
      '<form data-verify-form hidden><p class="hint" data-sent></p><label class="fld">' + esc(T.code) + '<input name="token" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required></label><button class="btn" type="submit">' + esc(T.verify) + '</button></form>' +
      '<p><a href="?mode=password' + (qs.get('next') ? '&next=' + encodeURIComponent(qs.get('next')) : '') + '">' + esc(T.with_password) + '</a></p>';
    else h += '<form data-pw-form><label class="fld">' + esc(T.email) + '<input type="email" name="email" autocomplete="email" required></label>' +
      '<label class="fld">' + esc(T.password) + '<input type="password" name="password" autocomplete="current-password" minlength="8" required></label>' +
      '<button class="btn" type="submit" data-act="in">' + esc(T.signin) + '</button> <button class="btn ghost" type="submit" data-act="up">' + esc(T.signup) + '</button> <button class="linkbtn" type="submit" data-act="reset">' + esc(T.forgot) + '</button></form>' +
      '<p><a href="?' + (qs.get('next') ? 'next=' + encodeURIComponent(qs.get('next')) : '') + '">' + esc(T.with_code) + '</a></p>';
    h += '<p class="perr" role="alert" hidden></p></div>';
    view.innerHTML = h;
    var err = view.querySelector('.perr'), fail = function (e) { err.textContent = f(T.err_auth, {msg: e.message || e}); err.hidden = false; };
    var back = location.origin + location.pathname + (qs.get('next') ? '?next=' + encodeURIComponent(qs.get('next')) : '');
    var gb = view.querySelector('[data-google]');
    if (gb) gb.addEventListener('click', async function () {
      var r = await sb.auth.signInWithOAuth({provider: 'google', options: {redirectTo: back}}); if (r.error) fail(r.error);
    });
    var cf = view.querySelector('[data-code-form]');
    if (cf) {
      var vf = view.querySelector('[data-verify-form]'), email = '';
      cf.addEventListener('submit', async function (e) {
        e.preventDefault(); err.hidden = true; email = cf.elements.email.value.trim();
        var r = await sb.auth.signInWithOtp({email: email, options: {shouldCreateUser: true, emailRedirectTo: back}});
        if (r.error) return fail(r.error);
        cf.hidden = true; vf.hidden = false; vf.querySelector('[data-sent]').textContent = f(T.code_sent, {email: email}); vf.elements.token.focus();
      });
      vf.addEventListener('submit', async function (e) {
        e.preventDefault(); err.hidden = true;
        var r = await sb.auth.verifyOtp({email: email, token: vf.elements.token.value.trim(), type: 'email'});
        if (r.error) return fail(r.error); route();
      });
    }
    var pf = view.querySelector('[data-pw-form]');
    if (pf) pf.addEventListener('submit', async function (e) {
      e.preventDefault(); err.hidden = true;
      var act = (e.submitter && e.submitter.getAttribute('data-act')) || 'in', em = pf.elements.email.value.trim(), pw = pf.elements.password.value, r;
      if (act === 'reset') { r = await sb.auth.resetPasswordForEmail(em, {redirectTo: location.origin + location.pathname + '?reset=1'}); if (r.error) return fail(r.error); return loginView(f(T.reset_sent, {email: em})); }
      r = act === 'up' ? await sb.auth.signUp({email: em, password: pw, options: {emailRedirectTo: back}}) : await sb.auth.signInWithPassword({email: em, password: pw});
      if (r.error) return fail(r.error);
      if (act === 'up' && !r.data.session) return loginView(f(T.code_sent, {email: em}));
      route();
    });
  }

  function statusText(s) { return T['st_' + s] || s; }

  async function orderView(s, oc) {
    view.innerHTML = '<p class="hint">' + esc(T.checking) + '</p>';
    var r; try { r = await call('my-order', {order_code: oc}); } catch (e) { view.innerHTML = '<p class="perr">' + esc(T.err_generic) + '</p>'; return; }
    var o = r.order, paid = ['paid', 'processing', 'shipped', 'completed'].indexOf(o.status) >= 0;
    if (paid) clearPaid(o.order_code);
    var h = (qs.get('cancel') && !paid ? '<div class="soonbox" role="status">' + esc(T.cancelled_note) + '</div>' : '') +
      '<div class="group"><h2>' + esc(T.order) + ' ' + esc(code(o.order_code)) + '</h2><dl class="ref"><dt>' + esc(T.placed) + '</dt><dd>' + esc(day(o.created_at)) + '</dd><dt>' + esc(T.status) + '</dt><dd><b>' + esc(statusText(o.status)) + '</b></dd>' +
      (o.tracking ? '<dt>' + esc(T.tracking) + '</dt><dd>' + esc(o.tracking) + '</dd>' : '') + '</dl>' + (o.late_payment ? '<p class="hint">' + esc(T.late) + '</p>' : '') +
      '<ul class="lines vlines">' + o.order_items.map(function (l) { return '<li><span>' + esc(nm(l)) + ' × ' + l.qty + '</span><b>' + vnd(l.qty * l.unit_price) + '</b></li>'; }).join('') +
      (o.has_print ? '<li><span>' + esc(T.shipping) + '</span><b>' + (o.shipping ? vnd(o.shipping) : esc(T.ship_free)) + '</b></li>' : '') + '<li class="tot"><span>' + esc(T.total) + '</span><b>' + vnd(o.total) + '</b></li></ul>';
    if (o.status === 'pending' && o.checkout_url && new Date(o.expires_at) > new Date()) h += '<p><a class="btn" href="' + esc(o.checkout_url) + '">' + esc(T.pay_now) + '</a></p>';
    if (r.downloads && r.downloads.length) h += '<h3>' + esc(T.downloads) + '</h3><ul class="dl">' + r.downloads.map(function (d) { return '<li><a class="btn" href="' + esc(d.url) + '">' + esc(d.file) + '</a></li>'; }).join('') + '</ul><p class="hint">' + esc(f(T.link_hours, {h: r.link_hours})) + '</p>';
    if (o.has_print && o.ship_address) h += '<p class="hint">' + esc([o.ship_name, o.ship_phone, o.ship_address, o.ship_province].filter(Boolean).join(' · ')) + '</p>';
    h += '</div><p><a class="btn ghost" href="account">← ' + esc(T.my_orders) + '</a></p>';
    view.innerHTML = h;
  }

  async function homeView(s, msg) {
    var r = await sb.from('orders').select('order_code, status, total, created_at').order('created_at', {ascending: false}).limit(50);
    var os = (r.data || []).filter(function (o) { return o.status !== 'expired' || Date.now() - new Date(o.created_at) < 864e5; });
    var h = (msg ? '<p class="okmsg" role="status">' + esc(msg) + '</p>' : '') + '<p class="who">' + esc(f(T.signed_in_as, {email: s.user.email})) + ' · <button type="button" class="linkbtn" data-out>' + esc(T.signout) + '</button></p>' +
      '<h2>' + esc(T.my_orders) + '</h2>' + (os.length ? '<ul class="orders">' + os.map(function (o) {
        return '<li><a href="?order=' + o.order_code + '"><b>' + esc(code(o.order_code)) + '</b> <span>' + esc(day(o.created_at)) + '</span> <span class="st st-' + esc(o.status) + '">' + esc(statusText(o.status)) + '</span> <b>' + vnd(o.total) + '</b></a></li>';
      }).join('') + '</ul>' : '<p>' + esc(T.no_orders) + '</p>') + '<p><a class="btn ghost" href="shop">' + esc(T.back_shop) + '</a></p>' +
      '<details class="danger"><summary>' + esc(T.delete) + '</summary><p class="hint">' + esc(T.delete_confirm) + '</p><input name="confirm" autocomplete="off"> <button type="button" class="btn ghost" data-del>' + esc(T.delete) + '</button><p class="perr" role="alert" hidden></p></details>';
    view.innerHTML = h;
    view.querySelector('[data-out]').addEventListener('click', async function () { await sb.auth.signOut(); route(); });
    view.querySelector('[data-del]').addEventListener('click', async function () {
      var err = view.querySelector('.danger .perr');
      if (view.querySelector('.danger input').value.trim().toUpperCase() !== 'DELETE') { err.textContent = T.delete_confirm; err.hidden = false; return; }
      try { await call('delete-account', {}); await sb.auth.signOut(); loginView(T.deleted); }
      catch (e) { err.textContent = e.message === 'open_orders' ? T.delete_open : T.err_generic; err.hidden = false; }
    });
  }

  function passwordView() {
    view.innerHTML = '<form data-newpw><label class="fld">' + esc(T.new_password) + '<input type="password" name="pw" minlength="8" autocomplete="new-password" required></label><button class="btn" type="submit">' + esc(T.save_password) + '</button><p class="perr" role="alert" hidden></p></form>';
    var fm = view.querySelector('form');
    fm.addEventListener('submit', async function (e) {
      e.preventDefault(); var r = await sb.auth.updateUser({password: fm.elements.pw.value});
      if (r.error) { var er = fm.querySelector('.perr'); er.textContent = f(T.err_auth, {msg: r.error.message}); er.hidden = false; return; }
      history.replaceState(null, '', location.pathname); route(T.password_saved);
    });
  }

  async function route(msg) {
    if (!sb) { view.innerHTML = '<p>' + esc(T.closed) + '</p>'; return; }
    var s = await session();
    if (page === 'account') {
      if (!s) return loginView(msg);
      if (qs.get('reset')) return passwordView();
      if (qs.get('next') && /^[a-z-]+(\.html)?$/.test(qs.get('next'))) { location.replace(qs.get('next')); return; }
      if (qs.get('order')) return orderView(s, Number(qs.get('order')));
      return homeView(s, msg);
    }
    if (page === 'admin') {
      if (!s) { location.replace('account?next=admin'); return; }
      return adminView();
    }
  }
  if (sb && (page === 'account' || page === 'admin')) {
    sb.auth.onAuthStateChange(function (ev) { if (ev === 'PASSWORD_RECOVERY') passwordView(); });
    route();
  }

  // ------------------------------------------------------------------ owner page
  var NEXT = {processing: [['shipped', 'adm_ship'], ['cancelled', 'adm_cancel']], paid: [['shipped', 'adm_ship'], ['cancelled', 'adm_cancel']],
              shipped: [['completed', 'adm_done'], ['refunded', 'adm_refund']], completed: [['refunded', 'adm_refund']], pending: [['cancelled', 'adm_cancel']]};
  async function adminView(filter, msg) {
    var r; try { r = await call('admin-orders', {action: 'list', status: filter || undefined}); }
    catch (e) { view.innerHTML = '<p class="perr">' + esc(e.message === 'forbidden' ? T.adm_forbidden : T.err_generic) + '</p>'; return; }
    var opts = ['', 'processing', 'shipped', 'completed', 'pending', 'cancelled', 'refunded', 'expired'];
    var h = (msg ? '<p class="okmsg" role="status">' + esc(msg) + '</p>' : '') + '<p><label>' + esc(T.adm_filter) + ' <select data-filter>' + opts.map(function (o) { return '<option value="' + o + '"' + (o === (filter || '') ? ' selected' : '') + '>' + esc(o ? statusText(o) : T.adm_all) + '</option>'; }).join('') + '</select></label></p>';
    h += r.orders.map(function (o) {
      var acts = (NEXT[o.status] || []).map(function (a) { return '<button type="button" class="btn' + (a[0] === 'shipped' || a[0] === 'completed' ? '' : ' ghost') + '" data-go="' + a[0] + '" data-oc="' + o.order_code + '">' + esc(T[a[1]]) + '</button>'; }).join(' ');
      return '<div class="group adm"><h2>' + esc(code(o.order_code)) + ' · ' + esc(statusText(o.status)) + ' · ' + vnd(o.total) + '</h2><p class="hint">' + esc(day(o.created_at)) + ' · ' + esc(o.email || '') + (o.late_payment ? ' · ' + esc(T.late) : '') + '</p>' +
        '<ul>' + o.order_items.map(function (l) { return '<li>' + esc(l.sku) + ' × ' + l.qty + ' · ' + vnd(l.unit_price) + '</li>'; }).join('') + '</ul>' +
        (o.has_print ? '<p>' + esc([o.ship_name, o.ship_phone, o.ship_address, o.ship_province].filter(Boolean).join(' · ')) + (o.note ? '<br><i>' + esc(o.note) + '</i>' : '') + '</p>' : '') +
        (o.tracking ? '<p>' + esc(T.adm_tracking) + ': ' + esc(o.tracking) + '</p>' : '') +
        (acts ? ((NEXT[o.status] || []).some(function (a) { return a[0] === 'shipped'; }) ? '<label class="fld">' + esc(T.adm_tracking) + '<input data-track="' + o.order_code + '" maxlength="60"></label>' : '') + '<p>' + acts + '</p>' : '') +
        ((NEXT[o.status] || []).some(function (a) { return a[0] === 'cancelled'; }) && o.status !== 'pending' ? '<p class="hint">' + esc(T.adm_cancel_note) + '</p>' : '') + '<p class="perr" role="alert" hidden></p></div>';
    }).join('');
    view.innerHTML = h;
    view.querySelector('[data-filter]').addEventListener('change', function (e) { adminView(e.target.value); });
    view.querySelectorAll('[data-go]').forEach(function (b) {
      b.addEventListener('click', async function () {
        var oc = Number(b.getAttribute('data-oc')), t = view.querySelector('[data-track="' + oc + '"]'), err = b.closest('.adm').querySelector('.perr');
        b.disabled = true;
        try { await call('admin-orders', {action: 'update', order_code: oc, status: b.getAttribute('data-go'), tracking: t ? t.value : ''}); adminView(filter, T.adm_saved); }
        catch (e) { err.textContent = e.message === 'tracking' ? T.adm_tracking + '?' : T.err_generic + ' (' + e.message + ')'; err.hidden = false; b.disabled = false; }
      });
    });
  }
})();
