import * as T from 'three'
import {perforated,prismGroups,sideIndex} from './renderCuts.js'
import {assignMaterials,pooledGeometry,shareGeometry,attachModel,texture,disposeFinish,sameFinish} from './renderResources.js'
export {model,dispose} from './renderResources.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {pieces} from './furniture.js'
import {solveProduct} from './builder-model.js'
import {builderFeatures} from './production30.js'
import {machineGeometry} from './builder3d-shape.js'
import {edges,wallPieces,roof,bounds,ridge} from './geometry.js'
import {rad} from './project.js'
import {grainProjector} from './texture.js'
import {boxProfile} from './renderShape.js'
import {decode} from './native.js'

const V=T.Vector3
export {faceNames as surfaceNames} from './partsheet.js'
export const texturePath=(item,key='baseColor')=>item.maps?.[key]?.startsWith('data:image/')?item.maps[key]:
    item.maps?.[key]?.startsWith('05_POLYHAVEN/')?'assets/'+item.maps[key]:null
function path(points){
  const shape=new T.Shape(points.map(p=>new T.Vector2(...p)))
  shape.closePath()
  return shape
}
function extrusion(points,depth,horizontal=false){
  const shape=path(points)
  const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false})
  if(horizontal)g.rotateX(Math.PI/2).translate(0,depth,0)
  return g
}
// Split the original triangulation at every ridge before changing elevations.
// Clipping each triangle also works for a concave floor plan.
function foldedCeiling(room){
  const g=extrusion(room.points,25,true),pos=g.attributes.position
  const lines=ridge(room).slice(1,-1)
  const vertices=[]
  function clip(poly,x,sign){
    const out=[]
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length]
      if((a.x-x)*sign>=0)out.push(a)
      if((a.x-x)*(b.x-x)<0)out.push(a.clone().lerp(b,(x-a.x)/(b.x-a.x)))
    }
    return out
  }
  for(let i=0;i<pos.count;i+=3){
    let rest=[0,1,2].map(j=>new V().fromBufferAttribute(pos,i+j))
    const emit=poly=>{
      for(let j=2;j<poly.length;j++)for(const p of [poly[0],poly[j-1],poly[j]])vertices.push(p.x,p.y+roof(room,p.x)-room.height,p.z)
    }
    for(const [x] of lines){
      emit(clip(rest,x,-1));rest=clip(rest,x,1)
    }
    emit(rest)
  }
  g.dispose()
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.computeVertexNormals()
  return geo
}
export function geometry(b){
  const {w,d,h,axis,plan,profile,holes}=b
  if(b.operations?.length){
    const shape=machineGeometry(b,b.operations,{preview:false})
    if(shape){
      if(shape.fallback)shape.geometry.userData.machiningFallback=true
      return shape.geometry
    }
  }
  if(holes?.length||b.holesXZ?.length)return prismGroups(perforated(b))
  if(plan)return prismGroups(extrusion(plan,h,true))
  if(profile&&!boxProfile(b))return prismGroups(extrusion(profile,d))
  let g
  if(axis){
    g=new T.CylinderGeometry(.5,.5,1,32)
    if(axis==='x')g.rotateZ(Math.PI/2)
    if(axis==='y')g.rotateX(Math.PI/2)
    g.scale(w,h,d)
  } else if(b.radius)g=new RoundedBoxGeometry(w,h,d,4,Math.min(w/2,h/2,d/2,b.radius))
  else if(!b.bands?.length&&(b.key?.includes('door')||b.key?.includes('front')||b.key==='body'&&h<=60)){
    g=new RoundedBoxGeometry(w,h,d,1,Math.min(1.8,w/5,h/5,d/5))
  } else g=new T.BoxGeometry(w,h,d)
  return g.translate(w/2,h/2,d/2)
}
const sides=['x+','x-','z+','z-','y+','y-']
// Keep a single pickable, exportable mesh. Material slots 0..5 describe
// the usual face finishes. Slots 6..11 apply tape only on the stock plane,
// never on parallel surfaces inside a mortise. Bucket triangles by finish
// to avoid a draw call for every facet of every bore.
function finishGroups(g,b){
  const strips=new Set((b.bands||[]).map(band=>sides.indexOf(band.edge)))
  const extent=[b.w,0,b.h,0,b.d,0]
  const {position:p,normal:n}=g.attributes
  const count=g.index?.count||p.count,buckets=new Map()
  for(let i=0;i<count;i+=3){
    const a=g.index?g.index.getX(i):i
    const u=g.index?g.index.getX(i+1):i+1
    const v=g.index?g.index.getX(i+2):i+2
    const side=sideIndex(n.getX(a),n.getY(a),n.getZ(a))
    const tape=strips.has(side)&&[a,u,v].every(k=>Math.abs(p.getComponent(k,side>>1)-extent[side])<.005)
    const slot=tape?side+6:b.style?.faces?side:0
    if(!buckets.has(slot))buckets.set(slot,[])
    buckets.get(slot).push(a,u,v)
  }
  const indices=p.count>=65535?new Uint32Array(count):new Uint16Array(count)
  let at=0
  g.clearGroups()
  for(const [slot,list] of buckets){
    g.addGroup(at,list.length,slot)
    indices.set(list,at)
    at+=list.length
  }
  g.setIndex(new T.BufferAttribute(indices,1))
}
function uv(g,b,style,size){
  const p=g.attributes.position,n=g.attributes.normal
  const a=new Float32Array(p.count*2)
  const project=grainProjector(b.w,b.h,b.d,style,size)
  for(let i=0;i<p.count;i++)project(p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),a,i*2)
  g.setAttribute('uv',new T.BufferAttribute(a,2))
}
function nativeMesh(o){
  const a=new Float32Array(decode(o.mesh.data))
  for(let i=0;i<a.length;i+=3){
    const y=a[i+1]
    a[i+1]=a[i+2];a[i+2]=y
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(a,3))
  g.computeVertexNormals()
  if(o.parts.body?.faces){
    let last=0
    for(const [i,n] of o.mesh.faces.entries()){
      if(n>last)g.addGroup(last*3,(n-last)*3,i)
      last=n
    }
  }
  const [w,d,h]=o.mesh.dimensions
  g.scale(o.w/w,o.h/h,o.d/d)
  return g
}
export class Factory{
  constructor(cat,draw){
    this.cat=cat;this.draw=draw
    this.materials=new Map()
    this.geometries=new Map()
    this.mode='texture'
  }
  mat(id,style={},override){
    const item=override||this.p.materials[id]||this.cat[id]||this.cat.chalk
    const key=[id,this.mode,style.rough,style.metal,style.opacity].join(':')
    const cached=this.materials.get(key)
    if(cached&&sameFinish(cached.source,item))return cached
    if(cached){
      // Replacing a finish may happen before the old room and every cabinet
      // have been detached. Keep their maps alive through the final release.
      if(cached.refs)cached.release=()=>disposeFinish(cached)
      else disposeFinish(cached)
    }
    const leases=[]
    const opacity=this.mode==='xray'?.29:(style.opacity??item.opacity??1)
    const opt={name:item.name,color:item.color||'#ffffff',roughness:style.rough??item.rough??.79,metalness:style.metal??item.metal??0,
      transparent:opacity<1,opacity,depthWrite:opacity>.5,wireframe:this.mode==='wire',side:T.DoubleSide}
    if(id==='lit'){opt.emissive=new T.Color('#ffdfa0');opt.emissiveIntensity=3}
    if(this.mode==='solid')opt.color=0xb9b9b6
    if(this.mode==='texture'&&item.maps){
      const map=k=>{
        const src=texturePath(item,k)
        if(!src)return null
        const resource=texture(src,k==='baseColor')
        leases.push(resource)
        return resource
      }
      opt.map=map('baseColor')
      opt.normalMap=map('normalGL')
      opt.normalScale=new T.Vector2(.45,.45)
      const arm=map('arm')
      if(arm){
        opt.roughnessMap=opt.aoMap=opt.metalnessMap=arm
        opt.roughness=style.rough??item.rough??1;opt.metalness=style.metal??item.metal??1
      }
      if(item.maps.roughness)opt.roughnessMap=map('roughness')
      if(item.maps.metal)opt.metalnessMap=map('metal')
      if(item.maps.ao)opt.aoMap=map('ao')
    }
    const m=item.ior?new T.MeshPhysicalMaterial({...opt,ior:item.ior,transmission:item.transmission||0}):new T.MeshStandardMaterial(opt)
    // Keep a neutral warm proxy until all PBR maps can be swapped together.
    const maps=['map','normalMap','roughnessMap','metalnessMap','aoMap'].filter(k=>opt[k])
    if(maps.some(k=>!opt[k].image||opt[k].failed)){
      const color=m.color.clone()
      m.color.set(item.color||'#ad9781')
      for(const k of maps)m[k]=null
      m.ready=Promise.all(maps.map(k=>opt[k].ready)).then(()=>{
        if(m.released)return
        for(const k of maps)if(!opt[k].failed)m[k]=opt[k]
        if(m.map)m.color.copy(color)
        m.needsUpdate=true
        this.draw()
      })
    }
    m.source=item
    m.maps=leases
    m.refs=0
    this.materials.set(key,m)
    return m
  }
  block(parent,b,custom){
    const style=b.style||{}
    const item=this.p.materials[b.mat]||this.cat[b.mat]
    const uvStyle={...item?.uv,...style}
    const build=()=>{
      const g=custom||geometry(b)
      if(!custom&&(b.bands?.length||b.operations?.length&&style.faces))finishGroups(g,b)
      uv(g,b,uvStyle,item?.dimensions_mm)
      if(b.key)g.measureShape=b
      return g
    }
    const lease=custom?null:pooledGeometry(this.geometries,b,uvStyle,item?.dimensions_mm,build)
    const g=lease?.geometry||build()
    let material=this.mat(b.mat,style)
    if((style.faces||b.bands?.length)&&g.groups.length){
      // CAD solids can have many more than six surfaces. Empty faces
      // retain their indices even though they have no triangle group.
      const count=g.groups.reduce((n,face)=>Math.max(n,face.materialIndex+1),0)
      material=Array(Math.max(count,b.bands?.length?12:6)).fill(material)
      for(const group of g.groups){
        const i=group.materialIndex
        const band=!custom&&i>=6&&b.bands?.find(a=>a.edge===sides[i-6])
        if(band)material[i]=this.mat('band-color:'+band.color,{},{
          name:'Hrana '+band.color,color:band.color,rough:.62
        })
        else if(style.faces?.[i])material[i]=this.mat(style.faces[i],style)
      }
    }
    const mesh=new T.Mesh(g,material)
    // Plain axis-aligned blocks use the same zero-based unit cube for
    // presentation. Keep original UVs, dimensions and normals for export.
    if(!custom&&g.type==='BoxGeometry'&&!Array.isArray(material)&&!material.maps.length)
      mesh.instanceSize=new T.Vector3(b.w,b.h,b.d)
    if(lease)shareGeometry(mesh,lease)
    assignMaterials(mesh,material)
    mesh.userData.key=b.key
    mesh.castShadow=b.mat!=='glass'&&b.mat!=='lit'
    mesh.receiveShadow=true
    mesh.position.set(b.x+(b.shift||0),b.z,b.y)
    if(b.hinge){
      const [x,y,a]=b.hinge
      const pivot=new T.Group()
      pivot.position.set(x,0,y);pivot.rotation.y=-rad(a)
      parent.add(pivot);parent=pivot
      mesh.position.x-=x;mesh.position.z-=y
    }
    parent.add(mesh)
    if(b.holes?.length)this.fittings(parent,b)
    return mesh
  }
  fittings(group,b){
    for(const [i,c] of b.holes.entries()){
      const put=(mat,x,y,z,w,d,h,axis)=>this.block(group,{key:b.key,x:b.x+c.x+x,y:b.y+c.y+y,z:b.z+b.h+z,w,d,h,axis,mat})
      const {w,d}=c
      if(c.kind==='sink'){
        put('metal',0,0,-184,w,d,5)
        for(const j of [0,1]){
          put('metal',j*(w-5),0,-180,5,d,180)
          put('metal',0,j*(d-5),-180,w,5,180)
          put('metal',j*(w-4)-4,0,0,8,d,4)
          put('metal',0,j*(d-4)-4,0,w,8,4)
        }
        put('ink',w/2-24,d/2-24,-179,48,48,3,'z')
        put('ink',w/2-15,-64,0,30,30,316,'z')
        put('ink',w/2-13,-51,290,26,222,26,'y')
        put('ink',w/2-13,151,234,26,26,70,'z')
      } else if(c.kind==='hob'){
        put('blackGlass',-10,-10,-20,w+20,d+20,26)
        for(let j of [0,1])for(let k of [0,1]){
          const r=j===k?85:63
          const ring=new T.Mesh(new T.RingGeometry(r-2,r,56),this.mat('metal'))
          assignMaterials(ring,ring.material)
          ring.userData.key=b.key
          ring.rotation.x=-Math.PI/2
          ring.position.set(b.x+c.x+w*(j?.75:.25),b.z+b.h+7,b.y+c.y+d*(k?.71:.25))
          group.add(ring)
        }
      }
    }
  }
  object(o){
    const root=new T.Group()
    root.userData.id=o.id
    root.name=o.name
    this.position(root,o)
    let group=new T.Group()
    root.add(group)
    if(o.mirror){group.scale.x=-1;group.position.x=o.w}
    if(o.type==='model'){
      root.loading=true
      root.promise=attachModel(root,o.asset,this.p.assets[o.asset],this.cat,({group:base,size})=>{
        const mesh=base.clone()
        mesh.scale.set(o.w/size.x,o.h/size.y,o.d/size.z)
        mesh.traverse(child=>{
          if(child.isMesh&&(o.override||this.mode!=='texture')){
            child.material=this.mat(o.override||'chalk')
            assignMaterials(child,child.material)
          }
        })
        group.add(mesh)
        root.loading=false
        this.draw()
      })
    }else if(o.mesh){
      this.block(group,{...o,x:0,y:0,z:0,key:'body',style:o.parts.body},nativeMesh(o))
    }else if(o.type==='builder'&&(o.joints?.length||o.nodes.some(n=>n.operations?.length||n.hardware?.length||n.bands?.length))){
      // Resolve each formula once. Render the unmirrored part definition:
      // the parent group applies the instance mirror after its hinges.
      const solution=solveProduct(o),list=pieces(o,{solution})
      const features=builderFeatures(o,list,solution)
      for(const b of list){
        const {operations,bands}=features[b.key]
        if(operations.some(op=>!op.legacy))b.operations=operations
        if(bands.length)b.bands=bands
        this.block(group,b)
      }
    }else for(const b of pieces(o))this.block(group,b)
    return root
  }
  trim(){
    for(const [key,m] of this.materials){
      if(m.refs)continue
      this.materials.delete(key)
      disposeFinish(m)
    }
  }
  dispose(){
    for(const m of this.materials.values())disposeFinish(m)
    this.materials.clear()
    for(const lease of this.geometries.values())lease.release()
  }
  position(root,o){
    const changed=root.position.x!==o.x||root.position.y!==o.z||root.position.z!==o.y||
      root.rotation.x!==0||root.rotation.z!==0||root.rotation.y!==-rad(o.angle)
    if(!changed)return false
    root.position.set(o.x,o.z,o.y)
    root.rotation.set(0,-rad(o.angle),0)
    root.updateMatrix()
    this.onMove?.(root)
    return true
  }
  room(r){
    const root=new T.Group()
    const {w,d,l,t}=bounds(r.points)
    const floor=this.block(root,{x:0,y:0,z:-45,w,d,h:45,plan:r.points,mat:r.floor,style:{grain:'fixed'}})
    floor.userData.floor=true
    const ceiling=this.block(root,{x:0,y:0,z:r.height,w,d,h:25,plan:r.points,mat:r.ceiling},foldedCeiling(r))
    ceiling.userData.ceiling=true;ceiling.visible=false
    const walls=edges(r.points)
    for(const e of walls){
      const g=new T.Group()
      g.userData.wall=e.i
      g.rotation.y=-rad(e.angle)
      g.position.set(e.a[0],0,e.a[1])
      root.add(g)
      const box=(x,y,z,w,d,h,mat,extra={})=>this.block(g,{x,y,z,w,d,h,mat,...extra})
      const a=r.thick
      for(const profile of wallPieces(r,e)){
        const [left,right]=profile
        const wall=extrusion(profile,a)
        const pos=wall.attributes.position
        const miter=(from,to)=>Math.max(-a*3,Math.min(a*3,a*Math.tan(rad(to.angle-from.angle)*.5)))
        const start=-miter(walls[(e.i+walls.length-1)%walls.length],e)
        const end=miter(e,walls[(e.i+1)%walls.length])
        for(let i=0;i<pos.count;i++)if(pos.getZ(i)===0){
          if(Math.abs(pos.getX(i))<.001)pos.setX(i,start)
          else if(Math.abs(pos.getX(i)-e.len)<.01)pos.setX(i,e.len+end)
        }
        wall.computeVertexNormals()
        this.block(g,{x:0,y:-a,z:0,w:e.len,d:a,h:r.height,mat:r.walls[e.i]||r.wall,style:{grain:'fixed'}},wall)
        if(!left[1]&&r.skirting)box(left[0],0,0,right[0]-left[0],13,r.skirting,'chalk')
      }
      for(const o of r.openings.filter(o=>o.wall===e.i)){
        const {offset:x,z,w,h,frame:f,leaves:n,mat}=o
        const base=-a*.7
        const depth=a*.56
        box(x,base,z,w,depth,f,mat)
        box(x,base,z+h-f,w,depth,f,mat)
        const step=(w-f)/n
        for(let i=0;i<=n;i++)box(x+i*step,base,z+f,f,depth,h-2*f,mat)
        if(!o.door)box(x-24,-a,z-25,w+48,a+65,25,'chalk')
        for(let i=0;i<n;i++){
          const X=x+f+i*step,W=step-f
          const leaf=new T.Group()
          const right=o.swing==='right' || (i%2===1&&o.swing!=='slide')
          leaf.position.set(X+(right?W:0),z+f,base+depth*.5)
          if(o.open&&o.swing==='slide')leaf.position.x+=(i%2?-1:1)*W*.75
          else if(o.open)leaf.rotation.y=rad(right?72:-72)
          this.block(leaf,{x:right?-W:0,y:-10,z:0,w:W,d:20,h:h-2*f,mat:o.door?mat:'glass'})
          if(o.door)this.block(leaf,{x:right?45-W:W-90,y:10,z:Math.min(h*.5,960),w:48,d:38,h:18,mat:'metal'})
          g.add(leaf)
        }
      }
    }
    return root
  }
}
