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
assert.equal(en.hear('Your turn.').mode,'reflect')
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
function connect(cards=[]){
 const client=new Port(),up=new Port(),s=sessionFor(cards.length?'B':'A')
 service.bridge(client,up,'',{study:true,rtc:true,cards,observe:logEvents(s)})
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
assert.match(a.request().instructions,/easy, open invitation/);assert.match(a.request().instructions,/Lena/)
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
assert.equal(exchange.hear('Gut.').mode,'invite')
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
assert.deepEqual(active.s.reads.at(-1).ids,['A2'])
active.respond()
active.say('Das stimmt nicht, meine Schwester war gar nicht dabei.')
assert.equal(active.request().tool_choice,'none')
assert.match(active.request().instructions,/withdrawn/)
active.client.emit({type:'end'})
console.log('PASS adaptive depth, adjacent follow-ups, low information, pivot, relevant and unrelated records, correction')
