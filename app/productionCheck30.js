import {check,project} from './project.js'
import {call} from './native.js'
import {orderData} from './production30.js'
import {customProduct} from './builder-model.js'
import {instantiateTemplate,makeTemplate} from './templates.js'

export async function checkProduction({start,action,delay,state,lib,view}){
  const q=sel=>document.querySelector(sel)
  const get=sel=>{const el=q(sel);check(el,'Chybí prvek '+sel);return el}
  const press=key=>get('#builder [data-b="'+key+'"]').click()
  const tool=key=>get('#builder [data-v3="'+key+'"]').click()
  const set=(sel,value)=>{
    const input=get(sel)
    input.value=String(value)
    input.dispatchEvent(new Event(input.tagName==='SELECT'?'change':'input',{bubbles:true}))
  }
  const wait=async(test,text)=>{
    for(let i=0;i<500;i++){if(test())return;await delay(60)}
    throw Error(text+' '+(q('.bcStatus')?.textContent||q('#make30 output')?.textContent||''))
  }
  const p=project(),materials=lib.materials
  p.objects=[customProduct('linenPress',{x:740,y:440}),customProduct('drillPanel',{x:1880,y:500,z:620,mirror:true})]
  p.title='Zkouška výroby'
  start(p)
  await view.ready()
  const dialog=action('builder')
  await wait(()=>q('.v3model'),'3D konstrukce')
  await delay(270)
  const canvas=get('.v3model')
  check(canvas.width>300&&canvas.height>150,'Rozměry plátna')
  for(const size of [[1024,680],[1320,770],[1550,910]]){
    await call('resize',size);await delay(150)
    check(get('.bcRight').scrollWidth<=get('.bcRight').clientWidth+2,'Přesah pravého panelu '+size)
    check(canvas.clientWidth>310,'Příliš úzká plocha '+size)
    tool('projection');tool('xray')
  }
  for(const id of ['front','back','top','bottom','left','right','iso'])set('[data-v3="view"]',id)
  for(const id of ['section','flip','section','explode','explode','open','open','reset'])tool(id)
  press('view:split')
  check(canvas===get('.v3model')&&get('.bcCanvas svg').clientWidth>220,'Dělený pohled bez výměny plátna')
  press('view:spatial')
  press('select:Police');press('lock')
  check(get('[data-k="n.w"]').disabled,'Uzamčení dílce')
  press('lock');press('isolate');press('tab:machining')
  for(const [k,v] of Object.entries({face:'z+',u:64,v:80,diameter:6,depth:8,countU:4,stepU:32}))set('[data-mkey="'+k+'"]',v)
  get('[data-mact="save"]').click()
  press('tab:bands')
  if(!get('[data-mkey="enabled"]').checked)get('[data-mkey="enabled"]').click()
  get('[data-mact="all"]').click()
  await delay(220)
  await call('inspect','production-bands')
  press('undo');press('redo')
  press('tab:group');set('[data-k="assembly"]','Korpus/Vnitřek');press('assign')
  press('resetView')
  check(!get('[data-b="save"]').disabled,get('.bcStatus').textContent)
  press('save');await dialog
  const doc=state().p,added=doc.objects.find(o=>o.pattern==='cabinet')
  const template=makeTemplate(doc,[added],{name:added.name,category:'Zkouška'},materials)
  const clone=instantiateTemplate(JSON.parse(JSON.stringify(template)),project(),materials).o
  clone.w+=80
  const test=orderData('Kopie',[clone],materials)
  const shelves=test.parts.filter(p=>p.group==='Korpus/Vnitřek')
  check(shelves.length===3&&shelves.every(p=>p.operations.length===4&&p.bands.length===4&&p.w===944),'Vrtání a hrany v šabloně')
  await action('production')
  const make=k=>get('#make30 [data-make="'+k+'"]').click()
  set('#make30 [name="scope"]','all')
  const rows=()=>Array.from(document.querySelectorAll('#make30 .mkGrid [data-line]'))
  const find=s=>set('#make30 [name="find31"]',s)
  const press31=s=>get('#make30 '+s).click()
  const checkSelected=()=>q('#make30 .mkDetail:not([hidden])')
  const count=rows().length
  check(count>8,'Sloučený kusovník')
  press31('[name="group31"]')
  check(rows().length>count,'Jednotlivé dílce')
  press31('[name="group31"]')
  press31('[data-sort="2"]')
  press31('[data-sort="2"]')
  check(Number(rows()[0].cells[2].textContent)>1,'Řazení podle množství')
  find('vz-36')
  check(rows().length===1,'Hledání podle kódu')
  rows()[0].click()
  check(checkSelected()&&q('#make30 [data-mop]'),'Detail dílce s obrobením')
  set('#make30 [name="face31"]','x-')
  check(q('#make30 .mkFigure [data-mop]'),'Vrtání do hrany')
  await delay(120)
  await call('inspect','production-part31')
  make('locate')
  check(q('#make30 .mkSheet [data-part]:not(.mkDim)'),'Vyhledání dílce na desce')
  make('edges')
  rows()[0].click()
  check(checkSelected()&&q('#make30 .mcBand'),'Hrana ve výkresu')
  make('back')
  make('fasteners');make('hardware')
  check(rows().length>0,'Kování z kusovníku')
  make('ops')
  set('#make30 [name="filter31"]','Vrtání')
  check(rows().length>1&&rows().every(r=>r.cells[3].textContent==='Vrtání'),'Filtr operace')
  make('shop')
  for(const token of ['P-01','U-01']){
    find(token)
    check(rows().length===1&&Number(rows()[0].cells[2].textContent)===4,'Nákup kování '+token)
  }
  make('clear')
  await delay(120)
  await call('inspect','production-shopping31')
  make('materials');make('map')
  check(q('#make30 .mkSheet [data-part] rect'),'Náhled formátování')
  await delay(200)
  await call('inspect','production-layout')
  set('#make30 [name="profile"]','divide')
  make('save')
  await wait(()=>!q('#make30.mkBusy'),'Čekání na výrobní export')
  const message=get('#make30 output').textContent
  check(message.startsWith('Uloženo'),message)
  make('close')
  const result=orderData(doc.title,doc.objects,materials)
  return call('finish',{ok:true,parts:result.parts.length,sheets:result.cutting.sheets.length,
    operations:result.parts.reduce((n,p)=>n+p.operations.length,0),bands:result.parts.reduce((n,p)=>n+p.bands.length,0),
    reused:shelves.length})
}
