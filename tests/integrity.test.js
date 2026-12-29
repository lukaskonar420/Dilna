import test from 'node:test'
import assert from 'node:assert/strict'
import {History,project,reuseObject} from '../app/project.js'
import {bare,create,validate,linkedCounter} from '../app/furniture.js'
import {resolve,withinRoom,outline,warnings} from '../app/geometry.js'
import {hierarchy,organize} from '../app/groups.js'
import {inspectScene} from '../app/spatial.js'
import {searchSpace,distribute} from '../app/assembly.js'

test('a footprint cannot bridge a concave room notch, even collinear with the end wall',()=>{
  const p=project(4000,4000)
  p.room.points=[[0,0],[1500,0],[1500,2000],[2500,2000],[2500,0],[4000,0],[4000,4000],[0,4000]]
  const o=create('base',{x:400,y:800,w:3200})
  p.objects=[o]
  validate(p)
  for(const y of [0,800,1900]){
    o.y=y
    assert.equal(withinRoom(outline(o),p.room.points),false)
    assert.equal(warnings(p).length,1)
    assert.equal(inspectScene(p).length,1)
  }
  o.y=2000
  assert.equal(withinRoom(outline(o),p.room.points),true)
  o.y=0
  p.objects=[]
  assert(searchSpace(p,o))
  assert(o.y>=2000)
})

test('very deep dependency chains resolve iteratively, cycles do not partially change coordinates',()=>{
  const p=project()
  p.objects=Array.from({length:15000},(_,i)=>({id:i,w:1,d:1,h:1,x:0,y:0,z:0,angle:0,
    ...i?{link:{id:i-1,mode:'after'}}:{}})).reverse()
  resolve(p)
  assert.equal(p.objects[0].x,14999)
  p.objects[0].x=0
  p.objects.push({id:'c',link:{id:'c',mode:'after'}})
  assert.throws(()=>resolve(p),/kruh/)
  assert.equal(p.objects[0].x,0)
})

test('resource data cannot be mutated through a shared preview after failed edits',()=>{
  const p=project(),mesh={dimensions:[100,100,100],data:'A'.repeat(48),faces:[1]}
  p.assets.step={materials:{c:{name:'A'}}}
  p.objects=[bare('step','Model',100,100,100,{mesh,asset:'step'})]
  const h=new History(p,validate)
  assert.throws(()=>h.run('Správa',q=>q.assets.step.materials.c.name='B'))
  assert.throws(()=>h.run('Měřítko',q=>q.objects[0].mesh.dimensions[1]=0))
  assert.throws(()=>h.run('Síť',q=>q.objects[0].mesh={...mesh,faces:[2]}),/ploch/)
  assert.equal(p.assets.step.materials.c.name,'A')
  assert.equal(mesh.dimensions[1],100)
  assert.equal(h.past.length,0)
  h.run('Nová síť',q=>q.objects[0].mesh={...mesh,dimensions:[200,100,100]})
  h.move()
  assert.equal(h.p.objects[0].mesh,mesh)
  assert(!reuseObject([],new Array(3)))
})

test('hierarchy cannot silently replace a group with an object or split a branch',()=>{
  const bad=[{id:'b',group:'a'},{id:'a'}]
  assert.throws(()=>hierarchy(bad),/Kolize/)
  assert.throws(()=>hierarchy(bad.reverse()),/Kolize/)
  assert.throws(()=>hierarchy([{id:'a',group:'b',inner:['g']},{id:'c',group:'g'}]))
  assert.throws(()=>organize({objects:bad},['a','a']))
})

test('bad camera, malformed openings, fractional slats and unsupported assembly references roll back',()=>{
  const p=project()
  const o=create('base')
  p.objects=[o,linkedCounter([o]),create('decor')]
  const h=new History(p,validate)
  for(const edit of [
    q=>q.camera={eye:[0,0,0],target:[0,0,0],zoom:1},
    q=>q.views=[{camera:{eye:[0,0,1],target:[0,0,0],zoom:0}}],
    q=>q.room.openings=[{wall:0,offset:50,z:30,w:900,h:1200,frame:'30',leaves:1}],
    q=>q.objects[1].support.ids=[],
    q=>q.objects[2].count=3.5,
    q=>q.objects[2].link={id:o.id,mode:'missing'}
  ])assert.throws(()=>h.run('Kontrola',edit))
  assert.equal(h.past.length,0)
})

test('vertical distribution accounts for intermediate roof peaks',()=>{
  const a=create('base',{h:800,rise:[[0,800],[300,1200],[600,800]]})
  const b=create('base',{h:500,z:1250})
  const c=create('base',{h:500,z:2400})
  distribute([a,b,c],'z')
  assert.equal(b.z,1550)
})
