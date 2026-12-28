import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {continuity,memoryKey,legacyState} from '../public/continuity.js'
const js=read('dist/server/index.js','utf8')+'\nexport {bridge,MODEL}'
const {default:worker,bridge,MODEL}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))
const store={map:new Map(),getItem(k){return this.map.get(k)},setItem(k,v){this.map.set(k,v)},removeItem(k){this.map.delete(k)}}
const call=text=>({words:[{text}],replies:[],date:'2026-03-25'})
let unblock
const stalled=new Promise(r=>unblock=r)
const requests=[]
const oslo='Meine Schwester ist nach Oslo gezogen.'
const bergen='Korrektur, es war Bergen.'
const request=async (path,body)=>{
  requests.push(path)
  if(path==='notes'){
    const {words,cards}=body,w=words[0]
    if(w.text===oslo)await stalled
    if(w.text===bergen)assert.equal(cards[0].quote,oslo)
    return {notes:[{kind:'choice',source:w.id,quote:w.text,text:'Unbelegte Deutung',
      replaces:w.text===bergen?cards[0].id:''}]}
  }
  assert.equal(body.consent,true)
  assert.equal(body.automatic,true)
  assert(!JSON.stringify(body).includes('Unbelegte Deutung'))
  assert(body.items.every(c=>c.text===c.quote))
  return {model:'gpt-5.4-mini',refs:[body.items.at(-1).id],status:'question',question:'Was hat sich durch den Umzug geändert?'}
}
const opts={store,legacyKey:'old',request}
const memory=continuity(opts)
await memory.finish({words:[]})
assert.deepEqual(requests,[])
const first=memory.finish(call(oslo))
await Promise.resolve()
assert(memory.context().returning)
assert.equal(memory.context().prepared,null)
const second=memory.finish(call(bergen))
assert.deepEqual(requests,['notes'])
unblock()
await Promise.all([first,second])
assert.deepEqual(requests,['notes','inquiry','notes','inquiry'])
const ctx=memory.context()
assert.equal(ctx.cards.length,1)
assert.equal(ctx.cards[0].text,bergen)
assert.equal(ctx.cards[0].status,'source')
assert(!store.getItem(memoryKey).includes('Oslo'))
assert(!store.getItem(memoryKey).includes('Unbelegte Deutung'))
assert(ctx.prepared.automatic)
assert.deepEqual(continuity(opts).context(),ctx)
assert.deepEqual(legacyState({sessions:[{phase:'review',notes:[{}]}]}).cards,[])
console.log('PASS immediate redial, overlapping correction wins, quote-only recall and tab reload')
class Port{
  readyState=1;messages=[];events={}
  on(type,fn){this.events[type]=fn}
  send(data){this.messages.push(JSON.parse(data))}
  emit(event){this.events.message(JSON.stringify(event),false)}
  close(){this.readyState=3}
}
const up=new Port(),client=new Port()
bridge(client,up,'',{study:true,rtc:true,direct:true,...ctx})
up.emit({type:'session.created',session:{model:MODEL}})
up.emit({type:'session.updated',session:up.messages.at(-1).session})
assert(!Object.hasOwn(up.messages.at(-1).response,'instructions'))
assert(!up.messages[0].session.instructions.includes(ctx.prepared.question))
const opening=up.messages.find(e=>e.item?.type==='function_call_output')
assert.deepEqual(JSON.parse(opening.item.output),{possibleQuestion:ctx.prepared.question})
assert(!JSON.stringify(up.messages).includes(bergen))
memory.consume()
assert.equal(memory.context().prepared,null)
for (let i=0;i<15;i++){
  const response={id:'R'+i,status:'completed',output:[]},item_id='U'+i
  up.emit({type:'response.created',response})
  up.emit({type:'response.done',response})
  up.emit({type:'input_audio_buffer.speech_started'})
  up.emit({type:'input_audio_buffer.speech_stopped'})
  up.emit({type:'input_audio_buffer.committed',item_id})
  up.emit({type:'conversation.item.input_audio_transcription.completed',item_id,transcript:'Ich übe Klavier seit '+i+' Tagen.'})
}
assert.equal(up.messages.filter(m=>m.type==='response.create').length,16)
assert.equal(client.readyState,1)
up.emit({type:'response.created',response:{id:'cap'}})
up.emit({type:'response.done',response:{id:'cap',status:'completed',usage:{input_tokens:27000}}})
assert.equal(client.readyState,3)
console.log('PASS prepared question, 15 conversational turns and retained cost stop')
for(let i=0;i<35;i++)await memory.finish(call('Erlebnis '+i))
assert.equal(memory.context().cards.length,10)
assert.equal(memory.context().cards.at(-1).text,'Erlebnis 34')
let settle
const delayed=continuity({...opts,request:async(path,body)=>{
  if(path==='notes')return request(path,body)
  return new Promise(r=>{settle=r})
}})
const late=delayed.finish(call('Die letzte Erfahrung.'))
await new Promise(r=>setTimeout(r,0))
assert(settle)
delayed.erase()
settle({model:'gpt-5.4-mini',refs:['C1'],status:'question',question:'Was willst du?'})
await late
assert.equal(store.getItem(memoryKey),undefined)
assert.equal(delayed.context().cards.length,0)
const fail=continuity({...opts,request:(path,body)=>path==='notes'?request(path,body):Promise.reject(Error())})
await fail.finish(call('Der Wald war ruhig.'))
assert.equal(fail.context().cards[0].quote,'Der Wald war ruhig.')
assert(!fail.context().prepared)
console.log('PASS bounded memory, erase during reasoning and partial failure')
for(const name of ['/','/a?mira=1','/b','/probe-a','/probe-b','/index.html']){
  const page=await (await worker.fetch(new Request('https://example.test'+name),{})).text()
  assert(page.includes('src="/ui.js"'),name)
  assert(!/Notizen|Auswertung|<form|<article|<textarea/.test(page))
}
const ui=read('public/ui.js','utf8')
assert(!/Was sollte bleiben|Direkt zu den Notizen|<textarea|inquiryPanel|confirmNotes|Vergleichsliste/.test(ui))
console.log('PASS one room for all historical live and test entry points')
