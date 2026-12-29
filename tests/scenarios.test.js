import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {kitchen,wardrobe,catalog} from '../app/catalog.js'
import {validate,pieces,templates,create} from '../app/furniture.js'
import {outline,warnings,rotateSet,edges,wallPieces,area} from '../app/geometry.js'
import {History,project} from '../app/project.js'
import {grainUV} from '../app/texture.js'
import {blueprint} from '../app/drawing.js'

const cat=catalog(JSON.parse(readFileSync('app/catalog.json')))
test('L kitchen, atlas and opening data in both views',()=>{
 const p=kitchen(cat)
 validate(p)
 assert.equal(p.objects.length,35)
 assert.deepEqual(warnings(p),[])
 for(const name of ['models','materials','hdri'])assert.equal(Object.values(cat).filter(x=>x.kind===name&&x.source).length,{models:55,materials:91,hdri:6}[name])
 for(const mode of ['plan','front']){
   const svg=blueprint(p,mode)
   for(const o of p.objects)assert(svg.includes(o.id))
   assert(!svg.includes('NaN'))
 }
 const a=p.objects.find(o=>o.template==='sink')
 assert.equal(a.angle,-90)
 assert.equal(p.objects.flatMap(x=>x.holes||[]).length,2)
})
test('grain, spacing and vertical source map',()=>{
 const uv=(w,h,style)=>grainUV(200,350,18,[0,0,1],w,h,18,style,[1000,1000])
 assert.deepEqual(uv(600,1800,{}),[.35,-.2])
 assert.deepEqual(uv(800,1800,{}),uv(600,1800,{}))
 const a=uv(800,1800,cat.oak_veneer_01.uv)
 assert(Math.abs(a[1]-.35)<1e-8)
 assert.deepEqual(uv(600,1800,{width:500,u:50}),[.8,-.2])
})
test('sloped wardrobe fits the attic and thickness follows the roof',()=>{
 const p=wardrobe()
 validate(p)
 assert.equal(warnings(p).length,0)
 const c=p.objects[0]
 const b=pieces(c).find(x=>x.key==='cap')
 assert(Math.abs(b.h/Math.hypot(1,c.slope/c.w)-c.t)<1e-8)
 const wall=wallPieces(p.room,edges(p.room.points)[0])
 assert.equal(area(wall[0]),3500*(2870-575))
})
test('four quarter rotations return a group to its original position',()=>{
 const items=[create('base',{x:350}),create('base',{x:950})]
 const points=items.map(outline)
 for(let i=0;i<4;i++)rotateSet(items,90)
 assert.deepEqual(items.map(outline),points)
})
test('1000 repeated transactions and bounded history',()=>{
 const p=project()
 for(let n=0;n<40;n++)p.objects.push(create('drawers',{x:n*800}))
 const h=new History(p,validate)
 for(let i=0;i<1000;i++)h.run('x',doc=>doc.objects[1].w=600+(i%3)*100)
 assert.equal(h.past.length,80)
 for(let i=0;i<80;i++)h.move()
 for(let i=0;i<80;i++)h.move(true)
 assert.equal(h.p.objects[1].w,600)
})
