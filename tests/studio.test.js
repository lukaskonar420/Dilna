import test from 'node:test'
import assert from 'node:assert/strict'
import {project,History,copy} from '../app/project.js'
import {create,linkedCounter,validate,pieces,bare} from '../app/furniture.js'
import {dock,makeLink} from '../app/docking.js'
import {pattern} from '../app/workbench.js'
import {report,csv} from '../app/report.js'
import {studioSample} from '../app/studioCheck.js'
import {customProduct} from '../app/builder-model.js'
import {inspectScene,interference} from '../app/spatial.js'
import {blueprint} from '../app/drawing.js'
import {snap} from '../app/geometry.js'
import {previewLinks} from '../app/assembly.js'

test('Anchors, offsets and dimension constraints are local to the rotated reference',()=>{
  const base=create('base',{w:800,d:700,x:1400,y:50,angle:90})
  const top=create('counter'),link=makeLink(base,'right',5)
  link.fit={d:{key:'w',factor:0.5,add:-6},w:{key:'d',factor:1,add:25}}
  dock(top,base,link)
  assert.deepEqual([top.x,top.y,top.angle,top.d,top.w],[1400,855,90,394,725])
  link.pivot=[.5,.5,.5];link.anchor=[.5,.5,.5];link.angle=-90;link.offset=[20,0,0]
  dock(top,base,link)
  assert.deepEqual([top.x+top.w/2,top.y+top.d/2,top.angle,top.z+top.h/2],[1050,470,0,base.h/2])
  link.fit.d.add=-410
  assert.throws(()=>dock(top,base,link),/Hloubka/)
})

test('Propagation across counters works regardless of storage order, with cycles rolled back',()=>{
  const base=create('base'),other=create('base',{x:base.w,link:makeLink(base)})
  const top=linkedCounter([base,other])
  const shelf=customProduct('shelves',{link:makeLink(top,'top',200)})
  shelf.link.fit.w={key:'w',factor:1,add:-10}
  const doc=project()
  doc.objects=[shelf,top,other,base]
  const history=new History(doc,validate)
  history.run('Vzor',p=>p.objects[3].w+=80)
  const [a,b,c,d]=history.p.objects
  assert.equal(a.w,b.w-10)
  assert.equal(a.z,b.z+b.h+200)
  assert.equal(b.w,c.w+d.w)
  const old=history.p
  assert.throws(()=>history.run('Cyklus',p=>p.objects[3].link=makeLink(a)),/kruh/)
  assert.equal(history.p,old)
  assert.equal(history.move(),'Vzor')
  assert.equal(history.p,doc)
  assert.equal(history.move(true),'Vzor')
  assert.equal(history.p,old)
})

test('Only structurally identical validated records are shared. Weak scene cache stays accurate',()=>{
  const p=studioSample(),history=new History(p,validate),cache=new WeakMap()
  assert.deepEqual(inspectScene(p,cache),[])
  history.run('Povrch',doc=>doc.objects[1].parts.left={mat:'ink'})
  assert.equal(p.room,history.p.room)
  assert.equal(p.objects[0],history.p.objects[0])
  assert.notEqual(p.objects[1],history.p.objects[1])
  history.run('Rozměry',doc=>doc.objects[0].w+=140)
  assert.equal(history.p.objects[2].w,p.objects[2].w+140)
  assert.deepEqual(inspectScene(history.p,cache),inspectScene(history.p))
  history.run('Místnost',doc=>doc.room.height=1900)
  assert.notEqual(p.room,history.p.room)
  assert.ok(inspectScene(history.p,cache).length)
  assert.deepEqual(inspectScene(history.p,cache),inspectScene(history.p))
})

test('Live preview and final placement agree for a linked selection',()=>{
  const p=studioSample()
  validate(p)
  const first={...p.objects[0],x:1000,angle:90}
  const preview=previewLinks(p.objects,[first])
  const doc=copy(p)
  Object.assign(doc.objects[0],first)
  validate(doc)
  for(const x of doc.objects)assert.deepEqual(preview.find(o=>o.id===x.id),x)
})

test('Repeat grid permits signed steps, rejects accidental stacks and huge arrays',()=>{
  const v={nx:3,ny:1,nz:2,dx:-500,dy:0,dz:360}
  const a=pattern(v,2)
  assert.equal(a.length,5)
  assert.deepEqual(a.at(-1),{x:-1000,y:0,z:360})
  for(const change of [{ny:2},{nz:0},{nx:1.6},{nx:300}])assert.throws(()=>pattern({...v,...change},2))
})

test('Through holes and recesses preserve solid backing in both cutting planes',()=>{
  for(const vertical of [false,true]){
    const p=customProduct('desk',{x:0,y:0,t:40})
    p.nodes=p.nodes.slice(0,1)
    const b=p.nodes[0]
    Object.assign(b,{z:0,h:vertical?500:40,d:vertical?40:500,plane:vertical?'xz':'xy',
      cuts:[{x:100,y:100,w:100,circle:true},{x:320,y:100,w:60,d:60,depth:20}]})
    const probe=(x,y,t)=>bare('panel','Sonda',5,5,5,{x,y:vertical?t:y,z:vertical?y:t})
    assert.equal(interference(p,probe(148,148,5)),undefined)
    assert.ok(interference(p,probe(101,101,5)))
    assert.equal(interference(p,probe(330,120,31)),undefined)
    assert.ok(interference(p,probe(330,120,10)))
    const doc=project()
    doc.objects=[p]
    assert.match(blueprint(doc,vertical?'front':'plan'),/stroke-dasharray="14 8"/)
  }
})

test('Material and machining data cannot silently collapse to one CSV row',()=>{
  const p=studioSample()
  validate(p)
  const original=p.objects[0],next=copy(original)
  original.name=next.name=' =SUM(A1);"\n'
  const first=report([original,next],{})
  assert.equal(first.count,18)
  assert.ok(first.lines.every(line=>line[2]%2===0))
  next.nodes[0].cuts[0].x=1370
  const second=report([original,next],{})
  assert.equal(second.lines.length,first.lines.length+1)
  const data=csv(second)
  assert.equal(data.trim().split('\r\n').length,second.lines.length+1)
  assert.match(data,/do 9/)
  assert.match(data,/"' =SUM/)
  assert.ok(data.includes('Ø 72'))
  assert.match(data,/""/)
})

test('Center snapping ignores hidden items and respects the reference orientation',()=>{
  const doc=project(),a=create('base',{w:600,x:600,y:800}),b=create('base',{w:300,x:758,y:1404})
  doc.objects=[a]
  snap(doc,b,20,true)
  assert.deepEqual([b.x,b.y],[750,1400])
  a.hidden=true;b.x=756;snap(doc,b,20,true)
  assert.equal(b.x,756)
  assert.ok(pieces(b).length)
})
