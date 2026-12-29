import * as T from 'three'
import {check,project} from './project.js'
import {create,bare} from './furniture.js'
import {call,decode} from './native.js'

// Exercise actual WebGL output and the original meshes used by raycasts / export.
export async function checkRendering({view,action,start,pick,state}){
  const next=()=>new Promise(requestAnimationFrame)
  const frame=async()=>{await view.ready();await next();view.paint()}
  function projectPoint(o){
    const p=new T.Vector3(o.x+o.w*.41,o.z+o.h,o.y+o.d*.31).project(view.camera)
    const b=view.canvas.getBoundingClientRect()
    return {clientX:b.left+(1+p.x)*b.width/2,clientY:b.top+(1-p.y)*b.height/2}
  }
  function hit(o){
    const h=view.pick(projectPoint(o))
    check(h?.id===o.id&&h.key==='cap'&&h.surface===2,'Horní plocha · '+o.name+' '+h?.key+' '+h?.surface)
  }
  const gl=view.renderer.getContext()
  const atPixel=p=>{
    const b=view.canvas.getBoundingClientRect(),data=new Uint8Array(4)
    gl.readPixels(Math.floor((p.clientX-b.left)/b.width*gl.drawingBufferWidth),
      Math.floor((b.bottom-p.clientY)/b.height*gl.drawingBufferHeight),1,1,gl.RGBA,gl.UNSIGNED_BYTE,data)
    return data.join(',')
  }
  const p=project(17200,16000)
  for(let i=0;i<200;i++)p.objects.push(create(i%4===0?'drawers':'base',{
    x:140+i%20*840,y:130+Math.floor(i/20)*1510,w:640,mirror:i===107,mat:'night'}))
  const a=p.objects[106],b=p.objects[107]
  start(p,[a.id])
  await action('3d')
  await action('camera:top')
  await frame()
  const scene=view.stats()
  check(scene.objects===200&&scene.instances>2000&&scene.calls<400,'Velká scéna a instance '+JSON.stringify(scene))
  hit(a);hit(b)
  check(view.stats().rayCandidates<=3,'Filtrace výběru')
  const before=atPixel(projectPoint(a))
  pick(b.id,{force:true})
  await frame()
  check(view.stats().shadowUpdates===scene.shadowUpdates,'Změna výběru nesmí přepočítat stíny')
  pick(a.id,{force:true})
  await action('hide');await frame()
  check(!view.pick(projectPoint(a))&&atPixel(projectPoint(a))!==before,'Skrytá instance musí zmizet')
  await action('undo');await frame()
  hit(a)
  pick(a.id,{force:true})
  view.ui.drag(a.id,[0,760],true);await frame()
  hit({...a,y:a.y+760})
  check(!view.pick(projectPoint(a)),'Původní místo po přesunu')
  view.ui.drop()
  const moved=state().p.objects.find(o=>o.id===a.id)
  check(moved.y===a.y+760,'Potvrzení přesunu')
  await action('isolate');await frame()
  check(view.stats().objects===1&&!view.room.visible,'Izolace')
  const file=decode(await view.export('stl'))
  const triangles=new DataView(file).getUint32(80,true)
  check(triangles===view.stats().triangles,'Export izolovaného objektu')
  await action('isolate');await frame()
  check(view.stats().objects===200&&view.stats().instances===scene.instances,'Obnovení všech instancí')
  for(const mode of ['eco','balanced','high','auto']){
    view.setQuality(mode)
    await next()
    check(gl.getError()===gl.NO_ERROR,'Přepínání kvality '+mode)
  }
  await action('camera:top')
  await frame()
  hit(moved)
  check(await call('inspect','instances'),'Snímek velké scény')

  // Replace a pending import with a different model using the same asset ID.
  const source=(w,axis)=>{
    const doc=project()
    const o=bare('model','Vložený objekt',w,600,600,{asset:'shared-test'})
    doc.objects.push(o)
    const text='v 0 0 0\nv 1 0 0\nv 0 1 '+axis+'\nf 1 2 3\n'
    doc.assets[o.asset]={ext:'obj',data:'data:text/plain;base64,'+btoa(text)}
    return doc
  }
  const first=source(500,1),second=source(680,2)
  start(first)
  const old=view.cache.get(first.objects[0].id).group
  start(second)
  await Promise.all([old.promise,frame()])
  const group=view.cache.get(second.objects[0].id).group
  check(!old.children[0].children.length&&group.children[0].children.length===1,'Opuštěné načtení')
  check(Math.abs(group.children[0].children[0].scale.z-300)<.001,'Výměna zdroje modelu')
  check(gl.getError()===gl.NO_ERROR,'Chyba při změně dokumentu')
  return call('finish',{ok:true,scene,triangles,qualityModes:4,asyncModel:true})
}
