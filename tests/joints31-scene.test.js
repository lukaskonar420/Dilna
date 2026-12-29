import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {customProduct,solveProduct} from '../app/builder-model.js'
import {pieces} from '../app/furniture.js'
import {newJoint,jointPreview} from '../app/joints31.js'
import {builderFeatures} from '../app/production30.js'
import {pointOnFace} from '../app/machining30-model.js'
import {ViewCamera,xyz,unit} from '../app/builder3d-model.js'

registerHooks({resolve(name,context,next){
  if(name==='three')return {url:new URL('../app/three/build/three.module.js',import.meta.url).href,shortCircuit:true}
  if(name.startsWith('three/addons/'))return {url:new URL('../app/three/examples/jsm/'+name.slice(13),import.meta.url).href,shortCircuit:true}
  return next(name,context)
}})
const T=await import('three')
const {WorkScene}=await import('../app/builder3d-scene.js')
const {constructionHits}=await import('../app/builder3d-pick31.js')
const {Factory,dispose}=await import('../app/meshes.js')
const scene=()=>Object.assign(Object.create(WorkScene.prototype),{
  rig:new ViewCamera(),scene:new T.Scene(),grid:new T.Group(),renderer:{},
  records:new Map(),ray:new T.Raycaster(),bounds:new T.Box3(),visible:[],mode:'solid',explode:0,fitted:true
})
const view=o=>{
  const solution=solveProduct(o),list=pieces(o,{solution})
  const features=builderFeatures(o,list,solution)
  return {o,list,features}
}
function depth(b,mesh,op){
  const origin=xyz(...pointOnFace(b,op.face,op.u,op.v,-10))
  const dir=unit[op.face[0]].clone().multiplyScalar(op.face[1]==='+'?-1:1)
  const ray=new T.Raycaster(origin,dir)
  const hit=ray.intersectObject(new T.Mesh(mesh.geometry,new T.MeshBasicMaterial({side:T.DoubleSide})))[0]
  return hit?.distance-10
}
test('32 intersecting cam bores per edge remain open, with matched editor and room meshes',()=>{
  const o=customProduct('cabinet',{d:800,joints:['Levy','Pravy'].map(a=>newJoint('cam',a,'Police',{count:16}))})
  const state=view(o),s=scene()
  s.update({...state,selected:'Levy',mate:'Police'})
  const r=s.records.get('Police_0')
  assert.equal(r.shape.fallback,false)
  assert.equal(r.shape.paths.length,64)
  assert.equal(r.mesh.geometry,s.records.get('Police_2').mesh.geometry)
  assert.equal(r.edge.material.color.getHex(),0x48e8d8)
  assert.equal(s.records.get('Police_2').edge.material.color.getHex(),0x48e8d8)
  assert.notEqual(s.records.get('Levy_0').edge.material.color.getHex(),0x48e8d8)
  const f=new Factory({chalk:{color:'#cccccc',name:'Test'}},()=>{})
  f.p={materials:{}}
  const root=f.object(o),shelves=[]
  root.traverse(m=>{if(m.isMesh&&m.userData.key?.startsWith('Police_'))shelves.push(m)})
  assert.equal(shelves.length,3)
  assert.equal(new Set(shelves.map(m=>m.geometry)).size,1)
  assert.deepEqual(shelves[0].geometry.attributes.position.array,r.mesh.geometry.attributes.position.array)
  for(const op of r.features.operations){
    // At the matching edge bore's axis the first solid wall is all the way
    // across the intersecting socket. A capped pilot would end at 34 mm.
    const expected=op.face[0]==='x'?41.5:13.5
    assert.ok(Math.abs(depth(r.b,r.mesh,op)-expected)<.01)
  }
  dispose(root);f.dispose()
  s.update({...state,list:[]})
  assert.equal(s.buffers.size,0)
})

test('ray hits keep their own joint identity when different recipes share the same GPU buffers',()=>{
  const o=customProduct('cabinet',{joints:[0,1,2].map(bi=>newJoint('cam','Levy','Police',{bi,reverse:true}))})
  const state=view(o),s=scene()
  s.rig.resize(680,550);s.rig.view('top')
  s.update({...state,isolated:new Set(['Police'])})
  const r=s.records.get('Police_2'),op=r.features.operations[1]
  assert.equal(r.mesh.geometry,s.records.get('Police_0').mesh.geometry)
  const screen=s.rig.screen(r.group.localToWorld(xyz(...pointOnFace(r.b,op.face,op.u,op.v))))
  const hit=()=>s.hits(screen.x,screen.y)
  assert.deepEqual(hit().map(x=>x.jointId),o.joints.map(j=>j.id).reverse())
  assert.equal(hit()[0].operation,op.id)
  assert.equal(hit()[0].opIndex,1)
  const original=r.mesh.geometry
  o.joints[2]=newJoint('cam','Levy','Police',{bi:2,reverse:true})
  s.update({...view(o),isolated:new Set(['Police'])})
  assert.equal(s.records.get('Police_2').mesh.geometry,original)
  assert.equal(hit()[0].jointId,o.joints[2].id)
})

test('production preview reuses existing features, reports collisions and leaves saved rows intact',()=>{
  const j=newJoint('dowel','Levy','Police')
  const o=customProduct('cabinet',{joints:[j]})
  const {features}=view(o),saved=structuredClone(features.Levy_0)
  assert.equal(jointPreview(o,j,features).count,6)
  assert.equal(jointPreview(o,{...j,start:45},features).count,6)
  assert.throws(()=>jointPreview(o,newJoint('cam','Levy','Police'),features),/překrývá/)
  assert.deepEqual(features.Levy_0,saved)
  const n=o.nodes.find(n=>n.id==='Police')
  n.operations=[{id:'pilot',kind:'drill',face:'x-',u:49,v:9,depth:12,diameter:6}]
  const operationOnly=view({...o,joints:[]})
  assert.throws(()=>jointPreview(o,{...j,start:49},operationOnly.features),/překrývá/)
  assert.throws(()=>jointPreview(o,{...j,start:49}),/překrývá/)
})

test('accelerated hit lists match the complete Three raycaster across camera, clip, hinge and mirror changes',()=>{
  const o=customProduct('cabinet',{joints:['Levy','Pravy'].flatMap(a=>[
    newJoint('cam',a,'Police',{count:4}),newJoint('hinge',a,'Dvere',{count:3})
  ])})
  const s=scene()
  s.rig.resize(680,550)
  let rays=0,surfaces=0
  for(const mirror of [false,true]){
    s.explode=mirror?.15:0
    s.update(view({...o,mirror,open:mirror}))
    const r=s.records.get('Police_0')
    assert.ok(r.mesh.probe&&r.target.probe)
    assert.equal(r.mesh.probe,s.records.get('Police_2').mesh.probe)
    for(const dir of ['iso','top','left','front']){
      s.rig.view(dir);s.fit()
      s.setSection(dir==='left'?{axis:'x',ratio:.5,flip:false}:null)
      const points=Array.from({length:24},(_,i)=>({x:120+i*17,y:50+(i*37)%430}))
      for(const row of [r,s.records.get('Levy_0'),s.records.get('Dvere_1')]){
        for(const op of row.features.operations.slice(0,5))
          points.push(s.rig.screen(row.group.localToWorld(xyz(...pointOnFace(row.b,op.face,op.u,op.v)))))
      }
      for(const p of points){
        const hits=s.hits(p.x,p.y)
        const expected=s.ray.intersectObjects(s.raycast,false)
        const actual=constructionHits(s.ray,s.raycast)
        rays++;surfaces+=actual.length
        assert.equal(actual.length,expected.length)
        const visible=new Set()
        for(const [i,h] of expected.entries()){
          const v=actual[i]
          assert.equal(v.object.id,h.object.id)
          assert.equal(v.faceIndex,h.faceIndex)
          assert.ok(Math.abs(v.distance-h.distance)<.00001)
          assert.ok(v.face.normal.distanceTo(h.face.normal)<.00001)
          if(!s.plane||s.plane.distanceToPoint(h.point)>=-.001)visible.add(h.object.userData.key)
        }
        assert.deepEqual(hits.map(h=>h.key),[...visible])
      }
      s.rig.toggle()
    }
  }
  assert.ok(rays>=300&&surfaces>500)
})
