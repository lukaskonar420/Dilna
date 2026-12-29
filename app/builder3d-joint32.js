// Hardware is derived from the exact drill centres on each transformed part.
// The arm, screw heads and support shoulders are visual guides, not STEP solids.
import * as T from './three/build/three.module.js'
import {xyz,unit,local} from './builder3d-model.js'
import {pointOnFace} from './machining30-model.js'
import {dim32} from './hinge32.js'

const colors={metal:0xc2d0d5,shade:0x5c7583,light:0xe9f3f4,slot:0x243542,wood:0xd9a263,
  drill:0x00dccc,mate:0xffb856,axis:0xdefef6,error:0xfa6963}
const along=(p,n,d)=>p.clone().addScaledVector(n,d)
const mid=(a,b)=>a.clone().lerp(b,.5)
function endpoint(record,op){
  const pt=xyz(...pointOnFace(record.b,op.face,op.u,op.v)).applyMatrix4(record.group.matrixWorld)
  const normal=unit[op.face[0]].clone().applyQuaternion(record.group.quaternion).multiplyScalar(op.face[1]==='-'?1:-1)
  return {record,op,pt,normal,at:d=>along(pt,normal,d)}
}
function segment(p,q,width,depth,up){
  const axis=q.clone().sub(p),length=axis.length()
  if(length<.0001)return
  axis.divideScalar(length)
  const rotation=new T.Quaternion()
  if(up&&Math.abs(up.dot(axis))<.99999){
    const u=new T.Vector3().crossVectors(axis,up).normalize(),v=new T.Vector3().crossVectors(u,axis)
    rotation.setFromRotationMatrix(new T.Matrix4().makeBasis(u,axis,v))
  }else rotation.setFromUnitVectors(unit.z,axis)
  return new T.Matrix4().compose(mid(p,q),rotation,new T.Vector3(width,length,depth))
}
// Reuse unit meshes and GPU buffers on every edit. One draw call per material
// family and shape, independent of the number of stations on a row.
class Batch{
  constructor(parent,shape,front,drill){
    this.parent=parent
    this.geometry=shape==='box'?new T.BoxGeometry():new T.CylinderGeometry(.5,.5,1,20)
    const options={transparent:front,depthTest:!front,depthWrite:!front,opacity:drill?.45:front?.92:1}
    this.material=drill?new T.MeshBasicMaterial(options):new T.MeshLambertMaterial(options)
    this.order=drill?8:front?9:2
    this.entries=[]
  }
  write(){
    const n=this.entries.length
    if(!this.mesh||this.mesh.instanceMatrix.count<n){
      if(this.mesh){this.mesh.removeFromParent();this.mesh.dispose()}
      const size=Math.max(16,2**Math.ceil(Math.log2(n||1)))
      const mesh=this.mesh=new T.InstancedMesh(this.geometry,this.material,size)
      mesh.renderOrder=this.order;mesh.frustumCulled=false
      this.parent.add(mesh)
    }
    const mesh=this.mesh
    mesh.count=n;mesh.visible=n>0
    if(!n)return
    const c=new T.Color()
    for(let i=0;i<n;i++){
      const {matrix,color}=this.entries[i]
      mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c.set(color))
    }
    mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
    mesh.boundingSphere=null
  }
  dispose(){
    this.mesh?.removeFromParent();this.mesh?.dispose()
    this.geometry.dispose();this.material.dispose()
  }
}
function collect(records,layers){
  const stations=new Map()
  for(const {key,operations} of layers){
    const record=records.get(key)
    if(!record?.group.visible)continue
    for(const op of operations){
      if(!op.jointId)continue
      const {jointId,mate,station}=op
      const id=jointId+':'+(key<mate?key+':'+mate:mate+':'+key)+':'+station
      if(!stations.has(id))stations.set(id,{jointId,station,holes:[]})
      stations.get(id).holes.push(endpoint(record,op))
    }
  }
  return stations
}
export class JointLayer32{
  constructor(world){
    this.world=world
    this.batches=new Map()
    this.handles=[]
    this.group=new T.Group()
    world.scene.add(this.group)
  }
  add(shape,p,q,width,paint,depth=width,up=null,drill=false){
    const matrix=segment(p,q,width,depth,up)
    if(!matrix)return
    const key=shape+(this.front?'live':'saved')+(drill?'drill':'')
    if(!this.batches.has(key))this.batches.set(key,new Batch(this.group,shape,this.front,drill))
    this.batches.get(key).entries.push({matrix,color:colors[paint],ref:this.reference})
  }
  screw(hole,length,dia,head){
    this.add('pin',hole.at(.4),hole.at(length),dia,'shade')
    this.add('pin',hole.at(-1),hole.at(.8),head,'metal')
    if(this.fine){
      const cross=unit[hole.op.face[0]==='z'?'x':'z'].clone().applyQuaternion(hole.record.group.quaternion)
      this.add('box',hole.at(-1.3),hole.at(-1),head*.13,'slot',head*.65,cross)
      this.add('box',hole.at(-1.3),hole.at(-1),head*.65,'slot',head*.13,cross)
    }
  }
  hinge(holes){
    const cup=holes.find(h=>h.op.diameter===35)||holes.find(h=>h.op.diameter>=20)
    const plate=holes.filter(h=>h.record!==cup?.record)
    let socket,knuckle
    if(cup){
      const {at,op}=cup
      this.add('pin',at(-1.6),at(op.depth),op.diameter,'metal')
      this.add('box',at(-2.2),at(-.1),op.diameter+2.5,'metal',57,unit.z)
      this.add('pin',at(-2.5),at(-2.1),op.diameter-4,'slot')
      socket=at(-4.3)
      for(const h of holes)if(h!==cup&&h.record===cup.record){
        if(h.op.diameter>=7)this.add('pin',h.at(-3),h.at(h.op.depth),h.op.diameter,'shade')
        else this.screw(h,Math.min(15,h.record.b.d-1),3.5,7)
      }
    }
    if(plate.length===2){
      const [a,b]=plate
      const at=d=>mid(a.at(d),b.at(d))
      this.add('box',at(-2.8),at(0),16,'shade',48,unit.z)
      this.add('box',at(-6.3),at(-2.8),43,'metal',18,unit.z)
      for(const h of plate)this.screw(h,h.op.diameter>4?12:15,h.op.diameter>4?5:3.5,7)
      knuckle=at(-9.5)
      this.add('box',at(-12),at(-6.3),37,'shade',15,unit.z)
    }
    if(socket&&knuckle&&!this.world.explode){
      const pivot=mid(knuckle,socket).addScaledVector(plate[0].normal,-4)
      this.add('box',knuckle,pivot,9,'metal',14,unit.z)
      this.add('box',pivot,socket,8,'light',11,unit.z)
      if(this.fine){
        this.add('pin',along(pivot,unit.z,-8),along(pivot,unit.z,8),5,'slot')
        this.add('pin',along(socket,unit.z,-8),along(socket,unit.z,8),6,'shade')
      }
    }
  }
  physical(type,holes,v){
    const first=holes.find(h=>h.op.fitting!=null)||holes[0]
    const {at,op}=first
    switch(type){
      case 'dowel':{
        const other=holes.find(h=>h!==first)
        const length=v?.length||op.depth+(other?.op.depth||20)-2
        this.add('pin',at(op.depth),at(op.depth-length),op.diameter,'wood')
        break
      }
      case 'screw':case 'confirmat':{
        const other=holes.find(h=>h!==first)
        const length=v?.length||op.depth+(other?.op.depth||0)-(type==='screw'?1:2)
        this.screw(first,length,op.diameter,type==='confirmat'?10:op.diameter*1.9)
        break
      }
      case 'shelf':{
        this.add('pin',at(op.depth-.5),at(-11),op.diameter,'metal')
        if((v?.offset??3.75)>op.diameter/2)this.add('pin',at(0),at(-9),2*(v?.offset??3.75),'shade')
        break
      }
      case 'cam':{
        for(const h of holes){
          const large=h.op.diameter>=12
          this.add('pin',h.at(large?-.6:0),h.at(h.op.depth),h.op.diameter*(large?1:.81),large?'metal':'shade')
          if(large&&this.fine)this.add('box',h.at(-1),h.at(-.6),1.8,'slot',10)
        }
        break
      }
      case 'hinge':this.hinge(holes);break
    }
  }
  build(layers,details,display,front){
    this.front=front
    const map=new Map()
    for(const p of details||[])map.set(p.jointId+':'+p.a+':'+p.b,p)
    const recipes=new Map(this.world.state.o.joints?.map(j=>[j.id,j]))
    const groups=collect(this.world.records,layers)
    this.fine=groups.size<400&&this.world.rig.height/this.world.rig.h<3
    for(const {jointId,station,holes} of groups.values()){
      const first=holes[0],{op,record}=first
      const detail=map.get(jointId+':'+record.b.key+':'+op.mate)||map.get(jointId+':'+op.mate+':'+record.b.key)
      const type=detail?.type||recipes.get(jointId)?.type
      const carrier=holes.find(h=>h.record.b.key===detail?.a)||first
      const source=type==='hinge'?holes.find(h=>h.op.diameter>20)||carrier:carrier
      this.reference={jointId,op:source.op,record:source.record,detail,station}
      if(front&&display!=='hardware'){
        for(const h of holes){
          this.add('pin',h.at(.01),h.at(h.op.depth),h.op.diameter,h.record.b.key===detail?.a?'mate':'drill',h.op.diameter,null,true)
          this.add('pin',h.at(-5),h.at(h.op.depth+3),.65,'axis',.65,null,true)
        }
      }
      if(display!=='drill')this.physical(type,holes,detail?.values)
      if(!front||!detail)continue
      const p=source.pt
      const dir=unit[detail.run].clone().applyQuaternion(carrier.record.group.quaternion)
      this.handles.push({...this.reference,pt:p,dir})
    }
  }
  update(joints){
    this.handles.length=0
    for(const batch of this.batches.values())batch.entries.length=0
    const {state}=this.world
    const stored=[]
    for(const b of state.list){
      const ops=state.features?.[b.key]?.operations
      if(!ops?.length)continue
      const operations=ops.filter(op=>op.jointId&&op.jointId!==joints?.draft?.id&&!joints?.plan?.replaced.includes(op.jointId))
      if(operations.length)stored.push({key:b.key,operations})
    }
    if(stored.length&&joints?.display!=='drill')this.build(stored,null,'hardware',false)
    if(joints?.preview?.layers.length)this.build(joints.preview.layers,joints.preview.details,joints.display||'both',true)
    for(const batch of this.batches.values())batch.write()
    this.group.updateMatrixWorld()
  }
  pickSaved(ray){
    let best
    for(const [key,batch] of this.batches){
      if(!batch.mesh?.visible||!key.endsWith('saved')||batch.mesh.count>600)continue
      for(const h of ray.intersectObject(batch.mesh,false)){
        if(best&&h.distance>=best.distance||this.world.plane?.distanceToPoint(h.point)<-.001)continue
        const {op,record}=batch.entries[h.instanceId].ref
        const {b}=record
        best={distance:h.distance,key:b.key,id:b.nodeId,jointId:op.jointId,mate:op.mate,station:op.station,operation:op.id,
          kind:op.kind,face:op.face,u:op.u,v:op.v,point:local(record.group.worldToLocal(h.point.clone()))}
      }
    }
    return best
  }
  handle(x,y){
    let selected,dist=100
    for(const h of this.handles){
      if(!h.screen)continue
      const r=(h.screen.x-x)**2+(h.screen.y-y)**2
      if(r<dist){selected=h;dist=r}
    }
    return selected
  }
  draw(ctx,rig,hover,drag){
    let first
    ctx.save()
    for(const h of this.handles){
      h.screen=null
      if(this.world.plane?.distanceToPoint(h.pt)<-.001)continue
      const p=rig.screen(h.pt)
      if(p.x<0||p.x>rig.w||p.y<0||p.y>rig.h||p.z< -1||p.z>1)continue
      first??=h;h.screen=p
      const active=hover===h||drag?.station===h.station&&drag.detail.jointId===h.jointId
      ctx.fillStyle=active?'#ffbf6b':'#64e4d7'
      ctx.strokeStyle='#14232b';ctx.lineWidth=1.5
      ctx.beginPath();ctx.arc(p.x,p.y,active?6:this.handles.length>120?2.5:4,0,Math.PI*2);ctx.fill();ctx.stroke()
    }
    const h=hover?.screen?hover:first
    if(h){
      const {detail,station,op,screen:p}=h
      const distance=detail.points[station]
      const q=rig.screen(along(h.pt,h.dir,-distance)),end=rig.screen(along(h.pt,h.dir,detail.span-distance))
      ctx.strokeStyle='#76e3d7';ctx.setLineDash([4,3]);ctx.lineWidth=1.4
      ctx.beginPath();ctx.moveTo(q.x,q.y);ctx.lineTo(end.x,end.y);ctx.stroke()
      ctx.setLineDash([])
      const text=dim32(distance)+' mm  ·  Ø'+dim32(op.diameter)+' × '+dim32(op.depth)
      ctx.font='600 11px "Segoe UI",sans-serif'
      const width=ctx.measureText(text).width+14
      const x=Math.max(2,Math.min(rig.w-width-2,p.x+11)),y=Math.max(35,Math.min(p.y-28,rig.h-45))
      ctx.fillStyle='#13222ae8';ctx.beginPath();ctx.roundRect(x,y,width,21,5);ctx.fill()
      ctx.fillStyle='#91eee4';ctx.textAlign='left';ctx.textBaseline='middle'
      ctx.fillText(text,x+7,y+10.5)
    }
    ctx.restore()
  }
  dispose(){
    this.group.removeFromParent()
    for(const batch of this.batches.values())batch.dispose()
    this.batches.clear();this.handles.length=0
  }
}
