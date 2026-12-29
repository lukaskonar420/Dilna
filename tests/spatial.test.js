import test from 'node:test'
import assert from 'node:assert/strict'
import {create} from '../app/furniture.js'
import {project} from '../app/project.js'
import {opening} from '../app/catalog.js'
import {interference,inspectScene} from '../app/spatial.js'
test('hollow objects, real holes, pivoted doors, overlapping cabinet envelopes',()=>{
 const shelf=create('rack',{shelves:0})
 const book=create('slab',{x:55,y:20,z:200,w:100,h:200})
 assert(!interference(shelf,book))
 book.x=0;assert(interference(shelf,book))
 const top=create('counter',{holes:[{kind:'hole',x:200,y:200,w:300,d:250}]})
 const post=create('leg',{x:230,y:215,z:840})
 assert(!interference(top,post))
 post.y=160;assert(interference(top,post))
 const c=create('base'),other=create('slab',{x:-80,y:905,w:190,h:500,d:100})
 assert(!interference(c,other))
 c.open=true;assert(interference(c,other))
})
test('door access and selective hide',()=>{
 const p=project()
 p.room.openings=[opening(0,true)]
 p.objects=[create('base',{x:320})]
 assert.equal(inspectScene(p).length,1)
 p.objects[0].hidden=true
 assert.equal(inspectScene(p).length,0)
})
