import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {components31,findComponent31,searchComponents31,fitting31,band31,board31} from '../app/components31.js'
import {newFitting} from '../app/machining30-forms.js'
import {customProduct,node,solveProduct} from '../app/builder-model.js'
import {fittingTypes,tapeTypes} from '../app/machining30-model.js'
import {newJoint} from '../app/joints31.js'
import {orderData,productionParts,builderFeatures} from '../app/production30.js'
import {catalog} from '../app/catalog.js'
import {project} from '../app/project.js'
import {validate,pieces} from '../app/furniture.js'
import {checkFit} from '../app/builder-view.js'
import {makeTemplate,updateDefaults,instantiateTemplate} from '../app/templates.js'
import {dresser31} from '../app/movento31.js'

const hardware=searchComponents31('','hardware'),boards=searchComponents31('','board'),bands=searchComponents31('','band')
const part=(id,config={})=>node('board',id,id,{w:900,d:600,h:18,...config})
const order=(nodes,options={})=>productionParts([customProduct('blank',{nodes,...options})],{}).parts
function manual(c,face='y+'){
  const board=face[0]==='x'?part('A',{w:30,d:800,h:600}):part('A',{d:30,h:600})
  const fit={...newFitting(board,face,c.type),...fitting31(c)}
  return order([{...board,hardware:[fit]}])[0]
}
const ids=(...args)=>searchComponents31(...args).map(c=>c.id)

test('catalog references are unique, immutable, searchable and have technical sources',()=>{
  const guide=readFileSync(new URL('../docs/KNIHOVNA31.md',import.meta.url),'utf8')
  assert.equal(components31.length,new Set(components31.map(c=>c.id)).size)
  assert.equal(components31.length,hardware.length+boards.length+bands.length)
  for(const c of components31){
    assert.equal(findComponent31(c.id),c)
    assert.ok(Object.isFrozen(c))
    for(const key of ['brand','category','type','size','name','note'])assert.ok(c[key].trim(),c.id+' '+key)
    for(const url of [c.source,c.drawing].filter(Boolean)){
      assert.equal(new URL(url).protocol,'https:',c.id)
      assert.ok(guide.includes(url),'missing catalog reference for '+c.id)
    }
    assert.ok(c.source)
    if(c.code)assert.ok(ids(c.code,c.kind).includes(c.id),c.id+' '+c.code)
    if(c.kind==='hardware')assert.ok(c.code&&fittingTypes[c.type],c.id)
    if(c.kind==='band')assert.ok(tapeTypes[c.type],c.id)
    if(c.joint)assert.equal(c.type,c.joint,c.id)
    if(c.jointDefaults?.secondaryCode){
      const other=hardware.find(r=>r.brand===c.brand&&r.code===c.jointDefaults.secondaryCode)
      assert.ok(other,c.id+' has no matching partner')
      assert.equal(other.name,c.jointDefaults.secondaryName)
      assert.equal(other.type,c.joint==='hinge'?'plate':'bolt')
    }
  }
  assert.equal(findComponent31('missing'),undefined)
  assert.deepEqual(new Set(boards.map(c=>c.type)),new Set(['mdf','hdf','chipboard','plywood','solid']))
  assert.deepEqual(new Set(bands.map(c=>c.type)),new Set(['ABS','PVC','veneer']))
  for(const brand of ['Blum','Hettich','Lamello','Häfele','Ostermann'])assert.ok(ids(brand).length>0)
})

test('Czech names, decimal commas, spacing, dimensions and order numbers select the same references',()=>{
  for(const q of ['Haefele kolik 8 x 30 mm','HÄFELE KOLÍK 8×30','kolik 8mm × 30 mm','dowel 8 30'])
    assert.deepEqual(ids(q),['dowel-8x30','dowel-8x30-glue'])
  for(const q of ['26783230','267 83 230','267.83.230'])assert.deepEqual(ids(q),['dowel-8x30'])
  assert.deepEqual(ids('blum 500'),['blum-movento-500'])
  assert.deepEqual(ids('SPAX 4*40'),['spax-4x40'])
  assert.deepEqual(ids('3,5 × 25 hospa'),['hospa-675'])
  assert.deepEqual(ids('Ostermann 23x0,4'),['abs-white-thin'])
  assert.deepEqual(ids('H3180 TM37','board'),['egger-h3180-tm37'])
  assert.equal(ids('H3180 TM37','band').length,2)
  assert.equal(ids('Cabineo X','joint').length,0)
  assert.ok(ids('cabineo x','hardware').length>0)
})

test('all fitting templates run in the actual machining model, with independent editable rows',()=>{
  for(const c of hardware){
    const p=manual(c,c.origin?'x+':'y+')
    const expected=c.holes.reduce((n,h)=>n+h.countU*h.countV,0)
    assert.equal(p.operations.length,expected,c.id)
    assert.equal(p.hardware.length,1)
    assert.equal(p.hardware[0].code,c.code)
    assert.equal(p.hardware[0].category,c.purchaseCategory)
    assert.equal(p.hardware[0].manufacturer,c.brand)
    assert.equal(p.hardware[0].count,1)
    if(c.holes.length){
      const a=fitting31(c)
      a.holes[0].diameter=555
      assert.notEqual(fitting31(c).holes[0].diameter,555)
    }
  }
  assert.throws(()=>fitting31(boards[0]),/kování/)
  assert.throws(()=>band31(hardware[0]),/hranu/)
  assert.throws(()=>board31(bands[0]),/deskový/)
})

test('each paired record creates the expected number of physical components and matching operations',()=>{
  for(const c of searchComponents31('','joint')){
    const t=c.minThickness??18
    const a=part('A',{w:18,d:540,h:800})
    const b=c.joint==='hinge'?node('door','B','B',{x:2,y:540,z:2,w:440,d:18,h:796}):
      part('B',{x:18,w:500,d:530,h:t,z:300})
    const j=newJoint(c.joint,'A','B',{name:c.name,manufacturer:c.brand,code:c.code,...c.jointDefaults})
    const [left,right]=order([a,b],{joints:[j]})
    const purchased=[...left.hardware,...right.hardware]
    assert.equal(purchased.filter(h=>h.code===c.code).reduce((n,h)=>n+h.count,0),2,c.id)
    if(j.secondaryCode)assert.equal(purchased.find(h=>h.code===j.secondaryCode)?.count,2,c.id)
    const holes=left.operations.length+right.operations.length
    assert.equal(holes,{dowel:4,confirmat:4,cam:6,screw:4,shelf:2,hinge:10}[c.joint],c.id)
    if(c.joint==='cam'){
      const d=c.jointDefaults
      assert.ok(right.operations.some(h=>h.diameter===15&&h.depth===d.depth&&h.u===34),c.id)
      assert.ok(right.operations.some(h=>h.diameter===8&&h.face==='x-'&&h.depth===34),c.id)
    }
  }
})

test('all bands give the expected core and each board has a persistent material id',()=>{
  for(const item of bands){
    const [p]=order([part('A',{bands:['x+','x-','y+','y-'].map(edge=>({...band31(item),edge}))})])
    assert.equal(p.bands.length,4)
    assert.ok(Math.abs(p.core.w-(900-2*item.thickness))<1e-8)
    assert.ok(Math.abs(p.core.d-(600-2*item.thickness))<1e-8)
    assert.ok(p.bands.every(e=>e.code===item.code&&e.width===item.width))
  }
  const materials=catalog([])
  for(const item of boards){
    const m=materials[board31(item).id]
    assert.equal(m.kind,'materials')
    assert.match(m.color,/^#[0-9a-f]{6}$/i)
    assert.equal(m.decor,item.decor)
    assert.equal(m.thickness,item.thickness)
    assert.ok(item.width>item.thickness&&item.length>=item.width)
  }
  assert.equal(new Set(boards.map(c=>board31(c).id)).size,boards.length)
})

test('mounting distances measured inwards from the front on both carcass sides',()=>{
  for(const [id,distances] of [
    ['blum-movento-250',[19,37,69,197]],['blum-movento-350',[19,37,69,261]],
    ['blum-movento-500',[19,37,69,261,293]],['quadro-9047770',[37,69,293,325]],
    ['quadro-9105119',[37,69,293,325]],['quadro-9047626',[37,69,357,389]]
  ]){
    for(const face of ['x+','x-']){
      const p=manual(findComponent31(id),face)
      assert.deepEqual(p.operations.map(op=>p.d-op.u),distances)
      assert.ok(p.operations.every(op=>op.face===face&&op.v===p.h/2&&op.diameter===5&&op.depth===13))
    }
  }
  const plate=manual(findComponent31('hettich-plate'),'x-')
  assert.deepEqual(plate.operations.map(op=>[plate.d-op.u,op.v,op.diameter,op.depth]),[[37,284,5,12],[37,316,5,12]])
})

test('builder checks actual drawer bottom clearance in both side grooves',()=>{
  function fit(d,side,patch){
    const o=Object.assign(dresser31(),{d})
    if(side)Object.assign(o.nodes.find(n=>n.id===side).operations[0],patch)
    const sol=solveProduct(o),list=pieces(o,{solution:sol})
    return checkFit(o,list,builderFeatures(o,list,sol))
  }
  assert.equal(fit(527),'')
  assert.match(fit(526),/MOVENTO 500.*503 mm/)
  assert.match(fit(500),/Průnik/)
  for(const id of ['BokL','BokP']){
    assert.match(fit(560,id,{depth:3.9}),/Průnik/)
    assert.match(fit(560,id,{width:'d-17'}),/Průnik/)
    assert.match(fit(560,id,{v:14}),/Průnik/)
  }
})

test('MOVENTO flags shallow cabinets while retaining editable projects on either side of the limit',()=>{
  for(const [d,back,t,minimum] of [[500,6,18,527],[526,6,18,527],[527,6,18,527],[530,10,18,531],[532,10,19,532]]){
    const design=project(5000,3500)
    const o=Object.assign(dresser31(),{d,back,t,mirror:d%2===0})
    design.objects=[o]
    validate(design)
    const {parts}=orderData(o.name,[o],catalog([]))
    const issues=parts.filter(p=>p.warnings.some(w=>w.includes('MOVENTO 500')&&w.includes('503 mm')))
    assert.equal(issues.length,d<minimum?2:0,'Depth '+d)
  }
})

test('MOVENTO 760H 500 assembly survives project round-trip, resize, mirror and drawer count changes',()=>{
  const design=project(5000,3500)
  design.objects=[dresser31()]
  validate(design)
  const options={name:'Zásuvková komoda',category:'Ložnice'}
  const template=JSON.parse(JSON.stringify(makeTemplate(design,design.objects,options)))
  for(const [w,h,d,count,mirror] of [[800,760,560,3,false],[650,940,585,4,true],[915,620,550,2,false]]){
    const updated=updateDefaults(template,{...options,values:{0:{w,h,d,params:{0:count}}}},true)
    const {o}=instantiateTemplate(updated,design)
    o.mirror=mirror
    const result=orderData(o.name,[o],catalog([]))
    const get=name=>result.parts.find(p=>p.key===name)
    const purchased=code=>result.purchases.filter(h=>h.code===code).reduce((n,h)=>n+h.quantity,0)
    assert.equal(result.parts.length,5+count*6)
    assert.equal(purchased('760H5000S'),2*count)
    assert.equal(purchased('661.1450.HG'),10*count)
    assert.equal(purchased('T51.7601'),2*count)
    assert.equal(purchased('101.20.753'),count)
    assert.equal(purchased('267.83.130'),8*count)
    const side=get('Levy_0')
    const drills=side.operations.filter(op=>op.fitting===0)
    assert.equal(drills.length,5*count)
    for(let i=0;i<count;i++){
      const sideZ=get('BokL_'+i),bottom=get('DnoZ_'+i),rear=get('Zadni_'+i),front=get('Predni_'+i),face=get('Celo_'+i)
      assert.equal(rear.w,w-2*o.t-42)
      assert.equal(sideZ.d,490)
      assert.equal(sideZ.z+13,bottom.z)
      assert.equal(bottom.y,rear.y)
      const holes=rear.operations.filter(op=>op.face==='y-')
      assert.deepEqual(holes.map(op=>op.u).sort((a,b)=>a-b),[7,rear.w-7])
      assert.ok(holes.every(op=>op.depth===10&&op.diameter===6&&rear.z+op.v===bottom.z+11))
      const row=drills.filter(op=>Math.abs(op.v-bottom.z-9.5)<1e-6)
      assert.deepEqual(row.map(op=>side.d-op.u),[19,37,69,261,293])
      const coords=p=>p.operations.filter(op=>op.through&&op.diameter===5).map(op=>[p.x+op.u,p.z+op.v])
      assert.deepEqual(coords(front),coords(face))
    }
  }
})
