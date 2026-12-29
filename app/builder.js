import {customProduct,addNode,cloneNode,solveProduct,constraints,spanBetween,groupStyles,clearGroupMaterials} from './builder-model.js'
import {scalar,changeParameter,fixedParameter} from './builder-parameters.js'
import {preset32} from './cabinet32.js'
import {sketch32} from './sketch32.js'
import {indicate} from './form31.js'
import {identify32,flagMissing32} from './joint-layout32.js'
import {activeContacts,suspendSeparated} from './joint-edit32.js'
import {jointContacts} from './joints31.js'
import {presets} from './builder-presets.js'
import {copy,check,round} from './project.js'
import {pieces} from './furniture.js'
import {icons} from './ui.js'
import {previewProduct,checkFit} from './builder-view.js'
import {button,header,productPanel,previewPanel,nodePanel} from './builder-panel.js'
import {adjusted,profilePreset,insertMidpoint,profileVertices,localVertex,drillingRow,checkFeatures,zoomAt} from './builder-precision.js'
import {beginGesture,previewGesture,showStroke,drawLocation,sketchTargets} from './builder-gestures.js'
import {mountJoints31,componentJoint} from './joint-panel31.js'
import {chooseComponent} from './catalogue31.js'
import {board31} from './components31.js'
import {mountMachining} from './machining30-panel.js'
import {builderFeatures} from './production30.js'
import {assemblyPath,assemblyMembers,copyAssembly,moveAssembly,distribute,gridPatch} from './builder-groups30.js'
import {resizePanels,annotate,popup} from './builder-workspace30.js'
import {snapPoint} from './builder-snap.js'

const offset=k=>'offset'+k.toUpperCase()
const constants=new Set(['o.w','o.d','o.h','o.t','o.gap','o.back','n.offsetX','n.offsetY','n.offsetZ'])
const blank=v=>v==null||String(v).trim()===''

// The dialog edits a private working copy. A successful apply becomes one
// editor transaction, while cancelling leaves project, history and files intact.
export async function openBuilder({object=null,materials={},part=null,issue=null,beforeSave=null,library=null}={}){
  const {createBuilder3D}=await import('./builder3d.js')
  return new Promise((resolve,reject)=>{
    const dlg=document.createElement('dialog')
    dlg.id='builder'
    dlg.setAttribute('aria-label','Konstrukce vlastního výrobku')
    document.body.append(dlg)
    const el=sel=>dlg.querySelector(sel)
    const field=key=>el('[data-k="'+key+'"]')
    const get=key=>field(key)?.value
    let o=object?copy(object):customProduct()
    let selected=o.nodes.find(n=>part&&part.replace(/_\d+(?:_(?:front|b|s[01]|f[01]))?$/,'')===n.id)?.id||o.nodes.find(n=>n.kind==='shelf')?.id||o.nodes[0]?.id
    let page='part',mode='spatial',inside=true,snap=true,zoom=1,draw='',points=null,view=null,drag=null,valid=false,solved=null,raf=0,edit=null
    let pan=[0,0],list=[],filter='',sketchCache
    const node=()=>o.nodes.find(n=>n.id===selected)
    const first=()=>solved?.items.find(i=>i.id===selected&&i.i===(hit?.id===selected?list.find(b=>b.key===hit.key)?.instance||0:0))||solved?.items.find(i=>i.id===selected)
    const host=document.createElement('div')
    host.className='bc3d'
    let viewport,unmount,hit=part?{id:selected,key:part}:null,currentFeatures,linkPick,ignorePick,refreshMachine=true
    const hidden=new Set(),locked=new Set(),isolated=new Set()
    const spatial=()=>page!=='cuts'&&['spatial','split'].includes(mode)
    const toggle=(s,id)=>s.has(id)?s.delete(id):s.add(id)
    const allowed=id=>check(!locked.has(id),'Nejprve odemkněte dílec.')
    const jointState={},placement={}
    const machine=()=>['machining','bands','hardware','joints'].includes(page)
    function validate(candidate){
      const solution=solveProduct(candidate)
      if(solution.items.length)builderFeatures(candidate,pieces(candidate,{solution}),solution)
    }
    function transaction(fn){
      const before=snapshot()
      try{fn();validate(o)}
      catch(error){o=before.o;selected=before.selected;render();throw error}
      record(before);render()
    }
    function editFeature(fn){
      allowed(selected)
      hit={id:selected,key:hit?.key}
      transaction(fn)
    }
    function visibility(action,id){
      if(action==='reset'){
        isolated.clear();hidden.clear();inside=false;jointState.pairOnly=false
        if(o.open){record();o.open=false}
      }else if(!id)return
      else if(action==='hide'){
        toggle(hidden,id)
        if(hidden.has(id))isolated.delete(id)
      }else if(action==='isolate'){
        jointState.pairOnly=false
        const off=isolated.has(id)
        isolated.clear()
        if(!off){isolated.add(id);hidden.delete(id)}
      }else if(action==='lock')toggle(locked,id)
      else if(action==='open')return command('open')
      render()
    }
    function targetLink(id,h){
      const anchor=linkPick
      linkPick=null
      allowed(selected)
      check(id&&id!==selected&&h?.face,'Vyberte plochu jiného dílce.')
      const t=solved.items.find(i=>i.id===id)
      check(t&&!t.angle&&!first().angle&&t.node.kind!=='drawer'&&!o.open,'Vazba na plochu vyžaduje zavřený výrobek a dílce bez natočení. Pro zásuvku použijte vazbu na modul.')
      check(!list.find(p=>p.key===h.key)?.instance,'U řady vyberte první dílec.')
      transaction(()=>constraints(node(),h.face[0],anchor.from,id,h.face[1]==='+'?2:0,anchor.gap))
    }
    function context(id,h,x,y){
      if(!id)return
      if(page==='joints')return
      hit=h
      if(id!==selected)select(id)
      popup(dlg,x,y,node(),locked.has(id),hidden.has(id),isolated.has(id))
      if(locked.has(id)||!node()||node().kind==='rod')return
      const menu=el('.bcContext'),kind=node().kind
      const actions=kind==='shelf'?button('quick32:fixedShelf','link','Pevná police')+button('quick32:freeShelf','move','Přestavitelná police'):
        kind==='door'?button('tab:joints','link','Přidat panty')+button('quick32:handle','minus','Připevnit úchytku'):
        kind==='drawer'?button('quick32:handle','minus','Připevnit úchytku'):
        ['board','divider'].includes(kind)?button('quick32:slide','move','Osadit výsuv'):''
      if(actions)menu.insertAdjacentHTML('afterbegin',actions)
      menu.querySelector('[data-b="tab:machining"]').lastChild.textContent='Vlastní vrtání'
      menu.querySelector('[data-b="tab:bands"]').lastChild.textContent='Olepit hranu'
      icons(menu)
      const bounds=dlg.getBoundingClientRect()
      menu.style.maxHeight=(bounds.height-12)+'px';menu.style.overflowY='auto'
      menu.style.top=Math.max(0,Math.min(y-bounds.top,bounds.height-menu.offsetHeight-5))+'px'
      menu.style.left=Math.max(0,Math.min(x-bounds.left,bounds.width-menu.offsetWidth-5))+'px'
    }
    function select3d(id,h){
      ignorePick=false
      if(linkPick){
        ignorePick=true
        try{targetLink(id,h)}catch(e){status(e.message,true)}
        return
      }
      if(!id)return
      if(page==='joints')return
      hit=h
      if((machine()||h?.operation||h?.band)&&o.nodes.find(n=>n.id===id)?.kind!=='rod')return
      if(id!==selected||machine())select(id)
    }
    function editPair(j,anchor){
      if(!j)return
      if(!list.some(p=>p.nodeId===j.a)&&list.some(p=>p.nodeId===j.b)){
        j={...j,a:j.b,b:j.a,ai:j.bi,bi:j.ai,aSlot:j.bSlot,bSlot:j.aSlot,targetA:j.targetB,targetB:j.targetA,
          include:j.include?.map(([a,b])=>[b,a]),exclude:j.exclude?.map(([a,b])=>[b,a])}
      }
      jointState.draft=copy(j)
      jointState.plan=null
      jointState.anchor=anchor
      jointState.pickOne=anchor?.station!=null&&!!anchor?.mate
      if(hit?.id!==j.a)hit=null
      if(!o.joints?.some(r=>r.id===j.id)&&!j.b){
        const i=hit?.id===j.a?list.find(b=>b.key===hit.key)?.instance:0
        identify32(o,solved,jointState.draft,'a',i||0)
      }
      mode='spatial'
      select(j.a,'joints')
    }
    function mate(id,h){
      if(!id)return
      const j=jointState.draft
      if(!j)return
      if(!list.some(p=>p.nodeId===id)||['rod','drawer','plan','profile'].includes(o.nodes.find(n=>n.id===id)?.kind))
        return status('Vyberte druhý obdélníkový dílec.',true)
      if(selected===id&&!h)return
      const k=selected===id?'a':'b'
      j[k]=id
      const candidate=!h&&jointContacts(o,j,solved).find(q=>j.ai<0||j.ai===q.ai)
      const index=h?list.find(p=>p.key===h.key)?.instance:candidate?.bi
      identify32(o,solved,j,k,index??0)
      if(h){
        j['target'+k.toUpperCase()]={face:h.face,edge:h.edge,point:h.point}
        if(k==='a')hit=h
      }
      delete j.include;delete j.exclude
      jointState.plan=null
      render(true)
    }
    function pick(h){
      if(ignorePick||!h||o.nodes.find(n=>n.id===h.id)?.kind==='rod')return
      const joint=h.jointId&&o.joints?.find(j=>j.id===h.jointId)
      if(joint)return editPair(joint,h)
      if(page==='joints')return mate(h.id,h)
      hit=h
      select(h.id,h.legacy?'cuts':h.band?'bands':h.operation?(h.fitting!=null?'hardware':'machining'):machine()?page:'machining')
    }
    function transform(id,delta){
      try{
        allowed(id)
        check(id===selected,'Nejprve vyberte dílec.')
        const n=node(),patch={}
        for(const [key,value] of Object.entries(delta)){
          if(['x','y','z'].includes(key))patch[offset(key)]=round((n[offset(key)]||0)+value)
          else patch[key]=adjusted(n[key],value)
        }
        changePart(patch)
      }catch(error){paint();status(error.message,true)}
    }
    function sync3d(all){
      if(!spatial())return
      if(!viewport)viewport=createBuilder3D(host,{select:select3d,pick,transform,context,command:visibility,status})
      const mate=page==='joints'?jointState.draft?.b:null
      const pair=mate&&jointState.pairOnly
      viewport.update({o,list,materials,selected,mate,features:all,hidden:pair?new Set():hidden,
        selectedKey:hit?.key,selectedFace:hit?.face,joints32:page==='joints'?jointState:null,onlyPair:pair,locked,
        isolated:pair?new Set([selected,mate]):isolated,opened:o.open,snap,
        picking:page==='bands'?'edge':machine()?'op':''})
    }
    function panel(all){
      if(!machine()||!refreshMachine)return
      const root=el('.bcManufacture')
      if(!root)return
      unmount?.();unmount=null
      const item=first(),actual=list.filter(p=>p.nodeId===selected&&p.instance===item?.i)
      const piece=actual.find(p=>p.key===hit?.key)||actual.find(p=>p.key.endsWith('_front'))||actual[0]
      if(!piece){root.textContent='Pro obrábění nastavte nenulový počet.';return}
      root.textContent=''
      if(page==='joints'){
        unmount=mountJoints31(root,{o,solution:solved,hit,overlay:()=>viewport?.joints?.(jointState),node:node(),list,features:all,locked,library,status,change:editFeature,state:jointState,select:editPair,highlight:()=>{highlight();sync3d(all)}})
        highlight()
      }else unmount=mountMachining(root,{o,node:node(),item,list,all,locked,library,placement,
        startJoint:c=>editPair(componentJoint(c,selected)),editPair:id=>editPair(o.joints.find(j=>j.id===id)),piece,pieces:actual,tab:page,materials,features:all[piece.key],hit:hit?.key===piece.key?hit:null,
        change:editFeature,status,changePiece:key=>{hit={id:selected,key};render()},
        changeTab:(tab,operation)=>{hit={id:selected,key:piece.key,operation};select(selected,tab)}})
      refreshMachine=false
      if(locked.has(selected))annotate(dlg,selected,hidden,isolated,locked)
    }

    const undo=[],redo=[]
    const snapshot=()=>({o:copy(o),selected,page,mode,zoom,pan:[...pan]})
    function record(before=snapshot()){
      undo.push(before)
      if(undo.length>60)undo.shift()
      redo.length=0
    }
    function step(from,to){
      if(drag)return
      if(!from.length)return
      priorProduct=null;hit=null;jointState.draft=null;jointState.pairOnly=false;placement.draft=null
      to.push(snapshot())
      ;({o,selected,page,mode,zoom,pan}=from.pop())
      points=null;draw='';drag=null;edit=null;filter=''
      render()
    }
    const events=new AbortController()
    resizePanels(dlg,events.signal)
    function end(result){
      unmount?.();viewport?.dispose()
      events.abort()
      cancelAnimationFrame(raf)
      dlg.close()
      dlg.remove()
      resolve(result)
    }
    function status(message,error=false){
      const label=el('.bcStatus')
      if(!label)return
      label.textContent=message
      label.classList.toggle('warn',error)
    }
    function highlight(){
      for(const row of dlg.querySelectorAll('.bcTree button')){
        row.classList.toggle('active',row.dataset.b==='select:'+selected)
        row.classList.toggle('bcMate31',page==='joints'&&row.dataset.b==='select:'+jointState.draft?.b)
        const n=o.nodes.find(n=>n.id===row.dataset.b.slice(7))
        if(n)row.querySelector('span').textContent=n.name
      }
    }
    function updateView(){
      const svg=el('.bcCanvas svg')
      if(svg)svg.style.transform='translate('+pan[0]+'px,'+pan[1]+'px) scale('+zoom+')'
    }
    function resetView(){pan=[0,0];zoom=1}
    function applyZoom(factor,center=[0,0]){
      ;({zoom,pan}=zoomAt(zoom,pan,center,factor))
      updateView()
    }
    function filterTree(){
      const normalize=text=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
      const key=normalize(filter.trim())
      for(const row of dlg.querySelectorAll('.bcTree button')){
        row.hidden=!!key&&!normalize(row.title).includes(key)
      }
    }
    function paint(){
      cancelAnimationFrame(raf)
      const save=el('[data-b="save"]')
      el('[data-b="undo"]').disabled=!undo.length
      el('[data-b="redo"]').disabled=!redo.length
      valid=false
      raf=0;sketchCache=null
      try{
        for(const old of dlg.querySelectorAll('[data-k][aria-invalid=true]'))old.removeAttribute('aria-invalid')
        if(blank(o.name))throw Object.assign(Error('Zadejte název výrobku.'),{field:'o.name'})
        solved=solveProduct(o)
        flagMissing32(o,solved)
        list=solved.items.length?pieces(o,{solution:solved}):[]
        const item=first(),detail=page==='cuts'&&!!item
        let all
        try{all=builderFeatures(o,list,solved)}
        catch(error){
          // Keep the editor usable when a changed dimension invalidates a
          // contact. Render the remaining operations and allow repair/removal.
          if(error.jointId&&page==='joints'){
            const broken=o.joints.find(j=>j.id===error.jointId)
            if(broken?.a===selected&&jointState.draft?.id!==broken.id)jointState.draft=copy(broken)
            panel(builderFeatures({...o,joints:[]},list,solved))
          }
          throw error
        }
        currentFeatures=all
        const display=list.filter(p=>!hidden.has(p.nodeId)&&(!isolated.size||isolated.has(p.nodeId)))
        const mounted=page==='joints'&&refreshMachine&&item
        panel(all)
        if(!mounted)sync3d(all)
        view=mode==='spatial'&&page!=='cuts'?null:previewProduct({o,pieces:display,materials,selected,mode:mode==='split'?'front':mode,inside,detail,item,points,frame:drag?.frame,guide:drag?.guide})
        const canvas=el('.bcCanvas')
        if(view)canvas.innerHTML=view.svg
        canvas.classList.toggle('moveable',!detail&&mode!=='iso')
        canvas.classList.toggle('drawing',!!draw)
        updateView()
        const hint=el('.bcHint')
        const plane=view?.side?'XZ zepředu':'XY shora'
        const help=draw==='sketch'?'Klikáním zadejte obrys. Prvním bodem nebo klávesou Enter ho uzavřete.':
          draw==='board'?'Tažením mezi dvěma rohy vytvořte desku. Esc zruší kreslení.':
          draw==='circle'?'Táhněte od středu po obvod. Esc zruší kreslení.':
          draw?'Tažením mezi dvěma rohy určete vybrání. Esc zruší kreslení.':
          detail?'Detail · '+plane+' · '+(item.node.points?'Přetáhněte vrchol.':'Přetáhněte otvor nebo ho vyberte kliknutím.'):
          spatial()?(page==='joints'?'Táhněte osu · Shift řada · Ctrl 32 mm · J detail · N kolmo · T čela · Alt + klik pod dílec':o.mirror?'Úprava předlohy · projekt a výroba jsou zrcadlené.':machine()?'Klikněte na plochu nebo hranu dílce. Údaje zkontrolujte vpravo.':'Tažením otáčíte, kolečkem přibližujete. Alt + kliknutí vybere zakrytý dílec.'):
          mode==='iso'?'Kliknutím vyberte dílec. Posouvejte v nárysu a půdorysu. Kolečkem přibližte detail.':
          'Šipky posouvají o 1 mm, se Shift o 10 mm. Při tažení Shift vypne přichycení.'
        if(hint.textContent!==help)hint.textContent=help
        for(const out of dlg.querySelectorAll('[data-value]')){
          const key=out.dataset.value
          out.textContent=item?round(key==='count'?item.n:item[key]):'–'
        }
        for(const out of dlg.querySelectorAll('[data-result]')){
          const param=o.params[out.dataset.result]
          const result=round(solved.params[param.id])
          out.textContent=typeof param.value==='number'?'':' = '+result
          out.closest('button').title='Upravit parametr · '+param.id+' = '+result
        }
        const defect=Object.entries(all).find(([key,f])=>f.issues?.length&&key===hit?.key)||Object.entries(all).find(([,f])=>f.issues?.length)
        const warning=defect?list.find(b=>b.key===defect[0]).name+' · '+defect[1].issues[0].message:checkFit(o,list,all)
        status(warning||[list.length+' dílců',item?item.node.name+'  ·  '+[item.w,item.h,item.d].map(round).join(' × ')+' mm':''].filter(Boolean).join('   /   '),!!warning)
        if(!list.length)status('Přidejte dílec nebo upravte nulové počty.')
        else if(page==='cuts'&&!item)status('Dílec má počet 0. Nejprve změňte počet.',true)
        valid=!!list.length
      }catch(err){
        solved=null
        const bad=err.field&&(!err.nodeId||err.nodeId===selected)&&/^[.a-zA-Z0-9]+$/.test(err.field)?field(err.field):null
        const input=bad||edit
        if(input?.dataset.k)input.setAttribute('aria-invalid','true')
        status(err.message,true)
        for(const out of dlg.querySelectorAll('[data-value],[data-result]'))out.textContent='–'
      }
      save.disabled=!valid||!!draw
    }
    let priorProduct,priorTools
    function render(reveal=false){
      edit=null;linkPick=null;refreshMachine=true
      unmount?.();unmount=null
      if(o.nodes.length<=6)filter=''
      const left=el('.bcLeft')?.scrollTop||0,right=el('.bcRight')?.scrollTop||0
      // Maintain one connected WebGL surface and stable toolbars throughout
      // gestures. Rebuilding the dialog discarded compositor layers on hover.
      const tools=previewPanel({mode,snap,inside,detail:page==='cuts',draw})
      const product=productPanel(o,selected),props=nodePanel(o,node(),materials,page,draw)
      if(!el('.bcBody')){
        dlg.innerHTML=header(o,!!object)+'<div class="bcBody">'+product+tools+props+'</div><div class="bcStatus" role="status"></div>'
        el('.bcCentre').insertAdjacentHTML('beforeend','<div class="bcGrip" data-resize="left"></div><div class="bcGrip" data-resize="right"></div>')
        el('.bcView').prepend(host)
      }else{
        field('o.name').value=o.name
        if(product!==priorProduct||field('preset')?.value!==o.pattern)el('.bcLeft').outerHTML=product
        el('.bcRight').outerHTML=props
        if(tools!==priorTools){
          const temp=document.createElement('template')
          temp.innerHTML=tools
          for(const slot of ['.bcTools','.bcBottom'])el(slot).replaceWith(temp.content.querySelector(slot))
        }
        el('.bcCoords').hidden=true
        el('.bcFormula').hidden=true
      }
      priorProduct=product;priorTools=tools
      host.hidden=!spatial()
      const center=el('.bcCentre')
      center.classList.toggle('bcSplit',spatial()&&mode==='split')
      center.classList.toggle('bcSpace',spatial()&&mode==='spatial')
      if(spatial()&&mode==='spatial'&&el('.bcCanvas').firstChild)el('.bcCanvas').replaceChildren()
      annotate(dlg,selected,hidden,isolated,locked)
      el('.bcLeft').scrollTop=left
      el('.bcRight').scrollTop=reveal?0:right
      if(reveal)el('.bcTree button.active')?.scrollIntoView({block:'nearest'})
      icons(dlg)
      if(dlg.open&&!dlg.contains(document.activeElement))(spatial()?host.querySelector('.v3model'):el('.bcCanvas'))?.focus({preventScroll:true})
      if(field('searchNodes')){field('searchNodes').value=filter;filterTree()}
      else filter=''
      paint()
      el('.bcRight').scrollTop=reveal?0:right
    }
    function select(id,tab='part'){
      if((tab==='cuts')!==(page==='cuts')||tab==='cuts')resetView()
      if(hit?.id!==id)hit=null
      if(tab!=='hardware')placement.draft=null
      if(tab!=='joints'){jointState.draft=null;jointState.pairOnly=false}
      selected=id;page=tab;draw='';points=null;drag=null
      filter=''
      render(true)
    }
    function showFormula(input){
      if(input?.closest('.bcManufacture,.bc3d'))return
      const label=el('.bcFormula')
      if(!label)return
      const v=input?.value
      label.hidden=!input?.matches('input[type="text"]')||!v||v.length<10||/^(n|o)\.name$/.test(input.dataset.k)
      if(!label.hidden)label.textContent=input.getAttribute('aria-label')+' = '+v
    }
    function onField(e){
      const input=e.target,k=input.dataset.k
      if(k==='searchNodes'){filter=input.value;filterTree();return}
      if(input.closest('.bc3d,.bcManufacture'))return
      showFormula(input)
      if(!k)return
      if(input.tagName==='SELECT'&&e.type!=='change')return
      if(input.tagName!=='SELECT'&&e.type!=='input'&&edit===input)return
      const [type,key,sub]=k.split('.'),n=node()
      const v=constants.has(k)?(blank(input.value)?NaN:Number(input.value)):['o.name','n.name','n.mat','n.materialCode','n.boxMat'].includes(k)?input.value:scalar(input.value)
      if(!['o','p','n','cut','pt'].includes(type))return
      if(type!=='o'&&type!=='p'&&locked.has(selected))return
      if(input!==edit){record();edit=input}
      if(type==='o')o[key]=v
      if(type==='p')o.params[key][sub]=v
      if(type==='n')n[key]=v
      if(k==='n.mat'){
        n.materialCode=materials[v]?.code||''
        if(field('n.materialCode'))field('n.materialCode').value=n.materialCode
      }
      if(type==='cut')n.cuts[key][sub]=v
      if(type==='pt')n.points[key][sub]=v
      if(k==='n.name')highlight()
      if(type==='p'||type==='o'||k==='n.name')priorProduct=null
      if(k==='n.grain')return render()
      refreshMachine=true
      if(k==='n.plane'){draw='';resetView();render();return}
      if(input.tagName==='SELECT')edit=null
      cancelAnimationFrame(raf)
      raf=requestAnimationFrame(paint)
    }
    function features(patch){
      check(solved,'Opravte nejprve předchozí hodnoty.')
      const n=node()
      checkFeatures(solved.items,n,patch)
      record()
      Object.assign(n,patch)
      draw='';points=null
      render()
    }
    function appendCuts(newCuts){
      features({cuts:[...(node().cuts||[]),...newCuts]})
      el('.bcRight').scrollTop=el('.bcRight').scrollHeight
    }
    function addCut(n,type){
      const item=first()
      check(item,'Nejdříve opravte rozměry nebo přidejte dílec.')
      const vertical=n.plane==='xz',extent=vertical?item.h:item.d
      const k=vertical?'h':'d'
      const width=type==='circle'?Math.min(35,item.w*.3,extent*.3):item.w*(type==='slot'?.72:.3)
      const height=type==='circle'?width:type==='slot'?Math.min(8,extent*.2):extent*.3
      const thickness=vertical?item.d:item.h
      const source=pieces(o).find(p=>p.nodeId===selected)
      const existing=source.holes||source.holesXZ||[]
      const cut={x:'(w-'+round(width)+')/2',y:'('+k+'-'+round(height)+')/2',w:round(width),d:round(height),circle:type==='circle',depth:type==='slot'?round(Math.min(6,thickness/3)):0}
      if(existing.length){
        outer:for(const y of [.15,.85,.25,.75,.5])for(const x of [.15,.85,.25,.75,.5]){
          const a=item.w*x-width/2,b=extent*y-height/2
          if(a<=0||b<=0||a+width>=item.w||b+height>=extent)continue
          if(existing.every(c=>c.x+c.w<a||a+width<c.x||c.y+c.d<b||b+height<c.y)){
            cut.x=round(n.flip?item.w-a-width:a);cut.y=round(b);break outer
          }
        }
      }
      appendCuts([cut])
    }
    function addPoint(pt){
      check(points.length<64,'Zadejte nejvýše 64 vrcholů.')
      const item=first()
      const [x,y]=profileVertices(item,[pt])[0]
      check(x>=0&&y>=0&&x<=item.w&&y<=(view.side?item.h:item.d),'Zadejte bod uvnitř obálky profilu.')
      if(points.length){
        const [u,v]=profileVertices(item,[points.at(-1)])[0]
        check(Math.hypot(u-x,v-y)>.001,'Tento bod jste už zadali.')
      }
      points.push(pt)
      paint()
      status('Vrchol '+points.length+'   /   X '+round(x)+'   '+(view.side?'Z ':'Y ')+round(y)+' mm')
    }
    function changePart(patch,keepPanel=false){
      const n=node()
      const candidate={...o,nodes:o.nodes.map(item=>item===n?{...n,...patch}:item)}
      allowed(selected)
      candidate.joints=suspendSeparated(o,solved,candidate,selected)
      validate(candidate)
      record()
      if(candidate.joints)o.joints=candidate.joints
      Object.assign(n,patch)
      if(!keepPanel)return render()
      for(const [key,value] of Object.entries(patch)){
        const input=field('n.'+key)
        if(input)input.value=value
      }
      paint()
    }
    function installPreset(draft){
      if(!draft||!dlg.open)return
      priorProduct=null;record()
      // Room anchors remain on the instance, fabrication belongs to the new recipe.
      const {drillTemplates,joints,...instance}=o
      o={...instance,...draft,id:o.id,x:o.x,y:o.y,z:o.z,angle:o.angle}
      hidden.clear();isolated.clear();locked.clear();hit=null
      inside=draft.pattern!=='media';mode='spatial';resetView()
      select(o.nodes[0]?.id)
      el('.bcLeft').scrollTop=0;viewport?.fit()
    }
    function jumpIssue(key,problem){
      const b=list.find(b=>b.key===key)
      if(!b)return
      const f=currentFeatures?.[key]
      const op=f?.operations.find(q=>q.id===problem?.operation)||
        (problem&&f?.operations.find(q=>!q.jointId&&(problem.fitting!=null?q.fitting===problem.fitting:problem.source!=null&&q.source===problem.source)))
      hidden.delete(b.nodeId);isolated.clear();mode='spatial'
      hit={id:b.nodeId,key,operation:op?.id,fitting:problem?.fitting??op?.fitting}
      const joint=o.joints?.find(j=>j.id===(problem?.jointId||op?.jointId))
      if(joint)editPair(joint,{...hit,mate:op?.mate})
      else select(b.nodeId,!problem?'part':op?.legacy?'cuts':hit.fitting!=null?'hardware':op||problem.source!=null?'machining':'part')
      viewport?.focus()
      if(!problem)return
      if(problem.field==='mat'||problem.field==='o.t'){
        indicate(el('.bcLeft'),{field:'o.t'},true,'data-k')
        status(problem.message,true)
        return
      }
      const field=problem.hole!=null&&hit.fitting!=null?'holes.'+problem.hole+'.'+problem.field:problem.field
      indicate(el('.bcRight'),{field},true,joint?'data-jkey':machine()?'data-mkey':'data-k')
      status(problem.message,true)
    }
    function removeNode(n){
      const ids=o.joints?.filter(j=>j.a===n.id||j.b===n.id)||[]
      const remove=()=>{
        record();const idx=o.nodes.indexOf(n);o.nodes.splice(idx,1)
        if(ids.length)o.joints=o.joints.filter(j=>!ids.includes(j))
        for(const [k] of groupStyles(o,n))delete o.parts[k]
        select(o.nodes[Math.min(idx,o.nodes.length-1)]?.id)
      }
      if(!ids.length)return remove()
      const warning=document.createElement('dialog')
      warning.innerHTML='<form method="dialog"><h3>Odebrat dílec i spoje?</h3><p></p><div class="bcRow"><button value="cancel">Zrušit</button><button class="danger" value="remove">Odebrat i spoje</button></div></form>'
      warning.querySelector('p').textContent=n.name+' · odeberou se i související předpisy spojů ('+ids.length+'), jejich vrtání a spotřeba.'
      warning.addEventListener('close',()=>{
        warning.remove()
        if(warning.returnValue==='remove'&&dlg.open&&o.nodes.includes(n))remove()
      },{once:true})
      warning.addEventListener('cancel',e=>e.stopPropagation())
      warning.addEventListener('keydown',e=>e.stopPropagation())
      dlg.append(warning);warning.showModal()
    }
    function command(key){
      if(drag)return
      if(raf)paint()
      if(key.startsWith('param')||key==='reset')priorProduct=null
      const [action,arg]=key.split(':'),n=node()
      if(['remove','bind','bindSize','cut','bores','dropCut','dropPt','shape','mid','repeat','clearMat','stroke','sketch','pickBind'].includes(action))allowed(selected)
      switch(action){
        case 'stock31':
          chooseComponent({kind:'board',library}).then(c=>{
            if(!c||!dlg.open||n!==node())return
            const m=board31(c)
            changePart({mat:m.id,materialCode:m.code||''})
            status(m.name+' · ověřte konstrukční tloušťku '+c.thickness+' mm.')
          }).catch(e=>status(e.message,true))
          return
        case 'produce':{
          check(valid&&!draw,'Před výrobou dokončete konstrukci a opravte vstupy.')
          import('./make30.js').then(({openProduction})=>openProduction({title:o.name,objects:[o]},materials,[],{single:true,highlight:(source,key,problem)=>jumpIssue(key,problem)})).catch(e=>status(e.message,true));return
        }
        case 'hide':case 'lock':case 'isolate':return visibility(action,selected)
        case 'resetView':visibility('reset');viewport?.fit();return
        case 'focusPart':mode='spatial';select(selected);viewport?.focus();return
        case 'assign':return changePart({assembly:assemblyPath(get('assembly'))})
        case 'copyGroup':{
          const path=get('branch')
          let ids
          transaction(()=>{ids=copyAssembly(o,path).map(n=>n.id);selected=ids[0]})
          isolated.clear();ids.forEach(id=>isolated.add(id))
          render();status('Kopie je izolovaná na původním místě. Zadejte posun sestavy.');return
        }
        case 'isolateGroup':{
          const members=assemblyMembers(o,get('branch')),off=isolated.has(selected)
          isolated.clear()
          if(!off)for(const m of members){isolated.add(m.id);hidden.delete(m.id)}
          break
        }
        case 'moveGroup':case 'distribute':{
          const path=get('branch'),members=assemblyMembers(o,path)
          for(const m of members)allowed(m.id)
          transaction(()=>{
            if(action==='moveGroup')moveAssembly(o,path,['X','Y','Z'].map(a=>Number(get('shift'+a))))
            else distribute(solved.items.filter(i=>members.includes(i.node)),get('distributeAxis'))
          })
          return
        }
        case 'grid':return changePart(gridPatch(n,['x','y','z'].map(a=>Number(get('count'+a))),['x','y','z'].map(a=>get('step'+a))))
        case 'pickBind':{
          const anchor={from:Number(get('linkFrom')),gap:Number(get('linkGap'))}
          mode='spatial';render();linkPick=anchor
          status('Klikněte na cílovou plochu jiného dílce. Osa a konec vazby se určí z plochy. Esc zruší výběr.');return
        }

        case 'cancel':return end(null)
        case 'save':
          paint()
          if(valid&&!draw){beforeSave?.(o);end(o)}
          return
        case 'undo':return step(undo,redo)
        case 'redo':return step(redo,undo)
        case 'select':return page==='joints'?mate(arg):select(arg)
        case 'menu':el('.bcChoices').hidden=!el('.bcChoices').hidden;return
        case 'add':{
          record()
          const item=addNode(o,arg)
          if(arg==='door')inside=false
          return select(item.id,['plan','profile'].includes(arg)?'cuts':'part')
        }
        case 'quick32':{
          mode='spatial'
          if(arg==='handle'||arg==='slide'){
            if(hit)hit={...hit,operation:undefined}
            select(selected,'hardware')
            const type=el('[data-mkey="type"]')
            if(type){type.value=arg;type.dispatchEvent(new Event('change',{bubbles:true}))}
            return
          }
          const target=first()
          check(target,'Vyberte skutečnou polici.')
          const selectedRule=o.joints?.find(j=>[j.a,j.b].includes(selected)&&['shelf','dowel'].includes(j.type)&&
            activeContacts(o,solved,j).some(c=>c.a.key===target.key||c.b.key===target.key))
          if(selectedRule)editPair(selectedRule,{key:target.key})
          else select(selected,'joints')
          el('[data-jact="'+arg+'"]')?.click()
          return
        }
        case 'sketch32':
          Promise.resolve(sketch32(o)).then(installPreset).catch(e=>status(e.message,true))
          return
        case 'reset':{
          const preset=get('preset')
          check(Object.hasOwn(presets,preset),'Vyberte předlohu.')
          return installPreset(preset32(preset))
        }
        case 'tab':if(['machining','bands','hardware','joints'].includes(arg)&&!spatial())mode='spatial';return select(selected,arg)
        case 'view':mode=arg;resetView();return select(selected)
        case 'paramEdit':case 'paramAdd':{
          const f=el('.bcNew')
          if(!f.hidden&&f.dataset.index===(arg??'')){f.hidden=true;return}
          const p=o.params[arg]
          f.dataset.index=arg??''
          f.hidden=false
          field('newId').value=p?.id??''
          field('newId').readOnly=p&&fixedParameter(o,p.id)
          field('newLabel').value=p?.label??''
          field('newValue').value=p?.value??100
          el('[data-b="paramConfirm"]').lastChild.textContent=p?'Uložit':'Přidat'
          f.scrollIntoView({block:'nearest'})
          field(field('newId').readOnly?'newLabel':'newId').focus()
          return
        }
        case 'paramDrop':case 'paramConfirm':{
          const index=arg??el('.bcNew').dataset.index
          const next=changeParameter(o,index===''?null:Number(index),
            action==='paramDrop'?null:{id:get('newId'),label:get('newLabel'),value:get('newValue')})
          if(valid)pieces(next)
          else if(!next.nodes.length)solveProduct(next)
          record();o=next;break
        }
        case 'open':record();o.open=!o.open;inside=false;break
        case 'inside':inside=!inside;break
        case 'snap':snap=!snap;break
        case 'zoomIn':case 'zoomOut':case 'fit':
          if(spatial()){if(action==='fit')viewport?.fit();else viewport?.zoom(action==='zoomIn'?1.25:.8)}
          if(action==='fit'){resetView();updateView()}else applyZoom(action==='zoomIn'?1.25:.8)
          return
        case 'zero':return changePart({offsetX:0,offsetY:0,offsetZ:0})
        case 'left':case 'right':return changePart({angle:adjusted(n.angle,action==='right'?90:-90)})
        case 'between':el('.bcBetween').hidden=!el('.bcBetween').hidden;return
        case 'span':{
          check(get('spanFrom')&&get('spanTo'),'Přidejte ještě dva krajní dílce.')
          const axis=get('linkAxis'),ids=[get('spanFrom'),get('spanTo')]
          const ends=ids.map(id=>solved?.items.find(i=>i.id===id))
          check(ends.every(i=>i&&!(i.angle%360))&&!(first()?.angle%360),'Pro tuto vazbu vyberte dílce bez natočení.')
          return changePart(spanBetween(n,axis,...ids,get('clearance')))
        }
        case 'clearMat':record();clearGroupMaterials(o,n);break
        case 'remove':return removeNode(n)
        case 'clone':case 'mirror':{
          check(o.nodes.length<160,'Nejvýše 160 skupin dílců.')
          const next=copy(o)
          const added=cloneNode(next,n,action==='mirror')
          pieces(next)
          record();o=next
          return select(added.id)
        }
        case 'bind':{
          record()
          constraints(n,get('linkAxis'),Number(get('linkFrom')),get('linkTarget'),Number(get('linkTo')),Number(get('linkGap')))
          return select(n.id)
        }
        case 'bindSize':{
          record()
          const axis=get('sizeKey'),target=get('linkTarget')
          n[axis]=target?target+'.'+axis:axis.toUpperCase()
          return select(n.id)
        }
        case 'repeat':{
          const axis=get('repeatAxis'),count=Number(get('repeatCount')),step=get('repeatStep')
          check(Number.isInteger(count)&&count>0&&count<=100&&step,'Zadejte počet od 1 do 100 a rozteč.')
          record()
          n.count=count
          n[axis]='('+n[axis]+')+i*('+step+')'
          return select(n.id)
        }
        case 'cut':return addCut(n,arg)
        case 'bores':return appendCuts(drillingRow({axis:get('boreAxis'),count:Number(get('boreCount')),
          x:scalar(get('boreX')),y:scalar(get('boreY')),pitch:scalar(get('borePitch')),
          diameter:scalar(get('boreSize')),depth:scalar(get('boreDepth'))}))
        case 'stroke':draw=draw===arg?'':arg;break
        case 'shape':return features({points:profilePreset(get('shape'),n.kind)})
        case 'exact':
          addPoint([scalar(get('vertexX')),scalar(get('vertexV'))])
          field('vertexX').value=field('vertexV').value=''
          field('vertexX').focus();return
        case 'dropCut':record();n.cuts.splice(Number(arg),1);break
        case 'dropPt':check(n.points.length>3,'Profil potřebuje alespoň tři body.');record();n.points.splice(Number(arg),1);break
        case 'mid':{
          const pts=n.points.slice(),i=Number(arg)
          pts.splice(i+1,0,insertMidpoint(pts,i))
          return features({points:pts})
        }
        case 'draw':
          if(['iso','spatial'].includes(mode))mode='front'
          draw=draw?'':'board';resetView();break
        case 'sketch':
          check(first(),'Nejdříve opravte rozměry dílce.')
          draw='sketch';points=[];break
        case 'ptUndo':points.pop();paint();return
        case 'stopDraw':points=null;draw='';break
        case 'finish':
          check(points.length>=3,'Zadejte nejméně tři vrcholy.')
          return features({points})
        default:return
      }
      render()
    }
    function cursor(e){
      const svg=el('.bcCanvas svg')
      const matrix=svg.getScreenCTM()
      const v=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse())
      return {xy:[v.x,view.side?-v.y:v.y],limit:snap&&!e.shiftKey?6/Math.hypot(matrix.a,matrix.b):0}
    }
    function sketchPoint(e){
      const {xy,limit}=cursor(e)
      const item=first()
      sketchCache??=sketchTargets(item,list.find(p=>p.nodeId===selected),view.side,points)
      const point=snapPoint(sketchCache,xy,limit,[item.w,view.side?item.h:item.d])
      drawLocation(el('.bcCoords'),view.side,point.values,point.labels)
      return localVertex(item,point.values)
    }
    function down(e){
      const canvas=e.target.closest('.bcCanvas')
      if(!canvas||!view||drag)return
      if(e.button===1){
        e.preventDefault()
        canvas.setPointerCapture(e.pointerId)
        drag={pan,mouse:[e.clientX,e.clientY],canvas,id:e.pointerId}
        canvas.classList.add('panning')
        return
      }
      if(e.button!==0)return
      if(raf)paint()
      if(!solved)return
      if(draw==='sketch'){
        if(points.length>=3&&e.target.closest('[data-sketch="0"]'))command('finish')
        else addPoint(sketchPoint(e))
        return
      }
      const hit=e.target.closest('[data-node]')
      const cut=e.target.closest('[data-cut]')?.dataset.cut
      const vertex=e.target.closest('[data-vertex]')?.dataset.vertex
      const detail=page==='cuts'
      if(!draw&&!hit&&cut==null&&vertex==null)return
      const target=hit?.dataset.node
      if(!draw&&locked.has(target||selected)){if(target)select(target);return}
      if(!draw&&!detail&&mode==='iso'){select(target);return}
      const item=detail?first():hit&&solved.items.find(t=>t.id===target&&t.i===Number(hit.dataset.ix))
      if(detail&&!item)return
      const anchor=snapshot()
      if(!draw&&!detail&&target!==selected){
        selected=target
        page='part'
        highlight()
        const side=el('.bcRight')
        side.outerHTML=nodePanel(o,node(),materials,page,'')
        icons(el('.bcRight'))
      }
      const gesture=beginGesture({o,items:solved.items,list,side:view.side,inside,selected,item,draw,detail,
        vertex:vertex==null?undefined:Number(vertex),cut:cut==null||draw?undefined:Number(cut),
        ...cursor(e),depth:scalar(get('strokeDepth')??0)})
      canvas.setPointerCapture(e.pointerId)
      drag={anchor,gesture,frame:view.frame,canvas,id:e.pointerId,mouse:[e.clientX,e.clientY],
        original:anchor.o.nodes.find(t=>t.id===selected),moved:false}
    }
    function move(e){
      if(!drag){
        if(!view||!solved||!e.target.closest('.bcCanvas')||(mode==='iso'&&page!=='cuts'))return
        if(draw==='sketch'){sketchPoint(e);return}
        drawLocation(el('.bcCoords'),view.side,cursor(e).xy)
        return
      }
      if(drag.id!==e.pointerId)return
      const dx=e.clientX-drag.mouse[0],dy=e.clientY-drag.mouse[1]
      if(drag.pan){
        pan=[drag.pan[0]+dx,drag.pan[1]+dy]
        updateView()
        return
      }
      if(!drag.moved&&Math.hypot(dx,dy)<3)return
      drag.moved=true
      const {xy,limit}=cursor(e)
      const step=previewGesture(drag.gesture,xy,limit,drag.original)
      drag.step=step
      drawLocation(el('.bcCoords'),view.side,step.position,step.snapped.labels)
      if(step.stroke){
        showStroke(el('.bcCanvas svg'),step.stroke)
        status(step.label)
        return
      }
      drag.guide=step.snapped.guide.map((v,i)=>i&&view.side?-v:v)
      const n=node()
      Object.assign(n,step.patch)
      if(drag.gesture.mode==='move')for(const dir of drag.gesture.dirs){
        const key=offset(dir)
        if(field('n.'+key))field('n.'+key).value=n[key]
      }
      if(!raf)raf=requestAnimationFrame(paint)
    }
    function release(){
      const previous=drag
      drag=null
      if(previous.canvas.hasPointerCapture(previous.id))previous.canvas.releasePointerCapture(previous.id)
      previous.canvas.classList.remove('panning')
      el('.bcCoords').hidden=true
      return previous
    }
    function cancel(){
      if(!drag)return
      const g=release()
      if(g.pan){pan=g.pan;updateView();return}
      o=g.anchor.o;selected=g.anchor.selected
      render()
    }
    function up(e){
      if(!drag||drag.id!==e.pointerId)return
      move(e)
      const {moved,step,anchor,gesture,pan:panning}=release()
      if(panning)return
      if(!moved){
        if(gesture.mode==='move')return select(selected)
        if(gesture.mode==='cutMove'){
          const row=el('[data-feature="'+gesture.cut+'"]')
          row?.scrollIntoView({block:'nearest'})
          row?.querySelector('input')?.focus({preventScroll:true})
        }else if(gesture.mode==='vertex')field('pt.'+gesture.vertex+'.0')?.focus()
        return
      }
      if(step.stroke){
        el('.bcMark')?.remove()
        if(draw==='board'){
          const {X,Y,W,H}=step.extent
          check(Math.min(W,H)>=1,'Zadejte alespoň 1 mm v každé ose.')
          const candidate=copy(o)
          const n=addNode(candidate,'board')
          Object.assign(n,view.side?{x:X,z:Y,w:W,h:H,d:'T',y:'D-T'}:{x:X,y:Y,w:W,d:H,h:'T',z:'H-T'})
          pieces(candidate)
          record(anchor);o=candidate
          return select(n.id)
        }
        return appendCuts([step.addCut()])
      }
      // Never retain an invalid drag. A pointer may cross another hole or
      // temporarily invert a polygon while the user is still moving it.
      paint()
      if(!valid){
        const message=el('.bcStatus').textContent
        o=anchor.o;selected=anchor.selected
        render();status(message,true)
        return
      }
      record(anchor);render()
    }
    function safe(run){
      return e=>{
        try{run(e)}
        catch(err){cancel();status(err.message,true)}
      }
    }
    dlg.addEventListener('contextmenu',e=>{
      const row=e.target.closest('.bcTree button,[data-node]')
      if(row){e.preventDefault();context(row.dataset.node||row.dataset.b.slice(7),null,e.clientX,e.clientY)}
    })
    dlg.addEventListener('pointerdown',e=>{if(!e.target.closest('.bcContext'))el('.bcContext')?.remove()},true)
    dlg.addEventListener('input',onField)
    dlg.addEventListener('change',onField)
    dlg.addEventListener('focusin',e=>showFormula(e.target))
    dlg.addEventListener('focusout',()=>{edit=null;showFormula(null)})
    dlg.addEventListener('click',e=>{
      const cmd=e.target.closest('[data-b]')?.dataset.b
      if(cmd!=='menu')el('.bcChoices').hidden=true
      if(cmd)el('.bcContext')?.remove()
      if(cmd)try{command(cmd)}catch(error){status(error.message,true)}
    })
    dlg.addEventListener('pointerdown',safe(down))
    dlg.addEventListener('pointermove',safe(move))
    dlg.addEventListener('pointerup',safe(up))
    for(const type of ['pointercancel','lostpointercapture'])dlg.addEventListener(type,e=>{
      if(drag?.id===e.pointerId)cancel()
    })
    window.addEventListener('blur',cancel,{signal:events.signal})
    dlg.addEventListener('pointerout',e=>{
      if(!drag&&e.target.closest('.bcCanvas')&&!e.relatedTarget?.closest?.('.bcCanvas'))el('.bcCoords').hidden=true
    })
    dlg.addEventListener('wheel',e=>{
      const canvas=e.target.closest('.bcCanvas')
      if(!canvas||drag)return
      e.preventDefault()
      const b=canvas.getBoundingClientRect()
      const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?100:1)
      applyZoom(Math.exp(-Math.max(-240,Math.min(240,pixels))*.0014),[e.clientX-b.left-b.width/2,e.clientY-b.top-b.height/2])
    },{passive:false})
    dlg.addEventListener('cancel',e=>{
      e.preventDefault()
      if(el('.bcContext'))el('.bcContext').remove()
      else if(linkPick){linkPick=null;paint()}
      else if(drag)cancel()
      else if(draw){draw='';points=null;render()}else end(null)
    })
    dlg.addEventListener('keydown',safe(e=>{
      e.stopPropagation()
      if(e.defaultPrevented||e.target.closest('.bcManufacture'))return
      if(drag){
        if(e.key==='Escape'){e.preventDefault();cancel()}
        return
      }
      if(e.key==='Enter'&&e.target.matches('input')){
        e.preventDefault()
        if(e.target.closest('.bcNew'))command('paramConfirm')
        else if(e.target.dataset.k==='vertexX'&&!get('vertexV'))field('vertexV').focus()
        else if(['vertexX','vertexV'].includes(e.target.dataset.k))command('exact')
        else e.target.blur()
        return
      }
      if(e.target.matches('input,select')||e.altKey)return
      if(draw){
        if(draw==='sketch'&&['Enter','Backspace'].includes(e.key)){
          e.preventDefault();command(e.key==='Enter'?'finish':'ptUndo')
        }
        return
      }
      const key=e.key.toLowerCase(),n=node()
      const cmd=e.ctrlKey?({z:e.shiftKey?'redo':'undo',y:'redo',d:'clone',m:'mirror'})[key]:
        ({r:e.shiftKey?'left':'right',s:'snap',f:'fit','1':'view:iso','2':'view:front','3':'view:plan'})[key]
      if(cmd){
        if(!n&&['left','right','clone','mirror'].includes(cmd))return
        e.preventDefault()
        if(!e.repeat||cmd==='undo'||cmd==='redo')command(cmd)
        return
      }
      if(!n||!view||mode==='iso'||page==='cuts')return
      const dir=({arrowleft:[0,-1],arrowright:[0,1],arrowup:[1,view.side?1:-1],arrowdown:[1,view.side?-1:1]})[key]
      if(!dir)return
      e.preventDefault()
      const axis=offset(dir[0]?(view.side?'z':'y'):'x')
      const increment=e.shiftKey?10:e.ctrlKey?0.1:1
      changePart({[axis]:round((n[axis]||0)+dir[1]*increment)},true)
    }))
    try{render();dlg.showModal();viewport?.resize();el('[data-b="menu"]').focus();if(part&&issue)jumpIssue(part,issue)}
    catch(error){events.abort();viewport?.dispose();unmount?.();dlg.remove();reject(error)}
  })
}
