"""Shop pages for the Brickhaven Tales website (called from build.py for each language).

The website is only a shop window. It never takes payment and never collects customer data:
- the cart lives in the visitor's browser (localStorage, see assets/shop.js);
- checkout sends the visitor to the store that sells the item (itch.io, Ko-fi, Shopee, TikTok Shop);
- while a store link is empty, checkout stops at a page that says no payment was taken.
Store links: site.json (site.game.itch, site.shop.*). Per-product links: data/shop.json ("links").
While site.shop_enabled is false the pages are still built (reachable by direct link) with noindex,
and Shop stays out of the menu (build.py)."""
import json, re, os, html
from datetime import datetime

E = html.escape
EN = {
    'shop': 'Shop', 'cart': 'Cart', 'checkout': 'Checkout', 'order': 'Order summary', 'download': 'Your downloads', 'track': 'Track a printed order', 'email': 'Sample confirmation email',
    'banner_alt': 'The Brickhaven Shop: the six characters of Brickhaven Tales on product cards',
    'title': 'The Brickhaven Shop', 'intro': 'Wallpapers, stickers and character cards from the town where every lie becomes a block.',
    'browse': 'Browse the shop', 'see_all': 'See all', 'view': 'View',
    'sl': {'label': 'Featured products', 'prev': 'Previous product', 'next': 'Next product', 'pause': 'Pause the slideshow', 'play': 'Play the slideshow',
           'goto': 'Show product {n}', 'view': 'See this'},
    'photo': 'Show photo: {name}', 'from': 'from {price}', 'need_js': 'JavaScript is needed for the cart.', 'closed': 'The shop is closed for now. You can still look around, but nothing can be bought at the moment.', 'need_js_page': 'JavaScript is needed here.',
    'soon_note': 'Payment opens soon. You can look around and fill a cart already; downloads, tips and memberships will be paid on Ko-fi once the store is live. This website never takes payment and never asks for your name, email or address.',
    'how_title': 'How buying works', 'how': [
        'Add things to your cart. The cart is saved only in this browser.',
        'At checkout you are sent to Ko-fi, which sells the downloads, tips and memberships.',
        'You pay on Ko-fi, and it sends your receipt and your download.'],
    'free': 'Free', 'price_soon': 'Price coming soon', 'per': {'per coffee': 'per coffee', 'per month': 'per month'},
    'add': 'Add to cart', 'added': 'Added to cart', 'qty': 'Quantity', 'choose': 'Choose', 'coffees': 'Coffees',
    'buy_on': 'Buy on {store}', 'join_on': 'Join on {store}', 'tip_on': 'Support on {store}', 'download_free': 'Download free', 'go_cart': 'Go to cart',
    'details': 'Details', 'delivery': 'Delivery', 'sold_on': 'Sold on', 'sku': 'SKU',
    'mockup': 'Mockup made from the print file. Photos of the printed sample will replace it before this goes on sale.',
    'print_delivery': 'Printed in small batches and shipped by us through Shopee or TikTok Shop. The marketplace handles payment, address and tracking.',
    'print_price': 'The price is set on Shopee and TikTok Shop once the first print run is quoted.',
    'perks': 'What you get', 'stores': {'itch': 'itch.io', 'kofi': 'Ko-fi', 'marketplace': 'Shopee / TikTok Shop', 'shopee': 'Shopee', 'tiktok': 'TikTok Shop', 'free': 'this website'},
    'compare': 'Separately',
    # cart / checkout / order (also used by assets/shop.js)
    'js': {
        'empty': 'Your cart is empty.', 'continue': 'Continue shopping', 'remove': 'Remove', 'subtotal': 'Subtotal', 'total_known': 'Total for priced items',
        'to_checkout': 'Go to checkout', 'cart_note': 'Your cart is stored only in this browser. Nothing is sent anywhere.',
        'group': 'Sold on {store}', 'group_print': 'Sold on Shopee / TikTok Shop', 'items': '{n} item(s)',
        'checkout_intro': 'Each store takes its own payment, so your cart is split by store below. This website does not take payment and does not ask for your name, email or address: the store you pay on does that.',
        'next_itch': 'itch.io takes the payment and gives you the game right away.',
        'next_kofi': 'Ko-fi takes the payment and emails your download link.',
        'next_print': 'Shopee or TikTok Shop takes the payment and your address, then we pack and ship your order.',
        'place': 'Place order', 'pay_on': 'Pay on {store}', 'opens': 'Opens {store} in a new tab.',
        'soon': 'Checkout opens soon, no payment was taken.',
        'soon_long': 'The {store} store is not open yet, so nothing was charged and nothing about you was saved. Your cart is still here.',
        'order_intro': 'Here is what you ordered. This summary is saved only in this browser.',
        'ref': 'Reference (this browser only)', 'date': 'Date',
        'next': 'What happens next', 'see_download': 'Downloads: what to expect', 'see_track': 'Printed goods: how tracking works', 'see_email': 'See a sample confirmation email',
        'back_cart': 'Back to cart', 'no_order': 'No order yet. Your last order summary will show here after checkout.',
        'price_soon': 'Price coming soon', 'free': 'Free', 'qty': 'Qty', 'each': 'each',
        'example': 'Example', 'sample': 'Sample',
        'dl_intro': 'Digital items are delivered by Ko-fi, not by this website. Right after you pay, Ko-fi emails you a download link; the files also stay under Purchases in your Ko-fi account.',
        'dl_kofi': 'Open Ko-fi', 'dl_none': 'No digital items in your last order.', 'dl_free': 'Free download from this website',
        'tr_intro': 'Printed goods are sold through Shopee and TikTok Shop. The marketplace gives you the real tracking number and updates in its app. The timeline below is an example of the steps.',
        'tr_steps': ['Pending: we have your order and are packing it.', 'Shipped: the parcel is with the courier; the marketplace shows the tracking number.', 'Completed: the parcel has arrived.'],
        'tr_none': 'No printed items in your last order.',
        'em_note': 'Sample only. Brickhaven Tales does not send emails. Your real receipt comes from the store you pay on (itch.io, Ko-fi, Shopee or TikTok Shop).',
        'em_subject': 'Subject: Thanks for your order from Brickhaven Tales',
        'em_hi': 'Hi there,', 'em_body': 'Thank you for supporting Brickhaven Tales. Here is what you ordered:',
        'em_dl': 'Your download link is in the Ko-fi email and under Purchases in your Ko-fi account.',
        'em_print': 'We will pack your printed items and ship them through the marketplace. Tracking appears in the Shopee or TikTok Shop app.',
        'em_bye': 'Every lie becomes a block. Every order helps make the next episode.', 'em_sig': 'Brickhaven Tales',
        'direct_title': 'Checkout opens soon', 'item': 'Item', 'per_month': 'per month',
    },
    # VietQR checkout, accounts and the owner's order page (assets/pay.js); used only once site.pay is filled in
    'pay': {
        'account': 'My account', 'admin': 'Orders (owner)', 'privacy': 'Privacy policy', 'terms': 'Shipping, returns and terms',
        'vnd_label': 'VietQR (Vietnam)', 'sold_vqr': 'Sold here by VietQR (Vietnam) and on {store}',
        'how': ['Add things to your cart. The cart is saved only in this browser.',
                'In Vietnam: pay for downloads right here by VietQR. Sign in with your email first; your account keeps your orders and downloads.',
                'Elsewhere, or for tips and memberships: you pay on Ko-fi, and it sends your receipt and download.'], 'print_delivery_vqr': 'Pay by VietQR on this website (customers in Vietnam), or buy on Shopee or TikTok Shop. We ship within {days} working days.',
        'js': {
            'checkout_intro': 'Customers in Vietnam can pay for downloads right here by VietQR. Tips and memberships are paid on Ko-fi.',
            'group': 'Pay by VietQR (Vietnam)', 'group_note': 'Scan the QR with any Vietnamese banking app. The money goes straight to our bank account through payOS; this website never sees your bank details.',
            'intl': 'Outside Vietnam? Use the Ko-fi button for digital items.', 'not_vqr': 'Not available by VietQR',
            'login_first': 'Sign in to pay by VietQR. Your account keeps your orders and downloads.', 'login_btn': 'Sign in or create an account',
            'ship_title': 'Delivery address (printed items)', 'name': 'Full name', 'phone': 'Phone', 'address': 'Address (house number, street, ward, district)', 'province': 'Province / city', 'note': 'Note for us (optional)',
            'shipping': 'Shipping', 'ship_free': 'Free', 'total': 'Total', 'free_from': 'Free shipping for printed items from {amount}.',
            'consent': 'I agree to the {terms} and the {privacy}, and to Brickhaven Tales keeping my name, phone and address to deliver this order.',
            'pay_btn': 'Pay {amount} by VietQR', 'paying': 'Creating your QR…', 'redirect': 'You will see the QR on payOS. It expires in 15 minutes.',
            'err_login': 'Please sign in again.', 'err_consent': 'Please tick the box to agree.', 'err_ship_name': 'Please enter your full name.', 'err_ship_phone': 'Please enter a Vietnamese mobile number (10 digits).',
            'err_ship_address': 'Please enter the full address.', 'err_ship_province': 'Please enter the province or city.', 'err_out_of_stock': '{item} is out of stock.', 'err_no_price': '{item} has no price yet.',
            'err_unknown_sku': '{item} cannot be bought by VietQR.', 'err_too_many_pending': 'You have unpaid orders. Pay or wait 30 minutes, then try again.', 'err_generic': 'Something went wrong. Nothing was charged. Please try again in a moment.',
            'out': 'Out of stock', 'in_vnd': 'In VND',
            # account
            'signin': 'Sign in', 'signup': 'Create account', 'email': 'Email', 'password': 'Password', 'send_code': 'Email me a sign-in code', 'code': 'Code from the email', 'verify': 'Sign in with the code',
            'code_sent': 'We sent a code to {email}. It may take a minute; check spam too.', 'or': 'or', 'google': 'Continue with Google', 'with_password': 'Use a password instead', 'with_code': 'Use an email code instead',
            'forgot': 'Forgot password?', 'reset_sent': 'We sent a password reset link to {email}.', 'new_password': 'New password (at least 8 characters)', 'save_password': 'Save password', 'password_saved': 'Password saved.',
            'signed_in_as': 'Signed in as {email}', 'signout': 'Sign out', 'my_orders': 'My orders', 'no_orders': 'No orders yet.', 'back_shop': 'Back to the shop',
            'order': 'Order', 'placed': 'Placed', 'status': 'Status', 'downloads': 'Downloads', 'link_hours': 'Links work for {h} hours. Come back here for fresh ones.', 'tracking': 'Tracking number',
            'pay_now': 'Pay now', 'cancelled_note': 'You left the payment page. Nothing was charged; your cart is still here.', 'checking': 'Checking the payment…',
            'st_pending': 'Waiting for payment', 'st_expired': 'QR expired (not paid)', 'st_paid': 'Paid', 'st_processing': 'Paid · being packed', 'st_shipped': 'Shipped', 'st_completed': 'Completed', 'st_cancelled': 'Cancelled', 'st_refunded': 'Returned',
            'late': 'Paid after the QR expired: we received it and will process the order.',
            'delete': 'Delete my account', 'delete_confirm': 'Type DELETE to confirm. Your account, name, phone and address are erased; order amounts stay for our accounts without your name. Downloads will no longer be available.',
            'delete_open': 'You have a printed order on its way. You can delete the account once it has arrived.', 'deleted': 'Your account was deleted.',
            'err_auth': 'Could not sign in: {msg}', 'closed': 'Accounts open soon.',
            # admin
            'adm_title': 'Orders', 'adm_filter': 'Show', 'adm_all': 'All (except expired)', 'adm_save': 'Save', 'adm_ship': 'Mark shipped', 'adm_done': 'Mark completed', 'adm_cancel': 'Cancel', 'adm_refund': 'Returned',
            'adm_forbidden': 'This page is only for the shop owner.', 'adm_tracking': 'Tracking number', 'adm_cancel_note': 'Cancelling a paid order does not refund it: transfer the money back from your banking app first.',
            'adm_saved': 'Saved. The sheet was updated.', 'adm_customer': 'Customer', 'adm_items': 'Items',
        },
    },
}

def load(root):
    return json.load(open(os.path.join(root, 'data', 'shop.json'), encoding='utf-8'))

def opens(item, now, VN):
    d = item.get('available_from')
    return not d or datetime.fromisoformat(d + 'T07:00').replace(tzinfo=VN) <= now

INTL = ('zh', 'ja', 'ko')   # languages read mostly outside Vietnam: no VietQR checkout, stores only (Ko-fi, itch.io)

def pages(root, S, L, lang, now, VN):
    """Return [(filename, title, body, extra_head)] for one language. L: data/<lang>.json ({} for English)."""
    D = load(root)
    vi = lang == 'vi'; loc = lang != 'en'; intl = lang in INTL
    U = dict(EN); V = L.get('shop', {}) if loc else {}
    if loc:
        for k, v in V.get('ui', {}).items():
            if k == 'pay' and isinstance(v, dict):   # two levels: pay.js
                U[k] = dict(U[k], **{a: b for a, b in v.items() if a != 'js'}, js=dict(U[k]['js'], **v.get('js', {})))
            else:
                U[k] = dict(U[k], **v) if isinstance(v, dict) and isinstance(U.get(k), dict) else v
    J = U['js']; P = '../' if loc else ''
    shop_cfg = S.get('shop', {}); itch = S.get('game', {}).get('itch', '')

    def price(x, note=None):
        if x is None: return U['price_soon']
        if x == 0: return U['free']
        s = f'${x:.2f}'
        return s + (' ' + U['per'].get(note, note) if note else '')

    def loc_cat(c):
        t = V.get('categories', {}).get(c['id'], {}) if loc else {}
        return dict(c, name=t.get('name', c['name']), blurb=t.get('blurb', c['blurb']))

    def loc(p):
        t = V.get('products', {}).get(p['slug'], {}) if loc else {}
        q = dict(p)
        for k in ('name', 'summary', 'details', 'delivery', 'compare_note', 'price_note_text'):
            if k in t: q[k] = t[k]
        vs = []
        for v in p.get('variants', []):
            if not opens(v, now, VN): continue
            w = dict(v, name=t.get('variants', {}).get(v['sku'], v['name']))
            if 'perks' in v: w['perks'] = t.get('perks', {}).get(v['sku'], v['perks'])
            vs.append(w)
        q['variants'] = vs
        return q

    def links(p, v=None):
        """store links for a product (variant link > product link > store link)"""
        L = {}
        own = dict(p.get('links', {})); own.update((v or {}).get('links', {}))
        if p['platform'] == 'itch': L['itch'] = own.get('itch') or itch
        if p['platform'] == 'kofi': L['kofi'] = own.get('kofi') or shop_cfg.get('kofi', '')
        if p['platform'] == 'marketplace':
            L['shopee'] = own.get('shopee') or shop_cfg.get('shopee', '')
            L['tiktok'] = own.get('tiktok') or shop_cfg.get('tiktok', '')
        return {k: v for k, v in L.items() if v}

    prods = [loc(p) for p in D['products'] if opens(p, now, VN) and not p.get('retired')]   # retired: kept in data/shop.json, not shown or sold
    listed = [p for p in prods if not p.get('unlisted')]   # unlisted: own page by direct link only (noindex), in no list, category or slider
    allcats = {c['id']: loc_cat(c) for c in D['categories']}
    cats = [allcats[c['id']] for c in D['categories'] if any(p['category'] == c['id'] for p in listed)]
    by_cat = {c['id']: [p for p in listed if p['category'] == c['id']] for c in cats}
    any_link = bool(itch or any(shop_cfg.get(k) for k in ('kofi', 'shopee', 'tiktok')) or any(links(p) for p in listed))

    def img(path, alt='', cls='', w=600, h=600, lazy=True):
        if not os.path.exists(os.path.join(root, path)):   # image not made yet: striped placeholder, no broken link
            return f'<div class="ph shopph{" " + cls if cls else ""}" role="img" aria-label="{E(alt)}"></div>'
        return f'<img src="{P}{E(path)}" alt="{E(alt)}"{" class=" + chr(34) + cls + chr(34) if cls else ""} width="{w}" height="{h}"{" loading=lazy" if lazy else ""}>'
    def vimg(p, v):   # variant image if it exists
        path = f'assets/shop/{p["slug"]}/{v["sku"]}.jpg'
        return path if os.path.exists(os.path.join(root, path)) else p['image']

    # data for assets/shop.js: everything the cart needs, already localised
    PAY = S.get('pay', {}) or {}
    closed = bool(S.get('shop_closed'))   # site.shop_closed: pages stay up, every way to buy is switched off
    pay_on = bool(PAY.get('supabase_url') and PAY.get('supabase_anon_key')) and not intl and not closed   # VietQR needs a Vietnamese bank app
    PJ = U['pay']['js']
    data = {'lang': lang, 'stores': U['stores'], 'ui': J, 'products': {}, 'closed': U['closed'] if closed else None,
            'pay': ({'url': PAY['supabase_url'].rstrip('/'), 'key': PAY['supabase_anon_key'], 'ui': PJ, 'base': P, 'ship_days': PAY.get('ship_days', 2), 'google': bool(PAY.get('google'))} if pay_on else None)}
    for p in prods:
        data['products'][p['slug']] = {
            'name': p['name'], 'platform': p['platform'], 'price': p['price'], 'image': P + p['image'], 'url': f'product-{p["slug"]}',
            'links': links(p), 'variants': {v['sku']: {'name': v['name'], 'price': v.get('price', p['price']), 'image': P + vimg(p, v), 'links': links(p, v)} for v in p['variants']},
            'vsku': p.get('sku'), 'category': p['category']}
    data_tag = '<script id="shop-data" type="application/json">' + json.dumps(data, ensure_ascii=False).replace('</', '<\\/') + '</script>'
    head = f'<link rel="stylesheet" href="{P}assets/shop.css"><script src="{P}assets/shop.js" defer></script>'
    head_auth = head + (f'<script src="{P}assets/vendor/supabase.js" defer></script><script src="{P}assets/pay.js" defer></script>' if pay_on else '')   # library first: deferred scripts run in order
    if pay_on: head += f'<script src="{P}assets/pay.js" defer></script>'
    legal = ('<p class="shoplegal">' + (f'<a href="account.html">{E(U["pay"]["account"])}</a> · ' if pay_on else '') +
             f'<a href="terms.html">{E(U["pay"]["terms"])}</a> · <a href="privacy.html">{E(U["pay"]["privacy"])}</a></p>' if PAY else '')

    def subnav(cur):
        items = [('shop.html', U['shop'])] + [(f'shop-{c["id"]}.html', c['name']) for c in cats]
        a = ''.join(f'<a href="{h}"{" aria-current=page" if h == cur else ""}>{E(t)}</a>' for h, t in items)
        return (f'<nav class="shopnav" aria-label="{E(U["shop"])}">{a}<a class="cartlink" href="cart.html"{" aria-current=page" if cur == "cart.html" else ""}>'
                f'{E(U["cart"])} <span class="cartcount" data-cart-count>0</span></a></nav>' + (f'<p class="shopclosed" role="status">{E(U["closed"])}</p>' if closed else ''))
    def card(p):
        pr = price(p['price'], p.get('price_note'))
        if p.get('kind') == 'membership': pr = U['from'].format(price=pr)
        return (f'<a class="pcard" href="product-{p["slug"]}.html">{img(p["image"], p["name"])}<div class="pcb"><span class="store">{E(U["stores"][p["platform"]])}</span>'
                f'<h3>{E(p["name"])}</h3><p>{E(p["summary"])}</p><span class="price">{E(pr)}</span></div></a>')
    def grid(ps): return '<div class="pgrid">' + ''.join(card(p) for p in ps) + '</div>'
    note = '' if (any_link or pay_on or closed) else f'<p class="shopnote">{E(U["soon_note"])}</p>'
    if pay_on: U['how'] = U['pay']['how']

    out = []
    # ---------------------------------------------------------------- home of the shop
    # featured slider (same look as the characters page; assets/shop.js runs it). Without JavaScript the cards are a plain scroll row.
    FEAT = ['character-cards', 'phone-wallpapers', 'digital-stickers', 'digital-bundle', 'membership', 'coffee', 'free-wallpaper']   # missing or retired ones are skipped
    COLS = ['#ffd84d', '#c7b3ff', '#9fe0c3', '#ffb3d1', '#a9d8ff', '#ffc38a']
    by_slug = {p['slug']: p for p in listed}
    feat = [by_slug[x] for x in FEAT if x in by_slug and os.path.exists(os.path.join(root, by_slug[x]['image']))]
    SL = U['sl']; catname = {c['id']: c['name'] for c in cats}
    # how many trailing words of each name are set in italics ("Acrylic <i>keychains</i>", "Bộ thẻ <i>nhân vật</i>")
    TAIL = ({'character-cards': 2, 'die-cut-stickers': 2, 'phone-wallpapers': 2} if vi else {'character-cards': 2, 'die-cut-stickers': 2})
    def two(slug, n):
        if intl: return E(n)   # Chinese, Japanese and Korean have no word spaces and no real italics: the name stays whole
        w = n.replace('Brickhaven: ', '').split(' ')
        k = min(TAIL.get(slug, 1), len(w) - 1) if len(w) > 1 else 0
        head, tail = ' '.join(w[:len(w) - k]), ' '.join(w[len(w) - k:])
        return f'{E(head)} <i>{E(tail)}</i>' if tail else f'<i>{E(head)}</i>'
    cards_html = ''.join(
        f'<a class="sl-card" href="product-{p["slug"]}.html" data-i="{i}" style="--c:{COLS[i % len(COLS)]}" aria-label="{E(p["name"])}">'
        f'<img src="{P}{E(p["image"])}" alt="" width="600" height="600" draggable="false"{"" if i < 3 else " loading=lazy"}></a>' for i, p in enumerate(feat))
    titles_html = ''.join(
        f'<a class="sl-title" href="product-{p["slug"]}.html" data-i="{i}"><span class="sl-meta">{E(catname.get(p["category"], ""))} · {E(U["stores"][p["platform"]])}</span>'
        f'<span class="sl-name">{two(p["slug"], p["name"])}</span><span class="sl-go">{E(SL["view"])} →</span></a>' for i, p in enumerate(feat))
    dots_html = ''.join(f'<button type="button" data-i="{i}" aria-label="{E(SL["goto"].format(n=i + 1))}"></button>' for i in range(len(feat)))
    banner = (f'<section class="sl" aria-roledescription="carousel" aria-label="{E(SL["label"])}" data-pause="{E(SL["pause"])}" data-play="{E(SL["play"])}">'
              f'<div class="sl-head"><div><h1>{E(U["title"])}</h1><p>{E(U["intro"])}</p></div>'
              f'<picture class="sl-town"><source srcset="{P}assets/img/anim/town.webp" media="(prefers-reduced-motion: no-preference)">'
              f'<img src="{P}assets/img/anim/town-still.webp" alt="" width="640" height="230"></picture></div>'
              f'<div class="sl-stage"><span class="sl-deco d1"></span><span class="sl-deco d2"></span><span class="sl-deco d3"></span>{cards_html}</div>'
              f'<div class="sl-foot"><div class="sl-titles" aria-live="off">{titles_html}</div>'
              f'<div class="sl-ctrl"><button type="button" class="sl-prev" aria-label="{E(SL["prev"])}">←</button><div class="sl-dots">{dots_html}</div>'
              f'<button type="button" class="sl-next" aria-label="{E(SL["next"])}">→</button>'
              f'<button type="button" class="sl-play" aria-label="{E(SL["pause"])}"><span aria-hidden="true"></span></button></div></div></section>') if feat else ''
    tiles = '<div class="cattiles" id="cats">' + ''.join(
        f'<a class="cattile" href="shop-{c["id"]}.html">{img(by_cat[c["id"]][0]["image"], "", w=300, h=300) if by_cat[c["id"]] else ""}<h3>{E(c["name"])}</h3><p>{E(c["blurb"])}</p></a>' for c in cats) + '</div>'
    how = '' if closed else f'<section><h2>{E(U["how_title"])}</h2><ol class="how">' + ''.join(f'<li>{E(x)}</li>' for x in U['how']) + '</ol></section>'
    secs = ''.join(f'<section><div class="sechead"><h2>{E(c["name"])}</h2><a href="shop-{c["id"]}.html">{E(U["see_all"])} →</a></div>{grid(by_cat[c["id"]][:4])}</section>' for c in cats if by_cat[c['id']])
    out.append(('shop.html', U['title'], subnav('shop.html') + banner + note + f'<section>{tiles}</section>' + secs + how + data_tag, head))
    # ---------------------------------------------------------------- category pages
    for c in cats:
        body = subnav(f'shop-{c["id"]}.html') + f'<section><h1>{E(c["name"])}</h1><p>{E(c["blurb"])}</p>{note}{grid(by_cat[c["id"]])}</section>' + data_tag
        out.append((f'shop-{c["id"]}.html', c['name'], body, head))
    # ---------------------------------------------------------------- product pages
    for p in prods:
        cat = allcats[p['category']]
        st = U['stores'][p['platform']]
        gallery = [(p['image'], p['name'])] + [(vimg(p, v), v['name']) for v in p['variants'] if vimg(p, v) != p['image']]
        gallery += [(f'assets/shop/{p["slug"]}/{g}', p['name']) for g in sorted(os.listdir(os.path.join(root, 'assets', 'shop', p['slug']))) if re.fullmatch(r'g\d+\.jpg', g)] if os.path.isdir(os.path.join(root, 'assets', 'shop', p['slug'])) else []   # extra scenes g1.jpg, g2.jpg
        thumbs = ''.join(f'<button type="button" class="thumb" data-img="{P}{E(g)}" aria-label="{E(U["photo"].format(name=n))}">{img(g, "", w=120, h=120)}</button>' for g, n in gallery) if len(gallery) > 1 else ''
        pr = price(p['price'], p.get('price_note'))
        cmp = f' <s class="compare">{E(price(p["compare_at"]))}</s> <span class="cmpnote">{E(p.get("compare_note", ""))}</span>' if p.get('compare_at') else ''
        vpick = ''
        if p['variants'] and not (len(p['variants']) == 1 and p['platform'] == 'marketplace' and p['variants'][0]['name'] == p['name']):
            vpick = (f'<fieldset class="variants"><legend>{E(U["choose"])}</legend>' + ''.join(
                f'<label><input type="radio" name="variant" value="{E(v["sku"])}" data-img="{P}{E(vimg(p, v))}" data-price="{v.get("price", "") if v.get("price") is not None else ""}"{" checked" if i == 0 else ""}> {E(v["name"])}</label>'
                for i, v in enumerate(p['variants'])) + '</fieldset>')
        elif p['variants']:
            vpick = f'<input type="hidden" name="variant" value="{E(p["variants"][0]["sku"])}">'
        vq = pay_on and p['platform'] != 'free' and (p['category'] in ('digital', 'print') or (p.get('kind') == 'support' and bool(p.get('sku'))))   # sold here by VietQR
        perks = ''
        if p.get('kind') == 'membership':
            perks = f'<h2>{E(U["perks"])}</h2>' + ''.join(f'<div class="tier"><h3>{E(v["name"])} · {E(price(v["price"], "per month"))}</h3><ul>' + ''.join(f'<li>{E(x)}</li>' for x in v['perks']) + '</ul></div>' for v in p['variants'])
        L = links(p)
        if p['platform'] == 'free':
            action = f'<a class="btn" href="{P}{E(p["download"])}" download>{E(U["download_free"])}</a>'
        elif p.get('kind') == 'support' and pay_on and p.get('sku'):   # coffees by VietQR: into the cart like any item; Ko-fi stays for cards from abroad
            action = (f'<label class="qty">{E(U["coffees"])} <input type="number" name="qty" min="1" max="20" value="1"></label>'
                      f'<button type="button" class="btn" data-add>{E(U["add"])}</button>' +
                      (f' <button type="button" class="btn ghost" data-direct data-href="{E(L["kofi"])}">{E(U["tip_on"].format(store=st))}</button>' if L.get('kofi') else '') +
                      f'<p class="addmsg" role="status" hidden>{E(U["added"])} · <a href="cart.html">{E(U["go_cart"])}</a></p>')
        elif p.get('kind') in ('support', 'membership'):
            label = U['join_on' if p.get('kind') == 'membership' else 'tip_on'].format(store=st)
            qty = f'<label class="qty">{E(U["coffees"])} <input type="number" name="qty" min="1" max="20" value="1"></label>' if p.get('kind') == 'support' else ''
            action = f'{qty}<button type="button" class="btn" data-direct data-href="{E(L.get("kofi", ""))}">{E(label)}</button>'
        else:
            action = (f'<label class="qty">{E(U["qty"])} <input type="number" name="qty" min="1" max="20" value="1"></label>'
                      f'<button type="button" class="btn" data-add>{E(U["add"])}</button><p class="addmsg" role="status" hidden>{E(U["added"])} · <a href="cart.html">{E(U["go_cart"])}</a></p>')
        if closed and p['platform'] != 'free': action = ''
        extra = ''
        if p['platform'] == 'marketplace':
            extra = f'<p class="mock">{E(U["mockup"])}</p>'
            delivery = U['pay']['print_delivery_vqr'].format(days=PAY.get('ship_days', 2)) if pay_on else U['print_delivery'] + ' ' + U['print_price']
        else:
            delivery = p.get('delivery', '')
        skus = f'<p class="skus">{E(U["sku"])}: ' + ', '.join(E(v['sku']) for v in p['variants']) + '</p>' if p['platform'] == 'marketplace' else ''
        crumb = '' if p.get('unlisted') else f' › <a href="shop-{cat["id"]}.html">{E(cat["name"])}</a>'   # an unlisted item's category may have no page
        body = (subnav('' if p.get('unlisted') else f'shop-{cat["id"]}.html') + f'<p class="crumbs"><a href="shop.html">{E(U["shop"])}</a>{crumb}</p>'
                f'<section class="product" data-slug="{E(p["slug"])}"><div class="gallery">{img(p["image"], p["name"], "mainimg", 900, 900, lazy=False)}<div class="thumbs">{thumbs}</div>{extra}</div>'
                f'<div class="pinfo"><span class="store">{E(U["pay"]["sold_vqr"].format(store=st) if vq else U["sold_on"] + " " + st)}</span><h1>{E(p["name"])}</h1><p class="lead">{E(p["summary"])}</p>'
                f'<p class="price big" data-price data-usd="{"" if p["price"] is None else p["price"]}">{E(pr)}{cmp}</p>' + (f'<p class="vnd" data-vnd hidden><span>{E(U["pay"]["vnd_label"])}:</span> <b></b></p>' if vq else '') + f'<form class="buy" onsubmit="return false">{vpick}{action}</form>'
                f'<h2>{E(U["details"])}</h2><ul>' + ''.join(f'<li>{E(x)}</li>' for x in p['details']) + f'</ul>{perks}<h2>{E(U["delivery"])}</h2><p>{E(delivery)}</p>{skus}</div></section>' + legal + data_tag)
        og = (f'<meta property="og:image" content="{S["url"].rstrip("/")}/{E(p["image"])}"><meta property="og:image:width" content="900"><meta property="og:image:height" content="900">'
              if os.path.exists(os.path.join(root, p['image'])) else '')   # share previews show the product
        out.append((f'product-{p["slug"]}.html', p['name'], body, ('<meta name="robots" content="noindex">' if p.get('unlisted') else og) + head))
    # ---------------------------------------------------------------- browser-only pages (filled in by assets/shop.js)
    for fn, key, title in [('cart.html', 'cart', U['cart']), ('checkout.html', 'checkout', U['checkout']), ('order.html', 'order', U['order']),
                           ('download.html', 'download', U['download']), ('track.html', 'track', U['track']), ('email-sample.html', 'email', U['email'])]:
        body = subnav('cart.html' if key in ('cart', 'checkout') else '') + f'<section class="flow" data-page="{key}"><h1>{E(title)}</h1><div data-view><noscript><p>{E(U["need_js"])}</p></noscript></div></section>' + legal + data_tag
        out.append((fn, title, body, head_auth if key == 'checkout' else head))
    # ---------------------------------------------------------------- accounts, owner page, legal pages
    PU = U['pay']
    if PAY:   # privacy and terms are always online (Google sign-in links to them); account and owner pages need payments set up
        for fn, key in [('privacy.html', 'privacy'), ('terms.html', 'terms')]:
            doc = legal_doc(key, vi, PAY) if not intl else legal_tr(V.get('legal', {}), key, PAY) or legal_doc(key, False, PAY)
            if not pay_on: doc = (doc[0], re.sub(r'<a href="account\.html">([^<]*)</a>', r'\1', doc[1]))   # no account page yet
            out.append((fn, doc[0], subnav('') + f'<section class="legal"><h1>{E(doc[0])}</h1>{doc[1]}</section>' + legal + data_tag, head))
    if not pay_on: return out
    for fn, key, title, extra in [('account.html', 'account', PU['account'], ''), ('admin.html', 'admin', PU['admin'], '<meta name="robots" content="noindex">')]:
        body = subnav('') + f'<section class="flow" data-page="{key}"><h1>{E(title)}</h1><div data-view><noscript><p>{E(U["need_js_page"])}</p></noscript></div></section>' + legal + data_tag
        out.append((fn, title, body, extra + head_auth))
    return out


def legal_tr(T, key, PAY):
    """(title, html) of privacy/terms from a translation (data/<lang>.json shop.legal), with a note that the Vietnamese text prevails."""
    t = T.get(key)
    if not t: return None
    mail = E(PAY.get('contact_email') or 'hello@brickhaventales.com'); seller = E(PAY.get('seller') or '')
    f = dict(mail=mail, days=int(PAY.get('ship_days', 2)), ret=int(PAY.get('return_days', 7)), seller=seller or 'Brickhaven Tales',
             seller_paren=(' (' + seller + ')') if seller else '', upd='24/12/2026')
    note = f'<p class="hint">{T.get("note", "")} <a href="../vi/{key}.html" lang="vi">Tiếng Việt</a></p>'
    return (t['title'], note + t['html'].format(**f))

def legal_doc(key, vi, PAY):
    """(title, html) for privacy.html / terms.html. Plain facts about how this shop works; to be reviewed by someone qualified."""
    mail = E(PAY.get('contact_email') or 'hello@brickhaventales.com'); days = int(PAY.get('ship_days', 2)); ret = int(PAY.get('return_days', 7))
    seller = E(PAY.get('seller') or '')
    upd = '24/12/2026'
    if key == 'privacy':
        if vi:
            return ('Chính sách bảo mật', f'''<p class="hint">Cập nhật {upd}.</p>
<h2>Ai giữ dữ liệu</h2><p>Brickhaven Tales{(' (' + seller + ')') if seller else ''}. Liên hệ: <a href="mailto:{mail}">{mail}</a>.</p>
<h2>Thu những gì, để làm gì</h2><ul>
<li>Email: để bạn đăng nhập, xem đơn và tải file đã mua. Nếu đăng nhập bằng Google, tụi mình nhận email và tên hiển thị Google gửi.</li>
<li>Họ tên, số điện thoại, địa chỉ: chỉ khi đơn có đồ in, để giao hàng.</li>
<li>Đơn hàng: món đã mua, số tiền, thời điểm thanh toán, mã giao dịch payOS. Dùng để giao hàng, đổi trả và ghi sổ sách.</li></ul>
<p>Trang web không thu số thẻ hay số tài khoản của bạn: bạn chuyển khoản trong app ngân hàng của mình. Không có quảng cáo, không có công cụ theo dõi, không bán hay chia sẻ dữ liệu để quảng cáo.</p>
<h2>Ai xử lý giúp</h2><ul><li>Supabase: lưu tài khoản và đơn hàng.</li><li>payOS: tạo mã VietQR và báo khi tiền về.</li><li>Google: bảng tính quản lý đơn của shop (mã đơn, món, số tiền, trạng thái; không có tên hay địa chỉ của bạn), và đăng nhập Google nếu bạn chọn.</li><li>Resend: gửi email đăng nhập và biên nhận.</li><li>Đơn vị vận chuyển: nhận tên, số điện thoại, địa chỉ in trên phiếu gửi hàng.</li></ul>
<h2>Giữ bao lâu</h2><p>Họ tên, số điện thoại, địa chỉ được xóa tự động 90 ngày sau khi đơn hoàn thành hoặc bị hủy. Đơn không thanh toán bị xóa thông tin sau 7 ngày. Số tiền và món hàng được giữ cho sổ sách kế toán.</p>
<h2>Quyền của bạn</h2><p>Bạn có quyền xem, sửa, xóa dữ liệu và rút lại sự đồng ý. Tự xóa tài khoản trong trang <a href="account.html">Tài khoản</a>, hoặc gửi email cho tụi mình. Theo Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15.</p>
<h2>Lưu trữ trên trình duyệt</h2><p>Giỏ hàng lưu trong trình duyệt của bạn (localStorage). Khi đăng nhập, trình duyệt giữ phiên đăng nhập để bạn không phải đăng nhập lại.</p>''')
        return ('Privacy policy', f'''<p class="hint">Updated {upd}.</p>
<h2>Who keeps the data</h2><p>Brickhaven Tales{(' (' + seller + ')') if seller else ''}. Contact: <a href="mailto:{mail}">{mail}</a>.</p>
<h2>What we collect and why</h2><ul>
<li>Email: to sign you in and show your orders and downloads. With Google sign-in we receive the email and display name Google sends.</li>
<li>Name, phone and address: only for orders with printed items, to deliver them.</li>
<li>Orders: items, amounts, payment time and the payOS transaction reference, for delivery, returns and our accounts.</li></ul>
<p>This website never sees your card or bank account: you transfer in your own banking app. No ads, no trackers, and we never sell or share data for advertising.</p>
<h2>Who processes it for us</h2><ul><li>Supabase: accounts and orders.</li><li>payOS: the VietQR code and the payment notice.</li><li>Google: the shop's order sheet (order code, items, amounts, status; not your name or address), and Google sign-in if you choose it.</li><li>Resend: sign-in and receipt emails.</li><li>The courier: name, phone and address on the shipping label.</li></ul>
<h2>How long</h2><p>Name, phone and address are deleted automatically 90 days after an order is completed or cancelled; unpaid orders after 7 days. Amounts and items are kept for our accounts.</p>
<h2>Your rights</h2><p>You can see, correct and delete your data and withdraw consent. Delete your account on the <a href="account.html">account page</a> or email us. Under Vietnam's Personal Data Protection Law (91/2025/QH15).</p>
<h2>Browser storage</h2><p>Your cart is stored in your browser (localStorage). When you sign in, the browser keeps the session so you stay signed in.</p>''')
    if vi:
        return ('Giao hàng, đổi trả và điều khoản', f'''<p class="hint">Cập nhật {upd}.</p>
<h2>Người bán</h2><p>{seller or 'Brickhaven Tales'}. Email: <a href="mailto:{mail}">{mail}</a>.</p>
<h2>Thanh toán</h2><p>Khách ở Việt Nam trả bằng chuyển khoản VietQR qua payOS; tiền về thẳng tài khoản ngân hàng của shop. Đơn được xác nhận tự động khi tiền về. Mã QR hết hạn sau 15 phút. Giá tính bằng đồng Việt Nam. Khách ở nước ngoài mua đồ tải về trên Ko-fi.</p>
<h2>Đồ tải về</h2><p>Link tải hiện trong trang <a href="account.html">Tài khoản</a> ngay khi thanh toán xong. File chỉ dùng cho cá nhân, không bán lại hay chia sẻ. Vì là hàng số, đồ tải về không đổi trả, trừ khi file lỗi: báo cho tụi mình để nhận file khác.</p>
<h2>Đồ in và giao hàng</h2><p>Gửi trong {days} ngày làm việc sau khi thanh toán, giao toàn quốc. Phí ship đồng giá, miễn ship cho đồ in từ mức hiện ở trang thanh toán. Mã vận đơn hiện trong trang Tài khoản khi hàng đã gửi.</p>
<h2>Đổi trả</h2><p>Đổi hàng khi lỗi in, vỡ hoặc giao sai mẫu. Báo trong {ret} ngày kể từ khi nhận hàng, kèm ảnh, qua email trên. Tụi mình gửi hàng thay thế hoặc hoàn tiền bằng chuyển khoản. Không đổi trả vì đổi ý.</p>
<h2>Hủy đơn</h2><p>Muốn hủy đơn đồ in chưa gửi, email cho tụi mình: tiền được chuyển khoản hoàn lại.</p>''')
    return ('Shipping, returns and terms', f'''<p class="hint">Updated {upd}.</p>
<h2>Seller</h2><p>{seller or 'Brickhaven Tales'}. Email: <a href="mailto:{mail}">{mail}</a>.</p>
<h2>Payment</h2><p>Customers in Vietnam pay by VietQR bank transfer through payOS; the money goes straight to the shop's bank account and the order is confirmed automatically when it arrives. The QR expires after 15 minutes. Prices are in Vietnamese dong. Outside Vietnam, digital items are sold on Ko-fi.</p>
<h2>Digital items</h2><p>Download links appear on your <a href="account.html">account page</a> as soon as you have paid. Personal use only; please do not resell or share the files. Digital items are not refundable unless a file is broken: tell us and we will send a working one.</p>
<h2>Printed items and shipping</h2><p>Shipped within {days} working days after payment, anywhere in Vietnam. One flat shipping fee; free for printed items above the amount shown at checkout. The tracking number appears on your account page once shipped.</p>
<h2>Returns</h2><p>We replace or refund items with print defects, damage or the wrong design. Tell us within {ret} days of delivery, with photos, at the email above. No returns for change of mind.</p>
<h2>Cancelling</h2><p>To cancel a printed order that has not shipped, email us: we transfer the money back.</p>''')
