/* Public front end. The OpenAI key belongs ONLY on the backend.
   The browser sends a separate private access code to the selected backend. */
(() => {
  const $=s=>document.querySelector(s), local=/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const storageKey='wardrobe-backend:'+new URL('./',location.href).pathname;
  const read=(store)=>{try{return JSON.parse(store.getItem(storageKey)||'null')}catch{return null}};
  const persist=(store,value)=>{try{if(value)store.setItem(storageKey,JSON.stringify(value));else store.removeItem(storageKey)}catch{}};
  function normalize(value){
    const s=String(value||'').trim();if(!s)return '';
    const u=new URL(s);
    if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error('HTTPS 서버 주소만 입력해 주세요. 예: https://my-worker.example.workers.dev');
    return u.origin;
  }
  let memory=null;
  try{memory=read(sessionStorage)||read(localStorage)}catch{}
  let settings={base:'',code:''};
  try{settings.base=normalize(memory?.base||window.WARDROBE_CONFIG?.apiBase);settings.code=String(memory?.code||'')}catch{}
  let connected=false, detail='시연 모드', generation=0;
  const watchers=new Set();
  function emit(){for(const f of watchers)f({ai:connected,label:connected?'AI 연결됨':'AI 서버 연결',detail})}
  async function call(path,options={},candidate=settings){
    if(!candidate.base){
      if(local)return fetch(path,options);
      throw Error('서버 주소가 설정되지 않았어요.');
    }
    const headers=new Headers(options.headers||{});
    if(candidate.code)headers.set('Authorization','Bearer '+candidate.code);
    return fetch(candidate.base+path,{...options,headers,credentials:'omit',redirect:'error',cache:'no-store'});
  }
  async function probe(candidate){
    if(!candidate.base&&!local)return {ai:false,error:'unconfigured'};
    if(candidate.base&&!candidate.code)return {ai:false,error:'auth'};
    try{
      const r=await call('/api/status',{signal:AbortSignal.timeout(10000)},candidate);
      const d=await r.json();
      return r.ok&&d.ai===true?{ai:true,model:d.model}: {ai:false,error:d.error||'key'};
    }catch{return {ai:false,error:'network'}}
  }
  const errors={unconfigured:'AI 서버를 연결하면 실제 의상을 편집할 수 있어요.',auth:'서버의 접속 코드를 확인해 주세요.',configuration:'서버의 환경 변수 설정이 필요해요.',key:'서버의 AI API 키 설정을 확인해 주세요.',network:'서버에 연결하지 못했어요. 서버 주소 및 허용 Origin을 확인해 주세요.'};
  async function refresh(){
    const n=++generation,status=await probe(settings);
    if(n!==generation)return;
    connected=!!status.ai;detail=connected?'실제 AI 편집 · API 사용량에 따라 요금 발생':errors[status.error]||'AI 서버 연결이 필요해요.';
    emit();
  }
  function watch(fn){watchers.add(fn);fn({ai:connected,label:connected?'AI 연결됨':'AI 서버 연결',detail});return ()=>watchers.delete(fn)}
  function dialog(){
    let d=$('#backend-dialog');
    if(!d){
      d=document.createElement('dialog');d.id='backend-dialog';d.setAttribute('aria-labelledby','backend-title');
      document.body.append(d);
    }
    d.innerHTML='<form id="backend-form"><div class="backend-head"><h2 id="backend-title">AI 서버 연결</h2><button type="button" id="backend-close" aria-label="닫기">✕</button></div><p class="backend-desc">배포한 AI 서버의 HTTPS 주소와 전용 접속 코드를 입력해 주세요. OpenAI API 키는 여기에 입력하지 않습니다.</p><label>서버 주소<input id="backend-url" type="url" placeholder="https://my-worker.example.workers.dev" required autocapitalize="none" spellcheck="false"></label><label>AI 서버 접속 코드<input id="backend-code" type="password" required autocomplete="current-password" placeholder="서버에 등록한 전용 접속 코드"></label><label class="backend-checkbox"><input id="backend-remember" type="checkbox"> 이 브라우저에 접속 코드 기억하기</label><p class="backend-desc">공용 기기에서는 기억하기를 선택하지 마세요. 실제 AI 편집 요청 시 사진이 선택한 서버와 OpenAI에 전송되며 API 요금이 발생할 수 있어요.</p><p id="backend-status" role="status"></p><button class="backend-primary" id="backend-submit" type="submit">연결 확인</button><button class="backend-secondary" id="backend-disconnect" type="button">연결 해제 · 시연 모드</button></form>';
    $('#backend-url').value=settings.base;$('#backend-code').value=settings.code;
    try{$('#backend-remember').checked=!!read(localStorage)}catch{}
    $('#backend-status').textContent=detail;
    $('#backend-close').onclick=()=>d.close();
    $('#backend-disconnect').onclick=()=>{
      ++generation;settings={base:'',code:''};connected=false;detail='시연 모드';
      persist(localStorage,null);persist(sessionStorage,null);emit();d.close();
    };
    $('#backend-form').onsubmit=async e=>{
      e.preventDefault();const status=$('#backend-status'),button=$('#backend-submit');
      let candidate;
      try{candidate={base:normalize($('#backend-url').value),code:$('#backend-code').value.trim()};if(!candidate.base||!candidate.code)throw Error('서버 주소와 접속 코드를 입력해 주세요.');if(/^sk-/.test(candidate.code))throw Error('OpenAI 키가 아니라 서버에 지정한 별도의 접속 코드를 입력해 주세요.');}
      catch(e){status.textContent=e.message;return}
      button.disabled=true;status.textContent='서버 연결을 확인하고 있어요…';
      const check=await probe(candidate);
      button.disabled=false;
      if(!check.ai){status.textContent=errors[check.error]||'서버 설정을 확인해 주세요.';return}
      ++generation;settings=candidate;connected=true;detail='실제 AI 편집 · API 사용량에 따라 요금 발생';
      persist(sessionStorage,settings);persist(localStorage,$('#backend-remember').checked?settings:null);
      emit();d.close();
    };
    d.showModal();
  }
  window.WardrobeBackend={watch,refresh,request:(path,options)=>call(path,options),dialog};
})();
