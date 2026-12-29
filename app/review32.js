import {plane} from './cutting30.js'
import {dims} from './machining30-model.js'
import {inspectFittings32} from './componentSpec32.js'
import {components31} from './components31.js'

const catalog=new Map(components31.filter(c=>c.kind==='board').map(c=>['mat_'+c.id,c]))
const num=n=>Number(n.toFixed(5)).toString().replace('.',',')
const stockById=new Map(components31.filter(c=>c.kind==='hardware'&&c.code).map(c=>[c.code,c]))

export function closedProduct(o){
  // The door pose and any explicitly marked display parameter affect only
  // the viewport. The 3.1 MOVENTO template predates display parameters.
  const movento=o.nodes?.some(n=>n.hardware?.some(h=>h.code==='760H5000S'))
  const params=o.params?.map(p=>p.previewOnly||movento&&p.id==='vysun'?
    {...p,value:p.closedValue??0}:p)
  return {...o,params,open:false,sections:o.sections?.map(s=>({...s,open:false,openDoors:[],openDrawers:[]}))}
}

export function inspectStock(b,p,material){
  const c=catalog.get(b.mat),required=c?.thickness??material.thickness
  const actual=p.final[dims[p.thicknessAxis]]
  const issue=(message,field,blocking=true)=>{
    ;(p.issues??=[]).push({message,field,blocking})
    if(blocking&&!p.warnings.includes(message))p.warnings.push(message)
  }
  if(Number.isFinite(required)&&Math.abs(actual-required)>1e-7)
    issue('Materiál '+p.code+' má '+num(required)+' mm, dílec má '+num(actual)+' mm. Změňte materiál nebo tloušťku.','mat')
  if(c?.code&&c.code!==p.code)issue('Objednací kód '+p.code+' nesouhlasí s vybraným materiálem '+c.code+'.','materialCode')
  if(material.stockWidth&&material.stockHeight)p.stock={width:material.stockWidth,height:material.stockHeight}
  if(!c?.code&&!material.code&&!b.axis&&!b.radius)issue('Potvrďte konkrétní desku a dekor. Kód '+p.code+' je označení návrhu.','mat',false)
  for(const band of p.bands){
    if(!band.code||band.code.endsWith('.'))issue('Páska '+band.edge.toUpperCase()+' · doplňte úplný kód a ověřte skladovou šířku.','bands',false)
  }
  inspectFittings32(p,issue)
  for(const h of p.hardware){
    if(!h.code||!stockById.has(h.code))issue(h.name+' · ověřte vlastní specifikaci a upevnění.','hardware',false)
    if(h.code==='T51.7601')issue('Spojky MOVENTO · šikmé vrtání podle přípravku T65.1000.02 se provádí samostatně.','hardware',false)
  }
  if(p.tilted)issue('Šikmý profil. Překontrolujte úkos a upnutí podle obrysu.','profile',false)
}

// Compact display identifier. Never use this alone for integrity. Compare
// complete serialized revisions both here and in the native writer.
function shortCode(text){
  let a=2166136261,b=0
  for(let i=0;i<text.length;i++){
    a=Math.imul(a^text.charCodeAt(i),16777619)
    b=Math.imul(b,31)+text.charCodeAt(i)|0
  }
  return (a>>>0).toString(36).toUpperCase()+'-'+(b>>>0).toString(36).toUpperCase()
}
export function identifyOrder(data,options){
  const issues=[],omitted=[],all=new Set(data.parts.map(p=>p.productId+'/'+p.key))
  const ids=new Map(data.products.map(p=>[p.id,p.source]))
  const placements=new Map()
  for(const sheet of data.cutting.sheets)for(const {id} of sheet.placements)placements.set(id,1+(placements.get(id)||0))
  const oriented=[]
  for(const p of data.parts){
    const [u,v]=plane(p.thicknessAxis)
    const faces=new Set(p.operations.map(o=>o.face))
    const opposite=['x','y','z'].some(a=>faces.has(a+'+')&&faces.has(a+'-'))
    const key=ids.get(p.productId)+'/'+p.key
    oriented.push({id:p.id,key,front:'y+',u,v,grain:p.grain,opposite})
    const add=issue=>issues.push({...issue,blocking:issue.blocking!==false,id:p.id,part:p.key,product:ids.get(p.productId),name:p.name})
    const seen=new Set()
    for(const issue of p.issues||[]){seen.add(issue.message);add(issue)}
    for(const message of p.warnings||[])if(!seen.has(message))add({message,field:'check',blocking:false})
    const basis=data.profile.workBasis||'finished'
    const turn=data.profile.alongGrain&&p.grain===v
    if(basis!=='finished'){
      const taped=new Set(p.bands.map(b=>b.edge))
      for(const op of p.operations)if(taped.has(op.face))add({message:'Páska na '+op.face.toUpperCase()+' by zakryla otvor nebo obrábění. Zvolte stav po olepení.',field:'workBasis',operation:op.id})
    }
    if((turn||basis!=='finished'&&(p.bands.length||Object.keys(p.trims||{}).length))&&(p.profile||p.plan||p.tilted||p.axis||p.radius))
      add({message:'U atypického dílce zvolte obrábění po olepení v původních osách.',field:turn?'alongGrain':'workBasis'})
    for(const op of p.operations)if(op.mate&&!all.has(p.productId+'/'+op.mate)&&!omitted.includes(key)){
      omitted.push(key)
      add({message:'Protikus '+op.mate+' je mimo výběr. Zahrňte i odpovídající dílec.',jointId:op.jointId,field:'mate'})
    }
    if(!placements.has(p.id)&&!p.axis)add({message:'Mimo nářez · '+(data.cutting.reasons[p.id]||'chybí umístění'),field:'stock',blocking:!data.cutting.reasons[p.id]?.startsWith('Samostatné')})
  }
  data.scope={label:options.scope||options.group||'Zakázka',partial:!!options.partial||!!options.group,omitted}
  data.issues=issues
  data.identity=oriented
  data.application='Dílna 3.2.0'
  data.jobId=options.jobId||'D-'+shortCode(data.products.map(x=>x.source).join('/'))
  // Index by physical key separately from the sequential, printable IDs.
  // Position in the room and camera do not change the local workshop plan.
  data.revision=shortCode(JSON.stringify([data.jobId,data.scope,data.parts,data.cutting,data.profile,data.formats,oriented]))
  data.snapshot=JSON.stringify(data)
  return data
}

export function unchangedOrder(data,current){
  if(data.snapshot!==current.snapshot||JSON.stringify({...data,snapshot:undefined})!==data.snapshot)
    throw Error('Zakázka se změnila. Obnovte přehled a znovu zkontrolujte revizi '+current.revision+'.')
}
export function productionGate(data){
  const defect=data.issues.find(i=>i.blocking)
  if(defect)throw Object.assign(Error(defect.id+' · '+defect.name+' · '+defect.message),{issue:defect})
  return data
}
