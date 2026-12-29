import {fieldError,readField,locate} from './form31.js'
import {check, eps, rad, rectangle} from './project.js'
import {area, bounds, edges, inside, simple, withinRoom} from './geometry.js'
import {evaluate} from './builder-expr.js'

export const faceLabels={'x-':'Levá X−','x+':'Pravá X+','y-':'Zadní Y−','y+':'Přední Y+','z-':'Dolní Z−','z+':'Horní Z+'}
export const kinds30={drill:'Vrtání',slot:'Drážka',pocket:'Kapsa',cutout:'Výřez',contour:'Frézování obrysu',chamfer:'Sražení hrany',round:'Zaoblení hrany'}
export const fittingTypes={hinge:'Pant',dowel:'Kolík',confirmat:'Konfirmát',cam:'Excentrická spojka',screw:'Vrut',plate:'Montážní podložka',bolt:'Čep spojky',shelf:'Policová podpěra',handle:'Úchytka',slide:'Pojezd zásuvky',hanger:'Závěs',system32:'Systém 32',custom:'Vlastní kování'}
export const tapeTypes={ABS:'ABS',PVC:'PVC',veneer:'Dýha',custom:'Vlastní'}
export const dims={x:'w',y:'d',z:'h'}
const axisList=['x','y','z']
const planeAxes={x:['y','z'],y:['x','z'],z:['x','y']}
const faceIndex=['x+','x-','z+','z-','y+','y-']
const drawerParts=['front','b','s0','s1','f0','f1']
const maxOperations=1024
const inBounds=(x,max)=>x>=-1e-8&&x<=max+1e-8
const dimension=(b,axis)=>b[dims[axis]]
export const otherEdges=axis=>Object.keys(faceLabels).filter(key=>key[0]!==axis)
export const mirroredFace=(face,flip)=>flip&&face==='x-'?'x+':flip&&face==='x+'?'x-':face

// For *both* opposing faces U and V follow increasing local part axes.
// The viewing direction must never silently reverse a coordinate.
export function faceFrame(b,face){
  check(typeof face==='string'&&Object.hasOwn(faceLabels,face),'Vyberte jednu ze šesti ploch dílce.')
  const t=face[0],[u,v]=planeAxes[t]
  return {u,v,t,width:dimension(b,u),height:dimension(b,v),depth:dimension(b,t)}
}
export function pointOnFace(b,face,u,v,depth=0){
  const t=face[1]==='-'?depth:dimension(b,face[0])-depth
  if(face[0]==='x')return [t,u,v]
  if(face[0]==='y')return [u,t,v]
  return [u,v,t]
}
export function edgeLine(frame,edge){
  check(otherEdges(frame.t).includes(edge),'Vybraná hrana nesousedí s pracovní plochou.')
  const high=edge[1]==='+'
  if(edge[0]===frame.u){
    const u=high?frame.width:0
    return [[u,0],[u,frame.height]]
  }
  const v=high?frame.height:0
  return [[0,v],[frame.width,v]]
}
export function targetFor(node,b){
  if(node.kind!=='drawer')return ''
  const target=b.key.split('_').at(-1)
  check(drawerParts.includes(target),'Vyberte dílec zásuvky.')
  return node.flip&&target==='s0'?'s1':node.flip&&target==='s1'?'s0':target
}
export const targetMatches=(entry,target)=>(entry.target??(target?'front':''))===target

// w,d,h are the dimensions of the actual board, even for a generated drawer
// bottom. All other symbols, including i,n and Part.w, use builder semantics.
export function pieceCalc(item,b){
  return expression=>{
    const value=evaluate(expression,key=>{
      if(key==='w'||key==='d'||key==='h')return b[key]
      check(item?.calc,'Nelze vyhodnotit proměnnou „'+key+'“.')
      return item.calc(key)
    })
    check(Number.isFinite(value)&&Math.abs(value)<=100000,'Číslo je mimo rozsah ±100 000.')
    return value
  }
}
export function visitFeatureExpressions(node,visit){
  const operation=op=>{
    visit(op,['u','v','width','height','diameter','depth','radius','angle','countU','countV','stepU','stepV'],node.id)
    for(const point of op.points||[])visit(point,[0,1],node.id)
  }
  for(const op of node.operations||[])operation(op)
  for(const band of node.bands||[])visit(band,['thickness','width','trim','allowance'],node.id)
  for(const list of [node.hardware,node.drillTemplates]){
    for(const h of list||[]){
      visit(h,['count','u','v'],node.id)
      for(const row of h.holes||[])operation(row)
    }
  }
}
function label(value,fallback=''){
  if(value==null)return fallback
  check(typeof value==='string'&&value.length<=128,'Text může mít nejvýše 128 znaků.')
  return value.trim()
}
function positive(v,field){
  if(!(v>eps))throw fieldError(({'Tloušťka pásky':'thickness',Průměr:'diameter',Hloubka:'depth',Poloměr:'radius','Rozměr U':'width','Rozměr V':'height'})[field],field+' musí být kladná hodnota.')
  return v
}
function integer(x,max,field){
  if(!Number.isInteger(x)||x<1||x>max)throw fieldError(field.endsWith('U')?'countU':field.endsWith('V')?'countV':'count',field+' musí být celé číslo od 1 do '+max+'.')
  return x
}
function checkList(list,max,title){
  check(Array.isArray(list)&&list.length<=max,title+' · použijte nejvýše '+max+' položek.')
}
function getId(entry,fallback){
  const id=entry.id??fallback
  check(typeof id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(id),'Neplatné označení operace.')
  return id
}
function validateTarget(entry,drawer){
  check(entry&&typeof entry==='object'&&!Array.isArray(entry),'Chybí záznam obrábění.')
  if(entry.target!=null)check(drawer?drawerParts.includes(entry.target):entry.target==='','Neplatné přiřazení k dílci zásuvky.')
}
function createPanel(b,node,target){
  const final={w:b.w,d:b.d,h:b.h}
  check(Object.values(final).every(n=>Number.isFinite(n)&&n>eps),'Zkontrolujte rozměry dílce.')
  const forced=b.plan?'z':b.profile?'y':null
  const specified=node.kind==='drawer'?node.thicknessAxes?.[target]:node.thicknessAxis
  const thicknessAxis=forced||specified||axisList.reduce((a,t)=>dimension(b,t)<dimension(b,a)?t:a)
  check(axisList.includes(thicknessAxis),'Neplatná osa tloušťky dílce.')
  const shape=b.plan||b.profile
  const frame=faceFrame(b,thicknessAxis+'+')
  const irregular=shape&&Math.abs(Math.abs(area(shape))-frame.width*frame.height)>1e-7
  return {final,core:{...final},rough:{...final},thicknessAxis,irregular:!!irregular}
}
export function legacyBands(b){
  const result=[]
  if(!b.style?.band)return result
  for(const [index,edge] of faceIndex.entries()){
    const thickness=b.style?.band?.[index]
    if(thickness)result.push({edge,thickness,width:Math.min(b.w,b.d,b.h),type:'custom',material:b.mat||'Původní páska',color:'#c6996c'})
  }
  return result
}
function banding(b,node,target,panel,calc){
  const {core,rough,thicknessAxis:t,irregular}=panel
  const bands=[],trims={},seen=new Set()
  const raw=node.bands??legacyBands(b)
  checkList(raw,node.kind==='drawer'?24:4,'Hranění')
  // Old projects sometimes contain dormant band styles on rods or profiles.
  if(!node.bands&&(irregular||b.axis||b.radius))return {bands,trims}
  for(const entry of raw){
    validateTarget(entry,node.kind==='drawer')
    if(!targetMatches(entry,target))continue
    check(!b.axis&&!b.radius&&!irregular,'Hranění vyžaduje obdélníkovou desku.')
    const edge=mirroredFace(entry.edge,node.flip)
    if(!node.bands&&!otherEdges(t).includes(edge))continue
    check(otherEdges(t).includes(edge),'Hrana neodpovídá ose tloušťky desky. Ověřte orientaci hranění.')
    check(!seen.has(edge),'Stejná hrana je zadaná dvakrát.')
    seen.add(edge)
    const key=dims[edge[0]],trim=readField(entry,'trim',calc,0)
    if(trim<0)throw fieldError('trim','Přídavek na formátování nesmí být záporný.')
    if(trim)trims[edge]=trim
    rough[key]+=trim
    check(entry.enabled==null||typeof entry.enabled==='boolean','Zvolte, zda se má hrana olepit.')
    if(entry.enabled===false)continue
    const type=entry.type??'ABS',color=entry.color??'#c6996c'
    const material=label(entry.material,tapeTypes[type])
    check(typeof type==='string'&&Object.hasOwn(tapeTypes,type)&&material,'Zadejte typ a materiál hrany.')
    check(typeof color==='string'&&/^#[a-fA-F0-9]{6}$/.test(color),'Vyberte barvu hrany.')
    const thickness=positive(readField(entry,'thickness',calc),'Tloušťka pásky')
    const width=readField(entry,'width',calc,dimension(b,t)),allowance=readField(entry,'allowance',calc,0)
    if(width<dimension(b,t)-1e-8)throw fieldError('width','Páska je užší než tloušťka dílce ('+dimension(b,t)+' mm).')
    if(allowance<0)throw fieldError('allowance','Délkový přídavek pásky nesmí být záporný.')
    core[key]-=thickness
    rough[key]-=thickness
    if(core[key]<=eps)throw fieldError('thickness','Po odečtení pásek nezbývá místo pro jádro desky.')
    const netLength=dimension(b,axisList.find(axis=>axis!==t&&axis!==edge[0]))
    bands.push({edge,type,material,code:label(entry.code),decor:label(entry.decor),color,
      thickness,width,allowance,trim,netLength,length:netLength+allowance})
  }
  return {bands:bands.sort((a,b)=>a.edge.localeCompare(b.edge)),trims}
}
export function bandTotals(bands){
  const groups=new Map()
  for(const {edge,netLength,length,allowance,trim,...material} of bands){
    const key=JSON.stringify(material)
    if(!groups.has(key))groups.set(key,{...material,netLength:0,length:0,count:0})
    const row=groups.get(key)
    row.count++
    row.length+=length
    row.netLength+=netLength
  }
  return Array.from(groups.values())
}

function inProfile(center,radius,profile,walls){
  if(!inside(center,profile))return false
  for(const {a,u,len} of walls){
    const dx=center[0]-a[0],dy=center[1]-a[1]
    const s=Math.min(len,Math.max(0,dx*u[0]+dy*u[1]))
    if(Math.hypot(dx-s*u[0],dy-s*u[1])+1e-8<radius)return false
  }
  return true
}
function polygon(points,calc,reflect){
  check(Array.isArray(points)&&points.length>=3&&points.length<=128,'Obrys potřebuje 3 až 128 vrcholů.')
  const resolved=points.map(point=>{
    check(Array.isArray(point)&&point.length===2,'Každý vrchol musí mít dvě souřadnice.')
    return [reflect(calc(point[0])),calc(point[1])]
  })
  const sides=edges(resolved)
  check(sides.every(({len,u},index)=>{
    const next=sides[(index+1)%sides.length].u
    // Adjacent edges are excluded from simple(), but cannot double back.
    return len>eps&&u[0]*next[0]+u[1]*next[1]>-1+1e-12
  })&&Math.abs(area(resolved))>eps&&simple(resolved),'Obrys se kříží, má shodné body nebo nulovou plochu.')
  return resolved
}
function bounded({width,height},u,v,w,h){
  for(const [axis,start,size,max] of [['u',u,w,width],['v',v,h,height]])
    if(!inBounds(start,max)||!inBounds(start+size,max))
      throw fieldError(axis,'Operace přesahuje pracovní plochu ve směru '+axis.toUpperCase()+' (0 až '+max+' mm). Zkontrolujte polohu, nástroj a rozteče.')
}
function depthOf(raw,frame,calc){
  check(raw.through==null||typeof raw.through==='boolean','Zvolte průchozí nebo slepé obrábění.')
  const through=raw.kind==='cutout'||raw.through===true
  const depth=through?frame.depth:positive(readField(raw,'depth',calc),'Hloubka')
  if(!through&&depth>=frame.depth-1e-8)throw fieldError('depth','Slepá operace musí být mělčí než dílec ('+frame.depth+' mm). Pro plnou hloubku zvolte průchozí obrábění.')
  return {depth,through}
}
function edgeOp(raw,b,frame,flip,calc){
  check(Object.hasOwn(faceLabels,raw.edge),'Zvolte hranu pro opracování.')
  const edge=mirroredFace(raw.edge,flip),[[u,v],end]=edgeLine(frame,edge)
  const rounded=raw.kind==='round'
  const width=positive(calc(rounded?raw.radius:raw.width),rounded?'Poloměr':'Šířka sražení')
  const angle=rounded?45:readField(raw,'angle',calc)
  check(angle>=1e-6&&angle<=90-1e-6,'Úhel sražení musí být mezi 0 a 90° bez krajních hodnot.')
  const cut=rounded?width:width*Math.tan(rad(angle))
  check(width<=dimension(b,edge[0])&&cut>eps&&cut<=frame.depth+1e-8,'Profil hrany se nevejde do průřezu dílce.')
  const depth=Math.min(frame.depth,cut)
  return {edge,u,v,end,width,depth,through:false,...rounded?{radius:width}:{angle}}
}
function rectangleOp(raw,frame,calc,reflect,flipped){
  const width=positive(readField(raw,'width',calc),'Rozměr U'),height=positive(readField(raw,'height',calc),'Rozměr V')
  const u=reflect(readField(raw,'u',calc))-(flipped?width:0),v=readField(raw,'v',calc)
  bounded(frame,u,v,width,height)
  return {u,v,width,height}
}
function drillOps(raw,base,frame,calc,reflect,offset,walls,shape,push,remaining){
  const nu=integer(readField(raw,'countU',calc,1),maxOperations,'Počet ve směru U')
  const nv=integer(readField(raw,'countV',calc,1),maxOperations,'Počet ve směru V')
  check(nu*nv<=remaining,'Na jednom dílci smí být nejvýše '+maxOperations+' operací.')
  const du=nu===1?0:readField(raw,'stepU',calc),dv=nv===1?0:readField(raw,'stepV',calc)
  const diameter=positive(readField(raw,'diameter',calc),'Průměr'),r=diameter/2
  for(const [n,delta,axis] of [[nu,du,'U'],[nv,dv,'V']])
    if(n>1&&Math.abs(delta)<diameter)throw fieldError('step'+axis,'Rozteč '+axis+' musí být alespoň rovna průměru otvoru.')
  const startU=readField(raw,'u',calc)+offset[0],startV=readField(raw,'v',calc)+offset[1]
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
    const u=reflect(startU+i*du),v=startV+j*dv
    bounded(frame,u-r,v-r,diameter,diameter)
    if(shape)check(inProfile([u,v],r,shape,walls),'Otvor leží mimo skutečný profil dílce.')
    const id=nu*nv===1?base.id:base.id+':'+i+':'+j
    push({...base,id,u,v,diameter})
  }
}
export function resolveFeatures(o,b,item){
  const node=item?.node||{},target=targetFor(node,b)
  const calc=pieceCalc(item,b),panel=createPanel(b,node,target)
  const {bands,trims}=banding(b,node,target,panel,calc)
  const operations=[],hardware=[],warnings=[]
  const result={...panel,bands,trims,operations,hardware,warnings}
  const rawOps=node.operations??[],fittings=node.hardware??[]
  checkList(rawOps,256,'Obrábění')
  checkList(fittings,128,'Kování')
  if(!rawOps.length&&!fittings.length)return result
  const shape=panel.irregular&&(b.plan||b.profile),walls=shape&&edges(shape)
  // A single drill array has distinct centres and generated ids by
  // construction. Do not serialize every hole on every pointer movement.
  const compare=rawOps.length+fittings.length>1||fittings[0]?.holes?.length>1
  const ids=new Set(),signatures=new Set(),finishedEdges=new Set(),hardwareIds=new Set()
  function push(entry){
    check(operations.length<maxOperations,'Na jednom dílci smí být nejvýše '+maxOperations+' operací.')
    if(compare){
      check(!ids.has(entry.id),'Opakované označení operace.')
      ids.add(entry.id)
      const {id,source,fitting,hole,...geometry}=entry
      const signature=JSON.stringify(geometry)
      check(!signatures.has(signature),'Toto obrábění je na dílci už jednou zadané.')
      signatures.add(signature)
    }
    if(entry.edge){
      const pair=[entry.face,entry.edge].sort().join('')
      check(!finishedEdges.has(pair),'Stejná hrana už má přiřazený profil.')
      finishedEdges.add(pair)
    }
    operations.push(entry)
  }
  function resolve(raw,link,offset=[0,0]){
    const {kind}=raw
    check(!b.axis&&!b.radius,'Plošné obrábění nelze použít na tyč.')
    check(typeof kind==='string'&&Object.hasOwn(kinds30,kind),'Neznámý druh obrábění.')
    check(Object.hasOwn(faceLabels,raw.face),'Vyberte pracovní plochu.')
    const face=mirroredFace(raw.face,node.flip),frame=faceFrame(b,face)
    check(!shape||frame.t===panel.thicknessAxis,'Atypický profil obrábějte na jedné ze dvou rovnoběžných ploch.')
    if(kind==='round'||kind==='chamfer'){
      check(!shape,'Úpravu celé hrany použijte na obdélníkové desce.')
      return push({...link,kind,face,...edgeOp(raw,b,frame,node.flip,calc)})
    }
    const flipped=node.flip&&frame.u==='x'
    const reflect=u=>flipped?frame.width-u:u
    if(kind==='drill'&&(raw.diameter==null||String(raw.diameter).trim()===''))throw fieldError('diameter','chybí průměr otvoru.')
    const base={...link,kind,face,...depthOf(raw,frame,calc)}
    if(kind==='drill'){
      for(const field of ['web','tip'])if(raw[field]!==undefined&&raw[field]!==''){
        const n=readField(raw,field,calc,0)
        if(n<0)throw fieldError(field,'Hrot a zbytková tloušťka nemohou být záporné.')
        base[field]=n
      }
      if(raw.stepGroup?.trim())base.stepGroup=raw.stepGroup.trim()
      return drillOps(raw,base,frame,calc,reflect,offset,walls,shape,push,maxOperations-operations.length)
    }
    if(kind==='contour'){
      check(raw.side==='inner'||raw.side==='outer','Vyberte vnitřní nebo vnější konturu.')
      base.side=raw.side
    }
    let path
    if(raw.points!=null||kind==='contour'){
      check(kind!=='slot','Drážka musí mít obdélníkový průřez.')
      path=polygon(raw.points,calc,reflect)
      const {l:u,t:v,w:width,d:height}=bounds(path)
      bounded(frame,u,v,width,height)
      Object.assign(base,{points:path,u,v,width,height})
    }else{
      Object.assign(base,rectangleOp(raw,frame,calc,reflect,flipped))
      path=rectangle(base.width,base.height).map(([x,y])=>[x+base.u,y+base.v])
    }
    if(shape)check(withinRoom(path,shape,walls),'Obrys vybočuje ze skutečného profilu dílce.')
    if(base.through||base.side==='outer'){
      const fullArea=shape?Math.abs(area(shape)):frame.width*frame.height
      check(Math.abs(area(path))<fullArea-1e-8,base.side==='outer'?'Vnější kontura neubírá žádný materiál.':'Výřez by odstranil celý dílec.')
    }
    push(base)
  }
  for(const [source,raw] of rawOps.entries()){
    validateTarget(raw,node.kind==='drawer')
    if(!targetMatches(raw,target))continue
    try{resolve(raw,{id:getId(raw,'op'+source),source})}
    catch(error){throw locate(error,'Operace '+(source+1)+' · '+(kinds30[raw.kind]||'Obrábění')+' – ')}
  }
  for(const [source,raw] of fittings.entries()){
    validateTarget(raw,node.kind==='drawer')
    if(!targetMatches(raw,target))continue
    try{
      // The exporter links each hole to the hardware list of *this board*.
      // A drawer module can have earlier records for five different boards.
      const fitting=hardware.length
      const type=raw.type??'custom',id=getId(raw,'fit'+source)
      check(!hardwareIds.has(id),'Duplicitní označení kování.')
      hardwareIds.add(id)
      const name=label(raw.name,fittingTypes[type])
      check(typeof type==='string'&&Object.hasOwn(fittingTypes,type)&&name,'Zadejte typ a název kování.')
      // A repeated fitting on a stationary board can go dormant while
      // the board remains (for example a rail when there are no drawers).
      const quantity=readField(raw,'count',calc,1)
      if(quantity===0)continue
      const count=integer(quantity,100000,'Počet kusů kování')
      const record={id,type,name,code:label(raw.code),count}
      if(raw.manufacturer)record.manufacturer=label(raw.manufacturer)
      if(raw.unit)record.unit=label(raw.unit)
      if(raw.verification32)record.verification32=raw.verification32
      if(raw.category==='fastener'||raw.category==='hardware')record.category=raw.category
      hardware.push(record)
      const holes=raw.holes??[]
      checkList(holes,64,'Šablona vrtání')
      // MOVENTO planning, p. 20. The side's depth is a useful lower-bound check
      // for standard overlay drawers. A recessed back can reduce the space further.
      if(type==='slide'&&record.manufacturer==='Blum'&&raw.face?.[0]==='x'){
        const code=/^760H(\d{3})0S$/.exec(record.code)
        if(code){
          const nl=Number(code[1])
          if(b.d<nl+3-eps)warnings.unshift('MOVENTO '+nl+' potřebuje čistou hloubku alespoň '+(nl+3)+
            ' mm. Bok má '+Number(b.d.toFixed(3))+' mm. Zvětšete hloubku nebo zvolte kratší pojezd.')
        }
      }
      if(!holes.length)continue
      const offset=[readField(raw,'u',calc,0),readField(raw,'v',calc,0)]
      for(const [hole,row] of holes.entries()){
        try{
          check(row&&typeof row==='object'&&!Array.isArray(row),'Chybí údaje vrtání kování.')
          const face=row.face||raw.face
          const useAnchor=!row.face||row.face===raw.face
          resolve({...row,face,kind:'drill'},{id:'fit:'+id+':'+hole,fitting,hole},useAnchor?offset:[0,0])
        }catch(error){throw locate(error,'Vrtání '+(hole+1)+' – ','holes.'+hole+'.')}
      }
    }catch(error){throw locate(error,fittings.length===1&&error.message.startsWith('Vrtání ')?'':'Kování '+(source+1)+' · ')}
  }
  if(bands.length&&operations.some(op=>op.edge||op.side==='outer'))
    warnings.push('Délky pásek platí pro původní obdélníkový obvod. Ověřte vliv opracování hran.')
  return result
}

// Broad-phase check for the inspector. Intersections such as a counterbore
// and its pilot can be intentional, so they are advisories, not blockers.
export function possibleIntersection(b,operations){
  if(operations.length<2)return
  const boxes=[]
  for(const [index,op] of operations.entries()){
    if(op.edge||op.side==='outer')continue
    const r=(op.diameter||0)/2
    const a=pointOnFace(b,op.face,op.u-r,op.v-r)
    const c=pointOnFace(b,op.face,op.u+(r||op.width),op.v+(r||op.height),op.depth)
    boxes.push({index,x:Math.min(a[0],c[0]),y:Math.min(a[1],c[1]),z:Math.min(a[2],c[2]),
      X:Math.max(a[0],c[0]),Y:Math.max(a[1],c[1]),Z:Math.max(a[2],c[2])})
  }
  boxes.sort((a,b)=>a.x-b.x)
  for(const [i,a] of boxes.entries()){
    for(let j=i+1;j<boxes.length&&boxes[j].x<a.X-eps;j++){
      const c=boxes[j]
      if(a.y>=c.Y-eps||a.Y<=c.y+eps||a.z>=c.Z-eps||a.Z<=c.z+eps)continue
      const p=operations[a.index],q=operations[c.index]
      if(p.diameter&&q.diameter&&p.face[0]===q.face[0]&&Math.hypot(p.u-q.u,p.v-q.v)>=(p.diameter+q.diameter)/2-eps)continue
      return [a.index,c.index]
    }
  }
}
