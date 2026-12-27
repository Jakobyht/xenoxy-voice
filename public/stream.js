// One serialized exchange per peer. Retransmit a failed request with the same
// sequence number and ciphertext. Never retransmit a provider call.
const text=new TextEncoder()
const unbase=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0))
function base(buffer){
  const a=new Uint8Array(buffer)
  let s=''
  for(let i=0;i<a.length;i+=16000)s+=String.fromCharCode(...a.subarray(i,i+16000))
  return btoa(s)
}
export async function makeStream({room,channel,side,exchange,receive,failed}){
  const key=await crypto.subtle.importKey('raw',unbase(channel),'AES-GCM',false,['encrypt','decrypt'])
  const aad=(dir,n)=>text.encode(room+':'+dir+':'+n)
  const peer=side==='mic'?'voice':'mic'
  let out=[],size=0,seq=1,ack=0,closing=false,stopped=false,started=false
  let last=performance.now(),sent=0
  async function run(){
    if(started)return
    started=true
    try{
      while(!stopped){
        const then=performance.now()
        if(then-last>7500)throw Error('Connection interrupted')
        if(!out.length&&then-sent>900&&!closing)out.push(null)
        const items=out
        out=[];size=0
        let body=''
        if(items.length){
          const iv=crypto.getRandomValues(new Uint8Array(12))
          body=base(iv)+'.'+base(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(side,seq)},key,text.encode(JSON.stringify(items))))
          sent=then
        }
        let response
        const batch={room,seq,ack,body}
        try{response=await exchange(batch)}catch{response=await exchange(batch)}
        if(body)seq++
        for(const [n,payload] of response.frames){
          if(n<=ack)continue
          if(n!==ack+1)throw Error('Discontinuity')
          const [iv,cipher]=payload.split('.')
          const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:unbase(iv),additionalData:aad(peer,n)},key,unbase(cipher))
          ack=n;last=performance.now()
          for(const data of JSON.parse(new TextDecoder().decode(bytes))){
            if(!closing&&data!==null)receive(data)
          }
        }
        if(closing&&!out.length)break
        const delay=110-(performance.now()-then)
        if(delay>0)await new Promise(r=>setTimeout(r,delay))
      }
    }catch{if(!closing)failed()}
    finally{stopped=true}
  }
  return {run,send(data){
    if(closing||stopped)return
    size+=typeof data==='string'?data.length:data.pcm?.length||0
    if(size>310000){stopped=true;failed();return}
    out.push(data)
  },close(){closing=true},get bufferedAmount(){return size}}
}
export class PhoneStream{
  readyState=0
  constructor(){
    queueMicrotask(()=>{if(!this.readyState){this.readyState=1;this.onopen?.()}})
  }
  get bufferedAmount(){return this.pipe?.bufferedAmount||0}
  async request(path,body,ms){
    const res=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Study':'1'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(ms)})
    if(!res.ok)throw Error('Connection failed')
    return res.json()
  }
  async begin(options){
    const channel=base(crypto.getRandomValues(new Uint8Array(32))),room=crypto.randomUUID()
    this.pipe=await makeStream({channel,room,side:'mic',exchange:b=>this.request('frames',b,3300),
      receive:data=>this.onmessage?.({data}),failed:()=>this.onerror?.()})
    if(this.readyState!==1)return
    const response=await this.request('realtime',{...options,room,channel},16000)
    if(!response.ready)throw Error('Not ready')
    if(this.readyState===1)this.pipe.send(JSON.stringify({type:'connected'}))
    this.pipe.run()
  }
  send(data){
    if(this.readyState!==1)return
    if(!this.pipe){
      const m=JSON.parse(data)
      if(m.type==='approve')this.begin(m).catch(()=>this.onerror?.())
      return
    }
    this.pipe.send(typeof data==='string'?data:{pcm:base(data)})
  }
  close(){
    this.readyState=3
    this.pipe?.close()
  }
}
