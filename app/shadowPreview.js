// Adapt only the drag preview. Camera wall transitions, final placements and
// exports keep the chosen resolution and their own immediate invalidation.
export class ShadowPreview{
  constructor(){
    this.pressure=0
    this.timer=0
  }
  interval(view){
    const large=view.effectiveQuality==='balanced'||view.index.meshes>700||view.index.triangles>350000
    const base=large?80:32
    if(view.quality!=='auto')return base
    return Math.min(140,base+(this.pressure>=6?60:this.pressure>=3?30:0))
  }
  observe(ms){
    // Measure real render submission time, including GPU back-pressure.
    // A single shader compile is insufficient to throttle the next drag.
    const step=ms>12?2:ms>8?1:ms<5?-1:0
    this.pressure=Math.max(0,Math.min(8,this.pressure+step))
  }
  move(view,now){
    if(view.eco||view.lost)return
    const interval=this.interval(view)
    if(now-view.lastShadow>=interval){
      this.cancel()
      view.renderer.shadowMap.needsUpdate=true
    }else if(!this.timer&&!view.renderer.shadowMap.needsUpdate){
      // The pointer can stop without being released. Complete its shadow
      // even though the renderer normally sleeps until the next event.
      this.timer=setTimeout(()=>{
        this.timer=0
        if(view.dragged&&!view.lost&&!view.eco)view.invalidate()
      },Math.ceil(interval-now+view.lastShadow))
    }
  }
  cancel(){
    if(this.timer)clearTimeout(this.timer)
    this.timer=0
  }
}
