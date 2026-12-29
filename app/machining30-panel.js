import {fitting31,band31} from './components31.js'
import {saveRecipe,chooseComponent,symbol31} from './catalogue31.js'
import {inspectFittings32,measured32} from './componentSpec32.js'
import {patchEdges} from './workshop31.js'
import {indicate} from './form31.js'
import {check,copy,round,uid} from './project.js'
import {adjusted} from './builder-precision.js'
import {bandTotals,faceFrame,faceLabels,fittingTypes,kinds30,legacyBands,mirroredFace,otherEdges,pieceCalc,possibleIntersection,resolveFeatures,targetFor,targetMatches} from './machining30-model.js'
import {action,bandForm,hardwareForm,newBand,newFitting,newHole,newOperation,note,operationForm,rectPoints,row,select} from './machining30-forms.js'
import {diagram,esc,fmt,projection} from './machining30-preview.js'

// Drafts are deliberately outside the product. A pick from the 3D view can
// remount this panel while the user is still editing a pattern or contour.
const memory=new WeakMap()
const listKey={machining:'operations',hardware:'hardware',bands:'bands'}
const scalar=value=>/^[-+]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(value.trim())?Number(value.trim().replace(',','.')):value
const brief=op=>op.kind==='drill'?'Ø '+fmt(op.diameter)+' · '+fmt(op.u)+' / '+fmt(op.v):
  op.edge?faceLabels[op.edge]:fmt(op.width)+' × '+fmt(op.height)
const sizeText=d=>[d.w,d.d,d.h].map(fmt).join(' × ')
function bandSummary(data){
  const line=(name,size)=>'<div><span>'+esc(name)+'</span><b>'+sizeText(size)+'</b></div>'
  const lengths=bandTotals(data.bands)
  return '<div class="mcSizes"><b>Náhled · X × Y × Z · mm</b>'+
    line('Hotový dílec',data.final)+line('Jádro',data.core)+line('Formátování',data.rough)+
    (lengths.length?'<b>Pásky včetně přídavků</b>'+lengths.map(row=>
      '<div><span>'+esc([row.code||row.material,row.decor!==row.material?row.decor:'',fmt(row.thickness)+' × '+fmt(row.width)].filter(Boolean).join(' · '))+
      '</span><b>'+fmt(row.length)+' mm</b></div>').join(''):'')+'</div>'
}
function setValue(record,path,value){
  const keys=path.split('.')
  const field=keys.pop()
  let obj=record
  for(const key of keys)obj=obj[key]
  obj[field]=value
}
function nearestEdge(f,u,v){
  return [[Math.abs(u),f.u+'-'],[Math.abs(f.width-u),f.u+'+'],[Math.abs(v),f.v+'-'],[Math.abs(f.height-v),f.v+'+']].sort((a,b)=>a[0]-b[0])[0][1]
}
function defaultFace(b,t,node){
  if(node.kind==='door')return 'y-'
  return t+'+'
}

export function mountMachining(host,context){
  const {o,node,item,piece:b,pieces=[],changePiece,changeTab,tab,hit,materials={},change,status=()=>{}}=context
  if(!b||!item||!node){
    host.innerHTML=note('Vyberte dílec s nenulovým počtem.')
    return
  }
  const info=context.features||resolveFeatures(o,b,item)
  const machining=tab==='machining',hardware=tab==='hardware',bands=tab==='bands'
  const t=info.thicknessAxis,flip=node.flip,mirror=f=>mirroredFace(f,flip)
  const faces=info.irregular?[t+'-',t+'+']:Object.keys(faceLabels)
  const target=targetFor(node,b),calc=pieceCalc(item,b)
  const key=listKey[tab],cacheKey=tab+':'+target
  const siblings=pieces.filter(p=>p.nodeId===b.nodeId&&p.instance===b.instance)
  const chooser=target&&siblings.length>1&&changePiece?
    select('$piece','Dílec zásuvky',b.key,Object.fromEntries(siblings.map(p=>[p.key,p.name.split(' · ').at(-1)]))):''
  if(b.axis||b.radius||bands&&info.irregular){
    host.innerHTML=chooser+note(bands?'Hranění je dostupné pro obdélníkové desky.':'Vyberte deskový dílec. Tyče nemají šest rovinných ploch.')
    return
  }
  const legacy=()=>siblings.length?siblings.flatMap(p=>legacyBands(p).map(band=>({...band,target:targetFor(node,p)}))):legacyBands(b)
  const list=node[key]??(bands?legacy():[])
  const templates=o.drillTemplates??[]
  const isMine=entry=>targetMatches(entry,target)
  const myIndices=list.flatMap((entry,i)=>isMine(entry)&&(!hardware||calc(entry.count??1)!==0)?[i]:[])
  const placement=context.placement||{}
  const rawIndex=op=>op?.jointId?null:hardware?myIndices[op?.fitting]:op?.source
  const firstFace=mirror(defaultFace(b,t,node))
  const bandEdges=otherEdges(t)
  const faceAllowed=face=>faces.includes(face)
  const defaultDraft=(face=firstFace)=>machining?newOperation(b,face):newFitting(b,face)
  if(!memory.has(node))memory.set(node,new Map())
  const cache=memory.get(node)
  let state=cache.get(cacheKey)
  const fresh=!state||state.axis!==t||state.piece!==b.key||state.source!==node[key]||state.irregular!==info.irregular
  if(fresh){
    state={index:-1,piece:b.key,source:node[key],axis:t,template:0,irregular:info.irregular}
    cache.set(cacheKey,state)
  }
  const selectDraft=(draft,index=-1)=>{
    Object.assign(state,{draft,index,drawing:false,beforeDraw:null,dirty:false})
  }
  function chooseEdge(edge){
    const raw=mirror(bandEdges.includes(edge)?edge:bandEdges[0])
    state.indices=[bandEdges.indexOf(mirror(raw))]
    const index=list.findIndex(e=>isMine(e)&&e.edge===raw)
    const base=newBand(b,t,raw,materials)
    if(index>=0)selectDraft({...base,...copy(list[index])},index)
    else selectDraft({...base,enabled:false})
  }
  function choose(index){
    if(index<0)return selectDraft(defaultDraft())
    const entry=copy(list[index])
    if(hardware){
      entry.holes??=[]
      entry.face??=firstFace
      entry.count??=1
      entry.type??='custom'
      entry.name??=fittingTypes[entry.type]
    }
    selectDraft(entry,index)
  }
  if(fresh){
    if(bands)chooseEdge(info.bands[0]?.edge)
    else choose(-1)
  }
  function position(face,u,v,edge){
    const d=state.draft,f=faceFrame(b,face)
    const flipped=flip&&f.u==='x'
    const rawU=round(flipped?f.width-u:u),rawV=round(v)
    check(!state.drawing||!d.points.length||d.face===mirror(face),'Vrcholy obrysu musí ležet na stejné pracovní ploše.')
    d.face=mirror(face)
    if(d.edge)d.edge=mirror(otherEdges(f.t).includes(edge)?edge:nearestEdge(f,u,v))
    else if(d.points){
      if(state.drawing){
        check(d.points.length<128,'Použijte nejvýše 128 vrcholů.')
        d.points.push([rawU,rawV])
      }else{
        check(d.points.length,'Před přesunem přidejte vrcholy obrysu.')
        const [startU,startV]=d.points[0]
        const du=rawU-calc(startU),dv=rawV-calc(startV)
        d.points=d.points.map(([x,y])=>[adjusted(x,du),adjusted(y,dv)])
      }
    }else{
      d.u=flipped&&d.width!=null?round(rawU-calc(d.width)):rawU
      d.v=rawV
    }
    state.dirty=true
  }
  function usePick(){
    if(!hit||hit.key&&hit.key!==b.key||hit===state.lastHit)return
    state.lastHit=hit
    if(bands){
      const edge=bandEdges.includes(hit.face)?hit.face:hit.edge
      if(bandEdges.includes(edge))chooseEdge(edge)
      return
    }
    if(hit.operation!=null){
      if(hardware)placement.draft=null
      const op=info.operations.find(entry=>entry.id===hit.operation)
      const index=rawIndex(op)
      if(index!=null&&list[index])choose(index)
      else if(op)status(op.legacy?'Původní výřez upravte v záložce Skica.':hardware?'Operaci upravíte v Obrábění.':'Otvor patří ke kování.',true)
      return
    }
    if(faceAllowed(hit.face)&&Number.isFinite(hit.u)&&Number.isFinite(hit.v)){
      if(hardware&&placement.draft&&placement.draft!==state.draft){
        selectDraft(copy(placement.draft))
        placement.draft=state.draft
      }
      position(hit.face,hit.u,hit.v,hit.edge)
    }
  }
  try{usePick()}catch(error){status(error.message,true)}

  host.innerHTML='<div class="mcPanel"></div>'
  const root=host.firstElementChild
  const el=sel=>root.querySelector(sel)
  const controller=new AbortController(),{signal}=controller
  const overlap=possibleIntersection(b,info.operations)
  const advisory=overlap?note('Obálky operací '+overlap.map(i=>i+1).join(' a ')+' se protínají. Zkontrolujte záměr a hloubky ve Výrobě.'):''
  let frame=0
  const currentFace=()=>bands?t+'+':mirror(state.draft.face)
  function fail(error){
    const msg=error.message||String(error)
    const out=el('.mcMessage')
    if(out){out.className='mcMessage mcError';out.textContent=msg}
    indicate(root,error,true)
    status(msg,true)
  }
  function buildList(mode){
    const d=copy(state.draft),next=list.slice()
    if(target)d.target=target
    if(bands){
      const affected=mode==='all'?bandEdges:[d.edge]
      const kept=next.filter(e=>!isMine(e)||!affected.includes(e.edge))
      if(mode!=='delete'&&(d.enabled!==false||calc(d.trim??0)!==0))
        for(const edge of affected)kept.push({...d,edge})
      return kept
    }
    if(mode==='delete')next.splice(state.index,1)
    else if(state.index<0)next.push({...d,id:uid()})
    else next[state.index]=d
    return next
  }
  function commit(mode){
    if(hardware&&mode!=='delete')checkFitting(candidate())
    const next=buildList(mode)
    resolveFeatures(o,b,{...item,node:{...node,[key]:next}})
    const rawEdge=state.draft.edge
    const newIndex=mode==='delete'?-1:state.index<0?next.length-1:state.index
    change(()=>{
      if(hardware)placement.draft=null
      node[key]=next
      state.source=next
      if(!bands){
        if(newIndex<0)selectDraft(defaultDraft())
        else selectDraft(copy(next[newIndex]),newIndex)
      }else{
        const index=next.findIndex(e=>isMine(e)&&e.edge===rawEdge)
        selectDraft(index<0?{...newBand(b,t,rawEdge,materials),enabled:false}:copy(next[index]),index)
      }
    })
  }
  function candidate(){
    // For machining only the pending group is needed for the live overlay.
    // Full validation runs before commit, including the other existing groups.
    const draft={...state.draft,target}
    const model=bands?{...node,bands:buildList('save'),operations:[],hardware:[]}:
      {...node,operations:[],hardware:[],[key]:[draft]}
    return resolveFeatures(o,b,{...item,node:model})
  }
  function checkFitting(data){
    inspectFittings32(data,(message,field,blocking=true)=>{
      if(blocking)throw Error(message)
    })
  }
  function updateDrawing(){
    const face=currentFace(),f=faceFrame(b,face)
    const out=el('.mcMessage')
    out.className='mcMessage'
    let data,points
    try{
      if(state.drawing)points=state.draft.points.map(([u,v])=>[flip&&f.u==='x'?f.width-calc(u):calc(u),calc(v)])
      data=candidate()
      if(hardware)checkFitting(data)
      indicate(root)
      const a=data.operations[0]
      out.textContent=hardware&&!data.hardware.length?'Počet 0 · bez nákupu a vrtání':bands?data.warnings.join(' '):a?
        data.operations.length+'× · '+brief(a)+' · '+(a.through?'skrz':'hl. '+fmt(a.depth))+' mm':'Pouze do kusovníku'
    }catch(error){
      const untouched=hardware&&!state.dirty&&state.index<0
      if(!untouched&&!state.drawing){out.className+=' mcError';indicate(root,error)}
      out.textContent=untouched?'Doplňte montážní rozměry ze svého podkladu.':state.drawing?'Vrcholů v obrysu · '+state.draft.points.length:error.message
    }
    const focusEdge=bands?mirror(state.draft.edge):null
    const index=hardware?myIndices.indexOf(state.index):state.index
    let anchor
    if(hardware&&data){
      try{
        const u=calc(state.draft.u??0),v=calc(state.draft.v??0)
        if(u>=0&&u<=f.width&&v>=0&&v<=f.height)anchor=[flip&&f.u==='x'?f.width-u:u,v]
      }catch{ /* an item for purchasing can omit mounting coordinates */ }
    }
    el('.mcPicture').innerHTML=diagram(b,info,face,{tab,index,draft:data,focusEdge,points,anchor})
    if(bands)el('.mcSummary').innerHTML=bandSummary(data||info)
  }
  function scheduleDrawing(){
    if(!frame)frame=requestAnimationFrame(()=>{frame=0;updateDrawing()})
  }
  function listButtons(){
    if(bands)return '<div class="mcEdgeList">'+bandEdges.map(edge=>{
      const band=info.bands.find(e=>e.edge===edge)
      const label=faceLabels[edge]+(band?' · '+fmt(band.thickness)+' mm':'')
      return action('edge:'+edge,label,mirror(state.draft.edge)===edge?'active':'',band?band.material+' · '+fmt(band.length)+' mm':label)
    }).join('')+'</div>'
    const counts=new Map()
    for(const op of info.operations){
      const index=rawIndex(op)
      if(index!=null)counts.set(index,(counts.get(index)||0)+1)
    }
    const options={'-1':hardware?'+ Nové kování':'+ Nová operace'}
    for(const [i,entry] of list.entries()){
      if(!isMine(entry))continue
      const label=hardware?entry.name||fittingTypes[entry.type||'custom']:kinds30[entry.kind]
      const count=counts.get(i)??0
      options[i]=(i+1)+' · '+label+' · '+(faceLabels[mirror(entry.face)]||'kusovník')+(count>1?' · '+count+'×':'')
    }
    return row(select('$select',hardware?'Přiřazené kování':'Operace na dílci',state.index,options),action('new','+','soft',options['-1']))
  }
  const kind=hardware?'hardware':bands?'band':'operation'
  const targets=bands?o.nodes.flatMap(n=>{
    const p=n===node?b:context.list?.find(p=>p.nodeId===n.id)
    if(!p||n!==node&&n.kind==='drawer'||context.locked?.has(n.id)||p.axis||p.radius)return []
    const info=context.all?.[p.key]
    return !info||info.irregular?[]:[{n,p,axis:info.thicknessAxis}]
  }):[]
  const tick=(name,i,on,text)=>'<label class="check31"><input type="checkbox" data-'+name+'="'+esc(i)+'"'+(on?' checked':'')+'>'+esc(text)+'</label>'
  function batchForm(){
    const ids=state.batch||[node.id]
    return '<details class="batch31"'+(state.batchOpen?' open':'')+'><summary>Vybrané hrany a více dílců</summary>'+
      '<div class="mc31Grid">'+bandEdges.map((edge,i)=>tick('side',i,state.indices.includes(i),faceLabels[edge])).join('')+'</div>'+
      note('U jiných orientací se přenese stejná strana v rovině U/V. Včetně opakování, bez zamknutých dílců.')+
      row(action('every','Všechny dílce'),action('single','Jen tento'))+
      '<div class="batchList31 scroll">'+targets.map(({n,p,axis})=>tick('batch',n.id,ids.includes(n.id),
        (target&&n===node?p.name:n.name)+' · '+state.indices.map(i=>faceLabels[otherEdges(axis)[i]].split(' ')[1]).join(' '))).join('')+'</div>'+
      row(action('applyBatch','Použít na výběr','primary'))+'</details>'
  }
  function batch(){
    const selected=targets.filter(({n})=>(state.batch||[node.id]).includes(n.id))
    check(selected.length,'Vyberte alespoň jeden dílec.')
    const next=selected.map(({n,p,axis})=>[n,patchEdges({node:n,b:p,axis,target:n===node?target:'',indices:state.indices,
      draft:state.draft,legacy:n===node?legacy():undefined})])
    change(()=>{for(const [n,bands] of next)n.bands=bands})
    status('Hranění uloženo · '+next.length+' skupin dílců · '+state.indices.length+' stran')
  }
  async function pickLibrary(){
    const c=await chooseComponent({kind,library:context.library})
    if(!c||!root.isConnected)return
    if(c.joint)return context.startJoint(c)
    const d=state.draft,recipe=c.own&&copy(c.own.recipe)
    if(bands){
      selectDraft({...newBand(b,t,d.edge,materials),...(recipe||band31(c)),edge:d.edge},state.index)
      if(recipe){state.indices=[...c.own.sides];state.batchOpen=true}
    }else if(hardware){
      const fitting=recipe||fitting31(c)
      const lateral=fitting.u==='d-37'&&d.face[0]!=='x'
      const face=lateral?(item.x+item.w/2<o.w/2?'x+':'x-'):d.face
      const draft={...newFitting(b,face,fitting.type),...(!lateral?{u:d.u,v:d.v}:{}),...fitting}
      selectDraft(draft)
      placement.draft=draft
    }else selectDraft(recipe)
    state.dirty=true
    render()
  }
  async function keep(){
    const data=candidate()
    if(hardware)checkFitting(data)
    const d=state.draft
    if(await saveRecipe(context.library,kind,d,state.indices,d.name||d.material||kinds30[d.kind]))
      status('Uloženo v knihovně pro další výrobky.')
  }
  function render(){
    if(frame){cancelAnimationFrame(frame);frame=0}
    const face=currentFace(),f=faceFrame(b,face)
    const {tools,form,library=''}=bands?bandForm(state,b,materials,t):
      hardware?hardwareForm(state,flip,faces,templates):operationForm(state,b,flip,faces)
    const title=state.index>=0?'Uložit změny':bands?'Použít na hranu':hardware?'Přidat kování':'Přidat operaci'
    const buttons=row(action('save',title,'primary'),state.index>=0?action('delete','Odebrat','danger'):'')
    const sub=bands?row(action('all',state.draft.enabled===false?'Všechny hrany bez pásky':'Použít na všechny čtyři hrany')):
      state.index>=0?row(action('duplicate','Připravit kopii'),action('reset','Vrátit úpravy','')):''
    const hint=bands?'Kliknutím vyberte hranu.':state.draft.edge?'Klikněte poblíž vybrané hrany.':
      state.drawing?'Klikáním zadávejte vrcholy.':state.draft.points?'Kliknutím přesunete první vrchol i celý obrys.':'Bod zadejte zde nebo na ploše ve 3D.'
    const catalog=machining?(context.library?.data?.workshop31?.some(e=>e.kind===kind)?row(action('catalog31','Moje operace')):''):
      '<button class="entry31" type="button" data-mact="catalog31">'+symbol31({...state.draft,kind})+'<span><b>'+
      (hardware?'Katalog kování a spojů':'Katalog olepovacích hran')+'</b><small>'+esc(state.draft.code||'Výrobce, kód nebo rozměr')+'</small></span></button>'
    root.innerHTML=chooser+catalog+listButtons()+tools+
      (!bands?row(action('opposite','Protilehlá plocha')):'')+
      '<div class="mcAxes"><b>U = '+f.u.toUpperCase()+' · V = '+f.v.toUpperCase()+'</b><span>'+
      (bands?'mm':'Směr '+(face[1]==='-'?'+':'−')+f.t.toUpperCase()+' · '+fmt(f.depth)+' mm')+'</span></div>'+
      '<div class="mcPicture"></div>'+note(hint)+
      (flip?note('Zrcadlo X · vzorce a hodnoty U jsou před zrcadlením. Náhled ukazuje výslednou polohu.'):'')+
      (item.n>1?note('Platí pro všech '+item.n+' opakování. Aktuální i = '+item.i+'.'):'')+
      (bands?'<div class="mcSummary"></div>':'')+form+
      '<div class="mcMessage" role="status"></div>'+buttons+sub+(bands?batchForm():'')+
      (context.library?row(action('keep31',bands?'Uložit pravidlo do knihovny':'Uložit do knihovny')):'')+library+
      '<details><summary>Vzorce a souřadnice</summary>'+
      note('w, d, h jsou rozměry tohoto dílce. W, D, H patří výrobku. Pro střed desky v X zadejte w/2. Počátek je vždy v minimu obou os.')+
      (bands?note('Přídavek jádra zvětší polotovar u jedné hrany. Délka pásky vychází z hotového rozměru i v rozích.'):'')+'</details>'+
      info.warnings.map(note).join('')+advisory
    updateDrawing()
    if(state.drawing)el('[data-mact="draw"]')?.focus?.({preventScroll:true})
  }
  function onChoice(key,value){
    const d=state.draft
    if(key==='face'&&state.drawing&&d.points.length)check(d.face===value,'Nejprve dokončete nebo zrušte kresbu.')
    if(key==='$piece')return changePiece(value)
    if(key==='$axis'){
      const field=target?'thicknessAxes':'thicknessAxis'
      const next=target?{...node.thicknessAxes,[target]:value}:value
      resolveFeatures(o,b,{...item,node:{...node,[field]:next}})
      return change(()=>{node[field]=next})
    }
    if(key==='$template'){state.template=Number(value);return}
    if(hardware&&['$select','type'].includes(key))placement.draft=null
    if(key==='$select')choose(Number(value))
    else if(key==='$material'){
      const m=materials[value]
      if(m){
        d.material=d.decor=m.name
        d.code=m.code||m.id
        if(/^#[0-9a-f]{6}$/i.test(m.color))d.color=m.color
      }
    }else if(key==='$shape'){
      if(value==='path')d.points=rectPoints(d)
      else{
        const box=newOperation(b,d.face,d.kind)
        delete d.points
        for(const k of ['u','v','width','height'])d[k]??=box[k]
      }
      state.drawing=false
    }else if(key==='kind'||key==='type'&&hardware){
      const next=machining?newOperation(b,d.face,value):newFitting(b,d.face,value)
      if(!d.points&&!d.edge&&!next.points&&!next.edge)Object.assign(next,{u:d.u,v:d.v})
      if(d.id)next.id=d.id
      selectDraft(next,state.index)
    }else if(key==='face'&&state.index===-1){
      // Changing a setup on an empty form should put the centre on the new
      // plane. Retain any dimensions the operator has already overridden.
      const defaults=face=>machining?newOperation(b,face,d.kind):newFitting(b,face,d.type)
      const previous=defaults(d.face),next=defaults(value)
      for(const field of ['u','v','depth','width','height','radius','diameter','points']){
        if(next[field]!=null&&JSON.stringify(d[field])===JSON.stringify(previous[field]))d[field]=next[field]
      }
      d.face=value
      if(d.edge&&!otherEdges(value[0]).includes(d.edge))d.edge=otherEdges(value[0])[0]
    }else{
      setValue(d,key,value)
      if(key==='face'&&d.edge&&!otherEdges(value[0]).includes(d.edge))d.edge=otherEdges(value[0])[0]
      state.dirty=true
    }
    render()
  }
  function drillsOnly(){
    const d=state.draft
    check(d.holes.length,'Přidejte alespoň jeden řádek vrtání.')
    const sum=(base,offset)=>{
      if(base==null||base===0)return offset
      if(offset===0)return base
      if(typeof base==='number'&&typeof offset==='number')return base+offset
      return '('+base+')+('+offset+')'
    }
    const rows=d.holes.map(h=>{
      const next={...h,id:uid(),kind:'drill',face:h.face||d.face,target}
      if(next.face===d.face){
        next.u=sum(d.u,h.u)
        next.v=sum(d.v,h.v)
      }
      return next
    })
    const operations=[...(node.operations||[]),...rows]
    resolveFeatures(o,b,{...item,node:{...node,operations}})
    change(()=>{node.operations=operations})
    status('Přidáno do Obrábění · '+rows.length+' řádků vrtání bez kování.')
  }
  function templateCommand(cmd){
    const entries=templates.slice(),index=state.template||0
    if(cmd==='loadTemplate'){
      const draft=copy(entries[index])
      check(draft,'Vyberte šablonu.')
      if(!faceAllowed(mirror(draft.face)))draft.face=firstFace
      selectDraft(draft)
      return render()
    }
    if(cmd==='dropTemplate'){
      entries.splice(index,1)
      state.template=0
    }else{
      candidate()
      check(entries.length<128,'Použijte nejvýše 128 šablon na výrobek.')
      const {id,target,...template}=copy(state.draft)
      entries.push(template)
      state.template=entries.length-1
    }
    change(()=>{o.drillTemplates=entries})
  }
  function onCommand(command){
    const [cmd,arg]=command.split(':'),i=Number(arg),d=state.draft
    if(['save','all','delete'].includes(cmd))return commit(cmd)
    if(hardware&&['new','reset','loadTemplate','drillsOnly'].includes(cmd))placement.draft=null
    if(['loadTemplate','dropTemplate','template'].includes(cmd))return templateCommand(cmd)
    if(cmd==='personal32'){
      d.name='Vlastní · '+(fittingTypes[d.type]||'Kování')
      d.code='';d.manufacturer=''
      delete d.verification32;delete d.reference32;delete d.revision32
      state.dirty=true;render();return
    }
    if(cmd==='verified32'||cmd==='forget32'){
      if(cmd==='verified32')d.verification32=measured32(d,candidate())
      else delete d.verification32
      state.dirty=true;render();return
    }
    if(cmd==='catalog31')return pickLibrary().catch(fail)
    if(cmd==='keep31')return keep().catch(fail)
    if(cmd==='opposite')return onChoice('face',d.face[0]+(d.face[1]==='-'?'+':'-'))
    if(cmd==='applyBatch')return batch()
    if(cmd==='every'||cmd==='single'){
      state.batch=cmd==='every'?targets.map(({n})=>n.id):[node.id]
      state.batchOpen=true;render();return
    }
    if(cmd==='drillsOnly')return drillsOnly()
    if(cmd==='edge')chooseEdge(arg)
    else if(cmd==='new')choose(-1)
    else if(cmd==='reset')choose(state.index)
    else if(cmd==='duplicate'){delete d.id;selectDraft(d)}
    else if(cmd==='addHole'){
      check(d.holes.length<64,'Šablona může obsahovat nejvýše 64 řádků.')
      d.holes.push(newHole())
    }else if(cmd==='copyHole'){
      check(d.holes.length<64,'Šablona může obsahovat nejvýše 64 řádků.')
      d.holes.splice(i+1,0,copy(d.holes[i]))
    }else if(cmd==='dropHole')d.holes.splice(i,1)
    else if(cmd==='noHoles'){d.holes=[];delete d.verification32}
    else if(cmd==='dropPoint')d.points.splice(i,1)
    else if(cmd==='draw'){
      if(state.drawing){check(d.points.length>=3,'Přidejte alespoň tři vrcholy.');candidate()}
      else{state.beforeDraw=d.points;d.points=[]}
      state.drawing=!state.drawing
    }else if(cmd==='revertDraw'){d.points=state.beforeDraw;state.drawing=false}
    else if(cmd==='addPoint'||cmd==='midpoint'){
      check(d.points.length<128,'Použijte nejvýše 128 vrcholů.')
      if(cmd==='addPoint')d.points.push(['',''])
      else{
        const next=d.points[(i+1)%d.points.length]
        const point=d.points[i].map((x,k)=>'(('+x+')+('+next[k]+'))/2')
        d.points.splice(i+1,0,point)
      }
    }
    render()
  }
  function pick2d(event){
    const edge=event.target.closest('[data-medge]')?.dataset.medge
    if(bands){
      if(edge){chooseEdge(edge);render()}
      return
    }
    const op=info.operations[event.target.closest('[data-mop]')?.dataset.mop]
    if(op?.jointId)return context.editPair(op.jointId)
    if(op&&!state.drawing){
      const index=rawIndex(op)
      if(index!=null){choose(index);render()}
      else if(changeTab)changeTab(op.legacy?'cuts':hardware?'machining':'hardware',op.id)
      else status(op.legacy?'Původní výřez upravte v záložce Skica.':hardware?'Tuto operaci upravíte v Obrábění.':'Otvor patří ke kování.',true)
      return
    }
    const svg=el('.mcPicture svg'),point=svg.createSVGPoint()
    point.x=event.clientX;point.y=event.clientY
    const {x,y}=point.matrixTransform(svg.getScreenCTM().inverse())
    const face=currentFace(),{f,from}=projection(b,face)
    const [u,v]=from([x,y])
    if(u<0||v<0||u>f.width||v>f.height)return
    position(face,u,v)
    render()
  }
  function listen(type,handler){
    root.addEventListener(type,event=>{
      if(type!=='click')event.stopPropagation()
      if(el('[data-mkey]:disabled'))return
      try{handler(event)}catch(error){fail(error)}
    },{signal})
  }
  listen('click',event=>{
    const command=event.target.closest('[data-mact]')?.dataset.mact
    if(command)onCommand(command)
    else if(event.target.closest('svg'))pick2d(event)
  })
  listen('input',({target:input})=>{
    const key=input.dataset.mkey
    if(!key||input.type==='checkbox'||input.tagName==='SELECT')return
    const value=['material','decor','code','name','color','manufacturer','unit','reference32','revision32'].includes(key)||key.endsWith('stepGroup')?input.value:scalar(input.value)
    if(key==='reference32'||key==='revision32')delete state.draft.verification32
    setValue(state.draft,key,value)
    state.dirty=true
    scheduleDrawing()
  })
  listen('change',({target:input})=>{
    if(input.tagName!=='SELECT'&&input.type!=='checkbox')return
    if(input.dataset.batch!=null||input.dataset.side!=null){
      state.indices=Array.from(root.querySelectorAll('[data-side]:checked'),i=>Number(i.dataset.side))
      state.batch=Array.from(root.querySelectorAll('[data-batch]:checked'),i=>i.dataset.batch)
      state.batchOpen=true
      if(input.dataset.side!=null)render()
      return
    }
    if(!input.dataset.mkey)return
    try{onChoice(input.dataset.mkey,input.type==='checkbox'?input.checked:input.value)}
    catch(error){render();throw error}
  })
  root.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&(state.dirty||state.drawing)){
      event.stopPropagation()
      event.preventDefault()
      if(state.drawing)return onCommand('revertDraw')
      if(bands)chooseEdge(mirror(state.draft.edge))
      else choose(state.index)
      return render()
    }
    if(event.key!=='Enter'||event.target.tagName!=='INPUT')return
    event.stopPropagation()
    event.preventDefault()
    try{commit('save')}catch(error){fail(error)}
  },{signal})
  render()
  return ()=>{if(frame)cancelAnimationFrame(frame);controller.abort()}
}
