import {eps,rad} from './project.js'
import {dot,sub,norm,edges,inside,outline,world,highest,bounds,attach} from './geometry.js'
import {connectionIndex} from './assembly.js'

// The camera and ray use Three's Y-up frame. Object deltas are in the
// project's XY floor plane, with an optional vertical Z component.
const xyz=({x,y,z})=>({x,y,z})
export function beginPointerDrag(point,ray,forward,mmPerPixel){
  const axis=xyz(forward)
  const d=ray.direction
  // Perspective pixel scale depends on axial depth, not radial distance.
  const scale=mmPerPixel*(axis.x*d.x+axis.y*d.y+axis.z*d.z)
  return {point:xyz(point),axis,vertical:Math.abs(axis.y)<.19,
    mmPerPixel:Number.isFinite(scale)&&scale>0?scale:6}
}

export function pointerDelta(anchor,ray){
  const {axis:n,point:p,vertical}=anchor
  const {origin:o,direction:d}=ray
  const den=n.x*d.x+n.y*d.y+n.z*d.z
  if(den<1e-6)return null
  // Start on a plane facing the camera through the point that was picked.
  // This plane stays reachable when a pointer crosses the horizon.
  const t=(n.x*(p.x-o.x)+n.y*(p.y-o.y)+n.z*(p.z-o.z))/den
  const x=o.x+t*d.x-p.x,y=o.y+t*d.y-p.y,z=o.z+t*d.z-p.z
  if(![x,y,z].every(Number.isFinite))return null
  if(vertical)return [x,z,y]
  // Move along the new ray to the original height. Blend into a bounded
  // projection at grazing angles instead of dividing by zero, reversing
  // direction, or retaining a last valid hit tens of metres away.
  const sign=Math.sign(n.y),s=sign*d.y
  const slope=s>=.36?s:s<=.20?.28:.28+(s-.20)**2/.32
  const k=y*sign/slope
  return [x-k*d.x,z-k*d.z]
}

const project=(poly,n)=>{
  let min=Infinity,max=-Infinity
  for(const p of poly){
    const t=dot(p,n)
    min=Math.min(t,min);max=Math.max(t,max)
  }
  return [min,max]
}

function footprints(o){
  if(o.type!=='corner')return [outline(o)]
  const {arm:a,w,d}=o
  return [[[0,0],[w,0],[w,a],[0,a]],[[0,a],[a,a],[a,d],[0,d]]].map(poly=>poly.map(p=>world(o,p)))
}

// Work in translation space. Convex rooms have a single supporting plane
// per wall, irrespective of how many objects are in the selection. For a
// recess, use the three separating axes of each finite wall and rectangle.
// This also catches a long edge spanning a notch with every corner inside.
function boundary(points,walls,items){
  const shapes=items.flatMap(footprints)
  const convex=walls.every((e,i)=>dot(e.n,walls[(i+1)%walls.length].u)>=-1e-10)
  const blocks=[]
  if(convex){
    const vertices=shapes.flat()
    for(const e of walls){
      const offset=dot(e.n,e.a)-project(vertices,e.n)[0]
      if(offset>eps)return null
      blocks.push([{axis:e.n,lo:-Infinity,hi:offset}])
    }
  }else{
    for(const poly of shapes){
      if(!poly.every(p=>inside(p,points)))return null
      const [x,y]=edges(poly)
      for(const e of walls){
        const spans=[x.u,y.u,e.n].map(axis=>{
          const [a,b]=project(poly,axis)
          const [l,h]=project([e.a,e.b],axis)
          return {axis,lo:l-b,hi:h-a}
        })
        if(spans.every(s=>s.lo< -eps&&s.hi>eps))return null
        blocks.push(spans)
      }
    }
  }
  return blocks
}

// Find the first positive-length intersection of this movement segment
// with any forbidden region. Contact alone is allowed, so a flush object
// can slide along the wall or leave a corner on the very next event.
function sweep(blocks,from,to){
  let fraction=1,normal=null
  block:for(const spans of blocks){
    let enter=-Infinity,leave=Infinity,face
    for(const {axis,lo,hi} of spans){
      const a=dot(axis,from),b=dot(axis,to),v=b-a
      if(Math.max(a,b)<=lo+eps||Math.min(a,b)>=hi-eps)continue block
      if(Math.abs(v)<1e-10)continue
      const near=((v>0?lo:hi)-a)/v
      const far=((v>0?hi:lo)-a)/v
      if(near>enter){enter=near;face=axis}
      leave=Math.min(leave,far)
      if(enter>=leave-1e-10||enter>=fraction||leave<=0)continue block
    }
    if(face&&enter<1&&leave>0){fraction=Math.max(0,enter);normal=face}
  }
  return {fraction,normal}
}

function constrain(blocks,from,to){
  for(let k=0;k<4;k++){
    const {fraction,normal}=sweep(blocks,from,to)
    if(!normal)return to
    const [u,v]=normal,delta=sub(to,from)
    const release=(1-fraction)*dot(delta,normal)
    from=[from[0]+delta[0]*fraction,from[1]+delta[1]*fraction]
    to=[to[0]-release*u,to[1]-release*v]
  }
  return from
}

function magnetTargets(p,first,walls,excluded){
  const a=rad(first.angle),u=[Math.cos(a),Math.sin(a)],v=norm(u)
  const local=pt=>{const d=sub(pt,[first.x,first.y]);return [dot(d,u),dot(d,v)]}
  const targets=[[],[]]
  function add(i,low,high,values){
    for(const offset of values)targets[i].push({offset,low,high})
  }
  const {w,d}=first
  for(const b of p.objects){
    if(excluded.has(b.id)||b.hidden)continue
    if(first.z>b.z+highest(b)+eps||b.z>first.z+highest(first)+eps)continue
    if(Math.abs(Math.sin(2*rad(b.angle-first.angle)))>1e-6)continue
    const box=bounds(outline(b).map(local))
    add(0,box.t-d,box.b,[box.r,box.l-w,box.l,box.r-w,box.cx-w/2])
    add(1,box.l-w,box.r,[box.b,box.t-d,box.t,box.b-d,box.cy-d/2])
  }
  for(const wall of walls){
    const [x,y]=local(wall.a),[r,b]=local(wall.b)
    if(Math.abs(x-r)<eps)add(0,Math.min(y,b)-d,Math.max(y,b),[x-(dot(wall.n,u)<0?w:0)])
    if(Math.abs(y-b)<eps)add(1,Math.min(x,r)-w,Math.max(x,r),[y-(dot(wall.n,v)<0?d:0)])
  }
  return {axes:[u,v],targets,held:[null,null]}
}

function magneticShift(magnet,raw,grid,mm){
  const reach=Math.min(18,mm*1.25),release=reach*2.15
  const shift=grid.slice()
  let snapped=false
  for(let i=0;i<2;i++){
    const axis=magnet.axes[i],along=dot(raw,axis),across=dot(raw,magnet.axes[1-i])
    if(Math.abs(along)<1e-7)continue
    let best=release,winner=null
    for(const target of magnet.targets[i]){
      if(across<target.low-release||across>target.high+release)continue
      const dist=Math.abs(target.offset-along)
      // Prefer a previous alignment to a nearly coincident second edge.
      const score=dist-(target===magnet.held[i]?reach*.35:0)
      if(dist<release&&score<best){
        best=score
        winner=target
      }
    }
    magnet.held[i]=winner
    if(!winner)continue
    const dist=Math.abs(winner.offset-along)
    const weight=Math.min(1,(release-dist)/(release-reach))
    const adjust=(winner.offset-dot(shift,axis))*weight
    shift[0]+=axis[0]*adjust;shift[1]+=axis[1]*adjust
    if(weight>=1)snapped=true
  }
  return {shift,snapped}
}

function prepare(p,items,vertical){
  const ids=new Set(items.map(o=>o.id))
  // Only fully translating dependants constrain the group. A left-edge,
  // height-only or other partial link is resolved separately by the preview.
  const {children,lookup}=connectionIndex(p.objects)
  const rigidIds=new Set(ids),excluded=new Set(ids)
  for(const id of excluded){
    for(const child of children.get(id)||[]){
      if(excluded.has(child.id))continue
      const bases=child.support?.ids
      if(bases&&!bases.every(k=>excluded.has(k)))continue
      excluded.add(child.id)
      const follows=bases?bases.every(k=>rigidIds.has(k)):
        rigidIds.has(id)&&['after','before','above','dock'].includes(child.link?.mode)
      if(follows)rigidIds.add(child.id)
    }
  }
  const rigid=Array.from(rigidIds,id=>lookup.get(id))
  const {points}=p.room,walls=edges(points)
  const blocks=boundary(points,walls,rigid)
  const magnet=items.length===1&&!vertical?magnetTargets(p,items[0],walls,excluded):null
  return {ids,walls,blocks,magnet,last:[0,0],goal:[0,0],rigid}
}

function gridStep(mm){
  for(const step of [10,5,2,1,.5,.2,.1,.05,.02,.01])if(step<=mm*1.15)return step
  return .001
}

// items must be shallow working copies of the original selection each frame.
// The anchor belongs to one gesture only. Delta is absolute from pointerdown.
export function dragMotion(p,items,delta,anchor,enabled){
  const first=items[0],vertical=delta.length>2
  const state=anchor.motion??=prepare(p,items,vertical)
  const {ids,magnet,blocks,walls}=state
  const mm=anchor.mmPerPixel||6,step=enabled?gridStep(mm):.001
  let shift=delta.map((d,i)=>{
    const origin=first[['x','y','z'][i]]
    return Math.abs(d)<1e-7?0:Math.round((origin+d)/step)*step-origin
  })
  let limited=false,snapped=false
  if(enabled){
    if(magnet)({shift,snapped}=magneticShift(magnet,delta,shift,mm))
    if(blocks){
      if(!state.last){
        // Releasing Shift outside the room must never teleport the object.
        const returned=state.rigid.every(o=>outline({...o,x:o.x+shift[0],y:o.y+shift[1]}).every(pt=>inside(pt,p.room.points)))
        if(returned&&!blocks.some(spans=>spans.every(s=>dot(s.axis,shift)>s.lo+eps&&dot(s.axis,shift)<s.hi-eps)))state.last=state.goal=shift.slice(0,2)
      }
      if(state.last){
        const goal=shift.slice(0,2)
        const [dx,dy]=sub(goal,state.goal)
        const travel=Math.hypot(dx,dy)
        let next=travel>0?constrain(blocks,state.last,goal):state.last
        // Previously blocked travel is not a new mouse movement. In particular
        // rounding a recess or receiving pointerup at the same point must not
        // release the entire accumulated displacement in one frame.
        if(Math.hypot(...sub(next,state.last))>travel+eps){
          next=constrain(blocks,state.last,[state.last[0]+dx,state.last[1]+dy])
        }
        limited=Math.hypot(next[0]-goal[0],next[1]-goal[1])>eps
        state.goal=goal;state.last=next
        shift[0]=next[0];shift[1]=next[1]
      }
    }
  }else{
    state.last=null
    if(magnet)magnet.held.fill(null)
  }
  for(const o of items){
    if(!ids.has(o.link?.id))delete o.link
    delete o.wall
    o.x+=shift[0];o.y+=shift[1];o.z+=shift[2]||0
  }
  // Retain a true wall attachment only on an already parallel back edge.
  // A near-parallel object must not rotate suddenly during translation.
  if(enabled&&magnet)for(const edge of walls){
    if(Math.abs(Math.cos(rad(edge.angle-first.angle))-1)>1e-12||edge.len<first.w)continue
    const rel=sub([first.x,first.y],edge.a),offset=dot(edge.u,rel)
    if(Math.abs(dot(edge.n,rel))<1e-7&&offset>=-eps&&offset+first.w<=edge.len+eps){
      attach(first,edge,offset)
      break
    }
  }
  return {limited,snapped}
}
