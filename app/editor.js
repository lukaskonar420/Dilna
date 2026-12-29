import {project,History,uid,check,copy,rad,round,rectangle,clamp} from './project.js'
import {add,sub,mul,rotate,outline,world,area,bounds,edges,snap,attach,place,rotateSet,warnings} from './geometry.js'
import {pieces,create,validate,counter} from './furniture.js'
import {catalog,kitchen,wardrobe,design,opening,sketch,cadObject,operation} from './catalog.js'
import {Viewport} from './viewport.js'
import {sheets} from './partsheet.js'
import {settings,applyPreferences,dockForm,repeatForm} from './workbench.js'
import {cloneSelection} from './templates.js'
import {renderTree} from './projectTree.js'
import {organize,separate,trail} from './groups.js'
import {SheetNavigation} from './navigation.js'
import {inspectScene} from './spatial.js'
import {layouts,assembly,searchSpace,distribute,isKitchen,connectionIndex,previewLinks,additionalHole} from './assembly.js'
import {linkedCounter} from './furniture.js'
import {gallery} from './gallery.js'
import {examples} from './examples.js'
import {Library} from './library.js'
import {esc,blueprint,renderSheet,previewRow,settlePreview} from './drawing.js'
import {DocumentSession,flatInteraction} from './documents.js'
import {layoutSelection} from './layout19.js'
import {bindView19} from './view19.js'
import {openCommands} from './commands.js'
import {renderPanel} from './panel.js'
import {dragMotion} from './dragMotion.js'
import * as toolsCAD from './cadtools.js'
import * as CAD from './sketch.js'
import {$,icons,btn,ico,small,row,note,select,toggle,num,text,tab,pop,toast,problem,form,valueOf,set} from './ui.js'
import {stableHTML} from './dom.js'
import {windowsHost,connect,call} from './native.js'

let cat,lib,view,history,p,selection=[],part,face,dirty=false,autoTimer,mode='split',tool='select',snapOn=true
let materialTarget='',drag,roomEdit=false,recent=[],cad,pen,flatDrag,issues=[],test=false,rendering=false
let prefs={}
let revision=0,editTurn=0,nav2,preparing=false,abortPreparation=false
const collapsed=new Set(),sceneChecks=new WeakMap()
let connections
const one=()=>obj(p)
const obj=(doc,id=selection[0])=>doc===p&&connections?.objects===p.objects?connections.lookup.get(id):doc.objects.find(o=>o.id===id)
const selected=doc=>{
  if(selection.length<8)return selection.map(id=>obj(doc,id)).filter(Boolean)
  const lookup=doc===p?connections.lookup:new Map(doc.objects.map(o=>[o.id,o]))
  return selection.map(id=>lookup.get(id)).filter(Boolean)
}
const sourceSpec=spec=>spec.mode==='step'?{...spec,stepData:p.assets[spec.stepAsset]?.data}:spec
const build=spec=>call('cad',sourceSpec(spec))
const fieldData=prefix=>Object.fromEntries([...$('inspector').querySelectorAll('[data-field^="'+prefix+'."]')].map(e=>[e.dataset.field.split('.')[1],valueOf(e)]))
const div='<span class="divider"></span>',space='<span class="spacer"></span>'
const cabTitle=o=>o.name+' · '+[o.w,o.h,o.d].map(x=>round(x)).join(' × ')+' mm'
const delay=ms=>new Promise(r=>setTimeout(r,ms))
window.onunhandledrejection=e=>{problem(e.reason);console.error(String(e.reason?.stack||e.reason))}
window.onerror=(msg,url,line)=>{problem(msg+' · '+line)}
const documents=new DocumentSession(()=>revision+'/'+editTurn,toast)
const flatInput=flatInteraction(()=>{flatDrag=null;drag=null;refresh()})

function setDirty(flag){
  dirty=flag
  clearTimeout(autoTimer)
  call('dirty',flag)
  if(flag&&!test)autoTimer=setTimeout(()=>call('autosave',cad?.changed?{...p,draft:{s:cad.s,id:cad.id}}:p).catch(problem),1800)
}

async function createLayout(){
  if(cad?.changed)await rebuild()
  const sides=edges(p.room.points),b=bounds(p.room.points)
  const wallList=Object.fromEntries(sides.map(e=>[e.i,'Stěna '+(e.i+1)+' · '+round(e.len)+' mm']))
  const woods={oak_veneer_01:'Dub karamel',oak_veneer_03:'Dub světlý',american_walnut_veneer:'Ořech',ash_veneer:'Jasan',chalk:'Bílá',linen:'Kašmír',ink:'Grafit',sage:'Šalvěj',night:'Petrolej'}
  const result=form('Průvodce sestavou',select('kind','Typ sestavy','straight',layouts)+row(select('side','Podél stěny','0',wallList),num('offset','Od rohu',0))+
    row(num('w','Šířka',Math.round(sides[0].len)),num('d','Délka ramene',Math.min(3000,Math.round(b.d))))+
    '<div id="kitchenOptions">'+row(num('lower','Výška skříněk',860),num('top','Tloušťka desky',38))+
    select('surface','Pracovní deska','marble_01',{marble_01:'Mramor',stone:'Světlý kompozit',...woods})+
    toggle('upper','Přidat horní řadu',true)+row(num('upperGap','Mezera',580),num('upperHeight','Horní skříňky',760))+'</div>'+
    '<div id="closetOptions">'+num('closetHeight','Výška sestavy',2350)+'</div>'+
    row(select('mat','Korpus','oak_veneer_01',woods),select('front','Čela / látka','linen',woods))+
    note('Sestava přibude do aktuálního projektu. Jednotlivé moduly můžete dále upravit. Celý krok lze vrátit pomocí Ctrl+Z.'),'Vložit sestavu')
  const field=name=>$('dialog').querySelector('[data-field="'+name+'"]')
  const adapt=()=>{
    const k=field('kind').value
    $('kitchenOptions').hidden=!isKitchen(k)
    $('closetOptions').hidden=k!=='closet'
    field('d').closest('label').hidden=['straight','closet','shop'].includes(k)
    field('d').closest('label').firstElementChild.textContent=isKitchen(k)?'Délka ramene':'Hloubka prostoru'
    for(const key of ['upperGap','upperHeight'])field(key).closest('label').hidden=!field('upper').checked
  }
  field('kind').onchange=adapt;field('upper').onchange=adapt
  field('side').onchange=()=>{field('w').value=Math.floor(sides[field('side').value].len)-Number(field('offset').value)}
  adapt()
  const c=await result
  if(!c)return
  const items=assembly(p.room,c)
  cad=null;pen=null
  if(mode==='sketch')mode='split'
  if(update('Sestava · '+layouts[c.kind],doc=>doc.objects.push(...items),items.map(o=>o.id))){
    toast('Vloženo '+items.length+' modulů'+(issues.length?' · Zkontrolujte možné kolize.':''))
  }
}
function mapPoint(e,svg,inverse){
  const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(inverse||svg.getScreenCTM().inverse())
  if(snapOn&&!e.shiftKey&&cad?.s.lines){
    const target=cad.s.lines.flatMap(v=>[v.start,v.end]).filter(Boolean).find(([u,v])=>Math.hypot(u-pt.x,v-pt.y)<12)
    if(target)return [...target]
  }
  return [pt.x,pt.y].map((n,i)=>{
    if(!snapOn||e.shiftKey)return round(n)
    const near=cad?.s.guides?.find(g=>g.axis===(i?'y':'x')&&Math.abs(g.pos-n)<=12)
    return near?.pos??10*Math.round(n/10)
  })
}
function endPen(){
  if(!pen)return
  if(pen.limit)throw Error('Dokončete konstrukční geometrii kliknutím nebo ji zrušte klávesou Esc.')
  const {room,points}=pen
  check(points.length>=3,'Zadejte alespoň tři body.')
  if(area(points)<0)points.reverse()
  if(room){
    if(!update('Nový půdorys',doc=>wallReset(doc,points)))return
  }else if(pen.tool!=null)draft(s=>Object.assign(s.ops[pen.tool],{shape:'poly',points,x:0,y:0}))
  else draft(s=>{s.shape='poly';s.points=points;toolsCAD.topology(s)})
  pen=null;refresh()
}
function rememberPrefs(){
  Object.assign(prefs,{quality:view.quality,grid:view.grid.visible,dim:view.dim,
    left:!document.body.classList.contains('noLeft'),right:!document.body.classList.contains('noRight')})
  call('preferences',prefs).catch(problem)
}
function bind(){
  window.addEventListener('blur',()=>flatInput.cancel())
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flatInput.cancel()})
  $('cards').oncontextmenu=e=>{
    const button=e.target.closest('button[data-key]')
    if(!button)return
    const i=button.dataset.key,item=lib.list[i]
    if(!item)return
    e.preventDefault()
    const saved=lib.data.favorites?.includes(item.id)
    pop(e,[['add:'+i,'plus',item.kind==='materials'?'Použít dekor':'Vložit do projektu'],['favorite:'+i,'star',saved?'Odebrat z oblíbených':'Přidat do oblíbených']])
  }
  $('treeSearch').oninput=tree
  $('treeSearch').onkeydown=e=>{
    if(e.key==='Escape'){e.stopPropagation();$('treeSearch').value='';$('treeSearch').hidden=true;tree()}
  }
  $('tree').ondblclick=e=>{if(e.target.closest('[data-act^="only:"],[data-act^="chooseGroup:"]'))action('focus').catch(problem)}
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('#popup'))$('popup').hidden=true
  })
  document.addEventListener('click',e=>{
    const button=e.target.closest('[data-act]')
    if(button)action(button.dataset.act,button,e).catch(problem)
  })
  $('inspector').addEventListener('change',e=>{try{input(e.target)}catch(err){problem(err);panel()}})
  document.addEventListener('keydown',e=>{
    if(document.querySelector('dialog[open]'))return
    if(e.target.matches('input,textarea,select')){
      if(e.key==='Enter'&&!e.target.matches('textarea'))e.target.blur()
      return
    }
    const key=e.key.toLowerCase()
    if(key==='escape'){
      flatInput.cancel()
      pen=null;drag=null;flatDrag=null;view.cancelDrag();materialTarget='';$('popup').hidden=true
      view.isolate=false;view.setTool(tool='select')
      document.body.classList.remove('fullscreen')
      refresh();return
    }
    if(key==='enter'&&pen){try{endPen()}catch(e){problem(e)}return}
    const a=e.ctrlKey?({s:e.shiftKey?'saveAs':'save',n:'new',o:'open',z:e.shiftKey?'redo':'undo',y:'redo',d:'copy',a:'all',g:'group',f:'filterTree',k:'commands'}[key]):
      ({tab:'full',l:'layout19',b:'builder',k:'catalogue',delete:'remove',f1:'help',f:'focus',r:'rotate',s:'snap',m:'tool:measure',h:'hide',i:'isolate',g:'tool:translate',v:'tool:select','1':'3d','2':'plan','3':'front','4':'split'}[key])
    if(a){e.preventDefault();action(a,e.target,e).catch(problem)}
  })
  for(const handle of document.querySelectorAll('.grip')){
    handle.onpointerdown=e=>{
      handle.setPointerCapture(e.pointerId)
      const left=handle.classList.contains('left')
      handle.onpointermove=e=>document.body.style.setProperty(left?'--left':'--right',clamp(left?e.clientX:innerWidth-e.clientX,205,Math.min(450,innerWidth*.32))+'px')
      handle.onlostpointercapture=()=>{
        handle.onpointermove=null
        const n=parseFloat(document.body.style.getPropertyValue(left?'--left':'--right'))
        if(Number.isFinite(n))prefs[left?'leftWidth':'rightWidth']=n
        rememberPrefs()
      }
    }
  }
  for(const host of [$('flat'),$('plan'),$('front')]){
    host.onpointerdown=e=>{
      if(e.button!==0||flatDrag||e.isPrimary===false)return
      const svg=e.target.closest('svg')
      if(!svg)return
      const inverse=svg.getScreenCTM().inverse(),frame=svg.getAttribute('viewBox')
      const xy=mapPoint(e,svg,inverse)
      if(pen&&host===$('flat')){
        pen.points.push(xy)
        if(pen.limit===pen.points.length){
          const [start,end]=pen.points
          pen=null
          draft(s=>(s.lines??=[]).push(end?{start,end}:{start}))
          controls()
        }else drawSheets()
        return
      }
      const {vertex,point,center}=e.target.dataset
      const id=e.target.closest('[data-id]')?.dataset.id
      if(vertex==null&&point==null&&center==null&&!roomEdit)pick(id,e)
      if(host!==$('flat')||!id&&vertex==null&&point==null&&center==null)return
      if(!flatInput.begin(host,e))return
      flatDrag={id,xy,vertex,point,center,inverse,frame}
    }
    host.onpointermove=e=>{
      const svg=host.querySelector('svg')
      if(!svg)return
      const xy=mapPoint(e,svg,flatDrag?.inverse)
      coords(xy)
      if(!flatDrag||!flatInput.owns(e)||!host.hasPointerCapture(e.pointerId))return
      const f=flatDrag;f.end=xy
      if(f.point!=null||f.center!=null){
        const s=copy(cad.s)
        if(f.point!=null)s.points[f.point]=xy
        else [s.circles[f.center].x,s.circles[f.center].y]=xy
        $('sheet').innerHTML=CAD.sketchSVG(s)
      }else if(f.vertex!=null){
        const room=copy(p.room);room.points[f.vertex]=xy
        drawSheets({...p,room})
      }else if(f.id&&mode==='plan')dragObjects(f.id,sub(xy,f.xy),e.shiftKey)
      else if(f.id&&mode==='front')dragObjects(f.id,[xy[0]-f.xy[0],0,f.xy[1]-xy[1]],e.shiftKey)
      if(f.point!=null||f.vertex!=null||f.center!=null)$('sheet').firstElementChild?.setAttribute('viewBox',f.frame)
    }
    host.onlostpointercapture=host.onpointercancel=e=>flatInput.cancel(e)
    host.onpointerup=e=>{
      if(!flatInput.end(e))return
      const f=flatDrag;flatDrag=null
      if(!f?.end)return
      if(f.center!=null)draft(s=>{[s.circles[f.center].x,s.circles[f.center].y]=f.end})
      else if(f.point!=null)draft(s=>s.points[f.point]=f.end)
      else if(f.vertex!=null)update('Přesunout vrchol',doc=>doc.room.points[f.vertex]=f.end)
      else dropObjects()
    }
    host.oncontextmenu=e=>{e.preventDefault();if(pen)endPen();else pop(e,contextList())}
  }
}
function dropLibrary(index,e){
  try{
    const svg=e.target.closest('#sheet svg,#plan svg,#front svg')
    const item=lib.item(index)
    if(item.material){
      const id=svg?e.target.closest('[data-id]')?.dataset.id:view.pick(e)?.id
      if(id&&!selection.includes(id))pick(id,{force:true})
      return insert(item)
    }
    if(!item.sketch&&!e.target.closest('#viewport,#plan')&&!(mode==='plan'&&svg)){
      return toast('Přetáhněte nábytek do 3D pohledu nebo půdorysu.',true)
    }
    insert(item,svg?mapPoint(e,svg):view.floor(e))
  }catch(err){problem(err)}
}
async function boot(){
  const init=await connect(onEvent)
  test=init.test;recent=init.recent
  cat=catalog(init.catalog)
  lib=new Library(init.library,cat,{project:()=>p,drop:dropLibrary})
  view=new Viewport($('viewport'),cat,{
    pick,coords,drag:dragObjects,drop:dropObjects,error:problem,cancel(){drag=null;refresh()},
    edge(id,edge){
      if(!cad||cad.id!==id||!edge)return false
      const op=cad.s.ops.at(-1)
      if(['fillet','chamfer'].includes(op?.op)&&cad.changed)draft(s=>s.ops.at(-1).edge=edge)
      else draft(s=>s.ops.push({...operation('fillet'),edge,r:2}))
      toast('Vybrána hrana '+edge+' · potvrďte přepočet');return true
    },
    camera:state=>{if(p)p.camera=state},
    measured:m=>{$('status').textContent=m;toast(m)},
    transform(id,xyz,angle){update('Transformovat',doc=>{const o=obj(doc,id);delete o.wall;delete o.link;[o.x,o.y,o.z]=xyz;o.angle=angle})},
    menu(e,id){if(id&&!selection.includes(id))pick(id);pop(e,contextList())}
  })
  bindView19(view,$('orientation'),action)
  prefs=!test&&init.preferences&&typeof init.preferences==='object'&&!Array.isArray(init.preferences)?init.preferences:{}
  applyPreferences(view,prefs)
  nav2=new SheetNavigation($('flat'),()=>mode)
  bind();icons()
  // Opening a file must not build the 35 demo objects, upload their
  // textures and compile two sets of shaders in the same startup frame.
  const direct=init.startup&&!init.recovery&&!test
  let startupError
  if(direct){
    try{await load('open','startup')}
    catch(e){startupError=e}
  }
  if(!p){
    const demo=kitchen(cat)
    start(demo,[demo.objects[0].id])
  }
  await Promise.race([view.ready().catch(problem),delay(5500)])
  view.paint()
  $('splash').remove()
  if(windowsHost)await call('presented')
  if(startupError)problem(startupError)
  if(test){
    const qa=await import('./qa.js')
    await qa.run({view,cat,lib,load,action,runRender,save,output,build,pick,state:()=>({p,selection,issues}),start,insert,delay})
    return
  }
  if(init.recovery){
    if(await form('Obnovit rozpracovaný návrh?',note('Po předchozím ukončení zůstala automatická záloha. Po obnovení ji uložte jako vlastní projekt.'),'Obnovit'))return load('open','restore')
  }
  if(init.startup&&!direct)await load('open','startup')
}
boot().catch(e=>{
  $('splash')?.remove()
  $('status').textContent='Chyba spuštění · '+e.message
  problem(e);console.error(String(e.stack))
  if(test)call('finish',{ok:false,error:String(e.stack)})
  else if(windowsHost)call('viewFailure',String(e.stack)).catch(()=>{})
})

async function startRender(){
  check(!rendering,'Výpočet už probíhá.')
  const r=p.render
  const skies=Object.fromEntries(Object.values(cat).filter(i=>i.kind==='hdri').map(i=>[i.id,i.name]))
  const out=await form('Vizualizace · Cycles',select('env','Prostředí HDRI',r.env,skies)+
    row(num('width','Šířka',r.width,'px'),num('height','Výška',r.height,'px'),num('samples','Vzorky',r.samples,''))+
    row(num('sun','Síla slunce',r.sun,''),num('azimuth','Azimut',r.azimuth,'°'),num('altitude','Výška slunce',r.altitude,'°'))+
    row(num('ambient','Síla HDRI',r.ambient,''),num('light','Světlo v místnosti',r.light,'W'),num('exposure','Expozice',r.exposure,'EV'))+
    row(num('fov','Úhel kamery',view.perspective.fov,'°'),select('ext','Formát','png',{png:'PNG',jpg:'JPEG'}))+
    toggle('ceiling','Uzavřít scénu stropem',r.ceiling)+toggle('denoise','Odšumování',r.denoise)+toggle('gpu','Preferovat GPU',r.gpu)+
    note('Použije se aktuální kamera a viditelné stěny. Zavřený strop může výhled zakrýt. Výpočet poběží na pozadí.'),'Vybrat soubor a spustit')
  if(!out)return
  const {ext,fov,...cfg}=out
  check([cfg.width,cfg.height].every(x=>Number.isInteger(x)&&x>=64&&x<=8192)&&cfg.samples>=1&&cfg.samples<=4096&&fov>=10&&fov<150,'Rozměry 64–8192 px, počet vzorků 1–4096, úhel 10 až 149°.')
  if(mode!=='split'&&mode!=='3d')setMode('3d')
  if(view.factory.mode!=='texture')view.factory.mode='texture'
  view.perspective.fov=fov;view.perspective.updateProjectionMatrix()
  update('Nastavení vizualizace',doc=>{doc.render=cfg;doc.camera=view.cameraState()})
  await runRender(ext,p.title)
}
async function runRender(ext,title){
  rendering=true
  $('progress').hidden=false
  preparing=true;abortPreparation=false
  progress('Připravuji geometrii a materiály…')
  try{
    await delay(50)
    const request=await view.job(ext,title)
    preparing=false
    if(abortPreparation){rendering=false;$('progress').hidden=true;toast('Příprava zastavena');return}
    const path=await call('render',request)
    if(!path){rendering=false;$('progress').hidden=true;return}
    progress('Spouštím Cycles…')
    return path
  }catch(e){preparing=false;rendering=false;$('progress').hidden=true;throw e}
}
function progress(t){
  $('progress').innerHTML='Cycles  ·  '+esc(t)+' &nbsp; '+btn('cancel','square','Zastavit','','soft')
  icons($('progress'))
}
async function onEvent(kind,msg){
  if(kind==='closing'){
    if(documents.pending){toast('Probíhá '+documents.pending+'. Počkejte na dokončení.');return}
    if(rendering&&!await form('Probíhá výpočet',note('Zavřením aplikace se výpočet přeruší.'),'Pokračovat'))return
    if(!await consent())return
    clearTimeout(autoTimer);await call('close')
  }
  if(kind==='progress')progress(msg)
  if(kind==='rendered'||kind==='failed'){
    $('progress').hidden=true
    rendering=false
    toast(kind==='rendered'?'Obraz uložen do '+msg:msg,kind==='failed')
    window.dispatchEvent(new CustomEvent('renderEnd',{detail:{kind,msg}}))
  }
}
async function output(ext){
  let data
  if(ext==='pdf')data=['plan','front'].map(m=>blueprint(p,m,[],{print:true}))
  else if(ext==='png'){
    if(!['3d','split'].includes(mode))setMode('3d')
    view.resize();await view.ready();view.paint()
    data=view.canvas.toDataURL('image/png').split(',')[1]
  }else if(ext==='step'){
    if(cad?.changed)await rebuild()
    check(['cad','step'].includes(one()?.type),'Vyberte těleso CAD nebo STEP.')
    if(one().type==='step'){
      const [w,d,h]=one().mesh.dimensions
      check(Math.abs(w-one().w)+Math.abs(d-one().d)+Math.abs(h-one().h)<.001,'STEP vyžaduje původní měřítko. Změněnou velikost můžete exportovat jako GLB nebo STL.')
    }
    data=sourceSpec(one().spec||{mode:'step',stepAsset:one().asset,ops:[]})
  }else if(ext==='json')data=lib.data
  else data=await view.export(ext)
  const path=await call('export',{title:p.title,data,ext})
  if(path)toast('Uloženo · '+path)
}
const contextList=()=>[
  ...(selection.length===1&&one()?.type==='builder'?[['editBuilder','component','Upravit konstrukci']]:[]),
  ['layout19','align-start-vertical','Přesné rozmístění','L'],['array','copy','Opakovat výběr'],['dock','move-3d','Vazba na výrobek'],
  ['focus','scan','Přiblížit','F'],['copy','copy','Duplikovat','Ctrl+D'],['rotate','rotate-cw','Otočit o 90°','R'],
  ['mirror','flip-horizontal-2','Zrcadlit'],['hide','eye-off','Skrýt','H'],['reveal','eye','Zobrazit vše'],['isolate','scan','Izolovat','I'],null,
  ['parts','component','Dílce'],['template','bookmark-plus','Uložit šablonu'],['remove','trash-2','Smazat','Del']]
function wallReset(doc,points){
  doc.room.points=points;doc.room.walls=[];doc.room.openings=[]
  for(const o of doc.objects)delete o.wall
}
function editWalls(doc,i,remove){
  const r=doc.room,e=edges(r.points)[i]
  const cut=remove?i:i+1
  const paired=[...r.openings.map(o=>[o,'wall']),...doc.objects.filter(o=>o.wall).map(o=>[o.wall,'i'])]
  for(const [a,k] of paired){
    if(remove&&a[k]===i)throw Error('Před odstraněním vrcholu odpojte jeho otvory a vazby.')
    if(a[k]>i)a[k]+=remove?-1:1
  }
  if(remove){r.points.splice(i,1);r.walls.splice(i,1)}
  else{r.points.splice(cut,0,mul(add(e.a,e.b),.5));r.walls.splice(cut,0,r.walls[i])}
}
function insertOpening(doc,door){
  const r=doc.room
  for(const edge of edges(r.points)){
    const o=opening(edge.i,door)
    const os=r.openings.filter(x=>x.wall===edge.i).sort((a,b)=>a.offset-b.offset)
    let offset=100
    for(const a of os){
      if(a.offset-offset>=o.w+50)break
      offset=a.offset+a.w+100
    }
    if(edge.len-offset>=o.w){
      o.offset=offset
      r.openings.push(o)
      return
    }
  }
  throw Error('Chybí volný úsek stěny pro další otvor.')
}
async function action(key,anchor,event={}){
  const [a,arg]=key.split(':'),i=Number(arg),o=one()
  if(anchor?.closest?.('#popup')){
    const rect=anchor.getBoundingClientRect()
    anchor={clientX:rect.left,clientY:rect.top}
  }
  $('popup').hidden=true
  if(a==='commands')return openCommands(p,action)
  if(a==='layout19'){
    check(selection.length,'Nejprve vyberte nábytek nebo sestavu.')
    if(cad?.changed)await rebuild()
    return layoutSelection(p,selection,update)
  }
  if(a==='favorite'){
    const item=lib.list[i]
    if(!item)return
    const ids=new Set(lib.data.favorites)
    if(ids.has(item.id))ids.delete(item.id)
    else ids.add(item.id)
    await lib.store({...lib.data,favorites:[...ids]})
    toast(ids.has(item.id)?'Přidáno do oblíbených':'Odebráno z oblíbených')
    return
  }
  if(a==='foldTree'){
    const ids=new Set(p.objects.flatMap(o=>trail(o)))
    const fold=[...ids].some(id=>!collapsed.has(id))
    collapsed.clear()
    if(fold)for(const id of ids)collapsed.add(id)
    $('treeSearch').value='';$('tree').hidden=false;tree()
    if(!ids.size)toast('Projekt nemá skupiny. Výběr seskupíte pomocí Ctrl+G.')
    return
  }
  if(a==='projection'){
    if(!['3d','split'].includes(mode))setMode('3d')
    view.navigation.toggleProjection();controls();return
  }
  if(a==='file')return pop(anchor,[['new','file-plus','Nový projekt','Ctrl+N'],['open','folder-open','Otevřít…','Ctrl+O'],['save','save','Uložit','Ctrl+S'],['saveAs','save-all','Uložit jako…','Ctrl+Shift+S'],null,
      ['examples','layout-grid','Ukázkové projekty'],['sample:0','chef-hat','Kuchyně L'],['sample:1','door-open','Skříň pod šikminou'],['sample:2','pen-tool','Deska s otvorem'],null,
    ...recent.slice(0,5).map((path,i)=>['recent:'+i,'clock-3',path.split(/[\\/]/).at(-1)]),['manage','folder-input','Import a knihovna'],['help','book-open','Nápověda','F1']])
  if(a==='examples')return examples(lib,load)
  if(a==='components')return (await import('./catalogue31.js')).chooseComponent({library:lib,browse:true})
  if(a==='manage')return pop(anchor,[['components','boxes','Výrobní knihovna'],['import','file-box','Importovat model nebo DXF'],['texture','image-plus','Vytvořit materiál'],['merge','folder-input','Importovat knihovnu'],['out:json','folder-output','Exportovat knihovnu'],['deleteTemplate','trash-2','Odebrat vlastní šablonu']])
  if(a==='production'){
    if(cad?.changed)await rebuild()
    const {openProduction}=await import('./make30.js')
    return openProduction(p,lib.materials,selection,{
      legacy:()=>action('report'),
      highlight:(source,key,issue)=>{
        const object=p.objects.find(o=>o.id===source)
        if(!object)return
        if(object.hidden)return toast('Výrobek je skrytý. V nabídce Sestava zvolte Zobrazit vše.',true)
        flatInput.cancel();view.cancelDrag();cad=pen=null
        view.isolate=false;mode='3d'
        pick(source,{force:true,altKey:true},key)
        view.view('selection')
        if(issue&&object.type==='builder')action('editBuilder',null,{issue32:issue}).catch(e=>toast(e.message,true))
      }
    })
  }
  if(a==='export')return pop(anchor,[['out:png','image','Obraz 3D · PNG'],['out:pdf','file-text','Kótované pohledy · PDF'],['audit','clipboard-check','Kontrola projektu'],null,['out:glb','box','Scéna · GLB'],['out:stl','triangle','Síť · STL'],['out:obj','box','Geometrie · OBJ'],['out:step','component','Těleso CAD · STEP']])
  if(a==='out')return output(arg)
  if(a==='render')return startRender()
  if(a==='cancel'){
    if(preparing){abortPreparation=true;$('progress').textContent='Dokončuji přerušení přípravy…';return}
    return call('cancel')
  }
  if(a==='save'||a==='saveAs'){
    if(pen)endPen()
    if(cad?.changed)await rebuild()
    return save(a==='saveAs')
  }
  if(['new','open','sample','recent'].includes(a))return load(a,arg)
  if(a==='rename'){
    const v=await form('Název projektu',text('title','Název',p.title),'Přejmenovat')
    if(v?.title?.trim())update('Přejmenovat',doc=>doc.title=v.title.trim())
    return
  }
  if(a==='undo'||a==='redo'){
    if(pen&&a==='undo'){pen.points.pop();drawSheets();return}
    if(cad&&(a==='undo'?cad.before:cad.after).length){
      const redo=a==='redo'
      ;(redo?cad.before:cad.after).push(cad.s)
      cad.s=(redo?cad.after:cad.before).pop()
      cad.changed=true;cad.result=null;editTurn++;setDirty(true);header();panel();drawSheets();previewDraft()
      return
    }
    const label=history.move(a==='redo')
    if(label){
      p=history.p;revision++;setDirty(true);pen=null;cad=null
      if(mode==='sketch')mode='3d'
      refresh()
      toast((a==='undo'?'Zpět · ':'Znovu · ')+label)
    }
    return
  }
  if(a==='catalogue'){
    if(cad?.changed)await rebuild()
    return gallery(lib,insert)
  }
  if(a==='lib'){lib.change(arg);return}
  if((a==='add'||a==='import')&&cad?.changed)await rebuild()
  if(a==='add')return insert(lib.item(i))
  if(a==='import')return insert(await lib.import())
  if(a==='texture')return lib.custom()
  if(a==='merge')return lib.merge()
  if(a==='workspace'){
    const next=await settings(view,prefs)
    if(next){
      applyPreferences(view,prefs=next)
      rememberPrefs()
      refresh();view.resize();view.draw()
      toast('Nastavení pracovního prostředí uloženo')
    }
    return
  }
  if(a==='audit'){
    if(cad?.changed)await rebuild()
    const {showAudit}=await import('./audit20.js')
    const result=await showAudit(p,cat,issues)
    if(result?.action==='report')return action('production')
    if(result?.action==='focus'){
      const ids=result.ids.filter(id=>p.objects.some(o=>o.id===id&&!o.hidden))
      if(!ids.length)return toast('Výrobek je skrytý. V nabídce Sestava zvolte Zobrazit vše.')
      flatInput.cancel()
      view.cancelDrag()
      selection=ids;cad=null;roomEdit=false;part=null;pen=null;materialTarget=''
      if(mode!=='split'&&mode!=='3d')mode='3d'
      refresh();view.view('selection')
    }
    return
  }
  if(a==='report'){
    if(cad?.changed)await rebuild()
    return (await import('./report.js')).showReport(p,selected(p),lib.materials)
  }
  if(a==='dock'){
    const result=await dockForm(p,selected(p))
    if(result)return update('Propojit výrobky',doc=>{
      const o=obj(doc,result.id)
      delete o.wall;delete o.followWidth
      o.link=result.link
    },[result.id])
    return
  }
  if(a==='deleteTemplate')return lib.remove()
  if(a==='template'){
    if(cad?.changed)await rebuild()
    return lib.template(selected(p),p)
  }
  if(a==='builder'||a==='editBuilder'){
    if(cad?.changed)await rebuild()
    const {openBuilder}=await import('./builder.js')
    const source=a==='editBuilder'?one():null
    const beforeSave=product=>{
      if(!source)return
      const controlled=source.link?.mode==='dock'?Object.keys(source.link.fit||{}):[]
      check(controlled.every(key=>product[key]===source[key]),'Některé rozměry řídí vazba na jiný výrobek. Obnovte původní hodnoty nebo nejprve upravte vazbu.')
      history.preview(doc=>{
        const i=doc.objects.findIndex(v=>v.id===product.id)
        check(i>=0,'Výrobek v tomto projektu chybí.')
        doc.objects[i]=copy(product)
      })
    }
    const edited=await openBuilder({object:source,materials:lib.materials,library:lib,part,beforeSave,issue:event?.issue32})
    if(!edited)return
    if(a==='builder'){cad=null;pen=null;if(mode==='sketch')setMode('3d')}
    return update(a==='editBuilder'?'Upravit výrobek':'Přidat výrobek',doc=>{
      if(a==='editBuilder')doc.objects[doc.objects.findIndex(v=>v.id===edited.id)]=edited
      else{
        const {cx,cy}=bounds(doc.room.points)
        edited.x=Math.round(cx-edited.w/2);edited.y=Math.round(cy-edited.d/2)
        if(snapOn)snap(doc,edited)
        if(!searchSpace(doc,edited))toast('Volné místo nebylo nalezeno. Upravte polohu výrobku.',true)
        doc.objects.push(edited)
      }
      const ids=[edited.mat,edited.front,...edited.nodes.map(n=>n.mat),...pieces(edited).map(b=>b.mat)]
      for(const id of ids)if(!cat[id]&&lib.materials[id])doc.materials[id]=lib.materials[id]
    },[edited.id])
  }
  if(a==='left'||a==='right'||a==='full'){
    document.body.classList.toggle({left:'noLeft',right:'noRight',full:'fullscreen'}[a])
    if(a!=='full')rememberPrefs()
    return
  }
  if(a==='filterTree'||a==='tree'){
    const search=$('treeSearch')
    if(a==='filterTree'){
      document.body.classList.remove('noLeft','fullscreen')
      $('tree').hidden=false
      search.hidden=event.ctrlKey?false:!search.hidden
    }else{
      $('tree').hidden=!$('tree').hidden
      search.hidden=true
    }
    if(search.hidden){search.value='';tree()}
    else {search.focus();search.select()}
    return
  }
  if(a==='foldGroup'){
    if(collapsed.has(arg))collapsed.delete(arg);else collapsed.add(arg)
    tree();return
  }
  if(a==='chooseGroup'){
    const ids=p.objects.filter(o=>trail(o).includes(arg)).map(o=>o.id)
    if(event.ctrlKey||event.shiftKey)selection=ids.every(id=>selection.includes(id))?selection.filter(id=>!ids.includes(id)):[...new Set([...selection,...ids])]
    else selection=ids
    part=null;roomEdit=false;refresh();return
  }
  if(a==='nameGroup'){
    const value=await form('Přejmenovat skupinu',text('label','Název',p.groupNames?.[arg]||'Skupina'),'Uložit')
    if(value?.label.trim())update('Název skupiny',doc=>{doc.groupNames??={};doc.groupNames[arg]=value.label.trim()})
    return
  }
  if(a==='only')return pick(arg,{...event,force:true,ctrlKey:event.ctrlKey,shiftKey:event.shiftKey,altKey:event.altKey})
  if(a==='visible')return update('Viditelnost',doc=>{const x=obj(doc,arg);x.hidden=!x.hidden})
  if(a==='tool'){
    if(!['3d','split'].includes(mode)&&arg!=='select')setMode('3d')
    tool=arg;view.setTool(arg)
    header();controls();return
  }
  if(a==='snap'){snapOn=!snapOn;header();return}
  if(['plan','front','3d','split','sketch'].includes(a))return setMode(a)
  if(a==='resetSheet'){nav2.reset();drawSheets();return}
  if(a==='bookmark'){
    const c=await form('Uložit pohled',text('name','Název pohledu','Pohled '+((p.views||[]).length+1)),'Uložit')
    if(c?.name.trim())update('Uložit pohled',doc=>(doc.views??=[]).push({name:c.name.trim(),camera:view.cameraState(),wall:view.wallMode,roof:!!view.roof}))
    return
  }
  if(a==='recall'){
    const v=p.views[i];view.wallMode=v.wall;view.roof=v.roof;view.view('restore',v.camera);controls();return
  }
  if(a==='forgetView'){
    const c=await form('Odebrat pohled',select('id','Pohled',0,Object.fromEntries(p.views.map((v,j)=>[j,v.name]))),'Odebrat')
    if(c)update('Odebrat pohled',doc=>doc.views.splice(Number(c.id),1))
    return
  }
  if(a==='camera'||a==='focus'){
    if(!arg&&a==='camera')return pop(anchor,[...Object.entries({home:'Perspektiva',interior:'Pohled do interiéru',iso:'Izometrie',front:'Zepředu',back:'Zezadu',top:'Shora',bottom:'Zdola',left:'Zleva',right:'Zprava'}).map(([v,n])=>['camera:'+v,'box',n]),null,['projection','box','Přepnout projekci','P'],['bookmark','bookmark-plus','Uložit tento pohled'],...(p.views||[]).map((v,j)=>['recall:'+j,'camera',v.name]),...(p.views?.length?[['forgetView','trash-2','Odebrat pohled']]:[])])
    if(!['3d','split'].includes(mode))setMode('3d')
    view.view(a==='focus'?(selection.length?'selection':'home'):arg);controls();return
  }
  if(a==='eco'){
    view.economy(view.quality!=='eco')
    rememberPrefs();controls()
    toast(view.quality==='eco'?'Úsporné zobrazení bez stínů':'Obnovena předchozí kvalita')
    return
  }
  if(a==='shading'){
    if(!arg)return pop(anchor,[['shading:texture','palette','Texturovaný'],['shading:solid','box','Stínovaný'],['shading:wire','grid-3x3','Drátový'],['shading:xray','layers','Průhledný'],null,['eco','gauge',view.quality==='eco'?'Obnovit kvalitu':'Úsporné zobrazení'],['workspace','settings-2','Nastavení grafiky']])
    view.factory.mode=arg;refresh();return
  }
  if(a==='walls'){
    if(!arg)return pop(anchor,[['walls:auto','wallpaper','Automaticky'],['walls:all','square','Všechny stěny'],['walls:off','eye-off','Bez stěn'],['ceiling','panel-top','Zobrazit / skrýt strop']])
    view.wallMode=arg;view.draw();return
  }
  if(a==='dims'||a==='grid'||a==='ceiling'){
    if(a==='dims')view.dim=!view.dim
    if(a==='grid')view.grid.visible=!view.grid.visible
    if(a==='ceiling')view.roof=!view.roof
    rememberPrefs();view.draw();drawSheets();controls();return
  }
  if(a==='issues')return form('Kontrola návrhu',note('Kontrolují se dílce v aktuální poloze, otvory v deskách a přístup ke dveřím. Sítě, šikmé a zaoblené díly mohou mít větší obálku. Vyberte problém pro přiblížení.')+
    (issues.map((v,j)=>row(small('findIssue:'+j,'scan',v.message,'Přiblížit','soft issueLine'))).join('')||note('Nenašel jsem průniky mezi objekty.')),'')
  if(a==='findIssue'){
    $('dialog').close()
    selection=issues[i].ids.slice();roomEdit=false;part=null
    if(mode!=='split'&&mode!=='3d')mode='3d'
    refresh();view.view('selection');return
  }
  if(a==='room'){
    if(cad?.changed)await rebuild()
    cad=null;pen=null;roomEdit=true;selection=[];materialTarget='';document.body.classList.remove('noRight')
    mode='plan';refresh();return
  }
  if(a==='simple'||a==='leaveCad'){
    if(cad?.changed)await rebuild()
    cad=null;pen=null;roomEdit=false
    if(mode==='sketch')mode='split'
    refresh();return
  }
  if(a==='cad'||a==='newCad'||a==='editCAD'){
    if(a!=='newCad'&&o?.type==='step'){
      const [w,d,h]=o.mesh.dimensions
      check(Math.abs(w-o.w)+Math.abs(d-o.d)+Math.abs(h-o.h)<.001,'Před přesnou úpravou použijte původní měřítko STEP.')
      return enterCad(o,{...sketch(),mode:'step',w,d,h,stepAsset:o.asset})
    }
    if(cad?.changed&&!await form('Rozpracovaná skica',note('Přejete si zahodit úpravy skici?'),'Zahodit'))return
    return enterCad(a!=='newCad'&&o?.type==='cad'?o:null)
  }
  if(a==='build')return rebuild()
  if(a==='dxf')return insert(await lib.import())
  if(a==='drawRoom'||a==='drawProfile'){
    if(a==='drawRoom'&&!await form('Nový obrys',note('Po uzavření nového půdorysu se odstraní stávající otvory, povrchy stěn a jejich vazby. Body kreslete po směru hodinových ručiček.'),'Kreslit'))return
    pen={room:a==='drawRoom',points:[]}
    setMode(pen.room?'plan':'sketch');panel();return
  }
  if(a==='rect'){
    const b=bounds(p.room.points)
    if(await form('Obdélníkový půdorys',note('Nahradí obrys, odstraní otvory a odpojí vazby na stěny.'),'Nahradit'))update('Obdélník',doc=>wallReset(doc,rectangle(b.w,b.d)))
    return
  }
  if(a==='door'||a==='window'){
    if(update('Vložit otvor',doc=>insertOpening(doc,a==='door'))){
      const sections=$('inspector').querySelectorAll('details:first-of-type > details')
      if(sections.length)sections[p.room.openings.length-1].open=true
    }
    return
  }
  if(a==='addRidge')return update('Přidat zlom střechy',doc=>{
    const r=doc.room,points=r.ridges??=[]
    const stops=[{at:0,h:r.height},...points,{at:1,h:r.height+r.slope}]
    let best=0
    for(let j=1;j<stops.length-1;j++)if(stops[j+1].at-stops[j].at>stops[best+1].at-stops[best].at)best=j
    const l=stops[best],end=stops[best+1]
    points.splice(best,0,{at:(l.at+end.at)/2,h:(l.h+end.h)/2+450})
  })
  if(a==='dropRidge')return update('Zrušit zlom střechy',doc=>doc.room.ridges.splice(i,1))
  if(a==='delOpening')return update('Odebrat otvor',doc=>doc.room.openings.splice(i,1))
  if(a==='splitWall'||a==='delWall')return update('Upravit stěnu',doc=>editWalls(doc,i,a==='delWall'))
  if(a==='pin'||a==='segment'||a==='customProfile'){
    check(cad.s.mode!=='step','Přímo nad STEP lze pro vlastní nástroj načíst DXF.')
    pen={room:false,points:[],tool:a==='customProfile'?i:null,limit:a==='pin'?1:a==='segment'?2:0}
    setMode('sketch');panel();return
  }
  if(a==='toolDXF'){
    const current=cad
    const imported=await lib.import()
    if(!imported||current!==cad)return
    check(imported.sketch,'Zvolte uzavřený profil DXF.')
    return draft(s=>Object.assign(s.ops[i],{shape:'poly',points:imported.sketch.points,x:0,y:0}))
  }
  if(toolsCAD.actions.includes(a))return toolsCAD.apply(a,i,cad.s,draft)
  if(a==='op'){
    if(!arg)return pop(anchor,Object.entries(CAD.ops).map(([key,title])=>['op:'+key,'box',title]))
    return draft(s=>s.ops.push({...operation(arg),sides:6,h:s.h+10}))
  }
  if(a==='dropOp')return draft(s=>s.ops.splice(i,1))
  if(a==='delConstraint')return draft(s=>s.constraints.splice(i,1))
  if(a==='dropPt')return draft(s=>{check(s.points.length>3,'Zachovejte alespoň tři body.');s.points.splice(i,1);toolsCAD.topology(s)})
  if(a==='addPt')return draft(s=>s.points.push(mul(add(s.points[0],s.points.at(-1)),.5)))
  if(a==='editPts'){
    const c=await form('Úprava obrysu',select('mode','Operace','offset',{offset:'Odsazení obrysu',mirror:'Zrcadlit kolem X',move:'Posun v X',extend:'Prodloužit / zkrátit'})+num('i','Číslo hrany',1,'')+num('value','Hodnota',20)+note('Záporná délka hranu zkrátí.'))
    if(c)draft(s=>CAD.changePoints(s,c.mode,c.i-1,c.value))
    return
  }
  if(a==='constraint'){
    const c=await form('Nová vazba',select('kind','Typ','length',CAD.constraints)+row(num('i','Bod / hrana A',1,''),num('j','Bod / hrana B',2,''))+num('value','Hodnota v mm / °',500,'')+note('Hrana začíná ve stejně číslovaném bodě. Hodnota se používá pro délku, vzdálenost, symetrii a úhel.'))
    if(c)draft(s=>{
      c.i--;c.j--
      check(s.points[c.i]&&s.points[c.j],'Neplatné číslo bodu.')
      c.at=copy(s.points[c.i]);s.constraints.push(c)
    })
    return
  }
  if(a==='wizard')return createLayout()
  if(a==='assembly')return pop(anchor,[['wizard','layout-template','Průvodce sestavou'],['dock','move-3d','Vazba na výrobek'],['array','copy','Opakovat výběr'],null,['group','group','Seskupit','Ctrl+G'],['ungroup','ungroup','Rozdělit skupinu'],['counter','layers-2','Společná deska'],['template','bookmark-plus','Uložit šablonu'],null,['all','box-select','Vybrat vše','Ctrl+A'],['reveal','eye','Zobrazit vše'],['more','ellipsis','Další operace']])
  if(a==='all'){selection=p.objects.filter(x=>!x.hidden).map(x=>x.id);roomEdit=false;part=null;refresh();return}
  if(a==='more')return pop(anchor,contextList().filter(c=>!c||!['dock','array','template','reveal'].includes(c[0])))
  if(a==='reveal'){view.isolate=false;return update('Zobrazit vše',doc=>doc.objects.forEach(o=>o.hidden=false))}
  if(a==='scheme'){
    check(o,'Vyberte nábytek.')
    const list=lib.data.schemes??=[]
    if(arg==='new'){
      const c=await form('Uložit kombinaci materiálů',text('name','Název',o.name)+note('Uloží základní povrch, čela, čalounění a případná přiřazení konkrétních dílců.'),'Uložit')
      if(c?.name.trim()){
        list.push({name:c.name.trim(),mat:o.override||o.mat,front:o.front||o.mat,cloth:o.cloth,template:o.template,parts:copy(o.parts),materials:p.materials})
        await lib.store();toast('Kombinace uložena')
      }
    }else if(arg==='delete'){
      const c=await form('Odebrat kombinaci',select('index','Kombinace',0,Object.fromEntries(list.map((v,j)=>[j,v.name]))),'Odebrat')
      if(c){list.splice(Number(c.index),1);await lib.store()}
    }else if(arg&&list[i]){
      const v=list[i]
      update('Použít kombinaci',doc=>{
        Object.assign(doc.materials,v.materials)
        for(const target of selected(doc)){
          target.mat=v.mat;target.front=v.front
          if(target.cloth)target.cloth=v.cloth||v.front
          if(target.type==='model')target.override=v.mat
          if(target.template&&target.template===v.template)target.parts=copy(v.parts)
        }
      })
    }else return pop(anchor,[['scheme:new','bookmark-plus','Uložit kombinaci'],...list.map((v,j)=>['scheme:'+j,'palette',v.name]),...(list.length?[null,['scheme:delete','trash-2','Odebrat kombinaci']]:[])])
    return
  }
  if(a==='material'||a==='whole'){
    materialTarget=arg||'all'
    document.body.classList.remove('noLeft')
    lib.change('mat')
    toast('Vyberte materiál v knihovně vlevo')
    return
  }
  if(a==='help')return form('Ovládání Dílny','<p>Levým tlačítkem přetáhněte objekt. Tažením po volném prostoru otáčíte kamerou. Pravé tlačítko posouvá pohled, kolečko přibližuje.</p><p><b>Ctrl + klik</b> přidá výběr, <b>Alt + klik</b> vybere dílec. V panelu vlastností lze upravit jednotlivé plochy. Při měření přidržením Alt přichytíte vrchol, Shift změří hranu dílce. U síťových dekorací se měří hrana trojúhelníku. K otevře katalog nábytku. V režimu CAD vybírá Shift a klik hranu pro zaoblení.</p><p><b>B</b> otevře konstrukci vlastního nábytku. V nabídce Sestava propojíte dva výrobky nebo uložíte celou skupinu jako šablonu. <b>Ctrl+F</b> hledá ve stromu. Párové otvory vytvoříte v Konstrukci na kartě <b>Spoje</b>. Tlačítko <b>Výroba</b> otevře kusovník, nákupní seznam a nářez. Přes Ctrl+K vyhledejte Výrobní knihovnu. Kvalitu a rozložení panelů nastavíte tlačítkem vedle otazníku.</p><p><b>V</b> výběr · <b>G</b> posun · <b>R</b> otočení · <b>M</b> měření · <b>F</b> přiblížit · <b>I</b> izolovat · <b>Tab</b> celá plocha · <b>Esc</b> zrušit</p><p>V režimu CAD potvrďte změny tlačítkem Přepočítat. Při kreslení dokončete obrys klávesou Enter.</p>'+note('Dílna 3.2.0 · Jen pro osobní nekomerční použití. Podmínky editoru najdete v LICENSE. Zdroje, vlastní licence knihoven a samostatného skriptu pro Blender uvádí docs/LICENCE.md.'),'')
  check(o,'Vyberte nejprve objekt ve scéně.')
  if(a==='partSheet'){
    const b=pieces(o).find(t=>t.key===arg)
    check(b,'Vyberte dílec.')
    const pages=sheets(o,b,lib.materials)
    const out=await form('Detail dílce','<div class="detailSheet">'+pages.join('')+'</div>','Uložit PDF')
    if(out){
      const target=await call('export',{title:o.name+' – '+b.name,data:pages,ext:'pdf'})
      if(target)toast('Uloženo · '+target)
    }
    return
  }
  if(a==='resetFronts')return change('Sjednotit dělení',o=>{
    for(const k of ['rows','doorWidths','rowHeights','hand','heights','drawerHeight','openDoors','openDrawers'])delete o.sections[i][k]
  })
  if(a==='group')return update('Seskupit',doc=>organize(doc,selection))
  if(a==='ungroup')return update('Rozdělit skupinu',doc=>separate(doc,selection))
  if(a==='align'||a==='distribute'){
    const {mode,gap,link}=fieldData('align')
    return update('Zarovnat sestavu',doc=>{
      const list=selected(doc)
      if(a==='distribute'){
        distribute(list,fieldData('align').axis)
      }else for(let j=1;j<list.length;j++){
        const current=list[j],base=list[['after','before','above'].includes(mode)?j-1:0]
        delete current.link
        place(current,base,mode,gap)
        if(link)current.link={id:base.id,mode,gap}
      }
    })
  }
  if(a==='delta'){
    const d=fieldData('delta')
    return update('Posunout skupinu',doc=>selected(doc).forEach(o=>{delete o.wall;if(!selection.includes(o.link?.id))delete o.link;o.x+=d.x;o.y+=d.y;o.z+=d.z}))
  }
  if(a==='counter'){
    const c=linkedCounter(selected(p))
    return update('Společná deska',doc=>doc.objects.push(c),[c.id])
  }
  if(a==='detachTop')return change('Odpojit desku',o=>delete o.support)
  if(a==='scale'){
    const v=await form('Měřítko modelu',num('factor','Násobek',1,''))
    if(v)return change('Změna měřítka',o=>{o.w*=v.factor;o.d*=v.factor;o.h*=v.factor})
    return
  }
  if(a==='replace'){
    const c=Object.fromEntries(Object.values(lib.materials).filter(o=>o.kind==='materials').map(o=>[o.id,o.name]))
    const v=await form('Výměna v celém projektu',select('from','Původní',o.mat,c)+select('to','Nový','chalk',c))
    if(v)update('Hromadná výměna',doc=>{
      for(const o of doc.objects){
        for(const key of ['mat','front','override','cloth'])if(o[key]===v.from)o[key]=v.to
        for(const node of o.nodes||[])if(node.mat===v.from)node.mat=v.to
        for(const b of Object.values(o.parts)){
          if(b.mat===v.from)b.mat=v.to
          if(b.faces)for(const k in b.faces)if(b.faces[k]===v.from)b.faces[k]=v.to
        }
      }
      for(const k of ['wall','floor','ceiling'])if(doc.room[k]===v.from)doc.room[k]=v.to
      doc.room.walls=doc.room.walls.map(x=>x===v.from?v.to:x)
      if(!cat[v.to])doc.materials[v.to]=lib.materials[v.to]
    })
    return
  }
  if(a==='copy'||a==='array'){
    const original=selected(p)
    const plan=a==='array'?await repeatForm(original):[{x:100,y:100,z:0}]
    if(!plan)return
    const names={},items=[]
    for(const delta of plan){
      const {objects,groupNames}=cloneSelection(p,original)
      for(const q of objects){q.x+=delta.x;q.y+=delta.y;q.z+=delta.z}
      items.push(...objects)
      Object.assign(names,groupNames)
    }
    return update(a==='copy'?'Duplikovat':'Opakovat výběr',doc=>{
      Object.assign(doc.groupNames??={},names)
      doc.objects.push(...items)
    },items.map(o=>o.id))
  }
  if(a==='remove')return update('Odstranit',doc=>{
    doc.objects=doc.objects.filter(o=>!selection.includes(o.id))
    for(const x of doc.objects)if(x.link&&selection.includes(x.link.id))delete x.link
  },[])
  if(a==='hide')return update('Skrýt',doc=>selected(doc).forEach(o=>o.hidden=true),[])
  if(a==='rotate')return update('Otočit',doc=>rotateSet(selected(doc),90))
  if(a==='mirror')return update('Zrcadlit',doc=>selected(doc).forEach(o=>o.mirror=!o.mirror))
  if(a==='floor')return change('Na podlahu',o=>{o.z=0;delete o.link})
  if(a==='unlink')return change('Odpojit',o=>delete o.link)
  if(a==='isolate'){view.isolate=!view.isolate;refresh();if(view.isolate)view.view('selection');else view.view('home');return}
  if(a==='parts'){
    part=pieces(o)[0]?.key||(o.mesh?'body':null);face=null
    refresh();$('inspector').querySelector('[data-field="part"]')?.scrollIntoView();return
  }
  if(a==='shelf')return change('Přidat polici',o=>{o.sections[0].shelves=(o.sections[0].shelves??o.shelves)+1;delete o.sections[0].levels})
  if(a==='section')return change('Přidat sekci',o=>o.sections.push({}))
  if(a==='delSection')return change('Odebrat sekci',o=>o.sections.splice(i,1))
  if(a==='even')return change('Rozložit police',o=>delete o.sections[i].levels)
  if(a==='hole')return change('Přidat výřez',o=>o.holes.push(additionalHole(o)))
  if(a==='delHole')return change('Odebrat výřez',o=>o.holes.splice(i,1))
  if(a==='resetPart')return change('Obnovit dílec',o=>delete o.parts[arg],true)
  throw Error('Tato operace není pro aktuální výběr dostupná.')
}

function update(label,fn,ids,keepPart=false){
  try{
    if(Array.isArray(fn))history.reposition(label,fn)
    else history.run(label,fn)
    p=history.p
    if(ids)selection=ids
    if(!keepPart){part=null;face=null}
    if(ids?.length)roomEdit=false
    revision++
    setDirty(true)
    refresh()
    return true
  }catch(e){problem(e);refresh();return false}
}
function change(label,fn,keep=false){
  return update(label,doc=>fn(obj(doc),doc),null,keep)
}
function header(){
  stableHTML($('title'),ico('file-box')+esc(p.title)+(dirty?' •':'')+ico('chevron-down'))
  for(const [a,stack] of [['undo',history.past],['redo',history.future]]){
    const button=document.querySelector('[data-act="'+a+'"]')
    const changes=cad&&(a==='undo'?cad.before:cad.after)
    button.disabled=!stack.length&&!changes?.length
    button.title=(a==='undo'?'Zpět':'Znovu')+(changes?.length?' · Úprava skici':stack.length?' · '+stack.at(-1).label:'')
  }
  stableHTML($('tools'),btn('left','panel-left','','Knihovna')+
    '<div class="segment">'+tab('simple','box','Návrh',!cad)+tab('cad','pen-tool','CAD',!!cad)+'</div>'+div+
    tab('tool:select','mouse-pointer-2','Výběr',tool==='select','Výběr a tažení · V')+
    tab('tool:translate','move','Posun',tool==='translate','Posun v osách · G')+
    tab('tool:rotate','rotate-3d','Otočit',tool==='rotate','Otáčení kolem svislé osy')+
    tab('tool:measure','ruler','Měřit',tool==='measure','Vzdálenost, úhel, Shift hrana, Alt vrchol · M')+
    div+tab('snap','magnet','Přichytit',snapOn,'Přichytávání · S')+
    btn('layout19','align-start-vertical','Rozmístit','Přesné rozmístění · L','quickLayout',selection.length?'':'disabled')+
    space+btn('builder','component','Vlastní nábytek','Nový výrobek z dílců nebo náčrtu · B','construct')+tab('room','wallpaper','Místnost',roomEdit&&!cad)+btn('assembly','boxes','Sestava')+
    btn('right','panel-right','','Vlastnosti')+btn('full','maximize','','Celá plocha · Tab'))
  icons(document.querySelector('header'));icons($('tools'))
}
function controls(){
  const flat=['plan','front','sketch'].includes(mode)
  $('workspace').classList.toggle('split',mode==='split')
  $('mini').hidden=mode!=='split'
  $('flat').hidden=!flat;$('viewport').hidden=flat
  $('orientation').hidden=flat
  stableHTML($('views'),tab('3d','cuboid','3D',mode==='3d')+tab('plan','square-dashed','Půdorys',mode==='plan')+
    tab('front','panel-top','Nárys',mode==='front')+tab('split','panels-top-left','Rozdělit',mode==='split')+(cad&&cad.s.mode!=='step'?tab('sketch','pen-tool','Skica',mode==='sketch'):''))
  stableHTML($('viewTools'),(flat?btn('resetSheet','scan','','Celý výkres'):btn('camera','view','','Směr pohledu')+btn('focus','scan','','Přiblížit výběr · F')+
    btn('shading','box','','Způsob zobrazení')+tab('grid','grid-3x3','',view.grid.visible,'Mřížka')+btn('walls','wallpaper','','Viditelnost stěn'))+
    tab('dims','ruler-dimension-line','',view.dim,'Kóty')+btn('full','maximize-2','','Celá plocha · Tab'))
  stableHTML($('viewStatus'),pen?(pen.limit?'<span>Klikněte do skici · Esc zruší</span>':'<span>Vkládejte body · Enter uzavře · Esc zruší</span>'):flat?'':(tool==='measure'?'<span>Klikněte na 2–3 body · Alt vrchol · Shift hrana</span>':'<span>'+(view.camera===view.ortho?'Ortogonální':'Perspektiva')+'</span><span>'+(view.isolate?'Izolace':({texture:'Textury',wire:'Drátový',solid:'Stínování',xray:'Průhledný'}[view.factory.mode]))+'</span>'))
  icons($('views'));icons($('viewTools'))
}
function drawSheets(doc=p){
  for(const id of ['sheet','plan','front'])settlePreview($(id))
  for(const id of ['plan','front']){
    if(mode==='split')renderSheet($(id),doc,id,selection,{mini:true,dimensions:view.dim})
    if(mode===id){
      const options={edit:roomEdit,dimensions:view.dim}
      if(pen)$('sheet').innerHTML=blueprint(doc,id,selection,options)
      else renderSheet($('sheet'),doc,id,selection,options)
    }
  }
  if(mode==='sketch'&&cad)$('sheet').innerHTML=CAD.sketchSVG(cad.s,cad.preview)
  if(['plan','front','sketch'].includes(mode))nav2.apply()
  if(pen&&$('sheet').firstElementChild){
    const svg=$('sheet').firstElementChild
    const a=pen.points||[]
    svg.insertAdjacentHTML('beforeend','<polyline stroke="#f9aa58" stroke-width="4" fill="none" points="'+a.map(p=>p.join(',')).join(' ')+'"/>'+a.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="9" fill="#ffb466"/>').join(''))
  }
}
function tree(){renderTree(p,collapsed,selection,roomEdit,part)}
function panel(reset=false){
  renderPanel({p,selection,part,face,roomEdit,cad,pen,lib,reset})
}
function refresh(reset=false){
  if(connections?.objects!==p.objects)connections={objects:p.objects,...connectionIndex(p.objects)}
  selection=selection.filter(id=>connections.lookup.has(id))
  if(!selection.length){part=null;view.isolate=false}
  if(part&&!pieces(one()).some(x=>x.key===part)&&part!=='body')part=null
  header();tree();panel();controls()
  view.update(p,selection,part,reset,part?face:null)
  drawSheets()
  if(refresh.checked!==p){
    issues=inspectScene(p,sceneChecks);refresh.checked=p
  }
  stableHTML($('issues'),ico(issues.length?'triangle-alert':'circle-check')+(issues.length?'Kontroly · '+issues.length:'Bez zjištěných kolizí'))
  $('issues').style.color=issues.length?'#f0b575':'#92c6ac'
  icons($('issues'))
  $('status').textContent=selection.length>1?selection.length+' vybraných objektů':one()?cabTitle(one()):p.title+' · '+p.objects.length+' objektů'
}
function pick(id,e={},key=null,idx){
  if(cad||pen)return
  const o=obj(p,id)
  if(id&&selection.includes(id)&&!e.force&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&!part&&!roomEdit&&!materialTarget)return
  const ids=o?.group&&!e.altKey&&!e.force?p.objects.filter(x=>x.group===o.group).map(x=>x.id):id?[id]:[]
  if(e.ctrlKey||e.shiftKey)selection=selection.includes(id)?selection.filter(i=>!ids.includes(i)):[...new Set([...selection,...ids])]
  else if(!id||!selection.includes(id)||e.force)selection=ids
  part=e.altKey?key:null;face=idx;roomEdit=false;materialTarget=''
  refresh()
  if(part)$('inspector').querySelector('[data-field="part"]')?.scrollIntoView({block:'center'})
}
function setMode(m){
  flatInput.cancel()
  if(m==='sketch'&&(!cad||cad.s.mode==='step'))return
  mode=m;controls();drawSheets();view.resize()
}
function dragObjects(id,delta,free=false,anchor=null){
  if(!selection.includes(id)||cad||!delta.every(Number.isFinite))return
  if(selection.length===1&&obj(p,id).support){$('status').textContent='Přesuňte skříňky nebo odpojte desku v panelu vlastností.';return}
  const items=selected(p).map(o=>({...o})),first=items[0]
  if(anchor){
    const {limited}=dragMotion(p,items,delta,anchor,snapOn&&!free)
    if(limited!==anchor.wasLimited){
      anchor.wasLimited=limited
      $('status').textContent=limited?'Hranice místnosti · Shift pro volný přesun':items.length>1?items.length+' vybraných objektů':cabTitle(first)
    }
  }else{
    const grid=snapOn&&!free?10:1
    const moving=new Set(selection)
    const shift=delta.map((d,i)=>d?Math.round((d+first[['x','y','z'][i]])/grid)*grid-first[['x','y','z'][i]]:0)
    for(const o of items){
      if(!moving.has(o.link?.id))delete o.link
      delete o.wall
      o.x+=shift[0];o.y+=shift[1];o.z+=shift[2]||0
    }
    if(snapOn&&!free&&items.length===1&&delta.length===2)snap(p,first,30,true)
  }
  if(drag&&drag[0].x===first.x&&drag[0].y===first.y&&drag[0].z===first.z&&drag[0].angle===first.angle&&drag[0].wall?.i===first.wall?.i)return
  drag=items
  for(const o of previewLinks(p.objects,items,connections)){
    view.factory.position(view.cache.get(o.id).group,o)
    const b=obj(p,o.id),x=o.x-b.x
    for(const name of (mode==='split'?['plan','front']:[mode])){
      if(!['plan','front'].includes(name))continue
      const host=mode==='split'?$(name):$('sheet')
      const node=previewRow(host,o.id)
      const y=name==='front'?b.z-o.z:o.y-b.y
      let transform='translate('+x+' '+y+')'
      if(name==='plan'&&b.angle!==o.angle)transform+=' rotate('+(o.angle-b.angle)+' '+b.x+' '+b.y+')'
      node?.setAttribute('transform',transform)
    }
  }
  view.moving()
  $('coords').textContent='X '+round(first.x)+'   Y '+round(first.y)+'   Z '+round(first.z)
}
function dropObjects(){
  if(!drag)return
  const items=drag
  drag=null
  update('Přesun',items)
}
function coords([x,y]){
  const el=$('coords'),text='X  '+Math.round(x)+'    Y  '+Math.round(y)
  if(el.textContent!==text)el.textContent=text
}
function start(doc,ids=[]){
  $('toast').hidden=true
  nav2.frames.clear();collapsed.clear()
  $('treeSearch').value='';$('treeSearch').hidden=true
  const newHistory=new History(doc,validate)
  flatInput.cancel()
  clearTimeout(previewTimer)
  drag=null;flatDrag=null;view.cancelDrag()
  history=newHistory;p=doc;selection=ids;cad=null;roomEdit=false;part=null;pen=null
  revision++;view.isolate=false
  view.setTool(tool='select')
  setDirty(false)
  mode='split'
  refresh(true)
  lib.draw()
}
function save(as=false){
  return documents.run('ukládání',current=>saveProject(as,current))
}
async function saveProject(as,current){
  const saved=await call('save',{project:p,as})
  if(saved){
    recent=saved
    if(current())setDirty(false)
    header();toast(current()?'Projekt uložen':'Verze uložena. Novější úpravy ještě nejsou uložené.')
  }
  return !!saved
}
async function consent(){
  if(!dirty&&!cad?.changed)return true
  return !!await form('Neuložené změny',note('Pokračováním zahodíte neuložené úpravy. Pro návrat k projektu zavřete tento dialog.'),'Zahodit změny')
}
function load(kind,arg){
  return documents.run('otevírání',current=>loadProject(kind,arg,current))
}
async function loadProject(kind,arg,current){
  if(!await consent())return
  let next
  if(kind==='new'){
    const a=await form('Nový projekt',text('title','Název','Nový projekt')+row(num('w','Šířka',4000),num('d','Délka',5000))+num('h','Výška',2700),'Vytvořit')
    if(a){next=project(a.w,a.d);next.title=a.title;next.room.height=a.h}
  }else if(kind==='sample'){
    next=arg==='0'?kitchen(cat):arg==='1'?wardrobe():await design(build)
  }else if(kind==='example')next=await call('example',arg)
  else next=await call('read',kind==='recent'?Number(arg):arg||'dialog')
  if(!next)return
  if(!current())return toast('Projekt se mezitím změnil. Otevření bylo zrušeno.',true)
  validate(next)
  start(next,next.objects.length?[next.objects[0].id]:[])
  recent=await call('accept',arg==='restore'?'restore':kind==='open'||kind==='recent')
  if(arg==='restore'){
    const data=next.draft
    if(data?.s){delete next.draft;enterCad(obj(p,data.id)||null,data.s);cad.changed=true}
    setDirty(true)
  }
  if(kind==='example')setMode('3d')
  if((kind==='sample'&&arg==='2')||(kind==='example'&&['step','plate'].includes(arg))){setMode('3d');view.view('selection')}
}
function insert(item,where){
  if(!item)return
  if(item.material)return applyMaterial(item.material)
  if(item.sketch){return enterCad(null,item.sketch)}
  if(item.objects){
    cad=null;pen=null
    if(mode==='sketch')setMode('3d')
    return update('Přidat '+item.name,doc=>lib.placeAssembly(doc,item,where,snapOn),item.objects.map(o=>o.id))
  }
  const {o,assets,materials}=item
  const {cx,cy}=bounds(p.room.points)
  const pos=where||[cx,cy]
  o.x=Math.round(pos[0]-o.w/2);o.y=Math.round(pos[1]-o.d/2)
  if(!where&&one()&&one().type==='cabinet'&&o.type==='cabinet')place(o,one(),'after')
  if(snapOn)snap(p,o)
  if(!where&&!searchSpace(p,o))toast('Volné místo nebylo nalezeno. Upravte polohu objektu.',true)
  cad=null;pen=null
  if(mode==='sketch')setMode('3d')
  update('Přidat '+o.name,doc=>{
    Object.assign(doc.assets,assets||{})
    Object.assign(doc.materials,materials||{})
    doc.objects.push(o)
  },[o.id])
}
function applyMaterial(item){
  const target=materialTarget||(part?'piece.'+part:'mat')
  if(!target.startsWith('room.'))check(selection.length,'Nejprve vyberte objekt nebo povrch místnosti.')
  const changed=update('Změnit materiál',doc=>{
    const id=item.id
    if(!cat[id])doc.materials[id]=item
    if(target.startsWith('room.')){
      set(doc,target,id)
      if(target==='room.wall')doc.room.walls=[]
    }else for(const o of selected(doc)){
      if(target==='all'){
        if(o.cloth)o.cloth=id
        o.mat=id;o.front=id
        for(const node of o.nodes||[])if(node.mat!=='@front')delete node.mat
        for(const style of Object.values(o.parts)){delete style.mat;delete style.faces}
        if(o.type==='model')o.override=id
      }else if(target.startsWith('piece.'))set(o,'parts.'+target.slice(6)+'.mat',id)
      else if(target.startsWith('face.')){
        const [,key,i]=target.split('.')
        set(o,'parts.'+key+'.faces.'+i,id)
      }else if(o.type==='model')o.override=id
      else o[target]=id
    }
  },null,true)
  if(changed)toast('Použit dekor · '+item.name)
}
function enterCad(o,s){
  nav2.frames.delete('sketch')
  cad={s:copy(s||o?.spec||sketch()),id:o?.id,result:o?.mesh,changed:false,before:[],after:[]}
  if(o)selection=[o.id]
  else selection=[]
  roomEdit=false;pen=null;part=null
  mode=cad.s.mode==='step'?'3d':'sketch'
  refresh();previewDraft()
}
async function rebuild(){
  const target=cad
  const s=copy(target.s)
  const version=++editTurn
  const result=await build(s)
  if(cad!==target||version!==editTurn)throw Error('Skica se během výpočtu změnila. Potvrďte aktuální úpravu.')
  if(result.points)s.points=result.points
  if(result.circles)s.circles=result.circles
  const o=cadObject(s,result)
  const id=cad.id||o.id
  const ok=update('Konstrukční operace',doc=>{
    const old=obj(doc,id)
    if(old){
      if(old.parts.body?.faces&&old.mesh.faces?.length!==result.faces?.length)delete old.parts.body.faces
      Object.assign(old,{type:'cad',spec:s,mesh:result,w:o.w,d:o.d,h:o.h})
    }
    else doc.objects.push(o)
  },[id])
  if(!ok)throw Error('Konstrukci nelze potvrdit. Skica zůstává rozpracovaná.')
  if(ok){
    cad={s:copy(s),result,id,changed:false,before:[],after:[],preview:target.preview}
    setMode('3d')
    view.view('selection');panel(true);lib.draw()
    toast('Těleso přepočítáno · '+round(result.volume/1000).toLocaleString('cs-CZ')+' cm³')
  }
}
let previewTimer
function previewDraft(){
  clearTimeout(previewTimer)
  if(!cad)return
  cad.preview=null
  const target=cad,s=target.s
  if(s.mode==='step'||!(s.circles?.length||s.shape==='spline'||s.rounds))return
  previewTimer=setTimeout(async()=>{
    try{
      const data=await call('preview',s)
      if(cad===target&&s===cad.s){
        target.preview=data
        if(!flatDrag&&!pen)drawSheets()
      }
    }catch(e){if(cad===target&&s===cad.s)$('status').textContent=e.message}
  },160)
}
function draft(fn){
  const next=copy(cad.s)
  fn(next)
  editTurn++
  cad.before.push(cad.s)
  if(cad.before.length>80)cad.before.shift()
  cad.after=[]
  cad.s=next
  cad.changed=true;cad.result=null
  setDirty(true)
  previewDraft();header();panel();drawSheets()
}
function input(e){
  const key=e.dataset.field
  if(!key)return
  let val=valueOf(e)
  if(e.type==='number'&&!Number.isFinite(val))throw Error('Zadejte číselnou hodnotu.')
  if(key.startsWith('s.'))return draft(s=>{
    if(key==='s.upper.shape'&&!s.upper)s.upper={shape:'same',w:s.w,d:s.d}
    if(key==='s.shape'&&s.shape!==val)toolsCAD.topology(s)
    set(s,key.slice(2),val)
  })
  if(key.startsWith('align.')||key.startsWith('delta.'))return
  if(key==='faceIndex'){
    check(Number.isInteger(val)&&val>0&&val<=one().mesh.faces.length,'Zvolte existující plochu.')
    part='body';face=val-1;refresh();return
  }
  if(key==='part'){
    part=val;face=null;materialTarget=''
    refresh()
    $('inspector').querySelector('[data-field="part"]').scrollIntoView({block:'center'})
    return
  }
  update('Upravit vlastnosti',doc=>{
    const o=obj(doc),r=doc.room
    if(key.startsWith('o.')){
      const path=key.slice(2)
      if(['x','y','angle'].includes(path)){delete o.wall;delete o.link}
      if(path==='z')delete o.link
      if(o.support&&['w','x','y','z','angle'].includes(path))throw Error('Polohu a šířku řídí skříňky. Změňte přesahy nebo odpojte desku.')
      if(path==='w'&&o.followWidth&&o.link)delete o.followWidth
      if(path==='fitRoof'&&!val)delete o.rise
      if(o.fitRoof&&path==='h')throw Error('Výška se řídí střechou. Změňte mezeru nebo vazbu na střechu vypněte.')
      if(path==='tiers'&&o.stair)o.cols=val
      if(o.link?.mode==='dock'&&o.link.fit?.[path])throw Error('Rozměr přebíráte z jiného výrobku. Upravte vazbu v části Poloha a natočení.')
      if(path==='open'&&o.sections)for(const s of o.sections){delete s.open;delete s.openDoors;delete s.openDrawers}
      if(path.endsWith('.rows'))check(Number.isInteger(val)&&val>=1&&val<=12,'Zadejte 1 až 12 řad.')
      if(path.endsWith('.shelfInset'))check(val>=0,'Záporné odsazení polic není možné.')
      if(o.sections&&['shelves','doors','drawers'].includes(path))for(const s of o.sections){
        delete s[path]
        if(path==='shelves')delete s.levels
      }
      if(path.endsWith('.shelves'))delete o.sections[path.split('.')[1]].levels
      if(path.endsWith('.rough'))check(val>=0&&val<=1,'Drsnost patří do intervalu 0–1.')
      set(o,path,val)
    }else if(key.startsWith('ridgeAt.'))r.ridges[key.split('.')[1]].at=val/bounds(r.points).w
    else if(key==='attach'){
      if(val!=='')delete o.link
      if(val==='')delete o.wall
      else attach(o,edges(r.points)[Number(val)],0)
    }else if(key==='roomW'||key==='roomD'){
      const b=bounds(r.points),i=key==='roomW'?0:1
      const start=i?b.t:b.l
      for(const pt of r.points)pt[i]=start+(pt[i]-start)*val/(i?b.d:b.w)
    }else if(key.startsWith('len.')||key.startsWith('angle.')){
      const i=Number(key.split('.')[1]),a=edges(r.points)[i]
      const len=key.startsWith('len.')?val:a.len
      check(len>=50,'Stěna musí mít aspoň 50 mm.')
      r.points[(i+1)%r.points.length]=add(a.a,rotate([len,0],key.startsWith('angle.')?val:a.angle))
    }else if(key.startsWith('room.'))set(doc,key,key.endsWith('.wall')?Number(val):val)
  },null,true)
}
