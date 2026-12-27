// A declined HTTP upgrade never opens a voice session. Only an explicit
// subsequent Start may try again. Once upgraded, the trial remains consumed.
export function openOnce(run,connect){
  if(run.called)throw Error('Call already started')
  const socket=connect()
  run.called=true
  const refused=()=>{run.called=false}
  socket.once('unexpected-response',refused)
  socket.once('open',()=>socket.off('unexpected-response',refused))
  return socket
}
