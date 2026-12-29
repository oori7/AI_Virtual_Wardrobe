/* Saved results: explicit saves only. Hosted sites retain images in the same browser;
   the localhost Python server writes them to the project's gallery directory. */
(() => {
  const LIMIT=20*1024*1024, store='photos', cache=new Map();
  let connection, localCheck;
  const isLocal=()=>/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  function db(){
    return connection??=new Promise((resolve,reject)=>{
      const r=indexedDB.open('ai-virtual-wardrobe-saved-gallery',1);
      r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(store))r.result.createObjectStore(store,{keyPath:'id'});};
      r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(new Error('storage-blocked'));
    }).catch(e=>{connection=null;throw e;});
  }
  async function tx(mode,action){
    const d=await db();
    return new Promise((resolve,reject)=>{
      const t=d.transaction(store,mode),r=action(t.objectStore(store));
      t.oncomplete=()=>resolve(r.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||new Error('storage-aborted'));
    });
  }
  function item(record){
    let url=cache.get(record.id);
    if(!url){url=URL.createObjectURL(record.blob);cache.set(record.id,url);}
    return {...record,file:record.id+(record.blob.type==='image/png'?'.png':'.jpg'),url,saved:true,storage:'browser'};
  }
  async function list(){
    const records=await tx('readonly',s=>s.getAll());
    return records.filter(r=>r?.blob instanceof Blob).sort((a,b)=>b.created-a.created).map(item);
  }
  function newID(){
    const rand=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
    return 'saved-'+Date.now()+'-'+rand;
  }
  async function resultBlob(source){
    const response=await fetch(source);
    if(!response.ok)throw new Error('result-unavailable');
    let blob=await response.blob();
    if(!['image/png','image/jpeg'].includes(blob.type)){
      // Demo illustrations are exported as ordinary photos so they can be re-edited.
      const object=URL.createObjectURL(blob),image=new Image();
      try{
        image.src=object;await image.decode();
        const scale=Math.min(1536/Math.max(image.naturalWidth,image.naturalHeight),4);
        const c=document.createElement('canvas');c.width=Math.max(1,Math.round(image.naturalWidth*scale));c.height=Math.max(1,Math.round(image.naturalHeight*scale));
        const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(image,0,0,c.width,c.height);
        blob=await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('image-encode')),'image/png'));
      }finally{URL.revokeObjectURL(object);}
    }
    if(!blob.size||blob.size>LIMIT)throw Error('image-size');
    return blob;
  }
  function serverAvailable(){
    if(!isLocal())return Promise.resolve(false);
    return localCheck??=fetch('/api/status',{cache:'no-store'}).then(r=>r.ok?r.json():{}).then(d=>!!d.gallerySave).catch(()=>false);
  }
  function asBase64(blob){
    return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=()=>reject(r.error);r.readAsDataURL(blob);});
  }
  async function save(source,id=newID()){
    const blob=await resultBlob(source),created=Number(id.split('-')[1])||Date.now(),
      name='편집한 사진 · '+new Date(created).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
    const record={id,created,name,blob};
    if(await serverAvailable()){
      try{
        const r=await fetch('/api/gallery/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,mime:blob.type,image:await asBase64(blob)})});
        if(!r.ok)throw Error('folder-save');
        const data=await r.json();
        if(data.file!==id+(blob.type==='image/png'?'.png':'.jpg'))throw Error('folder-response');
        return {...record,file:data.file,url:'./gallery/'+encodeURIComponent(data.file),saved:true,storage:'folder'};
      }catch(e){ /* if the folder is unwritable, fall back to private browser storage */ }
    }
    await tx('readwrite',s=>s.put(record));
    return item(record);
  }
  async function folder(){
    const r=await fetch('./gallery/manifest.json',{cache:'no-store'});if(!r.ok)throw Error('gallery');
    const data=await r.json();if(!Array.isArray(data))throw Error('manifest');
    return data.filter(p=>p&&typeof p.file==='string'&&!p.file.includes('/')&&!p.file.includes('\\')&&/\.(?:jpe?g|png|webp|gif|avif|bmp|heic|heif)$/i.test(p.file))
      .map(p=>({file:p.file,name:typeof p.name==='string'?p.name:p.file,url:'./gallery/'+encodeURIComponent(p.file),saved:!!p.saved,created:Number(p.created)||0,storage:'folder'}));
  }
  function merge(browser,files,session=[]){
    const seen=new Set(),all=[...browser,...files,...session].filter(p=>{const k=p.file||p.key;if(!k)return true;if(seen.has(k))return false;seen.add(k);return true;});
    return [...all.filter(p=>p.saved).sort((a,b)=>b.created-a.created),...session.filter(p=>!p.saved),...all.filter(p=>!p.saved&&!session.includes(p))];
  }
  window.SavedGallery={list,save,folder,merge,newID};
})();
