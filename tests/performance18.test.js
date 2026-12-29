import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {create,validate} from '../app/furniture.js'
import {project,History} from '../app/project.js'
import {bounds,warnings,outline,collision} from '../app/geometry.js'
import {inspectScene,interference} from '../app/spatial.js'
import {searchSpace} from '../app/assembly.js'

test('parameter snapshots retain sparse arrays, aliases and undo isolation',()=>{
  const p=project(),unit=create('base'),settings={x:5}
  unit.a=settings
  unit.b={item:settings}
  unit.values=new Array(7)
  unit.values[5]=unit.b
  p.objects=[unit]
  const history=new History(p,validate)
  history.run('Změna',doc=>{doc.objects[0].a.x=42})
  const edited=history.p.objects[0]
  assert.equal(edited.b.item.x,42)
  assert.equal(edited.a,edited.b.item)
  assert.equal(edited.b,edited.values[5])
  assert.equal(edited.values.length,7)
  assert(!Object.hasOwn(edited.values,3))
  assert.equal(unit.a.x,5)
  history.move()
  assert.equal(history.p.objects[0].a.x,5)
})

test('room-only edits reuse part shapes without retaining stale diagnostics',()=>{
  const p=project(),cache=new WeakMap()
  const unit=create('tall',{x:450,y:200})
  p.objects=[unit,create('base',{x:2000})]
  const history=new History(p,validate)
  assert.deepEqual(inspectScene(p,cache),[])
  const first=cache.get(unit).group
  history.run('Strop',doc=>doc.room.height=2000)
  const short=inspectScene(history.p,cache)
  assert.equal(short.length,1)
  assert.deepEqual(short,inspectScene(history.p))
  assert.equal(cache.get(unit).group,first)
  history.run('Přesun',doc=>{doc.objects[0].x=2100})
  const moved=inspectScene(history.p,cache)
  assert.equal(moved.length,2)
  assert.deepEqual(moved,inspectScene(history.p))
  assert.notEqual(cache.get(history.p.objects[0]).group,first)
  history.move()
  history.move()
  assert.deepEqual(inspectScene(history.p,cache),[])
})

test('broad phase preserves project order and resolves paired rotated geometry',()=>{
  const p=project(12000,12000)
  const types=['base','corner','drawers','desk','table','wall']
  for(let i=0;i<80;i++){
    const o=create(types[i%types.length],{name:'Díl '+i,x:3000+i*941%2000,y:3000+i*863%2200,
      mirror:i%5===0,angle:i%3===0?0:i%3===1?90:(i*17)%360})
    p.objects.push(o)
  }
  const expected=[]
  for(const [i,a] of p.objects.entries()){
    for(const b of p.objects.slice(i+1))if(collision(a,b))expected.push(a.name+' × '+b.name)
  }
  assert.deepEqual(warnings(p),expected)
  const source=create('base',{x:3000,y:3000})
  assert(searchSpace(p,source))
  assert(!p.objects.some(o=>collision(source,o)))
  assert(bounds(outline(source)).l>=0)
  const corner=create('corner')
  assert(!interference(corner,create('slab',{x:650,y:650,w:100,d:100})))
})

test('broad component bounds are independent of JavaScript argument limits',()=>{
  const points=Array.from({length:160000},(_,i)=>[i,-i])
  const b=bounds(points)
  assert.equal(b.r,159999)
  assert.equal(b.t,-159999)
})

// The old bundle is optional in clean source distributions.
const legacy=new URL('../dist/Dilna-1.7/app/',import.meta.url)
test('mixed room and collision diagnostics match 1.7', {skip:!existsSync(new URL('spatial.js',legacy))},async()=>{
  const old=Object.assign({},...await Promise.all(['geometry','spatial','assembly'].map(s=>import(new URL(s+'.js',legacy)))))
  let seed=173851
  const rnd=n=>{seed=seed*16807%2147483647;return Math.floor(n*seed/2147483647)}
  const types=['drawers','wall','corner','desk','table','hob','leg','base','tv','slide','books','tvFloat','stool','glass',
    'sofa','bed','sink','island','dish','appliance','wardrobe','open','slab','shelf','decor','fridge','dresser','counter']
  for(let i=0;i<100;i++){
    const p=project(8800,7400)
    p.room.height=2140;p.room.slope=rnd(500)-250
    if(i%2)p.room.ridges=[{at:.42,h:1900},{at:.66,h:3090}]
    if(i%3)p.room.points=[[0,0],[1500,0],[1500,2000],[2500,2000],[2500,0],[8800,0],[8800,7400],[0,7400]]
    const item=()=>create(types[rnd(types.length)],{angle:[0,0,0,0,0,-90,90,180,rnd(360)][rnd(9)],
      x:rnd(8000),y:rnd(6900),mirror:!!rnd(2),open:!!rnd(2)})
    p.objects=Array.from({length:25},item)
    assert.deepEqual(inspectScene(p),old.inspectScene(p))
    assert.deepEqual(warnings(p),old.warnings(p))
    const a=item(),b=structuredClone(a)
    assert.equal(searchSpace(p,a),old.searchSpace(p,b))
    assert.deepEqual(a,b)
  }
})
