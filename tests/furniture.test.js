import test from 'node:test'
import assert from 'node:assert/strict'
import {templates,create,pieces,widths,duplicate,counter,validate} from '../app/furniture.js'
import {project} from '../app/project.js'
test('all templates, keys and materials',()=>{
 for(const t of templates){
  const o=create(t.id),a=pieces(o)
  assert.deepEqual(pieces(o),a)
  assert.equal(new Set(a.map(b=>b.key)).size,a.length)
  for(const [i,b] of a.entries())o.parts[b.key]={mat:'m'+i}
  assert(pieces(o).every((b,i)=>b.mat==='m'+i))
 }
})
test('unequal drawer and door layout, runner depth, inset back, individual motion',()=>{
 const o=create('base',{w:1200,h:2070,hardware:true,recess:25,shelves:0,sections:[{drawers:2,heights:[150,310],drawerDepth:450,openDrawers:{1:true},doors:2,rows:2,doorWidths:[500],rowHeights:[600],openDoors:{2:true},hand:{2:'right'}}]})
 const list=pieces(o),b=k=>list.find(x=>x.key===k)
 assert.equal(b('back').y,25)
 assert.equal(b('s0-drawer1b').d,450)
 assert.equal(b('s0-drawer1b').y-b('s0-drawer0b').y,324)
 assert.equal(b('s0-door0').w,497)
 assert.equal(b('s0-door1').w,697)
 assert.equal(b('s0-door0').h,597)
 assert.equal(b('s0-door2').hinge[2],-100)
 assert(!b('s0-door3').hinge)
 assert(b('s0-drawer0runner0'))
 o.sections[0].doorWidths[0]=1180
 assert.throws(()=>pieces(o))
})
test('600 to 800, fixed thickness, shelves, independent sections, slope',()=>{
 const o=create('base'), first=pieces(o)
 o.w=800;o.shelves=4
 const next=pieces(o)
 assert.equal(first.find(b=>b.key==='left').w,18)
 assert.equal(next.find(b=>b.key==='left').w,18)
 const levels=next.filter(b=>b.key.includes('shelf'))
 assert.equal(levels[0].w,764)
 assert(Math.abs(levels[3].z-levels[2].z-levels[1].z+levels[0].z)<1e-8)
 o.sections=[{fixed:250,shelves:0},{shelves:2}]
 assert.deepEqual(widths(o),[250,496])
 const c=duplicate(JSON.parse(JSON.stringify(o)))
 assert.deepEqual(pieces(c),pieces(o))
 assert.notEqual(c.id,o.id)
 c.sections[0].fixed=900
 assert.throws(()=>pieces(c))
 const sloped=pieces(create('attic'))
 assert.equal(sloped.find(b=>b.key==='cap').profile[1][1],-850)
})
test('shared counter with real cut list',()=>{
 let p=project()
 p.objects=[create('base'),create('sink',{x:600})]
 const c=counter(p.objects)
 p.objects.push(c);validate(p)
 assert.equal(c.w,1400)
 assert.equal(c.holes[0].x,720)
 c.holes[0].w=1000
 assert.throws(()=>validate(p))
})
