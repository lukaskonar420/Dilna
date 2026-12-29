import test from 'node:test'
import assert from 'node:assert/strict'
import {customProduct,node,parameter,solveProduct} from '../app/builder-model.js'
import {changeParameter} from '../app/builder-parameters.js'
import {copyAssembly,moveAssembly} from '../app/builder-groups30.js'
import {project} from '../app/project.js'
import {pieces,validate} from '../app/furniture.js'
import {makeTemplate,updateDefaults,instantiateTemplate} from '../app/templates.js'
import {builderFeatures,orderData,productionParts} from '../app/production30.js'
import {pointOnFace} from '../app/machining30-model.js'
import {components31,findComponent31,fitting31} from '../app/components31.js'
import {jointCandidates,jointPreview,newJoint} from '../app/joints31.js'
import {rotate} from '../app/geometry.js'
import {partPoint} from '../app/spatial.js'

const job=o=>orderData('Zakázka',[o],{})
const parts=o=>productionParts([o],{}).parts
const part=(rows,key)=>rows.find(p=>p.key===key)
const quantity=rows=>Object.fromEntries(rows.map(row=>[row.code,row.count??row.quantity]))
const both=(type,opts)=>['Levy','Pravy'].map(a=>newJoint(type,a,type==='hinge'?'Dvere':'Police',opts))
const recipe=(id,a='Levy')=>{
  const c=findComponent31(id)
  return newJoint(c.joint,a,c.joint==='hinge'?'Dvere':'Police',{...c.jointDefaults,manufacturer:c.brand,name:c.name,code:c.code})
}
const world=(b,op,depth=0)=>{
  const [x,y,z]=pointOnFace(b,op.face,op.u,op.v,depth)
  return [...partPoint({x:0,y:0,angle:0},b,x,y),b.z+z]
}
const same=(a,b)=>a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<1e-5,JSON.stringify([a,b])))
const readings=b=>b.operations.map(({face,u,v,depth,diameter,through})=>[face,u,v,diameter,depth,through])

test('one dowel produces two coaxial holes, one bill and one purchase, repeated at either side',()=>{
  const o=customProduct('cabinet',{joints:both('dowel',{start:35,end:45,count:3})})
  const saved=structuredClone(o)
  const {parts,bom,hardware,purchases}=job(o)
  assert.deepEqual(o,saved)
  assert.deepEqual(quantity(hardware),{'267.83.230':18})
  assert.deepEqual(quantity(purchases.filter(p=>p.kind==='fastener')),quantity(hardware))
  const left=part(parts,'Levy_0'),right=part(parts,'Pravy_0')
  assert.equal(left.hardware.length,3)
  assert.equal(bom.find(p=>p.key==='Police_0').quantity,3)
  const ids=new Set(parts.flatMap(p=>p.hardware.map(h=>h.id)))
  assert.equal(ids.size,6)
  for(let i=0;i<3;i++){
    const b=part(parts,'Police_'+i)
    assert.equal(b.hardware.length,0)
    assert.equal(b.operations.length,6)
    for(const a of [left,right]){
      const joint=a.hardware[i]
      assert.equal(joint.mate,b.key)
      const ends=b.operations.filter(op=>op.mate===a.key)
      assert.deepEqual(ends.map(op=>op.u),[35,(b.d-10)/2,b.d-45])
      for(const [k,op] of ends.entries()){
        const receiver=a.operations[i*3+k]
        assert.equal(receiver.fitting,i)
        assert.equal(op.fitting,undefined)
        assert.equal(op.jointId,joint.jointId)
        assert.equal(receiver.jointId,op.jointId)
        assert.equal(receiver.depth+op.depth,32)
        assert.equal(op.v,b.h/2)
        assert.equal(op.diameter,8)
        same(world(a,receiver),world(b,op))
      }
    }
  }
})

test('quarter-turn and common oblique rotations, node flip and whole product mirror preserve centre lines',()=>{
  for(const angle of [0,31,-115])for(const q of [-1,0,1,2])for(const mirror of [false,true]){
    const [dx,dy]=rotate([159,23],angle)
    const [w,d]=q%2?[334,300]:[300,334]
    const a=node('board','A','Levý bok',{x:191,y:0,z:100,w:18,d:400,h:1200,angle,flip:true})
    const b=node('shelf','B','Police',{x:200+dx-w/2,y:200+dy-d/2,z:580,w,d,angle:angle+90*q,flip:true})
    const j=newJoint('dowel','B','A',{count:4,start:30,end:90})
    const o=customProduct('blank',{mirror,nodes:[a,b],joints:[j]})
    const [first,second]=parts(o)
    assert.equal(first.operations[0].face,mirror?'x-':'x+')
    assert.deepEqual(first.operations.map(r=>r.u),[86,157.33333333,228.66666667,300])
    for(const [i,op] of first.operations.entries())same(world(first,op),world(second,second.operations[i]))
  }
})

test('all six contact normals yield opposed face operations without flipping the run direction',()=>{
  for(const normal of ['x','y','z'])for(const sign of [-1,1]){
    const axes=['x','y','z'],dims={x:'w',y:'d',z:'h'}
    const [run,narrow]=axes.filter(a=>a!==normal)
    const a=node('board','A','A',{w:400,d:400,h:400,[dims[normal]]:18})
    const b=node('board','B','B',{[normal]:sign>0?18:-250,[dims[normal]]:250,[run]:25,[dims[run]]:300,[narrow]:99,[dims[narrow]]:18})
    const o=customProduct('blank',{nodes:[a,b],joints:[newJoint('dowel','A','B',{start:24,end:50})]})
    const [first,second]=parts(o)
    for(const [i,op] of first.operations.entries()){
      assert.equal(op.face,normal+(sign>0?'+':'-'))
      assert.equal(second.operations[i].face,normal+(sign>0?'-':'+'))
      const p=world(first,op)
      same(p,world(second,second.operations[i]))
      assert.equal(p[axes.indexOf(run)],i?275:49)
      assert.equal(p[axes.indexOf(narrow)],108)
    }
  }
})

test('confirmats and screws drill from outside, leave a blind pilot and follow stock thickness',()=>{
  for(const type of ['confirmat','screw'])for(const t of [16,18,22]){
    const j=newJoint(type,'Pravy','Police',{bi:1,count:1,start:40,end:120})
    const o=customProduct('cabinet',{t,joints:[j]})
    const {parts,hardware}=job(o)
    const a=part(parts,'Pravy_0'),b=part(parts,'Police_1')
    const [pass]=a.operations,[pilot]=b.operations
    assert.deepEqual([pass.face,pass.through,pass.depth,pass.diameter],['x+',true,t,j.diameter])
    assert.deepEqual([pilot.face,pilot.through,pilot.depth,pilot.diameter],['x+',false,j.length-t+j.clearance,j.pilot])
    assert.equal(pilot.u,b.d/2-40)
    same(world(a,pass,t),world(b,pilot))
    assert.equal(part(parts,'Police_0').operations.length,0)
    assert.equal(hardware[0].count,1)
  }
})

test('cam bolt, edge bore and housing meet on the intended axis on both sides and both surfaces',()=>{
  for(const reverse of [false,true])for(const mirror of [false,true]){
    const o=customProduct('cabinet',{mirror,joints:both('cam',{reverse})})
    const {hardware,parts,purchases}=job(o)
    assert.deepEqual(quantity(hardware),{'262.26.034':12,'262.28.920':12})
    assert.deepEqual(quantity(purchases.filter(h=>h.kind==='fastener')),quantity(hardware))
    const b=part(parts,'Police_0')
    for(let i=0;i<8;i+=2){
      const edge=b.operations[i],cup=b.operations[i+1]
      const a=part(parts,edge.mate),pilot=a.operations[i/2%2]
      assert.equal(b.hardware[edge.fitting].code,'262.26.034')
      assert.equal(a.hardware[pilot.fitting].code,'262.28.920')
      assert.equal(cup.face,reverse?'z+':'z-')
      assert.equal(cup.depth,13.5)
      assert.equal(cup.diameter,15)
      assert.equal(edge.diameter,8)
      assert.equal(edge.depth,34)
      same(world(a,pilot),world(b,edge))
      same(world(b,edge,34),world(b,cup,9))
    }
  }
})

test('overlay hinges track actual doors including hand, plate centres, gap, open preview and mirroring',()=>{
  for(const [id,code,plate,base,depth,offset,pitch,wingDia,plateDia] of [
    ['blum-clip','71B3590','173H7100',11,13,9.5,45,8,2.5],
    ['hettich-sensys','9073605','9075080',12.5,12.8,5.5,52,2.5,5]
  ]){
    const o=customProduct('cabinet',{joints:[recipe(id),recipe(id,'Pravy')]})
    const {parts,hardware}=job(o)
    assert.deepEqual(quantity(hardware),{[code]:4,[plate]:4})
    assert.deepEqual(jointCandidates(o,'Levy','hinge'),['Dvere'])
    const open={...o,open:true},solution=solveProduct(open)
    const preview=builderFeatures(open,pieces(open,{solution}),solution)
    const reflected=job({...o,mirror:true})
    for(const [i,key] of ['Levy_0','Pravy_0'].entries()){
      const a=part(parts,key),b=part(parts,'Dvere_'+i)
      assert.deepEqual(preview[b.key].operations,b.operations)
      const tb=o.t-o.gap/2-base,inside=x=>i?b.w-x:x,x=tb+17.5
      assert.deepEqual(readings(b).slice(0,3),[
        ['y-',inside(x),100,35,depth,false],
        ['y-',inside(x+offset),100-pitch/2,wingDia,id==='blum-clip'?13:10,false],
        ['y-',inside(x+offset),100+pitch/2,wingDia,id==='blum-clip'?13:10,false]
      ])
      assert.equal(part(reflected.parts,b.key).operations[0].u,b.w-inside(x))
      for(const k of [0,1]){
        const hole=a.operations[2*k],cup=b.operations[3*k]
        assert.equal(a.z+hole.v+16,b.z+cup.v)
        assert.equal(hole.u,a.d-37)
        assert.equal(hole.face,i?'x-':'x+')
        assert.equal(hole.diameter,plateDia)
        assert.equal(hole.depth,12)
      }
    }
  }
})

test('shelf support has no fictitious hole or hardware charge on the shelf itself',()=>{
  const o=customProduct('shelves',{joints:both('shelf')})
  const {parts,hardware}=job(o)
  assert.deepEqual(quantity(hardware),{'16181':20})
  const a=part(parts,'Levy_0')
  for(let i=0;i<5;i++){
    const b=part(parts,'Police_'+i)
    same([a.operations[i*2].v+a.z],[b.z-3.75])
    assert.equal(b.operations.length,0)
    assert.equal(b.hardware.length,0)
  }
})

test('catalog paired hardware variants generate a working preview on the correct board',()=>{
  const options=components31.filter(c=>c.joint)
  assert.ok(options.length>=30)
  for(const c of options){
    const o=customProduct('cabinet',{t:c.joint==='cam'?c.minThickness:18})
    const j=recipe(c.id)
    const result=jointPreview(o,j)
    assert.equal(result.preview.length,2,c.id)
    const count=c.joint==='hinge'?2:6
    assert.equal(result.count,count,c.id)
    const full=job({...o,joints:[j]})
    assert.equal(quantity(full.hardware)[c.code],count,c.id)
    assert.equal(full.parts.flatMap(p=>p.operations).length,result.holes,c.id)
    for(const b of result.preview)assert.deepEqual(readings(b),readings({operations:part(full.parts,b.key).operations.filter(op=>result.preview.some(q=>q.key===op.mate))}),c.id)
  }
})

test('individual and paired uses of a purchased SKU have one quantity per item, unit and manufacturer',()=>{
  for(const [joint,manual] of [['spax-4x40','spax-4x40'],['minifix-15','minifix-b34'],['blum-clip','blum-plate'],
    ['hettich-sensys','hettich-plate'],['rastex-13961','twister-232']]){
    const o=customProduct('cabinet',{joints:[recipe(joint)]})
    const h=fitting31(findComponent31(manual))
    o.nodes.find(n=>n.id==='Horni').hardware=[{...h,holes:[],count:1}]
    const {hardware,purchases}=job(o)
    const allocations=hardware.filter(row=>row.code===h.code)
    const cart=purchases.filter(row=>row.code===h.code)
    assert.equal(allocations.length,1,manual)
    assert.equal(cart.length,1,manual)
    const total=joint.includes('clip')||joint.includes('sensys')?3:7
    assert.equal(allocations[0].count,total)
    assert.equal(cart[0].quantity,total)
  }
})

test('zero shelf count is dormant, then template variants rebuild drilling after a round trip',()=>{
  const p=project(10000,5000),o=customProduct('cabinet',{joints:both('dowel',{count:'i+1'})})
  p.objects=[o]
  validate(p)
  const options={name:'Spíž',category:'Kuchyň'}
  const entry=JSON.parse(JSON.stringify(makeTemplate(p,p.objects,options)))
  const zero=updateDefaults(entry,{...options,values:{0:{params:{0:0}}}},true)
  assert.deepEqual(job(zero.item).hardware,[])
  const scaled=updateDefaults(zero,{...options,values:{0:{params:{0:5},w:1100,h:2160,d:600}}},true)
  const {o:restored}=instantiateTemplate(scaled,p)
  restored.mirror=true
  const result=job(restored)
  assert.equal(result.hardware[0].count,30)
  const last=part(result.parts,'Police_4')
  assert.equal(last.operations.length,10)
  assert.equal(last.operations.at(-1).u,last.d-37)
  assert.equal(part(result.parts,'Levy_0').operations.at(-1).face,'x-')
  assert.equal(job(o).hardware[0].count,12)
  assert.equal('operations' in restored.joints[0],false)
})

test('parameter rename and copy of assembly preserve references, remap only internal joints',()=>{
  const o=customProduct('cabinet',{joints:both('dowel',{start:'roztec',end:'Police.d/10',code:'roztec'})})
  o.params.push(parameter('roztec','Odstup',42))
  assert.throws(()=>changeParameter(o,o.params.length-1,null),/spoj/)
  const changed=changeParameter(o,o.params.length-1,{id:'kraj',label:'Kraj',value:55})
  for(const n of changed.nodes)if(['Levy','Police'].includes(n.id))n.assembly='Bok'
  const [a,b]=copyAssembly(changed,'Bok')
  assert.equal(changed.joints.length,3)
  const j=changed.joints.at(-1)
  assert.notEqual(j.id,changed.joints[0].id)
  assert.deepEqual([j.a,j.b,j.start,j.end,j.code],[a.id,b.id,'kraj',b.id+'.d/10','roztec'])
  moveAssembly(changed,'Bok 2',[1200,400,0])
  const data=job(changed)
  assert.equal(data.hardware[0].count,18)
  assert.equal(part(data.parts,a.id+'_0').operations[0].u,55)
})

test('validation points to invalid fields, rejects unsupported shapes, gaps, duplicate holes and damaged recipes',()=>{
  const o=customProduct(),j=newJoint('dowel','Levy','Police')
  for(const [change,field] of [[{count:'a'},'count'],[{diameter:''},'diameter'],[{bi:9},'bi'],[{a:'Suplik'},'a'],
    [{b:'Levy'},'b'],[{end:900},'end'],[{depth:18},'depth'],[{count:120},'count'],[{b:'Dvere'},'b']]){
    assert.throws(()=>jointPreview(o,{...j,...change}),e=>e.field===field,JSON.stringify(change))
  }
  const p=project()
  p.objects=[o]
  o.joints=[j,newJoint('dowel','Levy','Police')]
  assert.throws(()=>validate(p),e=>e.jointId===o.joints[1].id&&e.message.includes('překrývá'))
  o.joints=[j,j]
  assert.throws(()=>validate(p),/identifikátor/)
  o.joints=[j]
  const shelf=o.nodes.find(n=>n.id==='Police')
  shelf.operations=[{id:'pilot',kind:'drill',face:'x-',u:37,v:9,depth:12,diameter:6}]
  assert.throws(()=>validate(p),/překrývá/)
  delete shelf.operations
  shelf.offsetX=1
  assert.throws(()=>validate(p),/dosedací/)
  assert.ok(jointCandidates(o,'Levy','shelf').includes('Police'))
  shelf.offsetX=0
  assert.throws(()=>jointPreview({...o,t:16,joints:[]},newJoint('cam','Levy','Police')),/18 mm/)
  assert.throws(()=>jointPreview(o,newJoint('hinge','Levy','Dvere',{bi:1})),/otevírání/)
})

test('dense drill indexing checks adjacent cells, large bores and drills from the opposite face',()=>{
  const o=customProduct('shelves',{h:5500,d:800,joints:both('dowel',{count:10,start:33})})
  o.params.find(p=>p.id==='police').value=100
  const list=parts(o),left=part(list,'Levy_0')
  assert.equal(list.flatMap(p=>p.operations).length,4000)
  const side=o.nodes.find(n=>n.id==='Levy')
  const {v}=left.operations[500]
  const hole={kind:'drill',face:'x+',u:31,v,diameter:5,depth:5}
  side.operations=[hole]
  assert.throws(()=>parts(o),/překrývá/)
  Object.assign(hole,{face:'x-',depth:5})
  assert.doesNotThrow(()=>parts(o))
  hole.depth=6
  assert.throws(()=>parts(o),/překrývá/)
  Object.assign(hole,{face:'x+',u:68,diameter:70})
  assert.throws(()=>parts(o),/překrývá/)
  delete side.operations
  o.joints[0].count=11
  assert.throws(()=>parts(o),/1 024/)
})
