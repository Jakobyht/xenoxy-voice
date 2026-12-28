import './build.mjs'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import site from '../dist/server/index.js'
const origin='http://127.0.0.1:49320'
createServer(async(req,res)=>{
  if(req.method!=='GET'||req.url.startsWith('/api/'))return res.writeHead(403).end()
  const route=req.url==='/'?'/probe-a':req.url
  if(['/probe-a','/probe-b'].includes(route)){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
    return res.end(readFileSync(new URL('../public'+route+'.html',import.meta.url)))
  }
  const response=await site.fetch(new Request(origin+route),{})
  res.writeHead(response.status,Object.fromEntries(response.headers))
  res.end(await response.text())
}).listen(49320,'127.0.0.1',()=>console.log(origin))
