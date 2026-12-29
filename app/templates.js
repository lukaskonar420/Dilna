import {mergeWorkshop} from './workshop31.js'
// Portable templates contain a single 1.0-compatible item or a complete object graph.
// Transient editor state and references to other rooms never cross this boundary.
import {uid,copy,check,round} from './project.js'
import {bounds,outline,highest,snap,resolve} from './geometry.js'
import {templates,create,pieces,fitCounter} from './furniture.js'
import {hierarchy,organize,trail,assign} from './groups.js'
import {searchSpace} from './assembly.js'
import {builderFeatures} from './production30.js'
import {solveProduct} from './builder-model.js'
import {scalar} from './builder-parameters.js'

const record=x=>!!x&&typeof x==='object'&&!Array.isArray(x)
const label=x=>typeof x==='string'&&x.trim().length>0
const validKey=id=>label(id)&&!Object.hasOwn(Object.prototype,id)&&id!=='prototype'
const own=(dict,k)=>dict&&Object.hasOwn(dict,k)?dict[k]:undefined
const kitIds=new Set(templates.map(t=>t.id))
export const members=t=>t.objects||(t.item?[t.item]:[])
export const custom=t=>!!(t.item||t.objects)
export function envelope(objects){
  check(objects.length>0,'Vyberte alespoň jeden objekt.')
  const base=bounds(objects.flatMap(outline))
  const z=Math.min(...objects.map(o=>o.z))
  return {...base,z,h:Math.max(...objects.map(o=>o.z+highest(o)))-z}
}
export const dimensions=t=>t.objects?envelope(t.objects):t.item||t

// IDs of construction nodes are local to a product, only project IDs change.
export function cloneSelection(p,list){
  const ids=new Map(list.map(o=>[o.id,uid()]))
  check(ids.size===list.length,'Výběr obsahuje duplicitní identifikátor objektu.')
  const groups=new Map(),groupNames={}
  const remapGroup=key=>{
    if(!groups.has(key)){
      const id=uid()
      groups.set(key,id)
      if(own(p.groupNames,key))groupNames[id]=p.groupNames[key]
    }
    return groups.get(key)
  }
  const objects=list.map(src=>{
    const o=copy(src)
    o.id=ids.get(src.id)
    delete o.wall
    assign(o,list.length>1?trail(src).map(remapGroup):[])
    if(o.link&&ids.has(o.link.id))o.link.id=ids.get(o.link.id)
    else {delete o.link;delete o.followWidth}
    if(o.support?.ids?.length&&o.support.ids.every(id=>ids.has(id)))o.support.ids=o.support.ids.map(id=>ids.get(id))
    else delete o.support
    for(const cut of o.holes||[]){
      if(o.support&&ids.has(cut.source))cut.source=ids.get(cut.source)
      else delete cut.source
    }
    return o
  })
  return {objects,groupNames}
}

// Enumerate references instead of copying a project's entire material and asset store.
// Only named fields are remapped so an object name or a formula can never change.
function references(objects,material,asset){
  const mapField=(o,k,visit)=>{
    if(!o?.[k])return
    const mapped=visit(o[k])
    if(o[k]!==mapped)o[k]=mapped
  }
  for(const o of objects){
    mapField(o,'asset',asset)
    mapField(o.spec,'stepAsset',asset)
    for(const k of ['mat','front','cloth','override'])mapField(o,k,material)
    for(const section of o.sections||[]){
      mapField(section,'mat',material)
      mapField(section,'front',material)
    }
    for(const node of o.nodes||[]){mapField(node,'mat',material);mapField(node,'boxMat',material)}
    for(const style of Object.values(o.parts||{})){
      mapField(style,'mat',material)
      for(const k of Object.keys(style?.faces||{}))mapField(style.faces,k,material)
    }
  }
}

function collect(dict,out,also){
  return id=>{
    const data=own(dict,id)??own(also,id)
    if(data&&!own(out,id)){
      check(validKey(id),'Neplatný identifikátor přílohy.')
      out[id]=copy(data)
    }
    return id
  }
}

export function makeTemplate(p,list,{name,category,id=uid()},materials={}){
  check(label(name)&&label(category),'Vyplňte jméno i kategorii.')
  check(list.length>0,'Vyberte nábytek nebo sestavu.')
  const {objects,groupNames}=cloneSelection(p,list)
  const entry={id,name:name.trim(),category:category.trim(),materials:{},assets:{}}
  const {l,t}=envelope(objects)
  for(const o of objects){
    o.x-=l;o.y-=t
    delete o.libraryId
  }
  if(objects.every(o=>o.hidden))for(const o of objects)delete o.hidden
  references(objects,collect(p.materials,entry.materials,materials),collect(p.assets,entry.assets))
  if(objects.length===1){
    entry.item=objects[0]
    entry.item.name=entry.name
  }else{
    entry.objects=objects
    entry.groupNames=groupNames
    // A coherent assembly should be movable by one click, with all subgroups intact.
    const root=objects[0].group
    if(!root||!objects.every(o=>o.group===root)){
      const group=organize(entry,objects.map(o=>o.id))
      groupNames[group]=entry.name
    }else if(!groupNames[root])groupNames[root]=entry.name
  }
  return entry
}

export function retitle(entry,name,category,variant=false){
  check(label(name)&&label(category),'Vyplňte jméno i kategorii.')
  // A rename-only variant must not share nested parameters, cuts or groups
  // with its source. Live form previews postpone this copy until submission.
  if(variant)entry=copy(entry)
  const updated={...entry,name:name.trim(),category:category.trim()}
  if(variant)updated.id=uid()
  if(entry.item)updated.item={...entry.item,name:updated.name}
  if(entry.objects){
    const root=entry.objects[0].group
    if(root&&entry.groupNames?.[root]===entry.name)updated.groupNames={...entry.groupNames,[root]:updated.name}
  }
  return updated
}

// Keep the room-specific slope until insertion. All internal dependencies,
// including products attached to a linked counter, resolve in graph order.
function refit(objects){
  const attached=objects.filter(o=>o.fitRoof)
  for(const o of attached)delete o.fitRoof
  resolve({objects,room:{points:[]}},fitCounter)
  for(const o of attached)o.fitRoof=true
}

export function nextTemplateName(entries,name,category,suffix='varianta'){
  const names=new Set(entries.filter(t=>t.category===category).map(t=>t.name))
  const base=name+' · '+suffix
  let next=base
  for(let i=2;names.has(next);i++)next=base+' '+i
  return next
}

export function editableSize(o,key){
  return !o.mesh&&o.type!=='model'&&!o.link?.fit?.[key]&&
    !(key==='w'&&(o.support||o.followWidth&&o.link?.mode!=='dock'))&&!(key==='h'&&o.fitRoof)
}

// Return a draft with an edited product while preserving all project-local
// references in the template. The selected materials may be library-only.
export function replaceConstruction(source,index,object,materials={}){
  const list=members(source)
  check(list[index]?.type==='builder'&&object.type==='builder'&&object.id===list[index].id,'Vyberte původní konstrukci.')
  const objects=list.map(copy)
  objects[index]=copy(object)
  refit(objects)
  for(const entry of objects)pieces(entry)
  const updated={...source,materials:{}}
  references(objects,collect(source.materials,updated.materials,materials),id=>id)
  if(source.item){
    updated.name=object.name.trim()
    updated.item=objects[0]
  }else updated.objects=objects
  delete updated.thumbnail
  return updated
}

const settings=new Set(['t','gap','back','plinth','doors','shelves','drawers'])
export function updateDefaults(source,{name,category,values},variant=false,report=null){
  const updated=retitle(source,name,category,variant)
  if(!values&&!report)return updated
  // Geometry buffers of STEP models are immutable and may dwarf the form data.
  const objects=variant?members(updated):members(updated).map(o=>{
    if(!o.mesh)return copy(o)
    const {mesh,...data}=o
    return {...copy(data),mesh}
  })
  let changed=false
  for(const [i,fields] of Object.entries(values||{})){
    const o=objects[i]
    check(/^\d+$/.test(i)&&o,'Neznámý výrobek v šabloně.')
    for(const [key,value] of Object.entries(fields)){
      if(key==='params'){
        for(const [index,v] of Object.entries(value)){
          const p=o.params?.[index]
          check(/^\d+$/.test(index)&&p,'Neznámý parametr výrobku.')
          if(String(v)===String(p.value))continue
          check(typeof v==='number'||typeof v==='string','Očekává se číslo nebo vzorec.')
          p.value=scalar(v)
          changed=true
        }
      }else{
        check(settings.has(key)||(['w','h','d'].includes(key)&&editableSize(o,key)),'Rozměr je řízený vazbou.')
        check(Number.isFinite(value),'Vyplňte číselné rozměry.')
        if(value!==round(o[key])){o[key]=value;changed=true}
      }
    }
  }
  if(changed){
    refit(objects)
    if(updated.item)updated.item=objects[0]
    else updated.objects=objects
    delete updated.thumbnail
  }
  if(changed||report){
    for(const o of objects){
      try{
        const solution=o.type==='builder'?solveProduct(o):null
        const list=pieces(o,{solution}),count=list.length
        if(solution&&(o.joints!=null||o.nodes.some(n=>n.operations||n.hardware||n.bands)))builderFeatures(o,list,solution)
        check(count||o.mesh||o.type==='model','Prázdný výrobek.')
        report?.push({count,params:solution?.params})
      }catch(error){throw Error(o.name+' · '+error.message)}
    }
  }
  return updated
}

// Never replace an unrelated material in the destination just because the supplier
// reused an ID. A remap also applies to every individual face and embedded STEP.
function importRefs(source,destination,cat,out,material){
  const remapped=new Map()
  return id=>{
    if(remapped.has(id))return remapped.get(id)
    const value=own(source,id)
    if(!value)return id
    check(validKey(id),'Neplatný identifikátor přílohy.')
    const old=own(destination,id)||own(cat,id)
    const conflict=old&&old!==value&&JSON.stringify(old)!==JSON.stringify(value)
    const next=conflict?uid():id
    remapped.set(id,next)
    if(!old||conflict){
      out[next]=copy(value)
      if(material)out[next].id=next
    }
    return next
  }
}

export function instantiateTemplate(entry,p,cat={}){
  if(!custom(entry))return {o:create(entry.id)}
  const {objects,groupNames}=cloneSelection(entry,members(entry))
  const assets={},materials={}
  references(objects,importRefs(entry.materials,p.materials,cat,materials,true),
    importRefs(entry.assets,p.assets,cat,assets,false))
  for(const o of objects)o.libraryId=entry.id
  if(objects.length===1)return {o:objects[0],assets,materials}
  return {name:entry.name,objects,groupNames,materials,assets}
}

export function placeAssembly(p,item,where,snapOn){
  const {objects,groupNames,assets,materials}=item
  const b=envelope(objects)
  const room=bounds(p.room.points)
  const [x,y]=where||[room.cx,room.cy]
  const proxy={w:b.w,d:b.d,h:b.h,z:b.z,x:Math.round(x-b.w/2),y:Math.round(y-b.d/2),angle:0}
  if(snapOn)snap(p,proxy,65,true)
  const found=!!where||searchSpace(p,proxy)
  for(const o of objects){
    o.x+=proxy.x-b.l;o.y+=proxy.y-b.t
  }
  Object.assign(p.assets,assets)
  Object.assign(p.materials,materials)
  Object.assign(p.groupNames??={},groupNames)
  p.objects.push(...objects)
  return found
}

function checkResources(data,material){
  check(record(data),'Neplatný obsah knihovny.')
  for(const [id,v] of Object.entries(data)){
    check(validKey(id)&&record(v),'Chybná položka v přílohách knihovny.')
    if(material){
      check(v.id===id&&v.kind==='materials'&&label(v.name),'Neplatná definice materiálu.')
      if(v.maps)for(const url of Object.values(v.maps)){
        check(typeof url==='string'&&/^data:image\/[\w.+-]+;base64,[A-Za-z0-9+/=]+$/i.test(url),'Textury uložte přímo do knihovny jako obrázky.')
      }
    }else check(typeof v.data==='string'&&v.data.startsWith('data:'),'Neplatná vložená data modelu.')
  }
}

function validateEntry(t,cat){
  check(record(t)&&validKey(t.id)&&!kitIds.has(t.id)&&label(t.name)&&label(t.category),'Neplatná šablona.')
  check((record(t.item)&&t.objects==null)||(Array.isArray(t.objects)&&t.objects.length>1&&t.item==null),'V šabloně chybí výrobek nebo sestava.')
  checkResources(t.materials||{},true)
  checkResources(t.assets||{},false)
  const list=members(t)
  const byId=new Map(list.map(o=>[o?.id,o]))
  check(byId.size===list.length,'Duplicitní objekt v šabloně.')
  for(const o of list){
    check(record(o)&&validKey(o.id)&&label(o.name)&&record(o.parts),'Poškozené údaje nábytku.')
    check(pieces(o).length>0||['model','step','cad'].includes(o.type),'Neznámý typ objektu.')
    if(o.type==='model')check(own(t.assets,o.asset)||own(cat,o.asset)?.kind==='models','Vlastní model není uložen v šabloně.')
    if(['step','cad'].includes(o.type)){
      check(o.mesh?.data?.length&&o.mesh.data.length%48===0&&o.mesh.dimensions?.length===3&&
        o.mesh.dimensions.every(n=>Number.isFinite(n)&&n>0),'Chybí geometrie tělesa.')
      if(o.type==='cad')check(Array.isArray(o.spec?.ops),'Chybí historie operací tělesa.')
      const source=o.spec?.stepAsset||o.asset
      if(source)check(own(t.assets,source),'V šabloně chybí zdrojový soubor STEP.')
    }
    if(o.support)check(o.support.ids?.length&&o.support.ids.every(id=>byId.has(id)),'Chybí podpory pracovní desky.')
  }
  hierarchy(list)
  // Checking the combined graph catches cycles involving a counter and a cabinet.
  if(list.some(o=>o.link||o.support))refit(list.map(o=>({...copy(o),wall:null})))
}

export function mergeLibrary(current,data,cat={}){
  check(record(data)&&Array.isArray(data.templates)&&record(data.materials),'Očekává se knihovna Dílna.')
  checkResources(data.materials,true)
  const ids=new Set(current.templates.map(t=>t.id))
  const next={...current,templates:[...current.templates],materials:{...current.materials},schemes:[...(current.schemes||[])]}
  for(const t of data.templates){
    if(ids.has(t?.id))continue
    validateEntry(t,cat)
    ids.add(t.id)
    // Older exports can put a referenced custom texture only at library level.
    // Include that texture in the template so a subsequent single-item export
    // remains portable even when this library already has the same material ID.
    const materials={...t.materials}
    references(members(t),collect(data.materials,materials),id=>id)
    next.templates.push(Object.keys(materials).length?{...t,materials}:t)
  }
  for(const [id,value] of Object.entries(data.materials)){
    check(!own(cat,id),'Vlastní dekor má shodný kód s vestavěným materiálem.')
    next.materials[id]??=value
  }
  for(const s of Array.isArray(data.schemes)?data.schemes:[]){
    check(label(s?.name)&&label(s.mat),'Neplatná kombinace dekorů.')
    checkResources(s.materials||{},true)
    if(!next.schemes.some(v=>v.name===s.name))next.schemes.push(s)
  }
  if(data.workshop31)next.workshop31=mergeWorkshop(current,data)
  if(Array.isArray(data.favorites)){
    next.favorites=[...new Set([...(next.favorites||[]),...data.favorites.filter(id=>ids.has(id)||kitIds.has(id)||own(cat,id)||own(next.materials,id))])]
  }
  return next
}
