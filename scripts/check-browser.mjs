// Optional loopback check. No real microphone, external API, or signed-in profile.
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import http from 'node:http'
const chrome=process.env.CHROME_BIN
if(!chrome)throw Error('Set CHROME_BIN to your Chrome or Chromium executable.')
const profile=mkdtempSync(join(tmpdir(),'voice-test-'))
process.on('exit',()=>{try{rmSync(profile,{recursive:true,force:true})}catch{}})
import {spawn} from 'node:child_process'
import {readFileSync as read} from 'node:fs'
const assets=JSON.parse(read('dist/server/index.js','utf8').split(';\n')[0].slice('const assets='.length))
const test=`
const report=result=>fetch('/report',{method:'POST',body:JSON.stringify(result)})
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
window.addEventListener('error',e=>report({error:e.message}))
window.addEventListener('unhandledrejection',e=>report({error:e.reason.message}))
const wait=async check=>{for(let i=0;i<240;i++){if(check())return;await sleep(50)}throw Error('timeout '+check+' '+document.getElementById('error').textContent)}
let peer,dc,inbound=0,outbound=0
const orig=window.fetch
window.fetch=async (url,options)=>{
 if(url!='/api/webrtc')return orig(url,options)
 const offer=JSON.parse(options.body)
 peer=new RTCPeerConnection({iceServers:[]})
 peer.ondatachannel=e=>{
  dc=e.channel
  const send=(type,arg={})=>dc.send(JSON.stringify({type,...arg}))
  dc.onmessage=e=>{
   const msg=JSON.parse(e.data)
   if(msg.type==='session.update')send('session.updated',{session:msg.session})
   if(msg.type==='response.create'){
    send('response.created',{response:{id:'r1'}})
    send('output_audio_buffer.started')
    send('response.output_audio_transcript.delta',{response_id:'r1',delta:'Fiktive Frage?'})
   }
  }
  const go=()=>send('session.created',{session:{model:'gpt-realtime-2.1-mini'}})
  if(dc.readyState==='open')go();else dc.onopen=go
 }
 const audio=new AudioContext(),osc=audio.createOscillator(),stream=audio.createMediaStreamDestination()
 osc.connect(stream);osc.start();await audio.resume()
 peer.addTrack(stream.stream.getAudioTracks()[0],stream.stream)
 await peer.setRemoteDescription({type:'offer',sdp:offer.sdp})
 await peer.setLocalDescription(await peer.createAnswer())
 await wait(()=>peer.iceGatheringState==='complete')
 return Response.json({sdp:peer.localDescription.sdp})
}
await wait(()=>document.getElementById('start'))
document.getElementById('start').click()
await wait(()=>document.getElementById('spoken')?.textContent==='Fiktive Frage?')
await sleep(1800)
for(const v of (await peer.getStats()).values()){
 if(v.type==='inbound-rtp')inbound=v.packetsReceived
 if(v.type==='outbound-rtp')outbound=v.packetsSent
}
const playing=document.querySelector('audio')?.currentTime
document.getElementById('pause').click()
const paused=document.getElementById('mic').textContent
document.getElementById('pause').click()
await wait(()=>document.getElementById('mic').textContent.includes('an'))
document.getElementById('stop').click()
await report({inbound,outbound,playing,paused,stopped:!document.querySelector('audio'),clean:!!document.getElementById('start')})
`
let proc,timer
const server=http.createServer(async(req,res)=>{
 let body=''; for await (const chunk of req)body+=chunk
 if(req.url==='/report'){
   const result=JSON.parse(body)
   res.end('ok');console.log(body.slice(0,350))
   finish(result.inbound>0&&result.outbound>0&&result.playing>0&&result.paused==='Mikrofon aus'&&result.clean&&result.stopped?0:1);return
 }
 const data=req.url==='/a'?assets['/a.html'].replace('</body>','<script type="module" src="/test.js"></script></body>'):req.url==='/test.js'?test:req.url==='/api/online'?JSON.stringify({direct:true,continuous:true,ms:3600000}):assets[req.url]
 res.writeHead(data?200:404,{'Content-Type':req.url==='/a'?'text/html; charset=utf-8':req.url.endsWith('js')?'text/javascript':req.url.endsWith('css')?'text/css':'application/json'});res.end(data)
})
function finish(code){clearTimeout(timer);proc?.kill();server.close();server.closeAllConnections();process.exitCode=code}
server.listen(0,'127.0.0.1',()=>{
 proc=spawn(chrome,['--headless=new','--disable-background-networking','--no-first-run','--disable-sync','--no-default-browser-check','--mute-audio','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--user-data-dir='+profile, 'http://127.0.0.1:'+server.address().port+'/a'],{stdio:'ignore'})
 proc.on("error",()=>finish(1))
 timer=setTimeout(()=>{console.log('no browser result');finish(1)},30000)
})
