/* Characters carousel: arrows, dots, list, swipe, keyboard, #hash, autoplay every 5 s.
   Only transform/opacity animate. Autoplay pauses on hover/focus, on touch (8 s), when the tab is hidden,
   with the pause button, and never starts with reduced motion. */
(()=>{const z=document.querySelector('.cz');if(!z)return;document.documentElement.classList.add('cz-on');
const cards=[...z.querySelectorAll('.cz-card')],infos=[...z.querySelectorAll('.cz-info')],dots=[...z.querySelectorAll('.cz-dots button')],rows=[...z.querySelectorAll('.cz-list button')],N=cards.length;
const title=z.querySelector('.cz-title'),play=z.querySelector('.cz-play');
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches,EVERY=5000,SPRING=getComputedStyle(document.documentElement).getPropertyValue('--spring').trim();
const EASE=SPRING&&CSS.supports('transition-timing-function',SPRING)?SPRING:'cubic-bezier(.23,1,.32,1)',T=SPRING?690:600;   /* same spring as the CSS */
let cur=Math.max(0,infos.findIndex(x=>'#'+x.id===location.hash)),first=true;
const mkTitle=c=>{const s=document.createElement('span');s.className='cz-t';const b=document.createElement('b');b.textContent=c.dataset.name;const i=document.createElement('i');i.textContent=c.dataset.it;s.append(b,' ',i);return s};
const swapTitle=(dir)=>{const n=mkTitle(cards[cur]);const old=[...title.children];title.append(n);
 if(first||RM){old.forEach(o=>o.remove());return}
 old.forEach(o=>{o.animate([{transform:'none',opacity:1},{transform:`translateX(${-dir*60}px)`,opacity:0}],{duration:T*.6,easing:EASE,fill:'forwards'}).onfinish=()=>o.remove()});
 n.animate([{transform:`translateX(${dir*60}px)`,opacity:0},{transform:'none',opacity:1}],{duration:T,easing:EASE,delay:T*.15,fill:'backwards'});};
const show=(i,push)=>{const dir=i<cur?-1:1;cur=(i+N)%N;
 cards.forEach((c,k)=>{let d=k-cur;if(d>N/2)d-=N;if(d<-N/2)d+=N;c.dataset.pos=Math.abs(d)>2?(d>0?3:-3):d;});
 infos.forEach((x,k)=>x.classList.toggle('on',k===cur));
 dots.forEach((x,k)=>x.setAttribute('aria-current',k===cur));rows.forEach((x,k)=>x.setAttribute('aria-current',k===cur));
 swapTitle(dir);first=false;
 if(push)history.replaceState(null,'','#'+infos[cur].id);};
/* autoplay */
let userPaused=RM,hover=false,focus=false,touchUntil=0,timer=null;
const running=()=>!userPaused&&!hover&&!focus&&!document.hidden&&Date.now()>=touchUntil;
const live=z.querySelector('.cz-infos');
const tick=()=>{if(running()){live.setAttribute('aria-live','off');show(cur+1,0);}};   /* screen readers are not interrupted every 5 s */
const restart=()=>{clearInterval(timer);timer=setInterval(tick,EVERY)};
const setPlay=()=>{play.classList.toggle('paused',userPaused);play.setAttribute('aria-label',userPaused?play.dataset.play:play.dataset.pause)};
play.onclick=()=>{userPaused=!userPaused;setPlay();restart()};
z.addEventListener('mouseenter',()=>hover=true);z.addEventListener('mouseleave',()=>{hover=false;restart()});
z.addEventListener('focusin',e=>{focus=e.target.matches(':focus-visible')});   /* keyboard focus only: a mouse click also leaves focus behind */z.addEventListener('focusout',e=>{if(!z.contains(e.relatedTarget)){focus=false;restart()}});
z.addEventListener('touchstart',()=>{touchUntil=Date.now()+8000;restart()},{passive:true});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)restart()});
/* manual controls */
const go=i=>{live.setAttribute('aria-live','polite');show(i,1);restart()};
z.querySelector('.cz-prev').onclick=()=>go(cur-1);z.querySelector('.cz-next').onclick=()=>go(cur+1);
[...dots,...rows,...cards].forEach(b=>b.addEventListener('click',()=>{if(+b.dataset.i!==cur)go(+b.dataset.i)}));
z.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){go(cur-1);e.preventDefault()}if(e.key==='ArrowRight'){go(cur+1);e.preventDefault()}});
const st=z.querySelector('.cz-stage');let x0=null;
st.addEventListener('pointerdown',e=>{x0=e.clientX});
st.addEventListener('pointerup',e=>{if(x0===null)return;const dx=e.clientX-x0;x0=null;if(Math.abs(dx)>40)go(cur+(dx<0?1:-1))});
setPlay();show(cur,0);restart();})();
