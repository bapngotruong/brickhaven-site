#!/usr/bin/env python3
"""Build the Brickhaven Tales website into ./site (static HTML, no dependencies).
Episodes are only listed as watchable once they are public (07:00 Asia/Ho_Chi_Minh on their date);
upcoming ones show just the title and date, so the site never spoils an episode early.
Usage: python3 build.py [--now 2026-12-30T08:00]"""
import json, os, shutil, sys, html
from datetime import datetime, timedelta, timezone
ROOT=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.join(ROOT,'site')
VN=timezone(timedelta(hours=7))
D=json.load(open(os.path.join(ROOT,'data','site.json'),encoding='utf-8'))
now=datetime.now(VN)
if '--now' in sys.argv: now=datetime.fromisoformat(sys.argv[sys.argv.index('--now')+1]).replace(tzinfo=VN)
def public_at(e): return datetime.fromisoformat(e['date']+'T07:00').replace(tzinfo=VN)
OUTS=[e for e in D['episodes'] if e['youtube'] and public_at(e)<=now]
SOON=[e for e in D['episodes'] if e not in OUTS and public_at(e)>now]
E=html.escape; S=D['site']
def fmt(d): return datetime.fromisoformat(d).strftime('%-d %b %Y')
def thumb(n):
    p=f'assets/img/eps/ep{n:02d}.jpg'; return p if os.path.exists(os.path.join(ROOT,p)) else None
NAV=[('index.html','Home'),('episodes.html','Episodes'),('characters.html','Characters'),('shop.html','Shop'),('about.html','About')]
SOCIAL=[('youtube','YouTube'),('tiktok','TikTok'),('instagram','Instagram'),('threads','Threads')]
def page(fn,title,body,desc=None):
    nav=''.join(f'<a href="{h}"{" aria-current=\"page\"" if h==fn else ""}>{t}</a>' for h,t in NAV)
    soc=''.join(f'<a href="{E(S["links"][k])}" rel="noopener">{t}</a>' for k,t in SOCIAL if S['links'].get(k))
    desc=desc or S['rule']+' '+S['slogan']
    return f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{E(title)}</title><meta name="description" content="{E(desc)}">
<meta property="og:title" content="{E(title)}"><meta property="og:description" content="{E(desc)}"><meta property="og:image" content="assets/img/banner.jpg">
<link rel="icon" href="assets/img/logo.png"><link rel="stylesheet" href="assets/style.css"></head><body>
<header class="top"><a class="brand" href="index.html"><img src="assets/img/logo.png" alt="" width="44" height="44"><span>Brickhaven Tales</span></a><nav>{nav}</nav></header>
<main>{body}</main>
<footer><div class="soc">{soc}</div><p>All characters, stories and the town of Brickhaven are original. © {now.year} Brickhaven Tales.</p></footer>
</body></html>'''
def ep_card(e):
    t=thumb(e['n']); img=f'<img src="{t}" alt="" loading="lazy" width="240" height="427">' if t else '<div class="ph"></div>'
    return (f'<a class="ep" href="https://www.youtube.com/shorts/{E(e["youtube"])}" rel="noopener">{img}<div class="epb"><span class="num">Episode {e["n"]}</span>'
            f'<h3>{E(e["title"])}</h3><p>{E(e["logline"])}</p><span class="tag">{E(e["series"])}</span></div></a>')
def soon_row(e): return f'<li><span class="num">Episode {e["n"]}</span> <b>{E(e["title"])}</b> <span class="date">{fmt(e["date"])}, 07:00 (GMT+7)</span></li>'
def cast_card(c,full=False):
    bio=f'<p>{E(c["bio"])}</p>' if full else ''
    return (f'<div class="cast"><img src="assets/img/cast/{c["id"]}.png" alt="{E(c["name"])}" loading="lazy"><h3>{E(c["name"])}</h3>'
            f'<p class="tagline">{E(c["tag"])}</p>{bio}{"<span class=tag>"+E(c["series"])+"</span>" if full else ""}</div>')
latest=OUTS[-1] if OUTS else None
hero=f'''<section class="hero"><div><h1>{E(S["rule"])}</h1><p class="slogan">{E(S["slogan"])}</p>
<p><a class="btn" href="{E(S["links"]["youtube"])}" rel="noopener">Watch on YouTube</a> <a class="btn ghost" href="episodes.html">All episodes</a></p></div>
{'<div class="player"><iframe src="https://www.youtube-nocookie.com/embed/'+E(latest["youtube"])+'" title="'+E(latest["title"])+'" allow="encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen loading="lazy"></iframe><p>Latest: Episode '+str(latest["n"])+', '+E(latest["title"])+'</p></div>' if latest else ''}</section>'''
home=hero+f'''<section><h2>Meet the town</h2><div class="castrow">{''.join(cast_card(c) for c in D["cast"])}</div><p class="more"><a href="characters.html">More about the characters →</a></p></section>
<section><h2>Three kinds of story</h2><div class="series">{''.join(f'<div><h3>{E(s["name"])}</h3><p>{E(s["blurb"])}</p></div>' for s in D["series"])}</div></section>
<section><h2>Newest episodes</h2><div class="eps">{''.join(ep_card(e) for e in OUTS[::-1][:4])}</div>{('<h3>Coming soon</h3><ul class="soon">'+''.join(soon_row(e) for e in SOON[:3])+'</ul>') if SOON else ''}</section>'''
eps=f'''<section><h1>Episodes</h1><p>New episodes every day at 07:00 (GMT+7) on YouTube Shorts, then on TikTok, Instagram and Threads.</p>
<div class="eps">{''.join(ep_card(e) for e in OUTS)}</div>{('<h2>Coming soon</h2><ul class="soon">'+''.join(soon_row(e) for e in SOON)+'</ul>') if SOON else ''}</section>'''
chars=f'''<section><h1>Characters</h1><p>Everyone in Brickhaven carries their lies on their head. Some carry towers.</p><div class="castgrid">{''.join(cast_card(c,True) for c in D["cast"])}</div></section>'''
shop_links=[(k,v) for k,v in S['shop'].items() if v]
shop=('<section><h1>Shop</h1>'+(''.join(f'<p><a class="btn" href="{E(v)}" rel="noopener">{k.title()}</a></p>' for k,v in shop_links) if shop_links else
      '<p class="note">The Brickhaven shop is being built: wallpapers, stickers, colouring pages, a comic book and more. Follow the channel to hear when it opens.</p>')+'</section>')
about=f'''<section class="about"><h1>About Brickhaven Tales</h1><p>Brickhaven Tales is an original animated series of short stories set in Brickhaven, a blocky little town with one strange rule: {E(S["rule"][len("In Brickhaven, "):])}</p>
<p>Every character, story, piece of music and the town itself are made from scratch for this series.</p>
<p>Want to say hello? Send a message on any of our social channels below.</p></section>'''
if os.path.exists(OUT): shutil.rmtree(OUT)
shutil.copytree(os.path.join(ROOT,'assets'),os.path.join(OUT,'assets'))
for fn,title,body in [('index.html',S['name']+' – '+S['slogan'],home),('episodes.html','Episodes – '+S['name'],eps),('characters.html','Characters – '+S['name'],chars),('shop.html','Shop – '+S['name'],shop),('about.html','About – '+S['name'],about)]:
    open(os.path.join(OUT,fn),'w',encoding='utf-8').write(page(fn,title,body))
open(os.path.join(OUT,'.nojekyll'),'w').close()
print(f'built {OUT}: {len(OUTS)} public episodes, {len(SOON)} upcoming (as of {now:%Y-%m-%d %H:%M} GMT+7)')
