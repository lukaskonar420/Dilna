import test from 'node:test'
import assert from 'node:assert/strict'
import {project} from '../app/project.js'
import {roof,wallPieces,edges,warnings,area} from '../app/geometry.js'
import {ceilingBoards} from '../app/slopes.js'
import {pieces,create,validate} from '../app/furniture.js'
import {blueprint} from '../app/drawing.js'

test('multi-pitch roof, perpendicular board thickness, fitted doors and full wall areas',()=>{
 const p=project(4000,3000)
 Object.assign(p.room,{height:1800,ridges:[{at:.4,h:2850},{at:.65,h:2850}]})
 const o=create('wardrobe',{w:3400,x:300,fitRoof:true,clearance:30,sections:[{},{},{}]})
 p.objects=[o];validate(p)
 assert.equal(roof(p.room,1600),2850)
 assert.equal(roof(p.room,800),2325)
 assert.equal(o.rise.length,4)
 assert.equal(o.rise[1][1],2820)
 assert.deepEqual(warnings(p),[])
 const b=ceilingBoards(o),parts=pieces(o)
 assert.equal(parts.filter(p=>p.key.startsWith('cap')).length,3)
 assert(parts.some(p=>p.key.includes('door')&&p.profile?.length>4))
 for(const [i,[x,h]] of b.p.slice(1).entries()){
   const [u,v]=b.p[i]
   const m=(x+u)/2
   assert(Math.abs((b.roof(m)-b.under(m))/Math.hypot(1,(h-v)/(x-u))-o.t)<.00001)
 }
 assert.equal(wallPieces(p.room,edges(p.room.points)[0]).reduce((s,p)=>s+area(p),0),4000*1800+2500*1050)
 assert(!blueprint(p,'front').includes('NaN'))
 o.mirror=true;validate(p)
 assert.deepEqual(warnings(p),[])
 o.angle=35;assert.throws(()=>validate(p))
})
test('roof valley blocks an opening even with tall enough left and right ends',()=>{
 const p=project()
 p.room.ridges=[{at:.5,h:1900}]
 p.room.openings=[{wall:0,offset:1300,w:1400,h:2090,z:0,frame:35,leaves:1}]
 assert.throws(()=>validate(p),/otvorem/)
})
