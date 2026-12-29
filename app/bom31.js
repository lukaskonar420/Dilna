import {faceLabels,fittingTypes,kinds30,tapeTypes,dims} from './machining30-model.js'
import {plane} from './cutting30.js'
import {materialKey,partMaterialKey,purchaseTypes} from './purchases31.js'

const numberFormat=new Intl.NumberFormat('cs-CZ',{maximumFractionDigits:4,useGrouping:false})
const collator=new Intl.Collator('cs',{numeric:true,sensitivity:'base'})
export const quantity=x=>numberFormat.format(x)
export const dimensions=(p,basis='final')=>[...plane(p.thicknessAxis),p.thicknessAxis].map(a=>p[basis][dims[a]])
export const display=v=>Array.isArray(v)?v.map(quantity).join(' × '):typeof v==='number'?quantity(v):String(v??'')
export const fittingType=h=>fittingTypes[h.type]||({screw:'Vruty a šrouby',bolt:'Šrouby',insert:'Pouzdra',connector:'Spojky',biscuit:'Lamely'}[h.type])||h.type||'Vlastní'
export function costItemDescription(item){
  if(item.kind==='tape')return (tapeTypes[item.type]||item.type)+' · '+display([item.thickness,item.width])+' mm'
  if(item.width)return display([item.width,item.height,item.thickness])+' mm'
  return item.kind==='rod'?'Ø '+quantity(item.thickness)+' mm':fittingType(item)
}
export function dimensionOfCut(op){
  if(op.kind==='drill')return 'Ø '+quantity(op.diameter)
  if(op.kind==='round')return 'R '+quantity(op.radius)
  if(op.kind==='chamfer')return display(op.width)+' · '+quantity(op.angle)+'°'
  if(op.points)return (op.side==='outer'?'Vnější · ':op.side==='inner'?'Vnitřní · ':'')+op.points.length+' bodů'
  return display([op.width,op.height])
}
const normalize=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/,/g,'.').replace(/\s*×\s*/g,'x')
function normalizedRow(row,cache){
  // Identical operation names, dimensions and stock labels occur thousands of
  // times. Normalize each common token once while indexing the current query.
  const part=value=>{
    if(value==null)return ''
    if(Array.isArray(value))return value.map(part).join('x')
    if(typeof value==='number')return Number.isInteger(value)?String(value):quantity(value).replace(',','.')
    if(cache.has(value))return cache.get(value)
    const text=normalize(String(value))
    if(cache.size<8192)cache.set(value,text)
    return text
  }
  return row.values.map(part).join(' ')+' '+row.ids.join(' ').toLowerCase()+' '+(row.extra||[]).map(part).join(' ')
}
export function preferredPart(index,ids,query){
  if(ids.length===1||!query)return ids[0]
  const terms=normalize(query).split(/\s+/).filter(Boolean)
  const direct=ids.find(id=>terms.includes(id.toLowerCase()))
  if(direct)return direct
  return ids.find(id=>{
    const p=index.byId.get(id)
    return terms.some(w=>normalize(p.name).includes(w)||id.toLowerCase().includes(w))
  })||ids[0]
}
const compare=(a,b)=>Array.isArray(a)&&Array.isArray(b)?a.reduce((r,n,i)=>r||n-b[i],0):
      typeof a==='number'&&typeof b==='number'?a-b:collator.compare(a??'',b??'')
export const tabNames={parts:'Dílce',materials:'Materiály',edges:'Hrany',fasteners:'Spojovací materiál',hardware:'Kování',ops:'Obrábění',map:'Nářez',shop:'Nákup'}

// The joined indexes are built once per order. A table's text index is created
// lazily on the first search. Drawing, paging and sorting never re-solve geometry.
export function indexOrder(data){
  const byId=new Map(),byMaterial=new Map(),byKey=new Map(),placement=new Map()
  for(const p of data.parts){
    byId.set(p.id,p)
    byKey.set(p.productId+'/'+p.key,p)
    const key=partMaterialKey(p)
    if(!byMaterial.has(key))byMaterial.set(key,[])
    byMaterial.get(key).push(p.id)
  }
  data.cutting.sheets.forEach((s,i)=>s.placements.forEach(ref=>placement.set(ref.id,i)))
  const products=new Map(data.products.map(p=>[p.id,p]))
  return {byId,byMaterial,byKey,products,placement,data}
}
export function tableRows(index,tab,{grouped=true,sheet=0}={}){
  const {data,byId,byMaterial}=index
  const rows=[]
  let headings,filter,notice=''
  function row(values,ids,facet,extra={}){rows.push({values,ids,facet,...extra})}
  if(tab==='parts'){
    filter='Všechny materiály'
    headings=['ID','Dílec','Ks','Materiál','Hotový · mm','Jádro · mm','Hrubý · mm','Obrábění / ks','Hran / ks','Vlákna','Kód','Výrobek','Sestava']
    for(const p of grouped?data.bom:data.parts){
      const ids=p.ids||[p.id]
      const rest=ids.slice(1).map(id=>byId.get(id).name)
      const name=p.name+(rest.some(v=>v!==p.name)?' + '+new Set(rest.filter(v=>v!==p.name)).size:'')
      row([p.id,name,p.quantity,p.material,dimensions(p),dimensions(p,'core'),dimensions(p,'rough'),p.operations.length,
        p.bands.length,p.grain.toUpperCase()||'volně',p.code,p.product,p.group],ids,p.material,
        {extra:[...rest,p.decor,p.productId],warn:p.warnings?.length>0})
    }
  }else if(tab==='materials'){
    filter='Všechny tloušťky'
    headings=['Kód','Materiál','Dekor','Druh','Tloušťka · mm','Dílců','Spotřeba','Jednotka']
    for(const m of data.materials)row([m.code,m.material,m.decor,m.rod?'Tyč':'Polotovar',m.thickness,m.quantity,
      m.rod?m.length/1000:m.area,m.rod?'m':'m²'],byMaterial.get(materialKey(m)),quantity(m.thickness)+' mm')
    notice='Hrubá spotřeba dílců. Počet celých desek podle nářezu najdete v Nákupu.'
  }else if(tab==='edges'){
    filter='Všechny typy'
    headings=['Kód','Typ','Páska','Dekor','T × š · mm','Hran','Délka · m']
    for(const item of data.purchases)if(item.kind==='tape'){
      const type=tapeTypes[item.type]||item.type
      const count=item.ids.reduce((n,id)=>n+byId.get(id).bands.filter(b=>b.code===item.code&&b.material===item.name&&
        b.decor===item.decor&&b.color===item.color&&b.width===item.width&&b.thickness===item.thickness&&b.type===item.type).length,0)
      row([item.code,type,item.name,item.decor,[item.thickness,item.width],count,item.quantity],item.ids,type,{color:item.color})
    }
    notice='Délky pásek zahrnují přídavky na koncích.'
  }else if(tab==='hardware'||tab==='fasteners'){
    filter='Všechny typy'
    headings=['Kód','Název','Množství','Jednotka','Výrobce','Druh','Dílců']
    for(const h of data.purchases)if(h.kind===(tab==='fasteners'?'fastener':'hardware')){
      const type=fittingType(h)
      row([h.code,h.name,h.quantity,h.unit,h.manufacturer,type,h.ids.length],h.ids,type)
    }
    notice='U spoje započítáváme komponentu jednou u nosného dílce. Druhý dílec najdete v detailu.'
  }else if(tab==='ops'){
    filter='Všechny operace'
    headings=['ID','Dílec','Č.','Operace','Plocha','Rozměr · mm','Hloubka · mm','U · mm','V · mm','Výrobek']
    for(const p of data.parts)for(const [opIndex,op] of p.operations.entries()){
      const type=kinds30[op.kind]
      row([p.id,p.name,opIndex+1,type,faceLabels[op.face],dimensionOfCut(op),op.depth,op.u,op.v,p.product],
          [p.id],type,{opIndex,extra:[op.id,op.through?'skrz průchozí':'',op.jointId]})
    }
  }else if(tab==='shop'){
    filter='Všechny kategorie'
    headings=['Kód','Položka','Množství','Jednotka','Kategorie','Specifikace','Výrobce / dekor','Poznámka']
    for(const item of data.purchases){
      const type=purchaseTypes[item.kind]
      row([item.code,item.name,item.quantity,item.unit,type,costItemDescription(item),item.manufacturer||item.decor,item.reason],
          item.ids,type,{color:item.color,warn:item.kind==='unplaced'})
    }
    notice='Počet desek vychází z nářezu. Množství nezahrnuje balení ani zásobu. Položky mimo plán ověřte zvlášť.'
  }else if(tab==='map'){
    filter='Všechny dílce'
    headings=['ID','Dílec','X','Y','U','V','Otočení']
    for(const m of data.cutting.sheets[sheet]?.placements||[]){
      const p=byId.get(m.id)
      row([m.id,p.name,m.x,m.y,m.w,m.h,m.rotated?'90°':'0°'],[m.id],p.product)
    }
    notice='Dekor směřuje doprava. ↻ označuje otočení o 90°. Plán používá hrubé rozměry a obálky atypických dílců.'
  }else throw Error('Neznámá karta výroby.')
  const filters=[...new Set(rows.map(r=>r.facet))].filter(Boolean).sort(collator.compare)
  return {headings,rows,filter,filters,notice}
}
export function selectRows(rows,{query='',facet='',sort=-1,reverse=false}={}){
  const words=normalize(query).split(/\s+/).filter(Boolean),cache=new Map()
  const list=rows.filter(r=>{
    if(facet&&r.facet!==facet)return false
    if(!words.length)return true
    r.text??=normalizedRow(r,cache)
    return words.every(w=>r.text.includes(w))
  })
  if(sort>=0)list.sort((a,b)=>(reverse?-1:1)*compare(a.values[sort],b.values[sort]))
  return list
}
