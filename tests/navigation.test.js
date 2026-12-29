import test from 'node:test'
import assert from 'node:assert/strict'
import {zoomBox} from '../app/navigation.js'
import {trim} from '../app/cadtools.js'
import {area} from '../app/geometry.js'
import {rectangle} from '../app/project.js'
test('cursor pivot and polygon trim along a construction line',()=>{
 const view=[-50,100,800,400],pt=[100,125],r=zoomBox(view,pt,.75)
 assert.equal((pt[0]-r[0])/r[2],(pt[0]-view[0])/view[2])
 assert.deepEqual(zoomBox(r,pt,4/3),view)
 assert.equal(area(trim(rectangle(600,800),'y',200,true)),600*600)
 assert.throws(()=>trim(rectangle(600,800),'x',720,true))
})
import {repeatCircle} from '../app/cadtools.js'
test('linear and polar copies preserve source radius and do not duplicate a full rotation',()=>{
 const s={circles:[{x:100,y:0,r:22}]}
 repeatCircle(s,{kind:'radial',index:1,x:0,y:0,count:4,angle:90})
 assert.equal(s.circles[1].y,100)
 assert.equal(s.circles[2].x,-100)
 assert.equal(s.circles[3].r,22)
 repeatCircle(s,{kind:'linear',index:1,x:100,y:50,count:2})
 assert.deepEqual(s.circles.at(-1),{x:200,y:50,r:22})
 assert.throws(()=>repeatCircle(s,{kind:'linear',index:1,x:0,y:0,count:2}))
})
