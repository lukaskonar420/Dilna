import {$,icons,small,row,block,note,section} from './ui.js'
import {inspectorHTML,patchPose} from './dom.js'
import {roomPanel,furniture} from './inspector.js'
import {area} from './geometry.js'
import {round} from './project.js'
import {esc} from './drawing.js'
import * as CAD from './sketch.js'

function emptyPanel(p){
  return block('<h2>'+esc(p.title)+'</h2>'+note(p.objects.length+' objektů · '+round(area(p.room.points)/1e6)+' m²')+row(small('room','wallpaper','Upravit místnost')))+
    section('Návrh','mouse-pointer-2',note('Vyberte objekt ve scéně nebo přetáhněte nábytek z knihovny. Ctrl přidá další objekt. Alt vybere dílec.')+row(small('import','folder-input','Importovat model'))+row(small('newCad','pen-tool','Vytvořit CAD těleso')))+
    section('Příklady','folder-open',row(small('sample:0','chef-hat','Kuchyně L'))+row(small('sample:1','door-open','Skříň pod šikminou'))+row(small('sample:2','pen-tool','Deska s otvorem')))
}

// The inspector stays synchronous. Selection, keyboard actions and a pending
// native change event must all see the same object and its current controls.
const panels=new WeakMap()
export function renderPanel({p,selection,part,face,roomEdit,cad,pen,lib,reset}){
  const host=$('inspector')
  const key=(cad?'cad':roomEdit?'room':selection.join(','))+(part||'')
  const same=host.dataset.key===key&&!reset
  const o=selection.length?p.objects.find(o=>o.id===selection[0]):undefined
  let state=panels.get(host)
  if(!state){
    panels.set(host,state={})
    host.addEventListener('change',()=>{state.edited=true},true)
    host.addEventListener('scroll',()=>{state.scrolled=host.scrollTop!==0},{passive:true})
  }
  const single=!cad&&!roomEdit&&selection.length===1&&!part&&o&&!o.link
  if(same&&single&&!state.edited&&state.room===p.room&&state.catalog===lib.data.materials&&
    state.materials===p.materials&&patchPose(host,state.object,o)){
    state.object=o
    return
  }
  const opened=new Map()
  if(same)for(const e of host.querySelectorAll('details'))opened.set(e.firstElementChild.textContent,e.open)
  const path=same&&document.activeElement?.dataset.field
  if(!same){
    // Reset the OLD contents if necessary. Reading scrollTop and then writing it
    // after replacing the tree forces layout inside pointerdown.
    if(state.scrolled){host.scrollTop=0;state.scrolled=false}
    host.dataset.key=key
  }
  const title=cad?'Pokročilý CAD':roomEdit?'Editor místnosti':selection.length>1?'Sestava':'Vlastnosti'
  if($('propertyTitle').textContent!==title)$('propertyTitle').textContent=title
  const markup=cad?CAD.inspector(cad.s,cad.result,pen):roomEdit?roomPanel(p,lib.materials):o?furniture(p,selection,part,lib.materials,part?face:null):emptyPanel(p)
  inspectorHTML(host,markup,same)
  for(const field of host.querySelectorAll('[data-field^="readonly."]'))field.disabled=true
  if(selection.length===1&&o?.link?.mode==='dock')for(const key of Object.keys(o.link.fit||{})){
    const field=host.querySelector('[data-field="o.'+key+'"]')
    if(field){field.disabled=true;field.title='Tento rozměr přebírá vazba na jiný výrobek.'}
  }
  if(same)for(const e of host.querySelectorAll('details')){
    const k=e.firstElementChild.textContent
    if(opened.has(k)&&e.open!==opened.get(k))e.open=opened.get(k)
  }
  icons(host)
  if(path&&document.activeElement?.dataset.field!==path)host.querySelector('[data-field="'+CSS.escape(path)+'"]')?.focus({preventScroll:true})
  Object.assign(state,{object:single?o:null,room:p.room,materials:p.materials,catalog:lib.data.materials,edited:false})
}
