// Coordinates are in millimetres. The horizontal floor is world Y = 0.
const EYE_FLOOR=12
const QUIET_MS=100
const WALL_DWELL_MS=42
const WALL_HOLD_MS=75
const ZOOM_SPEED=.76

// Keep OrbitControls in charge of all camera movement. Only constrain the
// current gesture. No damping loop or late animation modifies a saved view.
export class CameraMotion{
  constructor(controls,draw){
    this.controls=controls
    this.draw=draw
    this.eye=controls.object.position.clone()
    this.pivot=controls.target.clone()
    controls.rotateSpeed=.4
    controls.zoomToCursor=true
    controls.screenSpacePanning=true
    controls.zoomSpeed=ZOOM_SPEED
    controls.enableDamping=false
    this.start=()=>{
      this.interacting=true
      // OrbitControls measures rotation in turns per viewport height.
      // Do not accelerate unboundedly when the split panel gets very short.
      controls.rotateSpeed=.4*Math.min(1,(controls.domElement?.clientHeight||540)/540)
    }
    this.end=()=>{this.interacting=false;controls.zoomSpeed=ZOOM_SPEED}
    this.change=()=>{
      if(this.interacting)this.lastMotion=performance.now()
      this.guard()
    }
    // A very large wheel delta (for example one page or many coalesced
    // notches) must not teleport the camera. Keep sub-notch trackpad input.
    this.wheel=e=>{
      if(!controls.enabled||!controls.enableZoom||this.interacting)return
      // Orbit and wheel input can arrive in the same display frame. The
      // cursor ray must see the latest orientation, before WebGL renders it.
      controls.object.updateMatrixWorld()
      const pixels=Math.abs(e.deltaY)*(e.deltaMode===1?16:e.deltaMode===2?100:1)
      controls.zoomSpeed=ZOOM_SPEED*Math.min(1,(e.ctrlKey?32:200)/Math.max(1,pixels))
    }
    controls.addEventListener('start',this.start)
    controls.addEventListener('end',this.end)
    controls.addEventListener('change',this.change)
    controls.domElement?.addEventListener('wheel',this.wheel,{capture:true,passive:true})
    this.configure()
  }
  configure(){
    this.cancelSettle()
    this.lastMotion=this.lastWall=-Infinity
    const {object:camera}=this.controls
    if(camera.isPerspectiveCamera)camera.position.y=Math.max(EYE_FLOOR,camera.position.y)
    this.remember()
  }
  remember(){
    const c=this.controls
    this.eye.copy(c.object.position)
    this.pivot.copy(c.target)
    this.radius=this.eye.distanceTo(this.pivot)
    // Vary the limit with orbit distance and target height so the user can
    // still look up at a high shelf. Orthographic plans retain exact axes.
    const ratio=(EYE_FLOOR-this.pivot.y)/Math.max(c.minDistance,this.radius,1e-6)
    c.maxPolarAngle=c.object.isPerspectiveCamera?Math.acos(Math.max(-1,Math.min(1,ratio))):Math.PI
  }
  guard(){
    const {object:camera,target}=this.controls
    const eye=camera.position
    if(camera.isPerspectiveCamera&&eye.y<EYE_FLOOR){
      if(Math.abs(eye.distanceTo(target)-this.radius)>.0001&&this.eye.y>eye.y){
        // Stop a cursor dolly at the floor along the original pointer ray.
        // Clamping just Y would slide the point under the cursor sideways.
        const back=(EYE_FLOOR-eye.y)/(this.eye.y-eye.y)
        eye.lerp(this.eye,back)
        target.lerp(this.pivot,back)
      }else{
        // For a pan, keep the full horizontal travel and the viewing angle.
        target.y+=EYE_FLOOR-eye.y
      }
      eye.y=EYE_FLOOR
      camera.lookAt(target)
      camera.updateMatrixWorld()
    }
    this.remember()
  }
  settle(){
    // An on-demand view receives no more paints once the pointer stops.
    // Schedule just one redraw to settle a held wall even on a silent pause.
    if(this.timer)return
    this.timer=setTimeout(()=>{
      this.timer=0
      this.draw()
    },QUIET_MS+1)
  }
  cancelSettle(){
    if(this.timer)clearTimeout(this.timer)
    this.timer=0
  }
  dispose(){
    this.cancelSettle()
    const c=this.controls
    c.removeEventListener('start',this.start)
    c.removeEventListener('end',this.end)
    c.removeEventListener('change',this.change)
    c.domElement?.removeEventListener('wheel',this.wheel,true)
  }
}

export function refreshWalls(view,now=performance.now()){
  const {room,camera,controls,renderer,motion,wallMode}=view
  const pos=camera.position,target=controls.target,ortho=camera===view.ortho
  const x=pos.x-target.x,y=pos.z-target.z,length=Math.hypot(x,y)
  const overhead=ortho&&length<Math.abs(pos.y-target.y)*.0005
  const moving=motion&&wallMode==='auto'&&now-motion.lastMotion<QUIET_MS
  const margin=ortho?length*.035:Math.min(225,Math.max(35,pos.distanceTo(target)*.017))
  let deferred=false,changed=false
  for(const m of room.children){
    const data=m.userData
    // Let users inspect the underside of a cabinet in orthographic views.
    // The explicit all-walls setting keeps the complete room envelope.
    if(data.floor){
      const visible=!(ortho&&pos.y<0&&pos.y<target.y&&wallMode!=='all')
      if(m.visible!==visible){m.visible=visible;renderer.shadowMap.needsUpdate=true}
    }
    if(data.ceiling&&m.visible!==!!view.roof){
      m.visible=!!view.roof
      renderer.shadowMap.needsUpdate=true
    }
    if(data.wall===undefined)continue
    const e=view.wallEdges[data.wall]
    const d=(ortho?x:pos.x-e.a[0])*e.n[0]+(ortho?y:pos.z-e.a[1])*e.n[1]
    const visible=wallMode==='all'||(wallMode==='auto'&&(overhead||d>=-1e-6))
    if(moving&&data.auto!==undefined&&visible!==m.visible){
      data.pendingWall??=now
      // Ignore a short excursion across a corner. Apply all stable changes
      // together so a single crossing need not flip walls on adjacent frames.
      if(Math.abs(d)<margin||now-data.pendingWall<WALL_DWELL_MS||now-motion.lastWall<WALL_HOLD_MS){
        deferred=true
        continue
      }
    }
    data.pendingWall=undefined
    data.auto=wallMode==='auto'?visible:undefined
    if(m.visible!==visible){m.visible=visible;changed=true}
  }
  if(changed){
    renderer.shadowMap.needsUpdate=true
    if(motion)motion.lastWall=now
  }
  if(deferred)motion.settle()
  else motion?.cancelSettle()
  room.visible=!view.isolate
}
