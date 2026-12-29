import {check,project} from './project.js'
import {call} from './native.js'
import {orderData} from './production30.js'
import {findComponent31,components31} from './components31.js'
import {instantiateTemplate,makeTemplate} from './templates.js'

export async function checkProfessional({start,action,delay,state,lib,view}){
  const q=s=>document.querySelector(s)
  const get=s=>{const el=q(s);check(el,'Chybí '+s+' · '+q('.bcStatus')?.textContent);return el}
  const press=k=>get('#builder [data-b="'+k+'"]').click()
  const joint=k=>get('#builder [data-jact="'+k+'"]').click()
  const machine=k=>get('#builder [data-mact="'+k+'"]').click()
  const set=(s,v)=>{
    const el=get(s);el.value=v
    el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))
  }
  const wait=async s=>{for(let i=0;i<180;i++){if(q(s))return;await delay(30)}get(s)}
  const capture=async name=>{await delay(180);await call('inspect',name)}
  const pick=async (name,screenshot=false)=>{
    await wait('#catalogue31[open]')
    set('#catalogue31 input',name)
    check(q('#catalogue31 [aria-selected=true]'),'Výběr '+name)
    if(screenshot)await capture('pro31-catalogue')
    get('#catalogue31 [data-apply]').click();await delay(85)
  }
  const remember=async name=>{
    await wait('.save31[open]')
    set('.save31 input',name)
    get('.save31 [type=submit]').click()
    await delay(240)
    check(!q('.save31'),'Uložení předlohy '+name)
  }
  const initial=lib.data
  const p=project();start(p);await view.ready()
  const active=action('builder')
  await wait('.v3model')
  await call('resize',[1500,910]);await delay(130)
  press('select:Levy')
  press('stock31');await pick('8685 SM')
  check(get('[data-k="n.materialCode"]').value==='8685 SM','Přenos kódu materiálu')
  press('tab:hardware')
  machine('catalog31');await wait('#catalogue31[open]');await capture('pro31-library');await pick('267.83.230',true)
  await wait('[data-jkey="b"]')
  press('select:Police')
  joint('all')
  set('[data-jkey="count"]','3')
  joint('isolate');await capture('pro31-pair')
  get('.pair31').scrollIntoView({block:'start'});await capture('pro31-holes')
  joint('isolate')
  check(get('.mc31Hint').textContent.includes('9 ks · 18 otvorů'),'Párový náhled '+q('.mcMessage')?.textContent)
  set('[data-jkey="count"]','')
  joint('apply')
  check(q('[data-jkey="count"][aria-invalid=true]')===document.activeElement,'Označení chybějícího počtu')
  set('[data-jkey="count"]','3')
  joint('keep');await remember('Spoj 3×8 na polici')
  joint('apply');await delay(80)
  check(q('[data-jact=remove]'),'Vytvoření spoje')
  press('undo');check(!q('[data-jact=remove]'),'Zpět')
  press('redo')
  press('tab:part');press('select:Pravy');press('tab:joints')
  joint('library');await pick('Spoj 3×8 na polici')
  press('select:Police')
  joint('all')
  check(get('[data-jkey="count"]').value==='3','Počet z knihovny')
  joint('apply')
  press('tab:bands');machine('catalog31');await pick('040.0020.')
  get('details.batch31').open=true
  for(const el of document.querySelectorAll('input[data-side]')){
    const cur=get('[data-side="'+el.dataset.side+'"]')
    if(cur.checked!==(el.dataset.side==='1'))cur.click()
  }
  get('[data-batch="Levy"]').click()
  machine('keep31');await remember('Čelní hrana boků')
  await capture('pro31-edges')
  machine('applyBatch')
  press('tab:hardware');machine('save')
  check(q('[data-mkey="holes.0.diameter"][aria-invalid=true]')===document.activeElement,'Chybí fokus na vrtání · '+q('.mcMessage')?.textContent)
  await capture('pro31-error')
  press('tab:machining');machine('opposite')
  machine('keep31');await remember('Otvor ze zadní strany')
  press('tab:part');press('select:Levy');press('tab:joints')
  set('[data-jkey="type"]','hinge');joint('apply')
  check(q('[data-jact=remove]'),'Pant · '+q('.mcMessage')?.textContent)
  await capture('pro31-hinge')
  for(const size of [[1024,680],[1320,770],[1550,910]]){
    await call('resize',size);await delay(140)
    check(get('.bcRight').scrollWidth<=get('.bcRight').clientWidth+2,'Přesah pravého panelu '+size)
    joint('library')
    check(get('#catalogue31').scrollWidth<=get('#catalogue31').clientWidth+2,'Přesah knihovny '+size)
    get('#catalogue31 [data-close]').click();await delay(45)
  }
  press('save');await active
  const doc=state().p,added=doc.objects.find(o=>o.pattern==='cabinet')
  const template=makeTemplate(doc,[added],{name:added.name,category:'Výroba'},lib.data.materials)
  const clone=instantiateTemplate(JSON.parse(JSON.stringify(template)),project(),lib.materials).o
  clone.w+=80;clone.mirror=true
  const data=orderData('Výroba',[clone],lib.materials)
  check(data.hardware.find(h=>h.code==='267.83.230')?.count===18,'Jeden kolík na dva otvory')
  check(data.parts.flatMap(p=>p.operations).filter(o=>o.jointId).length===46,'Párové otvory a panty')
  check(data.parts.filter(p=>/^(Levy|Pravy)_/.test(p.key)).every(p=>p.bands.some(b=>b.code===findComponent31('abs-white-2').code)),'Hromadné hrany')
  const own=lib.data.workshop31.length-(initial.workshop31?.length||0)
  await lib.store(initial)
  return call('finish',{ok:true,components:components31.length,hardware:data.hardware.length,pairs:added.joints.length,
    holes:data.parts.flatMap(p=>p.operations).length,own})
}
