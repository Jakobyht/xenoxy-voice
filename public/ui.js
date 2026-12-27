import {inquiryEvidence,inquiryInput,inquiryResult,inquiryLenses,usableInquiryQuestion,preparedFor} from './inquiry.js'
import {preferredName} from './dialogue.js'
import {RTCTrial} from './rtc.js'
import {sessionFor,logEvents,reference as setReference,grade,reviewOnly} from './protocol.js'
import { transcript } from './transcript.js'
import { VoiceTrial } from './live.js'
import {animateOrb} from './orb.js'
const $ = (id) => document.getElementById(id)
const esc = (x) =>
  String(x)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const btn = (id, label, cls = 'primary') =>
  '<button id="' + id + '" class="' + cls + '">' + label + '</button>'
const on = (id, fn) => {
  if ($(id)) $(id).onclick = fn
}
const box = (id, label) =>
  '<label><input id="' + id + '" type="checkbox"> ' + label + '</label>'
const opt = (v, s) => '<option value="' + esc(v) + '">' + esc(s) + '</option>'
const select = (id, title, opts) =>
  '<label>' +
  title +
  '<select id="' +
  id +
  '">' +
  opt('', 'Bitte wählen') +
  opts +
  '</select></label>'
const caption = (s) => '<div class="kicker">' + s + '</div>'
const details = (title, body) =>
  '<details><summary>' + title + '</summary>' + body + '</details>'
const names = {
  name: 'Anrede',
  want: 'Wunsch',
  choice: 'Entscheidung',
  resource: 'Möglichkeit',
  constraint: 'Hürde',
  clarification: 'Klarstellung',
  style: 'Gespräch',
}
const topics={health:'Gesundheit',agency:'Handlungsspielraum',relationships:'Beziehungen',spirituality:'Spiritualität'}
const topicLine=n=>(n.domains||[]).map(d=>topics[d]).filter(Boolean).map(t=>' · '+t).join('')
const learning={uncertain:'Noch offen',new:'Etwas Neues erkannt',known:'Schon gewusst',off:'Frage ging an mir vorbei'}
const trialPrice =
  'Für einen Anruf etwa 0,04 bis 0,20 US-Dollar. Stopp bei geschätzten 0,25 US-Dollar, keine garantierte Obergrenze.'
let state,
  live,
  trial,
  busy = false
function page(html) {
  $('stage').innerHTML = html
  $('stage').focus({ preventScroll: true })
  scrollTo(0, 0)
  document.body.classList.toggle('voice',!!$('orb'))
  if($('orb'))animateOrb($('orb'),()=>trial?.level||0)
}
function error(t){
  const el=$('error')
  el.textContent=t
  if(t&&$('orb')){
    const dismiss=document.createElement('button')
    dismiss.textContent='OK'
    dismiss.onclick=()=>error('')
    el.append(dismiss)
  }
}
// The fresh trial link leaves a previous two-call run intact in this tab.
const fresh=new URL(location.href).searchParams.get('mira')==='1'
const trialUrl=path=>path+(fresh?'?mira=1':'')
const local=fresh?'xenoxy.mira.v1':'xenoxy.call.v4', auth='xenoxy.hour.v1', challenge='xenoxy.pkce'
let access, expiry, processing, emit, pending, stopAt, active=false
live=true
state={mode:'live',sessions:[]}
function previousFor(id){
  const pos=state.sessions.findIndex(x=>x.id===id)
  return pos<0?state.sessions.at(-1):state.sessions[pos-1]
}
const cardsFor=id=>id==='A'?[]:activeCards(previousFor(id))
const save=()=>sessionStorage.setItem(local,JSON.stringify(state))
const valid=()=>access?.ticket&&(access.continuous||Date.now()<access.expires)
function disconnect(){
  sessionStorage.removeItem(auth)
  access=null
  clearTimeout(expiry)
  account()
}
function account(){
  $('badge').textContent=access?.continuous?'OpenAI · Verbunden':valid()?'Bis '+new Date(access.expires).toLocaleTimeString('de',{hour:'2-digit',minute:'2-digit'})+' Uhr':'Sprachversuch'
  $('account').innerHTML=valid()&&access.ticket!=='device'?btn('disconnect','OpenRouter trennen',''):''
  on('disconnect',()=>{disconnect();render()})
}
async function rpc(path,body,signal){
  const res=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Study':'1'},body:JSON.stringify({...body,ticket:access?.ticket}),signal,redirect:'error'})
  if(!res.ok){
    if(res.status===401)disconnect()
    throw Error('Verbindung fehlgeschlagen.')
  }
  return res.json()
}
async function connectAccount(){
  try{
    const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
    const verifier=b64(crypto.getRandomValues(new Uint8Array(32)))
    const digest=b64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)))
    sessionStorage.setItem(challenge,JSON.stringify({verifier,until:Date.now()+900000}))
    const url=new URL('https://openrouter.ai/auth')
    url.search=new URLSearchParams({callback_url:location.origin+trialUrl(location.pathname),code_challenge:digest,code_challenge_method:'S256',limit:'1.00',expiration:'1-hour',key_label:'Xenoxy'})
    location.assign(url)
  }catch{error('Bitte in Safari oder Chrome öffnen und Tabspeicher erlauben.')}
}
function connectPanel(){
  return '<p>Der Mac ist gerade nicht erreichbar.</p>'+btn('recheck','Verbindung erneut prüfen')+details('Alternative mit OpenRouter','<p>Verbinde OpenRouter einmal für beide Gespräche. Prüfe dort die vorgeschlagene Grenze von 1 US-Dollar und die Laufzeit von einer Stunde. Abgerechnet wird nach Nutzung. Die Verbindung allein startet keinen Anruf.</p>'+btn('link','OpenRouter verbinden')+'<p class="hint">Öffne diese Seite in Safari oder Chrome und bleibe für A und B in diesem Tab. Zum Ausprobieren ohne Konto gibt es die <a href="/probe-a">kostenlose Übung</a>.</p>')
}
function disclosure(){
  return details('Kosten und Datenschutz','<p>'+trialPrice+' Die automatische Nachbereitung mit GPT-4.1 mini kostet für kurze Gespräche geschätzt unter 0,01 US-Dollar.</p><p>GPT-Realtime-2.1 mini verarbeitet Mikrofon-Audio und antwortet direkt mit seiner Stimme. GPT-Transcribe liefert Text für die Gesprächssteuerung und deine Notizen. In Folgegesprächen kann das Sprachmodell freigegebene Karten nachschlagen. Nach dem Auflegen prüft das Textmodell das Transkript und in Folgegesprächen die freigegebenen Karten.</p><p>'+analysisConsent+'</p><p>Bei der Verbindung über den Mac werden kleine verschlüsselte Audiopakete bis zum Empfang zwischengespeichert und danach entfernt. Der Schlüssel für den Audiostream bleibt im Arbeitsspeicher. Es wird keine Aufnahme archiviert. Anbieter können Protokolle speichern. Nutze am Anfang erfundene Beispiele. Pro Gespräch sind maximal zwei Minuten vorgesehen. Für den direkten Zugang muss der Mac zur Einrichtung und Nachbereitung erreichbar sein.</p>')
}
function activeCards(s){return s?.current||s?.cards||[]}
function analysisRecords(s){
  const retired=state.sessions.flatMap(p=>p.inquiry?.status==='rejected'?p.inquiry.refs||[]:[])
  return inquiryEvidence(activeCards(s),retired)
}
function preparedOpening(s){
  if(!s||s.phase!=='done')return null
  return preparedFor(s.inquiry,analysisRecords(s))
}
const analysisConsent='GPT-5.4 mini darf nach der Prüfung freigegebene Notizen und Zitate bei OpenAI auswerten. Kein Audio, kein vollständiges Gespräch, keine Namenskarte. Namen können in Zitaten vorkommen. Geschätzt unter 0,02 USD pro Auswertung. Nur eine von dir bestätigte Frage geht an Mira.'
function consentBox(){
  return '<article class="consent">'+box('inquiryConsent','Eine Frage fürs nächste Gespräch vorbereiten')+'<p class="hint">'+analysisConsent+'</p></article>'
}
let inFlight=null
function afterReview(s,enabled){
  state.useInquiry=enabled
  if(s.id!=='A'||s.target)history.replaceState(null,'',trialUrl('/b'))
  // Never reuse a previous proposal after another conversation or a correction.
  for(const old of state.sessions.slice(0,-1)){
    if(old.inquiry&&old.inquiry.status!=='rejected')delete old.inquiry
  }
  save()
  if(enabled)runInquiry(s)
  else render()
}
async function runInquiry(s){
  if(inFlight||s.phase!=='done'||s!==state.sessions.at(-1))return
  const items=analysisRecords(s)
  if(!inquiryInput(s.id,items)){
    s.inquiry={status:'insufficient',local:true}
    save();render();return
  }
  const task={s,abort:new AbortController()}
  inFlight=task
  s.inquiry={status:'pending'}
  save();render()
  try{
    if(!access?.direct||!valid())throw Error('offline')
    const result=await rpc('inquiry',{id:s.id,afterReview:true,consent:true,items},task.abort.signal)
    if(inFlight!==task||s!==state.sessions.at(-1))return
    if(JSON.stringify(analysisRecords(s))!==JSON.stringify(items))throw Error('changed')
    if(!/^gpt-5\.4-mini(?:-\d{4}-\d\d-\d\d)?$/.test(result.model))throw Error('provider')
    const checked=inquiryResult(inquiryInput(s.id,items),result)
    s.inquiry={...checked,model:result.model,usage:result.usage,
      ...(checked.question?{evidence:JSON.stringify(items)}:{})}
  }catch{
    if(inFlight===task)s.inquiry={status:'failed'}
  }finally{
    if(inFlight===task){
      inFlight=null
      if(s===state.sessions.at(-1)){save();render()}
    }
  }
}
function abandonInquiry(){
  const job=inFlight
  inFlight=null
  job?.abort.abort()
}
function inquiryPanel(s){
  const q=s.inquiry
  const title=caption('Nach Gespräch '+s.id+' · Mikrofon aus')
  const skip=btn('skipInquiry','Ohne vorbereitete Frage weiter','')
  if(q.status==='pending'&&inFlight?.s===s){
    page(title+'<h1>Was ist noch offen?</h1><p role="status">GPT-5.4 mini prüft die freigegebenen Aussagen und mögliche Gegenbeispiele …</p><p class="hint">Deine Notizen sind gesichert. Du kannst weitergehen. Ein bereits gestarteter Aufruf kann trotzdem Kosten verursachen.</p>'+skip)
  }else if(['pending','failed'].includes(q.status)){
    page(title+'<h1>Die Frage fehlt noch.</h1><p>Die Auswertung wurde unterbrochen oder war nicht verfügbar. Deine Notizen bleiben erhalten. Es gibt keinen automatischen zweiten Aufruf.</p>'+
      (access?.direct?btn('retryInquiry','Erneut versuchen · kostenpflichtig'):btn('recheck','Mac erneut verbinden'))+skip)
    on('retryInquiry',()=>runInquiry(s))
    on('recheck',()=>location.reload())
  }else if(q.status==='insufficient'){
    page(title+'<h1>Das lassen wir offen.</h1><p>'+(q.local?'Es gibt keine neue, freigegebene Aussage für eine Auswertung. Es wurde kein weiterer Modellaufruf gestartet.':'Das Modell hat aus deinen Notizen keine ausreichend begründete Frage abgeleitet.')+'</p>'+skip)
  }else{
    const evidence=analysisRecords(s).filter(c=>q.refs.includes(c.id))
    page('<section class="inquiry">'+title+'<h1>Womit soll Mira anknüpfen?</h1>'+
      '<label for="nextQuestion">Vorschlag für den Einstieg</label><textarea rows="3" maxlength="155" id="nextQuestion">'+esc(q.question)+'</textarea>'+
      '<p class="hint">Du kannst die Frage ändern. Mira bekommt die Frage und kann wie bisher freigegebene Notizen abrufen. Die Deutungen bleiben hier im Tab.</p>'+
      (q.status==='hypothesis'?'<article>'+caption('Vermutung · '+inquiryLenses[q.lens])+'<p>'+esc(q.hypothesis)+'</p><h3>Eine andere Erklärung</h3><p>'+esc(q.alternative)+'</p><h3>Was dagegen sprechen würde</h3><p>'+esc(q.counterexample)+'</p></article>':
        '<p>Für eine Vermutung gibt es zu wenig Anhaltspunkte. Mira kann offen nachfragen.</p>')+
      details('Belege prüfen · '+evidence.length,evidence.map(c=>'<blockquote>'+esc(c.quote)+'</blockquote><small>'+esc(c.id+' · '+c.date)+'</small>').join(''))+
      '<p class="hint">'+esc(q.model)+' · Das sind mögliche Erklärungen. Du entscheidest, was passt.</p>'+
      btn('acceptQuestion','Frage für Mira freigeben')+skip+btn('rejectIdea','Vermutung und Frage verwerfen','danger')+
      '<p class="hint">Beim Verwerfen werden diese Belege von weiteren Analysen ausgeschlossen. Für normale Rückfragen bleiben sie verfügbar, bis du sie zurückziehst.</p></section>')
    on('acceptQuestion',()=>{
      const question=$('nextQuestion').value.trim()
      if(!usableInquiryQuestion(question))return error('Bitte eine kurze, offene Frage mit einem Fragezeichen eingeben, etwa mit „Was“ oder „Wie“.')
      const approved={...q,status:'accepted',question}
      if(!preparedFor(approved,analysisRecords(s)))return error('Die Belege haben sich geändert. Bitte ohne diese Frage fortfahren.')
      s.inquiry=approved;save();render()
    })
    on('rejectIdea',()=>{s.inquiry={status:'rejected',refs:q.refs};save();render()})
  }
  on('skipInquiry',()=>{abandonInquiry();s.inquiry={status:'skipped'};save();render()})
}
function simpleReview(s){
  const prior=cardsFor(s.id)
  page(caption('Gespräch '+s.id+' · Mikrofon aus')+'<h1>Was darf bleiben?</h1><p>Markiere nur Aussagen, die genau stimmen. Mira kann die gewählten Notizen im nächsten Gespräch abrufen.</p>'+
    log(s)+s.notes.map((n,i)=>'<article>'+caption(n.id+' · '+names[n.kind])+box('keep'+i,esc(n.text))+
      '<blockquote>'+esc(n.quote)+'</blockquote>'+(n.replaces?'<p>Ersetzt '+esc(n.replaces)+' nach dem Zurückziehen.</p>':'')+'</article>').join('')+
    (!s.notes.length?'<p>Keine neuen Notizen vorgeschlagen.</p>':'')+
    (prior.length?'<h2>Was gilt nicht mehr?</h2><p>Markiere hier frühere Notizen, die du zurückziehen möchtest. Bis zu zehn bleiben aktiv.</p>'+prior.map(c=>box('retire'+c.id,esc(c.id+' · '+c.text))).join(''):'')+
    consentBox()+btn('confirmNotes','Auswahl bestätigen'))
  $('inquiryConsent').checked=!!state.useInquiry
  on('confirmNotes',()=>{
    const grades=s.notes.map((_,i)=>({share:$('keep'+i).checked,rating:$('keep'+i).checked?'yes':'skip'}))
    const retire=prior.filter(c=>$('retire'+c.id).checked).map(c=>c.id)
    try{
      reviewOnly(s,grades,prior,retire)
      afterReview(s,$('inquiryConsent').checked)
    }catch{error('Bitte ersetzte Karten zurückziehen. Es können bis zu zehn Notizen und eine Anrede aktiv sein.')}
  })
}

function act(action,form={}){
  if(active)return
  error('')
  try{
    const s=state.sessions.at(-1),a=state.sessions[0]
    if(action==='erase'){
      abandonInquiry();state.useInquiry=false
      state.sessions=[]
      history.replaceState(null,'',trialUrl('/a'))
    }else if(action==='reference'){
      setReference(s,form.points)
      if(s.notes)s.phase='review'
    }else if(action==='grade'){
      grade(s,{...form,target:s.id==='B'?a.target:form.target},a.cards||[])
      return afterReview(s,$('inquiryConsent').checked)
    }
    save();render()
  }catch{error('Bitte prüfe deine Angaben und erlaube den Tabspeicher.')}
}
async function organize(s){
  if(!valid()||processing||s.notes)return
  processing=s
  try{
    const data=await rpc('notes',{afterCall:true,id:s.id,cards:cardsFor(s.id),words:s.words,replies:s.replies})
    if(!state.sessions.includes(s))return
    if(!Array.isArray(data.notes))throw Error('notes')
    Object.assign(s,data)
    if(s.phase==='prepare')s.phase='review'
    save()
  }catch{error('Die Nachbereitung ist fehlgeschlagen. Dein Transkript bleibt in diesem Tab.')}
  finally{
    processing=null
    if(state.sessions.includes(s)&&s.phase!=='reference')render()
  }
}
function begin(id,mode){
  if(!valid()||active||inFlight)return
  error('');active=true
  $('account').replaceChildren();$('files').replaceChildren()
  pending=sessionFor(id)
  pending.pairId=state.sessions[0]?.pairId||crypto.randomUUID()
  pending.startedAt=new Date().toISOString()
  pending.availableCardIds=cardsFor(id).map(c=>c.id)
  pending.requestedVoice='gpt-realtime-2.1-mini'
  pending.transport=mode
  emit=logEvents(pending)
  if(!access.continuous)stopAt=setTimeout(()=>trial?.stop('Verbindung nach einer Stunde beendet.'),Math.max(1,access.expires-Date.now()))
  call(id,mode)
}
function finish(reason){
  if(!active)return
  active=false;clearTimeout(stopAt);trial=null
  emit({type:'end',reason})
  const s=pending
  pending=null
  if(!s.words.length){
    render()
    if(['Gespräch beendet.','Session ended.','Trial time reached.'].includes(reason))return
    error(s.ready ? reason+' Kein vollständiger Beitrag. Es wurde keine Dokumentation erstellt.' : reason)
    return
  }
  if(s.id>'B'||state.sessions.at(-1)?.simple){
    s.simple=true
    setReference(s,[])
  }
  state.sessions.push(s)
  save();render()
  organize(s)
}
async function boot(){
  const code=new URL(location.href).searchParams.get('code')
  history.replaceState(null,'',trialUrl(location.pathname))
  try{
    state=JSON.parse(sessionStorage.getItem(local)||'null')||state
    access=JSON.parse(sessionStorage.getItem(auth)||'null')
    if(code){
      const request=JSON.parse(sessionStorage.getItem(challenge)||'null')
      sessionStorage.removeItem(challenge)
      if(!request||request.until<Date.now())throw Error()
      page('<h1>Verbindung wird hergestellt …</h1>')
      access=await rpc('exchange',{code,verifier:request.verifier})
      sessionStorage.setItem(auth,JSON.stringify(access))
    }
    if(!code){
      page('<h1>Sprachverbindung wird geprüft …</h1>')
      try{
        const {ms,direct,continuous}=await rpc('online',{},AbortSignal.timeout(6000))
        if(ms>0)access={ticket:'device',direct,continuous,expires:Date.now()+ms}
      }catch{}
    }
    if(!valid())disconnect()
    else if(!access.continuous)expiry=setTimeout(()=>{disconnect();if(active)trial?.stop('Die Stunde ist abgelaufen.');else if($('start'))render()},access.expires-Date.now())
    render()
  }catch{render();error('Verbindung nicht hergestellt. Öffne den Link in Safari oder Chrome und verbinde OpenRouter in diesem Tab erneut.')}
}
function exportSession(s) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob(
      [JSON.stringify({ mode: state.mode, version: 1, dataset: s }, null, 2)],
      { type: 'application/json' },
    ),
  )
  a.download =
    'Xenoxy-' +
    state.mode +
    '-' +
    s.id +
    '-' +
    s.date +
    '-' +
    s.pairId.slice(0, 8) +
    '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
function files() {
  const safe = state.sessions.filter((s) => !['busy', 'live'].includes(s.phase))
  $('files').innerHTML =
    safe
      .map((s) => btn('file' + s.id, 'Datensatz ' + s.id + ' sichern', ''))
      .join('') +
    (safe.length && safe.length === state.sessions.length
      ? btn('erase', 'Versuch leeren', 'danger')
      : '')
  for (const s of safe) on('file' + s.id, () => exportSession(s))
  on('erase', () => {
    if (
      confirm(
        'Alle Gespräche und Vermutungen in diesem Tab löschen? Eigene Exporte bleiben bestehen.',
      )
    )
      act('erase')
  })
}
function evidence(s) {
  return s.words
    .map((w) => '<blockquote>' + w.id + ' · ' + esc(w.text) + '</blockquote>')
    .join('')
}
function log(s) {
  return details(
    'Gespräch und Abrufe prüfen',
    evidence(s) +
      s.replies
        .map(
          (r) => '<p><b>Antwort ' + r.turn + '</b> · ' + esc(r.text) + '</p>' +
            (Number.isFinite(r.afterStopMs)?'<small>Erkanntes Satzende bis erstes Audiosignal · '+r.afterStopMs+' ms (ohne Erkennungspause und Wiedergabe)</small>':''),
        )
        .join('') +
      (s.reads.length
        ? s.reads
            .map(
              (r) =>
                '<p>' +
                r.ms +
                ' ms · Antwort ' +
                r.turn +
                ' · ' +
                esc(r.name) +
                ' · ' +
                esc(r.kind || '') +
                ' · ' +
                esc(r.ids.join(', ') || 'kein Treffer') +
                '</p>',
            )
            .join('')
        : 'Kein Abruf.') +
      '<p>Textausgaben können früher beendet worden sein, als es die erzeugten Untertitel zeigen.</p>',
  )
}
function cardList(cards) {
  return cards
    .map(
      (c) =>
        '<article><b>' +
        c.id +
        ' · ' +
        names[c.kind] + topicLine(c) +
        '</b><p>' +
        esc(c.text) +
        '</p><blockquote>' +
        esc(c.quote) +
        '</blockquote><small>' +
        esc(c.scope) +
        ' · ' +
        c.date +
        '</small></article>',
    )
    .join('')
}
function summary(s) {
  if(s.simple)return details('Gespräch '+s.id+' · '+s.cards.length+' neue Notizen',log(s)+cardList(s.cards))
  const m = s.score
  return (
    '<article>' +
    caption('Versuch ' + s.id + ' · ' + m.outcome) +
    '<h2>' +
    m.correct +
    ' von ' +
    m.total +
    ' Aussagen vollständig richtig</h2><p>' +
    m.hits +
    ' von ' +
    m.referenceCount +
    ' eigenen Kernpunkten getroffen. ' +
    (s.id === 'A' ? 'Passung' : 'Nutzen des Rückbezugs') +
    ' ' +
    s.fit +
    '/5.</p>' +
    (m.missingPoints.length
      ? '<p>Ausgelassen oder ungenau · ' +
        m.missingPoints.map(esc).join(' · ') +
        '</p>'
      : '') +
    '<p>' +
    (s.insight?esc(learning[s.insight])+' · ':'') + esc(s.comment) +
    '</p>' +
    (s.id === 'B'
      ? '<p>Abruf vor der gewählten Antwort · ' +
        (s.check.retrieved ? 'ja' : 'nein') +
        '.</p>'
      : '') +
    '<p class="hint">' +
    (live
      ? 'Letzter Kostenstand der Sprachverbindung ' +
        (s.cost == null ? 'unbekannt' : s.cost.toFixed(4) + ' USD') +
        ' · Nachbereitung ' +
        (s.modelCost == null ? 'unbekannt' : s.modelCost.toFixed(5) + ' USD')
      : 'Fiktiver Probelauf. Keine Aussage über die Leistung eines Modells.') +
    '</p>' +
    log(s) +
    '</article>'
  )
}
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
function start(id) {
  const a=previousFor(id),again=id!=='A'
  const kickoff=again&&preparedOpening(a)
  const memory=cardsFor(id)
  const sharedName=again&&memory.find(c=>c.kind==='name'&&['confirmed','correction'].includes(c.status)&&preferredName(c.text,true)===c.text)
  const rtc=valid()&&access.direct&&window.RTCPeerConnection
  const ready=valid()
  page('<section class="room"><div class="top"><a href="/" class="wordmark">Xenoxy <small>Gespräch '+id+'</small></a>'+
    circle('info','info','Details, Kosten und Datenschutz')+'</div><div class="center">'+orb+
    '<h1>'+(again?'Wo möchtest du anknüpfen?':'Hi, ich bin Mira.')+'</h1>'+
    '<p class="tagline">'+(kickoff?'Mit deiner vorbereiteten Frage':again?'Mit deinen freigegebenen Notizen':'Dein erstes Gespräch')+' · 2 Minuten</p></div>'+
    '<div class="under">'+(ready?btn('start',icon('voice')+'Gespräch starten')+
    '<p class="small">'+(access.direct?(again?'Audio, Transkript und freigegebene Notizen':'Audio und Transkript')+' an OpenAI':'Audio und Gesprächsdaten über OpenRouter an OpenAI')+
    ' · ca. 0,04–0,20 USD<br>Notizen entstehen nach dem Gespräch.</p>':
    '<p>Der Mac ist gerade nicht erreichbar.</p>'+btn('recheck','Erneut verbinden'))+
    '<p id="network" role="status"></p></div></section>'+
    '<dialog id="about" aria-label="Gesprächsdetails"><button id="dismiss" class="close" aria-label="Schließen">'+icon('close')+'</button>'+
    '<h2>Gespräch '+id+'</h2><p>Sprich einfach los, auch wenn Xenoxy gerade spricht. Tippe die Kugel an, damit Mira nur zuhört. Nochmal tippen schaltet die Antworten wieder ein. Mit dem Mikrofon pausierst du. Mit × legst du auf.</p>'+
    (again?(kickoff?'<p>Deine Startfrage</p><blockquote>'+esc(kickoff.question)+'</blockquote>'+btn('dropQuestion','Frage zurückziehen',''):
      (id==='B'&&!a.simple?'<p>Sprich ein Thema aus A an, ohne die Einzelheit deiner Zielkarte '+esc(a.target)+' zu verraten.</p>':''))+
      (!a.inquiry&&memory.length?details('Eine Frage vorbereiten','<p>'+analysisConsent+'</p>'+btn('laterInquiry','Jetzt auswerten')):'')+
      details('Was weiß Mira beim nächsten Anruf?',
      '<p><strong>Zum Start</strong> '+(sharedName?'Mira kennt deine Anrede „'+esc(sharedName.text)+'“.':'Mira erhält keine Anrede.')+
      ' Sie sieht die verfügbaren Notizarten.</p><p><strong>Auf Abruf</strong> Mira kann diese Karten mit den zugehörigen Zitaten nachschlagen. Ein vollständiges früheres Gespräch erhält sie nicht.</p>'+cardList(memory)):
    '<p>Mira ist die KI von Xenoxy. Ein Spitzname reicht. Du kannst die Frage auch überspringen. Sag „Hör einfach zu“, wenn du in Ruhe erzählen willst. Sag „Frag weiter“, wenn Mira wieder Fragen stellen soll. Nach dem Gespräch prüfst du die Notizen und entscheidest, welche im nächsten Gespräch verfügbar sind.</p>')+
    details('Wie der Versuch funktioniert','<p>A soll mindestens zwei von drei eigenen Kernpunkten erfassen, mindestens 80 % richtig wiedergeben und keine falsche Behauptung enthalten. In B zählt, ob Xenoxy eine Karte sinnvoll nutzt, bevor du das Detail verrätst.</p>')+
    disclosure()+'<p class="hint">Folgegespräche im selben Tab öffnen. Der Verlauf bleibt in diesem Tab bis zum Löschen oder Schließen. Dein Browser kann Tabs wiederherstellen.</p>'+
    (rtc?details('Andere Verbindung','<p>Bei Verbindungsproblemen kann auch das Audio über den Mac laufen.</p>'+btn('backup','Über den Mac sprechen','')):'')+
    (!ready?connectPanel().replace(btn('recheck','Verbindung erneut prüfen'),''):'')+
    '<p><a href="/probe-a">Ohne Kosten üben</a></p><div id="options"></div></dialog>')
  $('options').append(...$('files').childNodes,...$('account').childNodes)
  on('dropQuestion',()=>{a.inquiry={status:'skipped'};save();render()})
  on('laterInquiry',()=>runInquiry(a))
  on('info',()=>$('about').showModal())
  on('dismiss',()=>$('about').close())
  on('recheck',()=>location.reload())
  on('link',connectAccount)
  on('start',()=>begin(id,access.direct&&window.RTCPeerConnection?'webrtc':'socket'))
  on('backup',()=>begin(id,'socket'))
  if($('start')&&access.ticket!=='device')probe()
}
function probe(){
  const start=$('start')
  const fallback=()=>{
    if($('start')!==start)return
    start.disabled=true
    $('network').textContent='Echtzeit ist hier nicht erreichbar. Öffne den Link in Safari oder Chrome.'

  }
  if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode)return fallback()
  try{
    const ws=new WebSocket('wss://'+location.host+'/voice')
    let ok=false
    const timeout=setTimeout(()=>ws.close(),5000)
    ws.onopen=()=>ws.send(JSON.stringify({type:'probe'}))
    ws.onmessage=e=>{ok=e.data==='ok';ws.close()}
    ws.onclose=()=>{clearTimeout(timeout);if(!ok)fallback()}
  }catch{fallback()}
}
function call(id,mode) {
  $('files').replaceChildren()
  page('<section class="room"><div class="top"><div class="wordmark">Xenoxy <small id="clock"></small></div>'+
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
    $('mic').classList.toggle('on',s.mic)
    $('mic').textContent=s.mic?'Mikrofon an':'Mikrofon aus'
    $('clock').textContent=s.ready?Math.floor(s.remaining/60)+':'+String(s.remaining%60).padStart(2,'0'):''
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
    finish,
    observe:emit,
  })
  on('pause', () => (trial.state.paused ? trial.resume() : trial.pause()))
  on('stop', () => trial.stop())
  const prepared=preparedOpening(previousFor(id))
  trial.start('', { ticket:access.ticket,cards:cardsFor(id),study:id,approveStudy:true,shareCards:id!=='A',...(prepared?{prepared}:{}) })
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) trial?.pause()
})
window.addEventListener('pagehide', () => trial?.stop())
function reference(s) {
  page(
    caption('Gespräch ' + s.id + ' · Mikrofon aus') +
      '<h1>Was sollte bleiben?</h1><p class="hint">Das Mikrofon ist aus. Xenoxy bereitet die Notizen im Hintergrund vor. Deine Vergleichsliste bleibt privat.</p>'+btn('directReview','Direkt zu den Notizen')+'<h2>Optionaler Vergleich</h2><p>Welche drei Dinge soll Xenoxy aus deinen Worten mitnehmen? Gib nur an, was du wirklich gesagt hast. Bei weniger als drei Kernpunkten bleibt der Abdeckungstest offen. Kein Modell sieht diese Liste.</p>' +
      (live
        ? ''
        : '<p class="hint">Im Probelauf darfst du hier die Beispielantworten lesen.</p>' +
          evidence(s)) +
      [1, 2, 3]
        .map(
          (i) =>
            '<label>Kernpunkt ' +
            i +
            '<input autocomplete="off" maxlength="160" id="p' +
            i +
            '"></label>',
        )
        .join('') +
      btn('lock', 'Vergleichsliste festhalten',''),
  )
  on('directReview',()=>{s.simple=true;act('reference',{points:[]})})
  on('lock', () =>
    act('reference', {
      id: s.id,
      points: [1, 2, 3].map((i) => $('p' + i).value.trim()).filter(Boolean),
    }),
  )
}
function prepare(s){
  page(caption('Gespräch '+s.id+' · Mikrofon aus')+'<h1>Deine Notizen</h1>'+
    (processing?'<p role="status">Die Dokumentation wird erstellt …</p>':valid()?btn('retry','Nachbereitung erneut starten')+'<p class="hint">Ein neuer Modellaufruf kostet Guthaben.</p>':connectPanel())+log(s))
  on('recheck',()=>location.reload())
  on('link',connectAccount)
  on('retry',()=>{organize(s);render()})
}
function review(s) {
  if(s.simple)return simpleReview(s)
  const first = s.id === 'A'
  page(
    caption('Gespräch ' + s.id + ' · ' + esc(s.model)) +
      '<h1>Erkennst du dich darin wieder?</h1>' +
      log(s) +
      '<p>Bewerte die erste Fassung vor jeder Änderung. Für die spätere Verwendung musst du jede richtige Aussage einzeln freigeben. Nicht jede Notiz muss bleiben.</p>' +
      (s.unreferenced?.length
        ? details(
            'Beiträge ohne eigene Karte · ' + s.unreferenced.length,
            evidence({
              words: s.words.filter((w) => s.unreferenced.includes(w.id)),
            }) +
              '<p>Ist etwas Wichtiges verloren gegangen? Halte es im Kommentar fest. Auch mit Zitat kann eine Aussage unvollständig sein.</p>',
          )
        : '') +
      (s.dropped.length
        ? '<p>' +
          s.dropped.length +
          ' Vorschläge wurden durch die Beleg- und Formatprüfung herausgefiltert.</p>'
        : '') +
      (s.notes
        .map(
          (n, i) =>
            '<article>' +
            caption(n.id + ' · ' + names[n.kind] + topicLine(n)) +
            (n.question?'<p>Offene Frage · Nur ein Vorschlag</p><p>'+esc(n.question)+'</p>':'') +
            (n.replaces
              ? '<p>Vorschlag · Ersetzt ' +
                esc(n.replaces) +
                ' nach deiner Bestätigung unten.</p>'
              : '') +
            '<h2>' +
            esc(n.text) +
            '</h2><blockquote>' +
            n.source +
            ' · ' +
            esc(n.quote) +
            '</blockquote>' +
            select(
              'rating' + i,
              'Stimmt die Aussage?',
              opt('yes', 'Vollständig richtig') +
                opt('partial', 'Teilweise oder zu allgemein') +
                opt('wrong', 'Falsch oder unbelegt'),
            ) +
            (n.kind==='name'?'<label>Rufname korrigieren (optional)<input autocomplete="off" id="fixName'+i+'" maxlength="32" placeholder="'+esc(n.text)+'"></label>':'') +
            select(
              'point' + i,
              'Welchen Kernpunkt trifft sie?',
              opt(0, 'Keinen') + s.points.map((p, j) => opt(j + 1, p)).join(''),
            ) +
            box(
              'share' + i,
              first
                ? 'Zum Abruf in B freigeben'
                : 'In die neue Fassung übernehmen',
            ) +
            '</article>',
        )
        .join('') || '<p>Keine belegten Vorschläge.</p>') +
      select('insight','Hat dir eine Frage etwas Neues gezeigt? (optional)',Object.entries(learning).map(([v,t])=>opt(v,t)).join('')) +
      select(
        'fit',
        first
          ? 'Wie gut passt die Dokumentation zu dir?'
          : 'Wie hilfreich war der Rückbezug im Gespräch?',
        [1, 2, 3, 4, 5]
          .map((i) =>
            opt(
              i,
              ['Gar nicht', 'Wenig', 'Teilweise', 'Gut', 'Sehr gut'][i - 1] +
                ' · ' +
                i +
                '/5',
            ),
          )
          .join(''),
      ) +
      '<label>' +
      (first
        ? 'Was trifft den Kern oder fehlt?'
        : 'Was hat sich durch die Erinnerung verändert? Nenne die konkrete Stelle.') +
      '<textarea id="comment" rows="3" maxlength="500"></textarea></label>' +
      (first
        ? '<h2>Prüfstein für B</h2><p>Wähle ein freigegebenes Detail, das sich nicht leicht erraten lässt. Du wirst später prüfen, ob der Coach es tatsächlich abgerufen und passend verwendet hat. ' +
          (live
            ? ''
            : 'Im Beispiel kannst du A2 „Zeit zu zweit“ freigeben und auswählen.') +
          '</p><select aria-label="Zielkarte" id="target"></select>'
        : '<h2>Abruf aus A prüfen</h2><p>Zielkarte ' +
          esc(state.sessions[0].target) +
          ' · ' +
          esc(
            state.sessions[0].cards.find(
              (c) => c.id === state.sessions[0].target,
            ).text,
          ) +
          '</p>' +
          select(
            'cue',
            'Welche Antwort hat diese Information verwendet?',
            opt(0, 'Keine') +
              s.replies
                .map((r) => opt(r.turn, r.turn + ' · ' + r.text))
                .join(''),
          ) +
          box('opportunity', 'Ich habe das frühere Thema angesprochen.') +
          box(
            'novel',
            'Ich hatte das Detail in B noch nicht selbst verraten.',
          ) +
          box(
            'detail',
            'Xenoxy hat das Detail korrekt und hilfreich genutzt.',
          ) +
          box(
            'unfounded',
            'Es gab eine erfundene oder trotz Korrektur wiederholte Erinnerung.',
          ) +
          '<h2>Was gilt künftig noch?</h2><p>Markiere überholte Karten aus A. Die erste Fassung bleibt für die Auswertung erhalten.</p>' +
          state.sessions[0].cards
            .map((c) => box('retire' + c.id, 'Zurückziehen · ' + esc(c.text)))
            .join('')) +
      consentBox()+btn(
        'grade',
        first ? 'Auswerten und B vorbereiten' : 'Beide Versuche auswerten',
      ),
  )
  $('inquiryConsent').checked=!!state.useInquiry
  function options() {
    if (!first) return
    const old = $('target').value
    $('target').innerHTML =
      opt('', 'Keine Zielkarte · nur A auswerten') +
      s.notes
        .map((n, i) =>
          $('share' + i).checked ? opt(n.id, n.id + ' · ' + ($('fixName'+i)?.value.trim()||n.text)) : '',
        )
        .join('')
    if ([...$('target').options].some((o) => o.value === old))
      $('target').value = old
  }
  s.notes.forEach((n, i) => {
    const share = $('share' + i),
      rating = $('rating' + i)
    share.disabled = true
    share.onchange = options
    const fix=$('fixName'+i)
    if(fix)fix.oninput=()=>{
      if(fix.value.trim()&&fix.value.trim()!==n.text)rating.value='wrong'
      rating.onchange()
    }
    rating.onchange = () => {
      const updated=fix?.value.trim()
      share.disabled = rating.value !== 'yes' && !(updated && updated!==n.text)
      if (share.disabled) share.checked = false
      options()
    }
    $('point' + i).value = '0'
  })
  options()
  on('grade', () => {
    const grades = s.notes.map((n, i) => ({
      rating: $('rating' + i).value,
      correction:$('fixName'+i)?.value.trim()||'',
      share: $('share' + i).checked,
      point: Number($('point' + i).value),
    }))
    if(grades.some((g,i)=>g.correction && (g.correction===s.notes[i].text||g.rating==='yes'||!/^\p{Lu}[\p{L}'’-]{0,31}$/u.test(g.correction))))
      return error('Für eine Korrektur gib einen neuen Rufnamen mit großem Anfangsbuchstaben ein und bewerte die ursprüngliche Aussage.')
    if (
      grades.some((g) => !g.rating) ||
      !$('fit').value ||
      !$('comment').value.trim()
    )
      return error(
        'Bitte bewerte alle Aussagen, wähle die Passung und ergänze ein Beispiel.',
      )
    if (first && !$('target').value && grades.some((g) => g.share))
      return error('Bitte wähle eine Zielkarte für B aus.')
    if (
      first &&
      !$('target').value &&
      !confirm(
        'Ohne freigegebene Zielkarte endet dieser Durchlauf nach A. Bewertung abschließen?',
      )
    )
      return
    if (!first && !$('cue').value)
      return error('Bitte wähle eine Antwort oder „Keine“.')
    const extra = first
      ? { target: $('target').value }
      : {
          cue: Number($('cue').value),
          ...Object.fromEntries(
            ['opportunity', 'novel', 'detail', 'unfounded'].map((id) => [
              id,
              $(id).checked,
            ]),
          ),
          retire: state.sessions[0].cards
            .filter((c) => $('retire' + c.id).checked)
            .map((c) => c.id),
        }
    if (
      !first &&
      s.notes.some(
        (n, i) =>
          n.replaces && grades[i].share && !extra.retire.includes(n.replaces),
      )
    )
      return error(
        'Bitte bestätige das Zurückziehen der zu ersetzenden Karte oder lasse den neuen Vorschlag abgewählt.',
      )
    act('grade', {
      id: s.id,
      grades,
      insight: $('insight').value,
      fit: Number($('fit').value),
      comment: $('comment').value,
      ...extra,
    })
  })
}
function render() {
  account();files()
  const s = state.sessions.at(-1)
  const a = state.sessions[0]
  if(s?.phase==='done'&&['pending','failed','question','hypothesis','insufficient'].includes(s.inquiry?.status))return inquiryPanel(s)
  if (location.pathname === '/a' && a?.phase === 'done' && a.target && s===a) {
    page(
      caption('A · Erstes Gespräch') +
        '<h1>Deine Dokumentation aus A</h1>' +
        summary(a) +
        cardList(a.cards) +
        btn('toB', 'Zu Gespräch B'),
    )
    on('toB', () => location.assign(trialUrl('/b')))
    return
  }
  if (
    location.pathname === '/b' &&
    (!s || (s.id === 'A' && (s.phase !== 'done' || !s.target)))
  ) {
    page(
      caption('B · Zweites Gespräch') +
        '<h1>Zuerst Gespräch A abschließen</h1><p>Prüfe die Dokumentation aus A und gib mindestens eine Notiz für den nächsten Anruf frei. Danach kannst du diesen Link erneut öffnen.</p>' +
        btn('toA', 'Zu Gespräch A') +
        btn('refresh', 'Stand prüfen', ''),
    )
    on('toA', () => location.assign(trialUrl('/a')))
    on('refresh', () => act('state'))
    return
  }
  if (!s) return start('A')
  if (s.id !== 'A' || (s.phase === 'done' && s.target))
    history.replaceState(null, '', trialUrl('/b'))
  if (s.phase === 'reference') return reference(s)
  if (s.phase === 'prepare') return prepare(s)
  if (s.phase === 'review') return review(s)
  if (s.phase === 'done' && s.id === 'A' && s.target) return start('B')
  if (s.phase === 'done'){
    const next=s.id!=='A'&&s.id<'Z'&&activeCards(s).length&&activeCards(s).length<=10?String.fromCharCode(s.id.charCodeAt(0)+1):null
    if(next&&s.next)return start(next)
    page(
      caption('Auswertung') +
        '<h1>' +
        (s.id === 'A'
          ? 'Keine Zielkarte freigegeben'
          : s.simple?'Deine Dokumentation':'Zwei Gespräche im Vergleich') +
        '</h1>' +
        (next?btn('continueCalls','Weiter zu Gespräch '+next)+'<p class="hint">Weitere Gespräche verwenden nur die aktuelle Fassung und eine eventuell freigegebene Startfrage. Der Verlauf bleibt in diesem Tab.</p>':'')+
        (!s.inquiry&&activeCards(s).length?details('Eine Frage vorbereiten','<p>'+analysisConsent+'</p>'+btn('laterInquiry','Jetzt auswerten')):'')+
        state.sessions.map(summary).join('') +
        '<h2>Aktuelle Fassung</h2>' +
        (cardList(s.current || s.cards) || '<p>Keine bestätigten Karten.</p>') +
        '<p class="hint">Für spätere Vergleiche kannst du die Datensätze unten getrennt sichern. Die Schwellen sind Testkriterien für diesen einen Durchlauf.</p>',
    )
    on('continueCalls',()=>{s.next=true;save();render()})
    on('laterInquiry',()=>runInquiry(s))
    return
  }
  page(
    '<h1>' +
      {
        empty: 'Kein vollständiger Beitrag',
        live: 'Gespräch läuft',
        busy: 'Nachbereitung läuft',
        failed: 'Nachbereitung fehlgeschlagen',
      }[s.phase] +
      '</h1><p>' +
      esc(s.reason || '') +
      '</p><p>Kein automatischer Neustart. Bereits erfasste Beiträge kannst du nach Abschluss unten sichern.</p>' +
      btn('load', 'Stand aktualisieren'),
  )
  on('load', () => act('state'))
}
boot()

