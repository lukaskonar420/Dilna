import test from 'node:test'
import assert from 'node:assert/strict'
import {customProduct,solveProduct,node} from '../app/builder-model.js'
import {project} from '../app/project.js'
import {copyAssembly,moveAssembly,distribute,gridPatch,references,assemblyMembers} from '../app/builder-groups30.js'
import {orderData,reflectPart} from '../app/production30.js'
import {create,validate} from '../app/furniture.js'
import {makeTemplate,instantiateTemplate} from '../app/templates.js'
import {presets} from '../app/builder-presets.js'
import {cutList} from '../app/cutting30.js'
import {changeParameter} from '../app/builder-parameters.js'
const job=(...objects)=>orderData('Výroba',objects,{})
test('factory cabinets cut the correct 18 mm stock including the bevel envelope',()=>{
  const {parts}=job(create('base'),create('attic'))
  for(const p of parts.filter(p=>p.key==='left'||p.key==='right'||p.key.endsWith('partition'))){
    assert.equal(p.thicknessAxis,'x');assert.equal(p.final.w,18)
  }
  const [cap,incline]=parts.filter(p=>p.key==='cap')
  assert.equal(cap.thicknessAxis,'z')
  assert.equal(incline.core.h,18)
  assert.ok(incline.rough.w>Math.hypot(incline.w,850))
  assert.ok(incline.profile[1][1]<0)
})
test('all recipes can be modified, stored, reinserted and cut with consistent identifiers',()=>{
  for(const k of Object.keys(presets).filter(k=>k!=='blank')){
    const p=project(),o=customProduct(k)
    p.objects=[o];o.w+=20
    validate(p)
    const source=makeTemplate(p,[o],{name:o.name,category:'Zakázky'})
    const restored=instantiateTemplate(JSON.parse(JSON.stringify(source)),project()).o
    assert.notEqual(o.id,restored.id)
    const a=job(o),b=job(restored)
    assert.deepEqual(a.parts,b.parts,k)
    assert.equal(a.parts.length,a.bom.reduce((n,x)=>n+x.quantity,0),k)
    assert.equal(a.parts.length,a.cutting.skipped.length+a.cutting.sheets.reduce((n,s)=>n+s.placements.length,0))
  }
})
test('factory cap, cutout, blind side drilling, face grain and trim all survive reflection',()=>{
  const original=customProduct('drillPanel',{angle:27}),p=job(original).parts[0]
  assert.equal(p.operations.length,30)
  const mirror=job({...original,mirror:true}).parts[0]
  assert.deepEqual(new Set(mirror.operations.map(o=>o.face)),new Set(['x-','x+','y-','y+','z-','z+']))
  assert.equal(mirror.operations[0].u,690)
  assert.equal(mirror.operations.find(o=>o.kind==='cutout').u,74)
  assert.equal(mirror.operations.find(o=>o.kind==='round').end[0],740)
  assert.deepEqual(reflectPart(mirror,original.w).operations,p.operations)
  const cabinet=customProduct('linenPress')
  const tops=job(cabinet).parts.filter(p=>p.key.startsWith('Puda'))
  assert.deepEqual(tops[0].core,{w:956,d:476,h:18})
  assert.deepEqual(tops[0].rough,{w:960,d:480,h:18})
  assert.equal(job(cabinet).hardware[0].count,4)
  assert.equal(job(cabinet).parts.find(p=>p.key.startsWith('Bok')).grain,'z')
  const renamed=changeParameter(cabinet,1,{id:'nova',label:'Nová',value:160})
  const front=job(renamed).parts.find(p=>p.key.endsWith('_front'))
  assert.equal(front.operations[1].u-front.operations[0].u,160)
  assert.throws(()=>changeParameter(cabinet,1,null))
})
test('group clone rewrites internal links and movement does not double-apply offsets',()=>{
  const o=customProduct('blank')
  o.nodes=['A','B','C'].map((id,i)=>node('board',id,id,{assembly:i?'Box/Vnitřní':'Box',x:[0,80,300][i],w:30}))
  distribute(solveProduct(o).items,'x')
  assert.equal(solveProduct(o).items[1].x,150)
  assert.deepEqual(new Set(references(o.nodes[1])),new Set(['A','B','C']))
  const copies=copyAssembly(o,'Box')
  assert.equal(assemblyMembers(o,'Box 2').length,3)
  assert.deepEqual(new Set(references(copies[1])),new Set(copies.map(n=>n.id)))
  moveAssembly(o,'Box 2',[150,10,5])
  assert.deepEqual(solveProduct(o).items.map(p=>p.x),[0,150,300,150,300,450])
  assert.equal(orderData('Box',[o],{},{group:'Box 2/Vnitřní'}).parts.length,2)
  assert.equal(job(o).bom.length,4)
})
test('three-dimensional arrays use independent indices and preserve symbolic steps',()=>{
  const o=customProduct('blank')
  const n=node('beam','A','Kolík',{w:10,d:20,h:30})
  Object.assign(n,gridPatch(n,[3,4,5],['w+G','d+G','h+G']))
  o.nodes=[n]
  const items=solveProduct(o).items
  assert.equal(new Set(items.map(p=>[p.x,p.y,p.z].join())).size,60)
  assert.deepEqual([items[59].x,items[59].y,items[59].z],[26,69,132])
  assert.throws(()=>gridPatch(n,[4,6,6],[1,1,1]))
})
test('kerf, decor direction, thickness and rotation are strict stock constraints',()=>{
  const board={code:'oak',material:'Dub',grain:'x',thicknessAxis:'z',rough:{w:100,d:200,h:18}}
  const parts=Array.from({length:220},(_,id)=>({...board,id:String(id),grain:id%3?'x':'y'}))
  const {sheets}=cutList(parts,{width:613,height:810,kerf:3})
  for(const sheet of sheets){
    assert.ok(sheet.utilization>0&&sheet.utilization<=100)
    for(const [i,a] of sheet.placements.entries()){
      assert.equal(a.rotated,parts[a.id].grain==='y')
      assert.ok(a.x+a.w<=613&&a.y+a.h<=810)
      for(const b of sheet.placements.slice(i+1))
        assert.ok(a.x+a.w+3<=b.x||b.x+b.w+3<=a.x||a.y+a.h+3<=b.y||b.y+b.h+3<=a.y)
    }
  }
  assert.equal(cutList(parts.slice(0,1),{width:120,height:240}).skipped.length,1)
})
test('validation rejects damage to hole depth before scene replacement',()=>{
  const p=project()
  p.objects=[customProduct('drillPanel')]
  p.objects[0].nodes[0].operations[0].depth=500
  assert.throws(()=>validate(p))
})
