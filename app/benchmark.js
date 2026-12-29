import {call} from './native.js'
import {project,check} from './project.js'
import {create} from './furniture.js'
export async function benchmark({view,action,start,pick,state,delay}){
  const next=()=>new Promise(requestAnimationFrame),now=()=>performance.now()
  const rounded=x=>Math.round(x*10)/10
  const stats=a=>[.5,.95].map(f=>rounded([...a].sort((a,b)=>a-b)[Math.ceil(a.length*f)-1]))
  const doc=project(11300,13200)
  for(let i=0;i<144;i++)doc.objects.push(create(i%4?'base':'drawers',{w:670,x:i%12*900+80,y:130+Math.floor(i/12)*1060}))
  let t=now()
  start(doc,[doc.objects[0].id])
  const data={count:144,setupMs:rounded(now()-t)}
  await view.ready();await delay(400)
  for(const mode of ['split','3d']){
    await action(mode)
    await next()
    const select=[],drag=[],drop=[],frames=[]
    for(let i=0;i<20;i++){
      const id=state().p.objects[(i*31+1)%144].id
      t=now();pick(id,{force:true});select.push(now()-t)
      t=now()
      for(let j=1;j<=6;j++)view.ui.drag(id,[j*5,10],true)
      drag.push(now()-t)
      await next()
      t=now();view.ui.drop();drop.push(now()-t)
      await next()
    }
    await delay(200)
    let last=now()
    const startPos=view.camera.position.clone()
    for(let i=0;i<48;i++){
      const eye=view.camera.position
      eye.copy(startPos);eye.x+=Math.sin(i*Math.PI/24)*1100
      view.controls.update();view.draw()
      await next()
      const at=now();frames.push(at-last);last=at
    }
    view.camera.position.copy(startPos);view.controls.update()
    const {render,memory}=view.renderer.info
    data[mode]={selectionMs:stats(select),dragMs:stats(drag),dropMs:stats(drop),cameraMs:stats(frames.slice(3)),calls:render.calls,triangles:render.triangles,...memory,heapMiB:Math.round((performance.memory?.usedJSHeapSize||0)/1048576)}
    console.log('BENCH '+mode+' '+JSON.stringify(data[mode]))
  }
  check(state().p.objects[1].x===1040,'Posun při zkoušce výkonu')
  await call('inspect','benchmark')
  return call('finish',{ok:true,...data})
}
