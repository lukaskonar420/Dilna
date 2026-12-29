import {components31} from './components31.js'
import {createRecipe,ownEntries} from './workshop31.js'
import {esc} from './machining30-preview.js'
import {reference32} from './componentSpec32.js'
import {general32,makeSearch32} from './general32.js'
import {ico,icons} from './ui.js'

const kinds={hardware:'Kování a spoje',joint:'Párové spoje',band:'Hrany',board:'Desky',operation:'Obrábění'}
const art={
  dowel:'M20 17L66 8Q78 8 81 20T76 38L30 49Q17 50 14 36T20 17ZM20 17Q31 15 35 29T30 49M29 20L70 12M35 26L77 17M37 33L78 23M37 40L78 30',
  screw:'M15 44L9 28L21 23L32 27L68 12L84 13L73 23L36 38L27 48ZM17 26L24 45M41 24L48 34M49 21L56 31M57 18L64 28M65 15L72 25',
  cam:'M15 23A32 15 0 1 1 79 23L79 36A32 15 0 0 1 15 36ZM15 23A32 15 0 0 0 79 23M36 23L58 23M47 16V30M42 40V48L52 48V40',
  hinge:'M8 21L17 14L41 14L47 20V38L41 45H17L8 38ZM15 29A12 12 0 1 1 39 29A12 12 0 1 1 15 29M38 24H58L66 20H84V39H66L58 34H38ZM65 20V10H77V20M65 39V48H77V39M69 14H73M69 44H73',
  handle:'M14 30L67 14L80 20L26 37ZM14 30V42L24 46L26 37M80 20V33L72 36V23M24 46L33 43V35',
  slide:'M7 25L75 8L86 13V27L20 45L7 39ZM7 25L20 31L86 13M20 31V45M27 37L74 24M34 31L39 30M64 22L69 21',
  band:'M14 17A24 10 0 1 0 62 17A24 10 0 1 0 14 17M25 17A13 5 0 1 0 51 17A13 5 0 1 0 25 17M14 17V36Q15 52 50 46L85 37V18L49 26M62 17V24',
  board:'M6 22L57 8L87 25L37 40ZM6 22V31L37 50L87 34V25M37 40V50M17 25L61 13M29 30L70 18M41 34L78 22',
  shelf:'M8 35L32 27L39 35L15 44Q8 45 8 35ZM31 26L39 19L50 20L54 35L43 42L35 41ZM39 19L43 33L54 35M50 20L79 12L84 18L54 28M54 28L84 18V24L54 35',
  plate:'M14 18L64 6L82 26L32 41ZM14 18V25L32 48L82 33V26M32 41V48M35 17L45 14L60 30L50 32ZM24 23L32 21M62 15L70 13M37 33L44 31',
  bolt:'M8 39L11 29L27 25L33 32L17 39ZM25 20L35 16L45 33L35 36ZM38 20L64 12L70 20L43 27M65 11L76 9L86 21L75 24ZM15 29L20 37M20 27L25 35',
  system32:'M10 24L70 7L83 23L22 44ZM22 44V49L83 29V23M20 28L25 27M31 25L36 24M42 22L47 21M53 19L58 18M64 16L69 15',
  bracket:'M21 7L36 15V37L72 25L85 33L34 50L17 41V11ZM21 7L65 3L77 10L36 15M77 10V28M25 19L30 21M45 40L52 38M63 34L70 32',
  lamella:'M8 32Q28 1 85 20Q64 54 8 32ZM8 32V38Q63 59 85 26V20M26 23L36 36M39 19L51 34M52 17L65 31M26 33L48 19M42 35L65 18',
  leg:'M20 10L52 4L73 11L42 18ZM20 10V15L42 23L73 16V11M30 19V41Q46 48 62 41V19M30 36Q46 42 62 36M28 42V47Q46 55 64 47V42',
  hanger:'M20 17L66 8L78 15V40L33 50L20 42ZM20 17L33 25L78 15M33 25V50M41 31L53 28V37L41 40ZM62 26L70 24M62 33L70 31',
  other:'M14 44L34 12H76L84 18L65 50H23ZM14 44H57L76 12M57 44L65 50M34 22H56M30 30H52M26 38H48'
}
export function symbol31(c){
  const key=c.kind==='board'||c.kind==='band'?c.kind:c.joint||c.type
  const glyph=key==='confirmat'?'screw':c.category==='Lamely'?'lamella':c.category==='Spojovací úhelníky'?'bracket':
    c.category==='Nožičky a sokly'?'leg':key
  const path=art[glyph]||art.other
  const paint=/^#[0-9a-f]{6}$/i.test(c.color)?c.color:'#e9ae69'
  return '<svg class="symbol31" aria-hidden="true" viewBox="0 0 94 58"><path d="'+esc(path)+'" stroke="'+paint+'" fill="'+paint+'" fill-opacity=".12" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.7"/></svg>'
}
const pairQuery=c=>{
  if(!c.general)return ''
  if(c.type==='shelf'&&c.size==='Ø5 mm')return 'podperka Ø5'
  if(c.type==='dowel'||c.type==='confirmat'||c.type==='screw'){
    const q=c.type+' '+c.size.replace('Ø','')
    return pairedSearch(q).length?q:''
  }
  return ''
}
const pairedSearch=makeSearch32(components31.filter(c=>c.joint))
const title=c=>[c.brand,c.code].filter(Boolean).join(' · ')
const summary=c=>c.general?'Nákup bez vrtání':c.own&&c.own.recipe.verification32?'Vlastní měření · mm':c.own?(c.kind==='joint'?'Vlastní montážní sada':'Vlastní předloha'):c.kind==='board'?'Deskový materiál':c.kind==='band'?'Olepovací páska':
  c.joint?'Párový spoj':c.holes?.length?'S vrtáním':'Do kusovníku'
function ownItem(entry){
  const r=entry.recipe
  return {id:entry.id,name:entry.name,kind:entry.kind,category:'Moje předlohy',brand:r.manufacturer||'',code:r.code||'',
    diameter:r.diameter,holes:r.holes,size:r.thickness?r.thickness+' × '+r.width+' mm':r.diameter?'Ø '+r.diameter+' mm':'',type:r.type,color:r.color,
    note:(r.verification32?'Podklad · '+r.verification32.reference+' / '+r.verification32.revision+'. ':'')+
      'Uložené hodnoty a vzorce se před vložením ověří v aktuální konstrukci.',own:entry}
}
const sessions=new WeakMap(),fallback={}
const remember=(lib,key)=>{
  const book=lib||fallback
  if(!sessions.has(book))sessions.set(book,new Map())
  const cache=sessions.get(book)
  if(!cache.has(key))cache.set(key,{})
  return cache.get(key)
}
const modes=[['','Vše'],['workshop','Běžné typy'],['pairs','Spoje'],['own','Vlastní'],['sets','Montážní sady'],['fav','★ Oblíbené'],['recent','Poslední']]
const button=(key,value,name)=>'<button data-'+key+'="'+esc(value)+'">'+esc(name)+'</button>'
const option=(value,name)=>'<option value="'+esc(value)+'">'+esc(name)+'</option>'
export function chooseComponent({kind='',library,browse=false,query='',onlyPairs=false}={}){
  const own=ownEntries(library?.data).map(ownItem)
  const pool=[...own,...general32,...components31]
  const available=pool.filter(c=>(!onlyPairs||c.joint||c.kind==='joint')&&(!kind||c.kind===kind||kind==='joint'&&c.joint))
  const categories=[...new Set(available.map(c=>c.category))].sort((a,b)=>a.localeCompare(b,'cs'))
  const groups=modes.filter(([k])=>k==='pairs'?kind==='hardware'||!kind:k==='sets'?kind==='joint'||!kind:k==='workshop'?available.some(c=>c.general):true)
  const state=remember(library,kind+':'+onlyPairs)
  const profile=remember(library,'profile')
  profile.recent??=[]
  const saved=library?.data?.workshopStars32
  const fav=new Set(Array.isArray(saved)?saved:profile.fav||[])
  const search=makeSearch32(available),removed=new Set()
  return new Promise(resolve=>{
    const dlg=document.createElement('dialog')
    dlg.id='catalogue31'
    dlg.setAttribute('aria-label','Výrobní knihovna')
    const get=s=>dlg.querySelector(s)
    let category=query?'':state.category||'',mode=query?'':state.mode||'',list=!!state.list
    let active,rows=[],answer=null
    if(!categories.includes(category))category=''
    dlg.innerHTML='<div class="c31title">'+ico('boxes')+'<b>Výrobní knihovna</b><span>'+esc(kinds[kind]||'Všechny komponenty')+
      '</span><button data-close title="Zavřít">'+ico('x')+'</button></div>'+
      '<div class="c31find">'+ico('search')+'<input type="search" autocomplete="off" placeholder="Název, rozměr (8 × 30), Ø5, kód…" aria-label="Hledat součást" autofocus><select aria-label="Výrobce">'+option('','Všichni výrobci')+
      [...new Set(available.map(c=>c.brand).filter(Boolean))].sort().map(v=>option(v,v)).join('')+'</select>'+
      '<select data-category aria-label="Kategorie">'+option('','Všechny kategorie')+categories.map(v=>option(v,v)).join('')+'</select>'+
      '<div class="segment">'+button('view','grid','Karty')+button('view','list','Seznam')+'</div></div>'+
      '<div class="c31filters">'+groups.map(([k,v])=>button('mode',k,v)).join('')+'<button data-clear title="Zrušit všechny filtry">Vymazat filtry</button></div>'+
      '<div class="c31body"><div class="c31categories scroll">'+button('cat','','Všechny kategorie')+
      categories.map(c=>button('cat',c,c)).join('')+
      '</div><div class="c31cards scroll" role="listbox" aria-label="Nalezené součásti"></div><div class="c31details scroll"></div></div>'+
      '<div class="c31footer"><output></output><span></span><button data-close class="soft">Zavřít</button>'+
      (browse?'':'<button data-apply class="primary">Použít</button>')+'</div>'
    document.body.append(dlg);icons(dlg)
    const input=get('input'),brand=get('select'),cat=get('[data-category]'),grid=get('.c31cards'),panel=get('.c31details')
    const select=(index,reveal=false)=>{
      active=rows[index]
      const c=active,source=reference32(c)
      const old=grid.querySelector('[aria-selected=true]')
      if(old){old.setAttribute('aria-selected','false');old.tabIndex=-1}
      const row=grid.children[index]
      if(row&&c){
        row.setAttribute('aria-selected','true');row.tabIndex=0
        if(reveal){row.scrollIntoView({block:'nearest'});if(grid.contains(document.activeElement))row.focus({preventScroll:true})}
      }
      const accept=get('[data-apply]')
      if(accept){
        accept.disabled=!c
        accept.textContent=c?.general?'Přidat bez vrtání':kind==='hardware'&&c?.joint?'Nastavit spoj':kind==='board'?'Převzít materiál':'Použít'
      }
      panel.scrollTop=0
      panel.innerHTML=!c?'Zkuste zkrátit dotaz nebo změnit filtr.':
        '<button class="soft" data-fav aria-pressed="'+fav.has(c.id)+'">'+(fav.has(c.id)?'★ V oblíbených':'☆ Do oblíbených')+'</button>'+
        symbol31(c)+'<span class="c31meta">'+esc(summary(c))+'</span><h2>'+esc(c.name)+'</h2>'+
        [c.brand&&['Výrobce',c.brand],c.code&&['Kód',c.code],c.size&&['Rozměr',c.size],c.unit&&['Jednotka',c.unit],
          c.holes?.length?['Vrtací řádky',c.holes.length]:null].filter(Boolean).map(([k,v])=>'<div><small>'+k+'</small><b>'+esc(v)+'</b></div>').join('')+
        (pairQuery(c)?'<button data-pair32 class="soft">Ukázat spoje s vrtáním</button>':'')+
        '<p>'+esc(c.note||'')+'</p>'+
        (source?.basis==='catalogue'?'<p>Katalogové rozměry · mm'+(source.revision?' · '+esc(source.revision):'')+'. Dílenské volby před výrobou ověřte.</p>':'')+
        (c.kind==='board'?'<p>Výběr nastaví dekor a kód. Tloušťku nosné desky ověřte v konstrukci.</p>':'')+
        (c.kind==='hardware'&&!c.joint&&!c.holes?.length&&!c.own&&!c.general?'<p>Položka bez automatického vrtání. Rozměry doplňte podle montážního výkresu.</p>':'')+
        (c.joint&&kind==='hardware'?'<button data-single class="soft">Jen na tento dílec</button>':'')+
        (c.source?'<details><summary>Technický podklad</summary><p>'+esc(c.source)+'</p>'+(c.drawing?'<p>'+esc(c.drawing)+'</p>':'')+'</details>':'')+
        (c.own?'<button data-remove class="danger">Odebrat z knihovny</button>':'')
    }
    const match=c=>mode==='workshop'?c.general:mode==='pairs'?c.joint:mode==='sets'?c.own&&c.kind==='joint':
      mode==='own'?c.own:mode==='fav'?fav.has(c.id):mode==='recent'?profile.recent.includes(c.id):true
    function refresh(restore=false){
      rows=search(input.value).filter(c=>!removed.has(c.id)&&(!category||c.category===category)&&(!brand.value||brand.value===c.brand)&&match(c))
      if(mode==='recent')rows.sort((a,b)=>profile.recent.indexOf(a.id)-profile.recent.indexOf(b.id))
      cat.value=category
      for(const [key,value] of [['cat',category],['mode',mode],['view',list?'list':'grid']]){
        for(const b of dlg.querySelectorAll('[data-'+key+']')){
          const on=b.dataset[key]===value
          b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))
        }
      }
      grid.classList.toggle('list32',list)
      grid.innerHTML=rows.map((c,i)=>'<button role="option" tabindex="-1" aria-selected="false" data-choose="'+i+'">'+symbol31(c)+
        '<small>'+(fav.has(c.id)?'★ ':'')+esc(c.general?'Nákup bez vrtání':title(c)||c.category)+'</small><b>'+esc(c.general?c.name.slice(0,-c.size.length-3):c.name)+'</b><span>'+esc(c.size||summary(c))+'</span></button>').join('')||
        '<p>Žádné položky. Zkontrolujte rozměr nebo zrušte filtry.</p>'
      get('output').textContent='Položky · '+rows.length+' / '+available.length
      select(Math.max(0,rows.findIndex(c=>c.id===restore?.id)))
      grid.scrollTop=restore?.top||0
    }
    function finish(single=false){
      if(!active||browse)return
      answer=single?{...active,joint:null}:active
      profile.recent=[active.id,...profile.recent.filter(id=>id!==active.id)].slice(0,32)
      dlg.close()
    }
    // A closed <dialog> has no layout. Capture scroll offsets while visible.
    let top=0,side=0,detail=0
    const capture=()=>{if(dlg.open){top=grid.scrollTop;side=get('.c31categories').scrollTop;detail=panel.scrollTop}}
    grid.onscroll=get('.c31categories').onscroll=panel.onscroll=capture
    dlg.oncancel=capture
    dlg.onclose=()=>{
      Object.assign(state,{id:active?.id,category,mode,list,query:input.value,brand:brand.value,top,side,detail})
      dlg.remove();resolve(answer)
    }
    dlg.onclick=async e=>{
      const btn=e.target.closest('button')
      if(!btn)return
      capture()
      if(btn.hasAttribute('data-close'))return dlg.close()
      if(btn.hasAttribute('data-apply'))return finish()
      if(btn.hasAttribute('data-pair32')){
        input.value=pairQuery(active);brand.value=category='';mode='pairs';refresh();input.select();return
      }
      if(btn.hasAttribute('data-single'))return finish(true)
      if(btn.hasAttribute('data-fav')){
        btn.disabled=true
        const id=active.id,had=fav.has(id)
        if(had)fav.delete(id);else fav.add(id)
        try{
          if(library?.store)await library.store({...library.data,workshopStars32:[...fav]})
          profile.fav=[...fav]
          refresh({id:active?.id,top})
        }catch(error){
          if(had)fav.add(id);else fav.delete(id)
          get('output').textContent=error.message;btn.disabled=false
        }
        return
      }
      if(btn.hasAttribute('data-remove')){
        if(!btn.dataset.ask){btn.dataset.ask='1';btn.textContent='Potvrdit odebrání';return}
        const old=active
        btn.disabled=true
        try{
          await library.store({...library.data,workshop31:ownEntries(library.data).filter(r=>r.id!==old.id),workshopStars32:[...fav].filter(id=>id!==old.id)})
          removed.add(old.id);available.splice(available.indexOf(old),1);refresh()
        }catch(error){get('output').textContent=error.message;btn.disabled=false}
        return
      }
      if(btn.hasAttribute('data-clear')){input.value=brand.value=category=mode='';refresh();input.focus()}
      if(btn.dataset.mode!==undefined){mode=btn.dataset.mode;refresh()}
      if(btn.dataset.cat!==undefined){category=btn.dataset.cat;refresh()}
      if(btn.dataset.view){list=btn.dataset.view==='list';refresh({id:active?.id});get('[aria-selected=true]')?.scrollIntoView({block:'nearest'})}
      if(btn.dataset.choose!==undefined)select(+btn.dataset.choose)
    }
    grid.ondblclick=e=>{if(e.target.closest('[data-choose]')){capture();finish()}}
    dlg.onkeydown=e=>{
      e.stopPropagation()
      if(e.target!==input&&!grid.contains(e.target))return
      if(e.key==='Enter'){e.preventDefault();capture();finish()}
      if(!rows.length)return
      const columns=list?1:getComputedStyle(grid).gridTemplateColumns.split(' ').length
      const step={ArrowDown:columns,ArrowUp:-columns,...(e.target===input?{}:{ArrowRight:1,ArrowLeft:-1,Home:-rows.length,End:rows.length})}[e.key]
      if(step){e.preventDefault();select(Math.max(0,Math.min(rows.length-1,rows.indexOf(active)+step)),true)}
    }
    input.oninput=brand.onchange=()=>refresh()
    cat.onchange=()=>{category=cat.value;refresh()}
    input.value=query||state.query||''
    if(!query&&state.brand)brand.value=state.brand
    dlg.showModal()
    refresh(!query&&state)
    if(!query){
      get('.c31categories').scrollTop=state.side||0
      panel.scrollTop=state.detail||0
    }
    capture()
    input.focus();input.select()
  })
}

export function saveRecipe(library,kind,draft,sides,name){
  if(!library)return Promise.reject(Error('Otevřete předlohu z hlavní knihovny.'))
  return new Promise(resolve=>{
    const dlg=document.createElement('dialog')
    dlg.className='save31'
    dlg.innerHTML='<h2>Moje předlohy</h2><form><label>Název předlohy<input maxlength="120" required autocomplete="off"></label>'+
      '<p>Předloha bude dostupná i v dalších projektech. Vzorce používají parametry cílového výrobku.</p><output></output>'+
      '<div class="actions"><button type="button">Zrušit</button><button type="submit" class="primary">Uložit do knihovny</button></div></form>'
    document.body.append(dlg)
    const input=dlg.querySelector('input'),submit=dlg.querySelector('[type=submit]')
    input.value=String(name||'').slice(0,120)
    let saved=false
    dlg.onclose=()=>{dlg.remove();resolve(saved)}
    dlg.querySelector('button').onclick=()=>dlg.close()
    dlg.onsubmit=async e=>{
      e.preventDefault()
      if(submit.disabled)return
      try{
        const entry=createRecipe(input.value,kind,draft,sides)
        const records=[...ownEntries(library.data),entry]
        ownEntries({workshop31:records})
        submit.disabled=true
        await library.store({...library.data,workshop31:records})
        saved=true;dlg.close()
      }catch(error){submit.disabled=false;dlg.querySelector('output').textContent=error.message}
    }
    dlg.showModal();input.select()
  })
}
