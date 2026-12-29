/* 모바일(index.html)과 웹(web.html)의 공통 옷장.
   선택한 의상은 한 벌씩 크게 표시하고 확대 보기에서도 전체 형태를 유지한다. */
document.head.insertAdjacentHTML('beforeend',`<style>
.closet{position:relative;display:grid;grid-template-rows:minmax(0,1fr) auto;gap:8px;padding:4px 16px 10px;isolation:isolate;overflow:hidden;background:#000;color:#fff;user-select:none;-webkit-user-select:none}
#app:has(#closet){overflow-y:auto;scrollbar-width:none}
#app #closet.closet{min-height:205px;flex:1 0 205px}
#app:has(#closet) #asks{padding:14px 20px 18px}
#app:has(#closet) #asks .ask{margin-bottom:8px}
.closet .cover{position:relative;display:grid;place-items:center;width:100%;height:100%;min-height:0;overflow:hidden;border-radius:16px;border:1px solid #ffffff20;background:#f0f0f3;color:#161616;cursor:zoom-in;touch-action:pan-y}
.closet .cover .garment-image{display:grid;place-items:center;width:100%;height:100%;min-height:0;padding:8px;overflow:hidden;pointer-events:none}
.closet .garment-image>img,.closet .garment-image>svg{display:block;width:100%;height:100%;max-width:100%;max-height:100%;object-fit:contain;pointer-events:none}
.closet .zoom-label{position:absolute;right:9px;top:9px;display:flex;align-items:center;gap:5px;padding:7px 10px;border-radius:18px;color:white;background:#1c1c1edb;font-size:12px;font-weight:600;line-height:1.3;pointer-events:none}
.closet .zoom-label svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.closet .navigation{display:grid;grid-template-columns:44px minmax(0,1fr) 44px;gap:8px;align-items:center}
.closet .tag{margin:0;text-align:center;font-size:16px;font-weight:700;line-height:1.25;overflow-wrap:anywhere}
.closet .tag span{display:block;margin-top:3px;font-size:12px;font-weight:400;color:#a1a1a8}
.closet .turn{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:#2c2c2e;color:white;padding:0;cursor:pointer}
.closet .turn:disabled{opacity:.3;cursor:default}
.closet .turn svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round}
.closet .ward-empty{grid-row:1/-1}
.ward-preview{box-sizing:border-box;width:min(820px,calc(100vw - 24px));max-width:none;max-height:calc(100dvh - 24px);border:0;border-radius:20px;padding:14px;overflow:auto;background:#fff;color:#151515;color-scheme:light;font:16px/1.4 system-ui,sans-serif}
.ward-preview::backdrop{background:#000b}
.ward-preview .preview-head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:0 0 12px}
.ward-preview .preview-head strong{font-size:18px;overflow-wrap:anywhere;min-width:0}
.ward-preview .preview-head button{flex:none;background:#ececef;border:0;border-radius:20px;padding:10px 15px;font:inherit;color:#181818;cursor:pointer}
.ward-preview .preview-image{display:grid;place-items:center;width:100%;height:min(72dvh,680px);min-height:180px;background:#f1f1f4;border-radius:12px;overflow:hidden;padding:10px}
.ward-preview .preview-image>img,.ward-preview .preview-image>svg{display:block;width:100%;height:100%;max-width:100%;max-height:100%;object-fit:contain}
.ward-manager .ward-list article img{width:clamp(76px,24vw,120px);height:clamp(88px,28vw,138px);flex:none;object-fit:contain}
@media(max-width:360px){.closet{padding-inline:10px}.closet .navigation{gap:4px}.closet .tag{font-size:14px}.ward-manager .ward-list article{flex-wrap:wrap}}
</style>`);

function closet(box,list,look,start,pick){
  const escape=globalThis.Wardrobe?.html || (x=>String(x).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])));
  const chev=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  box.classList.add('closet');
  if(!list.length){box.innerHTML='<div class="ward-empty">해당 카테고리에 옷이 없어요.</div>';return;}
  box.innerHTML=`<button class="cover" type="button" aria-label="선택한 의상 크게 보기"><span class="garment-image"></span><span class="zoom-label"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6M7 10h6m-3-3v6"/></svg>크게 보기</span></button>
    <div class="navigation" role="group" aria-label="의상 탐색">
      <button class="turn prev" type="button" aria-label="이전 옷">${chev('M15 5l-7 7 7 7')}</button>
      <p class="tag" aria-live="polite"></p>
      <button class="turn next" type="button" aria-label="다음 옷">${chev('M9 5l7 7-7 7')}</button>
    </div>`;
  const cover=box.querySelector('.cover'), image=box.querySelector('.garment-image'),tag=box.querySelector('.tag'),prev=box.querySelector('.prev'),next=box.querySelector('.next');
  let now=-1, pointer=null, suppressClick=false;
  function select(i){
    const idx=Math.max(0,Math.min(list.length-1,i));
    if(now===idx||!box.isConnected)return;
    now=idx;const item=list[now];
    image.innerHTML=look(item);cover.dataset.wear=item.id;cover.setAttribute('aria-label',item.name+' 크게 보기');
    tag.innerHTML=`${escape(item.name)}<span>${item.note?escape(item.note)+' · ':''}${now+1} / ${list.length}</span>`;
    prev.disabled=now===0;next.disabled=now===list.length-1;
    pick(item.id);
  }
  function zoom(){
    const item=list[now], dialog=document.createElement('dialog');
    dialog.className='ward-preview';dialog.setAttribute('aria-label',item.name+' 확대 보기');
    dialog.innerHTML=`<div class="preview-head"><strong>${escape(item.name)}</strong><button type="button" aria-label="확대 보기 닫기">닫기</button></div><div class="preview-image">${look(item)}</div>`;
    document.body.append(dialog);
    dialog.querySelector('button').onclick=()=>dialog.close();
    dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
    dialog.addEventListener('close',()=>{dialog.remove();if(cover.isConnected)cover.focus({preventScroll:true});},{once:true});
    dialog.showModal();
  }
  prev.onclick=()=>select(now-1);next.onclick=()=>select(now+1);
  cover.onclick=()=>{if(!suppressClick)zoom();suppressClick=false;};
  box.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();select(now+(e.key==='ArrowLeft'?-1:1));}});
  cover.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;pointer={id:e.pointerId,x:e.clientX,y:e.clientY};suppressClick=false;cover.setPointerCapture(e.pointerId);});
  cover.addEventListener('pointerup',e=>{if(!pointer||pointer.id!==e.pointerId)return;const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;pointer=null;if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.25){suppressClick=true;select(now+(dx<0?1:-1));}});
  cover.addEventListener('pointercancel',()=>{pointer=null;suppressClick=false;});
  select(Math.max(0,list.findIndex(c=>c.id===start)));
}
