import {readFileSync as read} from 'node:fs'
import assert from 'node:assert/strict'
import {negotiate} from './openai-local.mjs'
import {sessionFor,logEvents} from '../public/protocol.js'
import {prepareRecall,validateCards} from '../public/memory.js'
import {normalize,approved} from '../public/curator.js'
const assets=JSON.parse(read('dist/server/index.js','utf8').split(';\n')[0].slice('const assets='.length))
const moduleURL=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64')
const control=moduleURL(assets['/controller.js'].replace('./memory.js',new URL('../public/memory.js',import.meta.url)))
const {RTCTrial}=await import(moduleURL(assets['/rtc.js'].replace('./controller.js',control)))
const model='gpt-realtime-2.1-mini',sdp='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'
const quote='Ich wollte am See mit meiner Schwester schwimmen.'
const fixture={id:'A',date:'2026-02-01',words:[{id:'AU1',text:quote}]}
const note={source:'AU1',kind:'want',quote,text:'Mit der Schwester am See schwimmen',domains:['relationships','health','health','bad'],question:'Was daran war dir wichtig?'}
const {notes}=normalize(fixture,{notes:[note,{...note,quote:'invented'}]})
assert.equal(notes.length,1)
const cards=approved({...fixture,notes,grades:[{rating:'yes',share:true}]})
assert.deepEqual(cards[0].domains,['health','relationships'])
assert(!cards[0].question)
assert.throws(()=>validateCards([{...cards[0],domains:['bad']}]))
const sent=[],tracks=[]
let dc, finish=0, clock=0, closed=false
globalThis.document={body:{appendChild(){}},createElement(){return {setAttribute(){},remove(){}}}}
Object.defineProperty(navigator,'mediaDevices',{value:{async getUserMedia(){
  const track={stop(){this.stopped=true}}
  tracks.push(track)
  return {getAudioTracks:()=>[track],getTracks:()=>[track]}
}}})
globalThis.RTCPeerConnection=class{
  createDataChannel(){return dc={readyState:'open',send:x=>sent.push(JSON.parse(x)),close(){}}}
  addTrack(t){assert.equal(t.enabled,false);return {async replaceTrack(){}}}
  async createOffer(){return {sdp}}
  async setLocalDescription(){}
  async setRemoteDescription(answer){assert.equal(answer.sdp,sdp);dc.onopen()}
  close(){closed=true}
}
globalThis.fetch=async(url,o)=>{
  assert.equal(url,'/api/webrtc')
  const body=JSON.parse(o.body)
  assert.deepEqual(body,{id:'B',sdp,paidTrial:true,shareAudio:true})
  const answer=await negotiate('mock',model,body.sdp,async(url,r)=>{
    assert.equal(url,'https://api.openai.com/v1/realtime/calls')
    assert.equal(r.headers.Authorization,'Bearer mock')
    assert.equal(JSON.parse(r.body.get('session')).audio.input.turn_detection,null)
    return new Response(sdp)
  })
  return Response.json(answer)
}
await assert.rejects(negotiate('mock',model,sdp+'m=video',()=>assert.fail()))
const s=sessionFor('B')
const trial=new RTCTrial({render(){},observe:logEvents(s,()=>clock),finish(){finish++}})
await trial.start('',{study:'B',cards})
const fire=(type,data={})=>dc.onmessage({data:JSON.stringify({type,...data})})
fire('session.created',{session:{model}})
const session=sent[0].session
assert.equal(session.audio.input.turn_detection.silence_duration_ms,460)
assert(!session.audio.input.format&&!JSON.stringify(session).includes(quote))
// The initial WebRTC acknowledgement can describe only the SDP defaults.
const initial={model,max_output_tokens:'inf',tools:[],audio:{input:{turn_detection:null}}}
fire('session.updated',{session:initial})
fire('session.updated',{session:{...session,tools:[]}})
assert.equal(finish,0)
assert.equal(tracks[0].enabled,false)
assert.equal(sent.length,1)
assert(!s.ready)
fire('session.updated',{session})
fire('session.updated',{session})
assert.equal(sent.filter(m=>m.type==='response.create').length,1)
assert(tracks[0].enabled)
const create=id=>fire('response.created',{response:{id}})
const done=(id,output=[])=>fire('response.done',{response:{id,status:'completed',output}})
const say=(item_id,transcript)=>{
  fire('input_audio_buffer.speech_stopped')
  fire('input_audio_buffer.committed',{item_id})
  fire('conversation.item.input_audio_transcription.completed',{item_id,transcript})
}
create('open');fire('output_audio_buffer.started')
fire('input_audio_buffer.speech_started')
assert(trial.player.muted)
assert(sent.some(e=>e.type==='response.cancel')&&sent.some(e=>e.type==='output_audio_buffer.clear'))
done('open');say('u1','Warte, lass mich überlegen.')
assert(trial.state.paused&&tracks[0].stopped)
clock+=19000
assert.equal(sent.filter(e=>e.type==='response.create').length,1)
await trial.resume()
fire('input_audio_buffer.speech_started')
say('u2','Weißt du noch, was ich mit meiner Schwester vorhatte?')
assert.deepEqual(session.tools[0].parameters.properties.kind.enum,['want'])
assert.equal(sent.at(-1).response.tool_choice.name,'recall_context')
assert.deepEqual(sent.at(-1).response.output_modalities,['text'])
create('recall')
done('recall',[{type:'function_call',name:'recall_context',call_id:'1',arguments:JSON.stringify({kind:'want',topic:'Schwester'})}])
assert.deepEqual(s.reads[0].ids,['A1'])
create('reply')
clock+=723
fire('output_audio_buffer.started')
fire('response.output_audio_transcript.delta',{response_id:'reply',delta:'Was ist aus dem Schwimmen geworden?'})
done('reply');fire('output_audio_buffer.stopped')
assert.equal(s.replies.at(-1).afterStopMs,723)
fire('input_audio_buffer.speech_started')
say('u3','Korrektur, es war mein Bruder.')
assert.equal(sent.at(-1).response.tool_choice,'none')
trial.stop();trial.stop()
assert(tracks[1].stopped&&closed&&finish===1)
// Never enable the microphone or request an opener if only defaults arrive.
const schedule=globalThis.setTimeout
let expire
globalThis.setTimeout=(fn,ms,...a)=>{
  if(ms===15000)expire=fn
  return schedule(fn,ms,...a)
}
const failed=new RTCTrial({render(){},observe(){},finish(reason){assert.match(reason,/Spracheinstellungen/);finish++}})
await failed.start('',{study:'B',cards})
globalThis.setTimeout=schedule
const count=sent.length
fire('session.created',{session:{model}})
fire('session.updated',{session:initial})
assert.equal(tracks[2].enabled,false)
expire()
fire('session.updated',{session})
assert(tracks[2].stopped&&finish===2)
assert.deepEqual(sent.slice(count).map(m=>m.type),['session.update'])
console.log('PASS WebRTC initial defaults, incomplete, duplicate, timeout and late settings')
console.log('PASS simulated WebRTC setup, interruption, quiet, resume, grounding, timing, correction, stop')
const archive=Array.from({length:10000},(_,i)=>({...cards[0],id:'A'+i,text:'Ort'+i,quote:'Am Ort'+i}))
const before=performance.now(),recall=prepareRecall(archive),build=performance.now()-before
const ms=[]
for(let i=0;i<1000;i++){
  const t=performance.now(),result=recall('recall_context',{kind:'want',topic:'Ort'+i})
  ms.push(performance.now()-t)
  assert.equal(result.cards[0].id,'A'+i)
}
assert.equal(recall('recall_context',{kind:'want',topic:'Unbekannt'}).status,'unknown')
ms.sort((a,b)=>a-b)
console.log('Synthetic unique terms, 10k cards, 1k reads, ms', {build,median:ms[499],p95:ms[949]})
const question='Was war mir beim letzten Mal mit meiner Schwester wichtig? Schau bitte nach.'
const request={id:'B',words:[{id:'BU1',text:question}],prior:cards}
assert.equal(normalize(request,{notes:[{...note,source:'BU1',quote:question}]}).notes.length,0)
console.log('PASS pure recall request cannot create a new claim')
