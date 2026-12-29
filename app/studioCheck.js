import {check,project} from './project.js'
import {call} from './native.js'
import {customProduct} from './builder-model.js'
import {makeLink} from './docking.js'
import {pieces} from './furniture.js'
import {report} from './report.js'
import {$} from './ui.js'

export function studioSample(){
  const p=project(4100,3500)
  p.title='Vlastní sestava'
  const desk=customProduct('desk',{name:'Psací stůl',x:790,y:80,w:1530})
  desk.nodes[0].cuts=[{circle:true,x:'W-180',y:90,w:72},{x:130,y:60,w:'W-420',d:60,depth:9}]
  const cabinet=customProduct('cabinet',{name:'Skříň se zásuvkami',w:820,h:2200,d:550,link:makeLink(desk,'right',40)})
  const shelves=customProduct('shelves',{name:'Závěsná police',d:320,h:790,link:makeLink(desk,'top',660)})
  shelves.link.fit.w={key:'w',factor:1,add:0}
  shelves.params.find(x=>x.id==='police').value=2
  shelves.params.find(x=>x.id==='sokl').value=0
  p.objects.push(desk,cabinet,shelves)
  return p
}
export async function checkStudio({action,start,pick,state,delay,save,load,lib,view}){
  const input=(key,v,root=$('dialog'))=>{
    const f=root.querySelector('[data-field="'+key+'"]')
    check(f,'Chybí pole '+key)
    f.value=String(v)
    f.dispatchEvent(new Event('change',{bubbles:true}))
  }
  const submit=()=>$('dialog').querySelector('[type=submit]').click()
  const opened=async()=>{
    for(let i=0;i<80&&!$('dialog').open;i++)await delay(30)
    check($('dialog').open,'Čekání na dialog')
  }
  const inspect=async name=>{await view.ready();await delay(340);check(await call('inspect',name),'Snímek pracovní plochy')}
  const p=studioSample()
  const [desk,cabinet,shelves]=p.objects
  delete shelves.link
  start(p,[desk.id,shelves.id])
  let active=action('dock')
  await opened()
  input('side','top');input('offset.2',660);input('fit.w.key','w')
  await inspect('studio-vazba')
  submit();await active
  const get=()=>state().p.objects
  check(get()[2].w===1530&&get()[2].z===1410,'Šířka a výška napojených polic')
  active=action('editBuilder')
  for(let i=0;i<80&&!$('builder')?.open;i++)await delay(30)
  const width=$('builder').querySelector('[data-k="o.w"]')
  width.value='990'
  width.dispatchEvent(new Event('input',{bubbles:true}))
  await delay(110)
  $('builder').querySelector('[data-b="save"]').click()
  check($('builder')?.open&&$('builder').querySelector('.bcStatus').textContent.includes('vazba'),'Neztratit změny po neplatném zásahu do vazby')
  $('builder').querySelector('[data-b="cancel"]').click()
  await active
  pick(desk.id)
  const before=$('plan').querySelector('[data-id="'+cabinet.id+'"]')
  pick(shelves.id)
  check($('plan').querySelector('[data-id="'+cabinet.id+'"]')===before,'Stabilita SVG')
  pick(desk.id)
  input('o.w',1620,$('inspector'))
  check(get()[2].w===1620&&get()[1].x===2450,'Přepočet sestavy')
  check(pieces(get()[0])[0].holes[0].x===1440,'Poloha průchodky')
  await action('undo')
  check(get()[2].w===1530,'Historie vazby')
  await action('redo')
  check(get()[2].w===1620,'Obnovení vazby')
  await action('filterTree')
  $('treeSearch').value='skrin'
  $('treeSearch').dispatchEvent(new Event('input'))
  check($('tree').querySelectorAll('[data-act^="only:"]').length===1,'Hledání ve stromu')
  await action('filterTree')
  active=action('workspace');await opened()
  input('density','compact');input('quality','balanced');input('mini',34)
  submit();await active
  check(view.quality==='balanced'&&document.body.classList.contains('compact'),'Uložení nastavení')
  active=action('workspace');await opened();$('resetWorkspace').click();submit();await active
  check(view.quality==='auto'&&!document.body.classList.contains('compact'),'Výchozí nastavení')
  await action('all')
  active=action('array');await opened()
  input('nx',1);input('ny',3);input('dy',1000)
  submit();await active
  check(get().length===9&&get()[8].link.id===get()[6].id&&get()[6].y===2080,'Řady a přenos vazeb')
  await action('undo')
  check(get().length===3&&!state().issues.length,'Kontrola sestavy')
  pick(desk.id,{force:true})
  await action('all');await action('focus');await delay(600)
  await inspect('studio')
  pick(desk.id,{force:true})
  active=action('report');await opened()
  const all=report(get(),lib.materials)
  const table=()=>$('dialog').querySelectorAll('tbody tr').length
  check(table()===all.lines.length,'Součet dílců')
  input('scope','selected')
  check(table()===report([get()[0]],lib.materials).lines.length,'Kusovník výběru')
  input('scope','all')
  await inspect('studio-kusovnik')
  submit();await active
  const objects=JSON.stringify(get())
  check(await save(true),'Uložení ukázky')
  await load('recent',0)
  check(JSON.stringify(get())===objects&&!state().issues.length,'Obnova vlastních výrobků')
  const drill=customProduct('desk',{name:'Vrtání'})
  drill.nodes[0].cuts=Array.from({length:18},(_,i)=>({x:50+70*i,y:100,w:12,circle:true,depth:9}))
  const drillDoc=project()
  drillDoc.objects=[drill]
  start(drillDoc,[drill.id])
  active=action('partSheet:Deska_0')
  await opened()
  check($('dialog').querySelectorAll('svg').length===3,'Tři listy obrábění')
  submit();await active
  return call('finish',{ok:true,products:3,parts:all.count,lines:all.lines.length,copies:6,links:2,reopened:true,pages:3})
}
