import {validateCards, lifeDomains} from './memory.js'
const kinds = [
  'want',
  'choice',
  'resource',
  'constraint',
  'style',
  'clarification',
]
export function normalize(session, data) {
  if (!Array.isArray(data?.notes) || data.notes.length > 5)
    throw Error('format')
  const notes = [],
    dropped = []
  for (const n of data.notes) {
    const src = session.words.find((w) => w.id === n?.source)
    // A standalone lookup request is not a new autobiographical claim.
    if(src && /^(?:was (?:war mir|hatte ich|habe ich|wollte ich)|weißt du noch|erinnerst du dich|what (?:did i|was|mattered)|do you remember)[^.!?]*[?](?:\s*(?:schau (?:bitte )?nach|please (?:check|look it up))[.!]?)?$/i.test(src.text.trim())){
      dropped.push('Reine Rückfrage')
      continue
    }
    const clean = (x, size) =>
      typeof x === 'string' &&
      x.length <= size &&
      !!x.trim() &&
      !/[\x00-\x1f]/.test(x)
    if (
      !src ||
      (n.replaces !== undefined &&
        n.replaces !== '' &&
        (session.id !== 'B' ||
          !session.prior?.some((c) => c.id === n.replaces))) ||
      !clean(n.quote, 300) ||
      !src.text.includes(n.quote) ||
      !clean(n.text, 160) ||
      !kinds.includes(n.kind)
    ) {
      dropped.push('Kein gültiger Beleg oder Formatfehler')
      continue
    }
    if (
      (session.id === 'B' &&
        !n.replaces &&
        session.prior?.some(
          (v) =>
            v.text.toLowerCase() === n.text.trim().toLowerCase() ||
            v.quote === n.quote,
        )) ||
      notes.some(
        (v) =>
          v.text.toLowerCase() === n.text.toLowerCase() || v.quote === n.quote,
      )
    ) {
      dropped.push('Doppelter Eintrag')
      continue
    }
    notes.push({
      id: session.id + (notes.length + 1),
      source: src.id,
      replaces: n.replaces || '',
      kind: n.kind,
      domains: Array.isArray(n.domains) ? lifeDomains.filter(d=>n.domains.includes(d)) : [],
      question: !notes.some(v=>v.question) && clean(n.question,140) && n.question.trim().endsWith('?') ? n.question.trim() : '',
      text: n.text.trim(),
      quote: n.quote,
    })
  }
  return {
    notes,
    dropped,
    unreferenced: session.words
      .filter((w) => !notes.some((n) => n.source === w.id))
      .map((w) => w.id),
  }
}
export function approved(session) {
  return validateCards(
    session.notes.flatMap((n, i) => {
      const v = session.grades[i]
      if (v.rating !== 'yes' || !v.share) return []
      return [
        {
          id: n.id,
          kind: n.kind,
          domains: n.domains||[],
          date: session.date,
          scope: 'Gespräch ' + session.id + ' · ' + n.source,
          status: 'confirmed',
          quote: n.quote,
          text: n.text,
          refs: [],
        },
      ]
    }),
  )
}
