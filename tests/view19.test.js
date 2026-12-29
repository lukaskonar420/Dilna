import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {bindView19,cubeFaces,navigationKey,pairedProjection} from '../app/view19.js'
import {CameraMotion,refreshWalls} from '../app/cameraMotion.js'
import {project} from '../app/project.js'

registerHooks({resolve(name,context,next){
  if(name==='three')return {url:new URL('../app/three/build/three.module.js',import.meta.url).href,shortCircuit:true}
  if(name.startsWith('three/addons/'))return {url:new URL('../app/three/examples/jsm/'+name.slice(13),import.meta.url).href,shortCircuit:true}
  return next(name,context)
}})
const T=await import('three')
const {OrbitControls}=await import('../app/three/examples/jsm/controls/OrbitControls.js')
const {Viewport}=await import('../app/viewport.js')

function fixture(){
  const el=Object.assign(new EventTarget(),{style:{},ownerDocument:new EventTarget(),clientWidth:1024,clientHeight:768})
  const perspective=new T.PerspectiveCamera(36,4/3,1,180000)
  const ortho=new T.OrthographicCamera(-512,512,384,-384,.1,180000)
  const controls=new OrbitControls(perspective,el)
  const motion=new CameraMotion(controls,()=>{})
  const view=Object.assign(Object.create(Viewport.prototype),{el,perspective,ortho,camera:perspective,controls,motion,
    transform:{},ui:{camera(){}},p:project(),height:el.clientHeight,resize(){},draw(){}})
  function show(mode,state){
    view.view(mode,state)
    view.camera.updateMatrixWorld()
    return cubeFaces(view.camera.matrixWorld.elements)
  }
  return {view,show}
}

test('the six camera directions, oblique rotations and selected face agree with the Three camera',()=>{
  const {view,show}=fixture()
  for(const name of ['front','back','left','right','top','bottom']){
    const faces=show(name)
    assert.equal(faces.length,1)
    assert.equal(faces[0].name,name)
    assert(faces[0].active&&faces[0].caption)
  }
  for(const name of ['iso','home']){
    const faces=show(name)
    assert.deepEqual(faces.map(f=>f.name),['front','right','top'])
    assert(faces.every(f=>!f.active))
  }
  const {controls,camera}=view
  for(let i=0;i<240;i++){
    controls.rotateLeft(.042)
    controls.rotateUp(Math.sin(i*.14)*.07)
    camera.updateMatrixWorld()
    const faces=cubeFaces(camera.matrixWorld.elements)
    assert(faces.length>=1&&faces.length<=3)
    for(const f of faces){
      assert(!f.d.includes('NaN'))
      assert(f.d.match(/-?[\d.]+/g).map(Number).every(x=>x>=0&&x<=90))
    }
  }
})

test('P changes projection without changing scale at the pivot or modifying a saved view',()=>{
  const {view,show}=fixture()
  show('home')
  const anchor=view.controls.target.clone()
  const ref=anchor.clone().add(new T.Vector3(300,0,0).applyQuaternion(view.camera.quaternion))
  const original=ref.clone().project(view.camera)
  const state=view.cameraState(),saved=structuredClone(state)
  const next=pairedProjection(state,view.height)
  show('restore',next)
  const flat=ref.clone().project(view.camera)
  assert(Math.hypot(flat.x-original.x,flat.y-original.y)<1e-8)
  const restored=pairedProjection(view.cameraState(),view.height)
  show('restore',restored)
  assert(view.camera.position.distanceTo(new T.Vector3(...saved.eye))<1e-7)
  assert.deepEqual(state,saved)
  show('bottom')
  show('restore',pairedProjection(view.cameraState(),view.height))
  assert(view.camera.position.y>=11.999)
  assert(Number.isFinite(view.controls.getDistance()))
})

test('only the automatic and open underside views remove the floor, then restore it',()=>{
  const {view,show}=fixture()
  const floor=new T.Group()
  floor.userData.floor=true
  view.room=new T.Group()
  view.room.add(floor)
  view.renderer={shadowMap:{}}
  for(const [mode,wallMode,want] of [['bottom','auto',false],['bottom','all',true],
    ['bottom','off',false],['top','auto',true],['front','auto',true]]){
    show(mode)
    view.wallMode=wallMode
    refreshWalls(view)
    assert.equal(floor.visible,want)
  }
})

test('camera shortcuts preserve existing edit keys, system chords and composition',()=>{
  for(const key of ['1','2','3','4','f','ArrowRight','Escape','Tab','Enter'])assert.equal(navigationKey({key}),undefined)
  for(const flag of ['ctrlKey','metaKey','isComposing','defaultPrevented'])assert.equal(navigationKey({key:'p',[flag]:true}),undefined)
  assert.equal(navigationKey({key:'P'}),'projection')
  assert.equal(navigationKey({key:'Home'}),'camera:home')
  assert.equal(navigationKey({key:'End'}),'camera:iso')
  assert.deepEqual(navigationKey({key:'ArrowDown',altKey:true,shiftKey:true}),['rotateUp',-5*Math.PI/180])
  assert.deepEqual(navigationKey({key:'ArrowLeft',altKey:true}),['rotateLeft',15*Math.PI/180])
})

test('cube drag releases, changes the live camera and suppresses a trailing face click',()=>{
  const {view,show}=fixture()
  show('home')
  globalThis.window=new EventTarget()
  globalThis.document={querySelector:()=>null}
  const svg=Object.assign(new EventTarget(),{children:[],classList:{add(){},remove(){}},
    setPointerCapture(){},hasPointerCapture:()=>true,releasePointerCapture(){}})
  const host={firstElementChild:svg,lastElementChild:{firstElementChild:{},dataset:{},setAttribute(){}}}
  const command=async()=>{}
  const nav=bindView19(view,host,command)
  const origin=view.camera.position.clone()
  const move=(type,x)=>svg.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{
    pointerId:23,clientX:x,clientY:100,button:0}))
  move('pointerdown',60)
  move('pointermove',80)
  assert(view.motion.interacting)
  assert(view.camera.position.distanceTo(origin)>100)
  move('pointerup',80)
  assert(!view.motion.interacting)
  assert.equal(move('click',80),false)
  move('pointerdown',60)
  move('pointerup',60)
  assert.equal(move('click',60),true)
  nav.toggleProjection()
  assert.equal(view.camera,view.ortho)
  const zoom=view.camera.zoom
  window.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{key:'+'}))
  assert(view.camera.zoom>zoom)
  delete globalThis.window
  delete globalThis.document
})
