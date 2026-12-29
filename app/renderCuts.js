import * as T from 'three'
import {rectangle} from './project.js'
import {cutContour,cutDepth} from './renderShape.js'

// A wall for each boundary and a single triangulation per exposed surface.
// Stacking partial solid extrusions would leave duplicate coplanar faces at
// blind depths, which flicker and also make exported volume incorrect.
export function perforated(b){
  const front=!!b.holesXZ?.length
  const height=front?b.d:b.h
  const outer=(front?rectangle(b.w,b.h):b.plan||rectangle(b.w,b.d)).map(p=>new T.Vector2(...p))
  if(T.ShapeUtils.isClockWise(outer))outer.reverse()
  const holes=(front?b.holesXZ:b.holes).map(c=>{
    const ring=cutContour(c).map(p=>new T.Vector2(...p))
    return {ring,depth:cutDepth(c,height)}
  })
  const vertices=[]
  function cap(boundary,rings,z,positive){
    const faces=T.ShapeUtils.triangulateShape(boundary,rings)
    const points=boundary.concat(...rings)
    for(const [a,b,c] of faces){
      const p=points[a],u=points[positive?b:c],v=points[positive?c:b]
      vertices.push(p.x,p.y,z,u.x,u.y,z,v.x,v.y,z)
    }
  }
  function sides(ring,lo,hi){
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length]
      vertices.push(a.x,a.y,lo,b.x,b.y,lo,b.x,b.y,hi,
                    a.x,a.y,lo,b.x,b.y,hi,a.x,a.y,hi)
    }
  }
  const through=holes.filter(c=>c.depth===height)
  cap(outer,holes.map(c=>c.ring),front?height:0,front)
  cap(outer,through.map(c=>c.ring),front?0:height,!front)
  sides(outer,0,height)
  for(const {ring,depth} of holes){
    sides(ring,front?height-depth:0,front?height:depth)
    if(depth<height)cap(ring,[],front?height-depth:depth,front)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  if(!front)g.rotateX(Math.PI/2).translate(0,height,0)
  g.computeVertexNormals()
  return g
}

// Local signed normal to the six material slots of Three's BoxGeometry.
export function sideIndex(x,y,z){
  const ax=Math.abs(x),ay=Math.abs(y),az=Math.abs(z)
  if(ax>=ay&&ax>=az)return x>=0?0:1
  if(ay>=az)return y>=0?2:3
  return z>=0?4:5
}

export function prismGroups(g){
  g.clearGroups()
  const n=g.attributes.normal
  let last
  for(let i=0;i<n.count;i+=3){
    const side=sideIndex(n.getX(i),n.getY(i),n.getZ(i))
    if(last?.materialIndex===side)last.count+=3
    else{g.addGroup(i,3,side);last=g.groups.at(-1)}
  }
  return g
}
