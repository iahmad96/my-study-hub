/* Gives the page, outside claude.ai, the services it asks for with claude.use(name).
   Data is one JSON file in a PRIVATE repository. The key that opens it is typed by the user and stays on the device. */
(() => {
const REPO='https://api.github.com/repos/iahmad96/my-study-hub-data',FILE=REPO+'/contents/data.json';
const KEY='hub-key',QUEUE='hub-queue',CACHE='hub-cache';
const read=(k,d)=>{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)};
const write=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v);

/* ---------- merging ---------- */
/* Field by field, and one level deeper, so ticks made on two devices on the same day are both kept. */
function apply(data,ops){const out={...data};
 for(const {c,id,body} of ops){const old=(out[c]||{})[id]||{},doc={...old};
  for(const k in body)doc[k]=plain(body[k])&&plain(old[k])?{...old[k],...body[k]}:body[k];
  out[c]={...out[c],[id]:doc}}
 return out}

/* ---------- GitHub ---------- */
const b64=s=>{let r='';for(const b of new TextEncoder().encode(s))r+=String.fromCharCode(b);return btoa(r)};
const unb64=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0)));
async function call(method,body,url=FILE){
 const r=await fetch(url,{method,cache:'no-store',headers:{Authorization:'Bearer '+localStorage.getItem(KEY),Accept:'application/vnd.github+json'},body:body&&JSON.stringify(body)});
 if(r.ok)return r.json();
 const limited=r.status===429||r.status===403&&(r.headers.get('retry-after')||r.headers.get('x-ratelimit-remaining')==='0');
 throw Object.assign(new Error('GitHub '+r.status),{status:r.status,conflict:r.status===409||r.status===422,key:!limited&&[401,403,404].includes(r.status)})}

/* ---------- sync ---------- */
let live=false,shown='',problem='',busy=null,timer=0,onStatus=()=>{};
const subs=[];
const emit=()=>{const d=apply(read(CACHE,{}),read(QUEUE,[]));
 for(const [c,f] of subs)f({docs:Object.entries(d[c]||{}).map(([id,v])=>({id,data:()=>v})),metadata:{fromCache:!live}})};
async function once(){
 for(let tries=0;;tries++){
  /* 404 is either a new repository with no file yet, or a key that cannot see the repository; only the first answers here. */
  const file=await call('GET').catch(async e=>{if(e.status!==404)throw e;await call('GET',null,REPO);return null});
  // shortcut: GitHub leaves content empty above 1 MB, so JSON.parse stops before any write; split the file if it gets there
  const remote=file?JSON.parse(unb64(file.content)):read(CACHE,{}),ops=read(QUEUE,[]);let data=remote;
  if(ops.length){data=apply(remote,ops);
   try{await call('PUT',{message:'Study data',content:b64(JSON.stringify(data,null,1)),sha:file?.sha})}
   catch(e){if(e.conflict&&tries<4)continue;throw e}}
  const now=JSON.stringify(data),changed=now!==shown,sent=new Set(ops.map(o=>o.n));
  write(CACHE,data);write(QUEUE,read(QUEUE,[]).filter(o=>!sent.has(o.n)));live=true;shown=now;
  if(changed)emit();
  return}}
function sync(){clearTimeout(timer);if(!localStorage.getItem(KEY)){onStatus();return Promise.resolve()}
 return busy=busy||once().then(()=>{problem=''},e=>{const was=problem;problem=e.key?'key':'offline';if(e.key&&was!=='key')ask()})
  .finally(()=>{busy=null;onStatus();if(!problem&&read(QUEUE,[]).length)later()})}
const later=()=>{clearTimeout(timer);timer=setTimeout(sync,800)};

const db={
 doc:path=>{const [c,id]=path.split('/');
  const put=async body=>{write(QUEUE,[...read(QUEUE,[]),{n:Date.now()+'-'+Math.random(),c,id,body}]);onStatus();later()};
  return{set:put,update:put}},
 collection:c=>({onSnapshot:f=>{subs.push([c,f]);clearTimeout(timer);timer=setTimeout(()=>{if(localStorage.getItem(CACHE))emit();sync()},0)}}),
 synced:()=>live,
 onStatus:f=>{onStatus=f},
 status:()=>!localStorage.getItem(KEY)?['bad','Not synced: tap to connect']:problem==='key'?['bad','Key problem: tap to fix']
  :problem?['warn','Offline: kept on this device']:read(QUEUE,[]).length||!live?['warn','Syncing…']:['ok','Synced ✓']};

/* ---------- the key ---------- */
function ask(){if(document.querySelector('#keybox'))return;
 const d=document.createElement('dialog');d.id='keybox';d.className='card';d.style.cssText='max-width:440px;color:var(--ink)';
 d.innerHTML=`<form class="ar" dir="rtl"><h2 style="margin-top:0">ربط هذا الجهاز</h2>
 <p>الصق مفتاح GitHub مرة وحدة، وبعدها تظهر بياناتك هنا وتتزامن مع باقي أجهزتك.</p>
 <p><a href="https://github.com/settings/personal-access-tokens/new?name=My+Study+Hub&expires_in=365&contents=write" target="_blank" rel="noopener">ما عندك مفتاح؟ أنشئه من هنا</a>، واختر <b dir="ltr">Only select repositories</b> ثم <b dir="ltr">my-study-hub-data</b>.</p>
 <label>المفتاح<input id="kv" type="password" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" required style="width:100%"></label>
 <p id="km" role="alert" style="color:var(--bad);min-height:1.5em"></p>
 <div class="row"><button class="btn">ربط</button><button type="button" class="btn line" id="kl">لاحقًا</button></div>
 <p><small>المفتاح يُحفظ في هذا الجهاز فقط. لا تلصقه في جهاز غيرك.</small></p></form>`;
 document.body.append(d);d.onclose=()=>d.remove();
 const $=s=>d.querySelector(s),say=t=>$('#km').textContent=t;
 if(problem==='key')say('المفتاح الحالي منتهي أو ما له صلاحية. الصق مفتاح جديد.');
 $('#kl').onclick=()=>d.close();
 $('form').onsubmit=async e=>{e.preventDefault();const old=localStorage.getItem(KEY);say('جاري التحقق…');
  if(busy)await busy;
  localStorage.setItem(KEY,$('#kv').value.trim());problem='key';await sync();
  if(!problem)return d.close();
  if(problem==='key')say('المفتاح غير صحيح، أو ما له صلاحية على مستودع البيانات.');
  else say('ما قدرت أوصل لـ GitHub. تأكد من الإنترنت وجرب مرة ثانية.');
  old==null?localStorage.removeItem(KEY):localStorage.setItem(KEY,old);onStatus()};
 d.showModal()}

// iPads report themselves as a Mac with a touch screen.
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1;

/* ---------- microphone: the browser's own speech recognition ---------- */
/* iOS 27 (webkit.org/b/321436): once a session is cut with stop() or abort(), every later one hears nothing until
   Safari is closed. So on iOS a session is always left to end by itself; callers just stop listening to it. */
function mic(){const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R)return null;
 const P=[],F=[],SS=[];let r=null,closed=Promise.resolve();
 const on=(a,f)=>{a.push(f);return()=>{const i=a.indexOf(f);if(i>=0)a.splice(i,1)}},tell=(a,v)=>a.slice().forEach(f=>f(v));
 const CODE={'not-allowed':'not_granted','service-not-allowed':'unavailable','language-not-supported':'unavailable'};
 return{onPartial:f=>on(P,f),onFinal:f=>on(F,f),onState:f=>on(SS,f),active:()=>!!r,stop:async()=>{if(r&&!ios)r.stop()},
  /* Resolves when the microphone is closed, or after a limit. Elsewhere than iOS it closes it at once. */
  cancel:async()=>{const me=r;if(!me)return;if(!ios)me.abort();await Promise.race([closed,new Promise(g=>setTimeout(g,ios?8000:800))]);if(!ios&&r===me)r=null},
  async start(){if(r)await this.cancel();if(r){r.abort();r=null}return new Promise((res,rej)=>{
   let shut;closed=new Promise(g=>shut=g);
   const me=r=new R();let err='',started=false,part='';me.lang='en-US';me.interimResults=true;
   me.onstart=()=>{started=true;tell(SS,{state:'listening'});res()};
   me.onresult=e=>{part='';for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript;if(e.results[i].isFinal)tell(F,{text:t+' '});else part+=t}if(part)tell(P,{text:part})};
   me.onerror=e=>{err=e.error==='no-speech'||e.error==='aborted'?'':CODE[e.error]||e.error};
   /* Safari can end without marking the last words as final. */
   me.onend=()=>{shut();if(r!==me)return;r=null;if(part&&!err)tell(F,{text:part+' '});if(!started)return rej({code:err||'stopped'});tell(SS,{state:'idle',reason:err||'stopped'})};
   try{me.start()}catch(e){r=null;shut();rej({code:'failed'})}})}}}

const downloads={save:async({filename,data})=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)}};

window.claude={ios,use:async n=>n==='db'?db:n==='dictation'?mic():n==='downloads'?downloads:null};
document.addEventListener('visibilitychange',()=>{if(!document.hidden||read(QUEUE,[]).length)sync()});
window.addEventListener('online',sync);
setInterval(()=>{if(!document.hidden)sync()},30000);
document.addEventListener('click',e=>{if(e.target.closest('#save'))localStorage.getItem(KEY)&&problem!=='key'?sync():ask()});
if(!localStorage.getItem(KEY))document.addEventListener('DOMContentLoaded',ask);
})();
