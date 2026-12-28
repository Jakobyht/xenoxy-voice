import {readFileSync as read, writeFileSync as write, mkdirSync, readdirSync, copyFileSync} from 'node:fs'
const assets = Object.fromEntries(readdirSync('public').map(name => {
  if (!/^[\w-]+\.(js|css|html)$/.test(name)) throw Error('Unexpected public file')
  return ['/'+name,read('public/'+name,'utf8')]
}))
// Historical screen URLs open the same voice room. Keep the offline lab in source.
for(const name of Object.keys(assets)){
  if(name.endsWith('.html'))assets[name]=assets['/index.html']
}
// The phone and the WebSocket bridge use one deterministic conversation controller.
assets['/controller.js']="import {toolsForVoice,prepareRecall,opener} from './memory.js'\n"+read('public/inquiry.js','utf8')+'\n'+read('public/dialogue.js','utf8')+'\n'+read('worker/bridge.js','utf8')
const source=['public/memory.js','public/inquiry.js','worker/inquiry.js','public/dialogue.js','public/transcript.js','worker/curate.js','worker/bridge.js','worker/transport.js','worker/server.js'].map(file=>read(file,'utf8').replace(/^export (?!default)/gm,'')).join('\n')
mkdirSync('dist/server',{recursive:true})
mkdirSync('dist/.openai',{recursive:true})
copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
write('dist/server/index.js','const assets='+JSON.stringify(assets)+';\n'+source)
