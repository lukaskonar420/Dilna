import * as T from 'three'
import {Factory,dispose} from './meshes.js'
import {preview,esc} from './drawing.js'
import {members} from './templates.js'
import {check,rad} from './project.js'

// One short-lived context for a whole batch of previews. Never resize or
// reconfigure the interactive canvas when the catalogue is displayed.
let renderer,releaseTimer,tail=Promise.resolve()
const thumbnails=new WeakMap(),pending=new WeakMap(),observers=new WeakMap()
const urlPattern=/^data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/i
function release(){
  if(!renderer)return
  renderer.dispose()
  if(!renderer.getContext().isContextLost())renderer.forceContextLoss()
  renderer=null
}
function getRenderer(){
  clearTimeout(releaseTimer)
  if(renderer?.getContext().isContextLost())release()
  if(!renderer){
    renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:false})
    renderer.setSize(384,256)
    renderer.toneMapping=T.ACESFilmicToneMapping
  }
  return renderer
}
const img=url=>'<img alt="" class="swatch" loading="lazy" draggable="false" src="'+esc(url)+'">'
export function previewMarkup(t){
  if(t.thumbnail&&urlPattern.test(t.thumbnail))return img(t.thumbnail)
  if(thumbnails.has(t))return thumbnails.get(t)
  return '<span class="swatch previewWait" data-preview="'+esc(t.id)+'"></span>'
}

// Capture the frame before yielding. This canvas does not preserve its back
// buffer. Encode the original WebP quality asynchronously, including alpha.
function snapshot(canvas){
  return new Promise((resolve,reject)=>{
    canvas.toBlob(blob=>{
      if(!blob){reject(new Error('Náhled se nepodařilo uložit.'));return}
      const reader=new FileReader()
      reader.onload=()=>resolve(reader.result)
      reader.onerror=()=>reject(reader.error)
      reader.readAsDataURL(blob)
    },'image/webp',.9)
  })
}

// The loaded model cache and PBR images can remain in use by the room long
// after this short-lived renderer is gone. Give this context its own disposable
// handles so no shared object retains a preview renderer's "dispose" callback.
// Vertex arrays and decoded images are immutable here and need no second copy.
function isolate(group,owned){
  const copies=new Map(),finished=new Set()
  function local(source,make=()=>source.clone()){
    if(!copies.has(source)){
      const copy=make()
      copies.set(source,copy)
      owned.add(copy)
    }
    return copies.get(source)
  }
  function geometry(source){
    const copy=source.isInstancedBufferGeometry?new T.InstancedBufferGeometry():new T.BufferGeometry()
    if(source.isInstancedBufferGeometry)copy.instanceCount=source.instanceCount
    for(const key of ['index','attributes','morphAttributes','morphTargetsRelative','groups','boundingBox','boundingSphere','drawRange']){
      copy[key]=source[key]
    }
    return copy
  }
  group.traverse(node=>{
    const shared=node.userData.shared
    if(shared&&node.geometry)node.geometry=local(node.geometry,()=>geometry(node.geometry))
    if(shared&&node.skeleton)node.skeleton=local(node.skeleton)
    if(node.isInstancedMesh)owned.add(node)
    if(!node.material)return
    const finish=material=>{
      if(!material)return material
      const m=shared?local(material):material
      if(finished.has(m))return m
      finished.add(m)
      for(const [key,value] of Object.entries(m)){
        if(value?.isTexture)m[key]=local(value)
      }
      return m
    }
    node.material=Array.isArray(node.material)?node.material.map(finish):finish(node.material)
  })
}

async function capture(engine,scene,camera){
  const {domElement:canvas}=engine
  const gl=engine.getContext()
  // If the driver resets, shader completion is no longer guaranteed. Let the
  // queue advance and discard this context before attempting the next card.
  let lost
  const interrupted=new Promise((_,reject)=>{
    lost=()=>reject(new Error('Vykreslení náhledu bylo přerušeno.'))
    canvas.addEventListener('webglcontextlost',lost)
  })
  try{
    await Promise.race([engine.compileAsync(scene,camera),interrupted])
    check(!gl.isContextLost(),'Vykreslení náhledu bylo přerušeno.')
    engine.render(scene,camera)
    const url=await Promise.race([snapshot(canvas),interrupted])
    check(!gl.isContextLost()&&urlPattern.test(url),'Náhled se nepodařilo uložit.')
    return url
  }finally{
    canvas.removeEventListener('webglcontextlost',lost)
  }
}

async function render(t,cat){
  const scene=new T.Scene(),group=new T.Group()
  const owned=new Set()
  const factory=new Factory(cat,()=>{})
  const objects=members(t)
  factory.p={objects,assets:t.assets||{},materials:t.materials||{}}
  const camera=new T.OrthographicCamera(-1.5,1.5,1,-1,.01,100)
  camera.position.set(3.2,2.3,5.6)
  camera.lookAt(0,0,0)
  camera.updateMatrixWorld()
  const sun=new T.DirectionalLight(0xfff1de,2.35)
  sun.position.set(-2.8,5,4.6)
  const rim=new T.DirectionalLight(0xdcedff,.86)
  rim.position.set(1,2,-3)
  scene.add(group,sun,rim,new T.HemisphereLight(0xfffbf5,0xded3ce,1.54))
  let engine
  try{
    let slice=performance.now()
    for(const o of objects){
      if(o.hidden)continue
      const model=factory.object(o)
      group.add(model)
      if(model.promise)await model.promise
      if(performance.now()-slice>6){
        await new Promise(resolve=>setTimeout(resolve,0))
        slice=performance.now()
      }
    }
    await Promise.all([...factory.materials.values()].map(m=>m.ready))
    if(objects.length===1)group.rotation.y=rad(objects[0].angle)
    const b=new T.Box3().setFromObject(group)
    const center=b.getCenter(new T.Vector3())
    const size=b.applyMatrix4(camera.matrixWorldInverse).getSize(new T.Vector3())
    const scale=1.89/Math.max(size.x/1.5,size.y)
    check(scale>0&&Number.isFinite(scale),'Chybná velikost náhledu šablony.')
    group.scale.setScalar(scale)
    group.position.copy(center).multiplyScalar(-scale)
    isolate(group,owned)
    engine=getRenderer()
    return await capture(engine,scene,camera)
  }finally{
    for(const resource of owned)resource.dispose()
    dispose(group)
    factory.dispose()
    if(engine){
      engine.renderLists.dispose()
      if(engine.getContext().isContextLost())release()
      else releaseTimer=setTimeout(release,15000)
    }
  }
}

export function thumbnail(t,cat,relevant=()=>true){
  if(!pending.has(t)){
    const job=tail.then(()=>relevant()?render(t,cat):null).finally(()=>pending.delete(t))
    tail=job.catch(()=>{})
    pending.set(t,job)
  }
  return pending.get(t)
}

// 1.0 entries have no embedded thumbnails. Generate only visible cards and
// let both the small sidebar and the large gallery share the result.
export function watchPreviews(host,entries,cat){
  observers.get(host)?.disconnect()
  const cells=host.querySelectorAll('[data-preview]')
  if(!cells.length)return
  const byId=new Map(entries.map(t=>[t.id,t]))
  const observer=new IntersectionObserver(changes=>{
    for(const {target,isIntersecting} of changes){
      if(!isIntersecting)continue
      observer.unobserve(target)
      const t=byId.get(target.dataset.preview)
      if(!t)continue
      const show=markup=>{
        thumbnails.set(t,markup)
        if(target.isConnected)target.outerHTML=markup
      }
      if(thumbnails.has(t)){show(thumbnails.get(t));continue}
      thumbnail(t,cat,()=>target.isConnected).then(url=>{
        if(url)show(img(url))
        else if(target.isConnected)observer.observe(target)
      }).catch(()=>{
        let fallback='<span class="swatch previewError">Bez náhledu</span>'
        try{if(t.item&&!t.item.mesh&&t.item.type!=='model')fallback=preview(t.item)}catch{/* damaged legacy record */}
        show(fallback)
      })
    }
  })
  observers.set(host,observer)
  for(const node of cells)observer.observe(node)
}
