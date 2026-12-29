import {check,copy,uid} from './project.js'
import {faceLabels,fittingTypes,kinds30,tapeTypes,legacyBands,otherEdges,mirroredFace,targetMatches} from './machining30-model.js'

const plain=o=>!!o&&typeof o==='object'&&!Array.isArray(o)
const validText=s=>typeof s==='string'&&s.trim()&&s.length<=128
export function ownEntries(data){
  const entries=data?.workshop31??[]
  check(Array.isArray(entries)&&entries.length<=512,'Vlastní knihovna může mít nejvýše 512 výrobních předloh.')
  const ids=new Set()
  for(const entry of entries){
    check(plain(entry)&&validText(entry.name)&&validText(entry.id)&&!ids.has(entry.id)&&plain(entry.recipe)&&
      ['hardware','band','joint','operation'].includes(entry.kind),'Zkontrolujte název a druh vlastní výrobní předlohy.')
    ids.add(entry.id)
    const r=entry.recipe
    check(JSON.stringify(entry).length<=65536,'Výrobní předloha je příliš velká.')
    check(!['id','target','a','b','ai','bi','include','exclude','aSlot','bSlot','targetA','targetB'].some(k=>Object.hasOwn(r,k)),'Předloha nesmí obsahovat odkaz na konkrétní dílec.')
    if(entry.kind==='hardware'||entry.kind==='operation')check(Object.hasOwn(faceLabels,r.face),'V předloze chybí pracovní plocha.')
    if(entry.kind==='joint')check(['dowel','confirmat','cam','hinge','shelf','screw'].includes(r.type),'Neplatný typ spoje.')
    if(entry.kind==='operation')check(Object.hasOwn(kinds30,r.kind),'Neplatný druh operace.')
    if(entry.kind==='band')check(Object.hasOwn(tapeTypes,r.type),'Neplatný typ pásky.')
    if(entry.kind==='hardware')check(Object.hasOwn(fittingTypes,r.type)&&Array.isArray(r.holes)&&r.holes.length<=64&&r.holes.every(plain),'Nevhodný seznam vrtání.')
    if(entry.kind==='band')check(Array.isArray(entry.sides)&&entry.sides.length>0&&entry.sides.length<=4&&
      entry.sides.every(k=>Number.isInteger(k)&&k>=0&&k<4),'Neplatný výběr hran v pravidle.')
    if(entry.kind==='operation'&&r.points!=null)check(Array.isArray(r.points)&&r.points.length<=128&&r.points.every(p=>Array.isArray(p)&&p.length===2),'Neplatné body obrysu předlohy.')
  }
  return entries
}
export function mergeWorkshop(current,data){
  const list=ownEntries(current),ids=new Set(list.map(e=>e.id))
  const workshop31=[...list,...ownEntries(data).filter(e=>!ids.has(e.id)).map(copy)]
  ownEntries({workshop31})
  return workshop31
}
export function createRecipe(name,kind,draft,sides=[]){
  const {id,target,a,b,ai,bi,include,exclude,aSlot,bSlot,targetA,targetB,...recipe}=copy(draft)
  const entry={id:uid(),kind,name:name.trim(),recipe}
  if(kind==='band')entry.sides=[...new Set(sides)]
  ownEntries({workshop31:[entry]})
  return entry
}
// Indices refer to the displayed edges in the panel's own UV plane.
// For a mirrored node convert to the unreflected recipe exactly once.
export function patchEdges({node,b,axis,target='',draft,indices,legacy}){
  const edges=otherEdges(axis)
  check(indices.length&&indices.every(i=>edges[i]),'Vyberte alespoň jednu hranu.')
  const affected=new Set(indices.map(i=>mirroredFace(edges[i],node.flip)))
  const next=(node.bands??legacy??legacyBands(b)).filter(e=>!targetMatches(e,target)||!affected.has(e.edge))
  for(const edge of affected){
    if(draft.enabled===false&&(!draft.trim||Number(draft.trim)===0))continue
    next.push({...copy(draft),edge,target})
  }
  return next
}
export function componentCategory(type){
  return ['dowel','confirmat','cam','screw','insert','connector','bracket','biscuit'].includes(type)?'fastener':'hardware'
}
