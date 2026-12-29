import {check,project} from './project.js'
import {create} from './furniture.js'
import {call} from './native.js'
import {sketch,operation} from './catalog.js'
import {nearest,faceNumber} from './measure.js'
import {$} from './ui.js'
import * as T from 'three'
export async function advancedCheck({view,pick,load,save,action,start,state,insert,output,delay,inspect}){
  const field=(k,v)=>{
    const el=document.querySelector('[data-field="'+k+'"]')
    check(el,'Chybí pole '+k)
    if(typeof v==='boolean')el.checked=v;else el.value=v
    el.dispatchEvent(new Event('change',{bubbles:true}))
  }
  const p=project(),door=create('door',{x:1300,y:500})
  p.objects=[door];start(p,[door.id])
  field('o.parts.body.band.0',2);field('o.parts.body.band.2',1)
  check(state().p.objects[0].parts.body.band[0]===2,'Hranění')
  const drawing=action('partSheet:body')
  await inspect('detail')
  $('dialog').querySelector('form').requestSubmit()
  await drawing
  await action('newCad')
  await action('segment')
  for(const [x,y] of [[100,100],[290,170]]){
    const svg=$('sheet').firstElementChild
    const pt=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM())
    svg.dispatchEvent(new PointerEvent('pointerdown',{clientX:pt.x,clientY:pt.y,button:0,bubbles:true,
      pointerType:'mouse',pointerId:1,isPrimary:true,buttons:1}))
  }
  check($('inspector').querySelector('[data-field="s.lines.0.end.0"]'),'Konstrukční úsečka')
  field('s.shape','poly');await action('guide');await action('addCircle')
  field('s.circles.0.r',35)
  await action('undo')
  check(Number(document.querySelector('[data-field="s.circles.0.r"]').value)!==35,'Zpět ve skice')
  await action('redo')
  const radius=action('roundPoint')
  field('n',2);field('r',45);$('dialog').querySelector('form').requestSubmit()
  await radius
  const rel=action('relation')
  field('value',45);$('dialog').querySelector('form').requestSubmit()
  await rel
  await action('op:cut');await action('customProfile:0')
  for(const [x,y] of [[100,320],[220,320],[220,490],[100,490]]){
    const svg=$('sheet').firstElementChild
    const pt=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM())
    svg.dispatchEvent(new PointerEvent('pointerdown',{clientX:pt.x,clientY:pt.y,button:0,bubbles:true,
      pointerType:'mouse',pointerId:1,isPrimary:true,buttons:1}))
  }
  document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))
  await delay(400);await inspect('arcs')
  await action('build')
  let o=state().p.objects.at(-1)
  check(Math.abs(o.spec.circles[0].r-45)<.001,'Řešič kružnic')
  check(o.spec.ops[0].points.length===4,'Nástroj z uzavřeného obrysu')
  const expected=(1200*600-220*250/2-45**2*(1-Math.PI/4)-Math.PI*45**2-120*170)*38
  check(Math.abs(expected-o.mesh.volume)<.01,'Objem vlastního polygonálního výřezu')
  await action('simple');pick(o.id,{altKey:true},'body',1)
  check(view.patch,'Zvýraznění stěny')
  field('faceIndex',3)
  await action('material:face.body.2');await action('add:1')
  o=state().p.objects.at(-1)
  check(o.parts.body.faces[2]==='chalk','Materiál stěny')
  const mesh=view.cache.get(o.id).group.children[0].children[0]
  check(view.patch.matrix.elements[13]===o.z&&view.markers[0].box.min.y>=o.z-.01,'Zvýraznění musí zůstat na objektu')
  check(mesh.geometry.groups.length===o.mesh.faces.length&&mesh.material[2],'Skupiny stěn')
  check(mesh.geometry.groups.every(g=>mesh.material[g.materialIndex]?.isMaterial),'Materiál všech stěn CAD')
  check(faceNumber(o.mesh.faces,o.mesh.faces[1])===2,'Číslo plochy')
  await inspect('face')
  const e=nearest({object:mesh,point:new T.Vector3(o.x,o.z,o.y)})
  check(e.id&&e.length>0&&e.point.distanceTo(new T.Vector3(o.x,o.z,o.y))<.001,'Hrana CAD')
  await output('glb')
  const source=await call('checkStep')
  const q=project()
  q.title='Úprava STEP'
  const step={...create('slab'),asset:'part1',mesh:source.mesh,type:'step',w:600,d:400,h:25}
  delete source.mesh
  q.assets.part1=source;q.objects=[step]
  start(q,[step.id]);await action('editCAD');await action('op:cut');await action('build')
  const volume=25*(600*400-Math.PI*60**2)
  check(Math.abs(state().p.objects[0].mesh.volume-volume)<.001,'Odečet v STEP')
  await action('simple')
  await save(true);await load('recent','0');await output('step')
  check(state().p.assets.part1?.data&&state().p.objects[0].spec.stepAsset==='part1','Zabalený STEP')
  return call('finish',{ok:true,volume,edge:e.length,faces:o.mesh.faces.length})
}
