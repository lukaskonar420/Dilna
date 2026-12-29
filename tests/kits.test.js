import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {templates,create,pieces,validate} from '../app/furniture.js'
import {project} from '../app/project.js'
import {bounds} from '../app/geometry.js'
import {blueprint} from '../app/drawing.js'

test('all catalogue models, geometry, material keys and projections after resize',()=>{
  assert.equal(templates.length,new Set(templates.map(x=>x.id)).size)
  assert(templates.length>=195)
  for(const entry of templates){
    assert(existsSync('app/thumbs/kit-'+entry.id+'.png'),entry.id)
    const p=project(),o=create(entry.id)
    p.objects.push(o)
    const count=pieces(o).length
    assert(count>0,entry.id)
    o.w+=35;o.d+=17;o.h+=28
    validate(p)
    const list=pieces(o)
    assert.equal(count,list.length,entry.id)
    for(const mode of ['plan','front'])assert.doesNotMatch(blueprint(p,mode),/undefined|NaN|Infinity/,entry.id)
    for(const b of list){
      const shape=b.profile&&bounds(b.profile)
      assert(b.z+(shape?shape.t:0)>=-.001,entry.id+' <0 '+b.name)
      assert(b.z+(shape?shape.b:b.h)<=o.h+Math.max(0,o.slope)+.001,entry.id+' >h '+b.name)
    }
  }
})

test('bench joinery separates front, apron, shelf and worktop when resizing and opening',()=>{
 const bench=create('workbench')
 const b=(o,key)=>pieces(o).find(t=>t.key===key)
 assert.deepEqual([b(bench,'top').h,b(bench,'tray0front').d,b(bench,'rear').d,b(bench,'shelf0').h],[75,24,32,24])
 const custom={...bench,w:2450,t:80,drawerFrontT:21,apronT:35,shelfT:18}
 for(const open of [false,true]){
   const o={...custom,open},front=b(o,'tray0front'),bottom=b(o,'tray0b')
   assert.equal(front.d,21)
   assert.equal(b(o,'end0').w,35)
   assert.equal(b(o,'shelf0').h,18)
   assert(Math.abs(front.y-bottom.y-bottom.d-8)<.001)
   assert.equal(b(o,'top').h,80)
 }
 const old=create('console')
 assert.equal(b(old,'tray0front').d,old.t)
 assert.throws(()=>pieces({...custom,drawerFrontT:-1}))
 assert.throws(()=>pieces({...custom,apronT:111}))
 assert.throws(()=>pieces({...custom,shelfT:0}))
})
import {bands,sheet} from '../app/partsheet.js'
test('edge treatments, net design dimensions and readable working drawing for every component',()=>{
 const o=create('door',{parts:{body:{band:{0:1,1:2,2:.5,3:.5}}}})
 const b=pieces(o)[0],r=bands(b)
 assert.deepEqual([r.w,r.h,r.length],[593,715,2624])
 assert(sheet(o,b,{}).includes('593 × 715'))
 o.parts.body.band[0]=12
 assert.throws(()=>pieces(o))
 for(const t of templates){
   const o=create(t.id)
   for(const b of pieces(o))assert.doesNotMatch(sheet(o,b,{}),/NaN|undefined|Infinity/,t.id+' '+b.key)
 }
})
test('closed rectangular furniture has no unintended internal positive-volume overlaps',()=>{
  for(const {id} of templates){
    const o=create(id)
    if(o.slope||['corner','hinge','socket'].includes(o.type))continue
    const list=pieces(o)
    for(const [i,a] of list.entries())for(const b of list.slice(i+1)){
      if(a.plan||b.plan)continue
      const overlaps=['x','y','z'].map((k,j)=>{
        const dim=['w','d','h'][j]
        return Math.min(a[k]+a[dim],b[k]+b[dim])-Math.max(a[k],b[k])
      })
      assert(Math.min(...overlaps)<.001,id+' '+a.key+' vs '+b.key)
    }
  }
})
test('bed slat pitch, joinery counts, negative values and valid table top shape',()=>{
 const bed=create('king'),a=pieces(bed)
 assert.equal(a.filter(b=>b.key.includes('-bar')).length,2*bed.count)
 assert.equal(a.find(b=>b.key.includes('-bar')).w,902)
 const desk=pieces(create('modDesk'))
 assert.equal(desk[0].plan.length,6)
 assert.equal(pieces(create('pedestalDesk')).filter(b=>b.key.endsWith('front')).length,3)
 assert.throws(()=>pieces(create('king',{count:0})))
 assert.throws(()=>pieces(create('workbench',{shelf:9000})))
 assert.throws(()=>pieces(create('cafe',{leg:900})))
 assert.throws(()=>pieces(create('diningChair',{seat:30})))
})
