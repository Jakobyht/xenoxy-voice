import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {continuity,memoryKey} from '../public/continuity.js'
import {inquiryResult,inquiryInput} from '../public/inquiry.js'
const src=read('dist/server/index.js','utf8')+'\nexport {prepareInquiry,curate,bridge,MODEL,studyPolicy}'
const {prepareInquiry,curate,bridge,MODEL,studyPolicy}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'))
const store={db:new Map(),getItem(k){return this.db.get(k)},setItem(k,v){this.db.set(k,v)},removeItem(k){this.db.delete(k)}}
const record=()=>JSON.parse(store.getItem(memoryKey))
const first={status:'hypothesis',lens:'tradeoff',refs:['A1','A2'],question:'Was war dir bei der Chorprobe wichtig?',
  hypothesis:'Vielleicht war ein anderer Termin wichtiger.',alternative:'Vielleicht war die Anreise schwierig.',
  counterexample:'Wenn du sonst Zeit hattest, wäre der Termin weniger plausibel.'}
const revised={hypothesis:'Vielleicht war die Busfahrt zu lang.',alternative:'Vielleicht war die Uhrzeit ungünstig.',counterexample:'Wenn auch kurze Wege schwierig waren, spricht das gegen die Dauer.'}
const source=['Ich möchte im Chor singen.','Ich habe die Probe abgesagt.']
let step=0
const warnings=[]
const request=async(path,data)=>{
  if(path==='notes'){
    return curate({...data,prior:data.cards},'mock',async(_,options)=>{
      const body=JSON.parse(options.body)
      assert.match(body.messages[0].content,/^Update a small/)
      assert(!body.messages[0].content.includes('Du erstellst'))
      const notes=data.words.filter(w=>w.text!=='Nur Smalltalk.').map((w,i)=>({kind:i?'choice':'want',quote:w.text,text:w.text,source:w.id,replaces:step===1&&w.text.startsWith('Korrektur')?'A2':''}))
      return Response.json({model:'gpt-4.1-mini',choices:[{finish_reason:'stop',message:{content:JSON.stringify({notes})}}]})
    },true)
  }
  const {automatic,...rest}=data
  return prepareInquiry({...rest,afterReview:true},'mock',async(_,opts)=>{
    const body=JSON.parse(opts.body)
    assert.match(body.messages[0].content,/^Review the person's working hypotheses/)
    assert(body.response_format.json_schema.schema.required.includes('reviews'))
    const input=JSON.parse(body.messages[1].content)
    assert.deepEqual(input.previous,data.previous)
    assert(!input.records.some(c=>c.quote.startsWith('Vielleicht')))
    const old=input.previous.at(0)
    const result={status:'insufficient',reviews:[]}
    if(!step)Object.assign(result,first)
    if(old){
      assert.equal(old.id,'H1')
      const action=step===2?'revise':step===3?'retire':'keep'
      result.reviews.push({id:old.id,action,refs:action==='keep'?[]:['C1'],reason:'Neue Aussage geprüft.',...(action==='revise'?revised:{})})
    }
    step++
    return Response.json({model:'gpt-5.4-mini',choices:[{finish_reason:'stop',message:{content:JSON.stringify(result)}}]})
  })
}
const opts={store,request,warn:w=>warnings.push(w)}
const call=(...parts)=>({words:parts.map(text=>({text})),replies:[],date:'2026-03-0'+(step+1)})
let memory=continuity(opts)
await memory.finish(call(...source))
assert.equal(record().book.active[0].hypothesis,first.hypothesis)
memory=continuity(opts)
assert.equal(memory.context().hypotheses.length,1)
await memory.finish(call('Nur Smalltalk.'))
assert.deepEqual(record().book.log.map(v=>v.action),['create','keep'])
await memory.finish(call('Der Bus braucht zwei Stunden.'))
const ctx=memory.context()
assert.equal(ctx.hypotheses[0].hypothesis,revised.hypothesis)
assert.equal(ctx.hypotheses[0].evidence.length,3)
assert.equal(record().book.log[0].version.hypothesis,first.hypothesis)
class Port {
  readyState=1;messages=[];events={}
  on(type,fn){this.events[type]=fn}
  send(msg){this.messages.push(JSON.parse(msg))}
  emit(event){this.events.message(JSON.stringify(event),false)}
  close(){this.readyState=3}
}
const up=new Port(),client=new Port()
bridge(client,up,'',{study:true,rtc:true,direct:true,...ctx})
up.emit({type:'session.created',session:{model:MODEL}})
const session=up.messages[0].session
assert.equal(session.instructions,studyPolicy())
assert(session.tools.some(t=>t.name==='recall_hypotheses'))
up.emit({type:'session.updated',session})
assert(!JSON.stringify(up.messages).includes('Busfahrt'))
up.emit({type:'response.created',response:{id:'r1'}})
up.emit({type:'response.done',response:{id:'r1',output:[],status:'completed'}})
up.emit({type:'input_audio_buffer.committed',item_id:'u1'})
up.emit({type:'conversation.item.input_audio_transcription.completed',item_id:'u1',transcript:'Welche Vermutung hast du dazu?'})
assert.equal(up.messages.at(-1).response.tool_choice.name,'recall_hypotheses')
up.emit({type:'response.created',response:{id:'r2'}})
up.emit({type:'response.done',response:{id:'r2',status:'completed',output:[{type:'function_call',name:'recall_hypotheses',call_id:'read',arguments:'{"topic":"Chor"}'}]}})
const out=JSON.parse(up.messages.at(-2).item.output)
assert.equal(out.status,'tentative')
assert.equal(out.alternative,revised.alternative)
assert.equal(out.counterexample,revised.counterexample)
assert(!JSON.stringify(out).includes(first.hypothesis))
assert.equal(out.evidence[0].quote,source[0])
client.emit({type:'end'})
await memory.finish(call('Ich will nicht mehr im Chor singen.'))
assert.equal(memory.context().hypotheses.length,0)
assert.deepEqual(record().book.log.map(v=>v.action),['create','keep','revise','retire'])
assert.equal(continuity(opts).context().hypotheses.length,0)
const bad=inquiryInput('A',[],ctx.hypotheses)
assert.throws(()=>inquiryResult(bad,{status:'insufficient',reviews:[]}))
assert.throws(()=>inquiryResult(bad,{status:'insufficient',reviews:[{id:'H1',action:'revise',refs:['A1'],reason:'Unsupported',...revised}]}))
memory.erase();step=0
await memory.finish(call(...source))
await memory.finish(call('Korrektur, die Probe wurde vom Verein abgesagt.'))
assert.equal(memory.context().hypotheses.length,0)
assert.equal(record().book.log.at(-1).reason,'Source corrected')
assert.deepEqual(warnings,[])
const stale=continuity(opts)
memory.erase()
await stale.finish(call('Nicht wiederherstellen.'))
assert.equal(store.db.size,0)
console.log('PASS English prompts, dated sources, restart, keep/revise/retire, voice tool, correction, missing evidence, stale-tab erase')
