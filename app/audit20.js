import {eps,round} from './project.js'
import {highest} from './geometry.js'
import {pieces} from './furniture.js'
import {builderFeatures} from './production30.js'
import {solveProduct} from './builder-model.js'
import {orientation,bands} from './partsheet.js'
import {inspectScene} from './spatial.js'
import {esc} from './drawing.js'
import {$,form,ico,icons} from './ui.js'

const categories={
  collision:'Kolize výrobků',placement:'Místnost a poloha',dimensions:'Rozměry a dílce',
  bindings:'Vazby a pracovní desky',finishes:'Materiály a hrany',cad:'CAD a vložené modely'
}
const pages={findings:'Kontroly',sheets:'Rovinné dílce',items:'Výrobky'}
const own=(dict,k)=>dict&&Object.hasOwn(dict,k)?dict[k]:null
const format=new Intl.NumberFormat('cs-CZ',{maximumFractionDigits:3})
const fmt=n=>format.format(round(n))
const size=values=>values.every(Number.isFinite)?values.map(fmt).join(' × ')+' mm':'Rozměry nelze určit'
const search=s=>s.toLocaleLowerCase('cs-CZ').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
const pageSize=40

// Inspect the committed design only. Never resolve constraints against live
// objects here. Reuse the editor's last collision pass when available.
export function auditProject(p,cat,scene){
  const findings=[],items=[],stock=new Map(),templates=new Set(),groups=new Set(),usable=[],materials=new Set()
  const index=new Map(p.objects.map((o,i)=>[o.id,{o,n:i+1}]))
  const material=id=>own(p.materials,id)||own(cat,id)
  const stats={objects:p.objects.length,hidden:0,parts:0,external:0,cad:0,bound:0,panels:0,cuts:0,edges:0}
  const visible=ids=>ids.filter(id=>index.has(id)&&!index.get(id).o.hidden)
  const label=id=>{
    const ref=index.get(id)
    return ref?'#'+ref.n+' '+ref.o.name:''
  }
  function add(category,ids,title,action){
    const names=ids.map(label).filter(Boolean).join('  ·  ')
    findings.push({category,ids:visible(ids),title,action,names})
  }
  for(const o of p.objects){
    const id=o.id,issue=(kind,title,hint)=>add(kind,[id],title,hint)
    if(o.hidden)stats.hidden++
    if(o.group)groups.add(o.group)
    if(o.libraryId)templates.add('custom/'+o.libraryId)
    else if(o.template)templates.add('kit/'+o.template)
    if(o.wall||o.link||o.support||o.fitRoof)stats.bound++
    if(o.link&&!index.has(o.link.id))issue('bindings','Chybí vzor vazby','Zvolte nový vzor nebo vazbu odpojte.')
    if(o.wall&&(!Number.isInteger(o.wall.i)||o.wall.i<0||o.wall.i>=p.room.points.length))
      issue('bindings','Stěna už v půdorysu není','Odpojte výrobek a vyberte jinou stěnu.')
    if(o.support){
      const deps=o.support.ids||[]
      if(!deps.length||deps.some(k=>!index.has(k)))
        issue('bindings','Pod pracovní deskou chybí výrobek','Zkontrolujte sestavu a obnovte společnou desku.')
      if(o.support.misaligned)add('bindings',[id,...deps],'Skříňky pod pracovní deskou netvoří jednu řadu',
        'Srovnejte zadní hrany, úhly a horní plochy skříněk nebo odpojte desku.')
      if(o.holes?.some(c=>c.source&&!deps.includes(c.source)))
        issue('bindings','Výřez nemá odpovídající skříňku','Ověřte polohu výřezu v desce a jeho vazbu na skříňku.')
    }
    if(o.type==='cad'||o.type==='step'){
      stats.cad++
      const original=o.mesh?.dimensions
      if(!o.mesh?.data||!Array.isArray(original)||original.length!==3||!original.every(n=>Number.isFinite(n)&&n>0))
        issue('cad','Chybí síť nebo původní rozměry tělesa','Přepočítejte konstrukci nebo znovu vložte původní soubor.')
      else if(o.type==='step'&&['w','d','h'].reduce((sum,k,i)=>sum+Math.abs(o[k]-original[i]),0)>=eps)
        issue('cad','Změněné měřítko STEP','Pro přesnou úpravu a export STEP obnovte velikost '+size(original)+'. Aktuální síť lze uložit do STL nebo GLB.')
      if(o.type==='cad'&&!Array.isArray(o.spec?.ops))
        issue('cad','Chybí historie konstrukce CAD','Otevřete původní projekt s upravitelnou konstrukcí.')
      if((o.type==='step'||o.spec?.mode==='step')&&!own(p.assets,o.spec?.stepAsset||o.asset)?.data)
        issue('cad','Chybí zdrojový soubor STEP','Vložte zdrojový soubor znovu. Samotná síť nestačí k přesné úpravě.')
    }
    if(o.type==='model'&&!own(p.assets,o.asset)?.data&&own(cat,o.asset)?.kind!=='models')
      issue('cad','Projekt neobsahuje odkazovaný model','Obnovte model v knihovně nebo jej znovu importujte.')

    let parts=[],features
    try{
      parts=pieces(o)
      if(o.type==='builder'&&(o.joints!=null||o.nodes.some(n=>n.operations||n.hardware||n.bands))){
        features=builderFeatures(o,parts,solveProduct(o))
      }
      usable.push(o)
    }catch(error){
      issue('dimensions',error.message,'Opravte rozměry nebo parametry výrobku. Součet dílců tento výrobek nezahrnuje.')
    }
    stats.parts+=parts.length
    const external=['cad','step','model'].includes(o.type)
    if(external)stats.external++
    const unknown=new Set(),ignored=[],depths=[]
    function checkMaterial(mat){
      const data=material(mat)
      if(!data||data.kind&&data.kind!=='materials')unknown.add(mat||'bez přiřazení')
    }
    function faces(style){
      for(const mat of Object.values(style?.faces||{}))if(mat)checkMaterial(mat)
    }
    if(external){
      if(o.type!=='model'||o.override)checkMaterial(o.override||o.mat)
      faces(o.parts?.body)
    }
    for(const b of parts){
      checkMaterial(b.mat)
      faces(b.style)
      const {frame,t,simple,edges}=orientation(b)
      const tape=Object.entries(b.style?.band||{}).filter(([,n])=>n>0)
      const taped=!!tape.length
      if(taped&&(!simple||tape.some(([side])=>!edges.includes(Number(side)))))ignored.push(b.name)
      const length=features?features[b.key].bands.reduce((s,a)=>s+a.length,0):taped&&simple?bands(b).length:0
      stats.edges+=length
      const cuts=b.holesXZ?.length?b.holesXZ:b.holes||[]
      stats.cuts+=features?features[b.key].operations.length:cuts.length
      for(const c of cuts)if(c.depth>t.n+eps)depths.push(b.name+' · '+fmt(c.depth)+' mm / '+fmt(t.n)+' mm')
      // Aggregate the rectangular envelopes in the same orientation as the
      // part drawing. This is not a cutting plan or a sheet purchase estimate.
      if(b.axis||b.radius||o.type==='light')continue
      const thickness=round(t.n)
      materials.add(b.mat)
      const key=JSON.stringify([b.mat,thickness])
      if(!stock.has(key))stock.set(key,{name:material(b.mat)?.name||b.mat||'Bez materiálu',
        thickness,parts:0,area:0,edges:0,targets:new Set()})
      const rec=stock.get(key)
      rec.parts++
      rec.area+=frame.w*frame.d/1e6
      rec.edges+=length
      if(!o.hidden)rec.targets.add(id)
      stats.panels++
    }
    if(unknown.size)issue('finishes','Chybí materiál · '+[...unknown].join(', '),'Znovu přiřaďte dostupný dekor výrobku, dílce nebo jeho plochy.')
    if(depths.length)issue('dimensions','Hloubka výřezu překračuje tloušťku · '+depths[0],
      'Výkres ukazuje průchozí otvor. Zkontrolujte zadanou hloubku v konstrukci.')
    if(ignored.length)issue('finishes','Nezapočtené hrany · '+ignored[0]+(ignored.length>1?' a další ('+ignored.length+')':''),
      'Kusovník počítá čtyři obvodové hrany jednoduché desky. Ověřte její orientaci a případné atypické opracování.')
    items.push({name:label(id),ids:visible([id]),size:size([o.w,o.d,highest(o)]),parts:parts.length,
      detail:[o.group&&own(p.groupNames,o.group),o.hidden&&'Skryto',o.libraryId&&'Vlastní šablona',
        o.type==='builder'&&'Vlastní konstrukce',o.link&&'Vazba',o.support&&'Společná deska',
        o.wall&&'Stěna',o.fitRoof&&'Pod střechou',external&&'V kusovníku jen obálka'].filter(Boolean).join(' · ')})
  }
  for(const f of scene??inspectScene({...p,objects:usable})){
    const o=index.get(f.ids[0])?.o
    // The row above already includes the full group and a repair hint.
    if(o?.support?.misaligned&&f.message.endsWith('skříňky pod deskou již nejsou v jedné řadě'))continue
    if(f.ids.length>1)add('collision',f.ids,f.message,'Přibližte oba výrobky a zkontrolujte uvedené dílce v aktuální poloze.')
    else add('placement',f.ids,f.message,'Zkontrolujte polohu, rozměry a případné otevření křídel.')
  }
  const order=Object.keys(categories)
  findings.sort((a,b)=>order.indexOf(a.category)-order.indexOf(b.category))
  const sheets=Array.from(stock.values(),({targets,...s})=>({...s,ids:[...targets]}))
    .sort((a,b)=>b.parts-a.parts||a.name.localeCompare(b.name,'cs-CZ')||a.thickness-b.thickness)
  Object.assign(stats,{templates:templates.size,groups:groups.size,materials:materials.size})
  return {title:p.title,stats,findings,sheets,items}
}

const badge=(label,value)=>'<div><strong>'+fmt(value)+'</strong><span>'+label+'</span></div>'
const focusButton=(entry,i)=>entry.ids.length?
  '<button type="button" class="soft" data-jump="'+i+'" title="Vybrat a přiblížit">'+ico('scan')+'Přiblížit</button>':
  '<small>Skryto</small>'
function row(page,entry,i){
  let head,detail
  if(page==='findings'){
    head=entry.title
    detail=entry.action
  }else if(page==='items'){
    head=entry.name
    detail=entry.size+'   ·   Dílce '+fmt(entry.parts)+(entry.detail?'   ·   '+entry.detail:'')
  }else{
    head=entry.name+'   ·   '+fmt(entry.thickness)+' mm'
    detail=fmt(entry.parts)+' ks   ·   '+fmt(entry.area)+' m² obálek   ·   '+fmt(entry.edges/1000)+' m hran'
  }
  return '<div class="auditRow"><div><strong>'+esc(head)+'</strong><span>'+esc(detail)+'</span>'+
    (page==='findings'?'<small>'+esc(entry.names)+'</small>':'')+'</div>'+focusButton(entry,i)+'</div>'
}

export function auditPanel(data,page='findings',term='',offset=0){
  const list=data[page],q=search(term.trim()),indices=[]
  for(const [i,e] of list.entries()){
    if(!q||search([e.title,e.name,e.names,e.action,e.detail,e.size,e.thickness,categories[e.category]].join(' ')).includes(q))indices.push(i)
  }
  const total=indices.length,end=Math.min(total,offset+pageSize)
  let html='',group=''
  for(const index of indices.slice(offset,end)){
    const entry=list[index]
    if(page==='findings'&&entry.category!==group){
      group=entry.category
      html+='<h3>'+categories[group]+'</h3>'
    }
    html+=row(page,entry,index)
  }
  if(!total){
    const empty=q?'Žádné výsledky. Zkuste jiný výraz.':!data.items.length?'Vložte do projektu první výrobek.':
      page==='findings'?'Automatická kontrola nenašla problém.':'Projekt neobsahuje rovinné dílce.'
    html='<div class="auditEmpty">'+ico(q?'search':page==='findings'&&data.items.length?'circle-check':'box')+empty+'</div>'
  }
  if(total>pageSize)html+='<div class="auditPages"><button type="button" data-page="'+(offset-pageSize)+'"'+
    (offset?'':' disabled')+'>Předchozí</button><span>'+(offset+1)+'–'+end+' z '+total+'</span>'+
    '<button type="button" data-page="'+end+'"'+(end<total?'':' disabled')+'>Další</button></div>'
  return html
}

const legends={
  findings:'Poloha a kolize se kontrolují u viditelných výrobků. U sítí, zaoblení a šikmých dílců může obálka přesahovat skutečný tvar.',
  sheets:'Plocha vychází z obdélníkové obálky ve výkresu, bez odečtení otvorů. Zahrnuje i skryté výrobky. Pro nákup použijte nářezový plán.',
  items:'Rozměry v pořadí šířka × hloubka × výška. Skryté výrobky zobrazíte volbou Zobrazit vše.'
}
export function auditMarkup(data){
  const s=data.stats
  return '<div class="audit20"><div class="auditTotals">'+badge('Výrobky',s.objects)+badge('Dílce',s.parts)+
    badge('Použité šablony',s.templates)+badge('Plošné materiály',s.materials)+badge('Výrobky s vazbou',s.bound)+
    '</div><div class="subtle">Skupiny '+s.groups+'   ·   Skryto '+s.hidden+'   ·   CAD a STEP '+s.cad+
    '   ·   V kusovníku jen obálka '+s.external+'   ·   Výřezy a kapsy '+s.cuts+'   ·   Hrany '+fmt(s.edges/1000)+' m</div>'+
    '<div class="auditBar">'+Object.entries(pages).map(([id,label])=>
      '<button type="button" data-tab="'+id+'" aria-pressed="'+(id==='findings')+'">'+label+' <b>'+data[id].length+'</b></button>').join('')+
    '<input type="search" aria-label="Hledat v kontrole" placeholder="Hledat…" autocomplete="off"></div>'+
    '<div class="auditResults">'+auditPanel(data)+'</div><div class="subtle" data-legend>'+legends.findings+'</div>'+
    '<div class="auditBottom"><span>Před výrobou ověřte spoje, tolerance a technologické přídavky.</span>'+
    '<button type="button" class="primary" data-bom'+(s.objects?'':' disabled')+'>'+ico('layers-3')+'Přejít do výroby</button></div></div>'
}

export async function showAudit(p,cat,scene){
  const data=auditProject(p,cat,scene)
  const finished=form('Kontrola projektu · '+data.title,auditMarkup(data),'')
  const dialog=$('dialog'),root=dialog.querySelector('.audit20')
  const results=root.querySelector('.auditResults'),input=root.querySelector('input')
  let page='findings',result=null
  function redraw(offset=0){
    results.innerHTML=auditPanel(data,page,input.value,offset)
    results.scrollTop=0
    root.querySelector('[data-legend]').textContent=legends[page]
    for(const b of root.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===page))
    icons(results)
  }
  input.oninput=()=>redraw()
  input.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()}
  root.onclick=e=>{
    const b=e.target.closest('button')
    if(!b||b.disabled)return
    if(b.dataset.tab){page=b.dataset.tab;input.value='';redraw();return}
    if(b.dataset.page!==undefined){redraw(Number(b.dataset.page));return}
    if(b.dataset.jump!==undefined)result={action:'focus',ids:data[page][Number(b.dataset.jump)].ids.slice()}
    else if(b.hasAttribute('data-bom'))result={action:'report'}
    if(result)dialog.close()
  }
  await finished
  root.onclick=input.oninput=input.onkeydown=null
  return result
}
