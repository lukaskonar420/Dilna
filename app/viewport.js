import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {TransformControls} from 'three/addons/controls/TransformControls.js'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {OBJExporter} from 'three/addons/exporters/OBJExporter.js'
import {STLExporter} from 'three/addons/exporters/STLExporter.js'
import {Factory,dispose} from './meshes.js'
import {RenderIndex} from './renderIndex.js'
import {ShadowPreview} from './shadowPreview.js'
import {sameFinish,released,releaseGpuHandles} from './renderResources.js'
import {sideIndex} from './renderCuts.js'
import {CameraMotion,refreshWalls} from './cameraMotion.js'
import {beginPointerDrag,pointerDelta} from './dragMotion.js'
import {bounds,edges,world,highest,ridge} from './geometry.js'
import {deg,round} from './project.js'
import {nearest,faceNumber} from './measure.js'
import {base64} from './native.js'

const V=T.Vector3
const v=(x,y,z)=>new V(x,z,y)
const q=id=>document.getElementById(id)
const line=(a,b,c=0xffc276)=>new T.Line(new T.BufferGeometry().setFromPoints([a,b]),new T.LineBasicMaterial({color:c,depthTest:false,transparent:true}))
export class Viewport{
  constructor(el,cat,ui){
    this.el=el;this.cat=cat;this.ui=ui
    this.scene=new T.Scene()
    this.scene.matrixAutoUpdate=false
    this.frames=this.shadowUpdates=this.lastShadow=0
    this.previewShadows=new ShadowPreview()
    this.quality='auto'
    this.effectiveQuality='high'
    this.eco=false
    this.renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,alpha:false})
    const r=this.renderer,canvas=r.domElement
    this.canvas=canvas
    r.setPixelRatio(Math.min(window.devicePixelRatio,1.65))
    r.setClearColor(0x282e37)
    const backdrop=document.createElement('canvas')
    backdrop.width=backdrop.height=512
    const ctx=backdrop.getContext('2d')
    const gradient=ctx.createRadialGradient(256,165,10,256,165,412)
    gradient.addColorStop(0,'#3a414c');gradient.addColorStop(.8,'#242931');gradient.addColorStop(1,'#1d2128')
    ctx.fillStyle=gradient;ctx.fillRect(0,0,512,512)
    this.scene.background=new T.CanvasTexture(backdrop)
    this.scene.background.colorSpace=T.SRGBColorSpace
    r.shadowMap.enabled=true
    r.shadowMap.autoUpdate=false
    this.invalidate=()=>{r.shadowMap.needsUpdate=true;this.draw()}
    r.shadowMap.type=T.PCFShadowMap
    r.toneMapping=T.ACESFilmicToneMapping
    r.toneMappingExposure=.88
    el.prepend(canvas)
    this.paint=()=>{
      if(this.frame)cancelAnimationFrame(this.frame)
      this.frame=0
      if(!this.p||this.lost||!el.clientWidth||!el.clientHeight){this.deferred=true;return}
      this.deferred=false
      if(this.pendingDrag){
        const args=this.pendingDrag
        this.pendingDrag=null
        this.flushingDrag=true
        try{this.ui.drag(...args)}finally{this.flushingDrag=false}
      }
      this.index.flush()
      this.walls()
      const cam=this.camera
      if(cam===this.perspective){
        // Millimetre scenes need enough depth precision at the far side of the room.
        const near=Math.max(.5,Math.min(32,cam.position.distanceTo(this.controls.target)*.004))
        if(cam.near!==near){cam.near=near;cam.updateProjectionMatrix()}
      }
      cam.updateMatrixWorld()
      this.labels()
      const updating=r.shadowMap.enabled&&r.shadowMap.needsUpdate
      if(updating){
        this.previewShadows.cancel()
        this.shadowUpdates++
        this.lastShadow=performance.now()
      }
      r.render(this.scene,cam)
      if(updating&&this.dragged)this.previewShadows.observe(performance.now()-this.lastShadow)
      this.navigation?.refresh()
      this.frames++
    }
    this.draw=()=>{if(!this.frame&&!this.flushingDrag&&!this.lost)this.frame=requestAnimationFrame(this.paint)}
    this.factory=new Factory(cat,this.draw)
    this.cache=new Map()
    this.grid=new T.GridHelper(30000,120,0x69717d,0x505864)
    this.grid.material.transparent=true;this.grid.material.opacity=.35
    this.grid.position.y=-50
    this.highlight=new T.Group();this.measure=new T.Group()
    // Reuse the primary selection's GL program and geometry across picks.
    this.selectionBox=new T.Box3Helper(new T.Box3(),0xffbc68)
    this.selectionBox.userData.shared=true
    this.scene.add(this.grid,this.highlight,this.measure)
    const sun=new T.DirectionalLight(0xfff1de,1.95)
    sun.position.set(2600,5800,4200)
    sun.castShadow=true
    sun.shadow.mapSize.set(2048,2048)
    Object.assign(sun.shadow.camera,{left:-5200,right:5200,bottom:-5200,top:5200,near:100,far:15500})
    sun.shadow.bias=-.00015;sun.shadow.normalBias=3
    sun.shadow.radius=4
    this.sun=sun
    this.scene.add(new T.HemisphereLight(0xfffaf3,0xe3dbcf,1.04),sun,sun.target)
    this.scene.environmentIntensity=.17
    this.perspective=new T.PerspectiveCamera(36,1,1,180000)
    this.ortho=new T.OrthographicCamera(-1,1,1,-1,.1,180000)
    this.camera=this.perspective
    this.controls=new OrbitControls(this.camera,canvas)
    this.controls.addEventListener('change',this.draw)
    this.controls.addEventListener('end',()=>this.ui.camera(this.cameraState()))
    this.controls.minDistance=40;this.controls.maxDistance=85000
    this.controls.minZoom=.002;this.controls.maxZoom=80
    this.motion=new CameraMotion(this.controls,this.draw)
    this.transform=new TransformControls(this.camera,canvas)
    this.transform.setSize(.75)
    this.scene.add(this.transform.getHelper())
    this.transform.addEventListener('change',this.draw)
    this.transform.addEventListener('objectChange',()=>{
      if(this.transform.object){
        this.transform.object.updateMatrix()
        this.index.move(this.transform.object)
        this.moving()
      }
    })
    this.transform.addEventListener('dragging-changed',ev=>{
      this.controls.enabled=!ev.value
      if(!ev.value&&this.transform.object&&!this.aborting){
        const {position,quaternion,userData}=this.transform.object
        // Euler.y folds back beyond ±90 degrees. Recover the actual yaw from
        // the transformed X axis so a 170-degree rotation remains 170 degrees.
        const axis=new V(1,0,0).applyQuaternion(quaternion)
        ui.transform(userData.id,[round(position.x),round(position.z),round(position.y)],round(deg(Math.atan2(axis.z,axis.x))))
      }
    })
    this.ray=new T.Raycaster()
    this.index=new RenderIndex(this.scene,this.ray)
    this.factory.onMove=root=>this.index.move(root)
    this.points=[]
    this.selection=[]
    canvas.addEventListener('webglcontextlost',evt=>{evt.preventDefault();this.contextLost()})
    canvas.addEventListener('webglcontextrestored',()=>this.contextRestored())
    this.tool='select'
    this.wallMode='auto'
    this.dim=true
    canvas.addEventListener('pointerdown',e=>this.down(e),true)
    canvas.addEventListener('pointermove',e=>this.move(e),true)
    canvas.addEventListener('pointerup',e=>this.up(e),true)
    const lost=e=>{if(e.pointerId===this.pointerId)this.interrupt()}
    canvas.addEventListener('pointercancel',lost,true)
    canvas.addEventListener('lostpointercapture',lost)
    window.addEventListener('blur',()=>this.interrupt())
    canvas.addEventListener('contextmenu',e=>{e.preventDefault();if(!this.panned)ui.menu(e,this.pick(e)?.id)})
    canvas.addEventListener('dblclick',e=>{if(this.pick(e)?.id)this.view('selection')})
    new ResizeObserver(()=>this.resize()).observe(el)
  }
  contextLost(){
    this.previewShadows?.cancel()
    this.lost=true
    if(this.frame)cancelAnimationFrame(this.frame)
    this.frame=0
    // Discard the old framebuffer while GL is suspended. Deleting its
    // handles after restoration would use them in a different context.
    const shadow=this.sun.shadow
    shadow.map?.dispose()
    shadow.map=null
    releaseGpuHandles(this.scene,this.factory)
    this.interrupt()
  }
  contextRestored(){
    this.sun.shadow.needsUpdate=true
    this.lost=false
    this.renderer.shadowMap.needsUpdate=true
    this.resize()
    if(!this.deferred)this.draw()
  }
  interrupt(){
    if(this.pointerId==null&&!this.start&&!this.transform.dragging&&!this.motion?.interacting)return
    const editing=this.start?.id||this.transform.dragging
    this.cancelDrag()
    if(editing)this.ui.cancel()
  }
  cancelDrag(){
    this.navigation?.finish()
    const pointer=this.pointerId
    this.pointerId=null
    const active=this.transform.dragging||this.motion?.interacting||this.start?.empty||(pointer!=null&&!this.start?.id)
    if(this.transform.dragging){
      this.aborting=true
      try{
        // A keyboard shortcut can remove the object before pointer release.
        if(this.transform.object)this.transform.reset()
        this.transform.pointerUp(null)
      }finally{this.aborting=false}
    }
    this.start=null;this.pendingDrag=null;this.downAt=null;this.controls.enabled=true
    if(active&&this.canvas){
      // Reconnect both controls in their original order to clear document
      // handlers and tracked pointers when Windows never sends pointerup.
      this.controls.connect(this.canvas)
      this.transform.connect(this.canvas)
      this.motion.end()
      this.canvas.style.cursor=this.tool==='measure'?'crosshair':'default'
    }
    if(pointer!=null&&this.canvas?.hasPointerCapture(pointer))this.canvas.releasePointerCapture(pointer)
  }
  moving(){
    this.dragged=true
    this.syncMarkers()
    // Limit expensive shadow work during drag. The committed transform always
    // invalidates shadows, even if the last preview matched the final value.
    this.previewShadows?.move(this,performance.now())
    this.draw()
  }
  resize(){
    const w=this.el.clientWidth,h=this.el.clientHeight
    if(this.lost){this.deferred=true;return}
    const ratio=Math.min(window.devicePixelRatio,{eco:1,balanced:1.25,high:1.65}[this.effectiveQuality])
    if(!w||!h)return
    if(this.width===w&&this.height===h&&this.ratio===ratio){
      if(this.deferred)this.draw()
      return
    }
    this.width=w;this.height=h;this.ratio=ratio
    this.renderer.setDrawingBufferSize(w,h,ratio)
    this.perspective.aspect=w/h
    this.perspective.updateProjectionMatrix()
    Object.assign(this.ortho,{left:-w/2,right:w/2,top:h/2,bottom:-h/2})
    this.ortho.updateProjectionMatrix()
    // ResizeObserver runs immediately before paint. Fill the new buffer now.
    if(this.room)this.paint()
  }
  economy(value){
    if(value){
      if(this.quality!=='eco')this.previousQuality=this.quality
      this.setQuality('eco')
    }else this.setQuality(this.previousQuality||'auto')
  }
  setQuality(value){
    if(!['auto','high','balanced','eco'].includes(value))throw Error('Neznámá kvalita zobrazení.')
    this.quality=value
    this.adjustQuality()
  }
  adjustQuality(){
    let next=this.quality
    if(next==='auto'){
      const {triangles,meshes}=this.index
      const light=navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=4
      // Hysteresis prevents repeated buffer resizes around scene thresholds.
      const cost=Math.max(triangles/460000,meshes/1250)
      next=cost>(this.eco?2.45:3)?'eco':light||cost>(this.effectiveQuality==='high'?1:.82)?'balanced':'high'
    }
    if(next===this.effectiveQuality)return
    this.effectiveQuality=next
    this.previewShadows.cancel()
    this.eco=next==='eco'
    this.renderer.shadowMap.enabled=!this.eco
    const shadow=this.sun.shadow
    const pixels=next==='high'?2048:1024
    if(shadow.mapSize.x!==pixels||this.eco){
      shadow.map?.dispose();shadow.map=null
      shadow.mapSize.set(pixels,pixels)
    }
    this.resize()
    this.invalidate()
  }
  fitSun(room){
    const {w,d,cx,cy}=bounds(room.points)
    const h=Math.max(...ridge(room).map(p=>p[1]))
    const radius=Math.max(2100,Math.hypot(w,d,h)*.54+room.thick*2)
    const sun=this.sun
    sun.target.position.set(cx,h*.5,cy)
    sun.position.set(2600,5800,4200).setLength(radius*2).add(sun.target.position)
    const cam=sun.shadow.camera
    Object.assign(cam,{left:-radius,right:radius,bottom:-radius,top:radius,near:1,far:radius*3.5})
    cam.updateProjectionMatrix()
  }
  stats(){
    const {meshes,triangles,instances,batches,rayCandidates}=this.index
    const {quality,effectiveQuality,frames,shadowUpdates}=this
    const {memory,render}=this.renderer.info
    return {quality,effectiveQuality,objects:this.index.roots.size,meshes,triangles,instances,batches,rayCandidates,
      geometries:memory.geometries,textures:memory.textures,calls:render.calls,frames,shadowUpdates,
      dragShadowMs:this.eco?null:this.previewShadows.interval(this)}
  }
  cameraState(){
    return {eye:this.camera.position.toArray(),target:this.controls.target.toArray(),zoom:this.camera.zoom,ortho:this.camera===this.ortho,fov:this.perspective.fov}
  }
  view(mode='iso',state=null){
    this.resize()
    const {w,d,cx,cy}=bounds(this.p.room.points)
    const h=Math.max(...ridge(this.p.room).map(p=>p[1]))
    const directions={top:[0,1,.00001],bottom:[0,-1,.00001],front:[0,0,1],back:[0,0,-1],left:[-1,0,0],right:[1,0,0],iso:[.65,.62,1],perspective:[.55,.55,1]}
    let center=v(cx,cy,h*.4),diag=Math.hypot(w,d,h)
    let dir=new V(...(directions[mode]||[.55,.55,1])).normalize()
    let ortho=!['perspective','home','interior'].includes(mode)
    if(mode==='restore'&&state){
      ortho=state.ortho
      this.perspective.fov=state.fov||36
      this.perspective.updateProjectionMatrix()
    }
    if(mode==='selection'){
      const box=new T.Box3()
      for(const id of this.selection)if(this.cache.has(id))box.expandByObject(this.cache.get(id).group)
      if(!box.isEmpty()){center=box.getCenter(new V());diag=box.getSize(new V()).length()*1.35}
      dir.copy(this.camera.position).sub(this.controls.target).normalize()
      ortho=this.camera===this.ortho
    }
    this.camera=ortho?this.ortho:this.perspective
    const cam=this.camera, wpx=this.el.clientWidth||850,hpx=this.el.clientHeight||640
    const aspect=wpx/hpx
    this.controls.object=cam
    this.transform.camera=cam
    cam.position.copy(center).addScaledVector(dir,diag*1.52/Math.min(1,aspect))
    this.controls.target.copy(center)
    cam.zoom=ortho?Math.min(wpx,hpx)/diag:1
    if(mode==='interior'){
      this.controls.target.set(cx-w*.05,h*.46,cy-d*.30)
      cam.position.set(cx+w*.25,h*.54,cy+d*1.19)
      cam.fov=40;cam.updateProjectionMatrix()
    }
    if(mode==='restore'&&state){
      cam.position.fromArray(state.eye)
      this.controls.target.fromArray(state.target)
      cam.zoom=state.zoom
    }
    cam.updateProjectionMatrix()
    this.motion.configure()
    this.controls.update()
    this.ui.camera(this.cameraState())
    this.draw()
  }
  environment(env,loader){
    if(env===this.env)return
    const item=this.cat[env]
    this.env=env
    if(item?.kind!=='hdri'){
      this.sky=null
      this.scene.environment?.dispose()
      this.scene.environment=null
      return
    }
    // Check request identity, not only the id. With A → B → A the original
    // A can finish last, long after the active environment has been assigned.
    const pending=(loader||new HDRLoader()).loadAsync('assets/'+item.entry).then(m=>{
      if(this.sky!==pending){m.dispose();return}
      this.scene.environment?.dispose()
      m.mapping=T.EquirectangularReflectionMapping
      this.scene.environment=m;this.draw()
    }).catch(()=>{
      if(this.sky!==pending)return
      this.env=null
      this.ui.error('Prostředí HDRI se nepodařilo načíst.')
    })
    this.sky=pending
  }
  update(p,selected,part,reset=false,face=null){
    const same=!reset&&this.p===p&&this.mode===this.factory.mode&&!this.dragged
    const previous=this.p?.materials
    const reuse=!reset&&this.mode===this.factory.mode&&this.p!==p
    const finishesChanged=!same&&previous&&previous!==p.materials&&(
      Object.keys(previous).length!==Object.keys(p.materials).length||
      Object.keys(previous).some(k=>!sameFinish(previous[k],p.materials[k])))
    this.face=face
    this.p=p;this.factory.p=p
    this.mode=this.factory.mode
    this.environment(p.render.env)
    if(reset){
      this.previewShadows?.cancel()
      this.previewShadows=new ShadowPreview()
    }
    const s=JSON.stringify(p.room)+this.mode
    let changed=!!this.dragged
    this.dragged=false
    if(s!==this.roomKey||finishesChanged){
      if(this.room){this.scene.remove(this.room);dispose(this.room)}
      this.room=this.factory.room(p.room)
      this.wallEdges=edges(p.room.points)
      this.scene.add(this.room)
      this.room.updateMatrixWorld(true)
      this.room.traverse(m=>m.matrixAutoUpdate=false)
      this.roomKey=s
      this.fitSun(p.room)
      changed=true
    }
    const remove=entry=>{
      const root=entry.group
      this.index.remove(root)
      this.scene.remove(root)
      dispose(root)
      changed=true
    }
    const chosen=this.isolate?new Set(selected):null
    if(!same){
      const alive=new Set(p.objects.map(o=>o.id))
      for(const [id,v] of this.cache)if(!alive.has(id)){
        remove(v);this.cache.delete(id)
      }
    }
    if(!same||this.isolate||this.wasIsolated){
      for(const o of p.objects){
        let entry=this.cache.get(o.id)
        const visible=!o.hidden&&(!chosen||chosen.has(o.id))
        const asset=p.assets[o.asset]
        if(reuse&&!finishesChanged&&entry?.source===o&&entry.asset===asset){
          if(this.factory.position(entry.group,o))changed=true
        }else if(!same||!entry){
          // Exclude placement/group metadata, binary buffers and CAD operation
          // history. A changed CAD buffer is compared separately by identity.
          const {x,y,z,angle,mesh,hidden,wall,link,group:batch,inner,support,spec,...rest}=o
          const hash=JSON.stringify(rest)+this.mode
          if(reset||finishesChanged||!entry||entry.hash!==hash||entry.mesh!==mesh||
            entry.asset?.data!==asset?.data||entry.asset?.ext!==asset?.ext||entry.asset?.materials!==asset?.materials){
            if(entry)remove(entry)
            const group=this.factory.object(o)
            group.visible=visible
            this.scene.add(group)
            this.cache.set(o.id,entry={hash,group,mesh,asset})
            if(!group.loading)this.index.add(group)
            if(group.promise)group.promise.then(()=>{
              if(released(group))return
              this.index.add(group)
              this.adjustQuality()
              this.invalidate()
            }).catch(e=>{if(!released(group))this.ui.error(o.name+' · '+e.message)})
            changed=true
          }else if(this.factory.position(entry.group,o))changed=true
          entry.source=o
        }
        const {group}=entry
        if(group.visible!==visible){
          group.visible=visible
          if(!visible)this.index.remove(group)
          else if(!group.loading)this.index.add(group)
          changed=true
        }
      }
    }
    this.wasIsolated=this.isolate
    if(changed){
      this.index.flush()
      this.factory.trim()
    }
    this.selection=selected
    this.part=part
    if(reset)this.view(p.camera?'restore':'home',p.camera)
    this.mark()
    if(changed){this.adjustQuality();this.invalidate()}
    else this.draw()
  }
  setTool(mode){
    this.tool=mode
    this.points=[]
    dispose(this.measure);this.measure.clear()
    this.canvas.style.cursor=mode==='measure'?'crosshair':'default'
    this.mark();this.draw()
  }
  mark(){
    if(this.patch){this.patch.material.dispose();this.patch=null}
    this.selectionBox.removeFromParent()
    this.markers=[]
    dispose(this.highlight);this.highlight.clear()
    this.transform.detach()
    for(const id of this.selection){
      const entry=this.cache.get(id)
      if(!entry?.group.visible)continue
      const {group,source:o}=entry
      const marker=new T.Group()
      marker.position.copy(group.position);marker.rotation.copy(group.rotation)
      this.highlight.add(marker)
      const size=new V(o.w,highest(o),o.d)
      let mesh
      if(this.part)group.traverse(m=>{if(!mesh&&m.userData.key===this.part)mesh=m})
      if(mesh)mesh.updateWorldMatrix(true,false)
      const box=mesh?new T.Box3().setFromObject(mesh):new T.Box3(new V(),size)
      const helper=this.markers.length?new T.Box3Helper(box,0xffbc68):this.selectionBox
      helper.box=box
      helper.material.depthTest=false;helper.material.transparent=true
      helper.renderOrder=90
      ;(mesh?this.highlight:marker).add(helper)
      this.markers.push({marker,group,mesh,box})
      if(mesh&&o.mesh?.faces?.[this.face]!=null){
        const end=o.mesh.faces[this.face],start=o.mesh.faces[this.face-1]||0
        const pos=mesh.geometry.attributes.position
        const g=new T.BufferGeometry()
        g.setAttribute('position',new T.BufferAttribute(pos.array.slice(start*9,end*9),3))
        const tint=new T.MeshBasicMaterial({color:0xff9926,transparent:true,opacity:.5,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
        this.patch=new T.Mesh(g,tint)
        this.patch.matrixAutoUpdate=false;this.patch.matrix.copy(mesh.matrixWorld)
        this.patch.renderOrder=70
        this.highlight.add(this.patch)
      }
      if(this.selection.length===1&&['translate','rotate'].includes(this.tool)){
        this.transform.attach(group)
        this.transform.setMode(this.tool)
        this.transform.showX=this.transform.showZ=this.tool==='translate'
      }
    }
  }
  syncMarkers(){
    for(const {marker,group,mesh,box} of this.markers){
      marker.position.copy(group.position);marker.rotation.copy(group.rotation)
      if(mesh){mesh.updateWorldMatrix(true,false);box.setFromObject(mesh);if(this.patch){this.patch.matrix.copy(mesh.matrixWorld);this.patch.matrixWorldNeedsUpdate=true}}
    }
  }
  walls(){refreshWalls(this)}
  labels(){
    const holder=q('dimensions')
    const entry=this.cache.get(this.selection[0])
    const o=entry?.source
    const hide=!!(!o||!this.dim||o.hidden)
    if(holder.hidden!==hide)holder.hidden=hide
    if(holder.hidden)return
    // The index flush already applied pending poses. Calling updateMatrix
    // again flags the entire selection subtree dirty on every camera frame.
    const group=entry.group
    let i=0
    const box=(x,y,z,text)=>{
      const p=v(o.mirror?o.w-x:x,y,z).applyMatrix4(group.matrix).project(this.camera)
      let tag=holder.children[i++]
      if(!tag){tag=document.createElement('span');holder.append(tag)}
      const outside=p.z>1||p.z< -1
      if(tag.hidden!==outside)tag.hidden=outside
      if(tag.hidden)return
      const label=round(text)+' mm'
      if(tag.textContent!==label)tag.textContent=label
      const xPx=Math.round((p.x+1)*this.width/2),yPx=Math.round((1-p.y)*this.height/2)
      if(tag.xPx!==xPx||tag.yPx!==yPx){
        tag.xPx=xPx;tag.yPx=yPx
        tag.style.transform='translate('+xPx+'px,'+yPx+'px) translate(-50%,-50%)'
      }
    }
    box(o.w/2,o.d,-110,o.w)
    box(-135,o.d,o.h/2,o.h)
    box(o.w+40,o.d/2,o.h+80,o.d)
  }
  pointer(e){
    this.camera.updateMatrixWorld()
    const b=this.canvas.getBoundingClientRect()
    this.ray.setFromCamera(new T.Vector2((e.clientX-b.left)/b.width*2-1,-(e.clientY-b.top)/b.height*2+1),this.camera)
  }
  floor(e,z=0){
    this.pointer(e)
    const point=this.ray.ray.intersectPlane(new T.Plane(new V(0,1,0),-z),new V())
    return point?[point.x,point.z]:null
  }
  pick(e){
    this.pointer(e)
    const roots=this.index.candidates(this.ray.ray)
    if(this.tool==='measure'){
      this.walls()
      if(this.room.visible)roots.push(...this.room.children.filter(m=>m.visible))
    }
    const hits=this.ray.intersectObjects(roots,true)
    for(const hit of hits){
      let m=hit.object,id,visible=true
      while(m){if(!m.visible)visible=false;if(m.userData.id)id=m.userData.id;m=m.parent}
      if(visible){
        const {geometry:g}=hit.object
        const n=hit.face?.normal
        // Single-material Three meshes report materialIndex 0 for every face.
        const side=n?sideIndex(n.x,n.y,n.z):hit.face?.materialIndex
        const surface=faceNumber(g.measureShape?.mesh?.faces,hit.faceIndex)??side
        return {...hit,id,key:hit.object.userData.key,surface}
      }
    }
  }
  down(e){
    if(this.lost||this.start?.id||this.transform.dragging){e.stopImmediatePropagation();return}
    if(this.pointerId!=null)return
    this.pointerId=e.pointerId
    this.panned=false
    this.downAt=[e.clientX,e.clientY]
    if(e.button!==0||this.transform.axis)return
    const hit=this.pick(e)
    if(this.tool==='measure'){
      this.pointerId=null
      e.stopImmediatePropagation()
      if(hit)this.distance(hit,e)
      return
    }
    if(hit&&e.shiftKey&&hit.object.geometry.measureShape?.mesh&&this.ui.edge?.(hit.id,nearest(hit)?.id)){
      this.pointerId=null;e.stopImmediatePropagation();return
    }
    if(this.tool!=='select'){
      if(hit?.id)this.ui.pick(hit.id,e,hit.key,hit.surface)
      return
    }
    if(!hit){this.start={empty:true};return}
    e.stopImmediatePropagation()
    this.canvas.setPointerCapture(e.pointerId)
    this.controls.enabled=false
    const mmPerPixel=this.camera===this.ortho?1/this.ortho.zoom:
      2*hit.distance*Math.tan(this.camera.fov*Math.PI/360)/(this.height*this.camera.zoom)
    const anchor=beginPointerDrag(hit.point,this.ray.ray,this.camera.getWorldDirection(new V()),mmPerPixel)
    this.start={id:hit.id,anchor}
    if(!(e.shiftKey&&this.selection.includes(hit.id)))this.ui.pick(hit.id,e.shiftKey&&!e.ctrlKey?{altKey:e.altKey}:e,hit.key,hit.surface)
  }
  move(e){
    if(this.pointerId!=null&&this.pointerId!==e.pointerId){
      if(this.start?.id||this.transform.dragging)e.stopImmediatePropagation()
      return
    }
    if(this.downAt&&Math.hypot(e.clientX-this.downAt[0],e.clientY-this.downAt[1])>4)this.panned=true
    const a=this.start
    if(a?.empty||this.transform.dragging)return
    if(a?.id&&this.panned){
      this.pointer(e)
      const delta=pointerDelta(a.anchor,this.ray.ray)
      if(!delta)return
      this.pendingDrag=[a.id,delta,e.shiftKey,a.anchor]
      this.draw()
      a.moved=true
    }else if(!a){const pt=this.floor(e);if(pt)this.ui.coords(pt)}
  }
  up(e){
    if(this.pointerId!=null&&this.pointerId!==e.pointerId){
      if(this.start?.id||this.transform.dragging)e.stopImmediatePropagation()
      return
    }
    this.pointerId=null
    const a=this.start
    if(a?.moved){
      this.move(e)
      if(this.pendingDrag)this.ui.drag(...this.pendingDrag)
      this.pendingDrag=null
    }
    this.start=null;this.downAt=null
    if(!a)return
    this.controls.enabled=true
    if(a.moved)this.ui.drop()
    else if(a.empty&&!this.panned)this.ui.pick(null,e)
  }
  distance(hit,e){
    let pt=hit.point
    if(e.altKey||e.shiftKey){
      const edge=nearest(hit,e.altKey&&!e.shiftKey)
      if(!edge)return
      if(e.shiftKey){
        this.points=[];dispose(this.measure);this.measure.clear()
        const trace=line(edge.points[0],edge.points.at(-1))
        trace.geometry.dispose()
        trace.geometry=new T.BufferGeometry().setFromPoints(edge.points);trace.renderOrder=200
        this.measure.add(trace)
        this.ui.measured((edge.id?'Hrana '+edge.id:'Síť · hrana trojúhelníku')+'  ·  '+round(edge.length)+' mm')
        this.draw();return
      }
      pt=edge.point
    }
    if(this.points.length===3){this.points=[];dispose(this.measure);this.measure.clear()}
    let last=this.points.at(-1)
    this.points.push(pt)
    let msg='Bod 1 · vyberte druhý bod'
    if(last){
      const l=line(last,pt);l.renderOrder=200;this.measure.add(l)
      msg=round(pt.distanceTo(last))+' mm'
      if(this.points.length===3)msg+='  ·  '+round(deg(this.points[0].clone().sub(last).angleTo(pt.clone().sub(last))))+'°'
    }
    this.ui.measured(msg);this.draw()
  }
  async ready(){
    await Promise.all([...this.cache.values()].map(o=>o.group.promise))
    await Promise.all([this.sky,...Array.from(this.factory.materials.values(),m=>m.ready)])
  }
  async export(ext,render=false){
    const source=this.p
    await this.ready()
    if(source!==this.p)throw Error('Návrh se při přípravě změnil. Zopakujte export.')
    this.index.flush()
    this.walls()
    const root=new T.Group()
    const put=m=>{
      if(!m.visible)return
      const o=m.clone()
      o.traverse(child=>{child.userData={};child.layers.set(0)})
      if(render&&m===this.room)o.children.forEach((v,i)=>{if(this.room.children[i]?.userData.ceiling)v.visible=this.p.render.ceiling})
      const hidden=[]
      o.traverse(child=>{if(!child.visible)hidden.push(child)})
      for(const child of hidden)child.removeFromParent()
      root.add(o)
    }
    put(this.room)
    for(const {group} of this.cache.values())put(group)
    root.updateMatrixWorld(true)
    if(ext==='obj')return base64(new TextEncoder().encode(new OBJExporter().parse(root)))
    if(ext==='stl')return base64(new STLExporter().parse(root,{binary:true}).buffer)
    root.scale.setScalar(.001)
    root.updateMatrixWorld(true)
    const binary=await new GLTFExporter().parseAsync(root,{binary:true,onlyVisible:true,maxTextureSize:2048})
    if(source!==this.p)throw Error('Návrh se při přípravě změnil. Zopakujte export.')
    return base64(binary)
  }
  async job(ext,title){
    const state=this.cameraState(),{cx,cy}=bounds(this.p.room.points)
    const ortho=state.ortho?this.el.clientHeight/state.zoom:0
    const binary=await this.export('glb',true)
    const lights=this.p.objects.filter(o=>o.light&&this.cache.get(o.id)?.group.visible).map(o=>{
      const [x,y]=world(o,[o.w/2,o.d/2])
      return {kind:o.light,pos:[x,o.z-8,y],power:o.watts,angle:o.angle,size:[o.w/1000,o.d/1000]}
    })
    return {title,ext,binary,settings:this.p.render,lights,center:[cx,this.p.room.height-100,cy],
      eye:state.eye,target:state.target,fov:state.fov,ortho}
  }
}
