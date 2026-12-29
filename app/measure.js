import * as T from 'three'
import {cutContour,cutDepth} from './renderShape.js'
import {localOutline} from './spatial.js'
import {operationPath} from './builder3d-shape.js'
import {pointOnFace,faceFrame} from './machining30-model.js'

export function edges3(b){
  if(b.mesh){
    const [w,d,h]=b.mesh.dimensions
    return (b.mesh.curves||[]).map(curve=>curve.map(([x,y,z])=>[x*b.w/w,y*b.d/d,z*b.h/h]))
  }
  const lines=[]
  function prism(poly,point){
    for(let i=0;i<poly.length;i++){
      const a=poly[i],c=poly[(i+1)%poly.length]
      for(const side of [0,1])lines.push([point(a,side),point(c,side)])
      lines.push([point(a,0),point(a,1)])
    }
  }
  if(b.axis){
    for(const side of [0,1])lines.push(Array.from({length:65},(_,i)=>{
      const u=(1+Math.cos(i*Math.PI/32))*.5,v=(1+Math.sin(i*Math.PI/32))*.5
      const pt=b.axis==='x'?[side,u,v]:b.axis==='y'?[u,side,v]:[u,v,side]
      return [b.w*pt[0],b.d*pt[1],b.h*pt[2]]
    }))
  }else if(b.profile)prism(b.profile,([x,z],side)=>[x,b.d*side,z])
  else prism(localOutline(b),([x,y],side)=>[x,y,b.h*side])
  const front=!!b.holesXZ?.length
  const thickness=front?b.d:b.h
  for(const cut of (front?b.holesXZ:b.holes)||[]){
    const depth=cutDepth(cut,thickness),ring=cutContour(cut)
    const point=([x,y],side)=>front?[x,thickness-side*depth,y]:[x,y,thickness-side*depth]
    if(cut.circle){
      // A circular rim is one edge. Chords between facets are not vertical
      // edges of the drilled hole. Keep the rounded length independent of LOD.
      for(const side of [0,1]){
        const curve=ring.map(p=>point(p,side))
        curve.push(curve[0])
        curve.circumference=Math.PI*cut.w
        lines.push(curve)
      }
    }else prism(ring,point)
  }
  for(const op of b.operations||[]){
    // Legacy holes are already represented above. Process the resolved path,
    // including reflected and repeated hardware coordinates, only once.
    if(op.legacy)continue
    const ring=operationPath(op)
    const point=([u,v],side)=>pointOnFace(b,op.face,u,v,side*op.depth)
    if(op.kind==='drill'){
      for(const side of [0,1]){
        const curve=ring.map(p=>point(p,side))
        curve.push(curve[0])
        curve.circumference=Math.PI*op.diameter
        lines.push(curve)
      }
    }else if(op.kind==='round'||op.kind==='chamfer'){
      const {u}=faceFrame(b,op.face)
      const inset=op.edge[1]==='+'?-op.width:op.width
      const index=op.edge[0]===u?0:1
      const rail=ring.map(p=>{
        const q=p.slice()
        q[index]+=inset
        return point(q,0)
      })
      const end=ring.map(p=>point(p,1))
      lines.push(rail,end)
      for(let i=0;i<2;i++){
        if(op.kind==='chamfer'){lines.push([rail[i],end[i]]);continue}
        const arc=Array.from({length:13},(_,j)=>{
          const angle=Math.PI*j/24,q=ring[i].slice()
          q[index]+=inset*(1-Math.sin(angle))
          return point(q,1-Math.cos(angle))
        })
        arc.arcLength=Math.PI*op.width/2
        lines.push(arc)
      }
    }else prism(ring,point)
  }
  return lines
}
const measurements=new WeakMap()
export function nearest(hit,vertex=false){
  const pt=hit.point,object=hit.object,b=object.geometry.measureShape
  let lines=b&&measurements.get(b)
  if(!lines){
    lines=b?edges3(b):[]
    if(b?.operations?.length)measurements.set(b,lines)
  }
  const map=([x,y,z])=>new T.Vector3(x,z,y).applyMatrix4(object.matrixWorld)
  let distance=Infinity,chosen
  const test=(point,points,id)=>{
    const d=point.distanceToSquared(pt)
    if(d<distance){chosen={point,points,id};distance=d}
  }
  if(lines.length){
    for(let i=0;i<lines.length;i++){
      if(lines[i].length<2)continue
      const points=lines[i].map(map)
      if(vertex){
        if(lines[i].circumference){
          for(let j=0;j<points.length-1;j+=(points.length-1)/4)test(points[j],points,i+1)
        }else{
          test(points[0],points,i+1);test(points.at(-1),points,i+1)
        }
      }else for(let j=1;j<points.length;j++){
        const foot=new T.Line3(points[j-1],points[j]).closestPointToPoint(pt,true,new T.Vector3())
        test(foot,points,i+1)
      }
    }
  }
  if(!chosen&&hit.face){
    const face=hit.face
    const tri=[face.a,face.b,face.c].map(i=>new T.Vector3().fromBufferAttribute(object.geometry.attributes.position,i).applyMatrix4(object.matrixWorld))
    for(let i=0;i<3;i++){
      const a=tri[i],b=tri[(i+1)%3]
      test(vertex?a:new T.Line3(a,b).closestPointToPoint(pt,true,new T.Vector3()),[a,b],0)
    }
  }
  if(chosen)chosen.length=lines[chosen.id-1]?.circumference??lines[chosen.id-1]?.arcLength??chosen.points.slice(1).reduce((sum,p,i)=>sum+p.distanceTo(chosen.points[i]),0)
  return chosen
}
export function faceNumber(ends,index){
  if(!ends?.length||index==null)return
  let l=0,r=ends.length
  while(l<r){
    const mid=Math.floor((l+r)/2)
    if(ends[mid]<=index)l=mid+1
    else r=mid
  }
  return l<ends.length?l:undefined
}
