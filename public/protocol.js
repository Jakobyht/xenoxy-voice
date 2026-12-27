import { approved, normalize } from './curator.js'
import { lookup, validateCards } from './memory.js'
export function insist(ok) {
  if (!ok) throw Error('Ungültiger Schritt')
}
const short = (x, n = 220) => typeof x === 'string' && x.trim() && x.length <= n
export function sessionFor(id) {
  return {
    id,
    protocol: 'two-calls-v2',
    date: new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Vienna' }),
    phase: 'live',
    words: [],
    reads: [],
    replies: [],
    cost: null,
  }
}
export function logEvents(s, clock = Date.now) {
  let start = clock(),
    stoppedAt = null, pending = null
  return (e) => {
    if (s.phase !== 'live') return
    const ms = () => clock() - start
    if (e.type === 'ready') {
      start = clock()
      s.ready = true
    }
    if(e.type==='speechEnd')stoppedAt=ms()
    if(e.type==='hearing'||e.type==='paused')stoppedAt=null
    if (e.type === 'cost') s.cost = e.usd
    if (e.type === 'words')
      s.words.push({
        id: s.id + 'U' + (s.words.length + 1),
        text: e.text,
        ...(e.nameHint?{nameHint:e.nameHint}:{}),
        ms: ms(),
      })
    if (e.type === 'thinking')
      pending = { turn: e.turn, text: '', ms: ms(), after: s.words.length }
    if (e.type === 'lookup')
      s.reads.push({
        turn: pending?.turn || 0,
        name: e.name,
        ids: e.ids,
        ms: ms(),
        kind: e.kind || null,
        trigger: s.words.at(-1)?.id || null,
      })
    if (e.type === 'caption' && pending) pending.text += e.text
    if (e.type === 'audio' && pending && pending.firstAudio == null)
      {
        pending.firstAudio = ms()
        if(stoppedAt!=null)pending.afterStopMs=pending.firstAudio-stoppedAt
        stoppedAt=null
      }
    if (e.type === 'done' && pending) {
      if (pending.text) s.replies.push(pending)
      pending = null
    }
    if (e.type === 'cut') pending = null
    if (e.type === 'end') {
      s.ms = ms()
      s.reason = e.reason
      s.phase = s.words.length ? 'reference' : 'empty'
    }
  }
}
export function reference(s, points) {
  insist(
    s.phase === 'reference' &&
      Array.isArray(points) &&
      points.length <= 3 &&
      points.every((v) => short(v, 160)) &&
      new Set(points.map((v) => v.trim().toLowerCase())).size === points.length,
  )
  s.points = points
  s.phase = 'prepare'
}
export function grade(s, form, prior = []) {
  insist(
    s.phase === 'review' &&
      Array.isArray(form.grades) &&
      form.grades.length === s.notes.length &&
      Number.isInteger(form.fit) &&
      form.fit >= 1 &&
      form.fit <= 5 &&
      short(form.comment, 500),
  )
  const grades = form.grades.map((g,i) => {
    const correction=g.correction || ''
    if(correction)insist(s.notes[i].kind==='name'&&typeof correction==='string'&&
      /^\p{Lu}[\p{L}'’-]{0,31}$/u.test(correction)&&correction!==s.notes[i].text&&g.rating!=='yes')
    insist(
      ['yes', 'partial', 'wrong'].includes(g.rating) &&
        typeof g.share === 'boolean' &&
        (!g.share || g.rating === 'yes'||correction) &&
        Number.isInteger(g.point) &&
        g.point >= 0 &&
        g.point <= s.points.length,
    )
    return { rating: g.rating, share: g.share, point: g.point,...(correction?{correction}:{}) }
  })
  const matches = grades.filter((g) => g.rating === 'yes')
  const hits = new Set(matches.map((g) => g.point).filter(Boolean)).size
  const score = {
    correct: matches.length,
    total: grades.length,
    hits,
    referenceCount: s.points.length,
    precision: grades.length ? matches.length / grades.length : null,
    coverage: s.points.length ? hits / s.points.length : null,
  }
  const cards = approved({ ...s, grades })
  if (cards.length) validateCards(cards, true)
  const patch = {
    grades,
    cards,
    score,
    fit: form.fit,
    comment: form.comment.trim(),
    insight: ['new','known','off'].includes(form.insight)?form.insight:null,
    phase: 'done',
  }
  score.missingPoints = s.points.filter(
    (_, i) => !matches.some((g) => g.point === i + 1),
  )
  score.supportiveRating = form.fit >= 4
  score.retained = cards.length
  if (s.id === 'A') {
    const eligible = s.points.length === 3 && s.notes.length > 0
    score.outcome = !eligible
      ? 'offen'
      : hits >= 2 &&
          score.precision >= 0.8 &&
          !grades.some((g) => g.rating === 'wrong')
        ? 'erfüllt'
        : 'verfehlt'
    if (
      (s.points.length === 3 && !s.notes.length) ||
      grades.some((g) => g.rating === 'wrong')
    )
      score.outcome = 'verfehlt'
    insist(!form.target || cards.some((c) => c.id === form.target))
    patch.target = form.target || null
  } else {
    const { target, cue, detail, novel, unfounded, opportunity } = form
    const insight = form.insight || 'uncertain'
    insist(['unchanged','clearer','revised','misled','uncertain','new','known','off'].includes(insight))
    patch.insight = insight
    insist(
      [detail, novel, unfounded, opportunity].every(
        (v) => typeof v === 'boolean',
      ) && Number.isInteger(cue),
    )
    const question = s.replies.find((r) => r.turn === cue)
    insist(cue === 0 || question)
    const attempt = s.reads.filter(
      (r) =>
        ['check_evidence', 'recall_context'].includes(r.name) &&
        r.trigger &&
        r.turn === cue &&
        r.ids.includes(target) &&
        question &&
        r.ms <= question.ms,
    )
    const retrieved =
      !!target && prior.some((c) => c.id === target) && !!attempt.length
    patch.check = {
      cue,
      detail,
      novel,
      unfounded,
      opportunity,
      retrieved,
      target,
    }
    score.outcome = unfounded
      ? 'verfehlt'
      : !opportunity || !target || !novel
        ? 'offen'
        : retrieved && detail
          ? 'erfüllt'
          : 'verfehlt'
    insist(
      Array.isArray(form.retire) &&
        form.retire.every((id) => prior.some((c) => c.id === id)),
    )
    const proposed = s.notes
      .filter((n, i) => n.replaces && grades[i].share)
      .map((n) => n.replaces)
    insist(proposed.every((id) => form.retire.includes(id)))
    patch.retire = [...new Set(form.retire)]
    const keep = prior.filter((c) => !patch.retire.includes(c.id))
    const additions = cards.filter(
      (c) =>
        !keep.some(
          (p) =>
            p.text.toLowerCase() === c.text.toLowerCase() ||
            p.quote === c.quote,
        ),
    )
    const current=[...keep,...additions]
    patch.current = validateCards(current,current.length>0)
  }
  Object.assign(s, patch)
}
export function fixture(s, prior) {
  const emit = logEvents(s)
  emit({ type: 'ready' })
  const say = (text) => emit({ type: 'words', text })
  if (s.id === 'A') {
    say('Ich will am Samstag mit meiner Schwester in den Wald gehen.')
    say('Mir geht es vor allem um Zeit zu zweit.')
    say('Am Nachmittag muss ich arbeiten, deshalb geht nur der Vormittag.')
  } else {
    say('Wir hatten über einen Ausflug gesprochen. Was war mir dabei wichtig?')
    emit({ type: 'thinking', turn: 2 })
    const found = lookup(prior, 'recall_context', { kind: 'want' }).cards
    emit({
      type: 'lookup',
      name: 'recall_context',
      kind: 'want',
      ids: found.map((c) => c.id),
    })
    emit({ type: 'thinking', turn: 2 })
    emit({
      type: 'caption',
      text: found.length
        ? 'Du sagtest: „' + found.at(-1).quote + '“ Wie siehst du das heute?'
        : 'Was war dir dabei besonders wichtig?',
    })
    emit({ type: 'done' })
    say(
      'Korrektur, am Samstag habe ich jetzt frei. Wir können auch nachmittags gehen.',
    )
  }
  emit({ type: 'end', reason: 'Fiktiver Probelauf' })
}
export function rehearsal(s) {
  const notes = s.words.map((w, i) => ({
    kind: s.id === 'A' ? ['choice', 'want', 'constraint'][i] : 'clarification',
    text: w.text,
    source: w.id,
    quote: w.text,
  }))
  return {
    ...normalize(s, { notes: s.id === 'A' ? notes : notes.slice(1) }),
    model: 'Vorgefertigte Übungsdaten',
    modelCost: 0,
  }
}

// A direct review has no experiment scores. Keep the two-call experiment intact.
export function reviewOnly(s,grades,prior=[],retire=[]){
  insist(s.phase==='review'&&Array.isArray(grades)&&grades.length===s.notes.length)
  insist(grades.every(g=>typeof g.share==='boolean'&&g.share===(g.rating==='yes')&&!g.correction))
  insist(retire.every(id=>prior.some(c=>c.id===id)))
  const selected=s.notes.filter((_,i)=>grades[i].share)
  insist(selected.every(n=>!n.replaces||retire.includes(n.replaces)))
  const cards=selected.length?approved({...s,grades}):[]
  const keep=prior.filter(c=>!retire.includes(c.id))
  const current=[...keep,...cards.filter(c=>!keep.some(k=>k.text===c.text||k.quote===c.quote))]
  insist(current.filter(c=>c.kind==='name').length<=1)
  if(current.length)validateCards(current,true)
  Object.assign(s,{phase:'done',simple:true,grades,cards,current,retire,
    target:current.find(c=>c.kind!=='name')?.id||current[0]?.id||null})
}
