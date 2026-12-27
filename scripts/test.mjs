import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {sessionFor,grade,reference,logEvents} from '../public/protocol.js'
const src=readFileSync('dist/server/index.js','utf8')+'\nexport {bridge,config,MODEL}'
const {default:worker,bridge,config,MODEL}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'))
const env={XENOXY_SESSION_SECRET:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64')}
const base='https://example.test'
const post=(path,b,user='test')=>worker.fetch(new Request(base+'/api/'+path,{method:'POST',headers:{Origin:base,'X-Study':'1','Content-Type':'application/json','oai-authenticated-user-id':user},body:JSON.stringify(b)}),env)
let calls=0
const quote='Zeit zu zweit ist mir wichtig.'
globalThis.fetch=async (url,options)=>{
  calls++
  const body=JSON.parse(options.body)
  if(String(url).endsWith('/auth/keys'))return Response.json({key:'sk-or-'+'mock'})
  if(String(url).endsWith('/audio/transcriptions'))return Response.json({text:quote})
  const reply=message=>Response.json({model:'openai/gpt-4.1-mini',choices:[{message,finish_reason:'stop'}]})
  if(body.response_format){
    assert(!JSON.stringify(body).includes('secret-rubric'))
    return reply({content:JSON.stringify({notes:[{kind:'want',source:'AU1',quote,text:'Gemeinsame Zeit',replaces:''}]})})
  }
  if(body.tools&&!body.messages.some(m=>m.role==='tool'))return reply({tool_calls:[{id:'one',type:'function',function:{name:'recall_context',arguments:'{"kind":"want"}'}}]})
  if(body.tools)assert(body.messages.at(-1).content.includes('Gemeinsame Zeit'))
  return reply({content:'Was bedeutet das heute für dich?'})
}
for(const p of ['/','/a','/b','/probe-a','/probe-b','/ui.js','/live.js','/capture.js']){
 const r=await worker.fetch(new Request(base+p),env);assert.equal(r.status,200);assert(!/49178|XENOXY_SESSION_SECRET/.test(await r.text()))
}
assert.equal((await post('exchange',{},'')).status,403)
const auth=await (await post('exchange',{code:'fake',verifier:'X'.repeat(43)})).json()
assert(auth.ticket&&!auth.ticket.includes('mock'))
const a={id:'A',ticket:auth.ticket,cards:[],paidTrial:true,history:[]}
assert.equal((await post('turn',a,'other')).status,401)
assert.equal((await post('turn',{...a,cards:[{}]})).status,400)
assert.equal(calls,1)
const reply=await (await post('turn',{...a,audio:'YQ==',format:'wav'})).json()
assert.equal(reply.text,quote)
const s=sessionFor('A'),emit=logEvents(s)
emit({type:'words',text:quote});emit({type:'end'})
reference(s,['secret-rubric'])
const notes=await (await post('notes',{...a,...s,afterCall:true})).json()
assert.equal(notes.notes[0].quote,quote)
Object.assign(s,notes,{phase:'review'})
grade(s,{grades:[{rating:'yes',share:true,point:1}],fit:5,comment:'Test',target:'A1'})
const b=await (await post('turn',{...a,id:'B',cards:s.cards,text:'Was war mir wichtig?'})).json()
assert.deepEqual(b.reads[0].ids,['A1'])
assert.equal((await (await post('turn',{...a,text:'Warte bitte'})).json()).intent,'quiet')
class Socket{
 readyState=1;messages=[];events={}
 on(n,f){this.events[n]=f}
 send(s){this.messages.push(JSON.parse(s))}
 close(){this.readyState=3}
 emit(obj){this.events.message(JSON.stringify(obj),false)}
}
const client=new Socket(),up=new Socket()
bridge(client,up,'',{study:true,cards:s.cards})
up.emit({type:'session.created',session:{model:MODEL}})
assert.equal(up.messages[0].session.tools.length,2)
up.emit({type:'session.updated',session:config(true,true).session})
assert.equal(client.messages[0].type,'ready')
client.events.message(new Uint8Array(1920),true)
assert.equal(up.messages.at(-1).type,'input_audio_buffer.append')
client.emit({type:'pause'});assert.equal(client.messages.at(-1).type,'paused')
client.emit({type:'end'});assert.equal(up.readyState,3)
Date.now=()=>auth.expires+1
assert.equal((await post('turn',a)).status,401)
console.log('PASS mock OAuth, 1h expiry, private routes, realtime PCM/pause/end, transcription, notes, B tool recall')
for(const insight of ['','new','known','off']){
 const follow={...sessionFor('B'),phase:'review',points:[],notes:[]}
 grade(follow,{fit:3,grades:[],comment:'Fiktiv',insight,target:'A1',cue:0,detail:false,novel:false,unfounded:false,opportunity:false,retire:[]},s.cards)
 assert.equal(follow.insight,insight||'uncertain')
 assert.equal(follow.phase,'done')
}
console.log('PASS optional learning feedback in B')
