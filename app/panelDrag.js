// Stay inside the WebEngine page. A native drag leaves pointer capture, asks
// the OS for a separate bitmap and can be rejected by the host window.
export function bindCardDrag(cards,drop){
  const doc=cards.ownerDocument,win=doc.defaultView
  let active=false,blockClick=false
  cards.addEventListener('click',e=>{
    if(!blockClick||!e.detail)return // keyboard activation is still a click
    blockClick=false
    e.preventDefault()
    e.stopImmediatePropagation()
  },true)
  cards.addEventListener('pointerdown',e=>{
    if(active||e.button!==0||e.isPrimary===false)return
    blockClick=false
    const card=e.target.closest('button[data-key]')
    if(!card||card.disabled)return
    const index=Number(card.dataset.key)
    const {pointerId:id,clientX:x,clientY:y}=e
    const threshold=e.pointerType==='touch'?10:6
    const moved=event=>Math.hypot(event.clientX-x,event.clientY-y)>=threshold
    const scope=new AbortController(),options={capture:true,signal:scope.signal}
    let ghost,maxX,maxY
    const finish=(cancelled=true)=>{
      scope.abort()
      active=false
      blockClick=!!cancelled||!!ghost
      ghost?.remove()
      if(card.hasPointerCapture(id))card.releasePointerCapture(id)
    }
    const cancel=event=>{if(event.pointerId===id)finish()}
    const indicate=event=>{
      if(!ghost){
        maxX=Math.max(0,win.innerWidth-220)
        maxY=Math.max(0,win.innerHeight-42)
        ghost=doc.createElement('div')
        ghost.className='cardDrag'
        ghost.textContent=card.title
        ghost.setAttribute('aria-hidden','true')
        doc.body.append(ghost)
      }
      const dx=Math.min(maxX,event.clientX+14)
      const dy=Math.min(maxY,event.clientY+12)
      ghost.style.transform='translate3d('+dx+'px,'+dy+'px,0)'
    }
    card.setPointerCapture(id)
    active=true
    doc.addEventListener('pointermove',event=>{
      if(event.pointerId!==id)return
      if(!event.buttons||!card.isConnected){finish();return}
      if(ghost||moved(event))indicate(event)
    },options)
    doc.addEventListener('pointerup',event=>{
      if(event.pointerId!==id)return
      const dragged=!!ghost||moved(event)
      finish(false)
      if(!dragged)return
      blockClick=true
      event.preventDefault()
      const {clientX,clientY,shiftKey,ctrlKey,altKey}=event
      const target=doc.elementFromPoint(clientX,clientY)
      if(!card.isConnected||!target?.closest('#workspace')||target.closest('[data-act]'))return
      drop(index,{target,clientX,clientY,shiftKey,ctrlKey,altKey})
    },options)
    doc.addEventListener('lostpointercapture',cancel,options)
    doc.addEventListener('pointercancel',cancel,options)
    doc.addEventListener('visibilitychange',finish,options)
    win.addEventListener('blur',finish,{signal:scope.signal})
    doc.addEventListener('keydown',event=>{
      if(event.key!=='Escape')return
      event.preventDefault()
      event.stopImmediatePropagation()
      finish()
    },options)
  })
}
