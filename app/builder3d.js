import {icons,ico} from './ui.js'
import {WorkScene} from './builder3d-scene.js'
import {dimensions,unit,size,dragDelta,clamp,snapDelta,mm} from './builder3d-model.js'
import {paintHud,handleAt,hitDescription,dimText,num} from './builder3d-hud.js'

const button=(id,icon,label,extra='')=>'<button type="button" data-v3="'+id+'" title="'+label+'" aria-label="'+label+'">'+ico(icon)+extra+'</button>'
const options=values=>Object.entries(values).map(([v,name])=>'<option value="'+v+'">'+name+'</option>').join('')
const axisOptions=options({x:'X',y:'Y',z:'Z'})
const views={iso:'Izometrie',front:'Zepředu',back:'Zezadu',left:'Zleva',right:'Zprava',top:'Shora',bottom:'Zdola',start:'Výchozí'}
const tools={select:'Výběr',move:'Posun',turn:'Otočení',size:'Rozměr'}
function controls(){
  return '<canvas class="v3model" tabindex="0" aria-label="3D konstrukce. Tažením otáčíte, pravým tlačítkem posouváte, kolečkem měníte zvětšení."></canvas>'+
    '<canvas class="v3hud" aria-hidden="true"></canvas>'+
    '<div class="v3top"><div class="v3bar v3views">'+
    '<select data-v3="view" aria-label="Pohled" title="Pohled · klávesy 0 až 6">'+options(views)+'<option value="free" disabled>Volný</option></select>'+
    button('projection','box','Přepnout kolmý a perspektivní pohled · P','<span>Kolmý</span>')+
    button('fit','scan','Zobrazit celý výrobek · Home')+
    button('focus','focus','Zaměřit vybraný dílec · F')+'</div>'+
    '<div class="v3bar v3modes">'+
    button('open','door-open','Otevřít nebo zavřít dvířka a zásuvky · O')+
    button('xray','layers','Průhledné zobrazení · A','<span>X-Ray</span>')+
    button('wire','cuboid','Drátový režim · W')+
    button('explode','boxes','Rozložený pohled · E')+
    button('section','slice','Řezná rovina · C')+
    button('measure','ruler','Kóty vybraného dílce · D')+
    button('reset','rotate-ccw','Obnovit zobrazení všech dílců · Shift+H')+'</div></div>'+
    '<div class="v3bar v3tools">'+
    button('select','mouse-pointer-2','Vybrat dílec, plochu, hranu nebo roh · V')+
    button('move','move-3d','Posun v ose X, Y nebo Z · G')+
    button('turn','rotate-3d','Otáčení kolem svislé osy Z · R')+
    button('size','scaling','Změnit rozměr dílce · S')+
    '<div class="v3rule"></div>'+
    button('normal','square','Kolmo k vybrané ploše · N')+
    button('detail','scan-search','Přiblížit vybraný spoj · J')+
    button('fronts','eye-closed','Dočasně skrýt nebo odkrýt čela · T')+
    button('hide','eye-off','Skrýt dílec · H')+
    button('isolate','scan-eye','Izolovat dílec nebo skupinu · I')+
    button('lock','lock','Zamknout nebo odemknout dílec · L')+'</div>'+
    '<div class="v3bar v3slice" hidden><label>Řez <select data-v3="plane" aria-label="Osa řezu">'+axisOptions+'</select></label>'+
    '<input data-v3="slice" type="range" min="0" max="1000" value="500" aria-label="Poloha řezu"><output></output>'+
    button('flip','rotate-cw','Obrátit směr řezu')+'</div>'+
    '<div class="v3bar v3spread" hidden>Rozložení <input data-v3="spread" aria-label="Míra rozložení" type="range" min="0" max="150" value="55"><output></output></div>'+
    '<div class="v3bar v3change" hidden><strong></strong><select data-v3="axis" aria-label="Osa úpravy">'+axisOptions+'</select>'+
    '<input type="number" step="any" data-v3="delta" aria-label="Změna o" placeholder="± 0" title="Změna o zadanou hodnotu. Potvrďte klávesou Enter."><span>mm</span>'+
    button('apply','check','Použít přesnou změnu · Enter')+button('cancel','x','Zpět k výběru · Esc')+'</div>'+
    '<div class="v3info"><span></span><output></output></div><div class="v3empty" hidden></div>'
}
const setText=(el,value)=>{if(el.textContent!==value)el.textContent=value}
const describe=hit=>hit?hitDescription(hit,hit.count):''

export function createBuilder3D(host,callbacks={}){
  host.classList.add('bc3d')
  host.innerHTML=controls()
  icons(host)
  const q=sel=>host.querySelector(sel)
  const ui=id=>q('[data-v3="'+id+'"]')
  const canvas=q('.v3model'),hud=q('.v3hud')
  const ctx=hud.getContext('2d')
  const info=q('.v3info span'),readout=q('.v3info output'),empty=q('.v3empty')
  const events=new AbortController()
  const on=(object,key,listener,opts)=>object.addEventListener(key,listener,{signal:events.signal,...opts})
  const status=(msg,err=false)=>callbacks.status?.(msg,err)
  let scene
  try{scene=new WorkScene(canvas)}
  catch(error){
    host.replaceChildren(empty)
    empty.hidden=false
    setText(empty,'3D zobrazení vyžaduje WebGL 2. Přejděte do nárysu nebo půdorysu.')
    status('3D zobrazení se nepodařilo spustit. '+error.message,true)
    const noop=()=>{}
    return {update:noop,fit:noop,focus:noop,view:noop,resize:noop,zoom:noop,dispose:()=>host.replaceChildren()}
  }
  const rig=scene.rig
  let hideFronts=false,state,tool='select',axis='x',measure=false,section=false,flip=false,disposed=false,lost=false
  let frame=0,dirty=false,hover=null,fastener=null,pending=null,gesture=null,handles=[],cycle=null
  let width=0,height=0,pixelRatio=1,resetOnUpdate=false,sizeDirty=false
  const locked=id=>state?.locked?.has(id)
  const mutable=()=>scene.active&&!locked(scene.active.b.nodeId)&&!state?.picking
  const field=()=>tool==='turn'?'angle':tool==='size'?size[axis]:axis
  function invalidate(render=true){
    if(disposed||lost)return
    dirty||=render
    if(!frame)frame=requestAnimationFrame(draw)
  }
  function resize(){
    if(disposed||!host.isConnected)return
    const w=host.clientWidth,h=host.clientHeight,r=Math.min(window.devicePixelRatio||1,1.75)
    if(!w||!h||w===width&&h===height&&r===pixelRatio)return
    width=w;height=h;pixelRatio=r
    sizeDirty=true
    invalidate()
  }
  function pickAt(point,cycleNext=false){
    const hits=scene.hits(point.x,point.y)
    if(!hits.length)return null
    let index=0
    if(cycleNext){
      const previous=cycle&&Math.hypot(point.x-cycle.x,point.y-cycle.y)<5?cycle.key:scene.active?.b.key
      index=(hits.findIndex(h=>h.key===previous)+1)%hits.length
      if(!index&&hits.length>1&&!hits.some(h=>h.key===previous))index=1
    }else if(cycle&&Math.hypot(point.x-cycle.x,point.y-cycle.y)<2){
      index=Math.max(0,hits.findIndex(h=>h.key===cycle.key))
    }
    return {...hits[index],index,count:hits.length}
  }
  function hoverAt(point){
    const grip=handleAt(handles,point.x,point.y)
    fastener=scene.fittings?.handle(point.x,point.y)
    hover=grip||fastener?null:pickAt(point)
    if(scene.hover(hover))dirty=true
    const next=grip||fastener?'move':state.picking?'crosshair':hover?'pointer':'grab'
    if(canvas.style.cursor!==next)canvas.style.cursor=next
  }
  function clearHover(){
    hover=null;fastener=null;pending=null
    if(scene.hover())dirty=true
  }
  function draw(){
    frame=0
    if(!state||!width||!height||disposed||lost||!host.isConnected)return
    // Resize clears both drawing buffers. Resize and submit in the same
    // animation frame, never in the observer between paint and present.
    if(sizeDirty){
      sizeDirty=false
      hud.width=Math.floor(width*pixelRatio);hud.height=Math.floor(height*pixelRatio)
      ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0)
      scene.resize(width,height,pixelRatio)
      dirty=true
    }
    if(pending&&!gesture){hoverAt(pending);pending=null}
    if(gesture?.jointDirty)moveJoint(gesture)
    if(gesture?.previewDirty){
      gesture.previewDirty=false
      if(!scene.preview(gesture.b.nodeId,gesture.change))gesture.label+=' · mimo rozsah'
    }
    if(dirty){scene.render();dirty=false}
    const active=scene.active
    handles=paintHud(ctx,rig,{active,tool,axis,hit:hover,hover:scene.records.get(hover?.key),
      picking:state.picking,measure,locked:!mutable(),drag:gesture?.moved})
    scene.fittings?.draw(ctx,rig,fastener,gesture?.handle)
    const b=active?.b
    const current=scene.records.get(hover?.key)
    const badge=b&&locked(b.nodeId)?' · zámek':''
    const label=current?.b.name||(b?b.name+badge:'Výrobek')
    const detail=current||active
    const hint=detail?.shape?.fallback?' · část operací v obrysu':''
    const read=gesture?.moved&&gesture.label||fastener?.detail.name||describe(hover)||dimText(b||state.o)
    setText(info,label)
    setText(readout,read+hint)
    if(readout.title!==read+hint)readout.title=read+hint
    if(info.title!==label)info.title=label
  }
  function sync(){
    const active=scene.active,lock=locked(state?.selected)
    ui('view').value=rig.name
    const perspective=rig.camera.isPerspectiveCamera
    setText(ui('projection').querySelector('span'),perspective?'Persp.':'Kolmý')
    for(const [id,value] of Object.entries({
      select:tool==='select',move:tool==='move',size:tool==='size',turn:tool==='turn',projection:perspective,
      xray:scene.mode==='xray',wire:scene.mode==='wire',section,explode:scene.explode>0,
      lock,fronts:hideFronts,open:state?.opened,isolate:!!state?.isolated?.size,measure,flip
    })){
      const btn=ui(id)
      btn.classList.toggle('active',!!value)
      btn.setAttribute('aria-pressed',String(!!value))
    }
    for(const id of ['move','turn','size'])ui(id).disabled=!mutable()
    for(const id of ['focus','hide','isolate'])ui(id).disabled=!active&&!(id==='isolate'&&state?.isolated?.size)
    ui('lock').disabled=!state?.selected
    ui('detail').disabled=!scene.fittings?.handles.length
    ui('normal').disabled=!scene.active
    q('.v3slice').hidden=!section
    q('.v3spread').hidden=!scene.explode
    q('.v3change').hidden=tool==='select'||!mutable()
    setText(q('.v3change strong'),tools[tool])
    ui('axis').value=axis
    ui('axis').disabled=tool==='turn'
    setText(q('.v3change span'),tool==='turn'?'°':'mm')
    setText(q('.v3spread output'),num(scene.explode*100)+' %')
    setText(q('.v3slice output'),section?num(scene.sectionAt)+' mm':'')
    if(!lost){
      empty.hidden=!!scene.visible.length
      if(!empty.hidden)setText(empty,state.list.length?'Všechny dílce jsou skryté. Obnovte pohled pomocí Shift+H.':'Přidejte první dílec do konstrukce.')
    }
  }
  function update(next){
    if(disposed)return
    if(gesture)cancel()
    if(state?.o?.id!==next.o.id)hideFronts=false
    state=next
    clearHover()
    if(resetOnUpdate){scene.fitted=true;resetOnUpdate=false}
    scene.update({...next,hideFronts})
    if(!mutable())tool='select'
    resize();sync();invalidate()
  }
  function joints(next){
    if(disposed||!state)return
    fastener=null
    scene.joints(next)
    ui('detail').disabled=!scene.fittings?.handles.length
    scene.colors()
    invalidate()
  }
  function fit(){
    scene.fit();clearHover();invalidate()
  }
  function focus(){
    if(!scene.focus()){status('Vyberte viditelný dílec k zaměření.');return}
    clearHover();invalidate()
  }
  function view(id){
    rig.view(id);ui('view').value=rig.name;fit()
  }
  function zoom(factor,x,y){
    if(!Number.isFinite(factor)||factor<=0)return
    rig.zoom(1/factor,x,y);scene.fitted=false
    clearHover();invalidate()
  }
  function setTool(id){
    if(id!=='select'&&!mutable())return
    tool=id
    if(tool==='turn')axis='z'
    ui('delta').value=''
    if(id!=='select')status('Táhněte za barevnou osu nebo zadejte změnu číslem. Shift vypne přichycení, Esc zruší tah.')
    sync();invalidate(false)
  }
  function applySection(){
    scene.setSection(section?{axis:ui('plane').value,ratio:Number(ui('slice').value)/1000,flip}:null)
    clearHover();sync();invalidate()
  }
  function applySpread(value){
    scene.explode=value
    scene.fitted=true;scene.update({...state,hideFronts});clearHover();sync();invalidate()
  }
  function commit(id,change){
    if(!id||locked(id)||!change||!Object.values(change).some(n=>Number.isFinite(n)&&n))return
    scene.fitted=false
    callbacks.transform?.(id,change)
  }
  function applyNumber(){
    const n=ui('delta').valueAsNumber
    if(!Number.isFinite(n)){ui('delta').focus();return}
    ui('delta').value=''
    commit(scene.active?.b.nodeId,{[field()]:n})
    canvas.focus({preventScroll:true})
  }
  function command(id){
    if(!state||gesture)return
    canvas.focus({preventScroll:true})
    if(Object.hasOwn(tools,id)){setTool(id);return}
    switch(id){
      case 'normal':{
        const r=scene.active
        if(!r)return
        const pair=state.joints32?.preview?.details.find(p=>p.a===r.b.key||p.b===r.b.key)
        const face=state.selectedFace||(pair?.a===r.b.key?pair?.faceA:pair?.faceB)||
          (r.b.w<r.b.d&&r.b.w<r.b.h?'x+':r.b.h<r.b.d?'z+':'y+')
        const dir=unit[face[0]].clone().applyQuaternion(r.group.quaternion).multiplyScalar(face[1]==='+'?1:-1)
        rig.camera=rig.ortho;rig.name='free'
        rig.yaw=Math.abs(dir.y)>.99999?0:Math.atan2(dir.x,dir.z)
        rig.pitch=Math.asin(clamp(dir.y,-1,1))
        rig.sync();focus()
        break
      }
      case 'detail':{
        const first=scene.fittings?.handles.find(h=>h.station===state.joints32?.anchor?.station)||scene.fittings?.handles[0]
        if(!first)return
        rig.center.copy(first.pt)
        rig.height=first.detail.type==='hinge'?168:120
        rig.sync();scene.fitted=false
        break
      }
      case 'fronts':hideFronts=!hideFronts;update(state);return
      case 'fit':fit();return
      case 'focus':focus();return
      case 'projection':rig.toggle();if(scene.fitted)scene.fit();break
      case 'xray':case 'wire':scene.mode=scene.mode===id?'solid':id;scene.colors();break
      case 'measure':measure=!measure;break
      case 'flip':flip=!flip;applySection();return
      case 'section':
        section=!section
        if(section&&scene.explode)applySpread(0)
        applySection();return
      case 'explode':
        if(section){section=false;applySection()}
        applySpread(scene.explode?0:Number(ui('spread').value)/100||.55);return
      case 'apply':applyNumber();return
      case 'cancel':setTool('select');return
      case 'reset':
        scene.mode='solid';scene.explode=0;section=flip=measure=hideFronts=false;tool='select'
        scene.setSection(null)
        rig.camera=rig.ortho;rig.view('start')
        resetOnUpdate=true
        callbacks.command?.('reset',state.selected)
        if(resetOnUpdate)update(state)
        return
      default:callbacks.command?.(id,state.selected);return
    }
    clearHover();sync();invalidate()
  }
  function point(e){
    const rect=canvas.getBoundingClientRect()
    return {x:e.clientX-rect.left,y:e.clientY-rect.top}
  }
  function begin(e){
    if(!state||gesture||e.button>2||lost)return
    e.preventDefault();e.stopPropagation()
    canvas.focus({preventScroll:true})
    const p=point(e),grip=e.button===0?handleAt(handles,p.x,p.y):null
    const handle=e.button===0&&!e.altKey&&state.joints32&&scene.fittings?.handle(p.x,p.y)
    const hit=grip||handle?null:pickAt(p,e.altKey)
    const r=grip?scene.active:scene.records.get(hit?.key)
    let kind=e.button>0||e.shiftKey&&!grip?'pan':'orbit'
    const change=tool!=='select'&&mutable()&&r?.b.nodeId===state.selected
    if(e.button===0&&change){
      kind='edit'
      if(grip)axis=grip.key
      scene.active=r
      sync()
    }
    const g=gesture={...p,kind,hit,button:e.button,pointer:e.pointerId,x0:p.x,y0:p.y,moved:false}
    if(handle){
      g.kind='joint';g.handle=handle;g.dir=rig.axis(handle.pt,handle.dir);g.row=e.shiftKey
      state.joints32.drag?.(handle.detail,handle.station,0,{begin:true})
    }
    if(kind==='edit'){
      const center=dimensions(r.b).multiplyScalar(.5).applyMatrix4(r.group.matrixWorld)
      const dir=unit[axis].clone()
      if(tool==='size')dir.applyQuaternion(r.group.quaternion)
      const c=rig.screen(center)
      Object.assign(g,{b:r.b,key:field(),dir:rig.axis(center,dir),center:c,ring:grip?.ring,
        startAngle:Math.atan2(p.y-c.y,p.x-c.x),sign:rig.out.y<0?-1:1})
    }
    clearHover()
    canvas.setPointerCapture(e.pointerId)
    invalidate(false)
  }
  function preview(g,e,p){
    const dx=p.x-g.x0,dy=p.y-g.y0
    let delta,guide
    if(tool==='turn'){
      const raw=g.ring?(Math.atan2(p.y-g.center.y,p.x-g.center.x)-g.startAngle)*g.sign*180/Math.PI:dx*.5
      const step=e.ctrlKey?15:e.shiftKey?.1:1
      delta=mm(Math.round((((raw+540)%360+360)%360-180)/step)*step)
    }else{
      delta=dragDelta(dx,dy,g.dir,e.ctrlKey?10:e.shiftKey?.1:1)
      if(state.snap&&!e.shiftKey&&!e.ctrlKey&&!scene.explode){
        const snapped=snapDelta(g.b,g.key,delta,scene.visibleParts,state.o,Math.min(25,g.dir.scale*5))
        delta=snapped.delta;guide=snapped.target
      }
      if(tool==='size')delta=Math.max(.1-g.b[g.key],delta)
    }
    if(g.change?.[g.key]===mm(delta))return
    g.change={[g.key]:mm(delta)}
    g.previewDirty=true
    g.label=tools[tool]+' '+axis.toUpperCase()+'  '+(delta>0?'+':'')+num(delta)+(tool==='turn'?'°':' mm')
    if(guide!=null)g.label+=' · přichyceno '+num(guide)
  }
  function moveJoint(g){
    g.jointDirty=false
    const {detail,station}=g.handle
    state.joints32?.drag?.(detail,station,g.delta,{row:g.row,snap:g.snap,step:g.step})
  }
  function move(e){
    const p=point(e),g=gesture
    if(!g){pending=p;invalidate(false);return}
    if(g.pointer!==e.pointerId)return
    if(!g.moved&&Math.hypot(p.x-g.x0,p.y-g.y0)<3)return
    g.moved=true
    cycle=null
    canvas.style.cursor=g.kind==='edit'?'move':'grabbing'
    if(g.kind==='joint'){
      g.delta=dragDelta(p.x-g.x0,p.y-g.y0,g.dir,.01)
      g.step=e.ctrlKey?32:e.altKey?.1:1
      g.snap=state.snap&&!e.altKey&&!e.ctrlKey
      g.jointDirty=true
      g.label=(g.row?'Řada':'Bod')+' · '+num(g.delta)+' mm'
    }
    else if(g.kind==='edit')preview(g,e,p)
    else{
      if(g.kind==='pan')rig.pan(p.x-g.x,p.y-g.y)
      else{rig.orbit(p.x-g.x,p.y-g.y);ui('view').value='free'}
      scene.fitted=false
    }
    g.x=p.x;g.y=p.y
    invalidate()
  }
  function release(){
    const g=gesture
    if(!g)return
    gesture=null
    if(canvas.hasPointerCapture(g.pointer))canvas.releasePointerCapture(g.pointer)
    if(g.kind==='edit'&&g.moved)scene.preview(g.b.nodeId)
    canvas.style.cursor='grab'
    invalidate()
    return g
  }
  function cancel(){
    const g=release()
    if(g?.kind==='joint'&&g.moved)state.joints32?.drag?.(g.handle.detail,g.handle.station,0,{cancel:true})
    if(g?.kind==='edit')status('Úprava byla zrušena.')
  }
  function end(e){
    if(!gesture||e.pointerId!==gesture.pointer)return
    move(e)
    const g=release()
    if(g.moved){
      if(g.kind==='joint'&&g.jointDirty)moveJoint(g)
      if(g.kind==='edit')commit(g.b.nodeId,g.change)
      return
    }
    if(g.handle){
      const {record,op,jointId}=g.handle
      if(state.o.joints?.some(j=>j.id===jointId))callbacks.pick?.({id:record.b.nodeId,key:record.b.key,mate:op.mate,station:op.station,jointId,operation:op.id})
      return
    }
    const hit=g.hit
    if(!hit)return
    const id=hit.id
    if(g.button===2){callbacks.context?.(id,hit,e.clientX,e.clientY);return}
    if(g.button!==0)return
    cycle={x:g.x0,y:g.y0,key:hit.key}
    scene.active=scene.records.get(hit.key)
    scene.colors()
    const picking=state.picking
    callbacks.select?.(id,hit)
    if(picking||hit.operation||hit.band)callbacks.pick?.(hit)
    if(!disposed){hover=hit;scene.hover(hit);sync();invalidate()}
  }
  const shortcuts={n:'normal',j:'detail',t:'fronts',v:'select',g:'move',r:'turn',s:'size',f:'focus',p:'projection',o:'open',w:'wire',a:'xray',
    e:'explode',c:'section',d:'measure',h:'hide',i:'isolate',l:'lock',home:'fit'}
  function keydown(e){
    const k=e.key.toLowerCase()
    if(k==='escape'&&(gesture||tool!=='select')){
      e.stopPropagation();e.preventDefault()
      if(gesture)cancel()
      else setTool('select')
      return
    }
    if(e.target!==canvas){
      if(e.target===ui('delta')&&k==='enter'){e.preventDefault();applyNumber()}
      e.stopPropagation();return
    }
    if(gesture){e.preventDefault();e.stopPropagation();return}
    if(state?.joints32&&['enter','escape'].includes(k)){
      e.stopPropagation();e.preventDefault()
      state.joints32.key?.(k)
      return
    }
    if(e.ctrlKey||e.altKey||e.metaKey)return
    if(Object.hasOwn(shortcuts,k)){
      if(!e.repeat)command(k==='h'&&e.shiftKey?'reset':shortcuts[k])
    }else if(/^[0-6]$/.test(k))view(Object.keys(views)[Number(k)])
    else if(/^[xyz]$/.test(k)&&['move','size'].includes(tool)){axis=k;sync();invalidate(false)}
    else if(k==='+'||k==='-')zoom(k==='+'?1.18:1/1.18)
    else if(/^arrow(up|down|left|right)$/.test(k)&&tool!=='select'&&mutable()){
      commit(state.selected,{[field()]:(k==='arrowup'||k==='arrowright'?1:-1)*(e.shiftKey?10:1)})
    }else return
    e.preventDefault();e.stopPropagation()
  }
  on(host,'click',e=>{
    const btn=e.target.closest('button[data-v3]')
    if(btn)command(btn.dataset.v3)
    e.stopPropagation()
  })
  on(host,'input',e=>{
    e.stopPropagation()
    const key=e.target.dataset.v3
    if(key==='view')view(e.target.value)
    if(key==='axis'){axis=e.target.value;invalidate(false)}
    if(key==='plane'||key==='slice')applySection()
    if(key==='spread')applySpread(Number(e.target.value)/100)
  })
  on(host,'change',e=>e.stopPropagation())
  on(host,'keydown',keydown)
  on(canvas,'pointerdown',begin)
  on(canvas,'pointermove',move)
  on(canvas,'pointerup',end)
  on(canvas,'pointerleave',()=>{if(!gesture){clearHover();invalidate(false)}})
  on(canvas,'pointercancel',cancel)
  on(canvas,'lostpointercapture',cancel)
  on(canvas,'contextmenu',e=>{e.preventDefault();e.stopPropagation()})
  on(canvas,'wheel',e=>{
    e.preventDefault();e.stopPropagation()
    if(gesture)return
    const p=point(e)
    zoom(Math.exp(clamp(-e.deltaY*(e.deltaMode===1?.04:.00125),-.65,.65)),p.x,p.y)
  },{passive:false})
  on(canvas,'webglcontextlost',e=>{
    e.preventDefault();lost=true;cancel()
    empty.hidden=false;setText(empty,'Obnovuji grafický kontext…')
  })
  on(canvas,'webglcontextrestored',()=>{
    lost=false;sizeDirty=true
    if(state){scene.setSection(scene.section);sync();invalidate()}
  })
  on(window,'blur',cancel)
  on(window,'resize',resize)
  const observer=new ResizeObserver(resize)
  observer.observe(host)
  ui('plane').value='y'
  function dispose(){
    if(disposed)return
    disposed=true;events.abort()
    cancelAnimationFrame(frame);observer.disconnect()
    scene.dispose()
    host.replaceChildren()
  }
  return {update,joints,dispose,resize,fit,focus,zoom,view,
    stats:()=>({frames:scene.frames,calls:scene.renderer.info.render.calls,
      geometries:scene.renderer.info.memory.geometries,parts:scene.visible.length,tool,mode:scene.mode})}
}
