// Purchase quantities are independent of the current view, search and BOM grouping.
// Only physical allocations carry a charge. A matching bore on a second part is not
// a second purchase. Commercial packs and supplier minima are intentionally excluded.
const dimensions={x:'w',y:'d',z:'h'}
const connectors=new Set(['dowel','confirmat','cam','screw','bolt','connector','insert','biscuit','cabineo','minifix','rastex'])
// The generator also uses 'axis' for short discs and oval table tops.
// Running metres only make sense for elongated circular stock.
export function isRod(p){
  if(!p.axis)return false
  const [a,b]=Object.keys(dimensions).filter(k=>k!==p.axis).map(k=>p[dimensions[k]])
  return Math.abs(a-b)<1e-8&&p[dimensions[p.axis]]>a
}
export const purchaseTypes={sheet:'Deska',rod:'Tyč',tape:'Páska',fastener:'Spojovací materiál',hardware:'Kování',unplaced:'Mimo nářez'}
export const categoryOf=h=>h.category==='fastener'||(h.category!=='hardware'&&connectors.has(h.type))?'fastener':'hardware'
export const materialKey=(p,thickness=p.thickness,rod=!!p.rod)=>JSON.stringify([p.code,p.material,p.decor,thickness,rod])
export const partMaterialKey=p=>materialKey(p,p.final[dimensions[p.thicknessAxis]],isRod(p))

export function purchases({parts,cutting}){
  const groups=new Map()
  function add(row,quantity,ids){
    const key=JSON.stringify(row)
    if(!groups.has(key))groups.set(key,{...row,quantity:0,ids:new Set()})
    const dest=groups.get(key)
    dest.quantity+=quantity
    for(const id of ids)dest.ids.add(id)
  }
  for(const s of cutting.sheets){
    add({kind:'sheet',code:s.code,name:s.material,decor:s.decor,width:s.width,height:s.height,
      thickness:s.thickness,unit:'ks'},1,s.placements.map(r=>r.id))
  }
  const skipped=new Set(cutting.skipped)
  for(const p of parts){
    const base={code:p.code,name:p.material,decor:p.decor,thickness:p.rough[dimensions[p.thicknessAxis]]}
    if(isRod(p))add({kind:'rod',...base,unit:'m'},p[dimensions[p.axis]]/1000,[p.id])
    else if(skipped.has(p.id)){
      const [u,v]=Object.keys(dimensions).filter(a=>a!==p.thicknessAxis)
      add({kind:'unplaced',...base,width:p.rough[dimensions[u]],height:p.rough[dimensions[v]],
        reason:cutting.reasons[p.id],unit:'ks'},1,[p.id])
    }
    for(const b of p.bands){
      add({kind:'tape',code:b.code,name:b.material,decor:b.decor,type:b.type,color:b.color,
        width:b.width,thickness:b.thickness,unit:'m'},b.length/1000,[p.id])
    }
    for(const h of p.hardware){
      add({kind:categoryOf(h),code:h.code,name:h.name,manufacturer:h.manufacturer||'',
        type:h.type,unit:h.unit||'ks'},h.count,[p.id])
    }
  }
  return [...groups.values()].map(({ids,quantity,...row})=>({
    ...row,quantity:row.unit==='m'?Number(quantity.toFixed(9)):quantity,ids:[...ids]
  }))
}
