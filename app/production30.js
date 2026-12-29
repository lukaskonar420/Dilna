import {consumables32} from './consumables32.js'
import {closedProduct,inspectStock,identifyOrder} from './review32.js'
import {attachIssues} from './solid32.js'
import {check} from './project.js'
import {pieces} from './furniture.js'
import {solveProduct} from './builder-model.js'
import {builderFeatures,productionFeatures} from './features31.js'
export {builderFeatures,productionFeatures}
import {cutList,plane} from './cutting30.js'
import {boxProfile} from './renderShape.js'
import {purchases,categoryOf,isRod} from './purchases31.js'

const faceX=f=>f==='x-'?'x+':f==='x+'?'x-':f
const size={x:'w',y:'d',z:'h'}
const label=i=>String(i+1).padStart(3,'0')
const pair=(w,pts)=>pts.map(([x,v])=>[w-x,v])
// Node-level mirroring is solved once by resolveFeatures/shapeOf. This
// additional reflection applies only to the project instance as a whole.
export function reflectPart(p,W){
  const r={...p,x:W-p.x-p.w,angle:-p.angle}
  if(p.hinge)r.hinge=[W-p.hinge[0],p.hinge[1],-p.hinge[2]]
  for(const key of ['profile','plan'])if(p[key])r[key]=pair(p.w,p[key]).reverse()
  if(p.trims)r.trims=Object.fromEntries(Object.entries(p.trims).map(([k,v])=>[faceX(k),v]))
  r.bands=p.bands.map(b=>({...b,edge:faceX(b.edge)}))
  r.operations=p.operations.map(op=>{
    const a={...op,face:faceX(op.face)}
    if(op.edge)a.edge=faceX(op.edge)
    if(a.face[0]!=='x'){
      if(op.points)a.points=pair(p.w,op.points).reverse()
      if(op.end){
        a.u=p.w-op.end[0];a.end=[p.w-op.u,op.end[1]]
      }else if(Number.isFinite(op.u))a.u=p.w-op.u-(op.kind==='drill'?0:op.width||0)
    }
    return a
  })
  if(p.faces)r.faces=Object.fromEntries(Object.entries(p.faces).map(([k,v])=>[k==='0'?'1':k==='1'?'0':k,v]))
  return r
}

export function productionParts(objects,materials){
  const parts=[],external=[],products=[]
  let total=0
  for(const [index,source] of objects.entries()){
    const o=closedProduct(source),solution=o.type==='builder'?solveProduct(o):null
    const list=pieces(o,{solution})
    const productId='V'+label(index)
    if(!list.length){external.push({productId,name:o.name,type:o.type});continue}
    const lookup=new Map(solution?.items.map(i=>[i.key,i]))
    const featureMap=solution&&builderFeatures(o,list,solution)
    products.push({id:productId,source:o.id,name:o.name,x:o.x,y:o.y,z:o.z,angle:o.angle,mirror:!!o.mirror,group:o.group})
    for(const [j,b] of list.entries()){
      const item=lookup.get(b.nodeId+'_'+b.instance)
      const features=featureMap?featureMap[b.key]:productionFeatures(o,b,item)
      if(!featureMap)attachIssues(b,features)
      const {x,y,z,w,d,h,hinge,plan,axis,radius,style,key}=b
      const t=features.thicknessAxis,[a,v]=plane(t)
      const node=item?.node,dir=node?.grain||style.grain
      const grain=dir==='free'?'':dir==='vertical'?v:a
      const mat=materials[b.mat]||{},code=String((node?.kind!=='drawer'||key.endsWith('_front')?node?.materialCode:'')||mat.code||b.mat)
      const id=productId+'-D'+label(j)
      const p={id,productId,product:o.name,name:b.name,group:node?.assembly||'',key,material:mat.name||code,code,decor:mat.decor||mat.name||code,
        quantity:1,grain,rotate:!grain&&node?.turn!=='no',faces:style.faces,
        x:x+(b.shift||0),y,z,w,d,h,axis,radius,angle:hinge?.[2]||0,hinge,plan,profile:b.profile&&!boxProfile(b)?b.profile:undefined,...features}
      total+=p.operations.length
      check(parts.length<12000&&total<=100000,'Zakázka překročila 12 000 dílců nebo 100 000 operací. Vyberte menší sestavu.')
      const placed=o.mirror?reflectPart(p,o.w):p
      inspectStock(b,placed,mat)
      parts.push(placed)
    }
  }
  return {parts,external,products}
}
function grouped(rows,signature,create,accumulate){
  const groups=new Map()
  for(const r of rows){
    const key=JSON.stringify(signature(r))
    if(!groups.has(key))groups.set(key,create(r))
    accumulate(groups.get(key),r)
  }
  return [...groups.values()]
}
const physical=p=>[p.productId,p.group,p.trims,p.code,p.material,p.decor,p.w,p.d,p.h,p.axis,p.radius,p.plan,p.profile,p.grain,p.rotate,p.faces,p.thicknessAxis,p.bands,p.core,p.rough,
  p.operations.map(({id,legacy,source,hole,jointId,mate,...op})=>op),p.hardware.map(({id,jointId,mate,...h})=>h)]
export function orderData(name,objects,materials,options={}){
  const result=productionParts(objects,materials)
  if(options.group)result.parts=result.parts.filter(p=>p.group===options.group||p.group.startsWith(options.group+'/'))
  const {parts}=result
  check(parts.length,'Vyberte výrobek s dílci. Samostatná importovaná tělesa exportujte nástroji CAD.')
  const bom=grouped(parts,physical,p=>({...p,quantity:0,ids:[]}),(r,p)=>{r.quantity++;r.ids.push(p.id)})
  const edges=grouped(parts.flatMap(p=>p.bands),b=>[b.code,b.type,b.material,b.decor,b.color,b.thickness,b.width],
    ({code,type,material,decor,color,thickness,width})=>({code,type,material,decor,color,thickness,width,quantity:0,length:0}),
    (r,b)=>{r.quantity++;r.length+=b.length})
  const hardware=grouped(parts.flatMap(p=>p.hardware),h=>[categoryOf(h),h.type,h.manufacturer||'',h.code,h.name,h.unit||'ks'],
    h=>({code:h.code,name:h.name,type:h.type,category:categoryOf(h),manufacturer:h.manufacturer||'',unit:h.unit||'ks',count:0}),
    (r,h)=>{r.count+=h.count})
  const materialsUsed=grouped(parts,p=>[p.code,p.material,p.decor,p.final[size[p.thicknessAxis]],isRod(p)],p=>({code:p.code,material:p.material,decor:p.decor,thickness:p.final[size[p.thicknessAxis]],quantity:0,area:0,length:0,rod:isRod(p)}),
    (r,p)=>{const [u,v]=plane(p.thicknessAxis);r.quantity++;if(isRod(p))r.length+=p[size[p.axis]];else r.area+=p.rough[size[u]]*p.rough[size[v]]/1e6})
  const order={schema:'dilna.production/1',name,units:'mm',...result,bom,hardware,edges,materials:materialsUsed,cutting:cutList(parts,options),
    profile:options.profile||{name:'Dílna',basis:'rough',delimiter:';',decimal:','},formats:options.formats||['json','csv','xlsx','pdf','dxf','step']}
  return identifyOrder({...order,purchases:purchases(order),consumables:consumables32(parts)},options)
}
