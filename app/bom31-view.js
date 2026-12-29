import {esc} from './drawing.js'
import {icons,ico,options} from './ui.js'
import {isRod} from './purchases31.js'
import {diagram} from './machining30-preview.js'
import {dims,faceLabels,kinds30,tapeTypes} from './machining30-model.js'
import {dimensionOfCut,dimensions,display,indexOrder,quantity,preferredPart,selectRows,tableRows,tabNames} from './bom31.js'

const limit=80
const action=(k,content,cls='',title='')=>'<button type="button" class="'+cls+'" data-make="'+k+'" title="'+esc(title||'')+'">'+content+'</button>'
const square=color=>/^#[a-f0-9]{6}$/i.test(color)?'<span class="mkColor" style="background:'+color+'"></span>':''
const table=(heads,rows)=>'<table><thead><tr>'+heads.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>'
const row=(values,attributes='')=>'<tr '+attributes+'>'+values.map(v=>'<td>'+v+'</td>').join('')+'</tr>'

function cuttingMap({data:{cutting},byId},index,visible){
  const {sheets,skipped,reasons}=cutting,s=sheets[index]
  const skip=skipped.length?'<details class="mkSkipped"><summary>Mimo rozložení · '+skipped.length+' dílců</summary>'+
    table(['ID','Dílec','Důvod'],skipped.map(id=>row(['<button data-part="'+id+'">'+id+'</button>',esc(byId.get(id).name),esc(reasons[id])])) )+'</details>':''
  if(!s)return skip
  const items=s.placements.map(({id,x,y,w,h,rotated},i)=>{
    const label=id+(rotated?' ↻':''),font=Math.min(44,h*.48,w/(label.length*.65))
    return '<g data-part="'+id+'" class="'+(visible.has(id)?'':'mkDim')+'"><title>'+esc(id+' · '+byId.get(id).name+' · '+display([w,h]))+'</title><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+['#b78b58','#bd9d71','#d9b786','#a6bab2'][i%4]+'" stroke="#2a2b2c" stroke-width="2"/>'+
      (font<12?'':'<text x="'+(x+w/2)+'" y="'+(y+h/2)+'" text-anchor="middle" dominant-baseline="central" fill="#12171c" font-size="'+font+'">'+label+'</text>')+'</g>'
  }).join('')
  return '<div class="mkBar mkMapBar">'+action('prev',ico('chevron-left'),'soft','Předchozí deska')+
    '<select name="sheet" aria-label="Deska nářezu">'+options(Object.fromEntries(sheets.map((v,i)=>[i,(i+1)+' / '+sheets.length+' · '+v.material+' · '+quantity(v.thickness)+' mm'])),index)+'</select>'+
    action('next',ico('chevron-right'),'soft','Další deska')+'<b>Využití '+quantity(s.utilization)+' %</b></div>'+
    '<svg class="mkSheet" viewBox="0 0 '+s.width+' '+s.height+'" role="img" aria-label="Rozložení dílců na desce"><rect width="'+s.width+'" height="'+s.height+'" fill="#252c32" stroke="#85929c" stroke-width="3"/>'+items+'</svg>'+skip
}
function grid(group,rows,start,filters){
  if(!rows.length)return '<p class="mkEmpty">'+(group.rows.length?'Žádná shoda. Upravte hledání nebo filtr.':'V tomto výběru nejsou žádné položky.')+'</p>'
  const heads=group.headings.map((label,i)=>{
    const active=filters.sort===i
    return '<th aria-sort="'+(active?filters.reverse?'descending':'ascending':'none')+'"><button data-sort="'+i+'" title="Řadit podle sloupce">'+esc(label)+
      (active?filters.reverse?' ↓':' ↑':'')+'</button></th>'
  })
  const body=rows.slice(start,start+limit).map(({values,warn,color,ids},i)=>{
    const attrs='data-line="'+(i+start)+'" title="Detail dílce'+(ids.length>1?' · '+ids.length+' dílců':'')+'"'+(warn?' class="mkIssue"':'')
    const cells=values.map(v=>esc(display(v)))
    cells[0]='<button type="button">'+square(color)+(cells[0]||'Bez kódu')+'</button>'
    return row(cells,attrs)
  })
  return '<table class="mkGrid"><thead><tr>'+heads.join('')+'</tr></thead><tbody>'+body.join('')+'</tbody></table>'
}
const viewOptions=p=>Object.fromEntries(Object.entries(faceLabels).map(([face,name])=>{
  const n=p.operations.filter(op=>op.face===face).length
  return [face,name+(n?' · '+n:'')]
}))

function partDrawing(p,face){
  if(isRod(p))return '<div class="mkRod"><span></span>'+esc('Tyč · '+quantity(p[dims[p.axis]])+' mm · Ø '+quantity(p.final[dims[p.thicknessAxis]])+' mm')+'</div>'
  return diagram(p,p,face)
}
function detailBody(index,p,face){
  const mate=item=>item.mate&&index.byKey.get(p.productId+'/'+item.mate)
  const mateLink=item=>{
    const target=mate(item)
    return target?'<button type="button" data-part="'+target.id+'">'+target.id+' · '+esc(target.name)+'</button>':
      item.mate?'Mimo výběr':''
  }
  const lines=[
    ['Hotový',display(dimensions(p))],['Jádro',display(dimensions(p,'core'))],['Hrubý',display(dimensions(p,'rough'))],
    ['Materiál',p.material],['Kód',p.code],['Dekor',p.decor],['Vlákna',p.grain.toUpperCase()||'volně'],['Otočení při řezu',p.rotate?'povoleno':'pevná orientace'],
    ['Výrobek',p.product],['Sestava',p.group]
  ].filter(([,v])=>v).map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('')
  const sheet=index.placement.get(p.id)
  const ops=p.operations.length?'<h3>Obrábění · '+p.operations.length+'</h3>'+
    table(['Č.','Plocha','Operace','U','V','Rozměr','Hloubka','Protilehlý dílec'],p.operations.map((op,i)=>row([
      '<button data-operation="'+i+'">'+(i+1)+'</button>',esc(faceLabels[op.face]),esc(kinds30[op.kind]),quantity(op.u),quantity(op.v),
      esc(dimensionOfCut(op)),quantity(op.depth)+(op.through?' · skrz':''),mateLink(op)],'data-oprow="'+i+'"'))):''
  const bands=p.bands.length?'<h3>Hrany · '+p.bands.length+'</h3>'+
    table(['Hrana','Kód','Páska','Dekor','T × š','Čistá délka','Vč. přídavku'],p.bands.map(b=>row([
      square(b.color)+esc(faceLabels[b.edge]),esc(b.code),esc((tapeTypes[b.type]||b.type)+' · '+b.material),esc(b.decor),
      display([b.thickness,b.width]),quantity(b.netLength),quantity(b.length)]))):''
  const hardware=p.hardware.length?'<h3>Kování a spojovací materiál · '+p.hardware.length+'</h3>'+
    table(['Kód','Název','Výrobce','Množství','Protilehlý dílec'],p.hardware.map(h=>row([esc(h.code),esc(h.name),
      esc(h.manufacturer),quantity(h.count)+' '+esc(h.unit||'ks'),mateLink(h)]))):''
  const detailTitle=p.id+' · '+p.name
  return '<div class="mkTitle"><h2>'+esc(detailTitle)+'</h2>'+
    (sheet==null?'':action('locate','Deska '+(sheet+1)+' v nářezu','soft'))+'</div>'+
    (p.warnings||[]).map(w=>'<p class="mkNotice">'+esc(w)+'</p>').join('')+
    '<div class="mkVisual"><div class="mkDrawing">'+
    (isRod(p)?'':'<select name="face31" aria-label="Zobrazená plocha">'+options(viewOptions(p),face)+'</select>')+
    '<div class="mkFigure">'+partDrawing(p,face)+'</div></div><dl>'+lines+'</dl></div>'+bands+hardware+ops
}

export function productionBrowser(panel,highlight){
  const q=sel=>panel.querySelector(sel)
  panel.innerHTML='<div class="mkTotals"></div><div class="mkTabs">'+
    Object.entries(tabNames).map(([id,t])=>action(id,(id==='shop'?ico('shopping-cart'):'')+t)).join('')+'</div>'+
    '<div class="mkBrowse"><div class="mkTools"><label>'+ico('search')+'<input type="search" name="find31" aria-label="Hledat v seznamu" placeholder="Hledat v seznamu…"></label>'+
    '<select name="filter31" aria-label="Filtr seznamu"></select><label class="mkGroup"><input type="checkbox" name="group31" checked>Sloučit shodné</label>'+
    action('clear',ico('filter-x'),'','Vymazat hledání a filtr')+'</div>'+
    '<div class="mkList scroll"></div><div class="mkPages"></div></div>'+
    '<div class="mkDetail" hidden><div class="mkTools">'+action('back',ico('arrow-left')+'Zpět','soft')+
    '<select name="part31" aria-label="Dílec ze seznamu"></select><span class="spacer"></span>'+
    (highlight?action('locate3d',ico('focus')+'Ukázat ve 3D','soft'):'')+'</div><div class="mkPart scroll"></div></div>'
  const find=q('[name="find31"]'),filter=q('[name="filter31"]'),group=q('[name="group31"]')
  const browse=q('.mkBrowse'),detail=q('.mkDetail'),select=q('[name="part31"]'),body=q('.mkPart'),list=q('.mkList')
  let index,tab='parts',sheet=0,page=0,table,rows=[],filters={},delay,detailRow,current,previous
  function render(){
    clearTimeout(delay)
    if(!index)return
    filters.query=find.value
    filters.facet=filter.value
    rows=selectRows(table.rows,filters)
    const n=rows.length
    page=Math.min(page,Math.max(0,Math.ceil(n/limit)-1))
    const start=page*limit
    const map=tab==='map'?cuttingMap(index,sheet,new Set(rows.map(r=>r.ids[0]))):''
    list.innerHTML=map+(table.notice?'<p>'+esc(table.notice)+'</p>':'')+grid(table,rows,start,filters)
    const count=n>limit?(start+1)+'–'+Math.min(start+limit,n)+' z '+n:n+' z '+table.rows.length
    q('.mkPages').innerHTML='<span>'+((find.value||filter.value)?'Filtr zobrazení neomezuje export.':'Kliknutím na řádek otevřete detail.')+'</span>'+
      '<span class="spacer"></span><span role="status">'+count+'</span>'+
      (n>limit?action('older','‹ Předchozí','soft')+action('newer','Další ›','soft'):'')
    if(n>limit){
      q('[data-make="older"]').disabled=!page
      q('[data-make="newer"]').disabled=start+limit>=n
    }
    list.scrollTop=0
    icons(panel)
  }
  function back(){
    if(detail.hidden)return false
    detail.hidden=true;browse.hidden=false
    body.replaceChildren()
    select.replaceChildren()
    previous?.focus?.({preventScroll:true})
    return true
  }
  function show(reset=true){
    clearTimeout(delay)
    back()
    for(const b of panel.querySelectorAll('.mkTabs button')){
      b.classList.toggle('active',b.dataset.make===tab)
      b.setAttribute('aria-pressed',String(b.dataset.make===tab))
    }
    browse.hidden=!index
    if(!index){list.replaceChildren();rows=[];table=null;return}
    if(reset){find.value='';filters={}}
    page=0
    table=tableRows(index,tab,{grouped:group.checked,sheet})
    const old=filter.value
    filter.innerHTML='<option value="">'+esc(table.filter)+'</option>'+
      table.filters.map(key=>'<option value="'+esc(key)+'">'+esc(key)+'</option>').join('')
    if(!reset&&table.filters.includes(old))filter.value=old
    filter.hidden=!table.filters.length
    q('.mkGroup').hidden=tab!=='parts'
    render()
  }
  function selectOp(i,center=true){
    const op=current.operations[i]
    if(!op)return
    if(q('[name="face31"]').value!==op.face){
      q('[name="face31"]').value=op.face
      q('.mkFigure').innerHTML=partDrawing(current,op.face)
    }
    for(const e of body.querySelectorAll('.mkMarked'))e.classList.remove('mkMarked')
    q('[data-mop="'+i+'"]')?.classList.add('mkMarked')
    const line=q('[data-oprow="'+i+'"]')
    line?.classList.add('mkMarked')
    if(center)q('.mkDrawing').scrollIntoView({block:'nearest'})
    else line?.scrollIntoView({block:'nearest'})
  }
  function open(item,chosen){
    if(detail.hidden)previous=document.activeElement
    detailRow=item
    current=index.byId.get(chosen||item.ids[0])
    const face=current.operations[item.opIndex]?.face||(current.axis?current.axis+'+':current.profile?'y+':current.plan?'z+':current.thicknessAxis+'+')
    const text=id=>id+' · '+index.byId.get(id).name
    select.innerHTML=item.ids.map(id=>'<option value="'+id+'">'+esc(text(id))+'</option>').join('')
    select.value=current.id
    select.hidden=item.ids.length===1
    body.innerHTML=detailBody(index,current,face)
    browse.hidden=true;detail.hidden=false
    body.scrollTop=0;icons(detail)
    q('[data-make="back"]').focus({preventScroll:true})
    if(item.opIndex!=null)selectOp(item.opIndex,false)
  }
  find.addEventListener('input',()=>{
    clearTimeout(delay);page=0
    if(table.rows.length>1500)delay=setTimeout(render,80)
    else render()
  })
  filter.addEventListener('change',()=>{page=0;render()})
  group.addEventListener('change',()=>show(false))
  panel.addEventListener('change',e=>{
    if(e.target.name==='sheet'){sheet=Number(e.target.value);show(false)}
    if(e.target.name==='part31')open(detailRow,e.target.value)
    if(e.target.name==='face31'){
      q('.mkFigure').innerHTML=partDrawing(current,e.target.value)
      for(const row of body.querySelectorAll('.mkMarked'))row.classList.remove('mkMarked')
    }
  })
  panel.addEventListener('click',e=>{
    if(!index)return
    const dest=e.target.closest('[data-make],[data-sort],[data-part],[data-mop],[data-oprow],[data-line]')?.dataset
    if(!dest)return
    if(dest.part)return open({ids:[dest.part]})
    if(dest.mop!=null)return selectOp(Number(dest.mop),false)
    if(dest.oprow!=null)return selectOp(Number(dest.oprow))
    if(dest.line!=null){
      const item=rows[Number(dest.line)]
      const chosen=preferredPart(index,item.ids,find.value)
      return open(item,chosen)
    }
    if(dest.sort!=null){
      const key=Number(dest.sort)
      filters.reverse=filters.sort===key?!filters.reverse:false
      filters.sort=key;page=0;render()
      q('[data-sort="'+key+'"]')?.focus({preventScroll:true})
      return
    }
    const k=dest.make
    if(k==='back')return back()
    if(k==='locate3d')return highlight(index.products.get(current.productId).source,current.key,current)
    if(k==='locate'){
      tab='map';sheet=index.placement.get(current.id)
      show();find.value=current.id;return render()
    }
    if(k==='clear'){find.value='';filter.value='';page=0;render();return find.focus()}
    if(k==='older'||k==='newer'){page+=k==='newer'?1:-1;return render()}
    if(k==='prev'||k==='next'){
      const total=index.data.cutting.sheets.length
      sheet=(sheet+(k==='next'?1:-1)+total)%total
      return show()
    }
    if(Object.hasOwn(tabNames,k)){tab=k;show()}
  })
  return {
    refresh(data,reset){
      index=data&&indexOrder(data)
      sheet=0
      q('.mkTotals').innerHTML=data?[[data.products.length,'Výrobky'],[data.parts.length,'Dílce'],[data.parts.reduce((n,p)=>n+p.operations.length,0),'Operace'],[data.cutting.sheets.length,'Desky v nářezu']].map(([n,s])=>'<div>'+s+' <strong>'+n+'</strong></div>').join(''):''
      show(reset)
    },
    back,
    dispose:()=>clearTimeout(delay),
    search(){back();if(index){find.focus();find.select()}}
  }
}
