import {fieldError} from './form31.js'
import {dim32} from './hinge32.js'
export const layouts32={centre:'Rovnoměrně',start:'Od začátku',end:'Od konce',fixed:'Pevná rozteč',system32:'Systém 32',custom:'Jednotlivé vzdálenosti'}
export function stations(span,{start,end,count,layout='centre',spacing,distances,fromEnd=false},minimum){
  if(!Object.hasOwn(layouts32,layout))throw fieldError('layout','Vyberte způsob rozmístění.')
  if(layout!=='custom'){
    if(start>span)throw fieldError('start','Počáteční odstup přesahuje délku '+dim32(span)+' mm.')
    if(end+start>span+1e-6)throw fieldError('end','Součet odstupů přesahuje délku '+dim32(span)+' mm.')
  }
  let points
  if(layout==='custom'){
    const parts=Array.isArray(distances)?distances:String(distances||'').trim().split(/\s*;\s*|\s+/)
    if(parts.length!==count||parts.some(x=>!String(x).trim()))throw fieldError('distances','Zadejte '+count+' vzdáleností oddělených středníkem.')
    points=parts.map(s=>Number(String(s).replace(',','.')))
  }else{
    const step=layout==='system32'?32:layout==='fixed'?spacing:(span-start-end)/(count-1)
    const single=layout==='end'?span-end:layout==='start'||layout==='system32'||layout==='fixed'?start:(start+span-end)/2
    points=Array.from({length:count},(_,i)=>count===1?single:layout==='end'?span-end-i*step:start+i*step)
    if(layout==='end')points.reverse()
    if((layout==='fixed'||layout==='system32')&&points.at(-1)>span-end+1e-6)
      throw fieldError(layout==='fixed'?'spacing':'count','Řada přesahuje vybraný styk. Zmenšete počet nebo odstup.')
  }
  const key=layout==='custom'?'distances':layout==='fixed'?'spacing':'count'
  for(const [i,p] of points.entries()){
    if(!Number.isFinite(p)||p<0||p>span)throw fieldError(key,'Bod '+(i+1)+' leží mimo styk délky '+dim32(span)+' mm.')
    if(i>0&&p-points[i-1]<minimum-1e-6)throw fieldError(key,'Seřaďte body s roztečí alespoň '+dim32(minimum)+' mm nebo snižte počet spojů.')
  }
  return fromEnd?points.map(p=>span-p).reverse():points
}
// A flattened wardrobe grid changes its stride when another shelf is added.
// Save bay + shelf independently instead of quietly addressing a neighbour.
export function slot32(o,solution,id,i){
  const n=solution.params?.patra
  return i>=0&&o.pattern==='wardrobe'&&/^Patra\d*$/.test(id)&&n>0?{bay:Math.floor(i/n),shelf:i%n}:i
}
export function index32(solution,target){
  if(Number.isInteger(target))return target
  const n=solution.params?.patra
  if(!Number.isInteger(n)||!Number.isInteger(target?.bay)||target.bay<0||!Number.isInteger(target.shelf)||target.shelf<0||target.shelf>=n)return -2
  return target.bay*n+target.shelf
}
export function identify32(o,solution,j,k,i){
  j[k+'i']=i
  const slot=slot32(o,solution,j[k],i)
  if(typeof slot==='object')j[k+'Slot']=slot
  else delete j[k+'Slot']
}
export function describe32(o,solution,p){
  const slot=slot32(o,solution,p.id,p.i)
  return typeof slot==='object'?'Pole '+(slot.bay+2)+' · '+p.node.name+' '+(slot.shelf+1):p.node.name+(p.n>1?' '+(p.i+1):'')
}
export function selectedPairs32(j,o,solution){
  const result={}
  for(const key of ['include','exclude']){
    if(j[key]==null)continue
    if(!Array.isArray(j[key])||j[key].length>4096)throw fieldError('b','Neplatný seznam výjimek.')
    const selected=new Set()
    for(const entry of j[key]){
      if(!Array.isArray(entry)||entry.length!==2)throw fieldError('b','Neplatná dvojice ve výjimce.')
      const [ai,bi]=entry.map(target=>index32(solution,target))
      if(key==='include'&&(ai<0||bi<0))throw fieldError('b','Vybraná police již neexistuje. Upravte výběr styků.')
      selected.add(ai+':'+bi)
    }
    result[key]=selected
  }
  return result
}

// A fixed index that disappeared must not spring back into service when another
// physical shelf later takes its number. Only the editable copy is marked.
export function missingTarget32(j,solution){
  for(const [k,n] of [['a',0],['b',1]]){
    const id=j[k],count=solution.items.find(i=>i.id===id)?.n??0
    const invalid=t=>{
      const i=index32(solution,t)
      return i< -1||i>=count
    }
    const target=j[k+'Slot']??j[k+'i']??-1
    if(invalid(target)||Array.isArray(j.include)&&j.include.some(entry=>invalid(entry?.[n])))return k+'i'
  }
}
export function flagMissing32(o,solution){
  for(const j of o.joints||[]){
    const missing=missingTarget32(j,solution)
    if(missing)j.pending32=missing
  }
}
