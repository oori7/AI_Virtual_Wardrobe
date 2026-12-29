/* Optional editable region. Painted pixels are editable, all other pixels remain original
   when the generated result is composited. This avoids relying on prompts alone. */
(() => {
  async function image(url){const im=new Image();im.src=url;await im.decode();return im;}
  function surface(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
  const data=c=>c.toDataURL('image/png');
  function open(url,current,onDone,{manualOnly=false}={}){
    let dialog=document.getElementById('region-dialog');
    if(!dialog){dialog=document.createElement('dialog');dialog.id='region-dialog';dialog.className='ward-manager region-dialog';document.body.append(dialog);}
    dialog.innerHTML='<div class="ward-dialog-head"><h2>의상 영역 보호</h2><button data-close aria-label="닫기">✕</button></div><p class="ward-help">바꿀 옷 위를 칠해 주세요. 얼굴·손·배경을 칠하지 않으면 해당 픽셀은 편집 후 원본으로 복원됩니다.</p><div class="region-stage"><canvas id="region-base"></canvas><canvas id="region-brush"></canvas></div><div class="region-tools"><button data-draw aria-pressed="true">칠하기</button><button data-erase aria-pressed="false">지우기</button><label>브러시 <input type="range" min="12" max="110" value="45" aria-label="브러시 굵기"></label><button data-clear>초기화</button></div><p class="ward-error" role="alert"></p><div class="ward-form-actions"><button data-auto>자동 보호 사용</button><button class="ward-primary" data-apply>영역 적용</button></div>';
    const b=dialog.querySelector('#region-base'),m=dialog.querySelector('#region-brush'), x=m.getContext('2d'), err=dialog.querySelector('.ward-error');
    let erase=false, dragging=false,last=null;
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    if(manualOnly){dialog.querySelector('[data-auto]').hidden=true;dialog.querySelector('.ward-dialog-head h2').textContent='색상을 바꿀 옷 영역';dialog.querySelector('.ward-help').textContent='옷에만 브러시를 칠하고 영역 적용을 눌러 주세요. 얼굴과 배경은 그대로 유지돼요.';}
    dialog.querySelector('[data-auto]').onclick=()=>{onDone(null);dialog.close();};
    dialog.querySelector('[data-draw]').onclick=()=>toggle(false);
    dialog.querySelector('[data-erase]').onclick=()=>toggle(true);
    function toggle(v){erase=v;dialog.querySelector('[data-draw]').setAttribute('aria-pressed',!v);dialog.querySelector('[data-erase]').setAttribute('aria-pressed',v);}
    dialog.querySelector('[data-clear]').onclick=()=>x.clearRect(0,0,m.width,m.height);
    function point(e){const r=m.getBoundingClientRect();return [(e.clientX-r.left)*m.width/r.width,(e.clientY-r.top)*m.height/r.height];}
    function stroke(e){if(!dragging)return;const to=point(e),from=last||to;x.globalCompositeOperation=erase?'destination-out':'source-over';x.strokeStyle='#ff4b63';x.fillStyle='#ff4b63';x.lineWidth=(+dialog.querySelector('input').value)*m.width/420;x.lineCap='round';x.lineJoin='round';x.beginPath();x.moveTo(...from);x.lineTo(...to);x.stroke();if(!last){x.beginPath();x.arc(...to,x.lineWidth/2,0,Math.PI*2);x.fill();}last=to;}
    m.onpointerdown=e=>{m.setPointerCapture(e.pointerId);dragging=true;last=null;stroke(e);};
    m.onpointermove=stroke;m.onpointerup=m.onpointercancel=()=>{dragging=false;last=null;};
    dialog.querySelector('[data-apply]').onclick=()=>{
      const px=x.getImageData(0,0,m.width,m.height).data;let n=0;for(let i=3;i<px.length;i+=4)if(px[i]>15)n++;
      if(n<px.length/4*.003){err.textContent='바꿀 옷 영역을 먼저 칠해 주세요.';return;}
      if(n>px.length/4*.85){err.textContent='사진 대부분이 선택되었어요. 옷 영역만 칠해 주세요.';return;}
      onDone(data(m));dialog.close();
    };
    image(url).then(async im=>{
      b.width=m.width=im.width;b.height=m.height=im.height;b.getContext('2d').drawImage(im,0,0);
      if(current){const old=await image(current);x.drawImage(old,0,0,m.width,m.height);}
      dialog.showModal();
    }).catch(()=>alert('사진을 열 수 없어요.'));
  }
  async function payload(url,region){
    const original=await image(url),r=await image(region),c=surface(original.width,original.height),ctx=c.getContext('2d');ctx.drawImage(original,0,0);const png=data(c);
    ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(r,0,0,c.width,c.height);
    const px=ctx.getImageData(0,0,c.width,c.height);for(let i=0;i<px.data.length;i+=4){px.data[i]=px.data[i+1]=px.data[i+2]=0;px.data[i+3]=255-px.data[i+3];}
    ctx.putImageData(px,0,0);return {image:png.split(',')[1],mask:data(c).split(',')[1]};
  }
  async function composite(url,blob,region){
    const orig=await image(url), mask=await image(region), editedUrl=URL.createObjectURL(blob);
    try{const edit=await image(editedUrl),out=surface(orig.width,orig.height),layer=surface(orig.width,orig.height);
      const x=layer.getContext('2d');x.drawImage(edit,0,0,layer.width,layer.height);
      x.globalCompositeOperation='destination-in';x.drawImage(mask,0,0,layer.width,layer.height);
      const o=out.getContext('2d');o.drawImage(orig,0,0);o.drawImage(layer,0,0);
      return {blob:await new Promise(resolve=>out.toBlob(resolve,'image/png')),kept:true,protection:'manual'};
    }finally{URL.revokeObjectURL(editedUrl);}
  }
  /* Local, non-generative preview: preserve texture and translate the masked area's mean
     brightness/chroma into the picked style color. Unmasked pixels are untouched. */
  async function recolor(url,region,hex){
    if(!/^#[a-f0-9]{6}$/i.test(hex))throw new Error('Invalid preview color');
    const original=await image(url),mask=await image(region),c=surface(original.width,original.height),m=surface(original.width,original.height);
    const cx=c.getContext('2d'),mx=m.getContext('2d');
    cx.drawImage(original,0,0);mx.drawImage(mask,0,0,m.width,m.height);
    const pixels=cx.getImageData(0,0,c.width,c.height),p=pixels.data,a=mx.getImageData(0,0,m.width,m.height).data;
    const rgb=hex.slice(1).match(/../g).map(v=>parseInt(v,16));
    const luminance=(r,g,b)=>.2126*r+.7152*g+.0722*b;
    let sum=0,weight=0;for(let i=0;i<p.length;i+=4){const k=a[i+3]/255;sum+=luminance(p[i],p[i+1],p[i+2])*k;weight+=k;}
    if(weight<1)throw new Error('No selected area');
    const mean=sum/weight,base=luminance(...rgb),clamp=x=>Math.max(0,Math.min(255,x));
    for(let i=0;i<p.length;i+=4){const k=a[i+3]/255;if(!k)continue;
      const shade=luminance(p[i],p[i+1],p[i+2])-mean,delta=shade*(base<70?.65:base>220?.75:1);
      for(let ch=0;ch<3;ch++)p[i+ch]=Math.round(p[i+ch]*(1-k)+clamp(rgb[ch]+delta)*k);
    }
    cx.putImageData(pixels,0,0);
    return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new Error('PNG encoding failed')),'image/png'));
  }
  window.Region={open,payload,composite,recolor};
})();
