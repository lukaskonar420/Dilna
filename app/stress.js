import {check,project} from './project.js'
import {call} from './native.js'
import {create} from './furniture.js'
import {$} from './ui.js'

export async function stability({state,view,action,start,pick,delay}){
  await view.ready()
  const next=()=>new Promise(requestAnimationFrame)
  const gl=view.renderer.getContext(),pixel=new Uint8Array(4)
  const samples=[]
  let blank=0,stale=0,frames=0
  const verify=async()=>{
    await next()
    gl.readPixels(1,1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    if(!pixel[3]||Math.min(...pixel.slice(0,3))>246)blank++
    check(gl.getError()===gl.NO_ERROR,'WebGL chyba')
    frames++
  }
  for(let i=0;i<32;i++){
    await call('resize',[1260+9*i,720+5*i])
    await next()
    await verify()
  }
  await action('plan')
  const svg=$('sheet').firstElementChild
  const base=svg.getAttribute('viewBox')
  svg.dispatchEvent(new WheelEvent('wheel',{clientX:560,clientY:410,deltaY:-150,bubbles:true,cancelable:true}))
  check(svg.getAttribute('viewBox')!==base,'Přiblížení 2D')
  await action('resetSheet')
  check($('sheet').firstElementChild.getAttribute('viewBox')===base,'Výchozí 2D')
  await action('split')
  const save=action('bookmark');$('dialog').querySelector('form').requestSubmit();await save
  const eye=view.cameraState().eye
  await action('camera:front');await action('recall:0')
  check(Math.hypot(...view.cameraState().eye.map((x,i)=>x-eye[i]))<.01,'Obnovení kamery')
  await action('eco')
  check(!view.renderer.shadowMap.enabled,'Úsporné zobrazení')
  const p=project(10000,8400)
  for(let i=0;i<48;i++)p.objects.push(create(i%3?'base':'drawers',{x:i%12*775,y:Math.floor(i/12)*1800,w:670}))
  const initial=p.objects.map(({id,x,y,z,w})=>({id,x,y,z,w}))
  const sample=()=>{
    const objects=state().p.objects
    return {...view.renderer.info.memory,heapMB:Math.round((performance.memory?.usedJSHeapSize||0)/1048576),
      pooled:view.factory.geometries.size,widths:new Set(objects.map(o=>o.w)).size}
  }
  const width=(entry,w)=>{
    pick(entry.id,{altKey:true},'left')
    const field=document.querySelector('[data-field="o.w"]')
    field.value=String(w)
    field.dispatchEvent(new Event('change',{bubbles:true}))
    check(state().p.objects.find(o=>o.id===entry.id)?.w===w,'Změna šířky ve zkoušce stability')
  }
  start(p,[p.objects[0].id])
  pick(initial[0].id,{altKey:true},'left')
  await view.ready();await verify()
  const baseline=sample()
  for(let i=0;i<120;i++){
    const doc=state().p,entry=doc.objects[i%doc.objects.length]
    width(entry,640+(i%13)*5)
    view.ui.drag(entry.id,[15,5])
    view.ui.drop()
    const changed=state().p.objects[i%doc.objects.length]
    const group=view.cache.get(entry.id).group
    if(Math.abs(group.position.x-changed.x)>.001||Math.abs(group.position.y-changed.z)>.001)stale++
    if(i%10===0){
      await action('undo');await action('redo')
      console.log('STRESS '+i)
    }
    await verify()
    if(i%20===19)samples.push(sample())
  }
  // Twenty edits have not exercised every width on both kinds of cabinet.
  // From edit 40 on, all variants are live. Check the plateau separately,
  // then restore the original scene through the UI without clearing caches.
  const steady=samples.slice(1).map(s=>s.geometries)
  const plateau=Math.max(...steady)-Math.min(...steady)
  for(const entry of initial){
    width(entry,entry.w)
    const o=state().p.objects.find(o=>o.id===entry.id)
    view.ui.drag(entry.id,[entry.x-o.x,entry.y-o.y,entry.z-o.z],true)
    view.ui.drop()
    const after=state().p.objects.find(o=>o.id===entry.id)
    check(['x','y','z','w'].every(k=>after[k]===entry[k]),'Obnova původních rozměrů a polohy')
    await verify()
  }
  pick(initial[0].id,{altKey:true},'left')
  await view.ready();await verify()
  const restored=sample()
  await action('eco')
  await verify()
  check(!blank&&!stale,'Prázdný snímek nebo opožděná geometrie '+blank+' / '+stale)
  const diff=restored.geometries-baseline.geometries
  const metrics={ok:true,frames,blank,stale,samples,baseline,restored,plateau,diff}
  check(plateau<30,'Kolísání počtu geometrií po ustálení '+plateau)
  check(diff<30,'Růst počtu geometrií '+diff)
  check(restored.pooled===baseline.pooled,'Zbylé sdílené geometrie po návratu '+(restored.pooled-baseline.pooled))
  console.log('STABLE '+JSON.stringify(metrics))
  await call('finish',metrics)
}
