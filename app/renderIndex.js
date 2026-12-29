import * as T from 'three'

// Originals remain in the object hierarchy for snapping, measurements,
// selection and lossless exports. Only the renderer uses the instance copy.
const PICK_LAYER=2
const MIN_BATCH=2
const triangleCount=g=>(g.index?.count||g.attributes.position?.count||0)/3
const scaled=new T.Matrix4(),extent=new T.Sphere()

function update(entry){
  entry.root.updateMatrix()
  entry.root.updateMatrixWorld(true)
  entry.box.setFromObject(entry.root)
}

function write(batch,item,partial=false){
  const {mesh,slot}=item
  const proxy=batch.proxy
  const matrix=mesh.instanceSize?scaled.copy(mesh.matrixWorld).scale(mesh.instanceSize):mesh.matrixWorld
  proxy.setMatrixAt(slot,matrix)
  if(!partial)return
  // A camera may cull the batch for many frames. Accumulate all outstanding
  // slots until Three uploads the buffer, bounded even during a long drag.
  const attr=proxy.instanceMatrix,ranges=attr.updateRanges
  const tail=ranges.at(-1),start=slot*16
  if(tail&&start>=tail.start&&start<=tail.start+tail.count){
    tail.count=Math.max(tail.count,start+16-tail.start)
  }else if(ranges.length>=16){
    attr.clearUpdateRanges()
    attr.addUpdateRange(0,proxy.count*16)
  }else attr.addUpdateRange(start,16)
  attr.needsUpdate=true
  // Expand in O(1) during motion. Refit periodically so the culling volume
  // shrinks again after a long move. Never reuse an undersized sphere.
  if(proxy.boundingSphere&&proxy.count>=64&&++batch.edits<256){
    const g=proxy.geometry
    if(!g.boundingSphere)g.computeBoundingSphere()
    proxy.boundingSphere.union(extent.copy(g.boundingSphere).applyMatrix4(matrix))
  }else{
    proxy.boundingSphere=null
    batch.edits=0
  }
}

export class RenderIndex{
  constructor(scene,ray){
    this.scene=scene
    ray.layers.enable(PICK_LAYER)
    this.roots=new Map()
    this.buckets=new Map()
    this.moved=new Set()
    this.dirty=new Set()
    this.meshes=0
    this.triangles=0
    this.instances=0
    this.batches=0
    this.rayCandidates=0
    this.order=0
    this.tree=null
    this.unit=new T.BoxGeometry().translate(.5,.5,.5)
  }
  add(root){
    if(this.roots.has(root)||!root.visible)return
    const entry={root,box:new T.Box3(),items:[],triangles:0,meshes:0,order:this.order++}
    this.tree=null
    this.roots.set(root,entry)
    update(entry)
    root.traverse(mesh=>{
      // Models can own their own matrices and materials. Negative scales are
      // not supported by InstancedMesh. Transparent meshes need depth sorting.
      if(!root.promise)mesh.matrixAutoUpdate=false
      if(!mesh.isMesh)return
      entry.meshes++
      entry.triangles+=triangleCount(mesh.geometry)
      if(root.promise||mesh.material.transparent||Array.isArray(mesh.material)||
         !mesh.visible||mesh.matrixWorld.determinant()<=0)return
      const geometry=mesh.instanceSize?this.unit:mesh.geometry
      const key=geometry.id+'|'+mesh.material.id+'|'+Number(mesh.castShadow)+'|'+Number(mesh.receiveShadow)
      let bucket=this.buckets.get(key)
      if(!bucket){
        bucket={key,geometry,items:new Set(),proxy:null}
        this.buckets.set(key,bucket)
      }
      const item={mesh,bucket,slot:-1}
      entry.items.push(item)
      bucket.items.add(item)
      this.dirty.add(bucket)
    })
    this.meshes+=entry.meshes
    this.triangles+=entry.triangles
  }
  remove(root){
    const entry=this.roots.get(root)
    if(!entry)return
    this.roots.delete(root)
    this.tree=null
    this.moved.delete(entry)
    this.meshes-=entry.meshes
    this.triangles-=entry.triangles
    for(const item of entry.items){
      item.mesh.layers.set(0)
      item.bucket.items.delete(item)
      this.dirty.add(item.bucket)
    }
  }
  move(root){
    const entry=this.roots.get(root)
    if(entry)this.moved.add(entry)
  }
  reconcile(bucket){
    const {items,proxy}=bucket
    const count=items.size
    if(proxy){
      this.instances-=proxy.count
      if(count<MIN_BATCH||count>proxy.instanceMatrix.count||count*4<proxy.instanceMatrix.count){
        this.scene.remove(proxy)
        proxy.dispose()
        bucket.proxy=null
        this.batches--
      }
    }
    if(!count){this.buckets.delete(bucket.key);return}
    if(count<MIN_BATCH){
      for(const item of items)item.mesh.layers.set(0)
      return
    }
    if(!bucket.proxy){
      const {mesh}=items.values().next().value
      const capacity=2**Math.ceil(Math.log2(count))
      const instance=new T.InstancedMesh(bucket.geometry,mesh.material,capacity)
      instance.instanceMatrix.setUsage(T.DynamicDrawUsage)
      instance.instanceMatrix.onUpload(function(){this.clearUpdateRanges()})
      instance.castShadow=mesh.castShadow
      instance.receiveShadow=mesh.receiveShadow
      instance.matrixAutoUpdate=false
      this.scene.add(instance)
      bucket.proxy=instance
      this.batches++
    }
    this.instances+=count
    bucket.proxy.count=count
    let i=0
    for(const item of items){
      item.mesh.layers.set(PICK_LAYER)
      item.slot=i++
      write(bucket,item)
    }
    const attr=bucket.proxy.instanceMatrix
    attr.clearUpdateRanges()
    attr.addUpdateRange(0,count*16)
    attr.needsUpdate=true
    bucket.proxy.boundingSphere=null
    bucket.edits=0
  }
  flush(){
    for(const entry of this.moved){
      update(entry)
      if(this.tree)refit(this.tree.leaves.get(entry))
      for(const item of entry.items){
        if(item.bucket.proxy&&!this.dirty.has(item.bucket))write(item.bucket,item,true)
      }
    }
    this.moved.clear()
    for(const bucket of this.dirty)this.reconcile(bucket)
    this.dirty.clear()
  }
  candidates(ray){
    this.flush()
    const result=[]
    if(this.roots.size>=128){
      if(!this.tree){
        // Keep reverse links on the tree itself. Dropping this.tree must
        // release removed roots even if the user never picks again.
        const leaves=new Map()
        this.tree={root:build([...this.roots.values()],leaves),leaves}
      }
      query(this.tree.root,ray,result)
      // Preserve insertion order on coincident surfaces, including after a
      // refit. The nearest-hit tie break must not depend on tree topology.
      result.sort((a,b)=>a.order-b.order)
      for(let i=0;i<result.length;i++)result[i]=result[i].root
    }else{
      for(const {root,box} of this.roots.values()){
        if(root.visible&&!box.isEmpty()&&ray.intersectsBox(box))result.push(root)
      }
    }
    this.rayCandidates=result.length
    return result
  }
  dispose(){
    for(const root of this.roots.keys())this.remove(root)
    this.flush()
    this.unit.dispose()
  }
}

// Lazy bounding-volume hierarchy for broad-phase picking. The editor keeps
// the original meshes for the exact raycast and for CAD face information.
function build(entries,leaves,parent=null){
  const node={box:new T.Box3(),parent}
  for(const entry of entries)node.box.union(entry.box)
  if(entries.length<=6){
    node.items=entries
    for(const entry of entries)leaves.set(entry,node)
  }else{
    const {x,y,z}=node.box.getSize(new T.Vector3())
    const axis=x>=y&&x>=z?'x':y>=z?'y':'z'
    const mid=entries.length>>1
    const center=e=>e.box.min[axis]+e.box.max[axis]
    entries.sort((a,b)=>center(a)-center(b))
    node.left=build(entries.slice(0,mid),leaves,node)
    node.right=build(entries.slice(mid),leaves,node)
  }
  return node
}
function refit(node){
  node.box.makeEmpty()
  for(const item of node.items)node.box.union(item.box)
  while(node.parent){
    node=node.parent
    node.box.copy(node.left.box).union(node.right.box)
  }
}
function query(node,ray,result){
  if(node.box.isEmpty()||!ray.intersectsBox(node.box))return
  if(node.items){
    for(const e of node.items)if(e.root.visible&&!e.box.isEmpty()&&ray.intersectsBox(e.box))result.push(e)
  }else{
    query(node.left,ray,result)
    query(node.right,ray,result)
  }
}
