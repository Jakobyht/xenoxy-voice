import {bridge} from './controller.js'

// Data channel events and the fallback socket use the same turn controller.
// Only the two WebRTC audio tracks carry sound.
function port(send,close){
  const events=new Map()
  return {readyState:1,send,close(){this.readyState=3;close()},
    on(name,callback){events.set(name,callback)},
    emit(name,...args){events.get(name)?.(...args)}}
}
export class RTCTrial {
  constructor({render,finish,observe,timing}){
    Object.assign(this,{render,finish,observe,timing,epoch:0})
    this.state={status:'Requesting microphone access',mic:false,paused:false,caption:'',words:[],remaining:120,turn:0}
    render(this.state)
  }
  update(patch){
    if(!this.stopped)this.render(Object.assign(this.state,patch))
  }
  async mic(){
    const token=++this.epoch
    const stream=await navigator.mediaDevices.getUserMedia({video:false,audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1}})
    if(this.stopped||document.hidden||token!==this.epoch){stream.getTracks().forEach(t=>t.stop());return false}
    this.track=stream.getAudioTracks()[0]
    this.track.enabled=false
    this.timing?.tap('user',stream)
    this.track.onended=()=>this.stop('Mikrofon getrennt.')
    return stream
  }
  async start(_,options){
    try{
      this.abort=new AbortController()
      this.timer=setTimeout(()=>this.stop('Verbindungsaufbau zu langsam. Bitte versuche es noch einmal.'),49000)
      const stream=await this.mic()
      if(!stream)return this.stop('Verbindung abgebrochen.')
      const pc=this.pc=new RTCPeerConnection()
      const player=this.player=document.createElement('audio')
      player.autoplay=true;player.setAttribute('playsinline','')
      document.body.appendChild(player)
      pc.ontrack=event=>{
        if(this.stopped)return
        player.srcObject=event.streams[0]||new MediaStream([event.track])
        this.timing?.tap('coach',player.srcObject)
        player.play().catch(()=>this.stop('Audio blockiert. Bitte in Safari oder Chrome öffnen.'))
      }
      pc.onconnectionstatechange=()=>{
        if(pc.connectionState==='disconnected')this.timing?.boundary()
        if(['closed','failed'].includes(pc.connectionState))this.stop('Sprachverbindung beendet.')
      }
      this.sender=pc.addTrack(this.track,stream)
      const dc=this.dc=pc.createDataChannel('oai-events')
      dc.onmessage=event=>{
        this.timing?.receive(event.data)
        this.up?.emit('message',event.data,false)
      }
      dc.onclose=dc.onerror=()=>this.stop('Sprachverbindung unterbrochen.')
      dc.onopen=()=>{
        if(this.stopped)return
        this.up=port(data=>{if(dc.readyState==='open')dc.send(data)},()=>this.stop())
        this.client=port(data=>this.event(JSON.parse(data)),()=>this.stop())
        const context=options.context?.()||options
        bridge(this.client,this.up,'',{direct:true,rtc:true,study:true,cards:context.cards,prepared:context.prepared,hypotheses:context.hypotheses,returning:context.returning})
      }
      this.update({status:'Verbindung mit OpenAI …',mic:true})
      const offer=await pc.createOffer()
      await pc.setLocalDescription(offer)
      if(this.stopped)return
      const response=await fetch('/api/webrtc',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','X-Study':'1'},signal:this.abort.signal,
        body:JSON.stringify({id:options.study,sdp:offer.sdp,paidTrial:true,shareAudio:true})})
      if(!response.ok){
        const body=await response.json().catch(()=>({}))
        if(body.error==='budget')return this.stop('Das Testbudget ist ausgeschöpft.')
        if(body.error==='rate')return this.stop('Zu viele Anrufe in einer Stunde. Bitte später erneut versuchen.')
        throw Error('Connection failed')
      }
      const {sdp}=await response.json()
      if(!this.stopped)await pc.setRemoteDescription({type:'answer',sdp})
    }catch{this.stop('Die Verbindung ist fehlgeschlagen. Bitte prüfe die Mikrofonfreigabe und versuche es erneut.')}
  }
  event(e){
    if(this.stopped)return
    this.observe(e)
    if(e.type==='end')return this.stop(e.reason)
    if(e.type==='ready'){
      clearTimeout(this.timer)
      this.timing?.ready()
      this.track.enabled=true
      if(this.pc.getStats)this.meter=setInterval(async()=>{
        if(this.measuring||this.stopped||this.state.paused)return
        this.measuring=true
        try{
          const source=this.state.status==='Xenoxy speaking'?'inbound-rtp':'media-source'
          for(const row of (await this.pc.getStats()).values())
            if(row.type===source&&row.kind==='audio')this.level=row.audioLevel||0
        }catch{}finally{this.measuring=false}
      },110)
      return this.update({status:'Listening',ready:true})
    }
    if(e.type==='paused')return this.pause(true)
    if(e.type==='cut'){this.player.muted=true;this.update({caption:''});return}
    if(this.state.paused)return
    if(e.type==='thinking'){this.player.muted=false;this.update({turn:e.turn,caption:'',status:'Thinking'})}
    if(e.type==='audio')this.update({status:'Xenoxy speaking'})
    if(e.type==='caption')this.update({caption:this.state.caption+e.text})
    if(e.type==='hearing')this.update({status:'Listening to you'})
    if(e.type==='processing')this.update({status:'Checking your words'})
    if(e.type==='quietMode')return this.update({quiet:e.enabled})
    if(e.type==='missedReply')this.update({status:'Missed reply'})
    if(e.type==='quiet')this.update({status:'Quiet'})
    if(e.type==='listening')this.update({status:'Listening'})
    if(e.type==='words')this.update({words:[...this.state.words,e.text]})
  }
  send(type){this.client?.emit('message',JSON.stringify({type}),false)}
  listen(enabled){this.client?.emit('message',JSON.stringify({type:'quietMode',enabled}),false)}
  interrupt(){this.send('interrupt')}
  release(){
    this.epoch++
    if(this.track){this.track.onended=null;this.track.stop();this.track=null}
  }
  pause(remote=false){
    if(this.stopped||this.state.paused)return
    if(!this.state.ready)return this.stop()
    this.timing?.pause()
    this.release();this.level=0;this.player.muted=true
    this.update({paused:true,mic:false,caption:'',status:'Paused · Mic off'})
    if(!remote)this.send('pause')
  }
  async resume(){
    if(this.resuming||this.stopped||!this.state.paused)return
    this.resuming=true
    try{
      if(!await this.mic())return
      await this.sender.replaceTrack(this.track)
      if(this.stopped||document.hidden){this.release();return}
      this.track.enabled=true
      this.timing?.resume()
      this.update({paused:false,mic:true,status:'Listening'})
      this.send('resume')
    }catch{this.stop('Mikrofon nicht verfügbar.')}
    finally{this.resuming=false}
  }
  stop(reason='Gespräch beendet.'){
    if(this.stopped)return
    this.stopped=true
    this.release()
    clearTimeout(this.timer);clearInterval(this.timer);clearInterval(this.meter)
    this.abort?.abort()
    this.client?.emit('close')
    if(this.player){this.player.srcObject=null;this.player.remove()}
    this.dc?.close();this.pc?.close()
    let timeline
    try{timeline=this.timing?.finish()}catch{/* A timing failure must not block hangup. */}
    this.finish(reason,timeline)
  }
}
