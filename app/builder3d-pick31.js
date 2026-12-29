// Static triangle hierarchy for the construction editor. A tilted, opened or
// exploded component only transforms the ray. Repeated pieces share the index.
// Indexed factory meshes and tiny panels keep Three's standard raycaster.
import * as T from 'three'

const inverse=new T.Matrix4(),localRay=new T.Ray()
const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),at=new T.Vector3()
const read=(p,index)=>{
  a.fromBufferAttribute(p,index)
  b.fromBufferAttribute(p,index+1)
  c.fromBufferAttribute(p,index+2)
}

export function pickIndex(geometry){
  if(!geometry||geometry.index||geometry.attributes.position.count<600)return
  const p=geometry.attributes.position,order=new Uint32Array(p.count/3)
  for(let i=0;i<order.length;i++)order[i]=3*i
  function branch(start,end,depth){
    const box=new T.Box3()
    for(let i=start;i<end;i++){
      read(p,order[i])
      box.expandByPoint(a).expandByPoint(b).expandByPoint(c)
    }
    if(end-start<=20||depth>=26)return {box,start,end}
    const {x,y,z}=box.getSize(at)
    const k=x>=y&&x>=z?0:y>=z?1:2
    const split=box.getCenter(at).getComponent(k)*3
    let mid=start
    for(let i=start;i<end;i++){
      const t=order[i],index=t*3+k
      if(p.array[index]+p.array[index+3]+p.array[index+6]>=split)continue
      order[i]=order[mid]
      order[mid++]=t
    }
    if(mid===start||mid===end)mid=(start+end)>>1
    return {box,left:branch(start,mid,depth+1),right:branch(mid,end,depth+1)}
  }
  const root=branch(0,order.length,0)
  return function probe(mesh,caster,hits){
    inverse.copy(mesh.matrixWorld).invert()
    localRay.copy(caster.ray).applyMatrix4(inverse)
    function visit(node){
      if(!localRay.intersectsBox(node.box))return
      if(node.left){visit(node.left);visit(node.right);return}
      for(let i=node.start;i<node.end;i++){
        const index=order[i]
        read(p,index)
        if(!localRay.intersectTriangle(a,b,c,false,at))continue
        at.applyMatrix4(mesh.matrixWorld)
        const distance=caster.ray.origin.distanceTo(at)
        if(distance<caster.near||distance>caster.far)continue
        hits.push({object:mesh,faceIndex:index/3,face:{normal:T.Triangle.getNormal(a,b,c,new T.Vector3())},
          point:at.clone(),distance})
      }
    }
    visit(root)
  }
}

export function constructionHits(ray,objects){
  const hits=[]
  for(const mesh of objects){
    if(!mesh.layers.test(ray.layers))continue
    if(mesh.probe)mesh.probe(mesh,ray,hits)
    else mesh.raycast(ray,hits)
  }
  // Preserve the original order at triangle boundaries and equal-depth
  // targets. The pick surface is deliberately inserted before its solid.
  return hits.sort((a,b)=>a.distance-b.distance||(a.object===b.object?a.faceIndex-b.faceIndex:0))
}
