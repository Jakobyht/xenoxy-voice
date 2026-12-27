// The same bounded read-only lookup runs offline and in the voice bridge.
export const lifeDomains = ['health','agency','relationships','spirituality']
export const lenses = {
  name: 'Anrede',
  want: 'Wunsch',
  choice: 'Entscheidung',
  resource: 'Spielraum',
  constraint: 'Hürde',
  style: 'Gespräch',
  clarification: 'Klarstellung',
  motive: 'Vermutung',
  open: 'Offene Frage',
}
export const opener =
  'Erzähl mir von einem Moment in den letzten Tagen, der dir noch im Kopf geblieben ist.'
const brief = (value, n = 360) =>
  typeof value === 'string' &&
  value.trim().length > 0 &&
  value.length <= n &&
  !/[\x00-\x1f]/.test(value)
export function validateCards(cards, packet = false) {
  if (
    !Array.isArray(cards) ||
    cards.length > (packet ? 10 : 500) ||
    (packet &&
      (!cards.length ||
        new TextEncoder().encode(JSON.stringify(cards)).length > 11500))
  )
    throw Error('Size')
  const seen = new Set()
  for (const c of cards) {
    if (
      !c ||
      !brief(c.id, 16) ||
      !/^[A-Z][A-Z0-9]*$/.test(c.id) ||
      seen.has(c.id) ||
      typeof c.kind !== 'string' ||
      !Object.hasOwn(lenses, c.kind) ||
      !brief(c.text) ||
      !brief(c.scope, 80) ||
      !brief(c.date, 10) ||
      Number.isNaN(Date.parse(c.date)) ||
      !/^\d{4}-\d\d-\d\d$/.test(c.date) ||
      (c.domains !== undefined && (!Array.isArray(c.domains) || c.domains.length>4 || !c.domains.every(d=>lifeDomains.includes(d)) || new Set(c.domains).size!==c.domains.length)) ||
      !Array.isArray(c.refs) ||
      c.refs.length > 4 ||
      !c.refs.every((id) => seen.has(id)) ||
      !['source', 'inference', 'correction', 'confirmed', 'question'].includes(
        c.status,
      ) ||
      Object.keys(c).some(
        (k) =>
          ![
            'id',
            'kind',
            'status',
            'date',
            'scope',
            'text',
            'refs',
            'quote',
            'alternative',
            'against',
            'domains',
          ].includes(k),
      )
    )
      throw Error('Invalid card')
    if (c.kind === 'motive' || c.kind === 'open') {
      if (
        !c.refs.length ||
        c.quote !== undefined ||
        c.status !== (c.kind === 'motive' ? 'inference' : 'question')
      )
        throw Error('Unlinked interpretation')
    } else if (
      !brief(c.quote) ||
      !['source', 'correction', 'confirmed'].includes(c.status)
    )
      throw Error('Missing source')
    if (c.kind === 'motive') {
      if (!brief(c.alternative) || !brief(c.against))
        throw Error('Missing countercase')
    } else if (c.alternative !== undefined || c.against !== undefined)
      throw Error('Unknown field')
    seen.add(c.id)
  }
  return cards
}
export function withdraw(cards, id, correction, date) {
  const removed = new Set([id])
  const rest = cards.filter((c) => {
    if (c.refs.some((r) => removed.has(r))) removed.add(c.id)
    return !removed.has(c.id)
  })
  if (correction) {
    const old = cards.find((c) => c.id === id)
    rest.push({
      id,
      scope: old.scope,
      date,
      kind: ['open', 'motive'].includes(old.kind) ? 'clarification' : old.kind,
      status: 'correction',
      text: correction,
      quote: correction,
      refs: [],
    })
  }
  return validateCards(rest)
}
export const toolsForVoice = [
  {
    type: 'function',
    name: 'recall_context',
    description:
      'Read up to two approved notes of one kind. Optional topic matches literal words. Omit for recent notes. Motives are tentative. Unknown means ask or leave open.',
    parameters: {
      type: 'object',
      properties: { kind: { type: 'string', enum: Object.keys(lenses) }, topic:{type:'string',maxLength:80} },
      required: ['kind'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'check_evidence',
    description:
      'Check an exact card ID and its sources, alternative and disconfirming evidence before challenging any interpretation.',
    parameters: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
      additionalProperties: false,
    },
  },
]
// Build once before opening the mic to a conversation. Only approved cards enter here.
const terms = text => new Set(text.toLowerCase().normalize('NFC').match(/[\p{L}\p{N}]{3,}/gu)||[])
export function prepareRecall(cards) {
  const unknown = {status:'unknown',cards:[]}
  const index=new Map(), byId=new Map(), latest=new Map()
  for (const card of [...cards].sort((a,b)=>a.date.localeCompare(b.date))) {
    byId.set(card.id,card)
    latest.set(card.kind,[...(latest.get(card.kind)||[]).slice(-1),card])
    for(const word of terms([card.text,card.quote,...(card.domains||[])].join(' '))){
      const key=card.kind+' '+word
      if(!index.has(key))index.set(key,[])
      index.get(key).push(card)
    }
  }
  return (name,args)=>{
    if(!args||typeof args!=='object')return unknown
    let result=[]
    if(name==='recall_context'&&typeof args.kind==='string'&&Object.keys(args).every(k=>['kind','topic'].includes(k))){
      if(args.topic===undefined)result=latest.get(args.kind)||[]
      else {
        if(typeof args.topic!=='string'||args.topic.length>80)return unknown
        const hits=new Map()
        for(const word of terms(args.topic)){
          for(const card of index.get(args.kind+' '+word)||[])hits.set(card,(hits.get(card)||0)+1)
        }
        result=[...hits.keys()].reverse().sort((a,b)=>hits.get(b)-hits.get(a)||b.date.localeCompare(a.date)).slice(0,2)
      }
    }else if(name==='check_evidence'&&Object.keys(args).length===1){
      const seen=new Set()
      function add(id){
        const c=byId.get(id)
        if(!c||seen.has(id))return
        seen.add(id); result.push(c)
        c.refs.forEach(add)
      }
      add(args.id)
    }
    return result.length?{status:'records',cards:result}:unknown
  }
}
export function lookup(cards,name,args){return prepareRecall(cards)(name,args)}
