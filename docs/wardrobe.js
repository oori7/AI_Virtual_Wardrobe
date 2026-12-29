/* Shared closet, photo handling and anonymous local MVP events. No personal photos leave this
   device until an edit is explicitly requested. IndexedDB stores only registered garments. */
(() => {
  const categories={all:'전체',top:'상의',bottom:'하의',dress:'원피스',outer:'아우터',set:'코디 세트'};
  const html=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  let items=[], dbPromise;
  function db(){
    return dbPromise??=new Promise((resolve,reject)=>{
      const req=indexedDB.open('ai-virtual-wardrobe',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('garments',{keyPath:'id'});
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
  }
  async function transaction(mode,operation){
    const d=await db();
    return new Promise((resolve,reject)=>{
      const tx=d.transaction('garments',mode), request=operation(tx.objectStore('garments'));
      tx.oncomplete=()=>resolve(request.result); tx.onerror=()=>reject(tx.error); tx.onabort=()=>reject(tx.error);
    });
  }
  async function refresh(){items=(await transaction('readonly',s=>s.getAll())).sort((a,b)=>b.created-a.created);return items;}
  function event(name,props={}){
    try{const old=JSON.parse(localStorage.getItem('wardrobe-mvp-events')||'[]');old.push({name,time:new Date().toISOString(),...props});localStorage.setItem('wardrobe-mvp-events',JSON.stringify(old.slice(-500)));}catch{}
  }
  function download(url,filename){const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();}
  async function imageData(file,limit=1024){
    if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20*1024*1024)throw Error('20MB 이하 JPG, PNG, WebP 파일을 선택해 주세요.');
    const url=URL.createObjectURL(file);const img=new Image();
    try{img.src=url;await img.decode();const scale=Math.min(1,limit/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.85);}finally{URL.revokeObjectURL(url);}
  }
  const get=id=>items.find(x=>x.id===id);
  const list=(source,category,builtins)=> (source==='my'?items:builtins).filter(c=>category==='all'||c.category===category);
  const ref=id=>{const c=get(id);return c?{garment:c.url.split(',')[1],category:c.category}:{};};
  const filters=(source,cat)=>`<div class="ward-tabs"><button data-source="my" aria-pressed="${source==='my'}">MY CLOSET</button><button data-source="brand" aria-pressed="${source==='brand'}">BRAND CLOSET</button></div><div class="ward-cats">${Object.entries(categories).map(([id,name])=>`<button data-category="${id}" aria-pressed="${cat===id}">${name}</button>`).join('')}</div><div class="ward-caption">${source==='my'?'<button data-manage>＋ 내 옷 등록 · 관리</button>':'<span>기본 스타일 컬렉션 · 제휴 브랜드 없음</span>'}</div>`;
  function showManager(onChange){
    let dialog=document.getElementById('ward-manager');
    if(!dialog){
      dialog=document.createElement('dialog');dialog.id='ward-manager';dialog.className='ward-manager';
      document.body.append(dialog);
    }
    function render(editId){
      const c=get(editId);
      dialog.innerHTML=`<div class="ward-dialog-head"><h2>MY CLOSET</h2><button type="button" data-close aria-label="닫기">✕</button></div><p class="ward-help">등록한 의상은 이 브라우저에 보관됩니다. AI 적용을 누를 때만 선택한 의상 사진이 전송돼요.</p>
      <form id="ward-form"><label>의상 이름<input name="name" required maxlength="24" placeholder="예: 주말에 입는 니트" value="${html(c?.name)}"></label><label>카테고리<select name="category">${Object.entries(categories).filter(([k])=>k!=='all').map(([k,v])=>`<option value="${k}" ${c?.category===k?'selected':''}>${v}</option>`).join('')}</select></label><label>의상 사진<input type="file" name="file" accept="image/jpeg,image/png,image/webp" ${c?'':'required'}></label><div class="ward-form-actions"><button class="ward-primary" type="submit">${c?'변경사항 저장':'옷 등록하기'}</button>${c?'<button type="button" data-new>새 옷 등록</button>':''}</div><p role="alert" class="ward-error"></p></form>
      <div class="ward-list">${items.length?items.map(x=>`<article><img src="${x.url}" alt=""><div><strong>${html(x.name)}</strong><span>${categories[x.category]}</span></div><button data-edit-id="${x.id}">수정</button><button data-remove-id="${x.id}">삭제</button></article>`).join(''):'<p class="ward-help">아직 등록한 옷이 없어요.</p>'}</div>`;
      dialog.querySelector('[data-close]').onclick=()=>dialog.close();
      dialog.querySelector('[data-new]')?.addEventListener('click',()=>render());
      dialog.querySelectorAll('[data-edit-id]').forEach(b=>b.onclick=()=>render(b.dataset.editId));
      dialog.querySelectorAll('[data-remove-id]').forEach(b=>b.onclick=async()=>{if(!confirm('이 의상을 삭제할까요?'))return;try{await transaction('readwrite',s=>s.delete(b.dataset.removeId));await refresh();event('closet_delete');onChange(null);render();}catch{dialog.querySelector('.ward-error').textContent='삭제하지 못했어요.';}});
      dialog.querySelector('form').onsubmit=async e=>{
        e.preventDefault();const form=e.currentTarget, submit=form.querySelector('[type=submit]'), error=form.querySelector('.ward-error');submit.disabled=true;error.textContent='';
        try{const data=new FormData(form), name=data.get('name').trim(), cat=data.get('category'), file=data.get('file');if(!name)throw Error('의상 이름을 입력해 주세요.');if(!c&&items.length>=40)throw Error('MVP 옷장은 최대 40벌까지 등록할 수 있어요.');
          const url=file?.size?await imageData(file):c?.url;if(!url)throw Error('의상 사진을 선택해 주세요.');
          const id=c?.id||'my-'+crypto.randomUUID();await transaction('readwrite',s=>s.put({id,name,category:cat,url,created:c?.created||Date.now(),note:categories[cat]}));await refresh();event(c?'closet_update':'closet_add',{category:cat});onChange(id);render();
        }catch(err){error.textContent=err.message||'옷장에 저장하지 못했어요.';}finally{submit.disabled=false;}
      };
    }
    render();dialog.showModal();
  }
  function exportEvents(){const blob=new Blob([localStorage.getItem('wardrobe-mvp-events')||'[]'],{type:'application/json'}),u=URL.createObjectURL(blob);download(u,'wardrobe-events.json');setTimeout(()=>URL.revokeObjectURL(u),2000);}
  const ready=refresh().catch(()=>[]);
  window.Wardrobe={categories,html,get,list,ref,filters,showManager,ready,event,download,imageData,exportEvents};
})();
