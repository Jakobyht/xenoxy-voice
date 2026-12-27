import {makeStream} from '../public/stream.js'
import {EventEmitter} from 'node:events'
export async function startAudio({room,channel,cards,prepared,connect,bridge,post,remaining,finish}){
  const client=new EventEmitter()
  let started=false,closed=false,up
  const timeout=setTimeout(()=>client.close(),Math.max(1,Math.min(remaining(),150000)))
  const pipe=await makeStream({room,channel,side:'voice',exchange:b=>post({op:'frames',...b}),receive(data){
    if(closed)return
    if(!started){
      if(typeof data!=='string'||JSON.parse(data).type!=='connected'||remaining()<1000)return client.close()
      started=true
      up=connect()
      bridge(client,up,'',{cards,prepared,study:true,limit:Math.min(120000,remaining())})
    }else if(typeof data==='string')client.emit('message',data,false)
    else client.emit('message',Buffer.from(data.pcm,'base64'),true)
  },failed:()=>client.close()})
  client.readyState=1
  client.send=data=>pipe.send(data)
  client.close=()=>{
    if(closed)return
    closed=true;clearTimeout(timeout)
    client.readyState=3
    client.emit('close')
    if(up?.readyState<=1)up.close()
    pipe.close()
    finish(started)
  }
  pipe.run()
  return {ready:true}
}
