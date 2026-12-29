import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'

registerHooks({resolve(name,context,next){
  if(name==='three')return {url:new URL('../app/three/build/three.module.js',import.meta.url).href,shortCircuit:true}
  if(name.startsWith('three/addons/'))return {url:new URL('../app/three/examples/jsm/'+name.slice(13),import.meta.url).href,shortCircuit:true}
  return next(name,context)
}})
const T=await import('three')
const {Viewport}=await import('../app/viewport.js')
const {Factory,dispose}=await import('../app/meshes.js')
const {disposeModel}=await import('../app/renderResources.js')
const {OrbitControls}=await import('../app/three/examples/jsm/controls/OrbitControls.js')
const {CameraMotion}=await import('../app/cameraMotion.js')
const make=params=>Object.assign(Object.create(Viewport.prototype),params)

test('late HDRI completions for repeated A → B → A do not replace the active lighting',async()=>{
  const requests=[],errors=[]
  const view=make({cat:{a:{kind:'hdri',entry:'a'},b:{kind:'hdri',entry:'b'}},
    scene:new T.Scene(),draw(){},ui:{error:m=>errors.push(m)}})
  const load=env=>{
    view.environment(env,{loadAsync:()=>new Promise((resolve,reject)=>requests.push({resolve,reject}))})
    return view.sky
  }
  const first=load('a'),second=load('b'),third=load('a')
  let freed=0
  const texture=()=>{const t=new T.Texture();t.addEventListener('dispose',()=>freed++);return t}
  const current=texture()
  requests[2].resolve(current)
  await third
  requests[1].reject(Error('stale'))
  requests[0].resolve(texture())
  await Promise.all([first,second])
  assert.equal(view.scene.environment,current)
  assert.equal(freed,1)
  assert.equal(errors.length,0)
  const missing=load('b')
  requests[3].reject(Error('missing'))
  await missing
  assert.equal(errors.length,1)
  const retry=load('b')
  requests[4].resolve(texture())
  await retry
  assert.equal(freed,2)
  load('unknown')
  assert.equal(view.scene.environment,null)
  assert.equal(freed,3)
})

test('old finishes retire after their last user, even during overlapping scene replacement',()=>{
  const f=new Factory({},()=>{})
  f.p={materials:{oak:{name:'Dub',color:'#cccccc'}}}
  const a=new T.Group(),b=new T.Group()
  const block={x:0,y:0,z:0,w:600,d:18,h:700,mat:'oak'}
  const m=f.block(a,block).material
  f.block(a,block)
  f.p.materials.oak={name:'Dub',color:'#aaaaaa'}
  const replacement=f.block(b,block).material
  assert.notEqual(m,replacement)
  assert(!m.released)
  dispose(a)
  assert(m.released)
  assert(!replacement.released)
  dispose(b)
  f.trim()
  assert(replacement.released)
  assert.equal(f.geometries.size,0)
})

test('model retirement closes shared bitmap and disposes resources once',()=>{
  let closed=0,freed=0
  const bitmap={close(){closed++}}
  const g=new T.BoxGeometry(),m=new T.MeshStandardMaterial({map:new T.Texture(bitmap),normalMap:new T.Texture(bitmap)})
  for(const item of [m,m.map,m.normalMap,g])item.addEventListener('dispose',()=>freed++)
  const group=new T.Group()
  group.add(new T.Mesh(g,m),new T.Mesh(g,[m,m]))
  disposeModel(group)
  assert.equal(closed,1)
  assert.equal(freed,4)
})

test('a different pointer cannot move or release an active object and loss cancels its preview once',()=>{
  let canceled=0,dropped=0,stopped=0,released=0,draws=0,freed=0
  const scene=new T.Scene(),map=new T.Texture(),geometry=new T.BoxGeometry()
  const finish=new T.MeshStandardMaterial({map})
  const factory={materials:new Map([['a',finish]]),geometries:new Map([['a',{geometry}]])}
  scene.add(new T.Mesh(geometry,finish),new T.Mesh(geometry,finish))
  const notices=[]
  for(const item of [map,geometry,finish])item.addEventListener('dispose',()=>notices.push(item))
  const view=make({scene,factory,pointerId:17,start:{id:'a',moved:true},pendingDrag:[1,2],transform:{},controls:{enabled:false},
    ui:{cancel(){canceled++},drop(){dropped++}},canvas:{hasPointerCapture:id=>id===17,releasePointerCapture(){released++}},
    sun:{shadow:{map:{dispose(){freed++}}}},renderer:{shadowMap:{}},resize(){},draw(){draws++}})
  const e={pointerId:8,stopImmediatePropagation(){stopped++}}
  view.move(e)
  view.up(e)
  assert.equal(stopped,2)
  assert.equal(view.start.id,'a')
  assert.equal(dropped,0)
  view.contextLost()
  view.interrupt()
  assert(view.lost)
  assert.equal(released,1)
  assert.equal(canceled,1)
  assert.equal(view.pendingDrag,null)
  assert(view.controls.enabled)
  assert.equal(freed,1)
  assert.equal(notices.length,3)
  assert.equal(new Set(notices).size,3)
  assert.equal(finish.map,map)
  assert.equal(geometry.attributes.position.count,24)
  view.contextRestored()
  assert.equal(draws,1)
  assert(view.renderer.shadowMap.needsUpdate)
  assert.equal(view.sun.shadow.map,null)
  assert(!view.lost)
})

test('an aborted camera orbit stops tracking document moves and permits a fresh orbit',()=>{
  const ownerDocument=new EventTarget()
  const canvas=Object.assign(new EventTarget(),{style:{},ownerDocument,clientHeight:800,
    hasPointerCapture:()=>true,setPointerCapture(){},releasePointerCapture(){}})
  const camera=new T.PerspectiveCamera()
  camera.position.set(2000,3000,4000)
  const controls=new OrbitControls(camera,canvas)
  const motion=new CameraMotion(controls,()=>{})
  const view=make({canvas,controls,motion,transform:{connect(){}},start:{empty:true},pointerId:4})
  const event=(type,id,x)=>Object.assign(new Event(type),{button:0,pointerType:'mouse',pointerId:id,clientX:x,clientY:120})
  canvas.dispatchEvent(event('pointerdown',4,120))
  ownerDocument.dispatchEvent(event('pointermove',4,200))
  assert(motion.interacting)
  view.interrupt()
  assert(!motion.interacting)
  const pos=camera.position.clone()
  ownerDocument.dispatchEvent(event('pointermove',4,400))
  assert(camera.position.equals(pos))
  canvas.dispatchEvent(event('pointerdown',5,200))
  ownerDocument.dispatchEvent(event('pointermove',5,240))
  ownerDocument.dispatchEvent(event('pointerup',5,240))
  assert(!camera.position.equals(pos))
  motion.dispose()
  controls.dispose()
})
