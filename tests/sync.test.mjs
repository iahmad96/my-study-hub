// Two pretend devices and a pretend GitHub. Run: node tests/sync.test.mjs
import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const code=fs.readFileSync(new URL('../github.js',import.meta.url),'utf8');
const enc=s=>Buffer.from(s).toString('base64'),dec=s=>Buffer.from(s,'base64').toString();
const hub={text:null,sha:1,hidden:false,down:false,puts:0,before:null};
async function fetch(url,o){
 if(hub.down)throw new TypeError('offline');
 const res=(status,j)=>({ok:status<300,status,json:async()=>j,headers:{get:()=>null}});
 if(o.headers.Authorization!=='Bearer good')return res(401);
 if(hub.hidden)return res(404);
 if(!url.endsWith('data.json'))return res(200,{});
 if(o.method==='GET'&&hub.text===null)return res(404);
 if(o.method==='GET')return res(200,{sha:String(hub.sha),content:enc(hub.text)});
 if(hub.before){const f=hub.before;hub.before=null;f()}
 const b=JSON.parse(o.body);if(hub.text===null?b.sha:b.sha!==String(hub.sha))return res(409);
 hub.text=dec(b.content);hub.sha++;hub.puts++;return res(200,{})}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function device(store={'hub-key':'good'}){
 const win={addEventListener(){}},el={addEventListener(){},querySelector:()=>({}),hidden:false};
 vm.runInNewContext(code,{window:win,document:el,fetch,localStorage:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>delete store[k]},
  TextEncoder,TextDecoder,atob,btoa,setTimeout,clearTimeout,setInterval:()=>0,URL,Blob,navigator:{userAgent:'test'}});
 const d={store,seen:{}};
 d.ready=win.claude.use('db').then(db=>{d.db=db;for(const c of ['words','days'])db.collection(c).onSnapshot(s=>{d.seen[c]=Object.fromEntries(s.docs.map(x=>[x.id,x.data()]))})});
 return d}
const get=()=>JSON.parse(hub.text);

const pc=device();await pc.ready;await sleep(50);
assert.equal(pc.db.status()[0],'ok');
await pc.db.doc('words/w1').set({w:'keep',ar:'يحتفظ'});assert.equal(pc.db.status()[0],'warn');
await pc.db.doc('days/d').set({acts:{say:true}});await sleep(1000);
assert.deepEqual(get().words.w1,{w:'keep',ar:'يحتفظ'});assert.equal(hub.puts,1,'writes are grouped');

const phone=device();await phone.ready;await sleep(50);
assert.equal(phone.seen.words.w1.ar,'يحتفظ','the phone sees the computer\'s word');

// offline on the phone, page closed and reopened, while the computer goes on
hub.down=true;await phone.db.doc('days/d').update({acts:{quiz:true}});await sleep(1000);
assert.equal(phone.db.status()[1],'Offline: kept on this device');
const again=device(phone.store);await again.ready;await sleep(50);
assert.equal(again.seen.days.d.acts.quiz,true,'offline work survives a reload');
hub.down=false;await pc.db.doc('words/w1').update({st:'Learned'});await sleep(1000);
await again.db.doc('words/w2').set({w:'fall'});await sleep(1000);
assert.deepEqual(get().days.d.acts,{say:true,quiz:true});assert.equal(get().words.w1.st,'Learned');assert.ok(get().words.w2);

// the other device saves between this one's read and write
hub.before=()=>{const d=get();d.words.w3={w:'race'};hub.text=JSON.stringify(d);hub.sha++};
await pc.db.doc('words/w4').set({w:'mine'});await sleep(1000);
assert.ok(get().words.w3&&get().words.w4,'a conflict keeps both');

// a key that cannot see the repository must not look like a new, empty one
hub.hidden=true;const blind=device({'hub-key':'good','hub-cache':'{"words":{}}'});blind.store['hub-queue']='[]';
await blind.ready;await sleep(50);assert.equal(blind.db.synced(),false);hub.hidden=false;

// damaged or oversized file: never written over
const puts=hub.puts;hub.text='';await pc.db.doc('words/w5').set({w:'x'});await sleep(1000);
assert.equal(hub.puts,puts);assert.equal(JSON.parse(pc.store['hub-queue']).length,1);
console.log('ok');process.exit(0);
