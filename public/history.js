import {validateHypotheses} from './inquiry.js'

// Only the current versions are sent for review. The log stays on this device.
// A1 and C1 are call-local aliases. Resolve them before the packet is renumbered.
export const newBook=()=>({next:1,active:[],log:[]})
const ideas=({hypothesis,alternative,counterexample})=>({hypothesis,alternative,counterexample})
const quotes=(items,refs)=>refs.map(id=>{
  const {date,quote}=items.find(c=>c.id===id)
  return {date,quote}
})
export function withdraw(book,session,notes,call){
  const replaced=notes.flatMap(n=>session.prior.filter(c=>c.id===n.replaces))
  const active=book.active.filter(h=>!h.evidence.some(e=>replaced.some(c=>c.date===e.date&&c.quote===e.quote)))
  const log=[...book.log]
  for(const h of book.active)if(!active.includes(h))log.push({call,date:session.date,id:h.id,action:'retire',reason:'Source corrected'})
  return {...book,active,log}
}
export function applyReview(book,input,answer,call,date){
  const log=[...book.log],active=[]
  let next=book.next
  for(const h of book.active){
    const r=answer.reviews.find(r=>r.id===h.id)
    if(!r)throw Error('missing review')
    const cited=quotes(input.records,r.refs)
    const event={call,date,id:h.id,action:r.action,reason:r.reason,cited}
    if(r.action==='retire'){log.push(event);continue}
    if(r.action==='keep'){active.push(h);log.push(event);continue}
    const evidence=[...new Map([...h.evidence,...cited].map(e=>[e.quote,e])).values()].slice(-4)
    const revision={...h,...ideas(r),evidence}
    active.push(revision)
    log.push({...event,version:revision})
  }
  if(answer.status==='hypothesis'){
    const evidence=quotes(input.records,answer.refs)
    const duplicate=log.some(v=>v.version?.hypothesis.toLowerCase()===answer.hypothesis.toLowerCase())
    if(!duplicate&&active.length<5){
      const version={id:'H'+next++,lens:answer.lens,...ideas(answer),evidence}
      active.push(version)
      log.push({call,date,id:version.id,action:'create',version})
    }
  }
  if(!log.some(v=>v.call===call))log.push({call,date,action:'no-hypothesis'})
  return {next,active:validateHypotheses(active),log}
}
