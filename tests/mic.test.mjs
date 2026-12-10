// The iPhone rule: a microphone session is never cut, and the next one waits for it. Run: node tests/mic.test.mjs
import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const code=fs.readFileSync(new URL('../github.js',import.meta.url),'utf8');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function run(userAgent){
 const log=[];let last;
 class R{constructor(){last=this}start(){log.push('start');this.onstart()}stop(){log.push('stop');this.onend()}abort(){log.push('abort');this.onend()}}
 const win={addEventListener(){},SpeechRecognition:R};
 vm.runInNewContext(code,{window:win,document:{addEventListener(){}},navigator:{userAgent,maxTouchPoints:5},localStorage:{getItem:()=>'x'},setTimeout,clearTimeout,setInterval:()=>0});
 const mic=await win.claude.use('dictation');
 await mic.start();await mic.stop();mic.cancel();
 const second=mic.start();await sleep(30);const waited=log.filter(x=>x==='start').length===1;
 last.onend();await second;
 return{log,waited}}
const phone=await run('iPhone'),pc=await run('Windows');
assert.deepEqual(phone.log,['start','start']);assert.ok(phone.waited);
assert.deepEqual(pc.log,['start','stop','start']);
console.log('ok');process.exit(0);
