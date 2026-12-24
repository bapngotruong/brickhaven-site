#!/usr/bin/env python3
"""Build the Brickhaven Tales website into ./site (static HTML, no dependencies).
English pages at the root, Vietnamese pages in ./site/vi (text from data/vi.json).
Episodes are only listed as watchable once they are public (07:00 Asia/Ho_Chi_Minh on their date);
upcoming ones show just the title and date, so the site never spoils an episode early.
Usage: python3 build.py [--now 2026-12-30T08:00]"""
import re,json, os, shutil, sys, html
from datetime import datetime, timedelta, timezone
ROOT=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.join(ROOT,'site')
VN=timezone(timedelta(hours=7))
D=json.load(open(os.path.join(ROOT,'data','site.json'),encoding='utf-8'))
VI=json.load(open(os.path.join(ROOT,'data','vi.json'),encoding='utf-8'))
now=datetime.now(VN)
if '--now' in sys.argv: now=datetime.fromisoformat(sys.argv[sys.argv.index('--now')+1]).replace(tzinfo=VN)
def public_at(e): return datetime.fromisoformat(e['date']+'T07:00').replace(tzinfo=VN)
OUTS=[e for e in D['episodes'] if e['youtube'] and public_at(e)<=now]
SOON=[e for e in D['episodes'] if e not in OUTS]   # not yet public, or past its date but still waiting for its YouTube ID
SP_OUT=[e for e in D.get('specials',[]) if e['youtube'] and public_at(e)<=now]   # long videos, same rule
def _cast_now(c):   # before 07:00 on their debut day a new character shows as a black silhouette with a question mark: no name, face or bio
    if 'from' not in c or public_at({'date':c['from']})<=now: return c
    return dict(id=c['id'],img='mystery',name='???',tag='',bio='',series=c['series'],mystery=c['from'])
CAST=[_cast_now(c) for c in D['cast']]
SP_SOON=[e for e in D.get('specials',[]) if e not in SP_OUT]
E=html.escape; S=D['site']
def thumb(n):
    p=f'assets/img/eps/ep{n:02d}.jpg'; return p if os.path.exists(os.path.join(ROOT,p)) else None
SHOP_ON=bool(S.get('shop_enabled',False))   # shop hidden until 500 subscribers: out of the menu, pages built with noindex (shop_build.py)
import shop_build
PAGES=['index.html','episodes.html','characters.html','game.html','shop.html','about.html']
NAV=[p for p in PAGES if SHOP_ON or p!='shop.html']
CUBE='<i class="f1"></i><i class="f2"></i><i class="f3"></i><i class="f4"></i><i class="f5"></i><i class="f6"></i>'   # one 3D lie block (CSS)
SOCIAL=[('youtube','YouTube'),('tiktok','TikTok'),('instagram','Instagram'),('threads','Threads')]
EN_UI={'nav':dict(zip(PAGES,['Home','Episodes','Characters','Game','Shop','About'])),'switch_label':'Tiếng Việt','watch':'Watch on YouTube',
 'all_eps':'All episodes','latest':'Latest: Episode {n}, {title}','episode':'Episode {n}','meet':'Meet the town','more_chars':'More about the characters →',
 'three_kinds':'Three kinds of story','long_title':'Long videos','long_label':'Long video · {len}','birthday':'Birthday','newest':'Newest episodes','soon':'Coming soon','time':'07:00 (GMT+7)','eps_title':'Episodes',
 'eps_intro':'New episodes every day at 07:00 (GMT+7) on YouTube Shorts, then on TikTok, Instagram and Threads. On YouTube, subtitles in English, Vietnamese, Filipino, Indonesian, Hindi and Portuguese.','chars_title':'Characters',
 'chars_intro':'Everyone in Brickhaven carries their lies on their head. Some carry towers.','shop_title':'Shop',
 'shop_soon':'The Brickhaven shop is being built: wallpapers, stickers, colouring pages, a comic book and more. Follow the channel to hear when it opens.',
 'about_title':'About Brickhaven Tales','about':[f'Brickhaven Tales is an original animated series of short stories set in Brickhaven, a blocky little town with one strange rule: {S["rule"][len("In Brickhaven, "):]}',
 'Every character, story, piece of music and the town itself are made from scratch for this series.','Want to say hello? Send a message on any of our social channels below.'],
 'footer':'All characters, stories and the town of Brickhaven are original.',
 'cta_title':'A new episode every morning at 07:00.','cta_next':'Next: Episode {n}, {title} · {date}','f_watch':'Explore','f_follow':'Follow the town','page_titles':dict(zip(PAGES[1:],['Episodes','Characters','Brickhaven: Lie or Not?','Shop','About'])),
 'game_label':'Game · Coming soon','game_title':'Brickhaven: Lie or Not?',
 'game_intro':['A quick game for your phone, set in Brickhaven. A townsperson says one thing. You decide: truth or lie?',
  'If it was a lie, a glowing block drops onto their head, with their words carved on it. If it was true, nothing happens. Every answer comes with the rule behind it.'],
 'game_soon':'Coming soon. Follow the channel to hear when you can play.','game_itch':'Get it on itch.io','redirect':'The shop is closed for now. Taking you to the home page…'}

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
    vi=lang=='vi'; U=VI['ui'] if vi else EN_UI; P='../' if vi else ''   # P: path back to the site root
    rule=VI['site']['rule'] if vi else S['rule']; slogan=VI['site']['slogan'] if vi else S['slogan']
    def fmt(d):
        x=datetime.fromisoformat(d); return x.strftime('%d/%m/%Y') if vi else x.strftime('%-d %b %Y')
    def ep(e):   # localised copy of an episode (title, original title, logline)
        if not vi: return dict(e,orig=None)
        t=VI['episodes'].get(str(e['n']),{}); return dict(e,title=t.get('title',e['title']),orig=e['title'],logline=t.get('logline',e.get('logline','')) if e.get('logline') else '')
    def sp(e):   # localised copy of a long video
        if not vi: return dict(e,orig=None)
        t=VI.get('specials',{}).get(e['id'],{}); return dict(e,title=t.get('title',e['title']),orig=e['title'],logline=t.get('logline',e.get('logline','')) if e.get('logline') else '')
    def cast(c): return dict(c,**VI['cast'].get(c['id'],{})) if vi else c
    def page(fn,title,body,head=''):
        cur='shop.html' if fn not in PAGES and head else fn   # shop sub-pages highlight Shop
        nav=''.join(f'<a href="{h}"{" aria-current=\"page\"" if h==cur else ""}>{U["nav"][h]}</a>' for h in NAV)
        if head and not SHOP_ON: head='<meta name="robots" content="noindex">'+head
        other=f'../{fn}' if vi else f'vi/{fn}'; url=S['url'].rstrip('/')+'/'
        sw=f'<a class="lang" href="{other}" hreflang="{"en" if vi else "vi"}" lang="{"en" if vi else "vi"}">{U["switch_label"]}</a>'
        soc=''.join(f'<a href="{E(S["links"][k])}" rel="noopener">{t}</a>' for k,t in SOCIAL if S['links'].get(k))
        desc=rule+' '+slogan
        flinks=''.join(f'<a href="{h}">{U["nav"][h]}</a>' for h in NAV)
        nxt=ep(SOON[0]) if SOON else None
        cta='' if head else (f'<section class="cta"><div class="ctabox"><div class="cube3 sm" aria-hidden="true">{CUBE}</div><div><h2>{E(U["cta_title"])}</h2>'
             +(f'<p>{E(U["cta_next"].format(n=nxt["n"],title=nxt["title"],date=fmt(nxt["date"])))}</p>' if nxt else '')
             +f'<p class="ctabtn"><a class="btn" href="{E(S["links"]["youtube"])}" rel="noopener">{U["watch"]}</a> <a class="btn ghost" href="episodes.html">{U["all_eps"]}</a></p></div></div></section>')
        return f'''<!DOCTYPE html><html lang="{lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{E(title)}</title><meta name="description" content="{E(desc)}">
<link rel="alternate" hreflang="en" href="{url}{fn}"><link rel="alternate" hreflang="vi" href="{url}vi/{fn}">
<meta property="og:title" content="{E(title)}"><meta property="og:description" content="{E(desc)}"><meta property="og:image" content="{P}assets/img/banner.jpg">
<link rel="icon" href="{P}assets/img/favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="32x32" href="{P}assets/img/favicon-32.png"><link rel="icon" type="image/png" sizes="192x192" href="{P}assets/img/favicon-192.png"><link rel="apple-touch-icon" href="{P}assets/img/apple-touch-icon.png"><link rel="stylesheet" href="{P}assets/style.css">{head}</head><body>
<header class="top"><a class="brand" href="index.html"><img src="{P}assets/img/logo.png" alt="" width="44" height="44"><span>Brickhaven Tales</span></a><nav>{nav}{sw}</nav></header>
<main>{body}</main>{cta}
<footer><div class="fwrap"><div class="fbrand"><a class="brand" href="index.html"><img src="{P}assets/img/logo.png" alt="" width="44" height="44" loading="lazy"><span>Brickhaven Tales</span></a><p>{E(rule)}</p></div>
<div class="fcol"><h2>{E(U["f_watch"])}</h2>{flinks}</div><div class="fcol soc"><h2>{E(U["f_follow"])}</h2>{soc}</div></div>
<p class="fine">{E(U["footer"])} © {now.year} Brickhaven Tales.</p></footer>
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
        e=sp(e); return f'<li><span class="num">{U["long_label"].format(len=e["length"])}</span> <b>{E(e["title"])}</b> <span class="date">{fmt(e["date"])}, {U["time"]}</span></li>'
    def soon_row(e):   # title + date only: no logline before release
        e=ep(e); return f'<li><span class="num">{U["episode"].format(n=e["n"])}</span> <b>{E(e["title"])}</b> <span class="date">{fmt(e["date"])}, {U["time"]}</span></li>'
    def cast_card(c,full=False):
        if c.get('mystery'):
            d=fmt(c['mystery']); tg=f'Ra mắt {d}' if vi else f'Arrives {d}'
            return (f'<div class="cast"><img src="{P}assets/img/cast/mystery.png" alt="???" loading="lazy"><h3>???</h3>'
                    f'<p class="tagline">{E(tg)}</p>{"<p>"+E("Một nhân vật mới sắp tới Brickhaven." if vi else "Someone new is coming to Brickhaven.")+"</p>" if full else ""}</div>')
        c=cast(c); bio=f'<p>{E(c["bio"])}</p>' if full else ''
        if full and c.get('birthday'):   # day and month only: birth years would spoil the 1966 flashback
            b=datetime.fromisoformat('2024-'+c['birthday']); bd=b.strftime('%d/%m') if vi else b.strftime('%-d %B')
            bio+=f'<p class="bday">{U["birthday"]}: {bd}</p>'
        return (f'<div class="cast"><img src="{P}assets/img/cast/{c["id"]}.png" alt="{E(c["name"])}" loading="lazy"><h3>{E(c["name"])}</h3>'
                f'<p class="tagline">{E(c["tag"])}</p>{bio}{"<span class=tag>"+E(c["series"])+"</span>" if full else ""}</div>')
    latest=ep(OUTS[-1]) if OUTS else None
    player=('<div class="player"><div class="tower" aria-hidden="true"><div class="stack"><div class="cb">'+CUBE+'</div><div class="cb">'+CUBE+'</div><div class="cb drop">'+CUBE+'</div></div></div><iframe src="https://www.youtube-nocookie.com/embed/'+E(latest["youtube"])+'" title="'+E(latest["title"])+'" allow="encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen loading="lazy"></iframe><p>'
            +E(U['latest'].format(n=latest['n'],title=latest['title']))+'</p></div>') if latest else ''
    def rule_html(r):   # the last sentence ("Forever." / "Mãi mãi.") glows like a lie block
        i=r.rstrip('.').rfind('. ')
        return E(r) if i<0 else E(r[:i+1])+' <span class="glow">'+E(r[i+2:])+'</span>'
    hero=f'''<section class="hero"><div class="herotext"><h1>{rule_html(rule)}</h1><p class="slogan">{E(slogan)}</p>
<p><a class="btn" href="{E(S["links"]["youtube"])}" rel="noopener">{U["watch"]}</a> <a class="btn ghost" href="episodes.html">{U["all_eps"]}</a></p></div>
{player}</section><script>/* tilt the 3D lie tower toward the pointer (mouse only, skipped with reduced motion) */
(()=>{{const t=document.querySelector('.tower'),h=document.querySelector('.hero');if(!t||!h||!matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches)return;
let raf=0;h.addEventListener('pointermove',e=>{{const r=h.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;
cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{{t.style.transform=`rotateX(${{(-y*14).toFixed(2)}}deg) rotateY(${{(x*20).toFixed(2)}}deg)`}})}});
h.addEventListener('pointerleave',()=>{{t.style.transform=''}})}})()</script>'''
    blurb=lambda s: VI['series'].get(s['name'],s['blurb']) if vi else s['blurb']
    soonlist=lambda xs,h: (f'<{h}>{U["soon"]}</{h}><ul class="soon">'+''.join(soon_row(e) for e in xs)+'</ul>') if xs else ''
    home=hero+f'''<section><h2>{U["meet"]}</h2><div class="castrow">{''.join(cast_card(c) for c in CAST)}</div><p class="more"><a href="characters.html">{U["more_chars"]}</a></p></section>
<section><h2>{U["three_kinds"]}</h2><div class="series">{''.join(f'<div><h3>{E(s["name"])}</h3><p>{E(blurb(s))}</p></div>' for s in D["series"])}</div></section>
<section><h2>{U["newest"]}</h2><div class="eps">{''.join(ep_card(e) for e in OUTS[::-1][:4])}</div>{soonlist(SOON[:3],'h3')}</section>'''
    eps=f'''<section><h1>{U["eps_title"]}</h1><p>{E(U["eps_intro"])}</p>
<div class="eps">{''.join(ep_card(e) for e in OUTS)}</div>{soonlist(SOON,'h2')}</section>'''
    if SP_OUT or SP_SOON:
        eps+=(f'<section><h2>{U["long_title"]}</h2>'+(f'<div class="eps wide">{"".join(sp_card(e) for e in SP_OUT)}</div>' if SP_OUT else '')
              +(f'<h3>{U["soon"]}</h3><ul class="soon">'+''.join(sp_soon_row(e) for e in SP_SOON)+'</ul>' if SP_SOON else '')+'</section>')
    chars=f'''<section><h1>{U["chars_title"]}</h1><p>{E(U["chars_intro"])}</p><div class="castgrid">{''.join(cast_card(c,True) for c in CAST)}</div></section>'''
    G=S.get('game',{}); itch=G.get('itch','')
    game=(f'<section class="about"><h1>{E(U["game_title"])}</h1>'+''.join(f'<p>{E(p)}</p>' for p in U['game_intro'])
          +(f'<p><a class="btn" href="{E(itch)}" rel="noopener">{E(U["game_itch"])}</a></p>' if itch else f'<p class="note">{E(U["game_soon"])}</p>')+'</section>')
    about=f'<section class="about"><h1>{U["about_title"]}</h1>'+''.join(f'<p>{E(p)}</p>' for p in U['about'])+'</section>'
    d=os.path.join(OUT,'vi') if vi else OUT; os.makedirs(d,exist_ok=True)
    for fn,body in zip([p for p in PAGES if p!='shop.html'],[home,eps,chars,game,about]):
        title=S['name']+' – '+slogan if fn=='index.html' else U['page_titles'][fn]+' – '+S['name']
        open(os.path.join(d,fn),'w',encoding='utf-8').write(clean_urls(page(fn,title,body)))
    for fn,title,body,head in shop_build.pages(ROOT,S,VI,vi,now,VN):   # shop.html, categories, products, cart and order flow
        open(os.path.join(d,fn),'w',encoding='utf-8').write(clean_urls(page(fn,title+' – '+S['name'],body,head)))

if os.path.exists(OUT): shutil.rmtree(OUT)
shutil.copytree(os.path.join(ROOT,'assets'),os.path.join(OUT,'assets'))
build('en'); build('vi')
open(os.path.join(OUT,'.nojekyll'),'w').close()
shutil.copy(os.path.join(ROOT,'assets','img','favicon.ico'),os.path.join(OUT,'favicon.ico'))   # browsers also ask for /favicon.ico
print(f'built {OUT} (en + vi): {len(OUTS)} public episodes, {len(SOON)} upcoming, {len(SP_OUT)}+{len(SP_SOON)} long videos (as of {now:%Y-%m-%d %H:%M} GMT+7)')
