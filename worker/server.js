const enc = new TextEncoder()
const decode = s => Uint8Array.from(atob(s), c=>c.charCodeAt(0))
const encode = b => btoa(String.fromCharCode(...new Uint8Array(b)))
const json = (v,status=200) => Response.json(v,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}})
function check(v){ if(!v) throw Error('Invalid request') }
async function secret(env){
  return crypto.subtle.importKey('raw',decode(env.XENOXY_SESSION_SECRET),'AES-GCM',false,['encrypt','decrypt'])
}
async function exchange(m,user,env){
  check(typeof m.code==='string' && m.code.length<=1024 && /^[a-zA-Z0-9_-]{43,128}$/.test(m.verifier))
  const key=await secret(env)
  const r=await fetch('https://openrouter.ai/api/v1/auth/keys',{
    method:'POST',redirect:'error',headers:{'content-type':'application/json'},
    body:JSON.stringify({code:m.code,code_verifier:m.verifier,code_challenge_method:'S256'}),signal:AbortSignal.timeout(15000)})
  if(!r.ok)return json({error:'auth'},401)
  const data=await r.json()
  check(typeof data.key==='string' && data.key.startsWith('sk-or-'))
  const expires=Date.now()+3600000,iv=crypto.getRandomValues(new Uint8Array(12))
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(user)},key,enc.encode(JSON.stringify({expires,key:data.key})))
  return json({ticket:encode(iv)+'.'+encode(cipher),expires})
}
async function openTicket(token,user,env){
  const [iv,body]=token.split('.')
  const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv),additionalData:enc.encode(user)},await secret(env),decode(body))
  const session=JSON.parse(new TextDecoder().decode(data))
  check(session.expires>Date.now())
  return session
}
function priorFor(m){
  check(typeof m.id==='string'&&/^[A-Z]$/.test(m.id))
  if(m.id==='A'){check(!m.cards?.length);return []}
  return validateCards(m.cards,true)
}
function socketAdapter(s){
  s.binaryType='arraybuffer'
  return {
    get readyState(){return s.readyState},
    get bufferedAmount(){return s.bufferedAmount||0},
    send:v=>s.send(v),close:()=>{try{s.close(1000)}catch{}},
    on(name,cb){
      if(name==='unexpected-response')return
      s.addEventListener(name,e=>{
        if(name!=='message')return cb()
        if(typeof e.data==='string') cb(e.data,false)
        else if(e.data instanceof ArrayBuffer) cb(new Uint8Array(e.data),true)
        else s.close(1003)
      })
    }
  }
}
function connect(user,env){
  const [client,server]=Object.values(new WebSocketPair())
  server.accept()
  const fail=reason=>{try{server.send(JSON.stringify({type:'end',reason}));server.close(1000)}catch{}}
  const alarm=setTimeout(()=>fail('Zeit für Verbindungsaufbau abgelaufen.'),18000)
  let started=false
  server.addEventListener('message',async event=>{
    if(started)return
    started=true
    try{
      check(typeof event.data==='string' && event.data.length<24000)
      const m=JSON.parse(event.data)
      if(m.type==='probe'){clearTimeout(alarm);server.send('ok');server.close(1000);return}
      check(m.type==='approve'&&m.paidTrial===true&&m.shareAudio===true&&m.approveStudy===true&&m.shareCards===(m.study!=='A'))
      const cards=priorFor({id:m.study,cards:m.cards})
      const {key,expires}=await openTicket(m.ticket,user,env)
      if(server.readyState!==1)return
      const r=await fetch(endpoint(),{headers:{Upgrade:'websocket',Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(12000)})
      clearTimeout(alarm)
      if(!r.webSocket)return fail(r.status===402?'OpenRouter benötigt mehr verfügbares Guthaben.':'Echtzeit nicht verfügbar. Prüfe deinen OpenRouter-Zugang.')
      const up=r.webSocket
      if(server.readyState!==1||expires<=Date.now()){up.accept();up.close(1000);return fail('Sitzung beendet.')}
      const timeout=setTimeout(()=>{fail('Die Stunde ist abgelaufen.');try{up.close(1000)}catch{}},expires-Date.now())
      server.addEventListener('close',()=>clearTimeout(timeout))
      bridge(socketAdapter(server),socketAdapter(up),'',{cards,prepared:m.prepared,study:true,limit:Math.min(LIMIT_MS,expires-Date.now())})
      up.accept()
    }catch{clearTimeout(alarm);fail('Echtzeitverbindung fehlgeschlagen. Prüfe die Verbindung zu OpenRouter.')}
  })
  server.addEventListener('close',()=>clearTimeout(alarm))
  return new Response(null,{status:101,webSocket:client})
}
async function api(path,payload,key){
  const r=await fetch('https://openrouter.ai/api/v1/'+path,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},redirect:'error',body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)})
  if(!r.ok)throw Error('Provider unavailable')
  return r.json()
}
async function turn(m,key){
  const cards=priorFor(m)
  check(m.paidTrial===true && Array.isArray(m.history) && m.history.length<=25 && JSON.stringify(m.history).length<24000)
  const messages=[{role:'system',content:studyPolicy()}]
  for(const entry of m.history){
    check(['user','coach'].includes(entry.role)&&typeof entry.text==='string')
    messages.push({role:entry.role==='coach'?'assistant':'user',content:entry.text})
  }
  let text=m.text?.trim()
  if(m.audio){
    check(['m4a','webm','ogg','wav'].includes(m.format)&&typeof m.audio==='string'&&m.audio.length<4300000)
    const result=await api('audio/transcriptions',{model:'openai/gpt-4o-mini-transcribe',input_audio:{data:m.audio,format:m.format}},key)
    text=result.text?.trim()
  }
  check(text&&text.length<=5000)
  const intent=command(text)
  if(['end','quiet'].includes(intent))return json({intent})
  if(intent==='support')return json({text,reply:'Bitte hol dir jetzt Unterstützung bei einer vertrauten Person oder einer Fachkraft. Bei unmittelbarer Gefahr ruf den örtlichen Notruf.',reads:[]})
  messages.push({role:'user',content:text})
  const reads=[]
  for(let i=0;i<3;i++){
    const use=cards.length && i<2 && !/^korrektur/i.test(text)
    const result=await api('chat/completions',{model:CURATOR,provider:{only:['openai'],allow_fallbacks:false},max_tokens:175,messages,...(use?{tools:toolsForVoice.map(({type,...fn})=>({type,function:fn})),parallel_tool_calls:false}:{})},key)
    const msg=result.choices?.[0]?.message
    if(!msg?.tool_calls?.length){
      check(typeof msg?.content==='string'&&msg.content.trim())
      return json({text,reply:msg.content,reads})
    }
    check(use&&msg.tool_calls.length===1)
    const call=msg.tool_calls[0],name=call.function.name,args=JSON.parse(call.function.arguments)
    check(toolsForVoice.some(t=>t.name===name))
    const found=lookup(cards,name,args)
    reads.push({name,kind:args.kind||null,ids:found.cards.map(c=>c.id)})
    messages.push({role:'assistant',content:null,tool_calls:msg.tool_calls},{role:'tool',tool_call_id:call.id,content:JSON.stringify(found)})
  }
  throw Error('No response')
}
export default {
  async fetch(req,env){
    try{
      const url=new URL(req.url),path=url.pathname
      if(path!=='/voice'&&!path.startsWith('/api/')){
        const name=path==='/'?'/index.html':path.includes('.')?path:path+'.html'
        if(!Object.hasOwn(assets,name))return new Response('Not found',{status:404})
        const type=name.endsWith('.html')?'text/html':name.endsWith('.js')?'text/javascript':'text/css'
        return new Response(assets[name],{headers:{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Permissions-Policy':'microphone=(self), camera=(), geolocation=()','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'}})
      }
      const user=req.headers.get('oai-authenticated-user-id')
      if(path==='/api/device' && req.method==='POST' && !user && !req.headers.has('origin') && req.headers.get('x-xenoxy')==='device'){
        const data=await req.text()
        check(data.length<470000)
        return await device(env,JSON.parse(data))
      }
      if(!user||req.headers.get('origin')!==url.origin)return json({error:'private'},403)
      if(path==='/voice'&&req.headers.get('Upgrade')?.toLowerCase()==='websocket')return connect(user,env)
      check(req.method==='POST'&&req.headers.get('X-Study')==='1'&&req.headers.get('content-type')==='application/json')
      const body=await req.text()
      check(body.length<(path==='/api/turn'?4400000:path==='/api/frames'?470000:64000))
      const m=JSON.parse(body)
      if(path==='/api/frames')return exchangeFrames(env.DB,m,'mic')
      if(path==='/api/webrtc'){
        const mac=await available(env.DB)
        check(mac?.direct && m.paidTrial===true && m.shareAudio===true && typeof m.id==='string' && /^[A-Z]$/.test(m.id) && m.sdp?.length<=18000)
        return await forward(env,'webrtc',{id:m.id,sdp:m.sdp},mac)
      }
      if(path==='/api/realtime'){
        const mac=await available(env.DB)
        check(mac&&m.paidTrial===true&&m.shareAudio===true&&m.approveStudy===true&&m.shareCards===(m.study!=='A'))
        const cards=priorFor({id:m.study,cards:m.cards})
        check(/^[0-9a-f-]{36}$/.test(m.room)&&decode(m.channel).length===32)
        return await forward(env,'realtime',{id:m.study,cards,prepared:m.prepared,room:m.room,channel:m.channel},mac)
      }
      if(path==='/api/exchange')return await exchange(m,user,env)
      if(path==='/api/online'){
        const mac=await available(env.DB)
        const reviewer=env.XENOXY_REVIEW_LINK?await available(env.DB,true):mac
        return json({reviewReady:!!reviewer,continuous:!!mac?.continuous,direct:mac?.direct===true,ms:mac?Math.max(0,mac.until-Date.now()):0})
      }
      if(path==='/api/inquiry'){
        const {ticket,...request}=m
        check(ticket==='device')
        if(request.automatic===true){
          // Automatic review admits literal speech only. Never pass an inferred
          // summary as a user-confirmed statement to the paired reasoning job.
          check(request.consent===true&&request.afterReview===undefined)
          check(inquiryInput(request.id,request.items,request.previous)&&request.items.every(c=>c.text===c.quote))
          delete request.automatic
          request.afterReview=true
        }
        authorizedInquiry(request)
        const mac=await available(env.DB,!!env.XENOXY_REVIEW_LINK)
        if(!mac?.direct)return json({error:'offline'},503)
        return await forward(env,'inquiry',request,mac)
      }
      if(m.ticket==='device' && ['/api/turn','/api/notes'].includes(path)){
        check(body.length<1320000)
        const mac=await available(env.DB,!!env.XENOXY_REVIEW_LINK&&path==='/api/notes')
        if(!mac)return json({error:'offline'},503)
        const {ticket,...request}=m
        return await forward(env,path.slice(5),request,mac)
      }
      let session
      try{session=await openTicket(m.ticket,user,env)}catch{return json({error:'expired'},401)}
      if(path==='/api/turn')return await turn(m,session.key)
      if(path==='/api/notes'){
        const prior=priorFor(m)
        check(m.afterCall===true&&m.words.length>0&&m.words.length<100&&m.replies.length<=12)
        return json(await curate({id:m.id,words:m.words,replies:m.replies,prior},session.key))
      }
      return json({},404)
    }catch{return json({error:'unavailable'},400)}
  }
}
