"""Shop pages for the Brickhaven Tales website (called from build.py for each language).

The website is only a shop window. It never takes payment and never collects customer data:
- the cart lives in the visitor's browser (localStorage, see assets/shop.js);
- checkout sends the visitor to the store that sells the item (itch.io, Ko-fi, Shopee, TikTok Shop);
- while a store link is empty, checkout stops at a page that says no payment was taken.
Store links: site.json (site.game.itch, site.shop.*). Per-product links: data/shop.json ("links").
While site.shop_enabled is false the pages are still built (reachable by direct link) with noindex,
and Shop stays out of the menu (build.py)."""
import json, os, html
from datetime import datetime

E = html.escape
EN = {
    'shop': 'Shop', 'cart': 'Cart', 'checkout': 'Checkout', 'order': 'Order summary', 'download': 'Your downloads', 'track': 'Track a printed order', 'email': 'Sample confirmation email',
    'banner_alt': 'The Brickhaven Shop: the six characters of Brickhaven Tales on product cards',
    'title': 'The Brickhaven Shop', 'intro': 'Games, wallpapers, stickers and keepsakes from the town where every lie becomes a block.',
    'browse': 'Browse the shop', 'see_all': 'See all', 'view': 'View',
    'soon_note': 'The shop is opening soon. You can look around and fill a cart; payment happens on itch.io, Ko-fi, Shopee or TikTok Shop once those stores are live. This website never takes payment and never asks for your name, email or address.',
    'how_title': 'How buying works', 'how': [
        'Add things to your cart. The cart is saved only in this browser.',
        'At checkout your cart is split by store: the game on itch.io, digital downloads and memberships on Ko-fi, printed goods on Shopee or TikTok Shop.',
        'You pay on that store, and it sends your receipt, your download or your parcel.'],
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
        'direct_title': 'Checkout opens soon', 'item': 'Item',
    },
}

def load(root):
    return json.load(open(os.path.join(root, 'data', 'shop.json'), encoding='utf-8'))

def opens(item, now, VN):
    d = item.get('available_from')
    return not d or datetime.fromisoformat(d + 'T07:00').replace(tzinfo=VN) <= now

def pages(root, S, VI, vi, now, VN):
    """Return [(filename, title, body, extra_head)] for one language."""
    D = load(root)
    U = dict(EN); V = VI.get('shop', {}) if vi else {}
    if vi:
        for k, v in V.get('ui', {}).items():
            U[k] = dict(U[k], **v) if isinstance(v, dict) and isinstance(U.get(k), dict) else v
    J = U['js']; P = '../' if vi else ''
    shop_cfg = S.get('shop', {}); itch = S.get('game', {}).get('itch', '')

    def price(x, note=None):
        if x is None: return U['price_soon']
        if x == 0: return U['free']
        s = f'${x:.2f}'
        return s + (' ' + U['per'].get(note, note) if note else '')

    def loc_cat(c):
        t = V.get('categories', {}).get(c['id'], {}) if vi else {}
        return dict(c, name=t.get('name', c['name']), blurb=t.get('blurb', c['blurb']))

    def loc(p):
        t = V.get('products', {}).get(p['slug'], {}) if vi else {}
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

    prods = [loc(p) for p in D['products'] if opens(p, now, VN)]
    cats = [loc_cat(c) for c in D['categories']]
    by_cat = {c['id']: [p for p in prods if p['category'] == c['id']] for c in cats}
    any_link = bool(itch or any(shop_cfg.get(k) for k in ('kofi', 'shopee', 'tiktok')) or any(links(p) for p in prods))

    def img(path, alt='', cls='', w=600, h=600, lazy=True):
        if not os.path.exists(os.path.join(root, path)):   # image not made yet: striped placeholder, no broken link
            return f'<div class="ph shopph{" " + cls if cls else ""}" role="img" aria-label="{E(alt)}"></div>'
        return f'<img src="{P}{E(path)}" alt="{E(alt)}"{" class=" + chr(34) + cls + chr(34) if cls else ""} width="{w}" height="{h}"{" loading=lazy" if lazy else ""}>'
    def vimg(p, v):   # variant image if it exists
        path = f'assets/shop/{p["slug"]}/{v["sku"]}.jpg'
        return path if os.path.exists(os.path.join(root, path)) else p['image']

    # data for assets/shop.js: everything the cart needs, already localised
    data = {'lang': 'vi' if vi else 'en', 'stores': U['stores'], 'ui': J, 'products': {}}
    for p in prods:
        data['products'][p['slug']] = {
            'name': p['name'], 'platform': p['platform'], 'price': p['price'], 'image': P + p['image'], 'url': f'product-{p["slug"]}.html',
            'links': links(p), 'variants': {v['sku']: {'name': v['name'], 'price': v.get('price', p['price']), 'image': P + vimg(p, v), 'links': links(p, v)} for v in p['variants']}}
    data_tag = '<script id="shop-data" type="application/json">' + json.dumps(data, ensure_ascii=False).replace('</', '<\\/') + '</script>'
    head = f'<link rel="stylesheet" href="{P}assets/shop.css"><script src="{P}assets/shop.js" defer></script>'

    def subnav(cur):
        items = [('shop.html', U['shop'])] + [(f'shop-{c["id"]}.html', c['name']) for c in cats]
        a = ''.join(f'<a href="{h}"{" aria-current=page" if h == cur else ""}>{E(t)}</a>' for h, t in items)
        return (f'<nav class="shopnav" aria-label="{E(U["shop"])}">{a}<a class="cartlink" href="cart.html"{" aria-current=page" if cur == "cart.html" else ""}>'
                f'{E(U["cart"])} <span class="cartcount" data-cart-count>0</span></a></nav>')
    def card(p):
        pr = price(p['price'], p.get('price_note'))
        if p.get('kind') == 'membership': pr = ('from ' if not vi else 'từ ') + pr
        return (f'<a class="pcard" href="product-{p["slug"]}.html">{img(p["image"], p["name"])}<div class="pcb"><span class="store">{E(U["stores"][p["platform"]])}</span>'
                f'<h3>{E(p["name"])}</h3><p>{E(p["summary"])}</p><span class="price">{E(pr)}</span></div></a>')
    def grid(ps): return '<div class="pgrid">' + ''.join(card(p) for p in ps) + '</div>'
    note = '' if any_link else f'<p class="shopnote">{E(U["soon_note"])}</p>'

    out = []
    # ---------------------------------------------------------------- home of the shop
    banner = (f'<section class="shopbanner"><picture><source media="(max-width:700px)" srcset="{P}assets/shop/banner_mobile.jpg" width="750" height="640">'
              f'<img src="{P}assets/shop/banner_desktop.jpg" alt="{E(U["banner_alt"])}" width="1600" height="640"></picture>'
              f'<div class="bannertext"><h1>{E(U["title"])}</h1><p>{E(U["intro"])}</p><a class="btn" href="#cats">{E(U["browse"])}</a></div></section>')
    tiles = '<div class="cattiles" id="cats">' + ''.join(
        f'<a class="cattile" href="shop-{c["id"]}.html">{img(by_cat[c["id"]][0]["image"], "", w=300, h=300) if by_cat[c["id"]] else ""}<h3>{E(c["name"])}</h3><p>{E(c["blurb"])}</p></a>' for c in cats) + '</div>'
    how = f'<section><h2>{E(U["how_title"])}</h2><ol class="how">' + ''.join(f'<li>{E(x)}</li>' for x in U['how']) + '</ol></section>'
    secs = ''.join(f'<section><div class="sechead"><h2>{E(c["name"])}</h2><a href="shop-{c["id"]}.html">{E(U["see_all"])} →</a></div>{grid(by_cat[c["id"]][:4])}</section>' for c in cats if by_cat[c['id']])
    out.append(('shop.html', U['title'], subnav('shop.html') + banner + note + f'<section>{tiles}</section>' + secs + how + data_tag, head))
    # ---------------------------------------------------------------- category pages
    for c in cats:
        body = subnav(f'shop-{c["id"]}.html') + f'<section><h1>{E(c["name"])}</h1><p>{E(c["blurb"])}</p>{note}{grid(by_cat[c["id"]])}</section>' + data_tag
        out.append((f'shop-{c["id"]}.html', c['name'], body, head))
    # ---------------------------------------------------------------- product pages
    for p in prods:
        cat = next(c for c in cats if c['id'] == p['category'])
        st = U['stores'][p['platform']]
        gallery = [p['image']] + [vimg(p, v) for v in p['variants'] if vimg(p, v) != p['image']]
        thumbs = ''.join(f'<button type="button" class="thumb" data-img="{P}{E(g)}">{img(g, "", w=120, h=120)}</button>' for g in gallery) if len(gallery) > 1 else ''
        pr = price(p['price'], p.get('price_note'))
        cmp = f' <s class="compare">{E(price(p["compare_at"]))}</s> <span class="cmpnote">{E(p.get("compare_note", ""))}</span>' if p.get('compare_at') else ''
        vpick = ''
        if p['variants'] and not (len(p['variants']) == 1 and p['platform'] == 'marketplace' and p['variants'][0]['name'] == p['name']):
            vpick = (f'<fieldset class="variants"><legend>{E(U["choose"])}</legend>' + ''.join(
                f'<label><input type="radio" name="variant" value="{E(v["sku"])}" data-img="{P}{E(vimg(p, v))}" data-price="{v.get("price", "") if v.get("price") is not None else ""}"{" checked" if i == 0 else ""}> {E(v["name"])}</label>'
                for i, v in enumerate(p['variants'])) + '</fieldset>')
        elif p['variants']:
            vpick = f'<input type="hidden" name="variant" value="{E(p["variants"][0]["sku"])}">'
        perks = ''
        if p.get('kind') == 'membership':
            perks = f'<h2>{E(U["perks"])}</h2>' + ''.join(f'<div class="tier"><h3>{E(v["name"])} · {E(price(v["price"], "per month"))}</h3><ul>' + ''.join(f'<li>{E(x)}</li>' for x in v['perks']) + '</ul></div>' for v in p['variants'])
        L = links(p)
        if p['platform'] == 'free':
            action = f'<a class="btn" href="{P}{E(p["download"])}" download>{E(U["download_free"])}</a>'
        elif p.get('kind') in ('support', 'membership'):
            label = U['join_on' if p.get('kind') == 'membership' else 'tip_on'].format(store=st)
            qty = f'<label class="qty">{E(U["coffees"])} <input type="number" name="qty" min="1" max="20" value="1"></label>' if p.get('kind') == 'support' else ''
            action = f'{qty}<button type="button" class="btn" data-direct data-href="{E(L.get("kofi", ""))}">{E(label)}</button>'
        else:
            action = (f'<label class="qty">{E(U["qty"])} <input type="number" name="qty" min="1" max="20" value="1"></label>'
                      f'<button type="button" class="btn" data-add>{E(U["add"])}</button><p class="addmsg" role="status" hidden>{E(U["added"])} · <a href="cart.html">{E(U["go_cart"])}</a></p>')
        extra = ''
        if p['platform'] == 'marketplace':
            extra = f'<p class="mock">{E(U["mockup"])}</p>'
            delivery = U['print_delivery'] + ' ' + U['print_price']
        else:
            delivery = p.get('delivery', '')
        skus = f'<p class="skus">{E(U["sku"])}: ' + ', '.join(E(v['sku']) for v in p['variants']) + '</p>' if p['platform'] == 'marketplace' else ''
        body = (subnav(f'shop-{cat["id"]}.html') + f'<p class="crumbs"><a href="shop.html">{E(U["shop"])}</a> › <a href="shop-{cat["id"]}.html">{E(cat["name"])}</a></p>'
                f'<section class="product" data-slug="{E(p["slug"])}"><div class="gallery">{img(p["image"], p["name"], "mainimg", 900, 900, lazy=False)}<div class="thumbs">{thumbs}</div>{extra}</div>'
                f'<div class="pinfo"><span class="store">{E(U["sold_on"])} {E(st)}</span><h1>{E(p["name"])}</h1><p class="lead">{E(p["summary"])}</p>'
                f'<p class="price big" data-price>{E(pr)}{cmp}</p><form class="buy" onsubmit="return false">{vpick}{action}</form>'
                f'<h2>{E(U["details"])}</h2><ul>' + ''.join(f'<li>{E(x)}</li>' for x in p['details']) + f'</ul>{perks}<h2>{E(U["delivery"])}</h2><p>{E(delivery)}</p>{skus}</div></section>' + data_tag)
        out.append((f'product-{p["slug"]}.html', p['name'], body, head))
    # ---------------------------------------------------------------- browser-only pages (filled in by assets/shop.js)
    for fn, key, title in [('cart.html', 'cart', U['cart']), ('checkout.html', 'checkout', U['checkout']), ('order.html', 'order', U['order']),
                           ('download.html', 'download', U['download']), ('track.html', 'track', U['track']), ('email-sample.html', 'email', U['email'])]:
        body = subnav('cart.html' if key in ('cart', 'checkout') else '') + f'<section class="flow" data-page="{key}"><h1>{E(title)}</h1><div data-view><noscript><p>JavaScript is needed for the cart.</p></noscript></div></section>' + data_tag
        out.append((fn, title, body, head))
    return out
