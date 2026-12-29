import test from 'node:test'
import assert from 'node:assert/strict'
import {project} from '../app/project.js'
import {create,linkedCounter,validate} from '../app/furniture.js'
import {customProduct,parameter} from '../app/builder-model.js'
import {makeTemplate,replaceConstruction,updateDefaults,mergeLibrary,instantiateTemplate,placeAssembly} from '../app/templates.js'
import {orderData} from '../app/production30.js'

const info={name:'Nábytek na míru',category:'Zakázky'}
function assembly(...objects){
  const p=project(10000,5000)
  p.objects=objects
  validate(p)
  return makeTemplate(p,objects,info)
}
function variant(source,values){
  return updateDefaults(source,{...info,name:'Druhá varianta',values},true)
}
function insert(p,entry,x=5000){
  const library=JSON.parse(JSON.stringify({templates:[entry],materials:{}}))
  const [restored]=mergeLibrary({templates:[],materials:{}},library).templates
  const item=instantiateTemplate(restored,p)
  placeAssembly(p,item,[x,2000],false)
  validate(p)
  return item.objects
}
function reconcile(p){
  const data=orderData(info.name,p.objects,p.materials,{width:3200,height:2700})
  const {products,parts,bom,cutting}=data
  assert.deepEqual(products.map(r=>r.source),p.objects.map(o=>o.id))
  const ids=parts.map(r=>r.id).sort()
  assert.equal(new Set(ids).size,ids.length)
  assert.deepEqual(bom.flatMap(row=>row.ids).sort(),ids)
  for(const row of bom){
    assert.equal(row.quantity,row.ids.length)
    for(const id of row.ids)assert.equal(parts.find(b=>b.id===id).productId,row.productId)
  }
  const placed=cutting.sheets.flatMap(s=>s.placements)
  assert.deepEqual(placed.map(b=>b.id).concat(cutting.skipped).sort(),ids)
  assert.deepEqual(cutting.skipped.slice().sort(),parts.filter(b=>b.axis).map(b=>b.id).sort())
  const from=o=>parts.filter(b=>b.productId===products.find(r=>r.source===o.id).id)
  const blank=b=>placed.find(r=>r.id===b.id)
  return {data,from,blank}
}

test('desk machining and Komoda fittings stay independent across two library inserts in one order',()=>{
  const initial=assembly(customProduct('desk',{mirror:true}),customProduct('linenPress',{x:2200}))
  const desk=structuredClone(initial.objects[0])
  desk.params.push(parameter('roztec','Rozteč vrtání',64))
  const top=desk.nodes.find(n=>n.id==='Deska')
  top.operations=[{kind:'drill',face:'z-',u:'w-50',v:'d/2',countU:3,stepU:'-roztec',diameter:6,depth:'h/3'}]
  top.bands=[{edge:'x-',type:'ABS',material:'Buk',code:'BUK',thickness:2,width:'h+2',trim:3,allowance:20}]
  top.materialCode='BUK-DESKA'
  const base=replaceConstruction(initial,0,desk)
  const saved=structuredClone(base)
  assert.throws(()=>variant(base,{0:{params:{3:4}}}),/Rozteč/)
  const resized=variant(base,{0:{w:1800,d:800,params:{3:96}},1:{w:1080,params:{0:5,1:160}}})
  const revision=structuredClone(resized.objects[0])
  const revisedTop=revision.nodes.find(n=>n.id==='Deska')
  revisedTop.operations[0].diameter=8
  revisedTop.bands[0].allowance=35
  const changed=replaceConstruction(resized,0,revision)
  const p=project(10000,5000)
  const [first,small]=insert(p,base,2200)
  const [second,large]=insert(p,changed,7200)
  assert.deepEqual(base,saved)
  const {data,from,blank}=reconcile(p)
  for(const [obj,w,d,spacing,diameter,allowance] of [[first,1500,730,64,6,20],[second,1800,800,96,8,35]]){
    const b=from(obj).find(r=>r.key==='Deska_0')
    assert.deepEqual(b.operations.map(r=>[r.face,r.u,r.v,r.depth,r.diameter]),[0,1,2].map(i=>['z-',50+i*spacing,d/2,12,diameter]))
    assert.equal(b.bands[0].edge,'x+')
    assert.equal(b.bands[0].length,d+allowance)
    assert.deepEqual(b.trims,{'x+':3})
    assert.equal(b.core.w,w-2)
    assert.equal(b.rough.w,w+1)
    assert.equal(blank(b).w*blank(b).h,(w+1)*d)
  }
  const tape=data.edges.find(r=>r.code==='BUK')
  assert.deepEqual([tape.quantity,tape.width,tape.length],[2,38,730+800+20+35])
  const stock=data.materials.find(r=>r.code==='BUK-DESKA')
  assert.equal(stock.quantity,2)
  assert.ok(Math.abs(stock.area-(1501*730+1801*800)/1e6)<1e-10)
  for(const [obj,count,spacing] of [[small,4,128],[large,5,160]]){
    const fronts=from(obj).filter(r=>r.key.endsWith('_front'))
    assert.equal(fronts.length,count)
    for(const front of fronts){
      assert.deepEqual(front.operations.map(r=>[r.face,r.u,r.v,r.through]),
        [-1,1].map(sign=>['y+',(obj.w-39+sign*spacing)/2,front.h/2,true]))
    }
  }
  assert.deepEqual(Object.fromEntries(data.hardware.map(r=>[r.code,r.count])),{'U-01':9,'P-01':9})
})

test('wardrobe variants preserve the sloped blank, shelf counts, rod length and separate drill patterns',()=>{
  const base=assembly(create('attic',{mirror:true}),customProduct('wardrobe',{x:2700}),customProduct('incline',{x:5700}))
  const wardrobe=structuredClone(base.objects[1])
  const uprights=wardrobe.nodes.find(n=>n.id==='Steny')
  uprights.operations=[{kind:'drill',face:'x+',u:'40+10*(i-2*floor(i/2))',v:120,depth:10,diameter:5}]
  const changed=variant(replaceConstruction(base,1,wardrobe),{
    0:{w:2400},1:{w:2495,params:{0:4,1:3}},2:{w:1480,params:{0:570,1:6}}
  })
  const p=project(10000,5000)
  const [attic,closet,incline]=insert(p,changed)
  const {data,from,blank}=reconcile(p)
  const cap=from(attic).find(b=>b.key==='cap')
  const length=Math.hypot(2400,850)+18*850/2400
  assert.ok(cap.profile.some(([x,z])=>x===0&&z===-850))
  assert.ok(Math.abs(cap.final.w-length)<1e-8)
  assert.ok(Math.abs(blank(cap).w*blank(cap).h-length*cap.d)<1e-6)
  assert.equal(data.cutting.sheets.find(s=>s.placements.includes(blank(cap))).thickness,18)
  const shelves=from(closet).filter(b=>b.key.startsWith('Patra_'))
  assert.equal(shelves.length,9)
  assert.ok(shelves.every(b=>b.w===600))
  const rod=from(closet).find(b=>b.axis)
  assert.equal(rod.w,600)
  assert.equal(data.materials.filter(r=>r.rod).reduce((sum,r)=>sum+r.length,0),
    600+from(attic).find(b=>b.axis).w)
  const groups=data.bom.filter(b=>b.key.startsWith('Steny_'))
  assert.deepEqual(groups.map(b=>[b.operations[0].u,b.quantity]),[[40,3],[50,2]])
  assert.deepEqual(from(incline).find(b=>b.key==='Vrsek_0').profile,[[0,570],[1444,0],[1444,54],[0,624]])
  assert.equal(from(incline).filter(b=>b.key.startsWith('Police_')).length,6)
})

test('kitchen template reconciles linked worktop and mirrored parametric sink cutouts after resizing',()=>{
  const sink=create('sink',{w:800})
  const hob=create('hob',{w:600,x:800,link:{id:sink.id,mode:'after',gap:0}})
  const base=assembly(sink,hob,linkedCounter([sink,hob]),customProduct('sinkUnit',{x:2400,mirror:true}))
  const changed=variant(base,{0:{w:960},1:{w:720},3:{w:950,d:680,params:{5:25}}})
  const p=project(10000,5000)
  const [a,b,c,k]=insert(p,changed)
  const {from,blank}=reconcile(p)
  assert.deepEqual(c.holes.map(r=>r.source),[a.id,b.id])
  const [worktop]=from(c),top=from(k).find(r=>r.key==='Deska_0')
  const cuts=part=>part.operations.map(r=>[r.kind,r.face,r.u,r.v,r.width,r.height,r.depth,r.through])
  assert.deepEqual(cuts(worktop),[['cutout','z+',200,110,560,425,40,true],['cutout','z+',1060,110,520,425,40,true]])
  assert.deepEqual(cuts(top),[['cutout','z+',75,90,750,470,38,true]])
  assert.equal(blank(worktop).w*blank(worktop).h,1680*630)
  assert.equal(blank(top).w*blank(top).h,950*680)
})
