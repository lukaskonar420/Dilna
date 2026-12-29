import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {customProduct,solveProduct} from '../app/builder-model.js'
import {pieces} from '../app/furniture.js'
import {newJoint,jointPreview,hinge32} from '../app/joints31.js'
import {builderFeatures} from '../app/features31.js'
import {ViewCamera,xyz,dragDelta} from '../app/builder3d-model.js'
import {pointOnFace} from '../app/machining30-model.js'
import {movedPoints} from '../app/joint-edit32.js'
registerHooks({resolve(name,context,next){
  if(name==='three')return {url:new URL('../app/three/build/three.module.js',import.meta.url).href,shortCircuit:true}
  if(name.startsWith('three/addons/'))return {url:new URL('../app/three/examples/jsm/'+name.slice(13),import.meta.url).href,shortCircuit:true}
  return next(name,context)
}})
const T=await import('three')
const {WorkScene}=await import('../app/builder3d-scene.js')
const scene=()=>{
  const rig=new ViewCamera()
  rig.resize(1100,900)
  return Object.assign(Object.create(WorkScene.prototype),{
    rig,scene:new T.Scene(),grid:new T.Group(),renderer:{dispose(){},forceContextLoss(){}},
    records:new Map(),ray:new T.Raycaster(),bounds:new T.Box3(),visible:[],mode:'solid',explode:0,fitted:true
  })
}
function state(o,draft){
  const solution=solveProduct(o),list=pieces(o,{solution})
  const features=builderFeatures(o,list,solution)
  const preview=jointPreview(o,draft,features)
  return {o,list,features,selected:draft.a,mate:draft.b,onlyPair:true,
    joints32:{draft,preview,keys:new Set(preview.details.flatMap(p=>[p.a,p.b]))}}
}
test('only real pair isolated; open/close moves cups with their door and preserves drills and bill',()=>{
  const o=customProduct('cabinet')
  const d=newJoint('hinge','Pravy','Dvere',{...hinge32('71B3550'),ai:0,bi:1})
  const s=scene(),closed=state(o,d)
  const verify=()=>{
    assert.deepEqual(s.visibleParts.map(b=>b.key).sort(),['Dvere_1','Pravy_0'])
    assert.equal(s.fittings.handles.length,2)
    const cup=s.fittings.handles[0],r=s.records.get('Dvere_1'),op=cup.op
    assert.equal(op.diameter,35)
    const expected=xyz(...pointOnFace(r.b,op.face,op.u,op.v)).applyMatrix4(r.group.matrixWorld)
    assert.ok(cup.pt.distanceTo(expected)<1e-8)
    for(const b of s.fittings.batches.values()){
      assert.ok(b.mesh.isInstancedMesh)
      for(const row of b.entries)assert.ok(row.matrix.elements.every(Number.isFinite))
    }
    return cup.pt.clone()
  }
  s.update(closed)
  const first=verify()
  const opened=state({...o,open:true},d)
  s.update(opened)
  const last=verify()
  assert.ok(first.distanceTo(last)>1)
  assert.deepEqual(closed.joints32.preview.layers,opened.joints32.preview.layers)
  assert.equal(closed.features.Dvere_1.hardware.length,0)
  assert.equal(opened.features.Dvere_1.operations.length,0)
  assert.equal(s.fittings.batches.size,3)
  s.joints({...opened.joints32,display:'drill'})
  assert.equal(s.fittings.batches.get('boxlive').mesh.count,0)
  assert.ok(s.fittings.batches.get('pinlivedrill').mesh.count>0)
  s.joints({...opened.joints32,display:'hardware'})
  assert.equal(s.fittings.batches.get('pinlivedrill').mesh.count,0)
  assert.ok(s.fittings.batches.get('pinlive').mesh.count>0)
  s.dispose()
  assert.equal(s.fittings.batches.size,0)
})

test('one live marker per station and contact, ray-aligned movement and shared GPU buffers across edits',()=>{
  const s=scene(),o=customProduct('shelves')
  for(const type of ['dowel','cam','shelf','screw','confirmat']){
    const draft=newJoint(type,'Levy','Police')
    const data=state(o,draft)
    s.update(data)
    assert.equal(s.fittings.handles.length,10)
    const h=s.fittings.handles[0]
    const axis=s.rig.axis(h.pt,h.dir)
    const p=s.rig.screen(h.pt),q=s.rig.screen(h.pt.clone().addScaledVector(h.dir,18))
    const delta=dragDelta(q.x-p.x,q.y-p.y,axis,1)
    assert.equal(delta,18)
    const result=movedPoints(h.detail,h.station,delta,{row:true})
    assert.equal(result[0],55)
    assert.equal(result[1],h.detail.points[1]+18)
    const before=s.fittings.batches.get('pinlive').mesh
    for(let i=0;i<15;i++){
      const preview=jointPreview(o,{...draft,start:37+i})
      s.joints({...data.joints32,preview})
    }
    assert.equal(before,s.fittings.batches.get('pinlive').mesh)
    assert.equal(draft.start,37)
    assert.ok(s.fittings.group.children.length<=3)
  }
  s.dispose()
})
