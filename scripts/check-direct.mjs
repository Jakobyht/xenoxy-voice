import {readFileSync} from 'node:fs'
import {EventEmitter} from 'node:events'
import assert from 'node:assert/strict'
import {openOnce} from './open-once.mjs'
import {connectOpenAI} from './openai-local.mjs'
const source=readFileSync('dist/server/index.js','utf8')+'\nexport {bridge,MODEL,curate}'
const {bridge,MODEL,curate}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
class Mock extends EventEmitter{
  constructor(url,options){
    super()
    if(url){
      assert.equal(url.href,'wss://api.openai.com/v1/realtime?model=gpt-realtime-2.1-mini')
      assert.equal(options.headers.Authorization,'Bearer mock')
    }
  }
  sent=[]
  readyState=1
  close(){this.readyState=3}
  send(data){this.sent.push(JSON.parse(data))}
}
const run={}
const up=openOnce(run,()=>connectOpenAI(Mock,'mock',MODEL))
const client=new Mock()
bridge(client,up,'',{study:true,direct:true})
up.emit('unexpected-response',null,{resume(){},statusCode:403})
assert.equal(run.called,false)
assert.match(client.sent.at(-1).reason,/OpenAI/)
const s={id:'A',words:[{id:'AU1',text:'Fiktiv'}],replies:[]}
const result=await curate(s,'mock',async(url,params)=>{
  assert.equal(url,'https://api.openai.com/v1/chat/completions')
  const payload=JSON.parse(params.body)
  assert.equal(payload.model,'gpt-4.1-mini')
  assert(!payload.provider)
  return Response.json({model:'gpt-4.1-mini-2025-04-14',choices:[{finish_reason:'stop',message:{content:'{"notes":[]}'}}]})
},true)
assert.equal(result.notes.length,0)
console.log('PASS direct voice request, rejection recovery, direct notes request and response')
