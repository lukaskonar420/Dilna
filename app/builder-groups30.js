import {check,uid,copy} from './project.js'
import {jointFields} from './joints31.js'
import {dimensions,axes,sizeOf,cloneNode,solveProduct} from './builder-model.js'
import {visitFeatureExpressions} from './machining30-model.js'

export function assemblyPath(input){
  const segments=String(input||'').split('/').map(s=>s.trim()).filter(Boolean)
  check(segments.length<=8&&segments.every(s=>s.length<=42),'Použijte až osm úrovní sestavy po nejvýše 42 znacích.')
  return segments.join('/')
}
export function assemblyMembers(o,path){
  const prefix=assemblyPath(path)
  check(prefix,'Zadejte název sestavy. Podskupinu oddělte lomítkem.')
  return o.nodes.filter(n=>n.assembly===prefix||n.assembly?.startsWith(prefix+'/'))
}
export function gridPatch(node,counts,steps){
  check(counts.length===3&&counts.every(c=>Number.isInteger(c)&&c>0)&&counts.reduce((a,b)=>a*b,1)<=100,'Pole může mít 1 až 100 prvků.')
  const patch={count:counts.reduce((a,b)=>a*b,1)}
  let divisor=1
  axes.forEach((axis,j)=>{
    if(counts[j]>1){
      check(String(steps[j]).trim(),'Doplňte rozteč na ose '+axis.toUpperCase()+'.')
      const a=divisor===1?'i':'floor(i/'+divisor+')',end=divisor*counts[j]
      const order=end===patch.count?a:'('+a+'-'+counts[j]+'*floor(i/'+end+'))'
      patch[axis]='('+node[axis]+')+'+order+'*('+steps[j]+')'
    }
    divisor*=counts[j]
  })
  return patch
}
function expressions(n,visit){
  visit(n,[...dimensions,'count','face','extension','swing'])
  for(const p of n.points||[])visit(p,[0,1])
  for(const c of n.cuts||[])visit(c,['x','y','w','d','depth'])
  visitFeatureExpressions(n,visit)
}
export function references(n){
  const ids=new Set()
  expressions(n,(obj,keys)=>{
    for(const k of keys)for(const m of String(obj[k]).matchAll(/\b([A-Za-z][A-Za-z0-9_]*)\.[a-z]+/g))ids.add(m[1])
  })
  return Array.from(ids)
}
export function copyAssembly(o,path){
  const members=assemblyMembers(o,path)
  check(members.length&&o.nodes.length+members.length<=160,'Vyberte sestavu, která se vejde do 160 skupin dílců.')
  let suffix=2
  while(assemblyMembers(o,path+' '+suffix).length)suffix++
  const names=new Map(),added=[]
  for(const n of members){
    const c=cloneNode(o,n)
    c.assembly=assemblyPath(path+' '+suffix+n.assembly.slice(path.length))
    added.push(c);names.set(n.id,c.id)
  }
  const rewrite=(obj,keys)=>{
    for(const k of keys)if(typeof obj[k]==='string')
      obj[k]=obj[k].replace(/\b[A-Za-z][A-Za-z0-9_]*(?=\.[a-z]+)/g,id=>names.get(id)||id)
  }
  for(const n of added)expressions(n,rewrite)
  for(const j of (o.joints||[]).filter(j=>names.has(j.a)&&names.has(j.b))){
    const duplicate={...copy(j),id:uid(),a:names.get(j.a),b:names.get(j.b)}
    rewrite(duplicate,jointFields)
    o.joints.push(duplicate)
  }
  return added
}
// Equal clearances, with the two end panels fixed, independent of widths.
export function distribute(items,axis){
  const dim=sizeOf[axis],key='offset'+axis.toUpperCase()
  check(dim&&items.length>=3&&items.every(i=>i.n===1&&i.angle%360===0),'Vyberte sestavu aspoň tří jednotlivých dílců bez natočení.')
  const order=[...items].sort((a,b)=>a[axis]-b[axis])
  const first=order[0],last=order.at(-1),inner=order.slice(1,-1)
  const gap='('+last.id+'.'+axis+'-'+first.id+'.'+axis+'-'+order.slice(0,-1).map(i=>i.id+'.'+dim).join('-')+')/'+(items.length-1)
  for(const [j,item] of inner.entries()){
    const prev=order[j]
    item.node[axis]=prev.id+'.'+axis+'+'+prev.id+'.'+dim+'+'+gap
    item.node[key]=0
  }
}
export function moveAssembly(o,path,delta){
  check(delta.every(Number.isFinite),'Zkontrolujte posun sestavy.')
  const ids=new Set(assemblyMembers(o,path).map(n=>n.id))
  const original=solveProduct(o).items.filter(i=>ids.has(i.id))
  const target=new Map(original.map(i=>[i.key,axes.map((a,j)=>i[a]+delta[j])]))
  // Compensate for motion inherited via other moved members, even when
  // a formula uses a midpoint or a scaled reference rather than a fixed end.
  for(let pass=0;pass<=Math.min(original.length+1,64);pass++){
    const items=pass?solveProduct(o).items.filter(i=>ids.has(i.id)):original
    check(items.length===target.size,'Posun by změnil počet dílců sestavy.')
    const correction=new Map()
    for(const i of items){
      const goal=target.get(i.key)
      check(goal,'Posun změnil pořadí opakování.')
      if(i.i)continue
      axes.forEach((a,j)=>{
        const error=goal[j]-i[a]
        if(Math.abs(error)>1e-6)correction.set(i.id+'.'+a,[i.node,'offset'+a.toUpperCase(),error])
      })
    }
    if(!correction.size){
      check(items.every(i=>axes.every((a,j)=>Math.abs(i[a]-target.get(i.key)[j])<.001)),'Vazby neumožňují společný posun opakovaných dílců.')
      return
    }
    for(const [node,key,change] of correction.values())node[key]=(node[key]||0)+change
  }
  throw Error('Sestavu nelze posunout bez změny vazeb.')
}
