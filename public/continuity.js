import {normalize} from './curator.js'
import {validateCards} from './memory.js'
import {inquiryInput,inquiryResult} from './inquiry.js'
import {preferredName} from './dialogue.js'

export const timingKey='xenoxy.timing.v1'
export const memoryKey='xenoxy.voice.v2'
const clean=()=>({cards:[],returning:false,question:null})
const factKinds=['name','choice','resource','constraint','want','clarification','style']
const checked=c=>factKinds.includes(c.kind)&&['source','confirmed','correction'].includes(c.status)
const same=(a,b)=>a.quote===b.quote&&a.kind===b.kind

// The live packet has a hard size limit. Prefer the latest statements and one name.
// IDs belong to one packet, not to an ever-growing sequence of experiments.
function pack(rows){
  const keep=[]
  for(const c of [...rows].reverse()){
    if(!checked(c)||keep.some(p=>same(p,c)||c.kind==='name'&&p.kind==='name'))continue
    if(keep.length===10&&c.kind!=='name')continue
    const candidate=[{...c,refs:[]},...keep]
    if(candidate.length>10)candidate.splice(1,1)
    try{validateCards(candidate,true)}catch{continue}
    keep.splice(0,keep.length,...candidate)
  }
  return keep
}
export function legacyState(raw){
  const last=raw?.sessions?.filter(s=>s.phase==='done').at(-1)
  if(!last)return clean()
  const cards=pack((last.current||last.cards||[]).filter(c=>c.status==='confirmed'||c.status==='correction'))
  return {cards,returning:true,question:null}
}
function renumber(cards){
  return cards.map((c,i)=>({...c,id:(i<5?'A':'B')+(1+i%5)}))
}
export function mergeQuotes(session,raw){
  // Only keep exact speech evidence. A proposed paraphrase is never promoted
  // to a confirmed claim. The quote remains subject to transcription errors.
  const prior=session.prior
  const {notes}=normalize(session,raw)
  const removed=new Set()
  const additions=[]
  for(const n of notes){
    const src=session.words.find(w=>w.id===n.source)
    if(!src||!src.text.includes(n.quote)||!factKinds.includes(n.kind))continue
    const isName=n.kind==='name'
    if(isName&&preferredName(n.text,true)!==n.text)continue
    if(!isName&&src.text.trim().endsWith('?'))continue
    const old=prior.find(c=>c.id===n.replaces)
    if(old&&((old.kind==='name')!==isName))continue
    if(old)removed.add(old.id)
    if(isName)for(const c of prior)if(c.kind==='name')removed.add(c.id)
    const quote=!isName&&src.text.length<=350&&!/[\x00-\x1f]/.test(src.text)?src.text:n.quote
    additions.push({id:n.id,kind:n.kind,status:'source',text:isName?n.text:quote,quote,
      date:session.date,scope:'Sprachbeitrag '+n.source,refs:[],domains:n.domains})
  }
  return pack([...prior.filter(c=>!removed.has(c.id)),...additions])
}
export function evidenceFor(cards){
  const seen=new Set()
  return cards.flatMap(({id,date,kind,quote})=>{
    if(kind==='name'||kind==='style'||seen.has(quote)||!/^[A-Z][1-5]$/.test(id))return []
    seen.add(quote)
    return [{id,date,kind,text:quote,quote}]
  })
}
export function continuity({store,legacyKey,request,warn=()=>{}}){
  let state=clean(),generation=0,sequence=0,queue=Promise.resolve(),controller=new AbortController()
  try{
    const saved=JSON.parse(store.getItem(memoryKey)||'null')
    if(saved){
      state={cards:pack(saved.cards),returning:!!saved.returning,question:saved.question}
    }else state=legacyState(JSON.parse(store.getItem(legacyKey)||'null'))
  }catch{warn('Erinnerungen sind in diesem Tab gerade nicht verfügbar.')}
  function save(){
    try{store.setItem(memoryKey,JSON.stringify(state))}
    catch{warn('Erinnerungen bleiben nur bis zum Neuladen verfügbar.')}
  }
  function context(){
    const {cards,question,returning}=state
    const prepared=question?.refs?.every(id=>cards.some(c=>c.id===id))?question:null
    return {cards,returning,prepared}
  }
  // One local transcript, separate from the model's memory packet. A pause
  // is an observation with unknown cause. Never turn it into a profile claim.
  function saveTiming(timeline){
    try{
      store.removeItem(timingKey)
      store.setItem(timingKey,JSON.stringify(timeline))
    }catch{warn('Das Transkript konnte nicht im Tab gespeichert werden.')}
  }
  function erase(){
    generation++;sequence++
    controller.abort();controller=new AbortController()
    state=clean();queue=Promise.resolve()
    for(const k of [timingKey,memoryKey,'xenoxy.mira.v1','xenoxy.call.v4']){
      try{store.removeItem(k)}catch{warn('Löschen im Browser fehlgeschlagen.')}
    }
  }
  function consume(){
    if(state.question){state.question=null;save()}
  }
  function finish(call){
    if(!call.words.length)return queue
    const token=generation,index=++sequence,signal=controller.signal
    state.returning=true;state.question=null;save()
    // A rapid second call may end before the first extractor returns. Apply
    // turns serially so the later correction always sees the earlier record.
    const run=async()=>{
      if(token!==generation)return
      const prior=renumber(state.cards)
      const id=prior.length?'C':'A'
      const words=call.words.slice(-90).map((w,i)=>({id:id+'U'+(i+1),text:w.text,...(w.nameHint?{nameHint:w.nameHint}:{})}))
      const replies=call.replies.slice(-12).map(({text,after})=>({text,after:after-(call.words.length-words.length)})).filter(r=>r.after>=0)
      const session={id,prior,words,replies,date:call.date}
      const notes=await request('notes',{afterCall:true,id,cards:prior,words,replies},signal)
      if(token!==generation)return
      const cards=mergeQuotes(session,notes)
      state.cards=cards;save()
      const items=evidenceFor(cards),input=inquiryInput(id,items)
      if(!input||sequence!==index)return
      const result=await request('inquiry',{id,items,automatic:true,consent:true},signal)
      if(token!==generation||sequence!==index)return
      if(!/^gpt-5\.4-mini(?:-\d{4}-\d\d-\d\d)?$/.test(result.model))throw Error('model')
      const answer=inquiryResult(input,result)
      // No hypothesis, alternative or explanation is stored or given to Mira.
      if(answer.question){
        state.question={question:answer.question,refs:answer.refs,automatic:true}
        save()
      }
    }
    queue=queue.then(run).catch(()=>{
      if(token===generation&&sequence===index)warn('Mira kann beim nächsten Mal vielleicht nicht an alles anknüpfen.')
    })
    return queue
  }
  return {context,finish,erase,consume,saveTiming}
}
