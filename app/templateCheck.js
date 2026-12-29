import {project,check} from './project.js'
import {create,linkedCounter} from './furniture.js'
import {call} from './native.js'
import {$} from './ui.js'
import {customProduct} from './builder-model.js'
import {makeTemplate} from './templates.js'

async function verifyConstruction(lib,delay){
  const source=makeTemplate(project(),[customProduct('sinkUnit')],{name:'Dřez na míru',category:'Kuchyně'})
  const result=lib.edit(source,true)
  const dialog=$('dialog')
  const field=key=>dialog.querySelector('[data-field="'+key+'"]')
  const submit=()=>dialog.querySelector('form').requestSubmit()
  const name=field('name').value
  check(field('values.0.params.3').value==='W-200','Výraz se musí zobrazit beze změny.')
  field('values.0.params.3').value='W+10'
  submit()
  check(dialog.open&&dialog.querySelector('.tplResult.error'),'Při chybě zůstane formulář otevřený.')
  field('values.0.params.3').value='W-210'
  field('values.0.w').value='970'
  dialog.querySelector('[data-construction]').click()
  for(let i=0;i<100&&!$('builder')?.open;i++)await delay(20)
  const builder=$('builder')
  check(builder?.open,'Konstrukce přímo ze šablony')
  const width=builder.querySelector('[data-k="o.w"]')
  check(width.value==='970','Přenos rozpracovaných hodnot')
  width.value='1010'
  width.dispatchEvent(new Event('input',{bubbles:true}))
  builder.querySelector('[data-b="save"]').click()
  await delay(80)
  check(dialog.open&&field('values.0.w').value==='1010','Návrat k variantě')
  check(dialog.querySelector('[data-param="3"]').textContent==='800','Živý přepočet otvoru')
  await call('inspect','template-construction')
  submit()
  const variant=await result
  check(variant.name===name&&variant.item.w===1010&&variant.item.params[3].value==='W-210','Uložení nové varianty')
  check(source.item.w===850&&source.item.params[3].value==='W-200','Původní návrh zůstal zachován.')
  return variant
}

export async function checkTemplates({state,start,delay,action,view,lib}){
  async function submit(task,fields={}){
    const dialog=$('dialog')
    for(let i=0;i<50&&!dialog.open;i++)await delay(20)
    check(dialog.open,'Formulář šablony')
    for(const [key,value] of Object.entries(fields)){
      const input=dialog.querySelector('[data-field="'+key+'"]')
      check(input,'Chybí pole '+key)
      input.value=String(value)
    }
    dialog.querySelector('form').requestSubmit()
    await task
  }
  const p=project(5000,3500)
  const a=create('sink',{x:0,y:0,w:800})
  const b=create('drawers',{x:800,y:0,w:600,link:{id:a.id,mode:'after',gap:0}})
  p.objects=[a,b,linkedCounter([a,b])]
  start(p,p.objects.map(o=>o.id))
  const initial=lib.data.templates.length
  await submit(action('template'),{name:'Dřez a zásuvky',category:'Kuchyňské sestavy'})
  const t=lib.data.templates.at(-1)
  check(t?.objects?.length===3&&t.thumbnail?.startsWith('data:image/'),'Sestava s náhledem')
  await submit(lib.edit(t,true),{name:'Dřez a zásuvky XL','values.0.w':950})
  const variant=lib.data.templates.at(-1)
  check(t.id!==variant.id&&t.objects[0].w===800&&variant.objects[0].w===950,'Samostatná varianta')
  check(variant.objects[1].x===950&&variant.objects[2].w===1550,'Přepočet sestavy')
  check(variant.thumbnail&&variant.thumbnail!==t.thumbnail,'Aktualizace náhledu')
  await action('catalogue')
  const gallery=$('catalogue'),search=gallery.querySelector('input')
  search.value='drez a zasuvky'
  search.dispatchEvent(new Event('input'))
  const results=[...gallery.querySelectorAll('button.tile')]
  const tiles=[t,variant].map(entry=>results.findLast(b=>b.title===entry.name))
  check(tiles.every(Boolean)&&tiles[0]!==tiles[1],'Hledání šablony bez diakritiky')
  tiles[1].click()
  await view.ready();await delay(500)
  check(tiles[1].querySelector('img')?.naturalWidth>100,'Načtení miniatury')
  check(await call('inspect','template-gallery'),'Snímek knihovny')
  gallery.querySelector('.primary').click()
  await delay(120)
  const objects=state().p.objects
  check(objects.length===6,'Vložení sestavy')
  const [x,y,z]=objects.slice(-3)
  check(x.w===950&&x.id!==a.id&&y.link.id===x.id&&z.support.ids.includes(y.id)&&z.holes[0].source===x.id,'Vazby po vložení')
  await action('undo')
  check(state().p.objects.length===3,'Vrácení sestavy jediným krokem')
  await action('redo')
  check(state().p.objects.length===6,'Obnovení sestavy')
  await submit(lib.remove(variant))
  await submit(lib.remove(t))
  const construction=await verifyConstruction(lib,delay)
  await submit(lib.remove(construction))
  check(lib.data.templates.length===initial,'Odstranění šablon')
  return call('finish',{ok:true,templates:3,objects:6,thumbnails:true,undo:true,construction:true})
}
