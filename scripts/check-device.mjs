import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('drizzle/0000_temporary_transport.sql','utf8'))
const env={XENOXY_LINK:'fixture',DB:{prepare:q=>({bind(...args){const stmt=db.prepare(q);return {first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)})}}}),batch:ops=>ops.map(op=>op.run())}}
const source=readFileSync('dist/server/index.js','utf8')+'\nexport {unsealPayload,sealPayload,decode}'
const {default:worker,unsealPayload,sealPayload,decode}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const pair=await crypto.subtle.generateKey({name:'RSA-OAEP',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['wrapKey','unwrapKey'])
const pub=await crypto.subtle.exportKey('jwk',pair.publicKey)
const test=(path,body,user=false)=>worker.fetch(new Request('https://example.test/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',...(user?{'OAI-Authenticated-User-Id':'fictional','X-Study':'1',Origin:'https://example.test'}:{'X-Xenoxy':'device'})},body:JSON.stringify(body)}),env)
const take=()=>test('device',{op:'take',link:'fixture',pub,remaining:30000,renew:true}).then(r=>r.json())
assert.equal((await test('device',{op:'take',link:'no'})).status,400)
assert.equal((await test('turn',{ticket:'device'})).status,403)
assert.equal((await take()).idle,true)
const call=test('turn',{ticket:'device',text:'Fictional practice'},true)
await new Promise(r=>setTimeout(r,150))
const job=await take()
assert(job.id&&!job.payload.includes('Fictional'))
assert.equal((await take()).idle,true)
const {box,packet}=JSON.parse(job.payload)
const key=await crypto.subtle.unwrapKey('raw',decode(box),pair.privateKey,'RSA-OAEP','AES-GCM',false,['encrypt','decrypt'])
const {data}=await unsealPayload(key,job.id,packet)
assert.equal(data.text,'Fictional practice')
await test('device',{op:'finish',link:'fixture',id:job.id,result:await sealPayload(key,job.id+':reply',{reply:'Received'})})
assert.equal((await (await call).json()).reply,'Received')
assert.equal(db.prepare("SELECT count(*) n FROM xenoxy_transport WHERE phase<>'online'").get().n,0)
console.log('PASS ephemeral encrypted transport, auth, single pickup, cleanup')
