import {test} from 'node:test'
import assert from 'node:assert/strict'
import {project} from '../app/project.js'
import {validateRoom,area,wallPieces,edges,snap,resolve,collision,inside} from '../app/geometry.js'
test('4000 × 5000 and wall opening areas',()=>{
 const r=project().room
 r.openings=[{wall:0,offset:500,w:1200,h:1200,z:900,frame:60,leaves:2},{wall:1,offset:1200,w:900,h:2050,z:0,frame:40,leaves:1}]
 validateRoom(r)
 assert.equal(area(r.points),2e7)
 for(let a of r.openings) {
   const e=edges(r.points)[a.wall]
   assert.equal(wallPieces(r,e).reduce((s,p)=>s+area(p),0),e.len*r.height-a.w*a.h)
 }
 r.openings[1].offset=4500
 assert.throws(()=>validateRoom(r))
 r.openings=[]
 r.points=[[0,0],[500,1000],[500,0],[0,700]]
 assert.throws(()=>validateRoom(r))
})
test('wall, neighbour, upper cabinet and cycles',()=>{
 let p=project(), a={id:1,x:500,y:50,z:0,w:600,d:600,h:850,angle:0}, b={...a,id:2,x:1120}
 p.objects=[a,b];snap(p,a);snap(p,b)
 assert.equal(a.y,0); assert.equal(b.x,a.x+a.w)
 assert(!collision(a,b))
 b.x--;assert(collision(a,b))
 delete b.wall
 b.link={id:1,mode:'above',gap:600}
 resolve(p); assert.equal(b.z,1450);assert(!collision(a,b))
 p.room.points[0][1]=200;resolve(p)
 assert.equal(a.x,b.x);assert(inside([600,500],p.room.points))
 delete a.wall;a.link={id:2,mode:'after',gap:0}
 assert.throws(()=>resolve(p))
})
