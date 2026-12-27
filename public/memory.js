// The same bounded read-only lookup runs offline and in the voice bridge.
export const lenses = {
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
      'Read the latest two approved notes in ONE relevant category. Motives are tentative. Unknown means ask or leave open.',
    parameters: {
      type: 'object',
      properties: { kind: { type: 'string', enum: Object.keys(lenses) } },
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
export function lookup(cards, name, args) {
  const unknown = { status: 'unknown', cards: [] }
  if (!args || typeof args !== 'object' || Object.keys(args).length !== 1)
    return unknown
  let result = []
  if (name === 'recall_context' && typeof args.kind === 'string') {
    result = cards.filter((c) => c.kind === args.kind).slice(-2)
  } else if (name === 'check_evidence') {
    const found = cards.find((c) => c.id === args.id)
    if (found) {
      const chain = new Set(found.refs)
      for (const c of [...cards].reverse())
        if (chain.has(c.id)) c.refs.forEach((r) => chain.add(r))
      result = [found, ...cards.filter((c) => chain.has(c.id))]
    }
  }
  return result.length ? { status: 'records', cards: result } : unknown
}
