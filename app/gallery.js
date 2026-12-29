import {create,pieces} from './furniture.js'
import {esc} from './drawing.js'
import {swatch} from './inspector.js'
import {texturePath} from './meshes.js'
import {$,icons,ico,problem} from './ui.js'
import {custom,members,dimensions} from './templates.js'
import {previewMarkup,watchPreviews} from './templatePreview.js'

import {fold} from './fold.js'
export {fold}
const tags={platform:'postel lůžko rošt',seat:'židle lavice sezení',lounge:'sedačka křeslo',frame:'stůl stolek',cabinet:'skříň skříňka',organizer:'věšák polička',grid:'police regál',builder:'vlastní konstrukce'}
const category=t=>t.category||t.family||'Ostatní'
const nameOf=t=>t.name||t.id
const sizes=t=>{
  if(t.dimensions_mm){
    const [w,d,h]=t.dimensions_mm
    return (t.kind==='models'?[w,h,d]:[w,d]).map(Math.round)
  }
  const {w,h,d}=dimensions(t)
  return [w,h,d].map(Math.round)
}
const index=new WeakMap()
export function matcher(q){
  // Accept dimensions copied from a card or typed as 600x860x600.
  const words=fold(q).replace(/(\d)\s*[x×*]\s*(?=\d)/g,'$1 ').replace(/(\d)\s*mm\b/g,'$1').trim().split(/\s+/)
  return o=>matches(o,words)
}
export function match(o,q){return matcher(q)(o)}
// Keep named templates ahead of matches inside a module or parameter list.
export function searchEntries(entries,q){
  const needle=fold(q).trim()
  if(!needle)return entries
  const hit=matcher(q),exact=[],named=[],other=[]
  for(const item of entries){
    if(!hit(item))continue
    const name=fold(nameOf(item))
    const group=name===needle?exact:name.includes(needle)?named:other
    group.push(item)
  }
  return exact.concat(named,other)
}
function matches(o,words){
  if(!words[0])return true
  if(!index.has(o)){
    const parts=custom(o)?members(o):[o]
    const terms=parts.map(t=>[t.name,t.template,tags[t.type||'cabinet'],
      ...(t.params||[]).flatMap(p=>[p.id,p.label])].join(' '))
    index.set(o,fold([o.name,category(o),o.objects?'sestava':'',custom(o)?'vlastní':o.id,...sizes(o),...terms].join(' ')))
  }
  return words.every(v=>index.get(o).includes(v))
}

const all='Vše',fav='@fav',own='@own',sets='@sets'
export function facets(entries,favorites){
  const map=new Map([[all,{name:all,count:entries.length}],[fav,{name:'Oblíbené',count:0}],[own,{name:'Vlastní',count:0}],[sets,{name:'Sestavy',count:0}]])
  for(const entry of entries){
    if(favorites.has(entry.id))map.get(fav).count++
    if(custom(entry))map.get(own).count++
    if(entry.objects)map.get(sets).count++
    const key=category(entry)
    if(!map.has(key))map.set(key,{name:key,count:0})
    if(key!==all)map.get(key).count++
  }
  for(const key of [own,sets])if(!map.get(key).count)map.delete(key)
  return map
}
export function filterEntries(entries,key,favorites){
  if(key===all)return entries
  return entries.filter(o=>key===fav?favorites.has(o.id):key===own?custom(o):key===sets?!!o.objects:category(o)===key)
}
export function picture(t){
  if(custom(t))return previewMarkup(t)
  if(t.kind==='materials'){
    const url=texturePath(t)
    if(url)return '<img alt="" class="swatch sampleFinish" decoding="async" draggable="false" data-sample="'+esc(url)+'">'
    return '<span class="swatch sampleFinish" style="'+swatch(t)+'"></span>'
  }
  return '<img alt="" class="swatch" decoding="async" loading="lazy" draggable="false" src="thumbs/'+(t.kind==='models'?'':'kit-')+esc(t.id)+'.png">'
}
export function cardContent(t,small=false,star=false){
  const badge=star?ico('star'):''
  const name=esc(nameOf(t))
  const extra=t.objects?'<span class="tplBadge">'+t.objects.length+' ks</span>':''
  const label=small?'<span class="label">'+name+'</span>':'<b>'+name+'</b>'
  const caption=t.kind==='materials'?esc(category(t)):sizes(t).join(' × ')
  return badge+extra+picture(t)+label+'<small>'+caption+'</small>'
}

// Material cards use the project's texture files, which can be several MB
// each. Decode only the rows visible in this scroll container plus one row.
const samples=new WeakMap()
function previews(host,items,cat){
  watchPreviews(host,items,cat)
  samples.get(host)?.disconnect()
  const cells=host.querySelectorAll('img[data-sample]')
  if(!cells.length)return
  const observer=new IntersectionObserver(changes=>{
    for(const {target,isIntersecting} of changes){
      if(!isIntersecting||!target.dataset.sample||!host.contains(target))continue
      observer.unobserve(target)
      target.src=target.dataset.sample
      delete target.dataset.sample
    }
  },{root:host,rootMargin:'135px 0px'})
  samples.set(host,observer)
  for(const image of cells)observer.observe(image)
}

// Keep decoded thumbnails connected when a search narrows the current list.
// In particular, toggling one favourite must not recreate every other card.
const grids=new WeakMap()
export function renderCards(host,items,tab,small,favorites,cat,empty){
  const previous=grids.get(host)
  const display=(item,i)=>{
    const props=small?'class="card" draggable="false" data-key="'+i+'" data-act="add:'+i+'" data-tab="'+tab+'"':
      'class="tile" data-n="'+i+'"'
    return '<button '+props+' title="'+esc(nameOf(item))+'">'+cardContent(item,small,favorites.has(item.id))+'</button>'
  }
  const rows=new Map()
  if(!items.length||!previous?.size||!items.some(item=>previous.has(item))){
    host.innerHTML=items.map(display).join('')||empty
    for(const [i,item] of items.entries())rows.set(item,host.children[i])
  }else{
    const keep=new Set(items)
    for(const [item,node] of previous)if(!keep.has(item))node.remove()
    let cursor=host.firstElementChild
    for(const [i,item] of items.entries()){
      let node=previous.get(item)
      if(!node){
        if(cursor){cursor.insertAdjacentHTML('beforebegin',display(item,i));node=cursor.previousElementSibling}
        else {host.insertAdjacentHTML('beforeend',display(item,i));node=host.lastElementChild}
      }else{
        if(node!==cursor)host.insertBefore(node,cursor)
        else cursor=cursor.nextElementSibling
        if(small&&node.dataset.key!==String(i)){node.dataset.key=i;node.dataset.act='add:'+i}
        if(!small&&node.dataset.n!==String(i))node.dataset.n=i
        const star=node.firstElementChild?.dataset.icon==='star'
        if(!star&&favorites.has(item.id))node.insertAdjacentHTML('afterbegin',ico('star'))
        if(star&&!favorites.has(item.id))node.firstElementChild.remove()
      }
      rows.set(item,node)
    }
  }
  grids.set(host,rows)
  icons(host)
  previews(host,items,cat)
}

function detailData(item){
  if(item.kind==='materials'){
    const maps=Object.keys(item.maps||{})
    return {legend:['Šířka','Výška'],description:maps.length?'Fyzické měřítko textury v mm':'Jednobarevný dekor',
      heading:'Povrch',details:[...(maps.length?['Mapy PBR · '+maps.length]:[]),...(item.rough!=null?['Drsnost · '+item.rough]:[]),...(item.metal!=null?['Kovovost · '+item.metal]:[]),...(item.opacity<1?['Krytí · '+Math.round(item.opacity*100)+' %']:[])]}
  }
  const legend=['Šířka','Výška','Hloubka']
  if(item.kind==='models')return {legend,description:'Rozměry modelu v mm',heading:'Zdroj',details:[item.owner,item.authors,item.license].filter(Boolean)}
  const objects=custom(item)?members(item):[create(item.id)]
  const names=new Set()
  let count=0
  for(const o of objects){
    const list=pieces(o)
    count+=list.length
    if(item.objects)names.add(o.name)
    else for(const b of list)names.add(b.name.replace(/(\s+\d+)?( · .*)?$/,''))
  }
  return {legend,description:'Rozměry v mm'+(count?' · '+count+' dílců':''),
    heading:item.objects?'Obsah sestavy':'Konstrukce',details:[...names].slice(0,12)}
}

export function gallery(lib,insert){
  const dialog=$('catalogue')
  let tab='furn',cat=all,focus=0,items=[],categories=[],favorites=new Set(lib.data.favorites)
  const tabs={furn:'Nábytek',mat:'Materiály',models:'Modely'}
  dialog.innerHTML='<div class="catalogTop">'+ico('layout-grid')+'<h2>Katalog</h2><span class="count"></span><div class="tabs tplTabs">'+
    Object.entries(tabs).map(([k,v])=>'<button data-collection="'+k+'">'+v+'</button>').join('')+
    '</div><span class="spacer"></span><input type="search" placeholder="Hledat název, typ, šířku…" aria-label="Hledat v katalogu" autofocus><button class="dismiss" title="Zavřít · Esc">'+ico('x')+'</button></div>'+
    '<div class="catalogBody"><div class="categories scroll"></div><div class="tiles scroll"></div><div class="itemDetail scroll"></div></div><div class="tplNotice" role="status" hidden></div>'
  const get=sel=>dialog.querySelector(sel),search=get('input'),grid=get('.tiles'),info=get('.itemDetail')
  const notice=get('.tplNotice')
  let timer,shown,shownStar,managing=false
  const active=()=>dialog.open&&dialog.contains(grid)
  function notify(message){
    clearTimeout(timer)
    notice.hidden=false;notice.textContent=message
    timer=setTimeout(()=>notice.hidden=true,4800)
  }
  function report(e){
    if(active())notify(e.message||String(e))
    else problem(e)
  }
  async function manage(op,item){
    if(op==='favorite'){
      const next=new Set(favorites)
      if(!next.delete(item.id))next.add(item.id)
      await lib.store({...lib.data,favorites:[...next]})
      favorites=next
      if(active())draw(null,true)
    }else if(op==='export'){
      await lib.exportEntry(item)
    }else if(op==='remove'){
      if(!await lib.remove(item)||!active())return
      favorites.delete(item.id)
      draw();notify('Šablona byla odebrána z knihovny.')
    }else{
      const changed=op==='duplicate'?await lib.duplicate(item):await lib.edit(item,op==='variant')
      if(changed&&active()){
        cat=own;search.value=''
        draw(changed.id)
        notify('Uloženo · '+changed.name)
      }
    }
  }
  const detail=()=>{
    grid.querySelector('.picked')?.classList.remove('picked')
    grid.children[focus]?.classList.add('picked')
    const item=items[focus]
    if(shown===item&&shownStar===favorites.has(item?.id))return
    if(shown!==item)info.scrollTop=0
    shown=item
    shownStar=favorites.has(item?.id)
    if(!item){info.innerHTML='';return}
    const data=detailData(item)
    const vals=sizes(item),favorite=favorites.has(item.id)
    const action=(key,icon,label,cls='soft')=>'<button data-manage="'+key+'" class="'+cls+'">'+ico(icon)+label+'</button>'
    info.innerHTML='<div class="showcase">'+picture(item)+'</div><small>'+esc(category(item))+'</small><h2>'+esc(nameOf(item))+'</h2>'+
      (vals.every(Number.isFinite)?'<div class="sizes">'+data.legend.map((k,i)=>'<div>'+k+'<b>'+vals[i]+'</b></div>').join('')+'</div>':'')+
      '<p>'+data.description+'</p>'+
      '<button class="primary">'+ico(item.kind==='materials'?'paint-bucket':'plus')+(item.kind==='materials'?'Použít dekor':'Vložit do projektu')+'</button>'+
      action('favorite','star',favorite?'Odebrat z oblíbených':'Přidat k oblíbeným','favorite'+(favorite?' active':''))+
      (tab==='furn'?'<div class="tplManage">'+(custom(item)?action('edit','pencil','Upravit'):'')+action('variant','copy-plus','Varianta')+
        (custom(item)?action('duplicate','copy','Duplikovat')+action('export','share','Export JSON')+action('remove','trash-2','Odebrat','danger'):'')+'</div>':'')+
      (data.details.length?'<hr><b>'+data.heading+'</b><ul>'+data.details.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul>':'')
    icons(info)
    previews(info,[item],lib.cat)
    get('.primary').onclick=()=>{
      try{
        const entry=lib.instantiate(item)
        dialog.close()
        insert(entry)
      }catch(e){report(e)}
    }
    for(const button of info.querySelectorAll('[data-manage]')){
      button.onclick=async()=>{
        if(managing)return
        managing=true
        button.disabled=true
        try{await manage(button.dataset.manage,item)}
        catch(e){report(e)}
        finally{button.disabled=false;managing=false}
      }
    }
  }
  const draw=(selected,preserveScroll=false)=>{
    if(!preserveScroll&&grid.firstChild)grid.scrollTop=0
    const found=searchEntries(lib.entries(tab),search.value)
    const counts=facets(found,favorites)
    categories=[...counts.keys()]
    if(!counts.has(cat))cat=all
    items=filterEntries(found,cat,favorites)
    focus=selected?Math.max(0,items.findIndex(v=>v.id===selected)):Math.min(focus,Math.max(0,items.length-1))
    get('.count').textContent=String(items.length)
    for(const b of dialog.querySelectorAll('[data-collection]'))b.classList.toggle('active',b.dataset.collection===tab)
    get('.categories').innerHTML=categories.map((c,i)=>{
      const {name,count}=counts.get(c)
      return '<button data-c="'+i+'" title="'+esc(name)+'" class="'+(cat===c?'active':'')+'">'+
        (c===own?ico('bookmark'):c===sets?ico('boxes'):c===fav?ico('star'):'')+'<span class="clip">'+esc(name)+'</span><span class="spacer"></span><small>'+count+'</small></button>'
    }).join('')
    renderCards(grid,items,tab,false,favorites,lib.cat,'<p class="empty">Nenašli jsme žádné položky. Změňte kategorii nebo hledaný výraz.</p>')
    detail();icons(dialog)
    if(selected)grid.children[focus]?.scrollIntoView({block:'nearest'})
  }
  get('.dismiss').onclick=()=>dialog.close()
  get('.categories').onclick=e=>{
    const button=e.target.closest('button')
    if(button){cat=categories[Number(button.dataset.c)];focus=0;draw()}
  }
  get('.tplTabs').onclick=e=>{
    const b=e.target.closest('button')
    if(b){tab=b.dataset.collection;cat=all;search.value='';focus=0;draw();search.focus()}
  }
  search.oninput=()=>{cat=all;focus=0;draw()}
  // Tab changes DOM focus without generating a click. Keep Enter and the
  // detail panel pointed at the same item as keyboard focus.
  grid.onfocusin=grid.onclick=e=>{
    const b=e.target.closest('.tile')
    if(b){focus=Number(b.dataset.n);detail()}
  }
  grid.ondblclick=e=>{if(e.target.closest('.tile'))get('.primary')?.click()}
  dialog.onkeydown=e=>{
    if(!items.length||!(e.target===search||e.target.closest('.tile')))return
    if(e.key==='Enter'){e.preventDefault();get('.primary')?.click();return}
    if(e.target===search&&e.key!=='ArrowDown')return
    const columns=getComputedStyle(grid).gridTemplateColumns.split(' ').length
    if(e.key==='ArrowUp'&&focus<columns){e.preventDefault();search.focus();return}
    if(e.key==='Home'||e.key==='End'){
      e.preventDefault()
      grid.children[e.key==='Home'?0:items.length-1].focus()
      return
    }
    const delta={ArrowDown:columns,ArrowUp:-columns,ArrowLeft:-1,ArrowRight:1}[e.key]
    if(!delta)return
    e.preventDefault()
    focus=e.target===search?0:Math.min(items.length-1,Math.max(0,focus+delta))
    grid.children[focus].focus()
    detail()
  }
  dialog.onclose=()=>{
    if(dialog.open)return
    clearTimeout(timer);dialog.onkeydown=null;dialog.onclose=null
    dialog.replaceChildren()
    for(const host of [grid,info]){
      samples.get(host)?.disconnect()
      host.replaceChildren()
      watchPreviews(host,[],lib.cat)
    }
  }
  draw();dialog.showModal()
}
