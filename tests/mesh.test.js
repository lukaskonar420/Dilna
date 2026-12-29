import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {create,counter,pieces} from '../app/furniture.js'
registerHooks({resolve(name,context,next){
  if(name==='three')return {url:new URL('../app/three/build/three.module.js',import.meta.url).href,shortCircuit:true}
  if(name.startsWith('three/addons/'))return {url:new URL('../app/three/examples/jsm/'+name.slice(13),import.meta.url).href,shortCircuit:true}
  return next(name,context)
}})
const T=await import('three')
const {geometry}=await import('../app/meshes.js')
function volume(g){
 const v=g.attributes.position
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
 let total=0
 for(let i=0;i<v.count;i+=3){
   a.fromBufferAttribute(v,i)
   b.fromBufferAttribute(v,i+1)
   c.fromBufferAttribute(v,i+2)
   total+=a.dot(b.cross(c))/6
 }
 return total
}
test('real through-opening in kitchen mesh, volume and ray miss',()=>{
 const top=counter([create('base'),create('sink',{x:600})])
 const g=geometry(pieces(top)[0])
 const hole=top.holes[0]
 assert(Math.abs(volume(g)-(top.w*top.d-hole.w*hole.d)*top.h)<1e-4)
 const solid=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}))
 const shoot=x=>new T.Raycaster(new T.Vector3(x,1000,250),new T.Vector3(0,-1,0)).intersectObject(solid)
 assert(shoot(123).length===2)
 assert(shoot(hole.x+hole.w/2).length===0)
})

test('measure a true panel edge instead of the triangulation diagonal and preserve hole corners',async()=>{
 const {nearest,edges3}=await import('../app/measure.js')
 const b=pieces(create('shelf'))[0]
 const m=new T.Mesh(geometry(b),new T.MeshBasicMaterial())
 m.geometry.measureShape=b
 m.position.set(20,30,40);m.updateMatrixWorld()
 const e=nearest({object:m,point:new T.Vector3(520,58,50)})
 assert.equal(e.length,1000)
 assert.equal(e.point.z,40)
 assert.equal(edges3({...b,holes:[{x:100,y:100,w:80,d:30}]}).length,24)
})
test('multi-pitch ceiling geometry reaches the ridge and returns to the eaves',async()=>{
 const {Factory}=await import('../app/meshes.js')
 const {project}=await import('../app/project.js')
 const p=project()
 p.room.ridges=[{at:.38,h:3150}]
 const f=new Factory({chalk:{name:'mat',color:'#ffffff'}},()=>{})
 f.mode='solid';f.p=p
 const roof=f.room(p.room).children.find(m=>m.userData.ceiling)
 const pos=roof.geometry.attributes.position
 const ys=Array.from({length:pos.count},(_,i)=>pos.getY(i)+roof.position.y)
 assert.equal(Math.max(...ys),3175)
 assert.equal(Math.min(...ys),2700)
})
test('actual slope and independent dimensional axes in Three.js',()=>{
 const o=create('attic')
 const cap=pieces(o).find(p=>p.key==='cap')
 const g=geometry(cap)
 g.computeBoundingBox()
 assert.equal(g.boundingBox.min.y,o.slope)
 assert.equal(g.boundingBox.max.x,o.w)
 assert.equal(g.boundingBox.max.z,cap.d)
 assert(Math.abs(volume(g)-cap.w*cap.d*cap.h)<80)
})

test('CAD body with many faces and sparse overrides always exports valid material indices',async()=>{
 const {Factory,dispose}=await import('../app/meshes.js')
 const {project}=await import('../app/project.js')
 const f=new Factory({chalk:{name:'white',color:'#ffffff'},oak:{name:'oak',color:'#ad8060'}},()=>{})
 f.p=project()
 const shape=new T.BoxGeometry(1,1,1).toNonIndexed()
 const data=Buffer.from(shape.attributes.position.array.buffer).toString('base64')
 const faces=[1,2,2,3,4,5,6,7,8,9,10,11,12]
 const obj=create('shelf',{mat:'chalk'})
 obj.mesh={data,faces,dimensions:[1,1,1]}
 obj.parts.body={faces:{2:'oak',9:'oak'}}
 const root=f.object(obj)
 const {geometry,material}=root.children[0].children[0]
 assert.equal(geometry.groups.length,12)
 for(const {materialIndex:i} of geometry.groups){
   assert.ok(material[i]?.isMaterial,'missing CAD material '+i)
   assert.equal(material[i].name,i===9?'oak':'white')
 }
 dispose(root)
 f.trim()
 assert.equal(f.materials.size,0)
})
