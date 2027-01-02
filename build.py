#!/usr/bin/env python3
"""Build the Brickhaven Tales website into ./site (static HTML, no dependencies).
English pages at the root; every other language in ./site/<lang> with its text in data/<lang>.json
(same keys as data/vi.json; anything missing falls back to English).
Episodes are only listed as watchable once they are public (07:00 Asia/Ho_Chi_Minh on their date);
upcoming ones show just the title and date, so the site never spoils an episode early.
Usage: python3 build.py [--now 2026-12-30T08:00]"""
import re,json, os, shutil, sys, html
from datetime import datetime, timedelta, timezone
ROOT=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.join(ROOT,'site')
VN=timezone(timedelta(hours=7))
D=json.load(open(os.path.join(ROOT,'data','site.json'),encoding='utf-8'))
LANGS=['en','vi','zh','ja','ko']   # English at the root, the rest in a folder each
LANG_NAMES={'en':'English','vi':'Tiếng Việt','zh':'中文','ja':'日本語','ko':'한국어'}
TR={l:json.load(open(os.path.join(ROOT,'data',f'{l}.json'),encoding='utf-8')) for l in LANGS[1:]}
VI=TR['vi']
DATEF={'en':'%-d %b %Y','vi':'%d/%m/%Y','zh':'%Y年%-m月%-d日','ja':'%Y年%-m月%-d日','ko':'%Y년 %-m월 %-d일'}
BDAYF={'en':'%-d %B','vi':'%d/%m','zh':'%-m月%-d日','ja':'%-m月%-d日','ko':'%-m월 %-d일'}
def deep(a,b):   # b over a, dict by dict, so a translation may leave keys out
    if isinstance(a,dict) and isinstance(b,dict): return {**a,**{k:deep(a.get(k),v) for k,v in b.items()}}
    return a if b is None else b
now=datetime.now(VN)
if '--now' in sys.argv: now=datetime.fromisoformat(sys.argv[sys.argv.index('--now')+1]).replace(tzinfo=VN)
HOLD=D['site'].get('hold_from','')   # releases on hold (owner, 01/01/2027): everything dated on or after this day is left out, also from Coming soon
def held(e): return bool(HOLD) and e['date']>=HOLD
def public_at(e): return datetime.fromisoformat(e['date']+'T07:00').replace(tzinfo=VN)
OUTS=[e for e in D['episodes'] if e['youtube'] and public_at(e)<=now and not held(e)]
SOON=[e for e in D['episodes'] if e not in OUTS and not held(e)]   # not yet public, or past its date but still waiting for its YouTube ID
JUNO=[e for e in D.get('juno',[]) if e['youtube'] and public_at(e)<=now][::-1]   # Juno Has to Know (new series from 01/01/2027, one world per video, no numbers): public videos only, newest first
SP_OUT=[e for e in D.get('specials',[]) if e['youtube'] and public_at(e)<=now and not held(e)]   # long videos, same rule
def _cast_now(c):   # before 07:00 on their debut day a new character shows as a black silhouette with a question mark: no name, face or bio
    d={'date':c.get('from','')}
    if 'from' not in c or (public_at(d)<=now and not held(d)): return c
    return dict(id=c['id'],img='mystery',name='???',tag='',bio='',series=c['series'],mystery='soon' if held(d) else c['from'])   # on hold: no arrival date
CAST=[_cast_now(c) for c in D['cast']]
import hashlib   # ?v=<content hash> on our CSS/JS so browsers fetch the new file right after a deploy instead of a cached old one
VER={f:hashlib.sha1(open(os.path.join(ROOT,'assets',f),'rb').read()).hexdigest()[:8] for f in ('style.css','chars.js')}
CAST_COLORS={'milo':'#ffe27a','juno':'#d2b3f5','rex':'#97e0b0','viv':'#ffc1dc','mayor':'#eab0dd','gus':'#9fdbe6','truong':'#a9cdff','mystery':'#3a3670'}   # card colour per character (from their clothes)
CAST_HEAD={'milo':19,'juno':26,'rex':31,'viv':33,'mayor':14,'gus':6,'truong':4,'mystery':4}   # % from the top of each render where the head starts: the list thumbnails centre on the face
SP_SOON=[e for e in D.get('specials',[]) if e not in SP_OUT and not held(e)]
CLASSIC_OFF=bool(D['site'].get('hide_classic'))   # owner, 02/01/2027: take the numbered Brickhaven episodes off the site (data kept; set false to bring them back)
if CLASSIC_OFF: OUTS,SOON,SP_OUT,SP_SOON=[],[],[],[]
E=html.escape; S=D['site']
def thumb(n):
    p=f'assets/img/eps/ep{n:02d}.jpg'; return p if os.path.exists(os.path.join(ROOT,p)) else None
SHOP_ON=bool(S.get('shop_enabled',False))   # shop hidden until 500 subscribers: out of the menu, pages built with noindex (shop_build.py)
import shop_build
PAGES=['index.html','episodes.html','characters.html','game.html','shop.html','about.html']
NAV=[p for p in PAGES if SHOP_ON or p!='shop.html']
SOCIAL=[('youtube','YouTube'),('tiktok','TikTok'),('instagram','Instagram'),('threads','Threads')]
EN_UI={'nav':dict(zip(PAGES,['Home','Episodes','Characters','Game','Shop','About'])),'switch_label':'Tiếng Việt','watch':'Watch on YouTube',
 'all_eps':'All episodes','latest':'Latest: Episode {n}, {title}','episode':'Episode {n}','meet':'Meet the town','more_chars':'More about the characters →',
 'three_kinds':'The series','long_title':'Long videos','long_label':'Long video · {len}','birthday':'Birthday','newest':'Newest episodes','soon':'Coming soon','time':'07:00 (GMT+7)','eps_title':'Episodes',
 'juno_kicker':'New series','juno_intro':'Every video is a different world with one strange rule, and Juno has to know the truth.','juno_watch':'Watch on YouTube','latest_juno':'Newest: {title}','classic_title':'Brickhaven episodes',
 'eps_intro':'Every episode is on YouTube Shorts, TikTok, Instagram and Threads. On YouTube, subtitles in English, Vietnamese, Filipino, Indonesian, Hindi and Portuguese.','chars_title':'Characters',
 'chars_intro':'Everyone in Brickhaven carries their lies on their head. Some carry towers.','shop_title':'Shop',
 'shop_soon':'The Brickhaven shop is being built: wallpapers, stickers, colouring pages, a comic book and more. Follow the channel to hear when it opens.',
 'about_title':'About Brickhaven Tales','about':[f'Brickhaven Tales is an original animated series of short stories set in Brickhaven, a blocky little town with one strange rule: {S["rule"][len("In Brickhaven, "):]}',
 'Every character, story, piece of music and the town itself are made from scratch for this series.','Want to say hello? Send a message on any of our social channels below.'],
 'footer':'All characters, stories and the town of Brickhaven are original.','page_titles':dict(zip(PAGES[1:],['Episodes','Characters','Brickhaven: Lie or Not?','Shop','About'])),
 'game_label':'Game · Free demo','game_title':'Brickhaven: Lie or Not?',
 'game_intro':['A detective game for your phone, set in Brickhaven, where every lie drops a glowing block onto the liar\'s head.',
  'Something has gone missing in town. Question the suspects, watch whose stack grows, read the words carved on each block, then name the culprit.',
  'The free demo has 2 cases and 10 Quick Play lines. The full game has 8 cases.'],
 'game_soon':'The full game is coming soon to itch.io. Follow the channel to hear when it opens.','game_itch':'Get the full game on itch.io',
 'game_play':'Play the free demo','game_note':'Plays right in your phone\'s browser. Your progress stays on your device. The game is in English and Vietnamese.','redirect':'The shop is closed for now. Taking you to the home page…',
 'date_time':'{date}, {time}','arrives':'Arrives {date}','someone_new':'Someone new is coming to Brickhaven.','prev_char':'Previous character','next_char':'Next character',
 'pause_auto':'Pause autoplay','play_auto':'Resume autoplay','whole_town':'The whole town','language':'Language','sound_on':'Sound on','sound_off':'Sound off',
 'promo_alt':'Promo clip: six Brickhaven townsfolk take turns jumping, waving and dancing'}

# Phone tab bar (glass, bottom of the screen): one line icon per page; the pill springs from the last page's tab to this one
_svg=lambda d:f'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">{d}</svg>'
TAB_ICON={'index.html':_svg('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>'),
 'episodes.html':_svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9l5 3-5 3z"/>'),
 'characters.html':_svg('<rect x="7" y="3" width="10" height="9" rx="2"/><path d="M4 21v-3a5 5 0 015-5h6a5 5 0 015 5v3"/>'),
 'game.html':_svg('<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 11v3M5.5 12.5h3"/><circle cx="16" cy="11.5" r=".6"/><circle cx="18" cy="13.5" r=".6"/>'),
 'shop.html':_svg('<path d="M5 8h14l-1 12H6z"/><path d="M9 8a3 3 0 016 0"/>'),
 'about.html':_svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>')}
TABJS="<script>(function(){var t=document.querySelector('.tabbar');if(!t)return;var i=+getComputedStyle(t).getPropertyValue('--i'),k='bh-tab',p=sessionStorage.getItem(k);sessionStorage.setItem(k,i);if(p!==null&&+p!==i&&i>=0&&+p>=0&&!matchMedia('(prefers-reduced-motion: reduce)').matches){t.style.setProperty('--i',p);t.classList.add('still');requestAnimationFrame(function(){requestAnimationFrame(function(){t.classList.remove('still');t.style.setProperty('--i',i)})})}})()</script>"
LANGJS="<script>document.addEventListener('click',function(e){var d=document.querySelector('details.langs[open]');if(d&&!d.contains(e.target))d.removeAttribute('open')});document.addEventListener('keydown',function(e){var d=document.querySelector('details.langs[open]');if(d&&e.key==='Escape'){d.removeAttribute('open');d.querySelector('summary').focus()}})</script>"   # closes the language menu on an outside click or Escape

def clean_urls(html):
    # Links without ".html": GitHub Pages serves shop.html for /shop and index.html for a folder. Files keep their names.
    site=S['url'].rstrip('/')+'/'
    def fix(m):
        v=m.group(2)
        if re.match(r'[a-z]+:',v) and not v.startswith(site): return m.group(0)   # other sites, mailto:
        path,rest=re.match(r'([^?#]*)(.*)',v).groups()
        if not path.endswith('.html'): return m.group(0)
        path=path[:-5]
        if path=='index' or path.endswith('/index'): path=path[:-5]
        return f'{m.group(1)}="{path or "./"}{rest}"'
    return re.sub(r'(href)="([^"]*)"',fix,html)

def build(lang):
    vi=lang=='vi'; loc=lang!='en'; L=TR.get(lang,{})   # loc: a translated page, in its own folder
    U=deep(EN_UI,L.get('ui',{})); P='../' if loc else ''   # P: path back to the site root
    rule=L.get('site',{}).get('rule',S['rule']); slogan=L.get('site',{}).get('slogan',S['slogan'])
    def fmt(d):
        return datetime.fromisoformat(d).strftime(DATEF[lang])
    def ep(e):   # localised copy of an episode (title, original title, logline)
        if not loc: return dict(e,orig=None)
        t=L.get('episodes',{}).get(str(e['n']),{}); return dict(e,title=t.get('title',e['title']),orig=e['title'],logline=t.get('logline',e.get('logline','')) if e.get('logline') else '')
    def sp(e):   # localised copy of a long video
        if not loc: return dict(e,orig=None)
        t=L.get('specials',{}).get(e['id'],{}); return dict(e,title=t.get('title',e['title']),orig=e['title'],logline=t.get('logline',e.get('logline','')) if e.get('logline') else '')
    def cast(c): return dict(c,**L.get('cast',{}).get(c['id'],{})) if loc else c
    OGIMG='<meta property="og:image" content="{url}assets/img/banner.jpg"><meta property="og:image:width" content="1600"><meta property="og:image:height" content="900">'   # product pages bring their own
    NOINDEX={'cart.html','checkout.html','order.html','track.html','download.html','email-sample.html','account.html','admin.html'}
    def page(fn,title,body,head=''):
        cur='shop.html' if fn not in PAGES and head else fn   # shop sub-pages highlight Shop
        nav=''.join(f'<a href="{h}"{" aria-current=\"page\"" if h==cur else ""}>{U["nav"][h]}</a>' for h in NAV)
        if head and not SHOP_ON: head='<meta name="robots" content="noindex">'+head
        if fn in NOINDEX and 'noindex' not in head: head='<meta name="robots" content="noindex">'+head   # carts, orders, downloads: nothing for search engines
        url=S['url'].rstrip('/')+'/'; pre='' if not loc else lang+'/'
        def rel(l): return (P if l=='en' else f'{P}{l}/')+('shop.html' if fn in ('account.html','admin.html') and l in ('zh','ja','ko') else fn)   # this page in language l (VietQR account pages exist only in en and vi: the others go to their shop)
        sw=(f'<details class="langs"><summary class="lang" aria-label="{E(U["language"])}: {LANG_NAMES[lang]}"><svg class="globe" aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.8 3.9 5.8 3.9 9s-1.3 6.2-3.9 9c-2.6-2.8-3.9-5.8-3.9-9S9.4 5.8 12 3z"/></svg> {LANG_NAMES[lang]}</summary><ul>'
            +''.join(f'<li><a href="{rel(l)}" hreflang="{l}" lang="{l}"{" aria-current=\"true\"" if l==lang else ""}>{LANG_NAMES[l]}</a></li>' for l in LANGS)+'</ul></details>')
        alts=''.join(f'<link rel="alternate" hreflang="{l}" href="{url}{"" if l=="en" else l+"/"}{fn}">' for l in LANGS)
        soc=''.join(f'<a href="{E(S["links"][k])}" rel="noopener">{t}</a>' for k,t in SOCIAL if S['links'].get(k))
        desc=rule+' '+slogan
        return f'''<!DOCTYPE html><html lang="{lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{E(title)}</title><meta name="description" content="{E(desc)}">
<link rel="canonical" href="{url}{pre}{fn}">{alts}<link rel="alternate" hreflang="x-default" href="{url}{fn}">
<meta property="og:title" content="{E(title)}"><meta property="og:description" content="{E(desc)}">{"" if "og:image" in head else OGIMG.format(url=url)}<meta property="og:url" content="{url}{pre}{"" if fn=="index.html" else fn[:-5]}"><meta property="og:type" content="website"><meta property="og:site_name" content="Brickhaven Tales"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="{P}assets/img/favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="32x32" href="{P}assets/img/favicon-32.png"><link rel="icon" type="image/png" sizes="192x192" href="{P}assets/img/favicon-192.png"><link rel="apple-touch-icon" href="{P}assets/img/apple-touch-icon.png"><link rel="stylesheet" href="{P}assets/style.css?v={VER["style.css"]}">{head}</head><body class="p-{fn[:-5]}">
<header class="top"><a class="brand" href="index.html"><img src="{P}assets/img/logo-icon.png" alt="" width="44" height="44"><span>Brickhaven Tales</span></a><nav>{nav}{sw}</nav></header>
<nav class="tabbar" aria-label="{E(U.get("menu","Menu"))}" style="--n:{len(NAV)};--i:{NAV.index(cur) if cur in NAV else -1}">{''.join(f'<a href="{h}"{" aria-current=\"page\"" if h==cur else ""}>{TAB_ICON.get(h,"")}<span>{U["nav"][h]}</span></a>' for h in NAV)}<span class="pill" aria-hidden="true"></span></nav>{TABJS}
<main>{body}</main>
<footer><div class="soc">{soc}</div><p>{E(U["footer"])} © {now.year} Brickhaven Tales.</p></footer>
{LANGJS}
</body></html>'''
    def lp(e): return f'<p>{E(e["logline"])}</p>' if e.get('logline') else ''
    def ep_card(e):
        e=ep(e); t=thumb(e['n']); img=f'<img src="{P}{t}" alt="" loading="lazy" width="240" height="427">' if t else '<div class="ph"></div>'
        orig=f'<p class="orig">{E(e["orig"])}</p>' if e['orig'] else ''
        return (f'<a class="ep" href="https://www.youtube.com/shorts/{E(e["youtube"])}" rel="noopener">{img}<div class="epb"><span class="num">{U["episode"].format(n=e["n"])}</span>'
                f'<h3>{E(e["title"])}</h3>{orig}{lp(e)}{f'<span class="tag">{E(e["series"])}</span>' if e.get("series") else ""}</div></a>')
    def sp_card(e):
        e=sp(e); t=f'assets/img/specials/{e["id"]}.jpg'; img=f'<img src="{P}{t}" alt="" loading="lazy" width="320" height="180">' if os.path.exists(os.path.join(ROOT,t)) else '<div class="ph"></div>'
        orig=f'<p class="orig">{E(e["orig"])}</p>' if e['orig'] else ''
        return (f'<a class="ep wide" href="https://www.youtube.com/watch?v={E(e["youtube"])}" rel="noopener">{img}<div class="epb"><span class="num">{U["long_label"].format(len=e["length"])}</span>'
                f'<h3>{E(e["title"])}</h3>{orig}{lp(e)}</div></a>')
    def sp_soon_row(e):
        e=sp(e); return f'<li><span class="num">{U["long_label"].format(len=e["length"])}</span> <b>{E(e["title"])}</b> <span class="date">{U["date_time"].format(date=fmt(e["date"]),time=U["time"])}</span></li>'
    def soon_row(e):   # title + date only: no logline before release
        e=ep(e); return f'<li><span class="num">{U["episode"].format(n=e["n"])}</span> <b>{E(e["title"])}</b> <span class="date">{U["date_time"].format(date=fmt(e["date"]),time=U["time"])}</span></li>'
    def cast_card(c,full=False):
        if c.get('mystery'):
            tg=U['soon'] if c['mystery']=='soon' else U['arrives'].format(date=fmt(c['mystery']))
            return (f'<div class="cast"><img src="{P}assets/img/cast/mystery.png" alt="???" loading="lazy"><h3>???</h3>'
                    f'<p class="tagline">{E(tg)}</p>{"<p>"+E(U["someone_new"])+"</p>" if full else ""}</div>')
        c=cast(c); bio=f'<p>{E(c["bio"])}</p>' if full else ''
        if full and c.get('birthday'):   # day and month only: birth years would spoil the 1966 flashback
            b=datetime.fromisoformat('2024-'+c['birthday']); bd=b.strftime(BDAYF[lang])
            bio+=f'<p class="bday">{U["birthday"]}: {bd}</p>'
        return (f'<div class="cast"><img src="{P}assets/img/cast/{c["id"]}.png" alt="{E(c["name"])}" loading="lazy"><h3>{E(c["name"])}</h3>'
                f'<p class="tagline">{E(c["tag"])}</p>{bio}{"<span class=tag>"+E(c["series"])+"</span>" if full else ""}</div>')
    latest=ep(OUTS[-1]) if OUTS else None
    if not latest and JUNO: latest={'youtube':JUNO[0]['youtube'],'title':JUNO[0]['title'],'juno':1}   # no numbered episodes shown: the hero plays the newest Juno video
    player=('<div class="player"><picture class="tower" aria-hidden="true"><source srcset="'+P+'assets/img/anim/blocks.webp" media="(prefers-reduced-motion: no-preference)"><img src="'+P+'assets/img/anim/blocks-still.webp" alt="" width="60" height="240"></picture><iframe src="https://www.youtube-nocookie.com/embed/'+E(latest["youtube"])+'" title="'+E(latest["title"])+'" allow="encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen loading="lazy"></iframe><p>'
            +E(U['latest_juno'].format(title=latest['title']) if latest.get('juno') else U['latest'].format(n=latest['n'],title=latest['title']))+'</p></div>') if latest else ''
    def rule_html(r):   # the last sentence ("Forever." / "Mãi mãi.") glows like a lie block
        m=re.match(r'^(.*(?:\. |。))(.+)$',r)   # also the Chinese/Japanese full stop, which has no space after it
        return E(r) if not m else E(m.group(1).rstrip(' '))+(' ' if m.group(1).endswith(' ') else '')+'<span class="glow">'+E(m.group(2))+'</span>'
    hero=f'''<section class="hero"><div class="herotext"><h1>{rule_html(rule)}</h1><p class="slogan">{E(slogan)}</p>
<p><a class="btn" href="{E(S["links"]["youtube"])}" rel="noopener">{U["watch"]}</a> <a class="btn ghost" href="episodes.html">{U["all_eps"]}</a></p></div>
{player}</section>'''
    blurb=lambda s: L.get('series',{}).get(s['name'],s['blurb']) if loc else s['blurb']
    def series_row(x):   # one row per series: name, blurb, the newest aired episodes of that series (owner, 30/12/2026: no three matching colour cards)
        es=[ep(e) for e in OUTS if e.get('series')==x['name']][::-1][:3]
        th=''.join(f'<a href="https://www.youtube.com/shorts/{E(e["youtube"])}" rel="noopener" title="{E(U["episode"].format(n=e["n"]))}: {E(e["title"])}"><img src="{P}{thumb(e["n"])}" alt="{E(U["episode"].format(n=e["n"]))}: {E(e["title"])}" loading="lazy" width="96" height="171"></a>' for e in es if thumb(e['n']))
        return f'<div class="srow"><div class="stxt"><h3>{E(x["name"])}</h3><p>{E(blurb(x))}</p></div><div class="sthumbs">{th}</div></div>'
    soonlist=lambda xs,h: (f'<{h}>{U["soon"]}</{h}><ul class="soon">'+''.join(soon_row(e) for e in xs)+'</ul>') if xs else ''
    def promo_video():   # square promo clip: muted autoplay loop while on screen, sound toggle; poster only under reduced motion
        v='vi' if lang=='vi' else 'en'
        return (f'<figure class="promo"><video muted loop playsinline preload="none" poster="{P}assets/promo/town-{v}.jpg" data-src="{P}assets/promo/town-{v}.mp4" width="720" height="720" aria-label="{E(U["promo_alt"])}"></video>'
                f'<button type="button" class="promo-snd" aria-pressed="false" data-on="{E(U["sound_on"])}" data-off="{E(U["sound_off"])}" aria-label="{E(U["sound_on"])}"><span aria-hidden="true">🔇</span></button></figure>'
                "<script>(function(){var f=document.querySelector('.promo');if(!f)return;var v=f.querySelector('video'),b=f.querySelector('.promo-snd');"
                "var rm=matchMedia('(prefers-reduced-motion: reduce)').matches;"
                "function load(){if(!v.src){v.src=v.dataset.src}}"
                "if(rm){v.controls=true;v.preload='none';v.addEventListener('play',load,{once:true});b.hidden=true;return}"
                "new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){load();v.play().catch(function(){})}else v.pause()})},{threshold:.25}).observe(v);"
                "b.onclick=function(){v.muted=!v.muted;var on=!v.muted;b.setAttribute('aria-pressed',on);b.setAttribute('aria-label',on?b.dataset.off:b.dataset.on);b.firstChild.textContent=on?'🔊':'🔇';if(on)v.play().catch(function(){})}})()</script>")
    def juno_sec(h):   # the new series: text, then its videos as tall cards (YouTube thumbnail cropped to 9:16, kept in assets/img/juno)
        if not JUNO: return ''
        cards=''.join(f'<a class="jcard" href="https://www.youtube.com/shorts/{E(e["youtube"])}" rel="noopener"><img src="{P}assets/img/juno/{E(e["youtube"])}.jpg" alt="" loading="lazy" width="480" height="853"><span>{E(e["title"])}</span></a>' for e in JUNO)
        return (f'<section class="juno"><div class="jtxt"><p class="kicker">{U["juno_kicker"]}</p><{h}>Juno Has to Know</{h}><p>{E(U["juno_intro"])}</p>'
                f'<p><a class="btn" href="https://www.youtube.com/shorts/{E(JUNO[0]["youtube"])}" rel="noopener">{U["juno_watch"]}</a></p></div><div class="jvids">{cards}</div></section>')
    home=hero+f'''{juno_sec('h2')}<section><h2>{U["meet"]}</h2>{promo_video()}<div class="castrow">{''.join(cast_card(c) for c in CAST)}</div><p class="more"><a href="characters.html">{U["more_chars"]}</a></p></section>
'''+('' if CLASSIC_OFF else f'''<section><h2>{U["three_kinds"]}</h2><div class="series">{''.join(series_row(x) for x in D["series"])}</div></section>
<section><h2>{U["newest"]}</h2><div class="eps">{''.join(ep_card(e) for e in OUTS[::-1][:4])}</div>{soonlist(SOON[:3],'h3')}</section>''')
    eps=f'''<section class="epshead"><h1>{U["eps_title"]}</h1></section>{juno_sec('h2')}'''+('' if CLASSIC_OFF else f'''<section><h2>{U["classic_title"]}</h2><p>{E(U["eps_intro"])}</p>
<div class="eps">{''.join(ep_card(e) for e in OUTS)}</div>{soonlist(SOON,'h2')}</section>''')
    if SP_OUT or SP_SOON:
        eps+=(f'<section><h2>{U["long_title"]}</h2>'+(f'<div class="eps wide">{"".join(sp_card(e) for e in SP_OUT)}</div>' if SP_OUT else '')
              +(f'<h3>{U["soon"]}</h3><ul class="soon">'+''.join(sp_soon_row(e) for e in SP_SOON)+'</ul>' if SP_SOON else '')+'</section>')
    def anim_imgs(img):   # looping 3D clip (only the card in front plays it) over a still from the same render
        if not os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)),'assets','img','anim',img+'.webp')): return ''
        return (f'<img class="cz-st" src="{P}assets/img/anim/{img}-still.webp" alt="" draggable="false" width="480" height="640">'
                f'<img class="cz-an" src="{P}assets/img/anim/{img}.webp" alt="" draggable="false" width="420" height="560">')
    def cz_parts(c,i):   # one character in the characters carousel: card picture, info block, list row
        col=CAST_COLORS.get('mystery' if c.get('mystery') else c['id'],'#ffd76a')
        if c.get('mystery'):
            name='???'; tag=U['soon'] if c['mystery']=='soon' else U['arrives'].format(date=fmt(c['mystery'])); img='mystery'; alt='???'
            body='<p>'+E(U['someone_new'])+'</p>'
        else:
            c=cast(c); name=c['name']; tag=c['tag']; img=c['id']; alt=name; body=f'<p>{E(c["bio"])}</p>'
            if c.get('birthday'):   # day and month only: birth years would spoil the 1966 flashback
                b=datetime.fromisoformat('2024-'+c['birthday']); body+=f'<p class="bday">{U["birthday"]}: {b.strftime(BDAYF[lang])}</p>'
            body+=f'<span class="tag">{E(c["series"])}</span>'
        src=f'{P}assets/img/cast/{img}.png'; slug='c-'+(c['id'] if not c.get('mystery') else 'new')
        card=f'<button type="button" class="cz-card" data-i="{i}" data-name="{E(name)}" data-it="{E(tag)}" style="--c:{col}" aria-label="{E(name)}" tabindex="-1">{anim_imgs(img) or f'<img src="{src}" alt="" draggable="false"{"" if i<2 else " loading=lazy"}>'}</button>'
        info=(f'<article class="cz-info" data-i="{i}" id="{slug}" style="--c:{col}"><img class="cz-mini" src="{src}" alt="{E(alt)}" loading="lazy">'
              f'<p class="cz-count">{i+1:02d} / {len(CAST):02d}</p><h2 class="cz-name">{E(name)}</h2><p class="tagline">{E(tag)}</p>{body}</article>')
        fy=min(100,max(0,round((CAST_HEAD.get(img,10)+11)*1.2-8)))
        row=f'<li><button type="button" data-i="{i}" style="--c:{col};--fy:{fy}%"><img src="{src}" alt="" loading="lazy"><span><b>{E(name)}</b><small>{E(tag)}</small></span></button></li>'
        return card,info,row
    P3=[cz_parts(c,i) for i,c in enumerate(CAST)]
    prev,nxt=U['prev_char'],U['next_char']
    chars=f'''<section class="chars"><h1>{U["chars_title"]}</h1><p>{E(U["chars_intro"])}</p>
<div class="cz" aria-roledescription="carousel" aria-label="{E(U["chars_title"])}">
<div class="cz-stage" aria-hidden="true"><p class="cz-title"></p><span class="cz-deco d1"></span><span class="cz-deco d2"></span><span class="cz-deco d3"></span>{''.join(x[0] for x in P3)}</div>
<div class="cz-ctrl"><button type="button" class="cz-prev" aria-label="{prev}">←</button><div class="cz-dots">{''.join(f'<button type="button" data-i="{i}" aria-label="{i+1}"></button>' for i in range(len(CAST)))}</div><button type="button" class="cz-next" aria-label="{nxt}">→</button><button type="button" class="cz-play" aria-label="{E(U["pause_auto"])}" data-pause="{E(U["pause_auto"])}" data-play="{E(U["play_auto"])}"><span aria-hidden="true"></span></button></div>
<div class="cz-body"><div class="cz-infos" aria-live="polite">{''.join(x[1] for x in P3)}</div>
<aside class="cz-list"><h2>{E(U["whole_town"])}</h2><ul>{''.join(x[2] for x in P3)}</ul></aside></div></div>
<script src="{P}assets/chars.js?v={VER["chars.js"]}" defer></script></section>'''
    G=S.get('game',{}); itch=G.get('itch','')
    game=(f'<section class="about"><h1>{E(U["game_title"])}</h1>'+''.join(f'<p>{E(p)}</p>' for p in U['game_intro'])
          +f'<p><a class="btn" href="{P}play/">{E(U["game_play"])}</a>'+(f'<a class="btn ghost" href="{E(itch)}" rel="noopener">{E(U["game_itch"])}</a>' if itch else '')+'</p>'
          +f'<p>{E(U["game_note"])}</p>'+('' if itch else f'<p class="note">{E(U["game_soon"])}</p>')+'</section>')
    about=f'<section class="about"><h1>{U["about_title"]}</h1>'+''.join(f'<p>{E(p)}</p>' for p in U['about'])+'</section>'
    d=os.path.join(OUT,lang) if loc else OUT; os.makedirs(d,exist_ok=True)
    for fn,body in zip([p for p in PAGES if p!='shop.html'],[home,eps,chars,game,about]):
        title=S['name']+' – '+slogan if fn=='index.html' else U['page_titles'][fn]+' – '+S['name']
        open(os.path.join(d,fn),'w',encoding='utf-8').write(clean_urls(page(fn,title,body)))
    for fn,title,body,head in shop_build.pages(ROOT,S,L,lang,now,VN):   # shop.html, categories, products, cart and order flow
        open(os.path.join(d,fn),'w',encoding='utf-8').write(clean_urls(page(fn,title+' – '+S['name'],body,head)))

if os.path.exists(OUT): shutil.rmtree(OUT)
shutil.copytree(os.path.join(ROOT,'assets'),os.path.join(OUT,'assets'))
shutil.copytree(os.path.join(ROOT,'play'),os.path.join(OUT,'play'))   # free demo of the game, built in the private repo (game/dist/demo)
# Keep unreleased pictures off the site until they go public: a new character's render before 07:00 on
# their debut day, thumbnails of episodes and long videos that are not out yet, and social slides are unaffected.
for c in D['cast']:
    if c.get('from') and (public_at({'date':c['from']})>now or held({'date':c['from']})):
        for ext in ('png','jpg','webp'):
            f=os.path.join(OUT,'assets','img','cast',f"{c['id']}.{ext}")
            if os.path.exists(f): os.remove(f)
for e in [e for e in D['episodes'] if e not in OUTS]:
    f=os.path.join(OUT,'assets','img','eps',f"ep{e['n']:02d}.jpg")
    if os.path.exists(f): os.remove(f)
for e in [e for e in D.get('specials',[]) if e not in SP_OUT]:
    f=os.path.join(OUT,'assets','img','specials',f"{e['id']}.jpg")
    if os.path.exists(f): os.remove(f)
for _l in LANGS: build(_l)
open(os.path.join(OUT,'.nojekyll'),'w').close()
# search engines: sitemap of the public pages (both languages), robots.txt, and a friendly 404
_base=S['url'].rstrip('/')+'/'
def _loc(rel): return _base+(rel[:-len('index.html')] if rel.endswith('index.html') else rel[:-5])
_rel=[]   # page file names that are public (not noindex, not a redirect), checked on the English copy
for _f in sorted(os.listdir(OUT)):
    if not _f.endswith('.html') or _f=='404.html': continue
    _h=open(os.path.join(OUT,_f),encoding='utf-8').read(4000)
    if 'noindex' not in _h and 'http-equiv="refresh"' not in _h: _rel.append(_f)
def _alts(f): return ''.join(f'<xhtml:link rel="alternate" hreflang="{l}" href="{_loc(("" if l=="en" else l+"/")+f)}"/>' for l in LANGS)
_sm=''.join(f'<url><loc>{_loc(("" if l=="en" else l+"/")+f)}</loc>{_alts(f)}</url>' for f in _rel for l in LANGS)
open(os.path.join(OUT,'sitemap.xml'),'w',encoding='utf-8').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'+_sm+'</urlset>\n')
open(os.path.join(OUT,'robots.txt'),'w').write(f'User-agent: *\nAllow: /\nSitemap: {_base}sitemap.xml\n')
_home=open(os.path.join(OUT,'index.html'),encoding='utf-8').read()
_nf=('<section class="about"><h1>Page not found</h1><p>This page is not here. Maybe it was a lie and it popped.</p>'
     '<p lang="vi"><b>Không tìm thấy trang.</b> Trang này không có ở đây. Chắc là một lời nói dối và nó đã nổ mất rồi.</p><p>'
     +' '.join(f'<a class="btn{"" if l=="en" else " ghost"}" href="/{"" if l=="en" else l+"/"}" lang="{l}">{LANG_NAMES[l]}</a>' for l in LANGS)+'</p></section>')
_nf=re.sub(r'<main>.*</main>','<main>'+_nf.replace('\\','\\\\')+'</main>',_home,flags=re.S)
_nf=re.sub(r'<title>[^<]*</title>','<title>Page not found – Brickhaven Tales</title><meta name="robots" content="noindex">',_nf,count=1)
_nf=re.sub(r'(href|src)="(?!https?:|/|#|mailto:)([^"]*)"',r'\1="/\2"',_nf)   # a 404 can be served at any depth: make links absolute
_nf=_nf.replace('href="/./"','href="/"')
_nf=re.sub(r' aria-current="page"','',_nf)   # no menu item is the current page
_nf=re.sub(r'<link rel="(canonical|alternate)"[^>]*>|<meta property="og:url"[^>]*>','',_nf)   # a 404 has no address of its own
open(os.path.join(OUT,'404.html'),'w',encoding='utf-8').write(_nf)
shutil.copy(os.path.join(ROOT,'assets','img','favicon.ico'),os.path.join(OUT,'favicon.ico'))   # browsers also ask for /favicon.ico
# Visitor counts: Cloudflare Web Analytics (free, no cookies). Off until site.json has "cf_beacon": "<the site's public token>".
_tok=str(S.get('cf_beacon') or '')
if re.fullmatch(r'[0-9a-f]{32}',_tok):
    _beacon=f'<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon=\'{{"token":"{_tok}"}}\'></script>'
    for _d,_,_fs in os.walk(OUT):
        for _f in _fs:
            if not _f.endswith('.html'): continue
            _p=os.path.join(_d,_f); _h=open(_p,encoding='utf-8').read()
            if 'cloudflareinsights' in _h or '</body>' not in _h or 'http-equiv="refresh"' in _h: continue
            open(_p,'w',encoding='utf-8').write(_h.replace('</body>',_beacon+'</body>',1))
elif _tok: print('cf_beacon in site.json is not a 32-character hex token: analytics left off')
print(f'built {OUT} ({" + ".join(LANGS)}): {len(OUTS)} public episodes, {len(SOON)} upcoming, {len(SP_OUT)}+{len(SP_SOON)} long videos (as of {now:%Y-%m-%d %H:%M} GMT+7)')
