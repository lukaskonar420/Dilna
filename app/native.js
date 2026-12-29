let native,n=0
const waiting=new Map()
export const windowsHost=globalThis.location?.protocol==='https:'&&location.hostname==='dilna.invalid'&&!!window.chrome?.webview
async function nativeConnection(){
  if(windowsHost){
    const channel=window.chrome.webview
    const handlers=new Map()
    channel.addEventListener('message',e=>{
      const text=e.data
      if(typeof text!=='string')return
      const first=text.indexOf('|'),last=text.indexOf('|',first+1)
      if(first>0&&last>first)handlers.get(text.slice(0,first))?.(text.slice(first+1,last),text.slice(last+1))
    })
    return {done:{connect:f=>handlers.set('done',f)},event:{connect:f=>handlers.set('event',f)},
      request:(id,name,payload)=>channel.postMessage(JSON.stringify([id,name])+'\n'+payload)}
  }
  await new Promise((ok,fail)=>{
    const s=document.createElement('script')
    s.src='qrc:///qtwebchannel/qwebchannel.js';s.onload=ok;s.onerror=()=>fail(Error('Chybí Qt WebChannel.'))
    document.head.append(s)
  })
  return new Promise(ok=>new QWebChannel(qt.webChannelTransport,c=>ok(c.objects.desktop)))
}
export async function connect(onEvent){
  native=await nativeConnection()
  native.done.connect((key,raw)=>{
    const callbacks=waiting.get(key)
    if(!callbacks)return
    waiting.delete(key)
    let response
    try{response=JSON.parse(raw)}
    catch{callbacks.reject(Error('Neúplná odpověď aplikace.'));return}
    const {data,error}=response
    if(error)callbacks.reject(Error(error))
    else callbacks.resolve(data)
  })
  native.event.connect(onEvent)
  return call('init')
}
export function call(key,args=null){
  return new Promise((resolve,reject)=>{
    const ticket=String(++n)
    waiting.set(ticket,{resolve,reject})
    try{native.request(ticket,key,JSON.stringify(args))}
    catch(error){waiting.delete(ticket);reject(error)}
  })
}
export function base64(buffer) {
  const b=new Uint8Array(buffer)
  let text=''
  for(let i=0;i<b.length;i+=32000)text+=String.fromCharCode(...b.subarray(i,i+32000))
  return btoa(text)
}
export function decode(s){
  const str=atob(s.split(',').pop()), b=new Uint8Array(str.length)
  for(let i=0;i<b.length;i++)b[i]=str.charCodeAt(i)
  return b.buffer
}
