import {readFileSync} from 'node:fs'
import {EventEmitter} from 'node:events'
import {DatabaseSync} from 'node:sqlite'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
import {startAudio} from './audio.mjs'
import {makeStream} from '../public/stream.js'
for(const rate of [44100,48000,24000]){
  let count=0,Processor
  runInNewContext(readFileSync('public/capture.js','utf8'),{sampleRate:rate,AudioWorkletProcessor:class{port={postMessage(b){count+=b.byteLength/2}}},registerProcessor:(name,p)=>Processor=p})
  const mic=new Processor()
  mic.process([[new Float32Array(rate)]])
  assert.equal(count,24000)
}
const source=readFileSync('dist/server/index.js','utf8')+'\nexport {exchangeFrames,bridge,MODEL,config}'
const {exchangeFrames,bridge,MODEL,config}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const sql=new DatabaseSync(':memory:')
sql.exec(readFileSync('drizzle/0000_temporary_transport.sql','utf8'))
const db={prepare:q=>({bind(...args){const stmt=sql.prepare(q);return ()=>q.startsWith('SELECT')?{results:stmt.all(...args)}:stmt.run(...args)}}),batch:ops=>ops.map(op=>op())}
class Fake extends EventEmitter{
  readyState=1
  messages=[]
  inbound(event){this.emit('message',JSON.stringify(event))}
  send(text){this.messages.push(JSON.parse(text))}
  close(){this.readyState=3}
}
const up=new Fake()
const room=crypto.randomUUID(),channel=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64')
const post=async m=>(await exchangeFrames(db,m,'voice')).json()
let finished=false
await startAudio({room,channel,cards:[],connect:()=>up,post,bridge,remaining:()=>20000,finish:()=>finished=true})
const events=[]
let simulateDrop=true
const phone=await makeStream({room,channel,side:'mic',exchange:async m=>{
  const response=await exchangeFrames(db,m,'mic')
  if(simulateDrop){simulateDrop=false;throw Error('simulate lost HTTP response')}
  return response.json()
},receive:item=>events.push(JSON.parse(item)),failed:()=>assert.fail('stream error')})
const wait=async test=>{
  for(let n=0;n<100;n++){if(test())return;await new Promise(r=>setTimeout(r,25))}
  assert.fail('timeout')
}
const got=t=>events.some(m=>m.type===t)
phone.send('{"type":"connected"}')
phone.run()
await wait(()=>up.listenerCount('message'))
up.inbound({type:'session.created',session:{model:MODEL}})
up.inbound({type:'session.updated',session:config(false,true).session})
await wait(()=>got('ready'))
const pcm=Buffer.alloc(1920,12).toString('base64')
phone.send({pcm})
await wait(()=>up.messages.some(m=>m.audio===pcm))
up.inbound({type:'response.created',response:{id:'r'}})
up.inbound({type:'response.output_audio.delta',response_id:'r',item_id:'i',delta:pcm,content_index:0})
await wait(()=>events.some(e=>e.pcm===pcm))
up.inbound({type:'input_audio_buffer.speech_started'})
await wait(()=>got('cut'))
assert(up.messages.some(m=>m.type==='response.cancel'))
phone.send('{"type":"pause"}')
await wait(()=>got('paused'))
phone.send('{"type":"resume"}')
await wait(()=>got('listening'))
phone.send('{"type":"end"}')
phone.close()
await wait(()=>finished)
assert.equal(up.readyState,3)
console.log('PASS 24/44.1/48 kHz, bidirectional native PCM, lost HTTP response, provider interruption, pause, resume, hangup')
