import * as T from 'three'
import {check,project} from './project.js'
import {create,pieces} from './furniture.js'
import {customProduct} from './builder-model.js'
import {design} from './catalog.js'
import {call,decode} from './native.js'

const next=()=>new Promise(requestAnimationFrame)
const now=()=>performance.now()
const round=n=>Math.round(n*100)/100
const field=k=>document.querySelector('#inspector [data-field="'+k+'"]')
function change(k,v){
  const node=field(k)
  check(node,'Chybí pole '+k)
  node.value=String(v)
  node.dispatchEvent(new Event('change',{bubbles:true}))
}

function describe(samples){
  const sorted=[...samples].sort((a,b)=>a-b)
  const q=f=>round(sorted[Math.ceil(sorted.length*f)-1])
  return {count:samples.length,median:q(.5),p95:q(.95),p99:q(.99),max:q(1),
    over25:samples.filter(x=>x>25).length,over50:samples.filter(x=>x>50).length}
}

function room(large){
  const cols=large?12:4,rows=large?12:3
  const p=project(cols*900+400,rows*1080+400)
  for(let i=0;i<cols*rows;i++)p.objects.push(create(i%4?'base':'drawers',{
    x:140+i%cols*900,y:140+Math.floor(i/cols)*1080,w:640,mat:i%3?'night':'chalk'}))
  const {x,y}=p.objects.at(-1)
  p.objects[p.objects.length-1]=customProduct('shelves',{x,y,w:720})
  return p
}

async function settle(view){
  await view.ready()
  await next()
  view.paint()
  await next()
}

// GPU readback is deliberately outside timed runs. This samples WebGL output,
// not the assembled Windows desktop. Test presentation separately in live QA.
function createProbe(view){
  const thumb=document.createElement('canvas')
  thumb.width=72;thumb.height=48
  const ctx=thumb.getContext('2d',{willReadFrequently:true})
  const gl=view.renderer.getContext()
  return ()=>{
    check(view.canvas.clientWidth&&view.canvas.clientHeight&&!gl.isContextLost(),'Neaktivní 3D pohled')
    ctx.clearRect(0,0,72,48)
    ctx.drawImage(view.canvas,0,0,72,48)
    const {data}=ctx.getImageData(0,0,72,48)
    let lo=255,hi=0
    for(let i=0;i<data.length;i+=4){
      const y=(3*data[i]+6*data[i+1]+data[i+2])/10
      lo=Math.min(lo,y);hi=Math.max(hi,y)
      check(data[i+3]===255,'Průhledný snímek')
    }
    check(hi-lo>20,'Prázdný snímek')
    const error=gl.getError()
    check(error===gl.NO_ERROR,'WebGL chyba '+error)
    return data
  }
}

function event(canvas,name,trigger){
  return new Promise((resolve,reject)=>{
    const expired=setTimeout(()=>{
      canvas.removeEventListener(name,done)
      reject(Error('Vypršel čas pro '+name))
    },12000)
    function done(){clearTimeout(expired);resolve()}
    canvas.addEventListener(name,done,{once:true})
    try{trigger()}catch(e){
      clearTimeout(expired)
      canvas.removeEventListener(name,done)
      reject(e)
    }
  })
}

async function recovery(ctx,probe){
  const {view,start,action,delay,state}=ctx
  const gl=view.renderer.getContext(),canvas=view.canvas
  const ext=gl.getExtension('WEBGL_lose_context')
  if(!ext)return {status:'unsupported'}
  const p=room(false),o=p.objects[1]
  start(p,[o.id])
  await action('3d')
  await action('camera:top')
  await settle(view)
  const before=probe()
  const b=canvas.getBoundingClientRect()
  const point=new T.Vector3(o.x+o.w*.41,o.z+o.h,o.y+o.d*.31).project(view.camera)
  const clientX=b.left+(point.x+1)*b.width/2,clientY=b.top+(1-point.y)*b.height/2
  const pointerId=29018
  const send=(type,dx)=>canvas.dispatchEvent(new PointerEvent(type,{pointerId,clientX:clientX+dx,clientY,
    button:0,buttons:1,shiftKey:true,pointerType:'mouse',isPrimary:true,cancelable:true,bubbles:true}))
  // A synthetic pointer has no OS token. Use the actual selection and drag
  // handlers, except for browser capture of this single synthetic pointer.
  const capture=canvas.setPointerCapture
  canvas.setPointerCapture=id=>{if(id!==pointerId)capture.call(canvas,id)}
  try{send('pointerdown',0)}finally{delete canvas.setPointerCapture}
  check(view.start?.id===o.id,'Před přerušením chybí vybraná skříňka')
  send('pointermove',47)
  await next()
  const group=view.cache.get(o.id).group
  check(group.position.x!==o.x&&state().p.objects[1].x===o.x,'Chybí živý náhled před výpadkem')
  const t=now()
  await event(canvas,'webglcontextlost',()=>ext.loseContext())
  check(view.lost&&gl.isContextLost(),'Nezachycený výpadek WebGL')
  const loss=gl.getError()
  check(loss===gl.CONTEXT_LOST_WEBGL||loss===gl.NO_ERROR,'Neočekávaná chyba WebGL při výpadku '+loss)
  check(!view.start&&!view.pendingDrag&&view.controls.enabled&&group.position.x===o.x,
    'Nedokončený tah se po výpadku nevrátil zpět')
  const frames=view.frames
  // Restore from a later task, after preventDefault() and native cleanup.
  await delay(250)
  check(view.frames===frames,'Vykreslení během výpadku')
  await event(canvas,'webglcontextrestored',()=>ext.restoreContext())
  await settle(view)
  const after=probe()
  let delta=0
  for(let i=0;i<before.length;i++)delta+=Math.abs(after[i]-before[i])
  delta=round(delta/before.length)
  check(!view.lost&&view.frames>frames&&view.sun.shadow.map&&delta<16,'Chyba obrazu po obnově WebGL · '+delta)
  check(view.pick({clientX,clientY})?.id===o.id,'Po obnově nelze vybrat objekt')
  return {status:'restored',msIncludingPause:round(now()-t),meanChannelDifference:delta,dragRolledBack:true}
}

async function cadCycle(ctx,probe){
  const {view,build,start,action,state}=ctx
  const p=await design(build)
  start(p,[p.objects[0].id])
  const part=()=>state().p.objects[0]
  const volumes=[part().mesh.volume]
  for(const height of [52,49,46]){
    await action('editCAD')
    const initial=Number(field('s.h')?.value)
    change('s.h',height)
    await action('undo')
    check(Number(field('s.h')?.value)===initial,'Zpět ve skice')
    await action('redo')
    check(Number(field('s.h')?.value)===height,'Opakovat ve skice')
    await action('build')
    await action('simple')
    await settle(view)
    probe()
    check(part().spec.h===height&&part().mesh.volume>0&&part().mesh.volume<volumes.at(-1),'Objem po přepočtu CAD')
    volumes.push(part().mesh.volume)
    await action('undo')
    check(part().spec.h===initial,'Zpět po přepočtu CAD')
    await action('redo')
    check(part().spec.h===height,'Opakovat po přepočtu CAD')
  }
  await action('isolate')
  await settle(view)
  const data=decode(await view.export('stl'))
  const triangles=new DataView(data).getUint32(80,true)
  check(triangles>0&&triangles===view.stats().triangles,'Rozdíl mezi sítí CAD a STL')
  return {volumes:volumes.map(round),triangles}
}

async function edits(ctx,pass){
  const {view,action,state,pick}=ctx
  const one=()=>state().p.objects[0]
  const {id,x,y,w,angle}=one()
  await action('room')
  const height=state().p.room.height
  change('room.height',height+pass*30)
  check(state().p.room.height===height+pass*30,'Výška místnosti')
  await action('undo')
  check(state().p.room.height===height,'Zpět po úpravě místnosti')
  await action('simple')
  await action('split')
  const shelves=()=>state().p.objects.at(-1)
  pick(shelves().id,{force:true})
  const count=pieces(shelves()).length
  const meshes=view.index.meshes
  change('o.params.0.value',7)
  check(pieces(shelves()).length===count+2&&view.index.meshes===meshes+2,'Parametrický počet polic')
  await action('undo')
  check(pieces(shelves()).length===count&&view.index.meshes===meshes,'Obnovení počtu polic')
  pick(id,{force:true})
  change('o.w',w+10*pass)
  check(one().w===w+10*pass,'Šířka skříňky')
  await action('undo')
  check(one().w===w,'Obnovení šířky')
  await action('rotate')
  check(one().angle===(angle+90)%360,'Natočení skříňky')
  await action('undo')
  await action('redo')
  check(one().angle===(angle+90)%360,'Historie otočení')
  await action('undo')
  check(one().angle===angle&&one().x===x&&one().y===y,'Zpět po otočení')
  await action('hide')
  check(!view.cache.get(id).group.visible,'Skrytí')
  await action('undo')
  check(view.cache.get(id).group.visible,'Obnovení viditelnosti')
  pick(id,{force:true})
  await action('isolate')
  await next()
  check(view.stats().objects===1&&!view.room.visible,'Izolace')
  await action('isolate')
  await action('front')
  await next()
  await action('plan')
  await next()
  await action('split')
  await action('camera:top')
  await action('projection')
  check(view.camera===view.perspective,'Perspektiva')
  await action('projection')
  check(view.camera===view.ortho,'Rovnoběžný pohled')
  await action('camera:home')
  await action('walls:auto')
}

function sample(view){
  const {geometries,textures,objects,meshes,instances,batches}=view.stats()
  return {objects,meshes,instances,batches,geometries,textures,
    pooled:view.factory.geometries.size,materials:view.factory.materials.size,
    programs:view.renderer.info.programs.length,heapMiB:round((performance.memory?.usedJSHeapSize||0)/1048576)}
}

function checkGrowth(samples){
  // Compare identical scenes at the same camera pose, with the same shading history.
  const spread={}
  for(const [key,limit] of Object.entries({objects:0,meshes:0,instances:0,batches:0,pooled:0,materials:0,
    geometries:10,textures:6,programs:8})){
    const values=samples.map(s=>s[key])
    spread[key]=Math.max(...values)-Math.min(...values)
    check(spread[key]<=limit,'Růst počtu prostředků '+key+' · '+values.join(', '))
  }
  return spread
}

async function gesture(view,n,step,result){
  // Measure the intervals between actual paint starts, not between input
  // events. Include slow frames. Do not mix in pauses between gestures.
  const paint=view.paint
  let previous,count=0
  view.paint=()=>{
    const t=now(),before=view.frames
    paint()
    if(view.frames!==before){
      count++
      if(previous!=null)result.push(t-previous)
      previous=t
    }
  }
  try{
    for(let i=1;i<=n;i++){
      step(i)
      await next()
    }
  }finally{view.paint=paint}
  check(count>=n,'Nedokončené snímky '+count+' / '+n)
}

async function exercise(ctx,large,pass,result,probe){
  const {start,view,state,pick,action}=ctx
  const p=room(large),item=p.objects[0]
  start(p,[item.id])
  await action('split')
  const variant=large?'texture':['solid','wire','xray'][pass%3]
  if(!large){
    await action('shading:'+variant)
    await settle(view)
    await action('shading:texture')
  }
  await edits(ctx,pass)
  for(let i=1;i<=6;i++)pick(p.objects[i].id,{force:true})
  pick(item.id,{force:true})
  await settle(view)
  probe()
  const c=view.controls
  c.dispatchEvent({type:'start'})
  try{
    await gesture(view,120,i=>c.rotateLeft(i<=60 ? .008 : .039),result.orbit)
  }finally{c.dispatchEvent({type:'end'})}
  await action('camera:home')
  await settle(view)
  const root=view.cache.get(item.id).group
  const baseline=root.position.clone()
  view.ui.drag(item.id,[60,90],true)
  await next()
  check(root.position.distanceTo(baseline)>60,'Náhled posunu')
  view.ui.cancel()
  await next()
  check(root.position.distanceTo(baseline)<.01,'Zrušení náhledu')
  await gesture(view,60,i=>view.ui.drag(item.id,[i*2,i*3],true),result.drag)
  view.ui.drop()
  const first=()=>state().p.objects[0]
  check(first().x===item.x+120&&first().y===item.y+180,'Potvrzení tahu')
  await action('undo')
  await action('redo')
  check(first().x===item.x+120&&first().y===item.y+180,'Opakování tahu')
  await action('undo')
  await settle(view)
  check(root.position.distanceTo(baseline)<.01&&!view.start&&!view.pendingDrag&&!view.dragged,'Nesprávný stav po návratu')
  check(view.index.roots.size===p.objects.length&&view.cache.size===p.objects.length,'Neaktuální záznamy scény')
  probe()
  result.samples.push({...sample(view),variant})
}

export async function checkSoak(ctx){
  const {view}=ctx,t=now(),errors=[]
  const capture=e=>{if(e.error||e.reason)errors.push(String(e.error||e.reason).slice(0,180))}
  window.addEventListener('error',capture)
  window.addEventListener('unhandledrejection',capture)
  const data={small:{orbit:[],drag:[],samples:[]},large:{orbit:[],drag:[],samples:[]}}
  const read=createProbe(view)
  let glChecks=0
  const probe=()=>{glChecks++;return read()}
  try{
    view.setQuality('auto')
    await settle(view)
    const context=await recovery(ctx,probe)
    const cad=await cadCycle(ctx,probe)
    for(let pass=1;pass<=9;pass++){
      await exercise(ctx,false,pass,data.small,probe)
      await exercise(ctx,true,pass,data.large,probe)
      check(!errors.length,'Chyba běhu '+errors[0])
      console.log('SOAK '+pass+' '+JSON.stringify(data.large.samples.at(-1)))
    }
    for(const result of Object.values(data)){
      result.orbit=describe(result.orbit)
      result.drag=describe(result.drag)
      // X-ray uploads additional unbatched buffers. Compare identical
      // sequences (three visits per shading mode), not different paths.
      const variants=new Set(result.samples.map(s=>s.variant))
      result.resourceSpread={}
      for(const mode of variants){
        const samples=result.samples.filter(s=>s.variant===mode)
        check(samples.length>=3,'Nedostatek měření '+mode)
        result.resourceSpread[mode]=checkGrowth(samples)
      }
    }
    check(await call('inspect','soak'),'Výstupní snímek')
    return call('finish',{ok:true,seconds:round((now()-t)/1000),glChecks,context,cad,...data})
  }finally{
    window.removeEventListener('error',capture)
    window.removeEventListener('unhandledrejection',capture)
  }
}

// Continuous lifecycle test in a single desktop process. The separate
// --check profile is the only destination for temporary saves and exports.
export async function endurance32(ctx){
  const {view,start,state}=ctx
  const started=now(),read=createProbe(view),errors=[],cycles=[]
  const capture=e=>errors.push(String(e.error||e.reason||e.message).slice(0,200))
  window.addEventListener('error',capture)
  window.addEventListener('unhandledrejection',capture)
  try{
    await settle(view)
    const result={small:{orbit:[],drag:[],samples:[]},large:{orbit:[],drag:[],samples:[]}}
    let pass=0,probes=0
    const probe=()=>{read();probes++}
    do{
      const cycle=now()
      pass++
      for(const large of [false,true]){
        await exercise(ctx,large,(pass-1)%9+1,large?result.large:result.small,probe)
        const p=state().p
        p.title='Provoz '+(large?'144':'12')
        const saveAt=now()
        await call('save',{project:p,as:true})
        const saved=now()
        start(project())
        await settle(view)
        const copy=await call('read',0)
        check(copy.objects.length===p.objects.length&&copy.title===p.title,'Ztracený projekt při opětovném otevření')
        start(copy)
        await settle(view)
        const opened=now()
        const mesh=await view.export('stl')
        check(mesh?.length>200&&await call('export',{title:p.title,data:mesh,ext:'stl'}),'Zápis STL')
        cycles.push({pass,large,saveMs:round(saved-saveAt),openMs:round(opened-saved),exportMs:round(now()-opened)})
        check(!errors.length,'Chyba při zátěži '+errors[0])
      }
      await call('progress32',{pass,seconds:round((now()-started)/1000),ms:round(now()-cycle),probes,...sample(view)})
    }while(now()-started<1800000)
    for(const group of Object.values(result)){
      group.orbit=describe(group.orbit)
      group.drag=describe(group.drag)
      group.resourceSpread={}
      for(const mode of new Set(group.samples.map(s=>s.variant))){
        group.resourceSpread[mode]=checkGrowth(group.samples.filter(s=>s.variant===mode))
      }
    }
    return call('finish',{ok:true,seconds:round((now()-started)/1000),pass,probes,cycles,...result})
  }finally{
    window.removeEventListener('error',capture)
    window.removeEventListener('unhandledrejection',capture)
  }
}
