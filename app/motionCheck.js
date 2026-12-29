import {check,project} from './project.js'
import {call} from './native.js'
import {create} from './furniture.js'
import {checkPanel} from './panelCheck.js'

const next=()=>new Promise(requestAnimationFrame)
const round=n=>Math.round(n*100)/100
function stats(list){
  const a=[...list].sort((a,b)=>a-b)
  const q=f=>round(a[Math.ceil(a.length*f)-1])
  return {count:a.length,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1),over25:a.filter(x=>x>25).length}
}

// Sample actual starts of submitted WebGL paints. Keep GPU readback, setup and
// the pause between gestures out of this interval distribution.
async function measure(view,n,step){
  const starts=[],cpu=[]
  const shadows=view.shadowUpdates
  const paint=view.paint
  view.paint=()=>{
    const t=performance.now(),before=view.frames
    paint()
    if(view.frames!==before){
      starts.push(t)
      cpu.push(performance.now()-t)
    }
  }
  try{
    for(let i=1;i<=n;i++){
      step(i)
      await next()
    }
  }finally{view.paint=paint}
  check(starts.length===n,'Počet snímků při pohybu '+starts.length+' / '+n)
  return {intervalMs:stats(starts.slice(1).map((t,i)=>t-starts[i])),submitMs:stats(cpu),
    shadows:view.shadowUpdates-shadows}
}

function probe(view){
  // Read only between timed runs. This detects a cleared GL buffer, including
  // a black opaque one. It cannot validate the final desktop compositor.
  const thumb=document.createElement('canvas')
  thumb.width=72;thumb.height=48
  const ctx=thumb.getContext('2d',{willReadFrequently:true})
  const gl=view.renderer.getContext()
  return ()=>{
    check(view.canvas.clientWidth&&view.canvas.clientHeight&&
      gl.drawingBufferWidth===Math.floor(view.width*view.ratio)&&
      gl.drawingBufferHeight===Math.floor(view.height*view.ratio),'Rozměry vykreslovací plochy')
    ctx.clearRect(0,0,72,48)
    ctx.drawImage(view.canvas,0,0,72,48)
    const {data}=ctx.getImageData(0,0,72,48)
    let lo=255,hi=0,opaque=0
    for(let i=0;i<data.length;i+=4){
      const y=(data[i]*3+data[i+1]*6+data[i+2])/10
      lo=Math.min(lo,y);hi=Math.max(hi,y)
      if(data[i+3]===255)opaque++
    }
    check(opaque===72*48&&hi-lo>15,'Prázdná nebo průhledná 3D plocha')
    check(!gl.isContextLost()&&gl.getError()===gl.NO_ERROR,'Chyba kontextu WebGL')
  }
}

// Synthetic pointer events have no OS capture token. Only bypass that pair
// of browser calls for the synthetic id in this isolated --check instance.
function pointer(canvas,type,x,y,shiftKey=false){
  const id=16384
  const capture=type==='down'?'setPointerCapture':'releasePointerCapture'
  const original=canvas[capture]
  if(type!=='move')canvas[capture]=token=>{if(token!==id)original.call(canvas,token)}
  try{
    canvas.dispatchEvent(new PointerEvent('pointer'+type,{pointerId:id,pointerType:'mouse',
      clientX:x,clientY:y,buttons:type==='up'?0:1,button:0,shiftKey,isPrimary:true,bubbles:true,cancelable:true}))
  }finally{if(type!=='move')delete canvas[capture]}
}

async function cameraCheck({view,action,delay},verify){
  const {canvas,controls}=view
  await action('3d')
  await action('camera:home')
  await action('walls:auto')
  await next();await next()
  const wallMask=()=>view.room.children.filter(m=>m.visible&&m.userData.wall!==undefined).map(m=>m.userData.wall)
  const initial=wallMask()
  const r=canvas.getBoundingClientRect()
  const pt=[r.left+r.width*.61,r.top+r.height*.46].map(Math.round)
  const zoom=[]
  let radius=controls.getDistance()
  for(const deltaY of [-120,-12000,120,12000]){
    const anchor=view.floor({clientX:pt[0],clientY:pt[1]})
    canvas.dispatchEvent(new WheelEvent('wheel',{clientX:pt[0],clientY:pt[1],deltaY,bubbles:true,cancelable:true}))
    await next()
    const after=view.floor({clientX:pt[0],clientY:pt[1]})
    const ratio=controls.getDistance()/radius
    check((ratio-1)*deltaY>0&&Math.abs(1-ratio)<.09,'Neomezený nebo nefunkční zoom')
    check(anchor&&after&&Math.hypot(anchor[0]-after[0],anchor[1]-after[1])<.01,'Bod pod kurzorem při zoomu '+anchor+' → '+after)
    zoom.push(round(ratio))
    radius=controls.getDistance()
  }
  await action('camera:home')
  await next();await next()
  const x=r.left+20,y=r.top+r.height-35
  pointer(canvas,'down',x,y)
  check(view.start?.empty&&view.motion.interacting,'Zahájení otáčení kamery')
  const minY=[]
  const orbit=await measure(view,96,i=>{
    const f=i/96
    pointer(canvas,'move',x+f*r.width*.82,y-r.height*.55*Math.sin(f*Math.PI))
    minY.push(view.camera.position.y)
  })
  pointer(canvas,'up',x+.82*r.width,y)
  await delay(180)
  await next()
  check(Math.min(...minY)>=12-.001&&Math.min(...minY)<12.01,'Omezení pohledu pod podlahou')
  check(!view.motion.interacting&&!view.start,'Ukončení otáčení kamery')
  const walls=wallMask()
  check(walls.length&&walls.join()!==initial.join(),'Změna viditelnosti stěn při otočení')
  check(orbit.shadows<48,'Zbytečné změny stínů při otáčení')
  verify()
  await action('walls:off');await next()
  check(wallMask().length===0,'Skryté stěny')
  await action('walls:all');await next()
  check(wallMask().length===4,'Viditelné stěny')
  await action('walls:auto');await next()
  check(wallMask().join()===walls.join(),'Automatická viditelnost po uvolnění')
  return {orbit,minEyeY:round(Math.min(...minY)),zoom,initial,walls}
}

async function dragCheck({view,action,state},first,verify){
  await action('split')
  await action('camera:top')
  await next();await next()
  const {canvas,camera}=view
  const r=canvas.getBoundingClientRect()
  const group=view.cache.get(first.id).group
  const pos=group.position.clone()
  pos.x+=first.w/2;pos.z+=first.d/2;pos.y+=first.h
  pos.project(camera)
  const x=r.left+(pos.x+1)*r.width/2,y=r.top+(1-pos.y)*r.height/2
  pointer(canvas,'down',x,y)
  check(view.start?.id===first.id&&!view.controls.enabled,'Zachycení vybrané skříňky')
  const drag=await measure(view,48,i=>{
    for(let j=2;j>=0;j--)pointer(canvas,'move',x+6+2*i-j*.6,y+i,true)
  })
  const before=group.position.clone(),shadows=view.shadowUpdates
  pointer(canvas,'up',x+102,y+48,true)
  await next()
  const moved=state().p.objects[0]
  check(!view.start&&view.controls.enabled&&moved.x>first.x&&moved.y>first.y,'Dokončení pohybu ve 3D')
  check(before.distanceTo(group.position)<.01&&group.position.x===moved.x&&group.position.z===moved.y,'Poloha po puštění myši')
  check(view.shadowUpdates>shadows,'Aktualizace stínů po přesunu')
  verify()
  await action('undo');await next()
  const original=state().p.objects[0]
  check(original.x===first.x&&original.y===first.y&&group.position.x===first.x&&group.position.z===first.y,'Zpět po tažení')
  await action('redo');await next()
  check(group.position.x===moved.x&&group.position.z===moved.y,'Opakovat přesun')
  verify()
  return {...drag,dx:moved.x-first.x,dy:moved.y-first.y}
}

async function checkOverview({start,view,action,state}){
  const doc=project(12000,12000)
  for(let i=0;i<100;i++)doc.objects.push(create('drawers',{w:600,x:120+i%10*1100,y:120+Math.floor(i/10)*1100}))
  const id=doc.objects[22].id
  start(doc,[id])
  await action('split')
  await next()
  const plan=document.getElementById('plan')
  const row=plan.querySelector('[data-id="'+id+'"]')
  const layer=row.parentElement,order=Array.from(layer.children),before=row.getScreenCTM()
  view.ui.drag(id,[90,60],true)
  await next()
  const after=row.getScreenCTM()
  check(row.closest('.movingRows')&&Math.abs(after.e-before.e-90*before.a)<1&&
    Math.abs(after.f-before.f-60*before.d)<1,'Souřadnice přetahované vrstvy')
  view.ui.cancel()
  check(order.every((el,i)=>layer.children[i]===el)&&!document.querySelector('.movingRows'),'Pořadí po zrušení přesunu')
  view.ui.drag(id,[80,90],true)
  view.ui.drop()
  check(state().p.objects[22].x===doc.objects[22].x+80&&!document.querySelector('.movingRows'),'Potvrzení ve velkém projektu')
  await action('front')
  await next()
  const detail=document.getElementById('sheet').querySelector('[data-id="'+id+'"]')
  check(detail.querySelectorAll('polygon').length>1,'Plný nárys zachoval detail dílců')
  return true
}

export async function checkMotion(ctx){
  const {view,start,action,delay}=ctx
  await view.ready()
  const panel=await checkPanel(ctx)
  const p=project(6000,4600)
  const first=create('drawers',{x:1200,y:1400})
  p.objects=[first]
  for(let i=0;i<8;i++)p.objects.push(create('base',{x:i*700,y:120}))
  start(p,[first.id])
  view.setQuality('high')
  await view.ready()
  await delay(300)
  let checks=0
  const read=probe(view)
  const verify=()=>{read();checks++}
  verify()
  const camera=await cameraCheck(ctx,verify)
  const drag=await dragCheck(ctx,first,verify)
  await action('camera:home')
  for(let i=0;i<8;i++){
    await action(i%2?'front':'plan')
    await call('resize',[1250+23*i,730+11*i])
    await next()
    await action(i%2?'split':'3d')
    await next();await next()
    verify()
  }
  check(await call('inspect','motion'),'Snímek okna')
  const overview=await checkOverview(ctx)
  return call('finish',{ok:true,panel,camera,drag,glChecks:checks,overview})
}
