import {callTiming} from './timing.js'
import {RTCTrial} from './rtc.js'
import {VoiceTrial} from './live.js'
import {animateOrb} from './orb.js'
import {sessionFor,logEvents} from './protocol.js'
import {continuity,memoryKey,timingKey} from './continuity.js'

const $=id=>document.getElementById(id)
const on=(id,fn)=>$(id).onclick=fn
let trial=null, online=null, busy=false, refresh, pendingWarning=''
function page(html){
  $('stage').innerHTML=html
  $('stage').focus({preventScroll:true})
  animateOrb($('orb'),()=>trial?.level||0)
}
async function rpc(path,data,signal){
  const res=await fetch('/api/'+path,{method:'POST',redirect:'error',headers:{
    'Content-Type':'application/json','X-Study':'1'
  },body:JSON.stringify({...data,ticket:'device'}),signal})
  if(!res.ok)throw Error('offline')
  return res.json()
}
// Only the bounded record and its revision log survive closing the tab.
// Keep the full timed transcript separate, in session storage.
const storage={
  getItem:key=>key===memoryKey?(localStorage.getItem(key)??sessionStorage.getItem(key)):sessionStorage.getItem(key),
  setItem:(key,value)=>{
    if(key===memoryKey){
      localStorage.setItem(key,value)
      sessionStorage.removeItem(key)
    }else sessionStorage.setItem(key,value)
  },
  removeItem:key=>{
    if(key===memoryKey)localStorage.removeItem(key)
    sessionStorage.removeItem(key)
  }
}
function warn(text){
  if($('network'))$('network').textContent=text
  else pendingWarning=text
}
const memory=continuity({store:storage,request:rpc,warn,
  legacyKey:new URL(location.href).searchParams.get('mira')==='1'?'xenoxy.mira.v1':'xenoxy.call.v4'})
window.addEventListener('storage',e=>{
  if(e.storageArea!==localStorage||e.key!==memoryKey&&e.key!==null)return
  sessionStorage.removeItem(memoryKey)
  memory.reload()
  if(!e.newValue){
    sessionStorage.removeItem(timingKey)
    if(trial){trial.finish=()=>{trial=null;busy=false;home()};trial.stop()}
  }
})

const symbols={
  mic:'<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5 10v1.5a7 7 0 0 0 14 0V10m-7 9v3"/>',
  off:'<path d="M3 3l18 18M9 5a3 3 0 0 1 6 0v5M9 9v2a3 3 0 0 0 4 3M5 10v1.5a7 7 0 0 0 11.6 5.2M19 10v1.5a7 7 0 0 1-.4 2.3M12 19v3"/>',
  close:'<path d="M5 5l14 14M19 5L5 19"/>',
  cc:'<rect x="2" y="4.5" width="20" height="15" rx="4"/><path d="M10 10a2.5 2.5 0 1 0 0 4m7-4a2.5 2.5 0 1 0 0 4"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8v.1"/>',
  voice:'<path d="M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4" stroke-width="2.5"/>'
}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+symbols[k]+'</svg>'
const circle=(id,symbol,label)=>'<button class="icon" id="'+id+'" aria-label="'+label+'" title="'+label+'">'+icon(symbol)+'</button>'
const orb='<div class="globe" id="globe"><canvas id="orb" aria-hidden="true"></canvas></div>'

function home(message=''){
  page('<section class="room home"><div class="top"><div class="wordmark">Xenoxy</div>'+
    circle('info','info','Datenschutz und Kosten')+'</div>'+
    '<div class="center">'+orb+'<h1>Mira</h1></div>'+
    '<div class="under"><button id="start" type="button" disabled>'+icon('voice')+'<span>Mit Mira sprechen</span></button>'+
    '<p role="status" id="network"></p>'+
    '<p class="small">OpenAI verarbeitet Sprache, Aussagen und vorläufige Hypothesen. Erinnerungen und Hypothesen bleiben auf diesem Gerät. Es fallen API-Kosten an.</p></div></section>'+
    '<dialog id="about" aria-labelledby="aboutTitle">'+circle('dismiss','close','Schließen')+
    '<h2 id="aboutTitle">Datenschutz und Kosten</h2>'+
    '<p>Mira ist eine KI. Tippe auf die Kugel, wenn sie nur zuhören soll. Das Mikrofonsymbol schaltet dich stumm. Mit × legst du auf.</p>'+
    '<p>OpenAI verarbeitet deine Stimme, das Transkript und frühere Aussagen. Nach dem Auflegen bereitet die KI eine mögliche Folgefrage vor. Falls Mira sich irrt, korrigiere sie im Gespräch.</p>'+
    '<p>Xenoxy speichert kein Audio. Das letzte WebRTC-Transkript mit geschätzten Wortzeiten und Pausen bleibt in diesem Tab. Die Zeitangaben werden nicht an die KI weitergegeben.</p>'+
    '<p>Dieser Browser speichert bis zu zehn aktuelle Aussagen, eine Frage und den Verlauf der Hypothesen mit Belegen bis zum Löschen. OpenAI prüft aktive Vermutungen nach Gesprächen. Mira kann sie abrufen. Auf einem gemeinsam genutzten Gerät können andere Personen im selben Browserprofil darauf zugreifen. OpenAI kann Daten protokollieren.</p>'+
    '<p>Der Anruf endet bei geschätzten 0,25 USD oder nach zwei Minuten Stille. Die Nachbereitung wird separat nach Textmenge abgerechnet. Tatsächliche Kosten können abweichen.</p>'+
    '<button id="erase" class="erase">Transkript und Erinnerungen löschen</button></dialog>')
  $('network').textContent=message||pendingWarning
  pendingWarning=''
  on('info',()=>$('about').showModal())
  on('dismiss',()=>$('about').close())
  on('erase',()=>{
    if(!confirm('Erinnerungen, Hypothesenverlauf und das letzte Transkript in diesem Browser löschen?'))return
    memory.erase()
    $('about').close()
    warn('Erinnerungen und Hypothesen gelöscht.')
  })
  on('start',begin)
  updateButton()
}
function updateButton(){
  if(!$('start'))return
  $('start').disabled=busy||online===null
  $('start').querySelector('span').textContent=online===false?'Erneut verbinden':online===null?'Verbinden …':'Mit Mira sprechen'
}
async function connect(){
  if(refresh)return refresh
  refresh=(async()=>{
    online=null;updateButton()
    try{
      const data=await rpc('online',{},AbortSignal.timeout(7000))
      online=!!(data.ms>0&&data.direct)
      if(online&&data.reviewReady===false)warn('Mira ist erreichbar. Die Nachbereitung ist gerade offline.')
    }catch{online=false}
    refresh=null
    if(!online)warn('Mira ist gerade nicht erreichbar. Prüfe, ob der Mac online ist.')
    else if($('network')?.textContent.includes('Mac online'))warn('')
    updateButton()
  })()
  return refresh
}
function begin(){
  if(busy||trial||document.hidden)return
  if(!online)return connect()
  busy=true
  const mode=window.RTCPeerConnection?'webrtc':'socket'
  const session=sessionFor(memory.context().cards.length?'C':'A')
  call(session.id,mode,session,logEvents(session))
}
function finish(session,observe,reason){
  if(!busy)return
  busy=false;trial=null
  observe({type:'end',reason})
  const normal=['Gespräch beendet.','Session ended.','Voice session ended.','Reflection complete.','Trial complete.','Trial time reached.']
  const message=normal.includes(reason)?'':reason==='Idle timeout.'?'Nach zwei Minuten Stille wurde das Mikrofon ausgeschaltet.':
    /threshold|trial limit/i.test(reason)?'Die Kostengrenze für diesen Anruf ist erreicht.':
    /cannot provide crisis care/i.test(reason)?'Mira kann keine Krisenhilfe leisten. Bitte wende dich an eine vertraute Person und bei akuter Gefahr an den örtlichen Notruf.':
    /too many|zu viele|budget|Guthaben/i.test(reason)?reason:'Die Verbindung wurde unterbrochen. Versuche es bitte erneut.'
  home(message)
  if(session.words.length)void memory.finish(session)
}
function call(id,mode,session,observe) {
  page('<section class="room"><div class="top"><div class="wordmark">Mira</div>'+
    circle('cc','cc','Untertitel')+'</div><div class="center">'+orb+
    '<div id="status" role="status"></div><div class="captions" id="captions" hidden><p id="spoken"></p><p id="heard"></p></div></div>'+
    '<div class="under"><div class="controls">'+circle('pause','mic','Mikrofon ausschalten')+
    circle('stop','close','Gespräch beenden')+'</div><span id="mic"></span></div></section>')
  const globe=$('globe')
  globe.setAttribute('role','button')
  globe.tabIndex=0
  on('globe',()=>{
    if(trial?.state.ready&&!trial.state.paused)trial.listen(!trial.state.quiet)
  })
  globe.onkeydown=e=>{
    if(e.key===' '||e.key==='Enter'){e.preventDefault();globe.click()}
  }
  $('cc').setAttribute('aria-pressed','false')
  on('cc',()=>{
    $('captions').hidden=!$('captions').hidden
    $('cc').setAttribute('aria-pressed',String(!$('captions').hidden))
  })
  const translations={
    'Requesting microphone access':['Mikrofonfreigabe …','setup'],
    'Connecting via OpenRouter':['Verbinden …','setup'],
    Listening:['Ich höre zu','listening'],
    'Missed reply':['Die Antwort ist ausgeblieben. Sag „Frag weiter“ oder sprich einfach weiter.','listening'],
    Quiet:['Ich höre zu. Sag „Was denkst du?“, wenn du bereit bist.','listening'],
    Thinking:['Einen Moment …','thinking'],
    'Listening to you':['Ich höre zu','hearing'],
    'Checking your words':['Einen Moment …','thinking'],
    'Xenoxy speaking':['Mira spricht','talking'],
    'Paused · Mic off':['Pausiert','paused']
  }
  const render=s=>{
    $('mic').classList.toggle('on',s.mic&&s.ready)
    $('mic').textContent=s.mic&&s.ready?'Mikrofon an':s.ready?'Mikrofon aus':'Verbinden …'
    globe.setAttribute('aria-pressed',String(!!s.quiet))
    globe.setAttribute('aria-disabled',String(!s.ready||s.paused))
    globe.setAttribute('aria-label',s.quiet?'Antworten einschalten':'Nur zuhören')
    const [label,state]=s.quiet&&!s.paused
      ? ['Ich höre nur zu. '+ 'Tippe für Antworten auf die Kugel.','hearing']
      : translations[s.status]||[s.status,'setup']
    if($('status').textContent!==label)$('status').textContent=label
    $('globe').dataset.state=state
    $('spoken').textContent=s.paused?'':s.caption
    $('heard').textContent=s.paused?'':s.words.at(-1)||''
    $('pause').disabled=!s.ready
    if($('pause').getAttribute('aria-pressed')!==String(s.paused)){
      $('pause').innerHTML=icon(s.paused?'off':'mic')
      $('pause').setAttribute('aria-pressed',String(s.paused))
      $('pause').setAttribute('aria-label',$('pause').title=s.paused?'Mikrofon einschalten':'Mikrofon ausschalten')
    }
  }
  const Trial=mode==='webrtc'?RTCTrial:VoiceTrial
  trial = new Trial({
    render,
    timing:mode==='webrtc'?callTiming():null,
    finish:(reason,timeline)=>{
      if(timeline?.turns.length)memory.saveTiming(timeline)
      finish(session,observe,reason)
    },
    observe:e=>{
      if(e.type==='lookup'&&e.name==='next_question')memory.consume()
      observe(e)
    },
  })
  on('pause', () => (trial.state.paused ? trial.resume() : trial.pause()))
  on('stop', () => trial.stop())

  const context=memory.context()
  trial.start('',{ticket:'device',cards:context.cards,context:memory.context,study:id,approveStudy:true,shareCards:id!=='A'})
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)trial?.pause()
  else if(!trial&&!online)connect()
})
window.addEventListener('pagehide',()=>trial?.stop())
window.addEventListener('pageshow',e=>{if(e.persisted&&!trial)connect()})
window.addEventListener('online',()=>{if(!trial)connect()})
home()
connect()
