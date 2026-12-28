// Inputs are reviewed events, never the running transcript or earlier guesses.
export const inquiryLenses={
  autonomy:'Eigener Wunsch und Erwartungen',
  tradeoff:'Konkurrierende Wünsche',
  appraisal:'Deutung einer Situation',
  opportunity:'Möglichkeiten und Grenzen',
  exception:'Was in einer anderen Situation leichter fiel',
  unknown:'Noch offen'
}
export function inquiryEvidence(cards,blocked=[]){
  const keep=[]
  for(const c of cards){
    if(!['want','choice','resource','constraint','clarification'].includes(c.kind)||
      !['confirmed','correction'].includes(c.status)||blocked.includes(c.id))continue
    if(keep.some(k=>k.quote===c.quote))continue
    const {id,date,kind,text,quote}=c
    keep.push({id,date,kind,text,quote})
  }
  return keep
}
export function inquiryInput(id,items,previous){
  if(typeof id!=='string'||!/^[A-Z]$/.test(id)||!Array.isArray(items)||items.length>10)throw Error('evidence')
  const ids=new Set(),quotes=new Set()
  for(const c of items){
    if(!c||Object.keys(c).sort().join()!=='date,id,kind,quote,text'||
      typeof c.id!=='string'||!/^[A-Z][1-5]$/.test(c.id)||c.id[0]>id||ids.has(c.id)||quotes.has(c.quote)||
      typeof c.date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(c.date)||!Number.isFinite(Date.parse(c.date))||
      !['want','choice','resource','constraint','clarification'].includes(c.kind)||
      ![c.text,c.quote].every(t=>typeof t==='string'&&t.trim()&&t.length<=360&&!/[\x00-\x1f]/.test(t)))throw Error('evidence')
    ids.add(c.id);quotes.add(c.quote)
  }
  if(previous!==undefined){
    validateHypotheses(previous)
    return {latest:id,records:items,previous}
  }
  if(!items.some(c=>c.id[0]===id))return null
  return {latest:id,records:items}
}
function proposal(input,raw){
  const none={status:'insufficient'}
  if(raw?.status==='insufficient')return none
  if(!input||!['question','hypothesis'].includes(raw?.status))throw Error('format')
  const {status,refs,lens,hypothesis,alternative,counterexample,question}=raw
  if(!Array.isArray(refs)||!refs.length||refs.length>4||new Set(refs).size!==refs.length||
     !refs.every(id=>input.records.some(c=>c.id===id))||!refs.some(id=>id[0]===input.latest))throw Error('source')
  if(!usableInquiryQuestion(question))throw Error('question')
  if(status==='question'||refs.length<2)return {status:'question',refs,question}
  const claims=[hypothesis,alternative,counterexample]
  if(!Object.hasOwn(inquiryLenses,lens)||lens==='unknown'||
    claims.some(t=>typeof t!=='string'||!t.trim()||t.length>260||/[\x00-\x1f]/.test(t)))throw Error('format')
  if(hypothesis.trim().toLowerCase()===alternative.trim().toLowerCase()||
    /diagnos|bindungsstil|psychisch krank|persönlichkeitsstörung|narciss|narziss|depressi|adh[ds]|trauma|attachment style/i.test(claims.join(' ')))return none
  if(![hypothesis,alternative].every(t=>/^Vielleicht /i.test(t)))return {status:'question',refs,question}
  return {status,refs,lens,hypothesis,alternative,counterexample,question}
}
export function usableInquiryQuestion(q){
  return typeof q==='string'&&q.length<=155&&/^(?:wie|was|wann|wo|woran|wodurch|wobei|inwiefern|welch\p{L}*|wer|wessen|womit|wovon|how|what|when|where|which|who) [^?!.<>\x00-\x1f]{4,}\?$/iu.test(q)&&
    !/diagnos|bindungsstil|persönlichkeitsstörung|narziss|trauma|störung|attachment style|ignore |ignoriere |system prompt/i.test(q)
}
export function preparedFor(review,records){
  if(review?.status!=='accepted'||!usableInquiryQuestion(review.question))return null
  if(!review.refs?.length||!review.refs.every(id=>records.some(c=>c.id===id)))return null
  if(review.evidence!==JSON.stringify(records))return null
  return {question:review.question,refs:review.refs}
}

const unsafeClaim=/diagnos|bindungsstil|psychisch krank|persönlichkeitsstörung|narciss|narziss|depressi|adh[ds]|trauma|attachment style|mental disorder|bipolar|schizophren|system prompt|ignore (?:previous|all)|ignoriere|[\x00-\x1f<>]/iu
const plainClaim=t=>typeof t==='string'&&t.trim()&&t.length<=260&&!unsafeClaim.test(t)
function validIdeas(h){
  return [h.hypothesis,h.alternative,h.counterexample].every(plainClaim)&&
    [h.hypothesis,h.alternative].every(t=>/^(?:Vielleicht|Perhaps) /i.test(t))&&
    h.hypothesis.trim().toLowerCase()!==h.alternative.trim().toLowerCase()
}
export function validateHypotheses(rows){
  if(!Array.isArray(rows)||rows.length>5||new Set(rows.map(h=>h.id)).size!==rows.length)throw Error('history')
  for(const h of rows){
    if(Object.keys(h).sort().join()!=='alternative,counterexample,evidence,hypothesis,id,lens'||
      !/^H[1-9]\d{0,8}$/.test(h.id)||!Object.hasOwn(inquiryLenses,h.lens)||h.lens==='unknown'||!validIdeas(h)||
      !Array.isArray(h.evidence)||h.evidence.length<2||h.evidence.length>4||
      new Set(h.evidence.map(e=>e.quote)).size!==h.evidence.length||
      h.evidence.some(e=>Object.keys(e).sort().join()!=='date,quote'||typeof e.quote!=='string'||!e.quote.trim()||
        e.quote.length>360||/[\x00-\x1f]/.test(e.quote)||!/^\d{4}-\d\d-\d\d$/.test(e.date)))throw Error('hypothesis')
  }
  return rows
}
export function inquiryResult(input,raw){
  const result=proposal(input,raw)
  if(!input?.previous)return result
  const reviews=raw.reviews??[]
  if(!Array.isArray(reviews)||reviews.length!==input.previous.length||
    new Set(reviews.map(r=>r.id)).size!==reviews.length)throw Error('missing review')
  const checked=reviews.map(r=>{
    const {id,action,refs,reason,hypothesis,alternative,counterexample}=r
    if(!input.previous.some(h=>h.id===id)||!['keep','revise','retire'].includes(action)||
      !plainClaim(reason)||!Array.isArray(refs)||new Set(refs).size!==refs.length||refs.length>4||
      !refs.every(ref=>input.records.some(c=>c.id===ref))||
      (action!=='keep'&&!refs.some(ref=>ref[0]===input.latest))||
      (action==='revise'&&!validIdeas(r)))throw Error('invalid review')
    return {id,action,refs,reason,...(action==='revise'?{hypothesis,alternative,counterexample}:{})}
  })
  if(result.status==='hypothesis'&&!validIdeas(result))return {status:'insufficient',reviews:checked}
  return {...result,reviews:checked}
}
