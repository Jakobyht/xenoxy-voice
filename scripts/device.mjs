import {openOnce} from './open-once.mjs'
import {startAudio} from './audio.mjs'
import {homedir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {connectOpenAI,negotiate} from './openai-local.mjs'
const direct=process.env.XENOXY_ROUTE==='openai'
const {default:WebSocket}=await import('ws')
if(!direct)throw Error('Use XENOXY_ROUTE=openai with the local relay')
// Private site service access and pairing secret arrive in memory on stdin.
import {readFileSync} from 'node:fs'
import {createInterface} from 'node:readline'
const apiKey=direct?process.env.OPENAI_API_KEY:process.env.OPENROUTER_API_KEY
delete process.env.OPENAI_API_KEY
delete process.env.OPENROUTER_API_KEY
if(!apiKey)throw Error('Missing local provider')
const stdin=createInterface({input:process.stdin,terminal:false})
console.log('Listening for private transport settings')
const {siteAccess,link,duration=3600000,continuous=false,lane='voice'}=JSON.parse((await stdin[Symbol.asyncIterator]().next()).value)
stdin.close();process.stdin.pause()
const source=readFileSync(new URL('../dist/server/index.js',import.meta.url),'utf8')+'\nexport {unsealPayload,sealPayload,bridge,MODEL,curate,priorFor,prepareInquiry,authorizedInquiry,decode}'
const {unsealPayload,sealPayload,bridge:wire,MODEL,curate,priorFor,prepareInquiry,authorizedInquiry,decode}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
if(MODEL!=='gpt-realtime-2.1-mini')throw Error('Unexpected model')
const provider=k=>connectOpenAI(WebSocket,k,MODEL)
const bridge=(client,up,context,options)=>wire(client,up,context,{...options,direct})
const pair=await crypto.subtle.generateKey({name:'RSA-OAEP',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['wrapKey','unwrapKey'])
const pub=await crypto.subtle.exportKey('jwk',pair.publicKey)
const started=Date.now(),end=started+Math.min(duration,3600000)
const remaining=()=>continuous?3600000:Math.min(end-Date.now(),3600000)
if(!continuous)setTimeout(()=>process.exit(0),remaining()+1000)
async function post(m){
  const response=await fetch(new URL('/api/device', process.env.XENOXY_ORIGIN),{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','X-Xenoxy':'device','OAI-Sites-Authorization':'Bearer '+siteAccess},body:JSON.stringify({...m,link,lane}),signal:AbortSignal.timeout(m.op==='frames'?3200:9000)})
  if(!response.ok)throw Error(String(response.status))
  return response.json()
}
// Reserve a conservative amount per attempt for this paired process. Audio
// stops separately on response usage. The API does not enforce this estimate.
const remainingAttempts={voice:14,notes:15,inquiry:15}
const recent=[]
function allow(category,max){
  if(remainingAttempts[category]<=0)throw Error('Trial budget')
  const now=Date.now()
  while(recent.length&&recent[0].at<now-3600000)recent.shift()
  if(recent.filter(x=>x.category===category).length>=max)throw Error('Trial rate limit')
  remainingAttempts[category]--
  recent.push({category,at:now})
}
let speaking=false
async function perform({kind,data}){
  if(kind==='check')return {ok:data.sample==='Weekend'}
  if(lane==='review'&&!['notes','inquiry'].includes(kind))throw Error()
  if(remaining()<=0||!/^[A-Z]$/.test(data.id))throw Error()
  const run={}
  if(kind==='webrtc'&&direct&&!speaking){
    allow('voice',8)
    return negotiate(apiKey,MODEL,data.sdp)
  }
  if(kind==='realtime'&&!speaking&&!run.called){
    priorFor(data)
    allow('voice',8)
    speaking=true
    try{
      return await startAudio({...data,post,remaining,connect:()=>openOnce(run,()=>provider(apiKey)),bridge,finish:()=>{speaking=false}})
    }catch{speaking=false;throw Error()}
  }
  if(kind==='inquiry'&&direct){
    authorizedInquiry(data)
    allow('inquiry',10)
    return prepareInquiry(data,apiKey)
  }
  if(kind==='notes'&&data.afterCall===true&&data.words?.length&&data.words.length<100&&data.replies?.length<=12){
    allow('notes',10)
    return curate({id:data.id,words:data.words,replies:data.replies,prior:priorFor(data)},apiKey,fetch,direct)
  }
  throw Error()
}
let failures=0,renew=0,activeUntil=Date.now()+120000
while(remaining()>0){
  try{
    const refresh=Date.now()>renew
    const job=await post({op:'take',pub,direct,continuous,remaining:remaining(),renew:refresh})
    if(refresh){
      if(!renew)console.log('Transport online')
      renew=Date.now()+12000
    }
    failures=0
    if(!job.id){await new Promise(r=>setTimeout(r,Date.now()<activeUntil?850:4200));continue}
    const {box,packet}=JSON.parse(job.payload)
    const key=await crypto.subtle.unwrapKey('raw',decode(box),pair.privateKey,'RSA-OAEP','AES-GCM',false,['encrypt','decrypt'])
    const request=await unsealPayload(key,job.id,packet)
    let reply
    try{reply=await perform(request)}catch(e){reply={error:e.message==='Trial budget'?'budget':e.message==='Trial rate limit'?'rate':'unavailable'}}
    await post({op:'finish',id:job.id,result:await sealPayload(key,job.id+':reply',reply)})
    activeUntil=Date.now()+75000;renew=1
  }catch(e){
    if(++failures===1)console.log('Device link offline',/^\d{3}$/.test(e.message)?e.message:'transport')
    if(failures>=5&&!continuous)break
    await new Promise(r=>setTimeout(r,Math.min(failures,10)*3000))
  }
}
try{await post({op:'close'})}catch{}
process.exit(0)
