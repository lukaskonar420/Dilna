import {uid,check} from './project.js'
export const trail=o=>o.group?[o.group,...(o.inner||[])]:[]
export function assign(o,path){
  delete o.group;delete o.inner
  if(path.length)o.group=path[0]
  if(path.length>1)o.inner=path.slice(1)
}
export function organize(p,ids){
  const selected=new Set(ids)
  check(selected.size>=2,'Vyberte alespoň dva objekty.')
  const root=uid()
  const complete=new Set(p.objects.map(o=>o.group).filter(Boolean))
  for(const o of p.objects)if(!selected.has(o.id))complete.delete(o.group)
  const list=p.objects.filter(o=>selected.has(o.id))
  check(list.length===selected.size,'Vybrané objekty již nejsou v projektu.')
  check(!(complete.size===1&&list.every(o=>complete.has(o.group))),'Tento výběr už tvoří jednu skupinu.')
  for(const o of list){
    const path=complete.has(o.group)?trail(o):[]
    check(path.length<16,'Před přidáním další úrovně některou skupinu rozdělte.')
    assign(o,[root,...path])
  }
  return root
}
export function separate(p,ids){
  const selected=new Set(ids)
  const partial=new Set(p.objects.filter(o=>!selected.has(o.id)).map(o=>o.group))
  for(const o of p.objects)if(o.group&&selected.has(o.id))assign(o,partial.has(o.group)?[]:trail(o).slice(1))
}
export function duplicateGroups(p,original,copies){
  const groups=new Map()
  for(const [j,o] of original.entries()){
    if(!o.group)continue
    assign(copies[j],trail(o).map(id=>{
      if(!groups.has(id))groups.set(id,uid())
      const next=groups.get(id)
      if(p.groupNames?.[id])p.groupNames[next]=p.groupNames[id]
      return next
    }))
  }
}
export function hierarchy(objects){
  const tree=new Map()
  const ids=new Set(objects.map(o=>o.id)),parents=new Map()
  for(const o of objects){
    let target=tree
    check(o.inner==null||Array.isArray(o.inner),'Chybná hierarchie skupin.')
    const path=trail(o)
    check(path.length<=16&&path.every(id=>typeof id==='string'&&id.length>0)&&new Set(path).size===path.length,'Chybná hierarchie skupin.')
    for(const id of path){
      check(!ids.has(id),'Kolize názvu skupiny a objektu.')
      check(!parents.has(id)||parents.get(id)===target,'Skupina nemůže být ve dvou větvích stromu.')
      parents.set(id,target)
      if(!target.has(id))target.set(id,{id,children:new Map(),ids:[]})
      const node=target.get(id)
      check(node.children,'Kolize názvu skupiny a objektu.')
      node.ids.push(o.id);target=node.children
    }
    target.set(o.id,{id:o.id,o})
  }
  return tree
}
