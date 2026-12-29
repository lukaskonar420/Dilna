import test from 'node:test'
import assert from 'node:assert/strict'
import {layouts,assembly,distribute,searchSpace} from '../app/assembly.js'
import {validate,pieces,create,linkedCounter} from '../app/furniture.js'
import {project,History} from '../app/project.js'
import {warnings,collision} from '../app/geometry.js'
const cfg={w:4000,d:3000,side:0,offset:0,upper:true,lower:860,upperHeight:740,upperGap:580,top:38,mat:'oak_veneer_01',front:'chalk',surface:'stone',closetHeight:2370}
test('all eleven layouts on all four walls, dimension checks, serialisation and history',()=>{
  for(const kind of Object.keys(layouts))for(const side of [0,1,2,3]){
    const p=project(4000,4000),h=new History(p,validate)
    h.run(kind,p=>{p.objects=assembly(p.room,{...cfg,side,kind})})
    const q=JSON.parse(JSON.stringify(h.p))
    validate(q)
    assert.deepEqual(warnings(q),[],kind+' on wall '+side)
    for(const o of q.objects)assert(pieces(o).length)
    h.move();assert.equal(h.p.objects.length,0)
    h.move(true);assert.equal(h.p.objects.length,q.objects.length)
  }
})
import {organize,separate,hierarchy,duplicateGroups} from '../app/groups.js'
import {duplicate} from '../app/furniture.js'
test('nested groups, duplicate identity and restoring a subgroup',()=>{
 const p=project(),objects=p.objects=[create('base'),create('wall'),create('base')]
 const ids=objects.map(o=>o.id),sub=organize(p,ids.slice(0,2)),root=organize(p,ids)
 p.groupNames={[root]:'Linka'}
 const tree=hierarchy(objects)
 assert.equal(tree.size,1)
 assert.equal(tree.get(root).children.get(sub).ids.length,2)
 const copies=objects.map(duplicate)
 duplicateGroups(p,objects,copies)
 assert.notEqual(copies[0].group,root)
 assert.notEqual(copies[1].inner[0],sub)
 assert.equal(p.groupNames[copies[1].group],'Linka')
 separate(p,ids)
 assert.equal(objects[0].group,sub);assert(!objects[2].group)
})
import {previewLinks,additionalHole} from '../app/assembly.js'
test('live drag moves linked row, upper parts and attached counter as a unit',()=>{
 const p=project(4000,4000)
 p.objects=assembly(p.room,{...cfg,kind:'straight'})
 const front=p.objects[0]
 const moved=previewLinks(p.objects,[{...front,x:front.x+50,y:front.y+125}])
 assert.equal(moved.length,p.objects.length)
 for(const o of moved){
   const initial=p.objects.find(b=>b.id===o.id)
   assert(Math.abs(o.x-initial.x-50)<.001)
   assert(Math.abs(o.y-initial.y-125)<.001)
 }
 const top=p.objects.at(-1)
 for(let i=0;i<5;i++){top.holes.push(additionalHole(top));pieces(top)}
})
test('links resize uppers and move worktop openings without replacing manual dimensions',()=>{
  const p=project(4000,4000)
  p.objects=assembly(p.room,{...cfg,kind:'straight'})
  const top=p.objects.at(-1),first=p.objects[0]
  const x=top.holes[1].x
  first.w+=100;top.holes[1].w-=20;top.holes[1].offset=15
  top.support.left=30
  validate(p)
  assert.equal(p.objects[1].w,first.w)
  assert.equal(top.w,4130);assert.equal(top.x,-30)
  assert.equal(top.holes[1].x,x+155)
  first.h-=30;validate(p);assert(top.support.misaligned)
  p.objects.splice(0,2);delete p.objects[0].link;validate(p);assert(!top.support)
})
test('placement and distribution respect free space and vertical axis',()=>{
  const p=project(),first=create('base'),other=create('base')
  p.objects.push(first)
  assert(searchSpace(p,other));assert(!collision(first,other))
  const upper=create('wall',{z:2160}),mid=create('base',{z:40,h:400})
  distribute([first,upper,mid],'z')
  assert.equal(mid.z,1310)
  assert.throws(()=>linkedCounter([first,upper]))
})
