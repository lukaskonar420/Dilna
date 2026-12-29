import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {customProduct,solveProduct} from '../app/builder-model.js'
import {pieces} from '../app/furniture.js'
import {partPoint} from '../app/spatial.js'
import {faceFrame,pointOnFace} from '../app/machining30-model.js'
import {ViewCamera,place,previewTransform,xyz,local,dimensions,unit,faceLabels,
  faceFromNormal,surfaceHit,dragDelta,snapDelta} from '../app/builder3d-model.js'
import {machineGeometry,bandGeometry,operationNear} from '../app/builder3d-shape.js'

registerHooks({resolve(name,context,next){
  if(name==='three')return {url:new URL('../app/three/build/three.module.js',import.meta.url).href,shortCircuit:true}
  if(name.startsWith('three/addons/'))return {url:new URL('../app/three/examples/jsm/'+name.slice(13),import.meta.url).href,shortCircuit:true}
  return next(name,context)
}})
const T=await import('three')
const {WorkScene}=await import('../app/builder3d-scene.js')
const {Factory,dispose}=await import('../app/meshes.js')
const {nearest,edges3}=await import('../app/measure.js')
const {builderFeatures}=await import('../app/production30.js')
const close=(a,b,tolerance=.001)=>assert(Math.abs(a-b)<tolerance,a+' ≠ '+b)
const board={w:100,d:70,h:20,key:'P_0',nodeId:'P',x:0,y:0,z:0}
const world=new T.Box3(xyz(0,0,0),dimensions(board))
const drill={kind:'drill',face:'z+',id:'op',u:34,v:24,diameter:10,depth:11}
function volume(g){
  const vertices=g.attributes.position
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
  let total=0
  for(let i=0;i<vertices.count;i+=3){
    a.fromBufferAttribute(vertices,i)
    b.fromBufferAttribute(vertices,i+1)
    c.fromBufferAttribute(vertices,i+2)
    total+=a.dot(b.cross(c))/6
  }
  return total
}
function shoot(b,g,face,u,v){
  const origin=xyz(...pointOnFace(b,face,u,v,-5))
  const direction=unit[face[0]].clone().multiplyScalar(face[1]==='+'?-1:1)
  const ray=new T.Raycaster(origin,direction)
  return ray.intersectObject(new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide})))
}
function workScene(){
  return Object.assign(Object.create(WorkScene.prototype),{
    rig:new ViewCamera(),scene:new T.Scene(),grid:new T.Group(),renderer:{},
    records:new Map(),ray:new T.Raycaster(),bounds:new T.Box3(),visible:[],mode:'solid',explode:0,fitted:true
  })
}

test('construction camera fits every corner in both projections, including poles and tall split views',()=>{
  const rig=new ViewCamera()
  for(const [w,h] of [[288,850],[920,310],[741,592]]){
    rig.resize(w,h)
    for(const [view,face] of Object.entries({front:'y+',right:'x+',left:'x-',back:'y-',top:'z+',bottom:'z-',iso:null})){
      rig.view(view)
      if(face)assert.equal(faceFromNormal(rig.out),face)
      for(let j=0;j<2;j++){
        rig.toggle()
        rig.fit(world)
        for(const x of [0,100])for(const y of [0,70])for(const z of [0,20]){
          const p=rig.screen(xyz(x,y,z))
          assert(p.x>0&&p.x<w&&p.y>0&&p.y<h&&Math.abs(p.z)<1)
        }
      }
    }
  }
  for(let i=0;i<600;i++){
    rig.orbit(2,7)
    close(rig.out.length(),1)
    close(rig.right.dot(rig.up),0)
    close(rig.up.dot(rig.out),0)
  }
})

test('cursor anchored zoom, orbit and screen-space pan keep the target stable',()=>{
  const rig=new ViewCamera()
  rig.resize(768,440)
  rig.view('iso')
  close(rig.out.x,rig.out.z)
  close(rig.out.x,rig.out.y)
  for(let i=0;i<2;i++){
    rig.toggle();rig.fit(world)
    const target=rig.center.clone().addScaledVector(rig.right,-23).addScaledVector(rig.up,9)
    const p=rig.screen(target)
    rig.zoom(.51,p.x,p.y)
    close(rig.screen(target).x,p.x);close(rig.screen(target).y,p.y)
    rig.pan(-19,25)
    close(rig.screen(target).x,p.x-19);close(rig.screen(target).y,p.y+25)
    const center=rig.center.clone()
    rig.orbit(-145,327)
    close(rig.screen(center).x,384);close(rig.screen(center).y,220)
  }
})

test('3D hinges, opening, angled drawer components and exploded order follow the product solver',()=>{
  const o=customProduct()
  o.nodes.find(n=>n.kind==='door').angle=13
  o.nodes.find(n=>n.kind==='drawer').angle=-15
  const group=new T.Group()
  for(const opened of [true,false]){
    o.open=opened
    for(const b of pieces(o,{solution:solveProduct(o)})){
      place(group,b,o)
      const corner=dimensions(b).applyQuaternion(group.quaternion).add(group.position)
      const [x,y]=partPoint(o,b,b.w,b.d)
      close(corner.x,x);close(corner.z,y);close(corner.y,b.z+b.h)
      const before=group.position.clone()
      place(group,b,o,.6)
      place(group,b,o)
      close(before.distanceTo(group.position),0)
    }
  }
})

test('preview respects the hinge centre and restores the original matrix without writing to the part',()=>{
  const b={...board,hinge:[50,35,28]},before=structuredClone(b)
  const group=new T.Group()
  place(group,b,b)
  const corner=group.localToWorld(dimensions(b))
  previewTransform(group,b,{angle:42,x:7,z:3,w:20})
  const after=group.localToWorld(dimensions(b))
  const expected=new T.Group(),next={...board,w:120,x:7,z:3,hinge:[67,35,70]}
  place(expected,next,next)
  close(after.distanceTo(expected.localToWorld(dimensions(next))),0)
  place(group,b,b)
  close(corner.distanceTo(group.localToWorld(dimensions(b))),0)
  assert.deepEqual(b,before)
})

test('manual drag and snapping keep the chosen axis and support panel centres and edges',()=>{
  const rig=new ViewCamera()
  rig.resize(500,500);rig.view('front');rig.fit(world)
  const along=rig.axis(rig.center,unit.x)
  close(dragDelta(100,50,along,.01),100*rig.height/rig.h,.01)
  assert(rig.axis(rig.center,unit.y).axial)
  const other={...board,x:200,nodeId:'B'}
  const o={w:400,d:300,h:90}
  assert.deepEqual(snapDelta(board,'x',97,[other],o,5),{delta:100,target:200})
  assert.deepEqual(snapDelta(board,'h',24,[other],o,5),{delta:25,target:45})
  assert.equal(snapDelta(board,'w',42,[other],o,5).delta,42)
})

test('all six face hits return positive local UVs, an adjacent strip and a precise corner',()=>{
  for(const f of Object.keys(faceLabels)){
    const p=pointOnFace(board,f,8,7)
    const hit=surfaceHit(board,f,p,1,'z')
    assert.deepEqual(hit.point,p)
    assert.equal(hit.u,8);assert.equal(hit.v,7)
    assert.equal(hit.corner,undefined)
    assert.equal(hit.edge,f[0]==='z'?'y-':f)
    const near=surfaceHit(board,f,pointOnFace(board,f,1.1,.2),2,'z')
    assert.deepEqual(near.corner,pointOnFace(board,f,0,0))
    assert.equal(near.adjacent,faceFrame(board,f).v+'-')
    assert.deepEqual(local(xyz(...p)),p)
  }
})

test('six-sided through and blind operations produce true voids, pickable bottoms and preserved volume',()=>{
  for(const face of Object.keys(faceLabels)){
    const f=faceFrame(board,face)
    for(const through of [false,true]){
      const op={kind:'pocket',id:'O',face,u:3,v:4,width:7,height:9,depth:through?f.depth:6,through}
      const shape=machineGeometry(board,[op])
      assert.equal(shape.fallback,false)
      close(volume(shape.geometry),140000-7*9*op.depth)
      const hits=shoot(board,shape.geometry,face,5,6)
      assert(shoot(board,shape.geometry,face,1,1).length>0)
      if(through)assert.equal(hits.length,0)
      else{
        close(hits[0].distance,11)
        assert.equal(operationNear(shape,hits[0].faceIndex,hits[0].point,.01),op)
      }
      close(shoot(board,shape.targets,face,5,6)[0].distance,5)
    }
  }
})

test('through drill on a banded edge is not filled by the tape mesh',()=>{
  const op={...drill,face:'x-',u:14,v:10,through:true,depth:100}
  const shape=machineGeometry(board,[op])
  const bands=bandGeometry(board,[{edge:'x-',thickness:2,color:'#543921'}],shape.geometry)
  assert.equal(shoot(board,bands.geometry,'x-',14,10).length,0)
  assert.equal(shoot(board,bands.geometry,'x-',6,4).length,1)
  assert.equal(shoot(board,shape.geometry,'x-',14,10).length,0)
  assert(shoot(board,shape.targets,'x-',14,10).length)
})

test('open-ended slots, blind outer contours, overlapping pockets and chamfered stock retain the correct volumes',()=>{
  const base={kind:'pocket',id:'a',face:'z+',u:20,v:20,width:30,height:30,depth:10}
  const scenarios=[
    [[{...base,kind:'slot',u:0,width:100}],110000],
    [[{...base,kind:'contour',side:'outer'}],79000],
    [[{...base,kind:'contour',side:'outer',through:true,depth:20}],18000],
    [[base,{...base,id:'b',u:25,v:25}],128250],
    [[base,{...base,id:'b',u:25,v:25,width:10,height:10,through:true,depth:20}],130000],
    [[{kind:'chamfer',face:'z+',edge:'x-',u:0,v:0,end:[0,70],width:10,depth:10}],136500]
  ]
  for(const [ops,expected] of scenarios){
    const result=machineGeometry(board,ops)
    assert.equal(result.fallback,false)
    close(volume(result.geometry),expected,.02)
  }
  const profile={...board,plan:[[0,0],[100,0],[100,70],[0,70]]}
  close(volume(machineGeometry(profile,[base]).geometry),131000)
  const fillet={kind:'round',face:'z+',edge:'x-',u:0,v:0,end:[0,70],width:5,depth:5,radius:5}
  close(volume(machineGeometry(board,[fillet]).geometry),140000-70*25*(1-Math.PI/4),5)
})

test('open slots and overlapping cuts in concave XY/XZ panels do not erase material on the other arm',()=>{
  const outline=[[0,0],[100,0],[100,40],[70,40],[70,100],[0,100]]
  for(const face of ['z+','z-','y+','y-']){
    const b={...board,d:100,h:100,[face[0]==='z'?'plan':'profile']:outline}
    const slot={kind:'slot',face,u:0,v:5,width:100,height:10,depth:6}
    const notch={...slot,width:50,height:25}
    const hole={...slot,u:20,width:20,depth:100,through:true}
    const shaped=machineGeometry(b,[slot])
    assert.equal(shaped.fallback,false)
    close(volume(shaped.geometry),814000)
    close(volume(machineGeometry(b,[notch,hole]).geometry),820000-50*25*6-20*10*94)
  }
})

test('linked drawers preview around the common hinge, then cancellation restores every mesh',()=>{
  const o=customProduct('linenPress',{open:true}),saved=structuredClone(o)
  const scene=workScene(),list=pieces(o)
  scene.update({o,list,selected:'Box'})
  const points=()=>scene.visible.map(m=>m.localToWorld(dimensions(scene.records.get(m.userData.key).b)))
  const original=points()
  assert(scene.preview('Box',{angle:33,w:20,z:7}))
  const next=structuredClone(o)
  Object.assign(next.nodes.find(n=>n.id==='Box'),{angle:33,w:'('+o.nodes.find(n=>n.id==='Box').w+')+20',offsetZ:7})
  const expected=pieces(next)
  for(const [i,p] of points().entries()){
    const b=expected[i],group=new T.Group()
    place(group,b,next)
    close(p.distanceTo(group.localToWorld(dimensions(b))),0)
  }
  assert.equal(scene.preview('Box',{w:-5000}),false)
  scene.preview('Box')
  for(const [i,p] of points().entries())close(p.distanceTo(original[i]),0)
  assert.deepEqual(o,saved)
})

test('shared geometry keeps its GPU lifetime through row edits and is released on removing the last instance',()=>{
  const scene=workScene(),o=customProduct('drillPanel')
  o.nodes[0].count=9;o.nodes[0].z='i*50'
  const solution=solveProduct(o),list=pieces(o,{solution}),features=builderFeatures(o,list,solution)
  scene.update({o,list,features})
  const r=scene.records.get(list[0].key),seen=[]
  assert.equal(scene.buffers.size,1)
  assert.equal(new Set(scene.visible.map(mesh=>mesh.geometry)).size,1)
  r.group.traverse(obj=>obj.geometry?.addEventListener('dispose',()=>seen.push(obj.geometry)))
  scene.update({o,list:list.slice(1),features})
  assert.equal(seen.length,0)
  scene.update({o,list:[],features})
  assert.equal(scene.buffers.size,0)
  assert.equal(seen.length,4)
  assert.equal(new Set(seen).size,4)
})

test('overlapping picks, clipping, hidden/isolate, opening targets and mesh reuse use actual raycasts',()=>{
  const scene=workScene(),back={...board,key:'B_0',nodeId:'B',z:-40}
  const settings={o:board,list:[board,back],selected:'P',features:{
    P_0:{operations:[{...drill,through:true,depth:20,fitting:1,source:4}]}
  }}
  scene.rig.resize(680,550);scene.rig.view('top')
  scene.update(settings)
  const screen=()=>scene.rig.screen(xyz(34,24,20))
  const hit=()=>scene.hits(screen().x,screen().y)
  const front=scene.active
  assert.deepEqual(hit().map(h=>h.id),['P','B'])
  assert.equal(hit()[0].operation,'op')
  assert.equal(hit()[0].fitting,1)
  assert.equal(hit()[0].source,4)
  assert.equal(hit()[0].u,34)
  assert.equal(hit()[0].v,24)
  scene.setSection({axis:'z',ratio:.5,flip:false})
  assert.deepEqual(hit().map(h=>h.id),['B'])
  scene.setSection({axis:'x',ratio:.5,flip:false})
  assert(scene.contour.geometry.attributes.position.count>0)
  scene.setSection(null)
  scene.update({...settings,hidden:new Set(['P'])})
  assert.deepEqual(hit().map(h=>h.id),['B'])
  scene.update({...settings,isolated:new Set(['P'])})
  assert.deepEqual(hit().map(h=>h.id),['P'])
  assert.equal(scene.active,front)
  let released=0
  scene.active.mesh.geometry.addEventListener('dispose',()=>released++)
  scene.update({...settings,list:[back]})
  assert.equal(released,1)
  assert.equal(scene.records.size,1)
})

function roomFactory(){
  const factory=new Factory({chalk:{color:'#cccccc',name:'Test'}},()=>{})
  factory.p={materials:{}}
  return factory
}
function meshes(root){
  const result=[]
  root.traverse(node=>{if(node.isMesh)result.push(node)})
  return result
}
test('the room renderer and construction editor agree on drills, the window, bevels and machining from six faces',()=>{
  const o=customProduct('drillPanel'),solution=solveProduct(o),list=pieces(o,{solution})
  const features=builderFeatures(o,list,solution)
  const factory=roomFactory(),root=factory.object(o)
  const scene=workScene()
  scene.update({o,list,features})
  const panel=meshes(root)[0],b=list[0],localMesh=scene.records.get(b.key)
  assert.equal(localMesh.shape.fallback,false)
  assert.deepEqual(panel.geometry.attributes.position.array,localMesh.mesh.geometry.attributes.position.array)
  const ops=features[b.key].operations
  for(const face of Object.keys(faceLabels)){
    const op=ops.find(a=>a.kind==='drill'&&a.face===face)
    const actual=shoot(b,panel.geometry,face,op.u,op.v)
    if(op.through)assert.equal(actual.length,0)
    else close(actual[0].distance,op.depth+5)
  }
  const cutout=ops.find(o=>o.kind==='cutout')
  assert.equal(shoot(b,panel.geometry,cutout.face,cutout.u+10,cutout.v+5).length,0)
  const op=ops.find(a=>a.kind==='drill'&&a.face==='x+')
  panel.updateMatrixWorld()
  const point=xyz(...pointOnFace(b,op.face,op.u+op.diameter/2,op.v,op.depth))
  const measured=nearest({object:panel,point})
  close(measured.point.distanceTo(point),0)
  close(measured.length,Math.PI*op.diameter)
  assert(edges3(panel.geometry.measureShape).some(a=>a.arcLength>0))
  const second=factory.object(structuredClone(o)),same=meshes(second)[0]
  assert.equal(panel.geometry,same.geometry)
  const changed=structuredClone(o)
  changed.nodes[0].operations[0].depth=10
  const third=factory.object(changed)
  assert.notEqual(meshes(third)[0].geometry,panel.geometry)
  dispose(root);dispose(second);dispose(third);factory.trim()
  assert.equal(factory.geometries.size,0)
  assert.equal(factory.materials.size,0)
})
test('tape is a face finish in the room, repeated hardware shares geometry, and sloped profiles survive',()=>{
  const factory=roomFactory()
  const o=customProduct('linenPress')
  const root=factory.object(o)
  const list=meshes(root)
  const fronts=list.filter(m=>m.userData.key.endsWith('_front'))
  assert.equal(fronts.length,4)
  assert(fronts.every(m=>m.geometry===fronts[0].geometry))
  const front=fronts[0].geometry.measureShape
  assert.equal(front.operations.length,2)
  for(const op of front.operations)assert.equal(shoot(front,fronts[0].geometry,op.face,op.u,op.v).length,0)
  const top=list.find(m=>m.userData.key==='Puda_0')
  assert.equal(top.geometry.groups.filter(g=>g.materialIndex>=6).length,4)
  assert(top.geometry.groups.every(g=>top.material[g.materialIndex]))
  const copy=structuredClone(o)
  copy.nodes.find(n=>n.id==='Puda').bands[0].color='#ff1020'
  const variation=factory.object(copy)
  const changed=meshes(variation).find(m=>m.userData.key==='Puda_0')
  assert.equal(top.geometry,changed.geometry)
  assert.notEqual(top.material[7],changed.material[7])
  assert.equal(changed.material[7].color.getHexString(),'ff1020')
  const sloped=factory.object(customProduct('incline'))
  const trim=meshes(sloped).find(m=>m.userData.key==='Vrsek_0')
  assert(trim.geometry.measureShape.profile)
  assert.equal(trim.geometry.boundingBox.max.y,Math.max(...trim.geometry.measureShape.profile.map(p=>p[1])))
  dispose(root);dispose(variation);dispose(sloped);factory.trim()
  assert.equal(factory.geometries.size,0)
  assert.equal(factory.materials.size,0)
})
