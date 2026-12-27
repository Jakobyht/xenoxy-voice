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
