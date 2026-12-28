import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dialogue,preferredName,hasRelevantSource} from '../public/dialogue.js'
import {normalize,approved} from '../public/curator.js'
import {sessionFor,logEvents,grade} from '../public/protocol.js'
const source=readFileSync('dist/server/index.js','utf8')+'\nexport {bridge,MODEL,config,normalize,inputFor}'
const service=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const en=dialogue()
assert.match(en.open().line,/Mira.*nennen/)
for(const text of ['Hi','Hey Mira!','はい。','Hai!','Hörst du mich?','Can you hear me?', 'I just wanted to test if you can hear me.','Ich wollte nur testen, ob du mich hörst.']){
 const move=dialogue().hear(text)
 assert.equal(move.save,false,text)
 assert.doesNotMatch(move.line,/\?|why|warum/i)
}
assert.equal(en.hear('Hi').save,false)
assert.deepEqual(en.hear('My name is Lena.'),{mode:'invite',name:'Lena',save:true})
assert.equal(en.hear("No, let’s leave that subject. Let’s ask each other better questions.").mode,'pivot')
assert.equal(en.hear("Let's talk about music instead.").mode,'chosen')
assert.equal(en.hear('Let me speak.').quiet,true)
assert.equal(en.hear('We went to a concert.').mode,'listen')
assert.equal(en.hear('Your turn.').mode,'explore')
assert.equal(dialogue().hear('Ich möchte meinen Namen nicht sagen.').mode,'invite')
assert.equal(dialogue().hear('Lena.').name,'Lena')
assert.equal(preferredName('Meine Freundin heißt Lena.',true),'')
assert.equal(preferredName('Ich bin müde.',true),'')
assert.equal(dialogue().hear('Heute am See war es schön.').mode,'explore')
const listen=dialogue()
assert.equal(listen.hear('Hör mir einfach nur zu.').quiet,true)
assert.equal(listen.hear('Ich war am See.').mode,'listen')
assert.equal(listen.hear('Und dann.').mode,'listen')
assert.equal(listen.hear('Was denkst du?').mode,'reflect')
assert.equal(listen.hear('Meine Schwester ist dabei gewesen.').mode,'explore')
assert.equal(listen.hear('Wir hatten endlich wieder Zeit.').mode,'explore')
class Port{
  readyState=1;messages=[];events={}
  on(type,fn){this.events[type]=fn}
  send(data){this.messages.push(JSON.parse(data))}
  emit(event){this.events.message(JSON.stringify(event),false)}
  close(){this.readyState=3}
}
function connect(cards=[],prepared){
 const client=new Port(),up=new Port(),s=sessionFor(cards.length?'B':'A')
 service.bridge(client,up,'',{study:true,rtc:true,cards,prepared,observe:logEvents(s)})
 up.emit({type:'session.created',session:{model:service.MODEL}})
 up.emit({type:'session.updated',session:up.messages.at(-1).session})
 let id=0
 function respond(){
   const response={id:'R'+(++id),status:'completed',output:[]}
   up.emit({type:'response.created',response})
   up.emit({type:'response.done',response})
 }
 function say(text){
   const item_id='U'+(++id)
   for(const action of ['speech_started','speech_stopped','committed'])up.emit({type:'input_audio_buffer.'+action,item_id})
   up.emit({type:'conversation.item.input_audio_transcription.completed',item_id,transcript:text})
 }
 return {client,up,s,respond,say,request:()=>up.messages.at(-1).response}
}
const a=connect()
assert.match(a.request().instructions,/Mira.*nennen/)
a.respond()
a.say('Hi!')
assert.match(a.request().instructions,/Ich höre dich/)
a.respond()
a.say('Ich heiße Lena.')
assert.match(a.request().instructions,/kleinen Erlebnis von heute/)
assert.doesNotMatch(a.request().instructions,/Wunsch|Ziel|Motiv|extern|intern/i)
assert.match(a.request().instructions,/Lena/)
assert.doesNotMatch(a.request().instructions,/Wie war dein Tag|how was your day/i)
a.respond()
a.say('Nein, lass uns das Thema wechseln. Stell mir eine bessere Frage.')
assert.match(a.request().instructions,/Leave the previous subject completely/)
assert.doesNotMatch(a.request().instructions,/Worauf freust|Wie war dein Tag|how was your day/i)
a.respond()
const before=a.up.messages.length
a.say('Hör einfach zu.')
a.say('Heute war ich mit meiner Schwester am See.')
a.say('Das hat mir gefallen.')
assert.equal(a.up.messages.length,before)
a.say('Was denkst du?')
assert.match(a.request().instructions,/grounded observation/)
a.client.emit({type:'end'})
assert.deepEqual(a.s.words.map(w=>w.text),['Ich heiße Lena.','Heute war ich mit meiner Schwester am See.','Das hat mir gefallen.'])
assert.equal(service.inputFor(a.s).turns[0].nameHint,'Lena')
const candidate={source:'AU1',kind:'name',quote:'Ich heiße Lena.',text:'Lena'}
const proposals={notes:[{source:'AU2',kind:'choice',quote:a.s.words[1].text,text:'Am See'},candidate,{...candidate,source:'AU3',text:'Mira',quote:'Das hat mir gefallen.'}]}
const {notes}=normalize(a.s,proposals)
assert.deepEqual(notes,service.normalize(a.s,proposals).notes)
assert.deepEqual(notes.map(n=>n.kind),['name','choice'])
const consent=share=>approved({...a.s,notes,grades:[{rating:'yes',share},{rating:'yes',share:true}]})
const b=connect(consent(true))
assert.match(b.request().instructions,/Preferred name.*Lena/)
assert.equal(b.s.reads[0].trigger,null)
assert.deepEqual(b.up.messages[0].session.tools[0].parameters.properties.kind.enum,['choice'])
b.respond()
b.say('Weißt du noch, was ich mit meiner Schwester gemacht habe?')
assert.equal(b.request().tool_choice.name,'recall_context')
b.up.emit({type:'response.created',response:{id:'lookup'}})
b.up.emit({type:'response.done',response:{id:'lookup',status:'completed',output:[{
  type:'function_call',name:'recall_context',call_id:'1',arguments:JSON.stringify({kind:'name',topic:'Schwester'})
}]}})
assert.deepEqual(b.s.reads.at(-1).ids,['A2'])
b.client.emit({type:'end'})
const c=connect(consent(false))
assert.doesNotMatch(c.request().instructions,/Lena|nennen/)
c.client.emit({type:'end'})
console.log('PASS Mira greeting, audio checks, optional name, open invitation, pivot, quiet, consent, verified note and B greeting')
const tapped=connect()
tapped.respond()
const enabled=tapped.up.messages.length
tapped.client.emit({type:'quietMode',enabled:true})
tapped.say('Ich nehme mir Zeit zum Überlegen.')
assert.equal(tapped.up.messages.length,enabled)
assert.equal(tapped.s.words.length,1)
tapped.client.emit({type:'quietMode',enabled:false})
tapped.say('Was denkst du?')
assert.equal(tapped.up.messages.length,enabled+1)
tapped.client.emit({type:'end'})
assert.equal(dialogue().hear('Bö einfach zu.').quiet,true)
assert.equal(dialogue().hear('Nein, ich heiße Lena.').name,'Lena')
const corrected={...a.s,phase:'review',points:[],notes}
grade(corrected,{grades:[{rating:'wrong',correction:'Nina',share:true,point:0},{rating:'yes',share:false,point:0}],fit:2,comment:'Name falsch',target:'A1'})
assert.equal(corrected.notes[0].text,'Lena')
assert.equal(corrected.cards[0].status,'correction')
assert.equal(corrected.score.correct,1)
const revised=connect(corrected.cards)
assert.match(revised.request().instructions,/Preferred name.*Nina/)
assert.doesNotMatch(revised.request().instructions,/Lena/)
revised.client.emit({type:'end'})
console.log('PASS tap-to-listen, resume and explicit correction of a misheard preferred name')
const exchange=dialogue()
assert.equal(exchange.hear('Lena.').mode,'invite')
assert.equal(exchange.hear('Gut.').mode,'explore')
assert.equal(exchange.hear('Ganz gut.').mode,'pivot')
assert.equal(exchange.hear('Ich weiß nicht.').mode,'listen')
assert.equal(exchange.hear('Mein Bruder kommt zu Besuch.').mode,'explore')
assert.equal(exchange.hear('Mein Bruder kommt zu Besuch.').mode,'pivot')
assert.equal(exchange.hear('Anderes Thema bitte.').mode,'pivot')
const records=consent(true)
assert.equal(hasRelevantSource(records,'Lena.'),null)
assert.equal(hasRelevantSource(records,'Heute habe ich gemalt.'),null)
assert.equal(hasRelevantSource([records[1],records[1]],'Schwester'),null)
const active=connect(records)
active.respond()
active.say('Ich habe meine Schwester wieder gesehen.')
assert.equal(active.request().tool_choice.name,'recall_context')
assert(!active.request().instructions.includes('Am See'))
active.up.emit({type:'response.created',response:{id:'query'}})
active.up.emit({type:'response.done',response:{id:'query',status:'completed',output:[{
  type:'function_call',name:'recall_context',call_id:'1',arguments:JSON.stringify({kind:'choice',topic:'Schwester'})
}]}})
assert.match(active.request().instructions,/previous tool result/)
assert.match(active.request().instructions,/Choose one open question/)
assert.match(active.request().instructions,/Pick one detail/)
assert.match(active.request().instructions,/Let the questions develop/)
assert.deepEqual(active.s.reads.at(-1).ids,['A2'])
active.respond()
active.say('Das stimmt nicht, meine Schwester war gar nicht dabei.')
assert.equal(active.request().tool_choice,'none')
assert.match(active.request().instructions,/withdrawn/)
active.client.emit({type:'end'})
console.log('PASS adaptive depth, adjacent follow-ups, low information, pivot, relevant and unrelated records, correction')

for (const request of ['Frag mich was.', 'Kannst du mir eine Frage stellen?', 'Stell mir tiefere Fragen.', 'Ask me a question.', 'Could you ask me more questions?', 'Go deeper.']){
  const d=dialogue()
  assert.equal(d.hear(request).mode,'explore',request)
  d.hear('Just listen.')
  const move=d.hear(request)
  assert.equal(d.quiet,false,request)
  assert.equal(move.mode,'explore',request)
  assert.equal(move.save,false,request)
}
const questions=connect()
const policy=questions.up.messages[0].session.instructions
const core=policy.split('\n\nYou are Xenoxy')[0]
assert.match(core,/^You are Mira: curious, reflective/)
assert.match(core,/underlying psychological reasons/)
assert.match(core,/Let the questions develop. Skip anything they already answered/)
assert.match(core,/Go deeper only when they give you something specific to explore/)
assert.match(policy,/Never assume a hidden motive/)
assert.match(policy,/Ask one question at a time/)
questions.respond()
for(const phrase of ['Ich heiße Lena.', 'Ich will auftreten.', 'Ja.', 'Was mir fehlt ist der Mut.', 'Gestern habe ich wieder abgesagt.', 'Frag mich was.']){
  questions.say(phrase)
  assert.match(questions.request().instructions,/kurze,? offene Frage/,phrase)
  assert.doesNotMatch(questions.request().instructions,/Keine Gegenfrage/,phrase)
  questions.respond()
}
questions.say('Was denkst du?')
assert.match(questions.request().instructions,/weiterführende Frage/)
questions.respond()
const count=questions.up.messages.length
questions.say('Stell mir keine Fragen mehr.')
questions.say('Ich überlege noch.')
assert.equal(questions.up.messages.length,count)
questions.say('Bitte stell mir wieder Fragen.')
assert.match(questions.request().instructions,/Stell jetzt genau eine kurze, offene Frage/)
assert.equal(questions.up.messages.length,count+1)
questions.respond()
questions.say('Ask me a question.')
assert.match(questions.request().instructions,/Ask exactly one short open question/)
questions.client.emit({type:'end'})
console.log('PASS repeated curiosity, goals, hints, short answers, perspective, stopping and requesting more questions in both languages')

const missed=connect()
assert.equal(missed.up.messages[0].session.max_output_tokens,1024)
const emptyResponse={id:'quiet-model',status:'incomplete',status_details:{reason:'max_output_tokens'},output:[]}
missed.up.emit({type:'response.created',response:emptyResponse})
const requestCount=missed.up.messages.length
missed.up.emit({type:'response.done',response:emptyResponse})
assert.equal(missed.client.messages.at(-1).type,'missedReply')
assert.equal(missed.up.messages.length,requestCount)
missed.say('Frag weiter.')
assert.match(missed.request().instructions,/Stell jetzt genau eine kurze/)
missed.client.emit({type:'end'})
console.log('PASS empty voice output surfaces a recovery hint without an automatic retry')

// Inspect the actual response.create instructions. No generated speech or data leaves the test.
function roundTrip(call,words,rule){
  call.respond()
  call.say(words)
  const prompt=call.request().instructions
  assert.match(prompt,rule,words)
  assert.doesNotMatch(prompt,/12 (?:words|Wörter)|zwölf Wörter|twelve words|Beginne direkt mit dem Fragewort|Begin with the question word/i)
  if(/small moment today|kleinen Erlebnis von heute/.test(prompt)){
    assert.doesNotMatch(prompt,/true motives/)
  }else{
    assert.ok(prompt.startsWith(core),words)
  }
  assert.doesNotMatch(prompt,/autonomy|ambivalence|intrinsisch|extrinsisch|current wish|aktuell.*Wunsch/i)
  return prompt
}
const first=connect()
roundTrip(first,'Ich heiße Lena.',/kleinen Erlebnis von heute/)
roundTrip(first,'Beim Backen mit Paul musste ich lachen.',/what made that particular moment fun/)
roundTrip(first,'Er hat den Teig bis an die Decke geschleudert.',/If the moment is understood/)
roundTrip(first,'Ich möchte dieses Jahr einen Halbmarathon laufen.',/what draws them to it/)
roundTrip(first,'Weil mein Vater will, dass wir zusammen laufen.',/if that person had no opinion/)
roundTrip(first,'Anderes Thema bitte.',/Leave the previous subject/)
first.client.emit({type:'end'})
const second=connect()
roundTrip(second,'My name is Lena.',/one small moment today/)
roundTrip(second,'I want to learn drums because I love the sound.',/let it stand/)
roundTrip(second,'My dad wants a new car.',/Pick one detail/)
second.client.emit({type:'end'})
const abstract=connect(consent(true),{automatic:true,question:'Ist dein Wunsch intrinsisch oder extrinsisch motiviert?',refs:['A2']})
assert.doesNotMatch(abstract.request().instructions,/intrinsisch|extrinsisch/)
assert.match(abstract.request().instructions,/Erlebnis von heute/)
abstract.client.emit({type:'end'})
for(const [month,day,end] of [[11,25,false],[11,28,true],[0,2,false],[6,30,false]]){
  const d=dialogue(false,()=>new Date(2026,month,day))
  d.hear('Lena.')
  assert.equal(d.hear('Gut.').focus,'moment')
  assert.equal(d.hear('Ich war beim Training.').focus,'detail')
  const change=d.hear('Wir haben nachher zusammen gekocht.')
  assert.equal(change.focus,'bridge')
  assert.equal(Boolean(change.yearEnd),end)
  assert.equal(d.hear('Einen Marathon.').focus,'possibleGoal')
}
for(const reset of ['Anderes Thema.', 'Korrektur, so meinte ich das nicht.', 'Ich weiß nicht.', 'Just listen.']){
  const d=dialogue()
  assert.equal(d.hear('I want to sing.').focus,'reason')
  d.hear(reset)
  if(d.quiet)d.hear('Your turn.')
  assert.notEqual(d.hear('My parents want a new sofa.').focus,'choice')
}
assert.equal(dialogue().hear('Ich heiße Lena, ich möchte Klavier lernen.').focus,'reason')
assert.equal(dialogue().hear('Ich möchte Klavier lernen, weil meine Eltern es erwarten.').focus,'choice')
const aim=dialogue()
assert.equal(aim.hear('I want to go to university.').focus,'reason')
assert.equal(aim.hear('My mother expects it of me.').focus,'choice')
console.log('PASS everyday opening, adjacent story, earned depth, plain language, reset, seasonal context and return call')
