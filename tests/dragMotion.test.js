import test from 'node:test'
import assert from 'node:assert/strict'
import {project,copy} from '../app/project.js'
import {inside,outline,edges,validateRoom} from '../app/geometry.js'
import {beginPointerDrag,pointerDelta,dragMotion} from '../app/dragMotion.js'
import {previewLinks} from '../app/assembly.js'
import {create,linkedCounter,validate} from '../app/furniture.js'

const near=(a,b,tol=.001)=>assert(Math.abs(a-b)<tol,`${a} vs ${b}`)
const vector=(x,y,z)=>({x,y,z})
function unit(x,y,z){
  const n=Math.hypot(x,y,z)
  return vector(x/n,y/n,z/n)
}
const eye=vector(0,2000,3000)
const center=vector(0,500,0)
const forward=unit(0,-1500,-3000)
const ray=(direction=forward)=>({origin:{...eye},direction})
const body=(id,x=500,y=500,extra={})=>({id,x,y,z:0,w:600,d:600,h:850,angle:0,...extra})
const room=(...objects)=>({...project(4400,3300),objects})
function gesture(p,selection=[p.objects[0]],scale=8){
  const a={mmPerPixel:scale}
  return (delta,active=true)=>{
    const items=selection.map(o=>({...o}))
    const status=dragMotion(p,items,delta,a,active)
    return {...status,items,first:items[0]}
  }
}
function contains(p,o){
  for(const e of edges(outline(o))){
    for(let i=0;i<=10;i++)assert(inside([e.a[0]+e.u[0]*i*e.len/10,e.a[1]+e.u[1]*i*e.len/10],p.room.points),JSON.stringify(o))
  }
}

test('perspective anchor follows a picked point on the same height without retaining a mutable ray',()=>{
  const r=ray(),point={...center}
  const a=beginPointerDrag(point,r,{...forward},3.5)
  point.x=-500
  r.direction=unit(500,-1500,-2700)
  const d=pointerDelta(a,r)
  near(d[0],500)
  near(d[1],300)
  for(const v of pointerDelta(a,ray()))near(v,0)
  near(a.mmPerPixel,3.5)
})
test('top, left, front and rear orthographic moves preserve the screen plane including elevation',()=>{
  for(const axis of [unit(0,-1,0),unit(1,0,0),unit(0,0,-1),unit(0,0,1)]){
    const origin=vector(-5000*axis.x,-5000*axis.y,-5000*axis.z)
    const r={origin,direction:axis}
    const a=beginPointerDrag(vector(0,0,0),r,axis,.5)
    origin.x+=axis.x?0:250
    origin.z+=axis.z?0:35
    origin.y+=axis.y?0:300
    const d=pointerDelta(a,r)
    near(d[0],axis.x?0:250)
    near(d[1],axis.z?0:35)
    if(!axis.y)near(d[2],300)
    else assert.equal(d.length,2)
  }
})
test('shallow views stay finite and continuous at the horizon, even with repeated pointer updates',()=>{
  const direction=unit(0,-.2,-1)
  const a=beginPointerDrag(vector(0,1400,0),ray(direction),direction,3)
  let prev
  for(let i=-500;i<=180;i++){
    const d=pointerDelta(a,ray(unit(.1,i/1000,-1)))
    assert(d.every(Number.isFinite))
    assert(Math.hypot(...d)<5500)
    if(prev)assert(Math.hypot(...d.map((x,j)=>x-prev[j]))<30)
    prev=d
  }
  assert.equal(pointerDelta(a,ray(unit(1,0,0))),null)
})

test('the initial and repeated drags stay inside walls, slide and release without cumulative drift',()=>{
  const p=room(body('oven',3200,0)),move=gesture(p)
  assert.deepEqual(move([260,1860]).first,body('oven',3460,1860))
  const stop=move([750,3610])
  assert(stop.limited)
  near(stop.first.x,3800)
  near(stop.first.y,2700)
  const repeat=move([750,3610])
  assert.deepEqual(repeat,stop)
  const slide=move([940,650])
  near(slide.first.x,3800);near(slide.first.y,650)
  const back=move([-950,-300])
  near(back.first.x,2250)
  near(back.first.y,0)
  assert.equal(back.first.wall.i,0)
  assert.deepEqual(p.objects[0],body('oven',3200,0))
  const again=gesture(room(back.first))
  const released=again([40,220]).first
  near(released.x,2290);near(released.y,220)
  assert.equal(released.wall,undefined)
})

test('free movement never clamps, release outside does not jump, an outside start can recover',()=>{
  const p=room(body('fridge',3800,0)),move=gesture(p)
  const normal=move([-1150,-500])
  assert(normal.limited)
  near(normal.first.y,0)
  const free=move([-1150.023,-500.3],false)
  near(free.first.x,2649.977)
  near(free.first.y,-500.3)
  assert(!free.limited)
  near(move([-1150,-500]).first.y,-500)
  near(move([-1150,600]).first.y,600)
  assert(move([-1150,-500]).limited)
  const recover=gesture(room(free.first))
  near(recover([0,-300]).first.y,-800)
  near(recover([0,1050]).first.y,550)
})
test('groups move rigidly with a common floor boundary and an independent vertical translation',()=>{
  const p=room(body('a',120,350),body('b',2700,1550,{angle:90,link:{id:'a',mode:'left'}}))
  const move=gesture(p,p.objects)
  const v=move([5500,0,370])
  assert(v.limited)
  near(v.items[1].x,4400)
  near(v.items[1].x-v.first.x,2580)
  for(const o of v.items){contains(p,o);near(o.z,370)}
  assert.equal(v.items[1].link.id,'a')
  const single=gesture(p,[p.objects[1]])([0,700,400])
  assert.equal(single.first.link,undefined)
})
test('linked row preview excludes its own children from snapping and includes a shared counter in limits',()=>{
  const a=create('base',{x:300,y:150}),b=create('base',{link:{id:a.id,mode:'after',gap:0},x:900,y:150})
  const top=linkedCounter([a,b])
  const p=room(a,b,top)
  validate(p)
  const saved=copy(p)
  const result=gesture(p)([5900,6100])
  assert(result.limited)
  const next=previewLinks(p.objects,result.items)
  assert.equal(next.length,3)
  for(const o of next)contains(p,o)
  near(next[2].x+next[2].w,4400)
  near(next[2].y+next[2].d,3300)
  assert.deepEqual(saved,p)
})

test('a concave room stops tunnelling through the notch, yet permits a path around it',()=>{
  const p=room(body('a',120,100))
  p.room.points=[[0,0],[1500,0],[1500,1800],[2000,1800],[2000,0],[4400,0],[4400,3300],[0,3300]]
  validateRoom(p.room)
  const move=gesture(p)
  const across=move([2900,0])
  assert(across.limited)
  near(across.first.x,900)
  near(move([2900,1700]).first.x,900)
  const repeat=move([2900,1700])
  near(repeat.first.x,900)
  near(move([2910,1700]).first.x,910)
  move([780,1700])
  const under=move([2900,1700])
  near(under.first.x,3020)
  const returnUp=move([2900,-400])
  near(returnUp.first.x,3020);near(returnUp.first.y,0)
  contains(p,returnUp.first)
  p.objects=[body('wide',900,2100,{w:1700})]
  const wide=gesture(p)([0,-1700])
  assert(wide.limited)
  near(wide.first.y,1800)
  contains(p,wide.first)
})
test('rotated and mirrored footprints stay in a slanted room at high speed',()=>{
  const p=room(body('corner',800,1600,{angle:-26,w:1150,d:800,type:'corner',arm:360,mirror:true}))
  p.room.points=[[0,0],[1800,0],[4250,1200],[3800,3180],[1100,2900],[0,2400]]
  validateRoom(p.room)
  const move=gesture(p)
  for(let i=0;i<80;i++){
    const {first}=move([4500*Math.cos(i*.8),5000*Math.sin(i*.7)])
    contains(p,first)
    assert.equal(first.angle,-26)
  }
})
test('edge snap is zoom-aware, skips unrelated heights and never forcibly rotates a panel',()=>{
  const p=room(body('one',700,700),body('other',1550,700))
  const broad=gesture(p,undefined,9),fine=gesture(p,undefined,.1)
  const matched=broad([241,70])
  assert(matched.snapped)
  near(matched.first.x,950)
  near(fine([241,70]).first.x,941)
  near(fine([249.91,70]).first.x,950)
  p.objects[1].z=1820
  near(gesture(p,undefined,9)([241,70]).first.x,940)
  const o=body('angled',1100,900,{angle:7})
  const stop=gesture(room(o))([0,-890])
  assert.equal(stop.first.angle,7)
  assert(!stop.first.wall)
})
test('fine zoom preserves sub-mm motion without quantizing to the original ten-mm grid',()=>{
  const p=room(body('a',200,300)),move=gesture(p,undefined,.03)
  const steps=Array.from({length:80},(_,i)=>move([.03*i,.02*i]).first)
  for(let j=1;j<steps.length;j++){
    assert(steps[j].x>=steps[j-1].x)
    near(steps[j].x,200+j*.03,.011)
  }
})
