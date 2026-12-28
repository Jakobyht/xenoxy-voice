// Pick the conversational move before requesting speech. A null line with
// mode "listen" deliberately creates no response, even after a long pause.
const plain=text=>text.toLowerCase().replace(/[’]/g,"'").replace(/[.,!?。！？…:;–—„“”"]/g,' ').replace(/\s+/g,' ').trim()
const hello=/^(?:(?:hi|hai|はい|hey|hallo|hello|servus|moin|grüß dich|guten (?:tag|morgen|abend)|hallo zusammen|na|test|testing|eins zwei drei|one two three)(?: (?:mira|there|xenoxy))?\s*)+$/
const sound=/^(?:(?:hi|hallo|hey|hello|mira|ok|okay) )*(?:(?:can you hear me|are you there|bist du da|do you hear me|hörst du mich|kannst du mich hören|ist das mikrofon an)(?: (?:gut|jetzt|now|okay|ok))?|(?:ich )?(?:wollte |will )?(?:doch )?(?:nur |bloß )?(?:mal |kurz )?(?:testen|prüfen|schauen)(?: ob du mich hörst| ob du mich hören kannst| ob das geht)?|(?:i )?(?:just )?(?:(?:was|wanted to|am|want to) )?(?:just )?(?:test|check|testing|checking)(?: (?:that|if|whether) (?:you (?:can |could )?hear|(?:he|she|it) (?:can |could )?hear(?:s)?) me)?|mic check|mikrofontest)$/
const change=/(?:lass uns (?:stattdessen |lieber )über|let's (?:instead )?talk about|ask me about|\b(?:leave|drop|skip|change|switch|move on from) (?:it|this|that|the)(?: (?:subject|topic|alone))?\b|\b(?:different|better|another|other|new) (?:question|topic|subject)|\b(?:move on|let's (?:talk about something else|move on)|don't (?:want to )?talk about (?:it|that)|stop asking|next question)\b|(?:lass(?:en wir)? (?:uns )?(?:das|dieses|dies|es|mal) (?:thema|sein|ruhen|gut sein|liegen|beiseite)|(?:anderes|neues|nächstes) thema|thema (?:wechseln|wechsel|beenden|ruhen lassen|sein lassen|gut sein lassen)|themenwechsel|(?:andere|bessere|nächste|eine andere) frage|frag (?:mich )?(?:lieber )?(?:etwas|was) anderes|(?:über )?(?:etwas|was) anderes (?:sprechen|reden)|(?:nicht|will nicht|möchte nicht) (?:mehr )?(?:darüber|drüber) (?:reden|sprechen)|darüber (?:will|möchte) ich nicht (?:reden|sprechen)|lass gut sein|hör auf (?:zu )?(?:fragen|bohren)))/
const listen=/^(?:(?:bitte|okay|ok|please|no|nein) )*(?:hör (?:(?:mir|bitte|erst mal|erstmal|einfach|nur|mal) )*zu|lass mich (?:erst mal |einfach |bitte )?(?:ausreden|reden|erzählen|sprechen)|keine (?:weiteren )?fragen|(?:just )?listen(?: to me)?|let me (?:talk|speak|finish)|no (?:more )?questions|don't ask(?: me)?(?: any)?(?: questions)?)\b/
const resume=/^(?:okay |ok |bitte |please )*(?:deine meinung|was (?:denkst|meinst) du(?: dazu)?|du (?:darfst|kannst) (?:jetzt |wieder )*(?:fragen|sprechen|antworten|reden)|frag mich was|weiter|what do you think(?: about (?:that|it))?|your turn|go ahead|you can (?:talk|speak|respond|ask)(?: now| again)?)$/
// Direct invitations to ask are controls, even when transcribed with a question mark.
const inviteQuestions=/^(?:(?:mira|bitte|okay|ok|jetzt|please|can you|could you|would you|kannst du|würdest du|du darfst|du kannst|ich möchte dass du|i want you to) )*(?:ask me(?:$| (?!about\b|another\b|a different\b))|keep asking|go deeper|dig deeper|frag(?:e)? (?:mich|weiter|nach)|frag tiefer|bohr nach|stell(?:e)? (?:mir )?(?!(?:eine )?(?:andere|nächste|bessere) frage)(?:\S+ ){0,5}fragen?\b|mir (?:\S+ ){0,4}fragen? (?:stellen|stellst)|mich (?:weiter )?fragen)/
const declineName=/^(?:(?:danke|bitte|lieber|nein|no) )*(?:anonym|ohne namen|kein name|lieber nicht|nein|no|no name|anonymous|pass|skip|i'd rather not|.*(?:meinen namen|my name).*(?:nicht|sagen|teilen|private)|i (?:don't want to|won't) (?:share|give|say|tell).*name)$/
const filler=/^(?:äh+m?|hm+|mhm+|uh+|um+|also|naja|nun ja|well|hmm+|so|ja|yeah|okay|ok|aha|ach so|genau|right|danke|thanks|nichts|nothing|keine ahnung|weiß nicht|ich weiß nicht|i don't know)$/
export function preferredName(text,invited=false){
  const clean=text.trim().replace(/^(?:nein|korrektur|no|correction)[,.! ]+/i,'').replace(/^(?:hallo|hi|hey|hello|servus)[,!. ]+/i,'').replace(/[.!? ]+$/,'')
  const intro=clean.match(/^(?:ich hei(?:ße|sse)|mein name ist|nenn mich(?: bitte)?|du kannst mich|my name is|call me|you can call me|i'm|ich bin)\s+([\p{L}][\p{L}'’-]{0,31})(?=\s+nennen|[,.!]|$|\s+(?:und|and)\s)/iu)
  const name=intro?.[1]||(invited?clean:'')
  if(!/^\p{Lu}[\p{L}'’-]{0,31}$/u.test(name)||hello.test(plain(name))||filler.test(plain(name))||declineName.test(plain(name))||
    /^(?:nope|gut|super|schlecht|heute|müde|fertig|bereit|test|schön|good|fine|great|tired|sorry|warum|why|was|what|weiter|stopp|pause|warte|klar|englisch|deutsch|english|german|privat|spielen|zuhören|sprechen)$/i.test(name))return ''
  return name
}
// Short-lived cues for the next question only. Never store these as facts.
// A completed turn alone is no evidence for a deeper interpretation.
const statedAim=/\b(?:ich (?:will|möchte|würde (?:gern|gerne)|wünsche mir)|mein (?:größtes |wichtigstes )?(?:ziel|vorsatz) ist|i (?:want to|hope to|would like to)|i'd (?:love|like) to|my (?:main )?goal is) (?!nicht\b|nur (?:testen|mal hören)\b|just (?:test|check)\b)\S+/
const explanation=/\b(?:weil|damit|denn ich|um .+ zu|das bedeutet mir|mir ist wichtig|because|so (?:that )?i|it matters to me) \S+/
const otherExpectation=/\b(?:(?:eltern|mutter|vater|mama|papa|alle|andere|familie|freunde) (?:(?:das |es |das von mir |es von mir )?(?:will|wollen|möchte|möchten|erwarten|erwartet)|sagen|sagt|finden|findet)|(?:parents|mother|father|dad|mom|mum|everyone|others|friends|family) (?:wants?|expects?|says?|thinks?)|von mir erwartet|beeindrucken|expected of me|impress (?:them|my))\b/
const newThread=/^(?:korrektur|das stimmt nicht|das ist falsch|that's wrong|correction|that isn't true|übrigens|by the way|eigentlich doch nicht|ich habe es mir anders überlegt|i changed my mind)\b/
function nextFocus(last,s,thin){
  if(thin)return 'moment'
  if(newThread.test(s))return 'detail'
  const aim=statedAim.test(s)
  const explained=explanation.test(s)
  const others=otherExpectation.test(s)
  // Limit the link to an earlier goal to the very next substantive answer.
  if(aim){
    if(others&&explained)return 'choice'
    return explained?'example':'reason'
  }
  if(last==='bridge')return explained?'detail':'possibleGoal'
  if(last==='reason')return others?'choice':'example'
  if(last==='detail')return 'bridge'
  return 'detail'
}
export function dialogue(returning=false,now=()=>new Date()){
  let focus=''
  function follow(s,thin){
    focus=nextFocus(focus,s,thin)
    const date=now()
    const yearEnd=focus==='bridge'&&date.getMonth()===11&&date.getDate()>=26
    return {focus,...(yearEnd?{yearEnd:true}:{})}
  }
  let invited=!returning, quiet=false, greeted=false, lang='de'
  let previous='', lastThin=false
  const line=(de,en)=>({mode:'line',line:lang==='en'?en:de,save:false})
  const silent=(save=false)=>({mode:'listen',save})
  return {
    get quiet(){return quiet},
    setQuiet(value){if(value)focus='';quiet=value},
    get language(){return lang},
    open(name){
      if(!returning)return line('Hi, ich bin Mira. Wie darf ich dich nennen?','Hi, I’m Mira. What should I call you?')
      return {mode:'return',save:false,name}
    },
    hear(text){
      const s=plain(text)
      if(/\b(?:hello|i|i'm|my|you|your|it's|let's|let|we|please|english|today|me|this|that|what|how)\b/.test(s))lang='en'
      if(/\b(?:ich|wir|mir|du|mich|mein|bitte|deutsch|heute|hallo|wie|heiße|heisse)\b/.test(s))lang='de'
      if(listen.test(s)||/^(?:\p{L}{1,5} )?(?:einfach|nur|einfach nur) zu$/u.test(s)){
        focus='';quiet=true
        return {...silent(),quiet:true}
      }
      if(/^(?:please |bitte )?(?:stop asking|hör auf (?:zu )?(?:fragen|bohren)|frag mich (?:bitte )?(?:nichts|nicht weiter)|stell mir (?:bitte )?keine fragen|don't ask me anything)\b/.test(s)){
        focus='';quiet=true
        return {...silent(),quiet:true}
      }
      if(newThread.test(s))focus=''
      if(!change.test(s)&&inviteQuestions.test(s)&&!/(?:\bnicht\b|\bkeine?\b|\bnothing\b|\bdo not\b)/.test(s)){
        focus='';invited=false;quiet=false;lastThin=false;previous=''
        return {mode:'explore',save:false}
      }
      if(quiet){
        if(!resume.test(s)&&!change.test(s))return {...silent(!hello.test(s)&&!sound.test(s)&&!filler.test(s)),quiet:true}
        quiet=false; invited=false
        if(resume.test(s))return {mode:/^(?:.* )?(?:deine meinung|was (?:denkst|meinst) du(?: dazu)?|what do you think(?: about (?:that|it))?)$/.test(s)?'reflect':'explore',save:false}
      }
      if((invited&&declineName.test(s))||/^(?:skip|pass|weiter|überspringen|next question)$/.test(s)&&invited){
        invited=false
        return {mode:'invite',save:false}
      }
      if(change.test(s)||/^(?:skip|pass|weiter|überspringen|enough|i'd rather not)$/.test(s)){
        focus='';invited=false;previous='';lastThin=false
        if(/(?:keine fragen|stop asking|no (?:more )?questions)/.test(s))return silent()
        if(/(?:talk about|ask me about|lieber über|stattdessen über|reden wir über) (?!something else|was anderes|etwas anderes|that|this|it|das thema)\S+/.test(s)){
          return {mode:'chosen',save:false}
        }
        return {mode:'pivot',save:false}
      }
      if(hello.test(s)||sound.test(s)){
        if(greeted)return silent()
        greeted=true
        return line('Hi! Ich höre dich.','Hi! I can hear you.')
      }
      if(/^(?:ich weiß nicht|weiß nicht|keine ahnung|nichts|nothing|i don't know|not really|not much|nicht wirklich|eigentlich nichts|mehr gibt es dazu nicht|das war's dazu|that's about it|that's all about that)$/.test(s)){
        invited=false
        focus=''
        if(lastThin)return silent()
        lastThin=true
        return {mode:'pivot',save:false}
      }
      if(s==='nein danke'||s==='no thanks'){focus='';return silent()}
      if(/^(?:ja|ja genau|genau|nein|yes|no|exactly|yeah|right)$/.test(s)){
        focus=''
        if(lastThin)return {mode:'pivot',save:false}
        lastThin=true;invited=false
        return {mode:'explore',save:false}
      }
      if(!s||filler.test(s)||/^(?:und|and|aber|because|weil|eigentlich|ich meine|i mean)$/.test(s))return silent()
      if(/^(?:wie (?:heißt du|ist dein name)|what(?:'s| is) your name|who are you|wer bist du)$/.test(s))
        return line('Ich bin Mira, die KI von Xenoxy.','I’m Mira, Xenoxy’s AI.')
      const name=preferredName(text,invited)
      const introduction=invited
      invited=false
      if(name && !statedAim.test(s) && !/\b(?:und|and)\b/i.test(s) && !/[.!?]\s+\p{L}/u.test(text.trim())){
        return {mode:introduction?'invite':'correctName',save:true,name}
      }
      if(/(?:\b(?:und dann|und|aber|weil|also dann|zum beispiel|weil ich|and|but|because|and then|for example)|\.\.\.|…)$/i.test(text.trim().replace(/[,.!?]$/,'')))return silent(true)
      if(/\?$/.test(text.trim())||/^(?:was (?:ist|soll|meinst|denkst|kann)|wie (?:ist|kann|soll|würdest)|warum (?:ist|soll|kann)|what (?:is|do|should|can)|how (?:can|do|should)|why (?:do|is|should)|tell me |erzähl mir )/.test(s))return {mode:'answer',save:true}
      const repeated=previous===s
      previous=s
      const thin=/^(?:gut|ganz gut|super|schön|ganz schön|ganz normal|okay soweit|good|great|pretty good|fine|not bad|same as usual|wie immer|nicht viel)$/.test(s)
      const exhausted=repeated||(lastThin&&thin)
      lastThin=thin
      if(exhausted){focus='';return {mode:'pivot',save:false}}
      return {mode:thin&&introduction?'invite':'explore',save:true,...follow(s,thin),...(name?{name}:{})}
    }
  }
}

// A small approved packet, never the whole archive. Only distinctive literal
// overlaps can suggest a lookup. A tie is left to the speaker/model.
const commonplace=new Set(('heute gestern gerade immer wieder meine meiner meinen meinem diese dieser dieses einem einen etwas wollte möchte wichtig nicht wirklich schon eigentlich einmal haben hatte werden wurde einfach vielleicht sagen machen zusammen letzte letzten letztes today yesterday about where there things still really doing wanted important would could should again because going being their while after before').split(' '))
export function hasRelevantSource(cards,text){
  const words=t=>new Set((t.toLowerCase().normalize('NFC').match(/[\p{L}]{5,}/gu)||[]).filter(w=>!commonplace.has(w)))
  const cue=words(text)
  const matches=[]
  for(const card of cards){
    if(!['source','confirmed','correction'].includes(card.status)||['name','style','open','motive'].includes(card.kind))continue
    const overlap=[...words(card.quote)].filter(w=>cue.has(w)&&w.length<=80)
    if(overlap.length)matches.push({kind:card.kind,topic:overlap.sort((a,b)=>b.length-a.length)[0],score:overlap.length})
  }
  matches.sort((a,b)=>b.score-a.score)
  if(!matches.length||matches[0].score===matches[1]?.score)return null
  const {kind,topic}=matches[0]
  return {kind,topic}
}
