/* Characters carousel: arrows, dots, list, swipe, keyboard, #hash. Only transform/opacity animate. */
(()=>{const z=document.querySelector('.cz');if(!z)return;document.documentElement.classList.add('cz-on');
const cards=[...z.querySelectorAll('.cz-card')],infos=[...z.querySelectorAll('.cz-info')],dots=[...z.querySelectorAll('.cz-dots button')],rows=[...z.querySelectorAll('.cz-list button')],N=cards.length;
let cur=Math.max(0,infos.findIndex(x=>'#'+x.id===location.hash));
const show=(i,push)=>{cur=(i+N)%N;
 cards.forEach((c,k)=>{let d=k-cur;if(d>N/2)d-=N;if(d<-N/2)d+=N;c.dataset.pos=Math.abs(d)>2?(d>0?3:-3):d;});
 infos.forEach((x,k)=>x.classList.toggle('on',k===cur));
 dots.forEach((x,k)=>x.setAttribute('aria-current',k===cur));rows.forEach((x,k)=>x.setAttribute('aria-current',k===cur));
 if(push)history.replaceState(null,'','#'+infos[cur].id);};
z.querySelector('.cz-prev').onclick=()=>show(cur-1,1);z.querySelector('.cz-next').onclick=()=>show(cur+1,1);
[...dots,...rows,...cards].forEach(b=>b.addEventListener('click',()=>show(+b.dataset.i,1)));
z.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){show(cur-1,1);e.preventDefault()}if(e.key==='ArrowRight'){show(cur+1,1);e.preventDefault()}});
const st=z.querySelector('.cz-stage');let x0=null;
st.addEventListener('pointerdown',e=>{x0=e.clientX});
st.addEventListener('pointerup',e=>{if(x0===null)return;const dx=e.clientX-x0;x0=null;if(Math.abs(dx)>40)show(cur+(dx<0?1:-1),1)});
show(cur,0);})();
