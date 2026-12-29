import test from 'node:test'
import assert from 'node:assert/strict'
import {project,History,copy} from '../app/project.js'
import {customProduct,solveProduct} from '../app/builder-model.js'
import {pieces,validate} from '../app/furniture.js'
import {orderData} from '../app/production30.js'
import {newJoint} from '../app/joints31.js'
import {componentJoint} from '../app/joint-panel31.js'
import {mergeLibrary} from '../app/templates.js'
import {findComponent31,band31,fitting31} from '../app/components31.js'
import {createRecipe,ownEntries,patchEdges} from '../app/workshop31.js'

const library=()=>({templates:[],materials:{}})
function sample(){
  const p=project(),o=customProduct('shelves')
  o.joints=[newJoint('dowel','Levy','Police')]
  p.objects=[o]
  return p
}
test('saved hardware, drill, joint and tape are independent, importable and portable across projects',()=>{
  const joint=newJoint('hinge','Levy','Dvere',{count:3,ai:1,bi:2})
  const slide={...fitting31(findComponent31('blum-movento-500')),face:'x-'}
  const workshop31=[createRecipe('Pant','joint',joint),createRecipe('Lišta','hardware',slide),
    createRecipe('Vrták','operation',{kind:'drill',face:'x-',u:14,v:32,diameter:6,depth:8}),
    createRecipe('Dlouhé','band',band31(findComponent31('abs-white-2')),[0,1,1])]
  const source={...library(),workshop31}
  const dest=mergeLibrary(library(),JSON.parse(JSON.stringify(source)))
  assert.equal(ownEntries(mergeLibrary(dest,source)).length,4)
  const [hardware,runner,,edge]=dest.workshop31
  const attached=componentJoint({own:hardware,type:'hinge'},'A','B')
  assert.deepEqual([attached.a,attached.b,attached.ai,attached.bi,attached.count],['A','B',-1,-1,3])
  assert.notEqual(attached.id,joint.id)
  runner.recipe.holes[0].u=900
  assert.notEqual(slide.holes[0].u,900)
  assert.deepEqual(edge.sides,[0,1])
  assert.throws(()=>mergeLibrary(library(),{...library(),workshop31:[{...edge,sides:[-1]}]}),/hran/)
})
test('batch maps display-side tape to local edges exactly once and preserves the opposite edge',()=>{
  const p=sample(),o=p.objects[0]
  const draft={...band31(findComponent31('abs-white-2')),trim:1,allowance:20}
  for(const id of ['Dno','Horni']){
    const node=o.nodes.find(n=>n.id===id)
    node.flip=id==='Horni'
    const b=pieces(o).find(t=>t.nodeId===id)
    node.bands=patchEdges({node,b,axis:'z',draft,indices:[0,1]})
    node.bands=patchEdges({node,b,axis:'z',draft:{...draft,thickness:1},indices:[0]})
    assert.equal(node.bands.length,2)
  }
  for(const mirror of [false,true]){
    const data=orderData('Hrany',[{...o,mirror}],{})
    for(const p of data.parts.filter(b=>/^(Dno|Horni)_/.test(b.key))){
      assert.equal(p.bands.find(e=>e.edge===(mirror?'x+':'x-')).thickness,1)
      assert.equal(p.final.w-p.core.w,3)
      assert.equal(p.rough.w,p.final.w-1)
    }
  }
})
test('pose updates share geometry, preserve history, reject invalid location and never skip revalidation on changes',()=>{
  const source=sample(),o=source.objects[0],h=new History(source,validate)
  h.reposition('move',[{...o,x:300,y:200,angle:90}])
  assert.equal(h.p.objects[0].nodes,o.nodes)
  assert.equal(o.x,0)
  assert.throws(()=>h.reposition('bad',[{...o,x:Infinity}]),/polohu/)
  assert.equal(h.p.objects[0].x,300)
  assert.throws(()=>h.run('drill',d=>{d.objects[0].joints[0].diameter=-8}),/průměr/)
  assert.equal(o.joints[0].diameter,8)
  h.run('edit',d=>{d.objects[0].joints[0].count=3})
  assert.equal(o.joints[0].count,2)
  h.move();h.move()
  assert.equal(h.p,source)
  h.move(true);assert.equal(h.p.objects[0].x,300)
})
test('moving an attached countertop copies both support and cutouts before resolving',()=>{
  const p=project()
  const a=customProduct(),b=customProduct('cabinet',{x:a.w})
  const top={id:'top',name:'Deska',type:'panel',w:1800,d:480,h:30,x:0,y:0,z:a.h,angle:0,parts:{},
    holes:[{source:b.id,x:1220,y:50,w:100,d:200}],support:{ids:[a.id,b.id]}}
  p.objects=[a,b,top]
  const h=new History(p,validate),before=copy(p)
  h.reposition('přesun',[{...b,x:1030}])
  assert.deepEqual(p,before)
  assert.equal(h.p.objects[2].holes[0].x,1430)
  h.reposition('posun',[{...b,y:40}])
  assert.equal(h.p.objects[2].support.misaligned,true)
  assert.deepEqual(p,before)
})
test('dimensions, formulas and counts report the matching input control',()=>{
  const o=customProduct('shelves')
  assert.throws(()=>solveProduct({...o,w:0}),e=>e.field==='o.w'&&/Šířka/.test(e.message))
  o.nodes[0].h=''
  assert.throws(()=>solveProduct(o),e=>e.field==='n.h'&&/výška/.test(e.message))
  o.params[0].value=''
  assert.throws(()=>solveProduct(o),e=>e.field==='p.0.value')
})
