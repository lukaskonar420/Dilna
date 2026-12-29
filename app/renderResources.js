import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {STLLoader} from 'three/addons/loaders/STLLoader.js'
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js'
import {check} from './project.js'
import {decode} from './native.js'
import {machiningKey} from './renderShape.js'

const gltf=new GLTFLoader()
const images=new T.TextureLoader()
const textures=[new Map(),new Map()]
const models=new Map()
const leases=new WeakMap()
const disposed=new WeakSet()
export const released=root=>disposed.has(root)

function retain(node,resource){
  if(!leases.has(node))leases.set(node,[])
  const owned=leases.get(node)
  if(owned.includes(resource))return
  resource.refs++
  owned.push(resource)
}

export function assignMaterials(node,material){
  if(Array.isArray(material)){
    for(const m of material)if(m)retain(node,m)
  }else if(material)retain(node,material)
}

// Only the mesh-local transform and finish vary between equal components.
// UV axes/scale are part of the key because they are baked into the buffers.
export function pooledGeometry(pool,b,s,size,generate){
  const round=b.key?.includes('door')||b.key?.includes('front')||b.key==='body'&&b.h<=60
  const key=JSON.stringify([b.w,b.d,b.h,b.axis,b.plan,b.profile,b.holes,b.holesXZ,b.radius,
    machiningKey(b.operations),b.bands?.map(strip=>strip.edge),!!((b.operations||b.bands)&&s.faces),
    !!round,!!b.key,s.grain,!!s.nativeVertical,s.rotation||0,s.u||0,s.v||0,
    s.width||size?.[0]||1000,s.height||size?.[1]||1000])
  let lease=pool.get(key)
  if(!lease){
    const geometry=generate()
    geometry.computeBoundingBox()
    lease={geometry,refs:0,release(){
      if(pool.get(key)!==lease)return
      pool.delete(key)
      geometry.dispose()
    }}
    pool.set(key,lease)
  }
  return lease
}

export function shareGeometry(mesh,lease){retain(mesh,lease)}

export function dispose(root) {
  root.traverse(m=>{
    if(disposed.has(m))return
    disposed.add(m)
    const owned=leases.get(m)
    if(owned){
      for(const resource of owned)if(--resource.refs===0)resource.release?.()
      leases.delete(m)
    }
    if(m.userData.shared)return
    if(!owned?.some(entry=>entry.geometry===m.geometry))m.geometry?.dispose()
    if(m.isLine||m.isLineSegments)m.material?.dispose()
  })
}

// WebGL restores the renderer's internal caches, not the old dispose
// callbacks attached to retained Three objects. Detach them during loss,
// before any geometry can be uploaded to a different generation of GL.
// Keep leases, CPU buffers and decoded images intact for the next render.
export function releaseGpuHandles(scene,factory){
  const resources=new Set()
  function material(m){
    if(!m||resources.has(m))return
    resources.add(m)
    for(const v of Object.values(m))if(v?.isTexture)resources.add(v)
  }
  function collect(root){
    root?.traverse(node=>{
      if(node.isInstancedMesh)resources.add(node)
      if(node.geometry)resources.add(node.geometry)
      if(Array.isArray(node.material))node.material.forEach(material)
      else material(node.material)
    })
  }
  collect(scene)
  for(const entry of models.values())collect(entry.value?.group)
  for(const m of factory.materials.values())material(m)
  for(const lease of factory.geometries.values())resources.add(lease.geometry)
  for(const pool of textures)for(const map of pool.values())resources.add(map)
  for(const t of [scene.background,scene.environment])if(t?.isTexture)resources.add(t)
  for(const resource of resources)resource.dispose()
}

export function sameRecord(a,b){
  if(a===b)return true
  if(!a||!b)return false
  const keys=Object.keys(a)
  return keys.length===Object.keys(b).length&&keys.every(k=>a[k]===b[k])
}

export function sameFinish(a,b){
  if(a===b)return true
  if(!a||!b)return false
  return a.color===b.color&&a.rough===b.rough&&a.metal===b.metal&&a.ior===b.ior&&
    a.opacity===b.opacity&&a.transmission===b.transmission&&a.name===b.name&&
    sameRecord(a.uv,b.uv)&&sameRecord(a.dimensions_mm,b.dimensions_mm)&&sameRecord(a.maps,b.maps)
}

// A colour map and a scalar map may reference the same image, but need
// different GPU colour spaces. One cache per colour space avoids aliases.
export function texture(src,color){
  const pool=textures[Number(!!color)]
  let map=pool.get(src)
  if(!map){
    let done
    const ready=new Promise(r=>done=r)
    map=images.load(src,()=>done(),undefined,()=>{map.failed=true;done()})
    if(color)map.colorSpace=T.SRGBColorSpace
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.anisotropy=6
    map.refs=0
    map.ready=ready
    map.release=()=>{
      if(pool.get(src)===map)pool.delete(src)
      map.dispose()
    }
    pool.set(src,map)
  }
  map.refs++
  return map
}
export function disposeFinish(material){
  if(material.released)return
  material.released=true
  material.dispose()
  for(const map of material.maps)if(--map.refs===0)map.release()
}

async function parseObj(raw,data){
  const result=new OBJLoader().parse(new TextDecoder().decode(raw))
  const maps=[],used=new Map()
  function material(m){
    const props=data.materials?.[m.name]
    if(!props)return m
    if(used.has(m.name))return used.get(m.name)
    const item=new T.MeshStandardMaterial({name:m.name,opacity:props.opacity??1,transparent:props.opacity<1})
    if(props.color)item.color.fromArray(props.color)
    if(props.map?.startsWith('data:image/')){
      maps.push(images.loadAsync(props.map).then(map=>{
        map.colorSpace=T.SRGBColorSpace
        map.wrapS=map.wrapT=T.RepeatWrapping
        item.map=map
      }).catch(()=>{}))
    }
    used.set(m.name,item)
    return item
  }
  result.traverse(child=>{
    if(child.isMesh)child.material=Array.isArray(child.material)?child.material.map(material):material(child.material)
  })
  await Promise.all(maps)
  return result
}
async function load(path,data){
  let result
  if(path)result=(await gltf.loadAsync('assets/'+path)).scene
  else{
    check(data?.data?.startsWith('data:'),'Chybí vložená data modelu.')
    const raw=decode(data.data)
    if(data.ext==='stl')result=new T.Mesh(new STLLoader().parse(raw),new T.MeshStandardMaterial({color:0xbcbab5}))
    else if(data.ext==='obj')result=await parseObj(raw,data)
    else result=(await gltf.parseAsync(raw,'')).scene
  }
  result.traverse(m=>{
    if(m.isMesh)m.castShadow=m.receiveShadow=true
    m.userData={shared:true}
  })
  const box=new T.Box3().setFromObject(result,true)
  const size=box.getSize(new T.Vector3())
  if(![size.x,size.y,size.z].every(n=>Number.isFinite(n)&&n>0)){
    disposeModel(result)
    throw Error('Model nemá objem nebo chybí geometrie.')
  }
  const group=new T.Group()
  group.add(result)
  result.position.sub(box.min)
  return {group,size}
}
export function disposeModel(group){
  const resources=new Set(),images=new Set()
  group.traverse(m=>{
    if(m.geometry)resources.add(m.geometry)
    if(m.skeleton)resources.add(m.skeleton)
    if(!m.material)return
    for(const mat of [m.material].flat()){
      if(!mat||resources.has(mat))continue
      resources.add(mat)
      for(const value of Object.values(mat)){
        if(!value?.isTexture)continue
        resources.add(value)
        if(value.image?.close)images.add(value.image)
      }
    }
  })
  for(const resource of resources)resource.dispose()
  // GLTFLoader decodes embedded images to ImageBitmaps. Texture.dispose()
  // frees the GL allocation only. Close shared bitmaps exactly once as well.
  for(const image of images)image.close()
}
function freeModel(entry){
  if(entry.removed)return
  entry.removed=true
  if(models.get(entry.id)===entry)models.delete(entry.id)
  entry.promise.then(({group})=>disposeModel(group),()=>{})
}
function prune(){
  // Retain a small number of unreferenced catalogue models to make undo fast.
  // Never evict resources still referenced by a scene or thumbnail renderer.
  let inactive=0
  for(const entry of Array.from(models.values()).reverse()){
    if(!entry.refs&&++inactive>3)freeModel(entry)
  }
}
function acquire(id,data,cat){
  const path=cat[id]?.kind==='models'?cat[id].entry:null
  const old=models.get(id)
  if(old&&old.path===path&&(path||old.data===data||
    (old.data?.data===data?.data&&old.data?.ext===data?.ext&&old.data?.materials===data?.materials))){
    return old
  }
  if(old&&!old.refs)freeModel(old)
  const entry={id,path,data,refs:0,release(){
    if(!path||models.get(id)!==entry)freeModel(entry)
    else prune()
  }}
  entry.promise=load(path,data).then(value=>entry.value=value).catch(error=>{
    if(models.get(id)===entry)models.delete(id)
    throw error
  })
  models.set(id,entry)
  return entry
}

export async function model(id,data,cat){
  const entry=acquire(id,data,cat)
  const result=await entry.promise
  prune()
  return result
}
export function attachModel(root,id,data,cat,install){
  const entry=acquire(id,data,cat)
  retain(root,entry)
  if(entry.value){install(entry.value);return Promise.resolve()}
  return entry.promise.then(value=>{
    if(!released(root))install(value)
  })
}
