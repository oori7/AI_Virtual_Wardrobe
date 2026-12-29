/* 옷이 있는 곳만 AI 결과를 쓰고 얼굴·머리·손·배경은 원본 픽셀을 되돌린다.
   이미지 편집 AI는 사진 전체를 다시 그려서, 지시문이나 마스크만으로는 얼굴이 같다고 보장할 수 없다.
   옷을 찾는 모델은 이 브라우저 안에서 돌고 사진은 밖으로 보내지 않는다(모델 파일만 내려받는다). */
const LIB='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
const MODEL='https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite';
const BACK=0, HAIR=1, BODY=2, FACE=3, CLOTHES=4, OTHER=5;
let ready;
const load=()=>ready??=(async()=>{
  const {FilesetResolver,ImageSegmenter}=await import(LIB+'/vision_bundle.mjs');
  return ImageSegmenter.createFromOptions(await FilesetResolver.forVisionTasks(LIB+'/wasm'),{baseOptions:{modelAssetPath:MODEL},runningMode:'IMAGE',outputCategoryMask:false,outputConfidenceMasks:true});
})().catch(e=>{ ready=null; throw e; });

const N=512; /* 영역 계산은 긴 변 512로 줄여서 한다 */
async function parts(seg,img,w,h){
  const c=new OffscreenCanvas(w,h); c.getContext('2d').drawImage(img,0,0,w,h);
  let out; seg.segment(c,r=>{ out=r.confidenceMasks.map(m=>({w:m.width,h:m.height,d:m.getAsFloat32Array().slice()})); });
  return k=>{ const m=out[k], a=new Float32Array(w*h); for(let y=0;y<h;y++) for(let x=0;x<w;x++) a[y*w+x]=m.d[(y*m.h/h|0)*m.w+(x*m.w/w|0)]; return a; };
}
/* 가로세로 따로 훑는 최댓값(넓히기)과 평균(부드럽게) */
function pass(a,w,h,r,max){
  for(const [n,m,at] of [[h,w,(i,j)=>i*w+j],[w,h,(i,j)=>j*w+i]]){
    const b=new Float32Array(a.length);
    for(let i=0;i<n;i++) for(let j=0;j<m;j++){ let v=0,c=0; for(let k=Math.max(0,j-r);k<=Math.min(m-1,j+r);k++){ const z=a[at(i,k)]; if(max) v=Math.max(v,z); else{ v+=z; c++; } } b[at(i,j)]=max?v:v/c; }
    a=b;
  }
  return a;
}
/* 팔이나 손이 움직였으면 원본과 결과가 겹쳐 두 개로 보인다. 이어진 피부 덩어리마다 배경과 어긋난 비율을 보고, 움직인 덩어리만 표시한다. */
function moved(o,e,w,h){
  const os=o(BODY), es=e(BODY), ob=o(BACK), eb=e(BACK), n=w*h, seen=new Uint8Array(n), out=new Uint8Array(n), skin=i=>os[i]>.4||es[i]>.4;
  for(let s=0;s<n;s++){
    if(seen[s]||!skin(s)) continue;
    const q=[s]; seen[s]=1; let off=0;
    for(let k=0;k<q.length;k++){ const i=q[k], x=i%w; if(os[i]>.5&&eb[i]>.5||es[i]>.5&&ob[i]>.5) off++;
      for(const j of [x?i-1:-1,x<w-1?i+1:-1,i-w,i+w]) if(j>=0&&j<n&&!seen[j]&&skin(j)){ seen[j]=1; q.push(j); } }
    if(off/q.length>.08) for(const i of q) out[i]=1;
  }
  return out;
}
/* original, edited: 그릴 수 있는 이미지. 돌려주는 kept가 false면 자세가 달라져 되돌리지 않은 것이다. */
export async function keepOriginal(original,edited){
  const W=edited.width, H=edited.height, s=N/Math.max(W,H), w=Math.round(W*s), h=Math.round(H*s), seg=await load();
  const o=await parts(seg,original,w,h), e=await parts(seg,edited,w,h);
  const oc=o(CLOTHES), ec=e(CLOTHES), oo=o(OTHER), eo=e(OTHER), of=o(FACE), ef=e(FACE), oh=o(HAIR), eh=e(HAIR);
  let both=0, any=0; for(let i=0;i<w*h;i++){ const a=of[i]+oh[i]>.5, b=ef[i]+eh[i]>.5; both+=a&&b; any+=a||b; }
  if(!any||both/any<.8) return {kept:false,match:any?both/any:0};
  const mv=moved(o,e,w,h), os=o(BODY), es=e(BODY); let m=new Float32Array(w*h);
  /* 원본에만 있는 팔 가장자리는 되돌리면 새 소매 옆에 가는 흔적으로 남는다. 그 자리는 AI 결과를 쓴다 */
  for(let i=0;i<m.length;i++) m[i]=mv[i]||os[i]>.3&&es[i]<.3||Math.max(oc[i],ec[i],eo[i]*(1-oo[i]))>.35?1:0;
  m=pass(m,w,h,3,true); for(let i=0;i<m.length;i++) if(of[i]>.5&&ec[i]<.35) m[i]=0; /* 얼굴은 넓힌 영역에서도 지킨다 */
  m=pass(m,w,h,2,false);
  const ob=o(BACK);
  for(let i=0;i<m.length;i++) if(of[i]>.35||oh[i]>.5||ob[i]>.8) m[i]=0;
  const mc=new OffscreenCanvas(w,h), md=new ImageData(w,h); for(let i=0;i<m.length;i++) md.data[i*4+3]=m[i]*255; mc.getContext('2d').putImageData(md,0,0);
  const top=new OffscreenCanvas(W,H), t=top.getContext('2d'); t.drawImage(edited,0,0); t.globalCompositeOperation='destination-in'; t.imageSmoothingQuality='high'; t.drawImage(mc,0,0,W,H);
  const c=new OffscreenCanvas(W,H), x=c.getContext('2d'); x.drawImage(original,0,0,W,H); x.drawImage(top,0,0);
  return {kept:true,match:both/any,blob:await c.convertToBlob({type:'image/png'})};
}
/* 실제 편집 결과에 쓴다. 되돌리지 못하면 AI 결과를 그대로 돌려주고 kept를 false로 알린다. */
export async function restore(originalUrl,blob){
  try{
    const [o,e]=await Promise.all([fetch(originalUrl).then(r=>r.blob()).then(createImageBitmap),createImageBitmap(blob)]);
    const r=await Promise.race([keepOriginal(o,e),new Promise((_,reject)=>setTimeout(()=>reject(Error('원본 보호 시간 초과')),20000))]); if(r.kept) return r;
  }catch(e){ console.warn('원본 얼굴을 되돌리지 못했습니다',e); }
  return {blob,kept:false};
}
