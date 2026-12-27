// Server-side adapter for an explicitly selected local OpenAI project.
// The hosted Worker cannot read this process's credential.
export function connectOpenAI(WebSocket,key,model){
  if(model!=='gpt-realtime-2.1-mini')throw Error('Unexpected realtime model')
  const url=new URL('wss://api.openai.com/v1/realtime')
  url.searchParams.set('model',model)
  return new WebSocket(url,{
    headers:{Authorization:'Bearer '+key},
    handshakeTimeout:10000,perMessageDeflate:false,followRedirects:false,
    maxPayload:4*1024*1024
  })
}

// Exchange only the WebRTC offer. The phone and OpenAI negotiate audio directly.
export async function negotiate(key,model,sdp,request=fetch){
  if(model!=='gpt-realtime-2.1-mini'||typeof sdp!=='string'||sdp.length>18000||
     !sdp.startsWith('v=0')||!sdp.includes('m=audio')||sdp.includes('m=video'))throw Error('Invalid audio offer')
  const body=new FormData()
  body.set('sdp',sdp)
  body.set('session',JSON.stringify({type:'realtime',model,output_modalities:['audio'],
    audio:{input:{turn_detection:null},output:{voice:'marin'}}}))
  const result=await request('https://api.openai.com/v1/realtime/calls',{
    method:'POST',headers:{Authorization:'Bearer '+key},body,redirect:'error',signal:AbortSignal.timeout(14000)})
  if(!result.ok)throw Error('Call unavailable')
  const answer=await result.text()
  if(!answer.startsWith('v=0')||answer.length>30000)throw Error('Invalid answer')
  return {sdp:answer}
}
