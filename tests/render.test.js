import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {create,bare} from '../app/furniture.js'
import {project} from '../app/project.js'
import {edges} from '../app/geometry.js'
registerHooks({resolve(name,context,next){
  if(name==='three')return {url:new URL('../app/three/build/three.module.js',import.meta.url).href,shortCircuit:true}
  if(name.startsWith('three/addons/'))return {url:new URL('../app/three/examples/jsm/'+name.slice(13),import.meta.url).href,shortCircuit:true}
  return next(name,context)
}})
const T=await import('three')
const {Factory,dispose,geometry}=await import('../app/meshes.js')
const {RenderIndex}=await import('../app/renderIndex.js')
const {sameFinish}=await import('../app/renderResources.js')
const {Viewport}=await import('../app/viewport.js')

const V=T.Vector3
function setup(){
  const p=project(12000,5000),scene=new T.Scene(),ray=new T.Raycaster()
  const index=new RenderIndex(scene,ray)
  const factory=new Factory({chalk:{name:'Bílá',color:'#ffffff'},glass:{name:'Sklo',opacity:.23}},()=>{})
  factory.p=p
  factory.onMove=root=>index.move(root)
  const add=o=>{
    const root=factory.object(o)
    p.objects.push(o)
    scene.add(root)
    index.add(root)
    return root
  }
  return {p,scene,ray,index,factory,add}
}

function volume(g){
  const pos=g.attributes.position
  const a=new V(),b=new V(),c=new V()
  let total=0
  for(let i=0;i<pos.count;i+=3){
    a.fromBufferAttribute(pos,i)
    b.fromBufferAttribute(pos,i+1)
    c.fromBufferAttribute(pos,i+2)
    total+=a.dot(b.cross(c))/6
  }
  return total
}

test('repeated parts share geometry and remain selectable during rotation, translation, hide and reveal',()=>{
  const {p,scene,ray,index,factory,add}=setup()
  const roots=Array.from({length:10},(_,i)=>add(create('base',{x:i*700})))
  index.flush()
  assert.equal(index.meshes,120)
  assert.equal(index.instances,120)
  // Four untextured finish/shape groups cover all 120 components.
  assert.equal(index.batches,4)
  const model=roots[1]
  function cast(x,z){
    ray.set(new V(x,1200,z),new V(0,-1,0))
    return ray.intersectObjects(index.candidates(ray.ray),true)[0]
  }
  assert.equal(cast(905,150).object.userData.key,'cap')
  assert.equal(index.rayCandidates,1)
  const proxy=scene.children.find(m=>m.isInstancedMesh)
  assert(proxy)
  proxy.computeBoundingSphere()
  const old=proxy.boundingSphere.clone()
  factory.position(model,{...p.objects[1],x:12800,y:1900,angle:90})
  assert.equal(cast(905,150),undefined)
  assert.equal(cast(12650,2130).object.userData.key,'cap')
  if(!proxy.boundingSphere)proxy.computeBoundingSphere()
  assert(proxy.boundingSphere.radius>old.radius)
  index.remove(model)
  model.visible=false
  index.flush()
  assert.equal(index.instances,108)
  assert.equal(cast(12650,2130),undefined)
  model.visible=true
  index.add(model)
  for(const root of roots)if(root!==model)index.remove(root)
  index.flush()
  assert.equal(index.batches,2) // Repeated panels inside the single cabinet.
  const cap=cast(12650,2130).object
  assert(cap.layers.test(ray.layers))
  index.dispose()
  assert.equal(cap.layers.mask,1)
  for(const root of roots)dispose(root)
  factory.trim()
  assert.equal(factory.geometries.size,0)
  assert.equal(factory.materials.size,0)
})

test('Escape and failed updates restore preview transforms even with the same project reference',()=>{
  const {p,factory,index,scene,ray}=setup()
  for(let i=0;i<6;i++)p.objects.push(create('base',{x:i*700}))
  const view=Object.assign(Object.create(Viewport.prototype),{
    factory,index,scene,ray,cat:{},cache:new Map(),markers:[],controls:{},
    transform:{dragging:false},renderer:{shadowMap:{}},mark(){},draw(){},
    invalidate(){},fitSun(){},adjustQuality(){}
  })
  const a=p.objects[2]
  view.update(p,[a.id],null)
  const root=view.cache.get(a.id).group
  const mesh=root.children[0].children[0]
  const before=mesh.matrixWorld.clone(),room=view.room
  const proxy=scene.children.find(m=>m.isInstancedMesh)
  const matrices=proxy.instanceMatrix.array.slice()
  for(const escape of [true,false]){
    view.factory.position(root,{...a,x:110000,y:2400,z:100,angle:170})
    view.moving()
    index.flush()
    assert(!mesh.matrixWorld.equals(before))
    assert.notDeepEqual(proxy.instanceMatrix.array,matrices)
    if(escape){
      view.start={id:a.id,moved:true};view.pendingDrag=[a.id,[44,55],true]
      view.cancelDrag()
      assert.equal(view.pendingDrag,null)
      assert.equal(view.start,null)
    }
    view.update(p,[a.id],null)
    assert.equal(view.room,room)
    assert.equal(view.cache.get(a.id).group,root)
    assert(mesh.matrixWorld.equals(before))
    assert.deepEqual(proxy.instanceMatrix.array,matrices)
    assert.equal(view.dragged,false)
  }
  view.transform={dragging:true,pointerUp(){this.dragging=false}}
  view.cancelDrag()
  assert(!view.transform.dragging)
})

test('5000 drag previews, hide cycles and final release empty the scene index and release all instance proxies',()=>{
  const {p,scene,index,ray,factory,add}=setup()
  const roots=Array.from({length:120},(_,i)=>add(create('base',{x:i*700})))
  index.flush()
  const geometryCount=factory.geometries.size,materialCount=factory.materials.size
  const peak=index.instances,root=roots[0],proxies=scene.children.filter(m=>m.isInstancedMesh)
  let freed=0
  for(const proxy of proxies)proxy.addEventListener('dispose',()=>freed++)
  for(let i=0;i<5000;i++){
    const angle=(i*17)%360,x=(i*31)%12000
    factory.position(root,{...p.objects[0],x,y:2800,angle})
    index.flush()
    if(i%50)continue
    const centre=new V(205,1200,164).applyMatrix4(root.matrixWorld)
    ray.set(centre,new V(0,-1,0))
    assert.equal(ray.intersectObjects(index.candidates(ray.ray),true)[0].object.userData.key,'cap')
    index.remove(root)
    index.flush()
    assert.equal(index.candidates(ray.ray).length,0)
    index.add(root)
    index.flush()
    assert.equal(index.instances,peak)
    assert.equal(factory.geometries.size,geometryCount)
    assert.equal(factory.materials.size,materialCount)
    assert.equal(freed,0)
  }
  index.dispose()
  for(const root of roots)dispose(root)
  factory.trim()
  assert.equal(freed,proxies.length)
  assert.equal(index.roots.size+index.buckets.size+index.instances+index.batches+index.meshes,0)
  assert.equal(factory.materials.size+factory.geometries.size,0)
})

test('only exact rectangular profiles receive box geometry and edge tape',async()=>{
  const {orientation,bands}=await import('../app/partsheet.js')
  const b={key:'body',w:200,d:20,h:210,profile:[[0,0],[200,0],[160,210],[10,210]]}
  assert(Math.abs(volume(geometry(b))-175*210*20)<.01)
  assert.equal(orientation(b).path,b.profile)
  assert.equal(bands(b),null)
  b.profile=[[0,0],[200,0],[200,210],[0,210]]
  assert.equal(bands(b).h,210)
  assert(geometry(b).index)
})

test('front and top drilling edges stop at the real depth and the rim measures as a circle',async()=>{
  const {edges3,nearest}=await import('../app/measure.js')
  const cuts=[{x:60,y:70,w:60,d:60,circle:true,depth:12},{x:185,y:40,w:72,d:12,depth:6}]
  for(const front of [true,false]){
    const b=front?{w:300,d:26,h:250,holesXZ:cuts}:{w:300,d:250,h:26,holes:cuts}
    const lines=edges3(b)
    assert.equal(lines.length,26)
    assert.equal(lines[12].length,49)
    assert.equal(lines[13][0][front?1:2],14)
    const m=new T.Mesh(geometry(b),new T.MeshBasicMaterial())
    m.geometry.measureShape=b
    m.position.set(33,47,19);m.rotation.y=.6;m.updateMatrixWorld()
    const hit=(x,y,n,vertex=false)=>nearest({object:m,point:(front?new V(x,y,n):new V(x,n,y)).applyMatrix4(m.matrixWorld)},vertex)
    assert(Math.abs(hit(120,100,26).length-60*Math.PI)<1e-6)
    assert(Math.abs(hit(185,40,23).length-6)<1e-6)
    assert(Math.abs(hit(225,40,20).length-72)<1e-6)
    const snap=hit(90,72,14,true).point.applyMatrix4(m.matrixWorld.clone().invert())
    assert(snap.distanceTo(front?new V(90,70,14):new V(90,14,70))<1e-6)
  }
})

test('drilling sheets include all cuts, directions, actual centres and blind depths',async()=>{
  const {sheets,orientation,bands}=await import('../app/partsheet.js')
  const cuts=Array.from({length:39},(_,i)=>({x:10,y:15+i*10,w:6,d:6,circle:true,depth:7.5}))
  cuts.push({x:35,y:70,w:22,d:60})
  for(const front of [true,false]){
    const b={name:'Záda',mat:'wood',w:77,...(front?{h:500,d:26,holesXZ:cuts}:{h:26,d:500,holes:cuts})}
    const pages=sheets({name:'<test>'},b,{})
    assert.equal(orientation(b).v.label,front?'Z':'Y')
    assert.equal(bands(b),null)
    assert.equal(pages.length,5)
    assert.match(pages[0],front?/zepředu +\/ +XZ/:/shora +\/ +XY/)
    assert.match(pages[0],/Ø 6 +· +hloubka 7,5/)
    assert.match(pages[0],front?/X 13 +Z 18/:/X 13 +Y 18/)
    assert.match(pages[4],/22 × 60 +· +skrz/)
    assert.match(pages[4],/>V40</)
    assert.doesNotMatch(pages.join(''),/NaN|undefined|<test>/)
    assert.doesNotMatch(pages[0],/>V9</)
  }
})

test('mirrored, transparent and face-specific surfaces are never instanced',()=>{
  const {add,index}=setup()
  for(let i=0;i<5;i++){
    add(create('slab',{mirror:true}))
    add(create('slab',{mat:'glass'}))
    add(create('slab',{parts:{body:{faces:{4:'glass'}}}}))
  }
  index.flush()
  assert.equal(index.meshes,15)
  assert.equal(index.instances,0)
})

test('shared buffers honour UV rotation, materials and last-user disposal',()=>{
  const {factory,add}=setup()
  const board=options=>add(create('shelf',options))
  const a=board(),b=board({x:120}),c=board({parts:{body:{rotation:90}}})
  const g=root=>root.children[0].children[0].geometry
  assert.equal(g(a),g(b))
  assert.notEqual(g(a),g(c))
  let calls=0
  g(a).addEventListener('dispose',()=>calls++)
  dispose(a);dispose(a);assert.equal(calls,0)
  dispose(b);assert.equal(calls,1)
  dispose(c)
  factory.trim()
  assert.equal(factory.geometries.size,0)
  assert.equal(factory.materials.size,0)
  const mat={rough:.55,maps:{baseColor:'same',normalGL:'first'},dimensions_mm:[500,500]}
  assert(sameFinish(mat,structuredClone(mat)))
  assert(!sameFinish(mat,{...mat,dimensions_mm:[500,510]}))
  assert(!sameFinish(mat,{...mat,maps:{...mat.maps,normalGL:'next'}}))
  assert(!sameFinish(mat,{...mat,rough:.62}))
})

test('front and top cuts have correct winding, blind floors and true through openings',()=>{
  const cuts=[{x:60,y:70,w:60,d:60,circle:true,depth:12},{x:185,y:40,w:72,d:12,depth:6},{x:20,y:190,w:100,d:40}]
  const area=24*30**2*Math.sin(Math.PI/24)
  for(const front of [true,false]){
    const b=front?{w:300,d:26,h:250,holesXZ:cuts}:{w:300,d:250,h:26,holes:cuts}
    const g=geometry(b)
    assert(Math.abs(volume(g)-(300*250*26-area*12-72*12*6-100*40*26))<.2)
    const m=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}))
    const ray=(x,y)=>new T.Raycaster(front?new V(x,y,100):new V(x,100,y),
      front?new V(0,0,-1):new V(0,-1,0)).intersectObject(m)
    assert.equal(ray(40,200).length,0)
    assert.equal(ray(93,99)[0].distance,86)
    assert.equal(ray(201,42)[0].distance,80)
    assert.equal(ray(119,128)[0].distance,74)
    assert.equal(ray(93,99).length,2)
    assert.equal(ray(201,42).length,2)
    assert.equal(ray(280,123).length,2)
  }
})

test('same asset ID with replacement data does not corrupt late imports',async()=>{
  const {factory,p}=setup()
  const o=bare('model','Vložený objekt',600,700,400,{asset:'temp'})
  function load(n){
    p.assets.temp={ext:'obj',data:'data:text/plain;base64,'+btoa('v 0 0 0\nv 1 0 0\nv 0 1 '+n+'\nf 1 2 3\n')}
    return factory.object(o)
  }
  const old=load(1),next=load(2)
  dispose(old)
  await Promise.all([old.promise,next.promise])
  assert.equal(old.children[0].children.length,0)
  assert.equal(next.children[0].children[0].scale.z,200)
  const duplicate=factory.object(o)
  assert.equal(duplicate.children[0].children[0].scale.z,200)
  const g=next.children[0].getObjectByProperty('isMesh',true).geometry
  let freed=0
  g.addEventListener('dispose',()=>freed++)
  dispose(next);await Promise.resolve()
  assert.equal(freed,0)
  dispose(duplicate);await Promise.resolve()
  assert.equal(freed,1)
})

test('overhead view restores all walls, manual wall and ceiling modes survive toggles',()=>{
  const {p,factory}=setup()
  const room=factory.room(p.room)
  const camera=new T.OrthographicCamera()
  const state={camera,ortho:camera,wallMode:'auto',renderer:{shadowMap:{}},room,wallEdges:edges(p.room.points),
    controls:{target:new V(0,0,0)},isolate:false}
  const wall=i=>room.children.find(c=>c.userData.wall===i)
  const paint=()=>Viewport.prototype.walls.call(state)
  camera.position.set(0,300,4500)
  paint()
  assert.equal(wall(2).visible,false)
  camera.position.set(0,5000,.001)
  paint()
  assert([0,1,2,3].every(i=>wall(i).visible))
  state.wallMode='none';state.roof=true;paint()
  assert([0,1,2,3].every(i=>!wall(i).visible))
  assert(room.children.find(m=>m.userData.ceiling).visible)
  state.wallMode='all';state.isolate=true;paint()
  assert.equal(room.visible,false)
  state.isolate=false;paint()
  assert(room.visible&&wall(2).visible)
})

test('unit cube instance bounds and partial uploads follow every real block through refits',()=>{
  const {factory,scene,index}=setup()
  const roots=[]
  for(let i=0;i<180;i++){
    const root=new T.Group()
    root.position.set(i*250,0,i%9*150)
    root.rotation.y=.013*i
    factory.block(root,{key:'side',w:18+i,d:310+i,h:740-i,x:0,y:0,z:0,mat:'chalk'})
    roots.push(root)
    index.add(root)
  }
  index.flush()
  assert.equal(index.batches,1)
  const proxy=scene.children.find(m=>m.isInstancedMesh)
  const attr=proxy.instanceMatrix,mat=new T.Matrix4()
  const validate=i=>{
    proxy.getMatrixAt(i,mat)
    const actual=new T.Box3().setFromObject(roots[i])
    const box=new T.Box3(new V(),new V(1,1,1)).applyMatrix4(mat)
    assert(actual.min.distanceTo(box.min)<.005&&actual.max.distanceTo(box.max)<.005)
    if(!proxy.boundingSphere)proxy.computeBoundingSphere()
    assert(proxy.boundingSphere.containsPoint(box.getCenter(new V())))
  }
  for(let i=0;i<roots.length;i++)validate(i)
  attr.onUploadCallback()
  for(let i=0;i<320;i++){
    roots[17].position.set(i*560,100,-i*70)
    index.move(roots[17])
    index.flush()
    validate(17)
  }
  assert.deepEqual(attr.updateRanges,[{start:17*16,count:16}])
  for(let i=0;i<70;i+=2){
    index.move(roots[i])
    index.flush()
  }
  assert.deepEqual(attr.updateRanges,[{start:0,count:180*16}])
  const g=roots[17].children[0].geometry
  assert.notEqual(proxy.geometry,g)
  assert.equal(g.parameters.width,35)
  index.dispose()
  for(const root of roots)dispose(root)
  factory.trim()
})

test('ordered broad phase matches every linear hit through moves, rotation, hide and reveal',()=>{
  const {factory,p,index,add}=setup()
  const roots=Array.from({length:166},(_,i)=>add(create('slab',{x:i%12*730,y:Math.floor(i/12)*640})))
  const ray=new T.Ray()
  for(let i=0;i<900;i++){
    const j=i*11%roots.length
    if(i%47===0){
      index.remove(roots[j])
      index.add(roots[j])
    }
    factory.position(roots[j],{...p.objects[j],x:50*i%8600,y:i*83%7300,angle:i%360})
    ray.origin.set(i*59%8600,4800,i*139%8200)
    ray.direction.set(i%2?.15:0,-1,i%3?.07:0).normalize()
    const hits=index.candidates(ray)
    const reference=Array.from(index.roots.values()).filter(e=>ray.intersectsBox(e.box)).map(e=>e.root)
    assert.deepEqual(hits.map(r=>r.id),reference.map(r=>r.id))
  }
  assert(index.tree)
  index.dispose()
  assert.equal(index.tree,null)
  for(const root of roots)dispose(root)
  factory.trim()
})

test('CAD buffers and pending textured finishes keep their original UV geometry',()=>{
  const {factory,index,scene}=setup()
  const root=new T.Group()
  const finish=factory.mat('chalk')
  // The actual map is still null before the image load settles. Its lease
  // must already prevent normalization to a display-only unit cube.
  finish.maps=[{refs:1,release(){}}]
  for(let i=0;i<2;i++){
    const b={x:i*600,y:0,z:0,key:'side',mat:'chalk',w:480,d:30,h:860}
    assert(!factory.block(root,b).instanceSize)
    assert(!factory.block(root,{...b,mat:'other'},new T.BoxGeometry(480,860,30)).instanceSize)
    assert(!factory.block(root,{...b,mat:'other',key:'door'}).instanceSize)
  }
  index.add(root)
  index.flush()
  const batches=scene.children.filter(m=>m.isInstancedMesh)
  assert.equal(batches.length,2)
  assert(batches.every(m=>m.geometry!==index.unit))
  index.dispose()
  dispose(root)
  factory.trim()
})

test('shadow budget resists isolated spikes, adapts only on Auto and settles a paused drag',async()=>{
  const {ShadowPreview}=await import('../app/shadowPreview.js')
  const monitor=new ShadowPreview()
  let redraws=0
  const view={quality:'auto',effectiveQuality:'high',index:{triangles:100,meshes:10},
    dragged:true,lastShadow:50,renderer:{shadowMap:{}},invalidate(){redraws++}}
  monitor.observe(24)
  assert.equal(monitor.interval(view),32)
  for(let i=0;i<4;i++)monitor.observe(16)
  assert.equal(monitor.interval(view),92)
  view.quality='high'
  assert.equal(monitor.interval(view),32)
  view.quality='auto'
  for(let i=0;i<15;i++)monitor.observe(1)
  assert.equal(monitor.interval(view),32)
  monitor.move(view,80)
  monitor.move(view,81)
  await new Promise(resolve=>setTimeout(resolve,15))
  assert.equal(redraws,1)
  monitor.move(view,90)
  assert(view.renderer.shadowMap.needsUpdate)
  assert(!monitor.timer)
})
