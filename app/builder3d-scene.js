import * as T from 'three'
import {JointLayer32} from './builder3d-joint32.js'
import {geometry} from './meshes.js'
import {machiningKey} from './renderShape.js'
import {pickIndex,constructionHits} from './builder3d-pick31.js'
import {pieces} from './furniture.js'
import {adjusted} from './builder-precision.js'
import {machineGeometry,bandGeometry,operationNear} from './builder3d-shape.js'
import {ViewCamera,place,previewTransform,dimensions,unit,local,faceFromNormal,surfaceHit} from './builder3d-model.js'

const palette={chalk:'#e7e5df',ink:'#535860',night:'#345360',metal:'#87929f',glass:'#9bc0c6',linen:'#c9bba8'}
const colorOf=(id,material)=>/^#[0-9a-f]{6}$/i.test(material?.color)?material.color:
  palette[id]||(/walnut|dark/.test(id)?'#94715c':/maple|ash/.test(id)?'#dec9a7':'#ceab82')
const line=(g,color,options)=>new T.LineSegments(g,new T.LineBasicMaterial({color,...options}))
const boxOf=b=>new T.Box3(new T.Vector3(),dimensions(b))
function destroy(object,keepGeometry=false){
  object.removeFromParent()
  object.traverse(item=>{
    if(!keepGeometry)item.geometry?.dispose()
    item.material?.dispose()
  })
}
function release(cache,record){
  const shared=--record.buffers.refs>0
  if(!shared)cache.delete(record.hash)
  destroy(record.group,shared)
}
function record(b,features,hash,cache){
  // Repeated nodes share triangulation, drill targets, outlines and GPU
  // buffers. Materials and hit identifiers stay independent per instance.
  let buffers=cache.get(hash)
  if(!buffers){
    const shape=machineGeometry(b,features?.operations)
    const solid=shape?.geometry||geometry(b)
    buffers={shape,solid,edges:shape?.edges||new T.EdgesGeometry(solid,25),
      probe:pickIndex(shape?.geometry),targetProbe:pickIndex(shape?.targets),
      opIndex:shape&&new Map(features.operations.map((op,index)=>[op,index])),
      bands:bandGeometry(b,features?.bands,shape?.geometry),refs:0}
    cache.set(hash,buffers)
  }
  buffers.refs++
  const {shape,bands}=buffers
  const mesh=new T.Mesh(buffers.solid,new T.MeshLambertMaterial({
    side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1
  }))
  mesh.probe=buffers.probe
  const group=new T.Group()
  const edge=line(buffers.edges,0x343338)
  group.add(mesh,edge)
  mesh.userData.key=b.key
  let paths,tape,strip,target
  if(shape){
    paths=line(shape.outlines,0x0b817d)
    paths.renderOrder=3;group.add(paths)
    if(shape.targets){
      target=new T.Mesh(shape.targets,new T.MeshBasicMaterial({side:T.DoubleSide}))
      target.visible=false
      target.probe=buffers.targetProbe
      target.userData.key=b.key
      group.add(target)
    }
  }
  if(bands){
    tape=new T.Mesh(bands.geometry,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
    strip=line(bands.outline,0x47d7c6);strip.renderOrder=4
    group.add(tape,strip)
  }
  return {group,mesh,edge,paths,tape,strip,b,shape,target,hash,buffers}
}
function appearance(item,material,{selected,locked,mate,joints32,selectedKey},style,active,hovered){
  const {mesh,edge,b,tape,strip,paths}=item
  const exact=joints32?.keys
  const chosen=b.nodeId===selected&&(exact?.size?exact.has(b.key):!selectedKey||selectedKey===b.key),lock=locked?.has(b.nodeId)
  const hot=b.key===hovered,focus=b.key===active,paired=!chosen&&(exact?.size?exact.has(b.key):!!mate&&b.nodeId===mate)
  const m=mesh.material,wire=style==='wire',xray=style==='xray'
  m.color.set(colorOf(b.mat,material))
  if(lock)m.color.lerp(new T.Color(0x7794b4),.45)
  if(chosen)m.color.lerp(new T.Color(0xffad59),focus?.56:.35)
  if(paired)m.color.lerp(new T.Color(0x20d4c3),.54)
  if((chosen||paired)&&joints32?.preview?.invalid)m.color.lerp(new T.Color(0xe56c57),.63)
  if(hot&&!joints32)m.color.lerp(new T.Color(0xffe6bc),.34)
  m.emissive.set(hot&&!joints32?0x483322:focus?0x35200e:0)
  m.opacity=xray?((chosen||paired) ? .54 : .17):b.style?.opacity??material?.opacity??1
  m.transparent=m.opacity<1
  m.depthWrite=!m.transparent
  m.visible=!wire
  edge.material.color.set(hot?0xffe6ab:focus?0xffbc66:chosen?0xf79442:paired?0x48e8d8:lock?0x79a9dc:wire||xray?0x9facbb:0x363335)
  edge.material.depthTest=!(xray||wire)
  edge.material.transparent=xray||wire
  edge.renderOrder=hot||chosen||paired?3:1
  if(tape){
    tape.visible=style==='solid'
    strip.material.depthTest=!wire
  }
  if(paths)paths.material.color.set(xray||wire?0x68ece0:0x0b817d)
}
export class WorkScene{
  constructor(canvas){
    this.renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,preserveDrawingBuffer:true})
    this.renderer.setClearColor(0x252b34)
    this.rig=new ViewCamera()
    this.scene=new T.Scene()
    const key=new T.DirectionalLight(0xfff7e9,1.8)
    key.position.set(1,2.1,1.5)
    const fill=new T.DirectionalLight(0xe4eeff,.73)
    fill.position.set(-1.5,.4,-1)
    this.grid=new T.GridHelper(1,50,0x8793a7,0x626e80)
    this.grid.material.transparent=true;this.grid.material.opacity=.29
    this.grid.material.depthWrite=false;this.grid.renderOrder=-5
    this.scene.add(this.grid,key,fill,new T.HemisphereLight(0xffffff,0xdfd5c9,1.7))
    this.records=new Map()
    this.ray=new T.Raycaster()
    this.visible=[]
    this.bounds=new T.Box3()
    this.mode='solid'
    this.explode=0
    this.fitted=true
    this.frames=0
  }
  resize(w,h,dpr){
    const canvas=this.renderer.domElement
    if(canvas.width!==Math.floor(w*dpr)||canvas.height!==Math.floor(h*dpr)){
      this.renderer.setDrawingBufferSize(w,h,dpr)
    }
    this.rig.resize(w,h)
    if(this.fitted)this.fit()
  }
  update(state){
    const {list,o,features,selected,hidden,isolated}=state
    const refit=!this.state||this.state.o.id!==o.id||!this.state.list.length
    this.state=state
    this.buffers??=new Map()
    const fronts=state.hideFronts?new Set(o.nodes.filter(n=>n.kind==='door').map(n=>n.id)):null
    const alive=new Set()
    this.visible.length=0
    this.raycast=[]
    this.visibleParts=[]
    this.bounds.makeEmpty()
    let active
    for(const b of list){
      alive.add(b.key)
      const data=features?.[b.key]
      const round=b.key.includes('door')||b.key.includes('front')||b.key==='body'&&b.h<=60
      const hash=JSON.stringify([b.w,b.d,b.h,b.plan,b.profile,b.axis,b.holes,b.holesXZ,b.radius,round,machiningKey(data?.operations),data?.bands])
      let r=this.records.get(b.key)
      if(r?.hash!==hash){
        const next=record(b,data,hash,this.buffers)
        if(r)release(this.buffers,r)
        r=next
        this.records.set(b.key,r)
        this.scene.add(r.group)
      }
      r.b=b;r.features=data
      r.group.visible=!hidden?.has(b.nodeId)&&(!isolated?.size||isolated.has(b.nodeId))
      if(state.onlyPair&&state.joints32?.keys?.size)r.group.visible=state.joints32.keys.has(b.key)
      if(fronts&&(fronts.has(b.nodeId)||b.key.endsWith('_front')))r.group.visible=false
      if(!r.group.visible)continue
      place(r.group,b,o,this.explode)
      r.group.updateMatrixWorld()
      r.bounds=boxOf(b).applyMatrix4(r.group.matrixWorld)
      this.bounds.union(r.bounds)
      this.visible.push(r.mesh)
      if(r.target)this.raycast.push(r.target)
      this.raycast.push(r.mesh)
      this.visibleParts.push(b)
      if(b.nodeId===selected&&(!active||b.key===(state.selectedKey||this.active?.b.key)||
         state.joints32?.keys?.has(b.key)&&!state.joints32.keys.has(active.b.key)))active=r
    }
    for(const [key,r] of this.records)if(!alive.has(key)){
      release(this.buffers,r)
      this.records.delete(key)
    }
    this.active=active
    this.hovered=''
    if(this.bounds.isEmpty())this.bounds.copy(boxOf(o))
    this.rig.radius=Math.max(this.bounds.getSize(new T.Vector3()).length(),dimensions(o).length())
    this.grid.scale.setScalar(Math.max(100,10**Math.round(Math.log10(this.rig.radius)))*5)
    this.grid.position.set(o.w/2,-.5,o.d/2)
    if(this.fitted||refit)this.fit()
    else this.rig.sync()
    this.setSection(this.section)
    this.joints(state.joints32)
    this.colors()
  }
  joints(joints){
    if(joints||this.state?.o?.joints?.length)this.fittings??=new JointLayer32(this)
    if(this.fittings)this.fittings.update(joints)
  }
  fit(){
    this.fitted=true;this.rig.fit(this.bounds)
  }
  focus(){
    if(!this.active)return false
    this.rig.fit(this.active.bounds)
    this.fitted=false
    return true
  }
  colors(key){
    const apply=r=>appearance(r,this.state.materials?.[r.b.mat],this.state,this.mode,this.active?.b.key,this.hovered)
    if(!key)for(const r of this.records.values())apply(r)
    else if(this.records.has(key))apply(this.records.get(key))
  }
  hover(hit){
    const next=hit?.key||'',prev=this.hovered
    if(prev===next)return false
    this.hovered=next
    if(prev)this.colors(prev)
    if(next)this.colors(next)
    return true
  }
  preview(id,change){
    const o=this.state.o
    let derived
    if(change&&o.nodes?.length){
      // Re-evaluate the formula graph at most once per display frame. The
      // original nodes, geometry and history are untouched. This keeps the
      // drawer box, its front, and dependent shelves together during a drag.
      try{
        const nodes=o.nodes.map(n=>{
          if(n.id!==id)return n
          const edit={...n}
          for(const [k,value] of Object.entries(change)){
            if(unit[k]){
              const key='offset'+k.toUpperCase()
              edit[key]=(n[key]||0)+value
            }else edit[k]=adjusted(n[k],value)
          }
          return edit
        })
        derived=new Map(pieces({...o,nodes}).map(b=>[b.key,b]))
      }catch{return false}
    }
    for(const r of this.records.values())if(r.group.visible){
      const b=derived?.get(r.b.key)||r.b
      place(r.group,b,o,this.explode)
      if(derived)r.group.scale.copy(dimensions(b).divide(dimensions(r.b)))
      else if(change&&r.b.nodeId===id)previewTransform(r.group,r.b,change)
      r.group.updateMatrixWorld()
      if(this.section)r.bounds=boxOf(r.b).applyMatrix4(r.group.matrixWorld)
    }
    if(this.fittings)this.fittings.group.visible=!change
    if(this.section)this.updateContour()
    return true
  }
  setSection(section){
    this.section=section
    if(section){
      const {axis,ratio,flip}=section
      const n=unit[axis],min=n.dot(this.bounds.min),max=n.dot(this.bounds.max)
      const at=min+(max-min)*ratio
      this.plane=new T.Plane(n.clone().multiplyScalar(flip?1:-1),flip?-at:at)
      this.renderer.clippingPlanes=[this.plane]
      this.sectionAt=at
    }else{
      this.plane=null;this.renderer.clippingPlanes=[]
    }
    this.updateContour()
  }
  updateContour(){
    if(this.contour){destroy(this.contour);this.contour=null}
    if(!this.plane)return
    const segments=[],triangle=[new T.Vector3(),new T.Vector3(),new T.Vector3()]
    const plane=this.plane,offset=plane.normal.clone().multiplyScalar(.02)
    const segment=new T.Line3(),point=new T.Vector3()
    // Intersect actual triangles rather than an axis-aligned bounding box, so
    // rotated leaves, profiled panels and drillings follow the section plane.
    for(const {group,bounds,mesh} of this.records.values()){
      if(!group.visible||!bounds.intersectsPlane(plane))continue
      const {index,attributes:{position}}=mesh.geometry,count=index?.count||position.count
      for(let i=0;i<count;i+=3){
        for(let j=0;j<3;j++)triangle[j].fromBufferAttribute(position,index?index.getX(i+j):i+j).applyMatrix4(group.matrixWorld)
        let first=null
        for(let j=0;j<3;j++){
          segment.set(triangle[j],triangle[(j+1)%3])
          if(!plane.intersectLine(segment,point))continue
          point.add(offset)
          if(!first){first=point.clone();continue}
          if(point.distanceToSquared(first)<.000001)continue
          segments.push(first.x,first.y,first.z,point.x,point.y,point.z);break
        }
      }
    }
    const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(segments,3))
    this.contour=line(g,0x65ece2)
    this.contour.renderOrder=5
    this.scene.add(this.contour)
  }
  hits(x,y){
    const rig=this.rig,found=[],keys=new Set()
    this.ray.setFromCamera({x:x*2/rig.w-1,y:1-y*2/rig.h},rig.camera)
    for(const h of constructionHits(this.ray,this.raycast)){
      const key=h.object.userData.key
      if(keys.has(key)||this.plane&&this.plane.distanceToPoint(h.point)<-.001)continue
      const r=this.records.get(key)
      const pos=r.group.worldToLocal(h.point.clone())
      const scale=rig.mmPerPixel(h.point)
      const source=h.object===r.target?r.shape.targetRanges.find(a=>a.first<=h.faceIndex&&h.faceIndex<a.last)?.op:
        operationNear(r.shape,h.faceIndex,pos,scale*4)
      const opIndex=source&&r.buffers.opIndex.get(source)
      const op=source&&r.features.operations[opIndex]
      const face=op?.face||faceFromNormal(h.face.normal)
      const hit=surfaceHit(r.b,face,local(pos),scale*6,r.features?.thicknessAxis)
      if(op)Object.assign(hit,{operation:op.id,mate:op.mate,station:op.station,opIndex,kind:op.kind,legacy:!!op.legacy,fitting:op.fitting,source:op.source,jointId:op.jointId})
      if(!op&&r.features?.bands?.some(a=>a.edge===hit.edge&&a.thickness>0)&&(face===hit.edge||hit.adjacent===hit.edge))hit.band=true
      hit.distance=h.distance;keys.add(key);found.push(hit)
    }
    const hardware=this.fittings?.pickSaved(this.ray)
    if(hardware&&(!found.length||hardware.distance<found[0].distance-.02&&
      (hardware.key!==found[0].key||hardware.jointId!==found[0].jointId||hardware.station!==found[0].station))){
      const i=found.findIndex(h=>h.key===hardware.key)
      if(i!==-1)found.splice(i,1)
      found.unshift(hardware)
    }
    return found
  }
  render(){
    this.renderer.render(this.scene,this.rig.camera)
    this.frames++
  }
  dispose(){
    this.fittings?.dispose()
    for(const record of this.records.values())release(this.buffers,record)
    destroy(this.scene)
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.records.clear();this.visible.length=0;this.raycast=[]
  }
}
