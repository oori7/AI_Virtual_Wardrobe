/**
 * AI Virtual Wardrobe — Cloudflare Worker
 * Set OPENAI_API_KEY and ACCESS_CODE as encrypted Secrets in the Worker dashboard.
 * Set ALLOWED_ORIGIN to the GitHub Pages origin (e.g. https://yourname.github.io).
 * No images, keys, or access codes are written to worker storage or logs.
 */
const DEFAULT_MODEL='gpt-image-2.6-sunburst';
const MAX_BODY=28*1024*1024, MAX_IMAGE=20*1024*1024, MAX_GARMENT=5*1024*1024, MAX_MASK=4*1024*1024;
const CLOTHES={
  suit:'a well-fitted navy suit jacket with matching navy trousers, a white dress shirt and a dark red tie',
  linen:'a cream long-sleeve linen button-up shirt with beige chino trousers',
  dress:'a red short-sleeve midi dress with a fitted waist and a pleated skirt',
  jacket:'a dark green tailored jacket over a white top, with black trousers',
  knit:'a lavender long-sleeve knit sweater with off-white trousers',
  white:'a plain white short-sleeve T-shirt with blue jeans',
  coat:'a classic beige double-breasted trench coat with a belt over a white top, with black trousers',
  hanbok:'a modern Korean hanbok outfit: a pale sky-blue jeogori jacket with a white collar and a navy ribbon tie, and wide navy trousers'
};
const TIDY={wr:'smooth out wrinkles and creases in the fabric',he:'straighten the collar, sleeves and hem so they sit neatly'};
const CATEGORIES={top:'upper garment only; preserve trousers or skirt',bottom:'lower garment only; preserve the existing top',dress:'complete dress',outer:'outerwear only; preserve the inner outfit',set:'complete outfit'};
const KEEP="Edit only the clothing. Keep the person's face, identity, expression, hair, skin, body shape, hands and pose exactly as in the original photo. Keep the background, framing, lighting and colors unchanged. Hands, hair and accessories that overlap the clothing must stay natural. Do not add text, logos or new objects. The result must look like the same real photograph.";
const own=(obj,key)=>typeof key==='string'&&Object.prototype.hasOwnProperty.call(obj,key);
function buildPrompt(d,custom){
  if(d.way==='swap'&&custom&&own(CATEGORIES,d.category))return "Use image 1 as the source photograph and image 2 only as a garment reference. Target clothing: "+CATEGORIES[d.category]+". Match the reference garment's design, color, pattern, textures and details. Ignore any background or person in image 2. Fit the garment naturally to the original pose. "+KEEP;
  if(d.way==='swap'&&own(CLOTHES,d.item))return "Replace the clothes the person is wearing with "+CLOTHES[d.item]+". Fit them naturally to the body. "+KEEP;
  if(d.way==='tidy'&&Array.isArray(d.options)){
    const jobs=Object.keys(TIDY).filter(k=>d.options.includes(k)).map(k=>TIDY[k]);
    if(jobs.length)return "Tidy the clothes the person is already wearing: "+jobs.join(' and ')+". Keep the same garments, design, color, pattern and material. "+KEEP;
  }
  throw Error('bad_request');
}
function decode(value,max){
  if(typeof value!=='string'||value.length>Math.ceil(max/3)*4+4||value.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(value))throw Error('bad_request');
  const data=atob(value);if(!data.length||data.length>max)throw Error('bad_request');
  return Uint8Array.from(data,c=>c.charCodeAt(0));
}
function dimensions(bytes){
  if(bytes.length<33||![137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b)||String.fromCharCode(...bytes.subarray(12,16))!=='IHDR')return null;
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  return [view.getUint32(16),view.getUint32(20)];
}
function format(bytes){
  if(dimensions(bytes))return 'png';
  if(bytes.length>4&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes[bytes.length-2]===255&&bytes[bytes.length-1]===217)return 'jpeg';
  throw Error('bad_request');
}
function prepare(d){
  if(!d||typeof d!=='object'||Array.isArray(d))throw Error('bad_request');
  const match=/^(\d{3,4})x(\d{3,4})$/.exec(d.size||'');if(!match)throw Error('bad_request');
  const w=Number(match[1]),h=Number(match[2]);
  if(w>3840||h>3840||w%16||h%16||w*h<655360||w*h>8294400||Math.max(w,h)>3*Math.min(w,h))throw Error('bad_request');
  const image=decode(d.image,MAX_IMAGE),type=format(image),ref=d.garment==null?null:decode(d.garment,MAX_GARMENT);
  if(ref&&(!/^my-[a-f0-9-]{36}$/.test(d.item||'')||d.way!=='swap'||!own(CATEGORIES,d.category)||format(ref)!=='jpeg'))throw Error('bad_request');
  let prompt=buildPrompt(d,!!ref),mask=null;
  if(d.mask){
    mask=decode(d.mask,MAX_MASK);const m=dimensions(mask),i=dimensions(image);
    if(type!=='png'||!m||!i||m[0]!==w||m[1]!==h||i[0]!==w||i[1]!==h||![4,6].includes(mask[25]))throw Error('bad_request');
    prompt+=' Follow the supplied edit mask; preserve pixels outside it.';
  }
  return {image,type,ref,mask,prompt,size:d.size};
}
async function readBody(req){
  const length=Number(req.headers.get('content-length'));
  if(length>MAX_BODY)throw Error('too_big');
  if(!req.body)throw Error('bad_request');
  const reader=req.body.getReader(),chunks=[];let total=0;
  try{while(true){const r=await reader.read();if(r.done)break;total+=r.value.length;if(total>MAX_BODY){await reader.cancel();throw Error('too_big')}chunks.push(r.value)}}
  finally{reader.releaseLock()}
  const data=new Uint8Array(total);let pos=0;for(const chunk of chunks){data.set(chunk,pos);pos+=chunk.length}
  return JSON.parse(new TextDecoder().decode(data));
}
async function auth(req,secret){
  // Strong, randomly generated access code, not the OpenAI API key.
  if(typeof secret!=='string'||secret.length<24)return false;
  const raw=req.headers.get('Authorization')||'';
  if(!raw.startsWith('Bearer ')||raw.length>1000)return false;
  const encoder=new TextEncoder(),h1=new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(raw.slice(7)))),h2=new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(secret)));
  let diff=0;for(let i=0;i<h1.length;i++)diff|=h1[i]^h2[i];return diff===0;
}
function errorCode(status,data){
  const e=data?.error||{},code=String(e.code||'');
  if(status===401)return 'key';if(status===403)return 'access';
  if(['insufficient_quota','billing_hard_limit_reached'].includes(code))return 'quota';
  if(status===429)return 'busy';
  if(['moderation_blocked','content_policy_violation'].includes(code)||String(e.message||'').toLowerCase().includes('safety'))return 'blocked';
  if(code==='model_not_found'||status===404)return 'model';
  return 'failed';
}
async function edit(d,env){
  const p=prepare(d),form=new FormData();
  form.set('model',env.OPENAI_IMAGE_MODEL||DEFAULT_MODEL);
  form.set('prompt',p.prompt);form.set('size',p.size);
  form.set('quality',['low','medium','high'].includes(env.OPENAI_IMAGE_QUALITY)?env.OPENAI_IMAGE_QUALITY:'medium');
  form.set('output_format','jpeg');form.set('output_compression','90');form.set('n','1');
  form.append('image[]',new Blob([p.image],{type:'image/'+p.type}),'photo.'+p.type);
  if(p.ref)form.append('image[]',new Blob([p.ref],{type:'image/jpeg'}),'garment.jpeg');
  if(p.mask)form.set('mask',new Blob([p.mask],{type:'image/png'}),'mask.png');
  let result,response;
  try{
    response=await fetch('https://api.openai.com/v1/images/edits',{method:'POST',headers:{Authorization:'Bearer '+env.OPENAI_API_KEY},body:form,signal:AbortSignal.timeout(240000),redirect:'error'});
    result=await response.json();
  }catch(e){return {status:502,value:{error:e?.name==='TimeoutError'?'timeout':'network'}}}
  if(!response.ok)return {status:502,value:{error:errorCode(response.status,result)}};
  const b64=result?.data?.[0]?.b64_json;
  if(typeof b64!=='string'||!b64)return {status:502,value:{error:'failed'}};
  return {status:200,value:{image:b64}};
}
export default {
  async fetch(req,env){
    const origin=req.headers.get('Origin'),allow=String(env.ALLOWED_ORIGIN||'').trim(),
      headers={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','Vary':'Origin'};
    if(origin&&allow&&origin===allow){
      headers['Access-Control-Allow-Origin']=origin;
      headers['Access-Control-Allow-Methods']='GET, POST, OPTIONS';
      headers['Access-Control-Allow-Headers']='Authorization, Content-Type';
      headers['Access-Control-Max-Age']='600';
    }
    const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers});
    // CORS protects browser origin; the secret is the independent cost-bearing authorization.
    if(!origin||!allow||origin!==allow)return json({error:'forbidden'},403);
    const path=new URL(req.url).pathname;
    if(!['/api/status','/api/edit'].includes(path))return json({error:'not_found'},404);
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(!env.OPENAI_API_KEY||typeof env.ACCESS_CODE!=='string'||env.ACCESS_CODE.length<24)return json({error:'configuration'},503);
    if(!await auth(req,env.ACCESS_CODE))return json({error:'auth'},401);
    if(path==='/api/status'&&req.method==='GET')return json({ai:true,model:env.OPENAI_IMAGE_MODEL||DEFAULT_MODEL});
    if(path!=='/api/edit'||req.method!=='POST')return json({error:'method'},405);
    if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return json({error:'bad_request'},400);
    try{const d=await readBody(req),r=await edit(d,env);return json(r.value,r.status)}
    catch(e){return json({error:e?.message==='too_big'?'too_big':'bad_request'},e?.message==='too_big'?413:400)}
  }
};
