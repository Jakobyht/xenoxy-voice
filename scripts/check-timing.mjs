import assert from 'node:assert/strict'
import {align,speechTimeline} from '../public/timing.js'
import {continuity,timingKey} from '../public/continuity.js'

const envelope=Array.from({length:200},(_,i)=>[(i+1)*20,i<25||i>=175?0.12:0])
const joined=align('Ja, ja.',0,4000,envelope)
assert.equal(joined.method,'energy-estimate')
assert.deepEqual(joined.words,[{word:'Ja,',startMs:0,endMs:500},{word:'ja.',startMs:3500,endMs:4000}])
assert.equal(joined.quiet[0].durationMs,3000)
const lost=align('One two',0,4000,envelope.filter(([,v])=>v))
assert.equal(lost.method,'duration-estimate')
assert.equal(lost.quiet.length,0)
assert.equal(align('Wait',null,null).words[0].startMs,null)

let ms=0
const timeline=speechTimeline(()=>ms)
const fire=(at,type,fields={})=>{ms=at;timeline.event({type,...fields})}
const start=(at,item_id)=>fire(at,'input_audio_buffer.speech_started',{item_id,audio_start_ms:at-400})
const stop=(at,item_id)=>fire(at+460,'input_audio_buffer.speech_stopped',{item_id,audio_end_ms:at+460})
const text=(at,item_id,transcript)=>fire(at,'conversation.item.input_audio_transcription.completed',{item_id,transcript})
const coach=(at,response_id,delta)=>{
  fire(at,'output_audio_buffer.started',{response_id})
  fire(at+10,'response.output_audio_transcript.delta',{response_id,delta})
}
timeline.ready()
fire(0,'session.updated',{session:{audio:{input:{turn_detection:{prefix_padding_ms:400,silence_duration_ms:460}}}}})
coach(100,'r1','Was war schön?')
fire(1500,'output_audio_buffer.stopped',{response_id:'r1'})
start(4500,'u1');stop(5300,'u1')
start(8000,'u2');stop(8800,'u2')
// Async ASR resolves in reverse order. A duplicate cannot change a word.
text(9470,'u2','am See.');text(10000,'u1','Heute, heute');text(10100,'u1','falsch')
coach(15300,'r2','Was hast du gemacht?')
start(15800,'u3');stop(16300,'u3');text(17000,'u3','Warte.')
timeline.boundary()
start(34000,'u4');stop(38000,'u4');text(39200,'u4','Ja, ja.')
for(const [t,rms] of envelope)timeline.level('user',34000+t,rms)
start(39500,'u5');stop(40000,'u5');text(40200+460,'u5','Was?')
text(50000,'u6','Ohne Zeit.')
const doc=timeline.finish()
assert.deepEqual(doc.turns.map(t=>t.text),['Was war schön?','Heute, heute','am See.','Was hast du gemacht?','Warte.','Ja, ja.','Was?','Ohne Zeit.'])
assert.deepEqual(doc.gaps.map(g=>[g.kind,g.durationMs]),[['after-mira',3000],['between-user-turns',2700],['within-user-turn',3000]])
assert.equal(doc.turns[1].words[0].startMs,4500)
assert.equal(doc.turns[2].words.at(-1).endMs,8800)
assert(doc.turns[3].interrupted)
assert(doc.turns[3].words.every(w=>w.startMs===null&&w.endMs===null))
assert.equal(doc.turns.at(-1).method,'unknown')
assert(!JSON.stringify(doc).includes('rms'))
console.log('PASS both speakers, VAD padding, gaps, reverse ASR, duplicate, missing frames, muted mic and interrupted playout')

const db=new Map(),store={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v),removeItem:k=>db.delete(k)}
const memory=continuity({store,request:async(path,body)=>{
  assert(!/timing|startMs|durationMs|endMs|gaps/.test(JSON.stringify(body)))
  return path==='notes'?{notes:[{kind:'choice',source:'AU1',quote:'am See.',text:'am See.'}]}:{model:'gpt-5.4-mini',status:'insufficient'}
}})
memory.saveTiming(doc)
await memory.finish({date:'2026-03-25',words:[{text:'am See.'}],replies:[]})
assert.deepEqual(JSON.parse(db.get(timingKey)),doc)
assert(!JSON.stringify(memory.context()).includes('startMs'))
memory.saveTiming({...doc,turns:doc.turns.slice(0,1),gaps:[]})
assert.equal(JSON.parse(db.get(timingKey)).turns.length,1)
memory.erase()
assert.equal(db.size,0)
console.log('PASS latest tab transcript only, local timing isolated from inference and speech, erase')
