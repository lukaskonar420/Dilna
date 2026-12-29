import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {project} from '../app/project.js'
import {catalog} from '../app/catalog.js'
import {presets} from '../app/builder-presets.js'
import {customProduct,solveProduct,node} from '../app/builder-model.js'
import {preset32} from '../app/cabinet32.js'
import {components31,findComponent31,board31,fitting31,searchComponents31} from '../app/components31.js'
import {general32,makeSearch32} from '../app/general32.js'
import {createRecipe,ownEntries} from '../app/workshop31.js'
import {newSketch32,addShelf32,bays32,splitBay32,resizeBay32,sketchProduct32,setDimension32} from '../app/sketch-model32.js'
import {pieces,validate} from '../app/furniture.js'
import {makeTemplate,mergeLibrary,instantiateTemplate} from '../app/templates.js'
import {fittingTypes,resolveFeatures} from '../app/machining30-model.js'
import {newOperation,operationForm,hardwareForm,newFitting} from '../app/machining30-forms.js'
import {inspectFittings32,measured32} from '../app/componentSpec32.js'
import {orderData} from '../app/production30.js'
import {dresser31} from '../app/movento31.js'
const cat=catalog(JSON.parse(readFileSync(new URL('../app/catalog.json',import.meta.url),'utf8')))
const archival=o=>JSON.parse(JSON.stringify(o))
const misses=result=>result.parts.flatMap(p=>(p.issues||[]).filter(i=>i.blocking).map(i=>p.key+' · '+i.message))
const order=o=>orderData('Náčrt',[o],cat)
const purchased=(r,code)=>r.hardware.filter(h=>h.code===code).reduce((n,h)=>n+h.count,0)
const pattern=kind=>new Set(general32.filter(c=>c.type===kind).map(c=>c.id))

test('běžná součást je bez značky a vrtání, související položky mají samostatný odborný předpis',()=>{
  const all=[...general32,...components31],search=makeSearch32(all)
  assert.equal(new Set(all.map(c=>c.id)).size,all.length)
  assert.ok(pattern('dowel').size>3)
  for(const entry of general32){
    const c=fitting31(entry)
    assert.equal(c.code,'');assert.equal(c.manufacturer,'')
    assert.ok(fittingTypes[c.type]);assert.deepEqual(c.holes,[])
    assert.ok(c.unit&&c.name)
  }
  for(const q of ['kolik 8x30','kolíček 8 × 30','tybl 8*30','Ø8 × 30']){
    const found=search(q)
    assert.ok(found.some(c=>c.general&&c.type==='dowel'),q)
    assert.ok(found.some(c=>c.code==='267.83.230'),q)
  }
  assert.ok(search('Ø5').some(c=>c.code==='16181'))
  assert.ok(!search('Ø5').some(c=>c.code==='267.83.230'))
  assert.ok(search('suplik').some(c=>c.id==='blum-movento-500'))
  for(let n=1;n<=7;n++){
    const rows=searchComponents31('0400020'.slice(0,n),'band')
    assert.equal(rows.filter(c=>c.code==='040.0020.').length,3,'délka prefixu '+n)
  }
  assert.equal(search('71B3690')[0].holes.length,0)
  assert.ok(search('173H7130').some(r=>r.type==='plate'))
})

test('rozměr formátu se uloží s konkrétní deskou, odkaz na zdroj není texturou',()=>{
  for(const b of components31.filter(c=>c.kind==='board')){
    const m=archival(board31(b))
    assert.deepEqual([m.stockWidth,m.stockHeight,m.thickness],[b.length,b.width,b.thickness])
    assert.equal(m.reference,b.source);assert.equal(m.source,undefined)
    assert.equal(cat[m.id].stockWidth,m.stockWidth)
  }
})

test('montážní sada přenese rozteč a odměření, nikdy konkrétní výběr předchozího výrobku',()=>{
  const d={id:'ab',type:'shelf',a:'Police',b:'Stojina',ai:0,bi:1,aSlot:{bay:1,shelf:2},targetB:'bar',
    include:[[1,0]],exclude:[[3,2]],layout:'fixed',spacing:'32*2',distances:'22;36;41'}
  const entry=createRecipe('Podepření','joint',d)
  assert.deepEqual(entry.recipe,{type:'shelf',layout:'fixed',spacing:'32*2',distances:'22;36;41'})
  assert.throws(()=>ownEntries({workshop31:[{...entry,recipe:d}]}),/odkaz/)
})

test('všech 17 voleb včetně prázdné · výroba, úprava rozměrů a znovunačtení beze změn uložených dat',()=>{
  assert.equal(Object.keys(presets).length,17)
  for(const key of Object.keys(presets)){
    const o=preset32(key)
    if(key==='blank'){assert.equal(o.nodes.length,0);continue}
    const original=archival(o),before=order(o)
    assert.deepEqual(misses(before),[],key)
    const skipped=before.parts.filter(p=>before.cutting.skipped.includes(p.id)&&!p.axis&&!p.plan&&!p.profile)
    assert.deepEqual(skipped.map(p=>p.key),[],key+' · přesah skladového formátu')
    assert.deepEqual(archival(o),original)
    const changed=archival(o);changed.w+=60;changed.mirror=true
    const after=order(changed)
    assert.deepEqual(misses(after),[],key)
    assert.equal(before.parts.length,after.parts.length,key)
    assert.deepEqual(before.hardware,after.hardware,key)
  }
  assert.equal(customProduct('shelves').joints,undefined)
})
test('sedm distribuovaných ukázek projde skutečným vložením, ověřením, výrobou a zrcadlením',()=>{
  const lib=JSON.parse(readFileSync(new URL('../samples/3.1/Výrobní šablony.json',import.meta.url),'utf8').replace(/^\uFEFF/,''))
  assert.equal(lib.templates.length,7)
  const templates=mergeLibrary({materials:{},templates:[]},lib,cat).templates
  for(const tpl of templates){
    const p=project(10000,5000),item=instantiateTemplate(tpl,p,cat)
    p.objects=item.objects||[item.o];Object.assign(p.materials,item.materials)
    validate(p)
    const data=()=>orderData(tpl.name,p.objects,{...cat,...p.materials})
    const first=data()
    for(const obj of p.objects)obj.mirror=true
    const second=data()
    assert.deepEqual(misses(first),[],tpl.name)
    assert.deepEqual(misses(second),[],tpl.name)
    assert.equal(second.parts.length,first.parts.length)
    assert.deepEqual(second.hardware,first.hardware)
  }
})

test('naložení tří čel vestavěné skříně má tři odlišné ověřitelné předpisy, bez průniku na stojině',()=>{
  const o=preset32('wardrobe'),r=order(o)
  const joints=o.joints.filter(j=>j.type==='hinge')
  assert.deepEqual(joints.map(j=>[j.ai,j.bi,j.code,j.secondaryCode]),[
    [0,0,'71B3590','173H7100'],[2,1,'71B3590','173H7130'],[2,2,'71B3690','173H7100']])
  assert.equal(purchased(r,'71B3590'),10);assert.equal(purchased(r,'71B3690'),5)
  assert.deepEqual(misses(r),[])
  o.params.find(p=>p.id==='patra').value=0
  assert.equal(purchased(order(o),'16181'),12)
})

function sketch(){
  const s=newSketch32()
  s.plinth=80
  splitBay32(s,0)
  const [left,right]=s.bays
  addShelf32(left,'adjustable');addShelf32(right,'fixed')
  left.hand='left';right.hand='right'
  left.shelves[0].front=67
  resizeBay32(s,0,600)
  return s
}
test('od nárysu k výrobě · vlastní polohy, dvě pole, kování, změna počtu, zrcadlo, nulová police',()=>{
  const s=sketch(),{o,holes,parts}=sketchProduct32(s)
  assert.deepEqual(bays32(s).map(b=>b.width),[600,546])
  const p=project(5000,3500);p.objects=[o];validate(p)
  const tpl=archival(makeTemplate(p,p.objects,{name:'Sestava',category:'Zkouška'},cat))
  const clone=instantiateTemplate(tpl,project(),cat).o
  clone.w+=80;clone.mirror=true
  const result=order(clone)
  assert.deepEqual(misses(result),[])
  assert.equal(result.parts.length,parts)
  assert.equal(result.parts.flatMap(p=>p.operations).length,holes)
  assert.deepEqual(solveProduct(clone).params.pole2,626)
  assert.equal(purchased(result,'16181'),4)
  assert.equal(purchased(result,'71B3590'),4)
  assert.equal(purchased(result,'101.20.753'),2)
  const left=result.parts.find(p=>p.key==='Levy_0')
  const holesLeft=left.operations.filter(op=>op.diameter===5).map(op=>op.u)
  assert.deepEqual(holesLeft,[44,clone.d-clone.back-clone.t-12-67])
  assert.equal(result.consumables.find(r=>r.name.startsWith('Šrouby')).quantity,4)
  assert.ok(result.consumables.some(r=>r.unit==='m²'&&r.name.includes('PVAc')))
  assert.ok(result.consumables.every(r=>r.estimate&&r.ids.length&&r.quantity>0))
  const count=clone.params.find(p=>p.id==='pocet1_1')
  count.value=3
  assert.equal(purchased(order(clone),'16181'),12)
  count.value=0
  assert.equal(purchased(order(clone),'16181'),0)
  assert.equal(purchased(order(o),'16181'),4)
})

test('náčrt se zásuvkami a deskou, kótování, světlosti a ochrana před chybnými polohami',()=>{
  const s=sketch()
  s.bays[0].drawers=2
  setDimension32(s,'top',38);setDimension32(s,'h',1250)
  setDimension32(s,'w',1280)
  const {o}=sketchProduct32(s)
  assert.deepEqual(misses(order(o)),[])
  assert.ok(solveProduct(o).items.some(p=>p.id==='Pracovni'&&p.h===38))
  assert.throws(()=>resizeBay32(s,0,1200),/120/)
  s.bays[0].shelves[0].shift=-500
  assert.throws(()=>sketchProduct32(s),/nevejdou/)
})

test('samostatné kování · změna známého Ø nebo rozteče nesmí projít pod původním číslem',()=>{
  const d=fitting31(findComponent31('dowel-8x30')),h=fitting31(findComponent31('elemental-128'))
  d.holes[0].diameter=6;h.holes[0].stepU=110
  const o=customProduct('blank',{nodes:[node('board','Deska','Deska',{hardware:[
    {...d,u:45,v:60,face:'z+'},{...h,u:200,v:80,face:'z+'}
  ]})]})
  const issues=misses(order(o))
  assert.ok(issues.some(t=>t.includes('Ø8')))
  assert.ok(issues.some(t=>t.includes('128')))
})

test('vlastní měření bez značky přetrvá přesun, při změně výsledku vzorce vyžaduje nové ověření',()=>{
  const o=customProduct('blank',{nodes:[node('board','Deska','Deska')]})
  const d={type:'custom',name:'Příchytka',face:'z+',reference32:'Fyzický vzorek',revision32:'01',u:32,v:50,
    holes:[{u:0,v:0,diameter:'T/3',depth:8}]}
  o.nodes[0].hardware=[d]
  const data=()=>resolveFeatures(o,pieces(o)[0],solveProduct(o).items[0])
  d.verification32=measured32(d,data())
  d.u=90
  assert.deepEqual(misses(order(archival(o))),[])
  o.t=21
  assert.ok(misses(order(o)).some(s=>s.includes('měření')))
  d.verification32=measured32(d,data())
  assert.deepEqual(misses(order(o)),[])
})

test('hrot, zbytek a označení stupně mají odlišná pole v operaci i u kování',()=>{
  const b={w:300,d:400,h:18},face='z+'
  const op=operationForm({draft:newOperation(b,face)},b,false,[face])
  const fit=hardwareForm({draft:newFitting(b,face,'dowel')},false,[face],[])
  for(const k of ['tip','web','stepGroup']){
    assert.ok(op.form.includes('data-mkey="'+k+'"'))
    assert.ok(fit.form.includes('data-mkey="holes.0.'+k+'"'))
  }
})
test('MOVENTO při nule nekupuje výsuvy a nevrtá otvory, při obnově znovu spočítá kusy',()=>{
  const o=dresser31(),n=o.params.find(p=>p.id==='pocet')
  n.value=0
  const empty=order(o)
  assert.equal(empty.parts.length,5)
  assert.equal(purchased(empty,'760H5000S'),0)
  assert.equal(purchased(empty,'661.1450.HG'),0)
  assert.ok(!empty.parts.some(p=>p.operations.some(op=>op.diameter===5&&op.depth===13)))
  n.value=2
  assert.equal(purchased(order(o),'760H5000S'),4)
})

test('samostatné varianty katalogu projdou kontrolou vrtání na správné ploše',()=>{
  const hardware=components31.filter(c=>c.kind==='hardware')
  for(const c of hardware){
    const t=c.minThickness||18
    const dims=c.origin?{w:t,d:750,h:600}:{w:1500,d:600,h:t}
    const o=customProduct('blank',{nodes:[node('board','Part','Panel',{...dims,
      hardware:[{face:c.origin?'x+':'z+',u:750,v:310,...fitting31(c)}]})]})
    const data=resolveFeatures(o,pieces(o)[0],solveProduct(o).items[0])
    const problems=[]
    inspectFittings32(data,(message,field,blocking)=>{if(blocking)problems.push(message)})
    assert.deepEqual(problems,[],c.id)
  }
})
test('rozdělená záda leží na ose příček, každá polovina dostává vlastní vruty',()=>{
  const o=preset32('wardrobe'),r=order(o)
  const panels=r.parts.filter(p=>p.key.startsWith('Zada_'))
  assert.equal(panels.length,3)
  assert.ok(Math.abs(panels.reduce((s,p)=>s+p.w,0)-o.w)<1e-6)
  assert.ok(panels.every(p=>!r.cutting.skipped.includes(p.id)))
  for(const panel of panels){
    const screws=panel.operations.filter(o=>o.mate?.startsWith('Steny_'))
    assert.equal(screws.length,10)
    assert.ok(screws.every(h=>h.u>=o.t/4-1e-5&&panel.w-h.u>=o.t/4-1e-5))
  }
})
test('náčrt s nulovým soklem a horní deskou je umí později aktivovat a vrátit',()=>{
  const s=newSketch32(),{o}=sketchProduct32(s)
  const a=order(o)
  const plinth=o.params.find(p=>p.id==='sokl'),top=o.params.find(p=>p.id==='deska')
  plinth.value=100;top.value=38
  const b=order(o)
  assert.equal(b.parts.length,a.parts.length+3)
  assert.deepEqual(misses(b),[])
  plinth.value=top.value=0
  assert.deepEqual(order(o).hardware,a.hardware)
})
