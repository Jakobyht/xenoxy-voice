// Pick the conversational move before requesting speech. A null line with
// mode "listen" deliberately creates no response, even after a long pause.
const plain=text=>text.toLowerCase().replace(/[’]/g,"'").replace(/[.,!?。！？…:;–—„“”"]/g,' ').replace(/\s+/g,' ').trim()
const hello=/^(?:(?:hi|hai|はい|hey|hallo|hello|servus|moin|grüß dich|guten (?:tag|morgen|abend)|hallo zusammen|na|test|testing|eins zwei drei|one two three)(?: (?:mira|there|xenoxy))?\s*)+$/
const sound=/^(?:(?:hi|hallo|hey|hello|mira|ok|okay) )*(?:(?:can you hear me|are you there|bist du da|do you hear me|hörst du mich|kannst du mich hören|ist das mikrofon an)(?: (?:gut|jetzt|now|okay|ok))?|(?:ich )?(?:wollte |will )?(?:doch )?(?:nur |bloß )?(?:mal |kurz )?(?:testen|prüfen|schauen)(?: ob du mich hörst| ob du mich hören kannst| ob das geht)?|(?:i )?(?:just )?(?:(?:was|wanted to|am|want to) )?(?:just )?(?:test|check|testing|checking)(?: (?:that|if|whether) (?:you (?:can |could )?hear|(?:he|she|it) (?:can |could )?hear(?:s)?) me)?|mic check|mikrofontest)$/
const change=/(?:lass uns (?:stattdessen |lieber )über|let's (?:instead )?talk about|ask me about|\b(?:leave|drop|skip|change|switch|move on from) (?:it|this|that|the)(?: (?:subject|topic|alone))?\b|\b(?:different|better|another|other|new) (?:question|topic|subject)|\b(?:move on|let's (?:talk about something else|move on)|don't (?:want to )?talk about (?:it|that)|stop asking|next question)\b|(?:lass(?:en wir)? (?:uns )?(?:das|dieses|dies|es|mal) (?:thema|sein|ruhen|gut sein|liegen|beiseite)|(?:anderes|neues|nächstes) thema|thema (?:wechseln|wechsel|beenden|ruhen lassen|sein lassen|gut sein lassen)|themenwechsel|(?:andere|bessere|nächste|eine andere) frage|frag (?:mich )?(?:lieber )?(?:etwas|was) anderes|(?:über )?(?:etwas|was) anderes (?:sprechen|reden)|(?:nicht|will nicht|möchte nicht) (?:mehr )?(?:darüber|drüber) (?:reden|sprechen)|darüber (?:will|möchte) ich nicht (?:reden|sprechen)|lass gut sein|hör auf (?:zu )?(?:fragen|bohren)))/
const listen=/^(?:(?:bitte|okay|ok|please|no|nein) )*(?:hör (?:(?:mir|bitte|erst mal|erstmal|einfach|nur|mal) )*zu|lass mich (?:erst mal |einfach |bitte )?(?:ausreden|reden|erzählen|sprechen)|keine (?:weiteren )?fragen|(?:just )?listen(?: to me)?|let me (?:talk|speak|finish)|no (?:more )?questions|don't ask(?: me)?(?: any)?(?: questions)?)\b/
const resume=/^(?:okay |ok |bitte |please )*(?:deine meinung|was (?:denkst|meinst) du(?: dazu)?|du (?:darfst|kannst) (?:jetzt |wieder )*(?:fragen|sprechen|antworten|reden)|frag mich was|weiter|what do you think(?: about (?:that|it))?|your turn|go ahead|you can (?:talk|speak|respond|ask)(?: now| again)?)$/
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
export function dialogue(returning=false){
  let invited=!returning, dayAsked=returning, quiet=false, greeted=false, changes=0, followUps=0, lang='de'
  const line=(de,en)=>({mode:'line',line:lang==='en'?en:de,save:false})
  const day=()=>{dayAsked=true;return line('Wie war dein Tag bisher?','How’s your day been going?')}
  const silent=(save=false)=>({mode:'listen',save})
  return {
    get quiet(){return quiet},
    setQuiet(value){quiet=value},
    get language(){return lang},
    open(name){
      if(!returning)return line('Hi, ich bin Mira. Wie darf ich dich nennen?','Hi, I’m Mira. What should I call you?')
      return line(name?'Hi, '+name+'! Wie geht’s dir heute?':'Hi, schön, dich zu hören. Wie geht’s dir heute?','')
    },
    hear(text){
      const s=plain(text)
      if(/\b(?:hello|i|i'm|my|you|your|it's|let's|let|we|please|english|today|me|this|that|what|how)\b/.test(s))lang='en'
      if(/\b(?:ich|wir|mir|du|mich|mein|bitte|deutsch|heute|hallo|wie|heiße|heisse)\b/.test(s))lang='de'
      if(listen.test(s)||/^(?:\p{L}{1,5} )?(?:einfach|nur|einfach nur) zu$/u.test(s)){
        quiet=true
        return {...silent(),quiet:true}
      }
      if(quiet){
        if(!resume.test(s)&&!change.test(s))return {...silent(!hello.test(s)&&!sound.test(s)&&!filler.test(s)),quiet:true}
        quiet=false; invited=false
        if(resume.test(s))return {mode:'reflect',save:false}
      }
      if((invited&&declineName.test(s))||/^(?:skip|pass|weiter|überspringen|next question)$/.test(s)&&invited){
        invited=false
        return day()
      }
      if(change.test(s)||/^(?:skip|pass|weiter|überspringen|enough|i'd rather not)$/.test(s)){
        invited=false;followUps=0
        if(/(?:keine fragen|stop asking|no (?:more )?questions)/.test(s))return silent()
        if(/(?:talk about|ask me about|lieber über|stattdessen über|reden wir über) (?!something else|was anderes|etwas anderes|that|this|it|das thema)\S+/.test(s)){
          changes++
          return {mode:'pivot',save:false}
        }
        if(changes++===0)return line('Klar. Worauf freust du dich gerade?','Sure. What are you looking forward to?')
        if(changes===2)return line('Was möchtest du mir erzählen?','What would you like to talk about?')
        return silent()
      }
      if(hello.test(s)||sound.test(s)){
        if(greeted && !dayAsked && !returning)return day()
        if(greeted)return silent()
        greeted=true
        return line('Hi! Ich höre dich.','Hi! I can hear you.')
      }
      if(s==='ja genau'||s==='nein danke'||s==='no thanks'||s==='not really'||s==='not much'||s==='nicht wirklich'||s==='eigentlich nichts')return silent()
      if(!s||filler.test(s)||/^(?:und|and|aber|because|weil|eigentlich|ich meine|i mean)$/.test(s))return silent()
      if(/^(?:wie (?:heißt du|ist dein name)|what(?:'s| is) your name|who are you|wer bist du)$/.test(s))
        return line('Ich bin Mira, die KI von Xenoxy.','I’m Mira, Xenoxy’s AI.')
      const name=preferredName(text,invited)
      const introduction=invited
      invited=false
      if(name && !/\b(?:und|and)\b/i.test(s) && !/[.!?]\s+\p{L}/u.test(text.trim())){
        const greeting=!dayAsked&&introduction?line('Freut mich, '+name+'. Wie war dein Tag bisher?','Nice to meet you, '+name+'. How’s your day been going?'):line('Alles klar, '+name+'.','Okay, '+name+'.')
        dayAsked=true
        return {...greeting,save:true,name}
      }
      if(/(?:\b(?:und dann|und|aber|weil|also dann|zum beispiel|weil ich|and|but|because|and then|for example)|\.\.\.|…)$/i.test(text.trim().replace(/[,.!?]$/,'')))return silent(true)
      if(/\?$/.test(text.trim())||/^(?:was |wie |warum |what |how |why |tell me |erzähl |frag mich |ask me )/.test(s))return {mode:'answer',save:true}
      if(/^(?:gut|ganz gut|ganz okay|super|schön|ganz schön|ganz normal|okay soweit|good|great|pretty good|fine|not bad)$/.test(s)&&!followUps){
        followUps++
        return {...line('Was hat dir heute gefallen?','What did you enjoy today?'),save:true}
      }
      // Leave space after a follow-up. Never stack probes as the default.
      const mode=followUps++%2===0?'explore':'reflect'
      return {mode,save:true,...(name?{name}:{})}
    }
  }
}
