// Short-lived mailbox. D1 receives only encrypted payloads, the Mac's public
// wrapping key, deadlines and job IDs. Private decryption keys live in RAM.
const packBytes = buf=>{
  const a=new Uint8Array(buf)
  let s=''
  for(let i=0;i<a.length;i+=16384)s+=String.fromCharCode(...a.subarray(i,i+16384))
  return btoa(s)
}
async function sealPayload(key,id,data){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(id)},key,enc.encode(JSON.stringify(data)))
  return encode(iv)+'.'+packBytes(cipher)
}
async function unsealPayload(key,id,payload){
  const [iv,cipher]=payload.split('.')
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv),additionalData:enc.encode(id)},key,decode(cipher))
  return JSON.parse(new TextDecoder().decode(bytes))
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function device(env,m){
  const db=env.DB,now=Date.now()
  const review=m.lane==='review'
  const secret=review?env.XENOXY_REVIEW_LINK:env.XENOXY_LINK
  check(secret&&m.link===secret)
  if(review)check(['ping','selftest','take','finish','close'].includes(m.op))
  const slot=review?'reviewer':'mac',phase=review?'review':'new',busy=review?'reviewing':'taken'
  if(m.op==='frames')return exchangeFrames(db,m,'voice')
  if(m.op==='measure')return exchangeFrames(db,m,'mic')
  if(m.op==='ping'||m.op==='selftest'){
    const online=await available(db,review)
    if(!online)return json({online:false})
    if(m.op==='selftest')return forward(env,'check',{sample:'Weekend'},online)
    return json({online:true,direct:online.direct===true,continuous:!!online.continuous,seconds:Math.floor((online.until-now)/1000)})
  }
  if(m.op==='finish'){
    check(typeof m.result==='string'&&m.result.length<65000)
    await db.prepare("UPDATE xenoxy_transport SET payload=?,phase='done' WHERE phase=? AND id=? AND deadline>?").bind(m.result,busy,m.id,now).run()
    return json({ok:true})
  }
  if(m.op==='close'){
    await db.prepare('DELETE FROM xenoxy_transport WHERE id=? OR phase IN (?,?)').bind(slot,phase,busy).run()
    return json({ok:true})
  }
  check(m.op==='take'&&m.pub?.kty==='RSA'&&!m.pub.d&&m.remaining>0&&m.remaining<=3600000)
  if(m.renew){
    await db.batch([
      db.prepare('DELETE FROM xenoxy_transport WHERE deadline<=?').bind(now),
      db.prepare("INSERT OR REPLACE INTO xenoxy_transport VALUES(?,'online',?,?)").bind(slot,now+29000,JSON.stringify({pub:m.pub,until:now+m.remaining,direct:m.direct===true,continuous:m.continuous===true}))
    ])
  }
  const row=await db.prepare("SELECT id,payload FROM xenoxy_transport WHERE phase=? AND deadline>? ORDER BY deadline LIMIT 1").bind(phase,now+30000).first()
  if(!row)return json({idle:true})
  const taken=await db.prepare("UPDATE xenoxy_transport SET payload='',phase=? WHERE id=? AND phase=?").bind(busy,row.id,phase).run()
  return json(taken.meta.changes===1?row:{idle:true})
}
async function available(db,review=false){
  const row=await db.prepare("SELECT payload FROM xenoxy_transport WHERE id=? AND deadline>?").bind(review?'reviewer':'mac',Date.now()).first()
  const mac=row&&JSON.parse(row.payload)
  return mac?.until>Date.now()?{...mac,review}:null
}
async function forward(env,kind,data,mac){
  check(mac&&mac.until>Date.now())
  const db=env.DB,id=crypto.randomUUID()
  const wrapping=await crypto.subtle.importKey('jwk',mac.pub,{name:'RSA-OAEP',hash:'SHA-256'},false,['wrapKey'])
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt'])
  const box=encode(await crypto.subtle.wrapKey('raw',key,wrapping,'RSA-OAEP'))
  const payload=JSON.stringify({box,packet:await sealPayload(key,id,{kind,data})})
  check(payload.length<1800000)
  const deadline=Date.now()+44500
  await db.prepare("INSERT INTO xenoxy_transport VALUES(?,?,?,?)").bind(id,mac.review?'review':'new',deadline,payload).run()
  try{
    for(let i=0;i<41&&Date.now()<deadline;i++){
      await delay(i<5?550:1100)
      const row=await db.prepare("SELECT payload FROM xenoxy_transport WHERE id=? AND phase='done'").bind(id).first()
      if(row){
        const result=await unsealPayload(key,id+':reply',row.payload)
        return json(result,result.error?400:200)
      }
    }
    return json({error:'timeout'},504)
  }finally{await db.prepare('DELETE FROM xenoxy_transport WHERE id=?').bind(id).run()}
}

// Full duplex transport. No plaintext audio or session key in the database.
// Acknowledge only batches already decrypted by the peer.
async function exchangeFrames(db,m,side){
  const {room,ack,seq,body}=m,now=Date.now()
  check(/^[0-9a-f-]{36}$/.test(room)&&Number.isSafeInteger(ack)&&ack>=0&&ack<5000&&
    Number.isSafeInteger(seq)&&seq>=1&&seq<5000&&typeof body==='string'&&body.length<450000)
  const from=room+(side==='mic'?':voice':':mic'),to=room+':'+side
  const tag=n=>':'+String(n).padStart(6,'0')
  const queries=[
    db.prepare('DELETE FROM xenoxy_transport WHERE phase=? AND id<=?').bind(from,from+tag(ack))
  ]
  if(body)queries.push(db.prepare('INSERT OR IGNORE INTO xenoxy_transport VALUES(?,?,?,?)').bind(to+tag(seq),to,now+9000,body))
  queries.push(db.prepare('SELECT id,payload FROM xenoxy_transport WHERE phase=? AND deadline>? ORDER BY id LIMIT 8').bind(from,now))
  const result=await db.batch(queries)
  return json({frames:result.at(-1).results.map(row=>[Number(row.id.slice(-6)),row.payload])})
}
