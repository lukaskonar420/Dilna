// Preserve the world point under the cursor across a wheel step.
export function zoomBox([x,y,w,h],[a,b],k){
  return [a+(x-a)*k,b+(y-b)*k,w*k,h*k]
}
export class SheetNavigation{
  frames=new Map()
  constructor(host,mode){
    this.host=host;this.key=mode
    host.addEventListener('wheel',e=>{
      const svg=this.svg()
      if(!svg)return
      e.preventDefault()
      const box=this.frame()
      const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse())
      const factor=Math.exp(Math.max(-.35,Math.min(.35,e.deltaY*.0017)))
      if(box[2]*factor>200000||box[2]*factor<15)return
      this.show(zoomBox(box,[pt.x,pt.y],factor))
    },{passive:false})
    host.addEventListener('pointerdown',e=>{
      if(e.button!==1||!this.svg())return
      e.preventDefault();e.stopImmediatePropagation()
      host.setPointerCapture(e.pointerId)
      host.style.cursor='grabbing'
      this.pan={x:e.clientX,y:e.clientY,view:this.frame(),scale:this.svg().getScreenCTM().a}
    },true)
    host.addEventListener('pointermove',e=>{
      if(!this.pan)return
      e.stopImmediatePropagation()
      const {x,y,view:[a,b,w,h],scale}=this.pan
      this.show([a-(e.clientX-x)/scale,b-(e.clientY-y)/scale,w,h])
    },true)
    const stop=e=>{
      if(!this.pan)return
      this.pan=null;host.style.cursor=''
      e.stopImmediatePropagation()
    }
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])host.addEventListener(ev,stop,true)
    host.addEventListener('dblclick',e=>{if(!e.target.closest('[data-id],[data-vertex],[data-point]'))this.reset()})
  }
  svg(){return this.host.querySelector('#sheet svg')}
  frame(){
    const {x,y,width,height}=this.svg().viewBox.baseVal
    return [x,y,width,height]
  }
  show(frame){
    this.frames.set(this.key(),frame)
    this.svg()?.setAttribute('viewBox',frame.join(' '))
  }
  apply(){
    const frame=this.frames.get(this.key())
    const svg=this.svg()
    if(svg&&!svg.dataset.defaultBox)svg.dataset.defaultBox=svg.getAttribute('viewBox')
    if(frame)this.show(frame)
  }
  reset(){
    this.frames.delete(this.key())
    const svg=this.svg()
    if(svg?.dataset.defaultBox)svg.setAttribute('viewBox',svg.dataset.defaultBox)
  }
}
