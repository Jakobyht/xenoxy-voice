import './build.mjs'
import {createServer} from 'node:http'
import site from '../dist/server/index.js'
const origin='http://127.0.0.1:49320'
createServer(async(req,res)=>{
  if(req.method!=='GET'||req.url.startsWith('/api/'))return res.writeHead(403).end()
  const route=req.url==='/'?'/probe-a':req.url
  const response=await site.fetch(new Request(origin+route),{})
  res.writeHead(response.status,Object.fromEntries(response.headers))
  res.end(await response.text())
}).listen(49320,'127.0.0.1',()=>console.log(origin))
