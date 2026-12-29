// Construction coordinates are X right, Y forward, Z up. Three.js uses Y up.
// This module is independent of the dialog and WebGL so its projection, picking
// and drag math can be exercised on the same cameras in Node.
import * as T from './three/build/three.module.js'

export const xyz=(x,y,z)=>new T.Vector3(x,z,y)
export const local=p=>[p.x,p.z,p.y]
export const axes=['x','y','z']
export const size={x:'w',y:'d',z:'h'}
export const unit={x:xyz(1,0,0),y:xyz(0,1,0),z:xyz(0,0,1)}
export const dimensions=b=>xyz(b.w,b.d,b.h)
export const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
export const mm=n=>Math.round(n*100)/100
export const faceLabels={'x-':'Levá','x+':'Pravá','y-':'Zadní','y+':'Přední','z-':'Spodní','z+':'Horní'}
const pi=Math.PI
const angles={start:[.62,.36],iso:[pi/4,Math.asin(1/Math.sqrt(3))],front:[0,0],back:[pi,0],left:[-pi/2,0],right:[pi/2,0],top:[0,pi/2],bottom:[0,-pi/2]}

export class ViewCamera{
  constructor(){
    this.ortho=new T.OrthographicCamera()
    this.perspective=new T.PerspectiveCamera(36)
    this.camera=this.ortho
    this.w=this.h=1
    this.height=1800
    this.center=new T.Vector3()
    this.radius=2000
    this.view('start')
  }
  view(id){
    if(!Object.hasOwn(angles,id))return
    this.name=id
    ;[this.yaw,this.pitch]=angles[id]
    this.sync()
  }
  sync(){
    const c=this.camera,aspect=this.w/this.h
    c.rotation.set(-this.pitch,this.yaw,0,'YXZ')
    this.right=unit.x.clone().applyQuaternion(c.quaternion)
    this.up=unit.z.clone().applyQuaternion(c.quaternion)
    this.out=unit.y.clone().applyQuaternion(c.quaternion)
    this.height=clamp(this.height,.5,2e6)
    const f=this.height/2
    if(c.isPerspectiveCamera){
      c.aspect=aspect
      this.distance=f/Math.tan(c.fov*pi/360)
    }else{
      c.left=-f*aspect;c.right=f*aspect;c.top=f;c.bottom=-f
      this.distance=2*this.radius+1
    }
    c.near=Math.max(.01,this.distance/20000)
    c.far=this.distance+4*this.radius+1
    c.position.copy(this.center).addScaledVector(this.out,this.distance)
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
  }
  toggle(){
    this.camera=this.camera===this.ortho?this.perspective:this.ortho
    this.sync()
  }
  resize(w,h){
    this.w=Math.max(1,w);this.h=Math.max(1,h)
    this.sync()
  }
  fit(bounds){
    if(!bounds||bounds.isEmpty())return
    bounds.getCenter(this.center)
    let height=0
    const k=this.camera.isPerspectiveCamera?2*Math.tan(this.camera.fov*pi/360):0
    // Reserve room for the tool strips in narrow and split views.
    const sx=Math.max(2.52,2*this.w/(this.w-2*Math.min(54,this.w*.2)))
    const sy=Math.max(2.52,2*this.h/(this.h-2*Math.min(this.w<=430?88:52,this.h*.23)))
    for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
      const p=new T.Vector3(x,y,z).sub(this.center)
      const extent=Math.max(sx*Math.abs(p.dot(this.right))*this.h/this.w,sy*Math.abs(p.dot(this.up)))
      height=Math.max(height,extent+k*p.dot(this.out))
    }
    this.height=Math.max(2,height)
    this.sync()
  }
  orbit(dx,dy){
    this.name='free'
    this.yaw-=dx*.007;this.pitch+=dy*.007
    this.sync()
  }
  pan(dx,dy){
    const k=this.height/this.h
    this.center.addScaledVector(this.right,-dx*k).addScaledVector(this.up,dy*k)
    this.sync()
  }
  zoom(factor,x=this.w/2,y=this.h/2){
    // Keep the point in the target plane under the pointer stationary.
    const next=clamp(this.height*factor,.5,2e6),k=(this.height-next)/this.h
    this.center.addScaledVector(this.right,(x-this.w/2)*k).addScaledVector(this.up,(this.h/2-y)*k)
    this.height=next
    this.sync()
  }
  screen(p){
    const v=p.clone().project(this.camera)
    return {x:(1+v.x)*this.w/2,y:(1-v.y)*this.h/2,z:v.z}
  }
  mmPerPixel(p){
    const scale=this.camera.isPerspectiveCamera?this.camera.position.clone().sub(p).dot(this.out)/this.distance:1
    return this.height/this.h*Math.max(.001,scale)
  }
  axis(p,direction){
    const scale=this.mmPerPixel(p)
    const from=this.screen(p),to=this.screen(p.clone().addScaledVector(direction,scale))
    const x=to.x-from.x,y=to.y-from.y,len=Math.hypot(x,y)
    // When the axis points at the eye the screen has no usable projection.
    // Numeric entry still works and an upward drag gives a positive delta.
    return len<.08?{x:0,y:-1,scale,axial:true}:{x:x/len,y:y/len,scale:scale/len}
  }
}

// Hinge coordinates already include the panel rotation and any door swing.
export function place(group,b,o,explosion=0){
  const start=xyz(b.x+(b.shift||0),b.y,b.z)
  group.rotation.set(0,0,0)
  group.scale.setScalar(1)
  if(b.hinge){
    const [x,y,a]=b.hinge,pivot=xyz(x,y,0)
    group.rotation.y=-a*pi/180
    start.sub(pivot).applyQuaternion(group.quaternion).add(pivot)
  }
  group.position.copy(start)
  if(explosion){
    const delta=dimensions(b).multiplyScalar(.5).applyQuaternion(group.quaternion)
      .add(start).addScaledVector(dimensions(o),-.5)
    group.position.addScaledVector(delta,explosion)
  }
}

// The parent edits a formula once on release. Until then only the transform
// of the preview changes, around the same centre as buildProduct().
export function previewTransform(group,b,change){
  const half=dimensions(b).multiplyScalar(.5)
  const center=half.clone().applyQuaternion(group.quaternion).add(group.position)
  const add=xyz(change.w||0,change.d||0,change.h||0)
  group.rotation.y-=(change.angle||0)*pi/180
  group.scale.copy(dimensions(b).add(add).divide(dimensions(b)))
  group.position.copy(center).addScaledVector(add,.5)
    .sub(half.multiply(group.scale).applyQuaternion(group.quaternion))
    .add(xyz(change.x||0,change.y||0,change.z||0))
}

export function faceFromNormal(normal){
  const coords=local(normal)
  let i=0
  for(let j=1;j<3;j++)if(Math.abs(coords[j])>Math.abs(coords[i]))i=j
  return axes[i]+(coords[i]<0?'-':'+')
}

export function surfaceHit(b,face,coords,tolerance=0,thicknessAxis){
  const maximum=[b.w,b.d,b.h],t=axes.indexOf(face[0])
  const point=coords.map((value,i)=>mm(clamp(value,0,maximum[i])))
  const uv=[0,1,2].filter(i=>i!==t)
  const hit={id:b.nodeId,key:b.key,face,point,u:point[uv[0]],v:point[uv[1]]}
  const edges=uv.map(i=>{
    const positive=point[i]>maximum[i]/2
    return {edge:axes[i]+(positive?'+':'-'),distance:positive?maximum[i]-point[i]:point[i],i,positive}
  }).sort((a,b)=>a.distance-b.distance)
  const near=edges.filter(e=>e.distance<=tolerance)
  if(near.length){
    hit.adjacent=near[0].edge
    if(near.length===2){
      const p=point.slice()
      p[t]=face[1]==='+'?maximum[t]:0
      for(const e of near)p[e.i]=e.positive?maximum[e.i]:0
      hit.corner=p
    }
  }
  // For a broad cap choose the closest bordering strip. Looking directly at
  // a narrow side selects that strip itself, including the middle of its face.
  const thickness=thicknessAxis||axes[maximum.indexOf(Math.min(...maximum))]
  hit.edge=face[0]===thickness?edges[0].edge:face
  return hit
}

export function dragDelta(dx,dy,axis,step){
  const delta=(dx*axis.x+dy*axis.y)*axis.scale
  return mm(Math.round(delta/step)*step)
}

export function snapDelta(b,key,value,others,o,limit){
  const axis=axes.find(a=>a===key||size[a]===key),span=size[axis]
  let delta=value,target
  if(!axis||b.hinge)return {delta}
  const offsets=key===axis?[0,b[span]/2,b[span]]:[b[span]]
  function visit(base,width){
    for(const pos of [base,base+width/2,base+width])for(const offset of offsets){
      const next=pos-b[axis]-offset,error=Math.abs(next-value)
      if(error<limit){
        limit=error;target=pos;delta=mm(next)
      }
    }
  }
  visit(0,o[span])
  for(const other of others)if(other.nodeId!==b.nodeId&&!other.hinge)visit(other[axis],other[span])
  return {delta,target}
}
