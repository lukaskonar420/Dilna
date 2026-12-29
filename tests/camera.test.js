import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {CameraMotion,refreshWalls} from '../app/cameraMotion.js'
import {edges} from '../app/geometry.js'
import {rectangle} from '../app/project.js'

registerHooks({resolve(name,context,next){
  if(name==='three')return {url:new URL('../app/three/build/three.module.js',import.meta.url).href,shortCircuit:true}
  return next(name,context)
}})
const T=await import('three')
const {OrbitControls}=await import('../app/three/examples/jsm/controls/OrbitControls.js')
const V=T.Vector3
const width=1378,height=652

// Use the bundled OrbitControls, including pointer and wheel handlers.
// Node's EventTarget lacks capture order, so put the capture listener first.
function fixture(draw=()=>{}){
  const ownerDocument=new EventTarget()
  const canvas=Object.assign(new EventTarget(),{style:{},ownerDocument,clientHeight:height,clientWidth:width,
    setPointerCapture(){},releasePointerCapture(){},getBoundingClientRect:()=>({width,height,left:0,top:0})})
  const camera=new T.PerspectiveCamera(36,width/height,1,180000)
  camera.position.set(6085.58,9340.86,2227.68)
  const controls=new OrbitControls(camera)
  controls.minDistance=40;controls.maxDistance=85000
  controls.target.set(2510.26,1207.03,1392.23)
  controls.domElement=canvas
  const motion=new CameraMotion(controls,draw)
  controls.connect(canvas)
  controls.update()
  camera.updateMatrixWorld()
  function pointer(type,x,y,button=0){
    const node=type==='pointerdown'?canvas:ownerDocument
    node.dispatchEvent(Object.assign(new Event(type),{clientX:x,clientY:y,button,pointerId:1,pointerType:'mouse'}))
  }
  function wheel(x,y,deltaY){
    canvas.dispatchEvent(Object.assign(new Event('wheel',{cancelable:true}),{clientX:x,clientY:y,deltaY,deltaMode:0}))
  }
  function dispose(){motion.dispose();controls.dispose()}
  return {motion,camera,controls,pointer,wheel,dispose}
}

test('orbit motion is bounded above the floor, stable on release and permits looking up from a shelf',()=>{
  const {motion,camera,controls,pointer,dispose}=fixture()
  const {position:eye}=camera
  const initial=eye.clone(),radius=eye.distanceTo(controls.target)
  const from=initial.clone().sub(controls.target)
  pointer('pointerdown',989,470)
  pointer('pointermove',981,443)
  const angle=from.angleTo(eye.clone().sub(controls.target))*180/Math.PI
  assert(angle>4&&angle<6.2)
  for(let i=1;i<=38;i++){
    pointer('pointermove',981-8*i,443-16*i)
    assert(eye.y>=12-1e-8)
    assert(Math.abs(eye.distanceTo(controls.target)-radius)<1e-6)
  }
  assert(Math.abs(eye.y-12)<1e-6)
  pointer('pointerup',677,-165)
  const rest=eye.clone()
  for(let i=0;i<200;i++)controls.update()
  assert(eye.distanceTo(rest)<1e-6)
  assert.equal(controls.enableDamping,false)
  const shelf=new V(600,1800,0)
  controls.target.copy(shelf);eye.set(600,950,2000)
  motion.configure();controls.update()
  assert(eye.distanceTo(new V(600,950,2000))<1e-6)
  pointer('pointerdown',200,200,2)
  pointer('pointermove',600,-2200,2)
  assert(eye.y>=12-1e-8)
  pointer('pointerup',600,-2200,2)
  dispose()
})

test('cursor zoom is anchored and extreme wheel deltas have a bounded effect',()=>{
  const {camera,controls,motion,wheel,dispose}=fixture()
  const pixel=new V(.45,-.66,0)
  const x=(1+pixel.x)*width/2,y=(1-pixel.y)*height/2
  function run(delta){
    const point=pixel.clone().applyMatrix4(camera.projectionMatrixInverse).applyQuaternion(camera.quaternion).normalize()
      .multiplyScalar(6200).add(camera.position)
    const before=controls.getDistance()
    wheel(x,y,delta)
    camera.updateMatrixWorld()
    const after=point.project(camera)
    assert(Math.hypot(after.x-pixel.x,after.y-pixel.y)<1e-7)
    assert(Math.abs(1-controls.getDistance()/before)<.09)
    assert(Math.abs(controls.zoomSpeed-.76)<1e-8)
  }
  for(const delta of [-60,-60,120,-10000,10000])run(delta)
  // Change orientation without a render in between.
  controls.rotateLeft(.43)
  run(-60)
  camera.position.set(0,20,2500)
  controls.target.set(0,20,0)
  motion.configure();controls.update();camera.updateMatrixWorld()
  run(-120)
  assert(Math.abs(camera.position.y-12)<1e-6)
  dispose()
})

test('exact orthographic axes and cursor position survive camera switches',()=>{
  const {motion,camera,controls,wheel,dispose}=fixture()
  const ortho=new T.OrthographicCamera(-width/2,width/2,height/2,-height/2,.1,180000)
  controls.object=ortho
  for(const axis of [[0,0,1],[1,0,0],[0,0,-1],[-1,0,0],[0,1,.00001]]){
    const dir=new V(...axis).normalize()
    ortho.position.copy(controls.target).addScaledVector(dir,8500)
    motion.configure();controls.update();ortho.updateMatrixWorld()
    assert(ortho.getWorldDirection(new V()).angleTo(dir.negate())<1e-6)
  }
  const cursor=new V(.6,-.4,0)
  const before=cursor.clone().unproject(ortho)
  wheel(.8*width,.7*height,-120)
  ortho.updateMatrixWorld()
  assert(ortho.zoom>1)
  assert(before.project(ortho).distanceTo(cursor)<1e-6)
  controls.object=camera
  camera.position.y=-7200
  motion.configure();controls.update()
  assert(camera.position.y>=12-1e-8)
  dispose()
})

test('wall crossings are held through jitter and a quiet pointer settles the final mask',async()=>{
  let draws=0
  const {motion,camera,controls,dispose}=fixture(()=>draws++)
  const room=new T.Group(),wallEdges=edges(rectangle(4400,3300))
  for(const e of wallEdges){const g=new T.Group();g.userData.wall=e.i;room.add(g)}
  const shadowMap={}
  const view={motion,camera,controls,room,wallEdges,renderer:{shadowMap},wallMode:'auto'}
  camera.position.set(2000,4000,4200)
  refreshWalls(view,0)
  const wall=room.children[2]
  assert(!wall.visible)
  shadowMap.needsUpdate=false
  for(const [t,z] of [[100,3250],[116,3320],[133,3200],[150,3340],[167,3280]]){
    camera.position.z=z
    motion.lastMotion=t
    refreshWalls(view,t)
    assert(!wall.visible)
    assert(!shadowMap.needsUpdate)
  }
  await new Promise(resolve=>setTimeout(resolve,130))
  assert.equal(draws,1)
  refreshWalls(view,300)
  assert(wall.visible&&shadowMap.needsUpdate)
  camera.position.z=3900
  motion.lastMotion=510
  refreshWalls(view,510)
  assert(wall.visible)
  refreshWalls(view,562)
  assert(!wall.visible)
  view.wallMode='all'
  refreshWalls(view,563)
  assert(room.children.every(m=>m.visible))
  view.wallMode='none'
  refreshWalls(view,564)
  assert(room.children.every(m=>!m.visible))
  dispose()
})
