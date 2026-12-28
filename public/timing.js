// Times in milliseconds since the call became ready. Never time a word
// from the arrival of a text delta. Both generation and ASR can run in bursts.
const valid=t=>Number.isSafeInteger(t)&&t>=0
const thresholdMs=2000
const pieces=text=>[...text.matchAll(/\S+/gu)].map(m=>m[0])
const unknown=words=>words.map(word=>({word,startMs:null,endMs:null}))
const weight=word=>Math.sqrt(Math.max(1,word.replace(/[^\p{L}\p{N}]/gu,'').length))

// Estimate boundaries in *active* speech. Prefer a nearby energy minimum
// or a break between voiced runs. Quiet time is never distributed as speech.
export function align(text,start,end,levels=[]){
  const words=pieces(text)
  if(!words.length||!valid(start)||!valid(end)||end-start<words.length)
    return {method:'unknown',words:unknown(words)}
  const frames=levels.filter(([t])=>t>start&&t<=end)
  const peak=frames.reduce((p,[,x])=>Math.max(p,x),0)
  const floor=Math.max(0.002,peak*0.045)
  const active=frames.filter(([,x])=>x>=floor)
  const usable=active.length>=words.length*2&&frames.length*20>=(end-start)*0.82&&
    frames[0][0]-start<=100&&end-frames.at(-1)[0]<=100&&
    frames.every(([t],i)=>!i||t-frames[i-1][0]<=65)
  const sizes=words.map(weight),total=sizes.reduce((a,b)=>a+b,0)
  let sum=0,left=0
  const n=usable?active.length:end-start
  const spans=words.map((word,i)=>{
    const target=(sum+=sizes[i])*n/total
    const cap=n-(words.length-i-1)
    let cut=Math.min(cap,Math.max(left+1,Math.round(target)))
    if(usable&&i<words.length-1){
      let best=Infinity
      const range=Math.min(11,Math.max(3,Math.round(n/words.length*0.65)))
      for(let j=Math.max(left+1,cut-range);j<=Math.min(cap,Math.round(target)+range);j++){
        const [t,x]=active[j-1],[u,y]=active[j]
        const loss=Math.abs(target-j)/range+Math.min(x,y)/peak*0.45-Math.min(1,(u-t-20)/100)
        if(loss<best){best=loss;cut=j}
      }
    }
    const startMs=usable?Math.max(start,active[left][0]-20,left?active[left-1][0]:0):start+left
    const endMs=usable?active[cut-1][0]:start+cut
    left=cut
    return {word,startMs,endMs}
  })
  const quiet=[]
  if(usable)for(let i=1;i<active.length;i++){
    const startMs=active[i-1][0],endMs=active[i][0]-20
    if(endMs-startMs>=thresholdMs)quiet.push({startMs,endMs,durationMs:endMs-startMs})
  }
  return {method:usable?'energy-estimate':'duration-estimate',words:spans,quiet}
}

export function speechTimeline(clock=()=>performance.now()){
  let origin=clock(),startedAt=null,epoch=0,playing=null,response='',ended=false
  let prefix=400,tail=460
  const offsets=new Map(),users=new Map(),coaches=new Map(),entries=[],levels={user:[],coach:[]}
  const now=()=>Math.max(0,Math.round(clock()-origin))
  function row(map,id,role){
    if(!id)return null
    if(!map.has(id)){
      const r={role,epoch,text:'',start:null,end:null}
      map.set(id,r);entries.push(r)
    }
    return map.get(id)
  }
  function stopPlayback(cut){
    if(!playing)return
    playing.end=now()
    if(cut)playing.interrupted=true
    playing=null
  }
  // Muting, reconnects and missing data break continuity, even if the
  // next phrase arrives many seconds later.
  function boundary(){
    stopPlayback(true)
    epoch++
  }
  function event(e){
    if(ended)return
    const t=now()
    switch(e.type){
      case 'session.updated':{
        const vad=e.session?.audio?.input?.turn_detection
        if(valid(vad?.prefix_padding_ms))prefix=vad.prefix_padding_ms
        if(valid(vad?.silence_duration_ms))tail=vad.silence_duration_ms
        break
      }
      case 'input_audio_buffer.speech_started':
      case 'input_audio_buffer.speech_stopped':{
        const start=e.type.endsWith('_started')
        if(start)stopPlayback(true)
        const r=row(users,e.item_id,'user')
        if(!r)return boundary()
        const raw=start?e.audio_start_ms:e.audio_end_ms
        if(!valid(raw))return
        // Prefix is buffered before detection. The stop event includes the VAD tail.
        const position=start?raw+prefix:raw-tail
        offsets.set(epoch,Math.min(offsets.get(epoch)??Infinity,t-(start?position:raw)))
        r[start?'start':'end']=position
        if(r.epoch!==epoch)r.interrupted=true
        break
      }
      case 'conversation.item.input_audio_transcription.completed':{
        const r=row(users,e.item_id,'user')
        if(r&&!r.text)r.text=String(e.transcript??'').trim()
        break
      }
      case 'response.created':response=e.response?.id;break
      case 'response.output_audio_transcript.delta':
      case 'response.output_audio_transcript.done':{
        const r=row(coaches,e.response_id||response,'coach')
        if(r&&!r.final){
          if(e.type.endsWith('.done')&&typeof e.transcript==='string'){
            r.text=e.transcript;r.final=true
          }else if(typeof e.delta==='string')r.text+=e.delta
        }
        break
      }
      case 'output_audio_buffer.started':{
        stopPlayback(true)
        playing=row(coaches,e.response_id||response,'coach')
        if(playing)playing.start=t
        break
      }
      case 'output_audio_buffer.stopped':
      case 'output_audio_buffer.cleared':
        if(!e.response_id||playing===coaches.get(e.response_id))stopPlayback(e.type.endsWith('cleared'))
        break
      case 'response.done':
        if(e.response?.status==='cancelled'){
          const r=coaches.get(e.response.id)
          if(r)r.interrupted=true
        }
        break
      case 'conversation.item.input_audio_transcription.failed':boundary();break
    }
  }
  function finish(){
    stopPlayback(true)
    ended=true
    const turns=[],gaps=[]
    let previous=null
    for(const r of entries){
      if(!r.text.trim()){previous=null;continue}
      const user=r.role==='user'
      const shift=user?offsets.get(r.epoch):0
      const complete=!r.interrupted&&valid(r.start)&&valid(r.end)&&r.end>r.start&&Number.isFinite(shift)
      const start=complete?Math.max(0,r.start+shift):null,end=complete?r.end+shift:null
      const {quiet,...timing}=align(r.text,start,end,levels[r.role])
      const turn={role:r.role,text:r.text,interrupted:!!r.interrupted,...timing}
      turns.push(turn)
      const from=timing.words[0]?.startMs,to=timing.words.at(-1)?.endMs
      // Only gaps ending in user speech. Never count generation latency.
      if(user&&valid(from)&&previous?.epoch===r.epoch&&from-previous.end>=thresholdMs){
        gaps.push({before:turns.length-1,kind:previous.role==='user'?'between-user-turns':'after-mira',
          startMs:previous.end,endMs:from,durationMs:from-previous.end})
      }
      if(user)for(const gap of quiet||[]){
        gaps.push({turn:turns.length-1,kind:'within-user-turn',...gap})
      }
      previous=valid(to)?{end:to,role:r.role,epoch:r.epoch}:null
    }
    levels.user.length=levels.coach.length=entries.length=0
    users.clear();coaches.clear()
    return {version:1,startedAt,clock:'call-ready-ms',estimated:true,thresholdMs,turns,gaps}
  }
  return {event,finish,boundary,ready(){origin=clock();startedAt=new Date().toISOString()},level(role,time,rms){
    const samples=levels[role],t=Math.round(time-origin)
    if(!ended&&valid(t)&&Number.isFinite(rms)&&(!samples.length||t>samples.at(-1)[0]))samples.push([t,rms])
  }}
}

// Passive taps use the browser audio clock. The conversation remains usable
// on devices without AudioWorklet. No track is captured a second time.
export function callTiming(){
  const timeline=speechTimeline(),nodes=new Map()
  let ctx,loaded,closed=false,running=false
  try{
    ctx=new AudioContext({latencyHint:'interactive'})
    loaded=Promise.all([ctx.resume(),ctx.audioWorklet.addModule('/levels.js')]).then(()=>true).catch(()=>false)
    ctx.onstatechange=()=>{if(running&&ctx.state!=='running')timeline.boundary()}
  }catch{loaded=Promise.resolve(false)}
  function detach(role){
    const pair=nodes.get(role)
    if(pair){
      pair.source.disconnect();pair.node.disconnect()
      pair.node.port.close();nodes.delete(role)
    }
  }
  async function tap(role,stream){
    try{
      if(!await loaded||closed||!stream.getAudioTracks().some(t=>t.readyState==='live'))return
      detach(role)
      const source=ctx.createMediaStreamSource(stream)
      const node=new AudioWorkletNode(ctx,'speech-levels',{numberOfOutputs:0})
      node.port.onmessage=({data:[at,rms]})=>{
        if(running&&!closed)timeline.level(role,performance.now()+(at-ctx.currentTime)*1000,rms)
      }
      source.connect(node)
      nodes.set(role,{source,node})
    }catch{/* Fall back to the timing envelopes. */}
  }
  return {
    tap,
    receive(data){try{timeline.event(JSON.parse(data))}catch{timeline.boundary()}},
    ready(){timeline.ready();running=true},
    pause(){running=false;timeline.boundary();detach('user')},
    resume(){running=true},
    boundary:timeline.boundary,
    finish(){
      closed=true
      for(const role of nodes.keys())detach(role)
      if(ctx)void ctx.close().catch(()=>{})
      return timeline.finish()
    }
  }
}
