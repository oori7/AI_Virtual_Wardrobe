/* 옷장: 옛 아이팟의 앨범 넘기기처럼, 정면을 보는 가운데 옷이 고른 옷이고 나머지는 양옆에 비스듬히 선다. 앱(index.html)과 웹(web.html)이 함께 쓴다. */
document.head.insertAdjacentHTML('beforeend',`<style>
.closet{--h:min(100cqh - 142px,75cqw);--w:calc(var(--h)*.75);--p:calc(var(--w)*.22);position:relative;isolation:isolate;overflow:hidden;container-type:size;background:radial-gradient(90% 60% at 50% 38%,#2b2b2f,#0000),#000;color:#fff;user-select:none;-webkit-user-select:none}
.closet .rail{position:absolute;inset:0;display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;scrollbar-width:none;padding-inline:calc(50% - var(--p)/2);cursor:grab;touch-action:pan-x}
.closet .rail::-webkit-scrollbar{display:none}
.closet .rail.drag{scroll-snap-type:none;cursor:grabbing}
.closet .rail button{flex:none;width:var(--p);height:100%;padding:0;border:0;background:none;scroll-snap-align:center;position:relative;cursor:inherit}
.closet .cover{position:absolute;top:calc((100% - 124px - var(--h))/2);left:50%;width:var(--w);height:var(--h);margin-left:calc(var(--w)/-2);border-radius:6px;overflow:hidden;background:linear-gradient(#f6f6f8,#cdcdd4);transform:perspective(900px) translate3d(var(--x,0),0,var(--z,0)) rotateY(var(--r,0deg));-webkit-box-reflect:below 3px linear-gradient(#0000 74%,#0005);will-change:transform}
.closet .cover>*{position:absolute;inset:5% 6%;width:88%;height:90%;object-fit:contain;filter:drop-shadow(0 5px 7px #0003);pointer-events:none}
.closet .cover::after{content:"";position:absolute;inset:0;background:#000;opacity:var(--k,0);pointer-events:none}
.closet .rail button:focus-visible{outline:0}.closet:has(.rail button:focus-visible) .tag{outline:3px solid #0a84ff;outline-offset:2px}
.closet .tag{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);z-index:3;min-width:180px;border-radius:10px;padding:2px 10px;margin:0;text-align:center;font-weight:600;font-size:18px;line-height:1.35;white-space:nowrap;pointer-events:none}
.closet .tag span{display:block;font-weight:400;font-size:14px;color:#a1a1a8}
.closet .turn{position:absolute;bottom:18px;left:calc(50% - 146px);width:44px;height:44px;border-radius:50%;background:#ffffff1f;color:#fff;z-index:3;display:grid;place-items:center;padding:0}
.closet .turn.next{left:auto;right:calc(50% - 146px)}.closet .turn:disabled{opacity:.3}
.closet .turn svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.500;stroke-linecap:round;stroke-linejoin:round}
</style>`);
/* box: 옷장이 들어갈 곳. list: [{id,name,note?}]. look(c): 옷 그림 HTML. start: 처음 고른 옷. pick(id): 가운데 옷이 바뀔 때 부른다. */
function closet(box,list,look,start,pick){
  const calm=matchMedia('(prefers-reduced-motion:reduce)').matches, chev=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const escape=globalThis.Wardrobe?.html || (x=>String(x));
  if(!list.length){box.innerHTML='<div class="ward-empty">해당 카테고리에 옷이 없어요.</div>';return;}
  box.classList.add('closet');
  box.innerHTML=`<button class="turn" type="button" aria-label="이전 옷">${chev('M15 5l-7 7 7 7')}</button><button class="turn next" type="button" aria-label="다음 옷">${chev('M9 5l7 7-7 7')}</button>
    <div class="rail" role="group" aria-label="옷장. 옆으로 넘겨 옷을 고르세요">${list.map(c=>`<button type="button" data-wear="${c.id}" aria-label="${escape(c.name)}"><span class="cover">${look(c)}</span></button>`).join('')}</div>
    <p class="tag" aria-live="polite"></p>`;
  const rail=box.querySelector('.rail'), items=[...rail.children], [prev,next]=box.querySelectorAll('.turn'), tag=box.querySelector('.tag');
  let now=-1, still=0, grab=null, moved=false;
  const at=i=>items[i].offsetLeft+items[i].offsetWidth/2-rail.clientWidth/2;
  /* 브라우저의 부드러운 넘기기는 자리 맞춤(scroll-snap)과 겹치면 클릭이 무시될 때가 있어 직접 움직인다 */
  let goal=0, frame=0;
  function go(i,ms=420){
    goal=Math.max(0,Math.min(list.length-1,i)); cancelAnimationFrame(frame); rail.classList.add('drag');
    const from=rail.scrollLeft, d=at(goal)-from, t0=performance.now(); if(calm) ms=1;
    const step=t=>{ const k=Math.min(1,Math.max(0,(t-t0)/ms)); rail.scrollLeft=from+d*(1-(1-k)**3); frame=k<1&&rail.isConnected?requestAnimationFrame(step):0; if(!frame){ rail.classList.remove('drag'); paint(); } }; /* 끝난 자리를 바로 알려야, 같은 순간에 아래 판 높이가 바뀌어도 앞 옷으로 되돌아가지 않는다 */
    frame=requestAnimationFrame(step);
  }
  const near=x=>items.reduce((b,_,i)=>Math.abs(at(i)-x)<Math.abs(at(b)-x)?i:b,0);
  function paint(){
    if(!rail.isConnected) return; /* 화면이 바뀐 뒤 늦게 불리면 고른 옷이 첫 옷으로 바뀐다 */
    const x=rail.scrollLeft, p=items[0].offsetWidth||1, w=items[0].firstElementChild.offsetWidth;
    items.forEach((el,i)=>{ const d=(at(i)-x)/p, c=Math.max(-1,Math.min(1,d)), k=Math.abs(c), t=el.style; /* 가운데에서 한 칸 벗어나는 동안 옆으로 비켜서며 돌아선다 */
      t.setProperty('--x',(c*w*.36).toFixed(1)+'px'); t.setProperty('--z',(-k*w*.35).toFixed(1)+'px'); t.setProperty('--r',(-c*58).toFixed(2)+'deg'); t.setProperty('--k',(k*.3+Math.min(3,Math.abs(d)-k)*.12).toFixed(3));
      t.zIndex=50-Math.round(Math.abs(d)*8); });
    const i=near(x); if(i===now) return; now=i;
    items.forEach((el,n)=>el.setAttribute('aria-pressed',n===i)); prev.disabled=i===0; next.disabled=i===list.length-1;
    tag.innerHTML=`${escape(list[i].name)}<span>${list[i].note?escape(list[i].note)+' · ':''}${i+1} / ${list.length}</span>`; pick(list[i].id);
  }
  rail.addEventListener('scroll',()=>{ paint(); clearTimeout(still); still=setTimeout(()=>{ if(!grab&&!frame) goal=now; },90); });
  prev.onclick=()=>go((frame?goal:now)-1); next.onclick=()=>go((frame?goal:now)+1); /* 빠르게 여러 번 눌러도 누른 만큼 넘어간다 */
  rail.addEventListener('click',e=>{ const b=e.target.closest('button'); if(b&&!moved) go(items.indexOf(b)); });
  rail.addEventListener('keydown',e=>{ const s={ArrowLeft:-1,ArrowRight:1}[e.key]; if(s){ e.preventDefault(); const i=Math.max(0,Math.min(list.length-1,(frame?goal:now)+s)); items[i].focus({preventScroll:true}); go(i); } });
  /* 손가락은 브라우저가 넘겨 주고, 마우스로 끄는 것만 직접 처리한다 */
  rail.addEventListener('pointerdown',e=>{ moved=false; if(e.pointerType==='mouse'&&e.button===0) grab={x:e.clientX,from:rail.scrollLeft,trail:[[e.timeStamp,e.clientX]]}; if(frame){ cancelAnimationFrame(frame); frame=0; if(!grab) rail.classList.remove('drag'); } });
  const move=e=>{ if(!rail.isConnected) return end(); if(!grab) return; const d=e.clientX-grab.x; grab.trail.push([e.timeStamp,e.clientX]); if(Math.abs(d)>5&&!moved){ moved=true; rail.classList.add('drag'); } if(moved) rail.scrollLeft=grab.from-d; };
  /* 놓기 직전 0.1초의 빠르기만큼 더 미끄러진다. 세게 밀수록 여러 벌이 지나간다. */
  const up=e=>{
    if(!grab) return; const {from,trail}=grab, x=rail.scrollLeft, s=near(from), old=trail.find(p=>e.timeStamp-p[0]<100)||[e.timeStamp,e.clientX]; grab=null;
    if(!moved){ if(Math.abs(at(near(x))-x)>1) go(near(x)); return; }
    const v=(old[1]-e.clientX)/Math.max(16,e.timeStamp-old[0]), i=near(x+v*260), d=x-from, to=i===s&&Math.abs(d)>30?s+Math.sign(d):i;
    go(to,Math.min(1300,420+Math.abs(at(Math.max(0,Math.min(list.length-1,to)))-x)*1.6));
  };
  const end=()=>{ removeEventListener('pointermove',move); removeEventListener('pointerup',up); removeEventListener('pointercancel',up); };
  addEventListener('pointermove',move); addEventListener('pointerup',up); addEventListener('pointercancel',up);
  rail.scrollLeft=at(Math.max(0,list.findIndex(c=>c.id===start))); paint();
  new ResizeObserver(()=>{ if(rail.isConnected&&!grab&&!frame&&now>=0){ rail.scrollLeft=at(now); paint(); } }).observe(rail);
}
