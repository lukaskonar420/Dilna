import {call} from './native.js'
import {check} from './project.js'
export async function run({view,delay,state}){
  await view.ready()
  await delay(600)
  const {p,selection}=state(), id=selection[0],x=p.objects[0].x
  const gl=view.renderer
  let resets=0, markers=0, replaced=0, mutations=0
  const resize=gl.setSize.bind(gl),mark=view.mark.bind(view)
  gl.setSize=(...args)=>{resets++;resize(...args)}
  view.mark=()=>{markers++;mark()}
  const buffer=gl.setDrawingBufferSize.bind(gl)
  gl.setDrawingBufferSize=(...args)=>{resets++;buffer(...args)}
  for(let i=0;i<30;i++)view.resize()
  const observer=new MutationObserver(changes=>{
    mutations+=changes.length
    for(const c of changes)replaced+=c.removedNodes.length
  })
  for(const id of ['plan','front','dimensions'])observer.observe(document.getElementById(id),{childList:true})
  const next=()=>new Promise(requestAnimationFrame)
  await next()
  const ms=[],frames=[]
  let last=performance.now()
  for(let i=1;i<=30;i++){
    const start=performance.now()
    for(let j=0;j<6;j++)view.ui.drag(id,[i*10+j,200+i*2])
    ms.push(performance.now()-start)
    await next()
    frames.push(performance.now()-last);last=performance.now()
  }
  observer.disconnect()
  view.ui.drop()
  check(state().p.objects[0].x!==x,'Přesun není dokončen')
  const stats=a=>a.sort((x,y)=>x-y).filter((x,i)=>[14,28].includes(i)).map(v=>Math.round(v*10)/10)
  const results={resets,markers,replaced,mutations,ms:stats(ms),frameMs:stats(frames)}
  console.log('SMOOTH '+JSON.stringify(results))
  check(!resets&&!replaced&&markers<=1,'Při posunu došlo k nečekanému překreslení')
  return call('finish',{ok:true,...results})
}
