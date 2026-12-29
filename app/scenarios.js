import {check,project} from './project.js'
import {create,pieces} from './furniture.js'
import {call} from './native.js'
import {$} from './ui.js'

export async function tour({view,action,inspect,state,start,delay,pick,output}){
  const field=(key,val)=>{
    const el=document.querySelector('[data-field="'+key+'"]')
    check(el,'Chybí pole '+key)
    el.value=val;el.dispatchEvent(new Event('change',{bubbles:true}))
  }
  const p=project(4400,3900)
  p.title='Kuchyň do U'
  start(p)
  const response=action('wizard')
  field('kind','u');field('d',3300)
  $('dialog').querySelector('form').requestSubmit()
  await response
  const kitchen=state().p
  check(kitchen.objects.length>25&&!state().issues.length,'Sestava U')
  await action('3d');pick(null);await inspect('u-kitchen')
  pick(kitchen.objects[0].id);pick(kitchen.objects[1].id,{ctrlKey:true})
  await action('group')
  const group=state().p.objects[0].group
  check(group&&group===state().p.objects[1].group,'Seskupit')
  pick(kitchen.objects[2].id,{ctrlKey:true});await action('group')
  const outer=state().p.objects[0].group
  check(outer!==group&&state().p.objects[0].inner[0]===group,'Vnořit skupinu')
  await action('foldGroup:'+outer)
  check(!$('tree').querySelector('[data-act="only:'+kitchen.objects[0].id+'"]'),'Sbalit skupinu')
  await action('foldGroup:'+outer);await action('undo');await action('undo')
  await call('sampleExtra',{file:'kitchen',project:kitchen})
  await action('undo');check(!state().p.objects.length,'Vrácení celé kuchyně')
  await action('redo')
  const roof=project(4000,3100)
  roof.title='Šatna pod lomenou střechou'
  Object.assign(roof.room,{height:1690,ridges:[{at:.4,h:2840},{at:.65,h:2840}]})
  const o=create('wardrobe',{w:3800,x:100,fitRoof:true,clearance:60,mat:'oak_veneer_01',front:'linen',grip:'side',
    sections:[{doors:0,shelves:4},{rod:true,shelves:1,levels:[1940],drawers:2},{doors:0,shelves:5},{doors:2,shelves:3},{doors:0,shelves:3,drawers:2}]})
  roof.objects=[o]
  start(roof,[o.id])
  await action('camera:front')
  await inspect('roof')
  check(pieces(o).filter(x=>x.key.startsWith('cap')).length===3&&!state().issues.length,'Šikmina')
  const node=document.querySelector('[data-field="o.w"]')
  field('o.w',3750)
  check(node===document.querySelector('[data-field="o.w"]')&&state().p.objects[0].w===3750,'Stabilita pole')
  await action('undo')
  await call('sampleExtra',{file:'roof',project:state().p})
  const study=project(4000,3250)
  study.title='Pracovna pro dva'
  start(study)
  const add=action('wizard')
  field('kind','study');$('dialog').querySelector('form').requestSubmit()
  await add;pick(null)
  await action('3d');await action('camera:interior')
  await inspect('study')
  await call('sampleExtra',{file:'study',project:state().p})
  return call('finish',{ok:true,modules:kitchen.objects.length})
}
