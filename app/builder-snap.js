// Work in the same XY or XZ projection as the visible drawing, including
// opening leaves, repeated parts, drawer faces and rotated custom profiles.
import {rectangle,round,clamp} from './project.js'
import {partPoint,localOutline} from './spatial.js'
import {bounds} from './geometry.js'

const fixed={x:0,y:0,w:0,angle:0}
function projection(part,side){
  if(!side)return localOutline(part).map(([x,y])=>partPoint(fixed,part,x,y))
  if(part.profile){
    const face=y=>part.profile.map(([x,z])=>[partPoint(fixed,part,x,y)[0],z+part.z])
    // Close each projected face independently. Joining unrelated first
    // and last vertices of the two faces creates a phantom snap diagonal.
    if(part.hinge){
      const front=face(part.d),back=face(0)
      return [...front,front[0],...back,back[0]]
    }
    return face(part.d)
  }
  const {l,r}=bounds(localOutline(part).map(([x,y])=>partPoint(fixed,part,x,y)))
  return [[l,part.z],[r,part.z],[r,part.z+part.h],[l,part.z+part.h]]
}

function marks(){return {byAxis:[new Map(),new Map()],slopes:[]}}
function addShape(to,points,name){
  const {l,r,t,b,cx,cy}=bounds(points)
  const add=(axis,value,kind)=>{
    if(!to.byAxis[axis].has(value))to.byAxis[axis].set(value,{value,name,kind})
  }
  for(const [i,[low,mid,high]] of [[l,cx,r],[t,cy,b]].entries()){
    add(i,low,'plocha')
    add(i,high,'plocha')
    add(i,mid,'střed')
  }
  points.forEach(([x,y],j)=>{
    add(0,x,'roh')
    add(1,y,'roh')
    const [u,v]=points[(j+1)%points.length]
    if(Math.abs(x-u)>.001&&Math.abs(y-v)>.001)to.slopes.push({x,y,dx:u-x,dy:v-y,name})
  })
}

function index(targets,moving){
  return {
    targets:targets.byAxis.map(map=>[...map.values()].sort((a,b)=>a.value-b.value)),
    sources:moving?moving.byAxis.map(map=>[...map.keys()]):[[0],[0]],
    slopes:targets.slopes,
    held:[null,null]
  }
}

export function partTargets(o,pieces,item,side,inside){
  const targets=marks(),moving=item?marks():null
  addShape(targets,rectangle(o.w,side?o.h:o.d),'Výrobek')
  const doors=inside?new Set(o.nodes.filter(n=>n.kind==='door').map(n=>n.id)):null
  for(const b of pieces){
    if(item&&b.nodeId===item.id){
      if(b.instance===item.i)addShape(moving,projection(b,side),b.name)
    }else if(!doors?.has(b.nodeId))addShape(targets,projection(b,side),b.name)
  }
  return index(targets,moving)
}

export function detailTargets(item,part,side,skipCut=-1,points=[]){
  const targets=marks()
  addShape(targets,rectangle(item.w,side?item.h:item.d),'Dílec')
  const cuts=part.holes||part.holesXZ||[]
  let moving
  for(const [i,c] of cuts.entries()){
    if(i===skipCut)moving=marks()
    const vertices=rectangle(c.w,c.d).map(([x,y])=>[x+c.x,y+c.y])
    addShape(i===skipCut?moving:targets,vertices,'V'+(i+1))
  }
  for(const [i,p] of points.entries())for(let j=0;j<2;j++){
    if(!targets.byAxis[j].has(p[j]))targets.byAxis[j].set(p[j],{value:p[j],name:'Bod '+(i+1),kind:'vrchol'})
  }
  return index(targets,moving)
}

// Binary search avoids scanning every face at pointer frequency in a large
// repeated product. A held edge gets a small preference to suppress jitter.
export function snapHandles(cache,delta,limit){
  const guide=[],labels=[]
  const values=delta.map((d,i)=>{
    const targets=cache.targets[i]
    let best=limit,winner
    for(const source of cache.sources[i]){
      const raw=source+d
      let l=0,r=targets.length
      while(l<r){
        const m=(l+r)>>1
        if(targets[m].value<raw)l=m+1
        else r=m
      }
      for(const j of [l-1,l]){
        const target=targets[j]
        if(!target)continue
        const score=Math.abs(target.value-raw)-(cache.held[i]===target?limit*.35:0)
        if(score<best){best=score;winner={target,source}}
      }
    }
    cache.held[i]=winner?.target
    if(!winner)return round(d)
    const {target,source}=winner
    guide[i]=target.value
    labels[i]=target.name+' · '+target.kind
    return target.value-source
  })
  return {values,guide,labels}
}

export function snapPoint(cache,xy,limit,max){
  const result=snapHandles(cache,xy,limit)
  if(limit&&!result.labels.filter(Boolean).length){
    let best=limit
    for(const {x,y,dx,dy,name} of cache.slopes){
      const k=clamp(((xy[0]-x)*dx+(xy[1]-y)*dy)/(dx*dx+dy*dy),0,1)
      const point=[x+dx*k,y+dy*k]
      const dist=Math.hypot(point[0]-xy[0],point[1]-xy[1])
      if(dist<best){
        best=dist
        result.values=point
        result.guide=point
        result.labels=[name+' · hrana']
      }
    }
  }
  result.values=result.values.map((n,i)=>clamp(round(n),0,max[i]))
  return result
}
