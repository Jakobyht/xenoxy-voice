import { transcript } from './transcript.js'
import { sessionFor, fixture, reference as setReference, rehearsal, grade, insist } from './protocol.js'
import { landscape } from './landscape.js'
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
  want: 'Wunsch',
  choice: 'Entscheidung',
  resource: 'Möglichkeit',
  constraint: 'Hürde',
  clarification: 'Klarstellung',
  style: 'Gespräch',
}
let state, busy=false
const live=false
function page(html) {
  $('stage').innerHTML = html
  $('stage').focus({ preventScroll: true })
  scrollTo(0, 0)
  if ($('scene')) landscape($('scene'))
}
window.addEventListener('resize', () => {
  if ($('scene')) landscape($('scene'))
})
const error = (t) => ($('error').textContent = t)
const key='xenoxy.web.trial.v1'
function replay(actions){
  const sessions=[]
  insist(Array.isArray(actions) && actions.length<=8)
  for(const m of actions){
    const s=sessions.at(-1), a=sessions[0]
    if(m.action==='practice'){
      insist((m.id==='A'&&!s)||(m.id==='B'&&a&&s===a&&a.phase==='done'&&a.target))
      const entry=sessionFor(m.id)
      entry.pairId=m.pairId
      entry.date=m.date
      entry.availableCardIds=a?.cards.map(c=>c.id)||[]
      fixture(entry,a?.cards||[])
      sessions.push(entry)
    }else{
      insist(s && s.id===m.id)
      if(m.action==='reference')setReference(s,m.points)
      else if(m.action==='organize'){
        insist(s.phase==='prepare')
        Object.assign(s,rehearsal(s),{phase:'review'})
      }else if(m.action==='grade')grade(s,{...m,target:s.id==='B'?a.target:m.target},a.cards||[])
      else throw Error()
    }
  }
  return {mode:'rehearsal',sessions}
}
function act(action,form={}){
  if(busy)return
  busy=true
  error('')
  try{
    if(action==='erase'){localStorage.removeItem(key);history.replaceState(null,'','/probe-a')}
    const list=JSON.parse(localStorage.getItem(key)||'[]')
    if(!['state','erase'].includes(action))list.push({...form,action,pairId:list[0]?.pairId||crypto.randomUUID(),date:sessionFor('A').date})
    state=replay(list)
    if(list.length)localStorage.setItem(key,JSON.stringify(list))
    if(action==='grade'&&state.sessions[0]?.target)history.replaceState(null,'','/probe-b')
    $('badge').textContent='Übung · fiktiv'
    render()
  }catch{
    error('Schritt fehlgeschlagen. Prüfe, ob dieser Browser lokalen Speicher erlaubt.')
    $('files').innerHTML=btn('reset','Übung zurücksetzen','danger')
    on('reset',()=>{if(confirm('Übungsdaten löschen?'))act('erase')})
  }finally{busy=false}
}
window.addEventListener('storage',e=>{if(e.key===key)act('state')})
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
        'Beide Datensätze in diesem Browser löschen? Eigene Exporte bleiben bestehen.',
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
          (r) => '<p><b>Antwort ' + r.turn + '</b> · ' + esc(r.text) + '</p>',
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
        names[c.kind] +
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
    (s.insight ? '<p>Eigene Einschätzung · ' + ({unchanged:'Nichts Neues',clearer:'Etwas ist klarer',revised:'Neue Sicht',misled:'Unterstellung',uncertain:'Noch offen'})[s.insight] + '</p>' : '') +
    (m.missingPoints.length
      ? '<p>Ausgelassen oder ungenau · ' +
        m.missingPoints.map(esc).join(' · ') +
        '</p>'
      : '') +
    '<p>' +
    esc(s.comment) +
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
function start(id) {
  const a = state.sessions[0],
    again = id === 'B'
  page(
    caption(again ? 'B · Zweites Gespräch' : 'A · Erstes Gespräch') +
      (again
        ? '<h1>Was bleibt vom ersten Gespräch?</h1>' +
          summary(a) +
          '<p>Deine Zielkarte ist ' +
          a.target +
          '. ' +
          'Sprich das Thema von A an, ohne den Inhalt der Zielkarte zu verraten. Zum Beispiel „Was war mir bei der Sache vom letzten Mal wichtig?“ Wechsle später das Thema. Bei einer falschen Deutung kannst du mit „Korrektur“ beginnen.</p><h2>Freigegebene Karten</h2><p>Nur diese Karten sind abrufbar. Welche du als Testziel gewählt hast, bleibt dem Modell verborgen.</p>' +
          cardList(a.cards)
        : '<h1>Zwei Gespräche, eine Erinnerung</h1><p>Spiele ein Beispiel über einen Waldspaziergang durch. Xenoxy beginnt ohne Vorwissen. Erst nach dem Gespräch vergleichst du deine Sicht mit den entstandenen Notizen.</p><canvas id="scene" aria-hidden="true"></canvas>' +
          details(
            'Wie der Versuch funktioniert',
            '<p>Vor der Zusammenfassung hältst du bis zu drei Kernpunkte fest. A soll mindestens zwei von drei Punkten treffen und mindestens 80 % seiner Aussagen vollständig richtig wiedergeben. Keine falsche Behauptung darf enthalten sein. In B zählt nur ein belegter, passender Rückgriff, bevor du das Detail selbst verrätst.</p><p>Passt die Dokumentation zu dir? Hat die Anschlussfrage dir geholfen, etwas besser zu verstehen? Beides bewertest du mit eigenen Worten und ergänzend auf einer Skala von 1 bis 5.</p>',
          )) +
      '<p>Die Antworten sind vorgegeben. Kein Mikrofon, kein Modellaufruf.</p>' +
      btn('start', 'Beispiel ' + id + ' durchspielen'),
  )
  on('start',()=>act('practice',{id}))
}
function reference(s) {
  page(
    caption('Gespräch ' + s.id + ' · Mikrofon aus') +
      '<h1>Was sollte bleiben?</h1><p>Welche drei Dinge soll Xenoxy aus deinen Worten mitnehmen? Gib nur an, was du wirklich gesagt hast. Bei weniger als drei Kernpunkten bleibt der Abdeckungstest offen. Kein Modell sieht diese Liste.</p>' +
      (live
        ? ''
        : '<p class="hint">Die Beispielpunkte sind vorausgefüllt. Du kannst sie ändern.</p>' +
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
      btn('lock', 'Vergleichsliste festhalten'),
  )
  const examples=s.id==='A'?['Waldspaziergang mit der Schwester','Zeit zu zweit','Nur vormittags möglich']:['Samstag ist jetzt auch nachmittags möglich']
  examples.forEach((v,i)=>$('p'+(i+1)).value=v)
  on('lock', () =>
    act('reference', {
      id: s.id,
      points: [1, 2, 3].map((i) => $('p' + i).value.trim()).filter(Boolean),
    }),
  )
}
function prepare(s) {
  page(
    caption('Gespräch ' + s.id + ' · Nachbereitung') +
      '<h1>Gespräch prüfen</h1><p>Nur deine Worte gelten als Beleg. Die erzeugten Antworten von Xenoxy liefern Kontext und können auch Teile enthalten, die du unterbrochen hast. Prüfe vor der Freigabe den Wortlaut.</p>' +
      transcript(s)
        .map(
          (t) =>
            '<blockquote>' +
            (t.role === 'user' ? 'Du · ' + esc(t.id) : 'Xenoxy') +
            '<br>' +
            esc(t.text) +
            '</blockquote>',
        )
        .join('') +
      (s.id === 'B'
        ? '<h2>Bisherige Dokumentation</h2><p>Im echten Versuch prüft das Textmodell die freigegebenen Karten aus A auf Änderungen. Erst deine Bestätigung übernimmt die Vorschläge.</p>' +
          cardList(state.sessions[0].cards)
        : '') +
      btn('organize','Beispieldokumentation ansehen'),
  )
  on('organize',()=>act('organize',{id:s.id}))
}
function review(s) {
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
            caption(n.id + ' · ' + names[n.kind]) +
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
        : 'Welche Frage hat etwas geklärt? Was dachtest du vorher, was jetzt? „Nichts Neues“ ist eine gültige Antwort.') +
      '<textarea id="comment" rows="3" maxlength="500"></textarea></label>' +
      (first ? '' : select('insight', 'Was hat sich an deinem Verständnis geändert?', opt('unchanged','Nichts Neues') + opt('clearer','Etwas Bekanntes ist klarer') + opt('revised','Ich sehe es jetzt anders') + opt('misled','Die Frage hat mir etwas unterstellt') + opt('uncertain','Noch offen'))) +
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
      btn(
        'grade',
        first ? 'Auswerten und B vorbereiten' : 'Beide Versuche auswerten',
      ),
  )
  const fill=document.createElement('button')
  fill.textContent='Beispielbewertung einsetzen'
  $('stage').querySelector('h1').after(fill)
  fill.onclick=()=>{
    s.notes.forEach((n,i)=>{
      $('rating'+i).value='yes'
      $('rating'+i).onchange()
      $('point'+i).value=s.points[i]?String(i+1):'0'
      $('share'+i).checked=true
    })
    options()
    $('fit').value='4'
    $('comment').value=first?'Beispiel · Die Zeit zu zweit erklärt den Wunsch.':'Beispiel · Die Zeit zu zweit war mir schon vorher wichtig. Die Frage hat daran erinnert.'
    if(first)$('target').value='A2'
    else{
      const used=state.sessions[0].target==='A2'
      $('cue').value=used?'2':'0'
      $('opportunity').checked=$('novel').checked=true
      $('detail').checked=used
      $('insight').value='unchanged'
      if($('retireA3'))$('retireA3').checked=true
    }
    $('grade').scrollIntoView({block:'center'})
  }
  function options() {
    if (!first) return
    const old = $('target').value
    $('target').innerHTML =
      opt('', 'Keine Zielkarte · nur A auswerten') +
      s.notes
        .map((n, i) =>
          $('share' + i).checked ? opt(n.id, n.id + ' · ' + n.text) : '',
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
    rating.onchange = () => {
      share.disabled = rating.value !== 'yes'
      if (share.disabled) share.checked = false
      options()
    }
    $('point' + i).value = '0'
  })
  options()
  on('grade', () => {
    const grades = s.notes.map((n, i) => ({
      rating: $('rating' + i).value,
      share: $('share' + i).checked,
      point: Number($('point' + i).value),
    }))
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
          insight: $('insight').value || 'uncertain',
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
      fit: Number($('fit').value),
      comment: $('comment').value,
      ...extra,
    })
  })
}
function render() {
  files()
  const s = state.sessions.at(-1)
  const a = state.sessions[0]
  if (location.pathname === '/probe-a' && a?.phase === 'done' && a.target) {
    page(
      caption('A · Erstes Gespräch') +
        '<h1>Deine Dokumentation aus A</h1>' +
        summary(a) +
        cardList(a.cards) +
        btn('toB', 'Zu Gespräch B'),
    )
    on('toB', () => location.assign('/probe-b'))
    return
  }
  if (
    location.pathname === '/probe-b' &&
    (!s || (s.id === 'A' && (s.phase !== 'done' || !s.target)))
  ) {
    page(
      caption('B · Zweites Gespräch') +
        '<h1>Zuerst Gespräch A abschließen</h1><p>Das zweite Gespräch beginnt, sobald du die Dokumentation aus A geprüft, mindestens eine Karte freigegeben und einen Prüfstein gewählt hast. Danach kannst du diesen Link erneut öffnen.</p>' +
        btn('toA', 'Zu Gespräch A') +
        btn('refresh', 'Stand prüfen', ''),
    )
    on('toA', () => location.assign('/probe-a'))
    on('refresh', () => act('state'))
    return
  }
  if (!s) return start('A')
  if (s.id === 'B' || (s.phase === 'done' && s.target))
    history.replaceState(null, '', '/probe-b')
  if (s.phase === 'reference') return reference(s)
  if (s.phase === 'prepare') return prepare(s)
  if (s.phase === 'review') return review(s)
  if (s.phase === 'done' && s.id === 'A' && s.target) return start('B')
  if (s.phase === 'done')
    return page(
      caption('Auswertung') +
        '<h1>' +
        (s.id === 'A'
          ? 'Keine Zielkarte freigegeben'
          : 'Zwei Gespräche im Vergleich') +
        '</h1>' +
        state.sessions.map(summary).join('') +
        '<h2>Aktuelle Fassung</h2>' +
        (cardList(s.current || s.cards) || '<p>Keine bestätigten Karten.</p>') +
        '<p class="hint">Für spätere Vergleiche kannst du die Datensätze unten getrennt sichern. Die Schwellen sind Testkriterien für diesen einen Durchlauf.</p>',
    )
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
act('state')
