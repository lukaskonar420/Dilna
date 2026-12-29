// Camera directions use Three's Y-up world. Face signs refer to the eye,
// not to the direction of the ray. Reuse a single SVG while the camera moves.
const faces=[
  ['front',2,1,'Čelo','Zepředu'],['back',2,-1,'Záda','Zezadu'],
  ['right',0,1,'Pravá','Zprava'],['left',0,-1,'Levá','Zleva'],
  ['top',1,1,'Shora','Shora'],['bottom',1,-1,'Dno','Zespodu']
]
const rounded=n=>Math.round(n*10)/10
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))

export function cubeFaces(matrix){
  // The columns of the camera's world rotation form its right, up and eye
  // vectors. Orthographically project ±1 corners and cull the rear faces.
  const projected=[]
  const x=[matrix[0]*25,matrix[1]*25,matrix[2]*25]
  const y=[-matrix[4]*25,-matrix[5]*25,-matrix[6]*25]
  for(const [name,i,sign,label,title] of faces){
    const facing=matrix[8+i]*sign
    if(facing<=.01)continue
    const a=(i+1)%3,b=(i+2)%3
    const cx=45+x[i]*sign,cy=45+y[i]*sign
    const point=(u,v)=>rounded(cx+u*x[a]+v*x[b])+' '+rounded(cy+u*y[a]+v*y[b])
    const d='M'+point(-1,-1)+'L'+point(1,-1)+'L'+point(1,1)+'L'+point(-1,1)+'Z'
    // Keep horizontal captions inside their face at grazing angles.
    const area=facing*625
    const fits=k=>Math.abs(y[k])*label.length*2.35+Math.abs(x[k])*5<=area
    projected.push({name,title,d,x:rounded(cx),y:rounded(cy),active:facing>.99999,
      caption:fits(a)&&fits(b)})
  }
  return projected
}

export function pairedProjection(state,height){
  // Match millimetres per screen pixel at the orbit centre instead of
  // moving back to the full-room framing on each projection switch.
  const {eye,target,ortho,zoom,fov}=state
  const delta=eye.map((x,i)=>x-target[i])
  const distance=Math.hypot(...delta)
  if(!height||!distance)return state
  const focal=height/(2*Math.tan(fov*Math.PI/360))
  if(!ortho)return {...state,ortho:true,zoom:clamp(focal*zoom/distance,.002,80)}
  const radius=clamp(focal/zoom,40,85000)
  const pos=target.map((x,i)=>x+delta[i]*radius/distance)
  if(pos[1]<12){
    // A bottom orthographic view may be under the floor. Keep the requested
    // radius and approach the lowest legal perspective angle from that side.
    const h=Math.sqrt(Math.max(0,radius*radius-(12-target[1])**2))
    const horiz=Math.hypot(delta[0],delta[2])
    pos[1]=12
    pos[0]=target[0]+(horiz?h*delta[0]/horiz:0)
    pos[2]=target[2]+(horiz?h*delta[2]/horiz:h)
  }
  return {...state,ortho:false,eye:pos,zoom:1}
}

export function navigationKey(e){
  if(e.ctrlKey||e.metaKey||e.isComposing||e.defaultPrevented)return
  if(e.altKey){
    const step=(e.shiftKey?5:15)*Math.PI/180
    return {ArrowLeft:['rotateLeft',step],ArrowRight:['rotateLeft',-step],
      ArrowUp:['rotateUp',step],ArrowDown:['rotateUp',-step]}[e.key]
  }
  return {home:'camera:home',end:'camera:iso',p:'projection',
    '+':['dollyIn',.9],'-':['dollyOut',.9]}[e.key.toLowerCase()]
}

function caption(projected,matrix){
  const axis=projected.find(f=>f.active)
  if(axis)return axis.title
  const [x,y,z]=[matrix[8],matrix[9],matrix[10]]
  if(Math.abs(x-.65*z)<.001&&Math.abs(y-.62*z)<.001&&z>0)return 'Izometrie'
  return y>.04?'Nadhled':y<-.04?'Podhled':'Vodorovně'
}

export function bindView19(view,host,action){
  const {controls}=view
  host.innerHTML='<svg class="view19Cube" viewBox="0 0 90 90" role="group" aria-label="Směr pohledu">'+
    faces.map(([name,,,label,title])=>'<g data-face="'+name+'" visibility="hidden">'+
      '<path role="button" tabindex="0" data-act="camera:'+name+'" aria-label="'+title+'"><title>'+title+' · tažením otočíte pohled</title></path>'+
      '<text text-anchor="middle" dominant-baseline="central">'+label+'</text></g>').join('')+
    '</svg><button type="button" class="view19Mode" data-act="projection" aria-keyshortcuts="P"><span></span></button>'
  const svg=host.firstElementChild,button=host.lastElementChild
  const nodes=Array.from(svg.children)
  let previous,drag=null,suppress=false
  const refresh=()=>{
    if(host.hidden)return
    const {camera}=view,ortho=!!camera.isOrthographicCamera
    const q=camera.quaternion
    if(previous&&previous.ortho===ortho&&previous.rotation.equals(q))return
    if(!previous)previous={rotation:q.clone(),ortho}
    else {previous.rotation.copy(q);previous.ortho=ortho}
    const matrix=camera.matrixWorld.elements
    const projected=cubeFaces(matrix)
    for(const node of nodes){
      const face=projected.find(f=>f.name===node.dataset.face)
      const visibility=face?'visible':'hidden'
      if(node.getAttribute('visibility')!==visibility)node.setAttribute('visibility',visibility)
      if(!face)continue
      const path=node.firstElementChild,text=node.lastElementChild
      path.setAttribute('d',face.d)
      if(path.getAttribute('aria-pressed')!==String(face.active))path.setAttribute('aria-pressed',String(face.active))
      if(face.caption){
        text.setAttribute('x',face.x)
        text.setAttribute('y',face.y)
      }
      text.style.display=face.caption?'':'none'
    }
    const label=caption(projected,matrix)
    if(button.firstElementChild.textContent!==label)button.firstElementChild.textContent=label
    if(button.dataset.ortho!==String(ortho)){
      button.dataset.ortho=String(ortho)
      button.title=(ortho?'Přepnout na perspektivu':'Přepnout na rovnoběžné zobrazení')+' · P'
      button.setAttribute('aria-label',button.title)
    }
  }
  const enabled=()=>view.p&&!host.hidden&&!view.lost&&controls.enabled&&!view.start&&
    !view.transform.dragging&&!view.motion.interacting&&view.pointerId==null
  function toggleProjection(){
    if(!enabled()||drag)return
    view.view('restore',pairedProjection(view.cameraState(),view.height))
  }
  // Delegate clicks on faces to the editor's existing camera action. A
  // drag accepted by this cube goes through the same orbit and floor limits.
  svg.addEventListener('pointerdown',e=>{
    if(e.button!==0||!enabled()||drag)return
    suppress=false
    const target=e.target
    target.setPointerCapture(e.pointerId)
    drag={target,id:e.pointerId,x:e.clientX,y:e.clientY,moving:false}
  })
  svg.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(!drag.moving){
      if(Math.hypot(dx,dy)<4)return
      drag.moving=true
      suppress=true
      svg.classList.add('orbit')
      controls.dispatchEvent({type:'start'})
    }
    const speed=e.shiftKey ? .002 : .008
    if(dx)controls.rotateLeft(dx*speed)
    if(dy)controls.rotateUp(dy*speed)
    drag.x=e.clientX;drag.y=e.clientY
  })
  function finish(e){
    if(!drag||e?.pointerId!=null&&drag.id!==e.pointerId)return
    const {target,id,moving}=drag
    drag=null
    if(target.hasPointerCapture(id))target.releasePointerCapture(id)
    svg.classList.remove('orbit')
    if(moving)controls.dispatchEvent({type:'end'})
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(event,finish)
  window.addEventListener('blur',finish)
  svg.addEventListener('click',e=>{
    if(suppress){e.preventDefault();e.stopPropagation();suppress=false}
  },true)
  svg.addEventListener('keydown',e=>{
    if((e.key==='Enter'||e.key===' ')&&e.target.dataset.act&&enabled()){
      e.preventDefault()
      action(e.target.dataset.act).catch(view.ui.error)
    }
  })
  window.addEventListener('keydown',e=>{
    const command=navigationKey(e)
    if(!command||drag||!enabled()||e.target.isContentEditable||
      e.target.closest?.('input,textarea,select,dialog,#popup')||document.querySelector('dialog[open]'))return
    e.preventDefault()
    if(typeof command==='string'){
      if(!e.repeat)action(command).catch(view.ui.error)
    }else{
      const [method,delta]=command
      controls.dispatchEvent({type:'start'})
      try{controls[method](delta)}finally{controls.dispatchEvent({type:'end'})}
    }
  })
  view.navigation={refresh,finish,toggleProjection}
  refresh()
  return view.navigation
}
