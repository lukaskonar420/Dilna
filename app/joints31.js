// A joint is an assembly constraint. Only the recipe is persisted. Rebuild both
// sets of local coordinates from the same closed, unreflected pair of parts.
import {hingeCodes,hinge32,requiredGap,dim32,fixings,assemblyReview32} from './hinge32.js'
import {describe32,stations,index32,selectedPairs32,slot32,missingTarget32} from './joint-layout32.js'
import {remainingMaterial} from './solid32.js'
export {hinge32}
import {check,uid,rad} from './project.js'
import {axes,solveProduct} from './builder-model.js'
import {dims,faceFrame,resolveFeatures} from './machining30-model.js'
import {fieldError} from './form31.js'
import {components31,findComponent31} from './components31.js'

export const jointTypes={dowel:'Dřevěný kolík',confirmat:'Konfirmát',cam:'Excentrická spojka',
  hinge:'Pant',shelf:'Policová podpěrka',screw:'Vrut'}
const components=new Map(components31.filter(c=>c.joint).map(c=>[c.code,c]))
function preset(id,options){
  const {name,code,brand,jointDefaults}=findComponent31(id)
  return {manufacturer:brand,name,code,...jointDefaults,...options}
}
const defaults={
  dowel:preset('dowel-8x30',{depth:12,clearance:2}),
  confirmat:preset('confirmat-7x50',{pilot:5,clearance:2}),
  screw:preset('spax-4x40',{clearance:1}),
  shelf:preset('shelf-5'),
  cam:preset('minifix-15',{reverse:false}),
  hinge:preset('blum-clip',{start:100,end:100})
}
const labels={spacing:'rozteč',count:'počet spojů',start:'odstup od začátku',end:'odstup od konce',diameter:'průměr otvoru',
  length:'délka spojovacího prvku',depth:'hloubka vrtání',pilot:'průměr předvrtání',pilotDepth:'hloubka předvrtání',
  clearance:'rezerva hloubky',offset:'odsazení osy',seat:'vzdálenost od hrany',shaft:'průměr otvoru pro čep',
  base:'konstanta naložení',pitch:'rozteč upevnění misky',platePitch:'rozteč podložky',
  plate:'průměr pro podložku',plateDepth:'hloubka pro podložku'}
export const jointFields=Object.keys(labels)
const plainText=['name','code','manufacturer','secondaryCode','secondaryName']
const tolerance=1e-6
const size=(part,axis)=>part[dims[axis]]
const face=(axis,positive)=>axis+(positive?'+':'-')
const round=x=>Math.round(x*1e8)/1e8
const rectangular=n=>n&&!['drawer','rod','plan','profile'].includes(n.kind)
const thickness=b=>b.node.thicknessAxis||axes.reduce((a,k)=>size(b,k)<size(b,a)?k:a)
const requireValue=(ok,field,message)=>{if(!ok)throw fieldError(field,message)}
export function newJoint(type='dowel',a='',b='',overrides={}){
  check(Object.hasOwn(jointTypes,type),'Vyberte typ spoje.')
  return {id:uid(),type,a,b,ai:-1,bi:-1,count:2,start:37,end:37,code:'',manufacturer:'',...defaults[type],...overrides}
}

// Coordinates of the second part expressed in the local frame of the first.
// Each pair may have any common placement angle. Orthogonal contact means
// the relative transform is a signed permutation plus translation.
function relative(a,b){
  const delta=(b.angle-a.angle)/90,q=Math.round(delta)
  if(Math.abs(delta-q)>1e-9)return
  const angle=rad(a.angle),c=Math.cos(angle),s=Math.sin(angle)
  const dx=b.x+b.w/2-a.x-a.w/2,dy=b.y+b.d/2-a.y-a.d/2
  const centre={x:a.w/2+c*dx+s*dy,y:a.d/2-s*dx+c*dy,z:b.z+b.h/2-a.z}
  const turn=(q%4+4)%4
  const map=turn%2?{x:'y',y:'x',z:'z'}:{x:'x',y:'y',z:'z'}
  const flip={x:turn===1||turn===2,y:turn===2||turn===3,z:false}
  const lo={},hi={}
  for(const k of axes){
    const r=size(b,map[k])/2
    lo[k]=round(centre[k]-r)
    hi[k]=round(centre[k]+r)
  }
  const point=p=>{
    const local={}
    for(const k of axes)local[map[k]]=round(flip[k]?hi[k]-p[k]:p[k]-lo[k])
    return local
  }
  return {lo,hi,map,point,face:(axis,positive)=>face(map[axis],positive!==flip[axis])}
}
function hingePair(a,b){
  if(b.node.kind!=='door'||a.node.kind==='door')return
  const rel=relative(b,a)
  if(!rel)return
  const {lo,hi}=rel
  const inset=Math.abs(hi.y-b.d)<=tolerance
  if(!inset&&(hi.y>tolerance||hi.y< -5)||hi.z<=0||lo.z>=b.h||rel.map.x!==thickness(a))return
  const left=inset?hi.x<0&&hi.x>=-4:lo.x<=tolerance&&hi.x>0&&hi.x<b.w/2
  const right=inset?lo.x>b.w&&lo.x<=b.w+4:hi.x>=b.w-tolerance&&lo.x<b.w&&lo.x>b.w/2
  const hand=b.node.hand
  const rightHand=hand==='right'||hand==='alternate'&&!!(b.i%2)||hand==='reverse'&&!(b.i%2)
  if(rightHand?!right:!left)return
  const edge=left?hi.x:lo.x
  return {a,b,faceA:rel.face('x',left),faceB:'y-',span:b.h,rel,left,edge,inset,run:'z',from:0,overlay:round(left?edge:b.w-edge)}
}
function contact(a,b,type,swap=true){
  if(type==='hinge')return a.node.kind==='door'?hingePair(b,a):hingePair(a,b)
  if(a.node.kind==='door'||b.node.kind==='door')return
  const rel=relative(a,b)
  if(!rel)return
  const {lo,hi,map}=rel
  const gap=type==='shelf'?3:tolerance
  for(const normal of axes){
    const positive=lo[normal]>=size(a,normal)-tolerance&&lo[normal]<=size(a,normal)+gap
    if(!positive&&!(hi[normal]>=-gap&&hi[normal]<=tolerance))continue
    const others=axes.filter(k=>k!==normal)
    const low=k=>Math.max(0,lo[k]),span=k=>Math.min(size(a,k),hi[k])-low(k)
    if(!others.every(k=>span(k)>tolerance))continue
    if(swap&&thickness(a)!==normal&&thickness(b)===map[normal])return contact(b,a,type,false)
    const narrow=others.find(k=>map[k]===thickness(b))||
      (span(others[0])<=span(others[1])?others[0]:others[1])
    if(type==='shelf'&&(narrow!=='z'||lo.z<=tolerance)||type==='cam'&&map[narrow]!==thickness(b))return
    const run=others.find(k=>k!==narrow)
    return {a,b,faceA:face(normal,positive),faceB:rel.face(normal,!positive),
      span:round(span(run)),rel,run,from:low(run),normal,narrow,positive}
  }
}
export function jointCandidates(o,a,type='dowel'){
  const {items}=solveProduct(o)
  const left=items.filter(i=>i.id===a&&rectangular(i.node))
  const ids=new Set()
  for(const b of items){
    if(b.id===a||ids.has(b.id)||!rectangular(b.node))continue
    if(left.some(i=>contact(i,b,type)))ids.add(b.id)
  }
  return [...ids]
}
// Contact enumeration is intentionally geometric. A hit is not a green light
// to manufacture. The candidate must pass the complete paired preview first.
export function jointContacts(o,j,solution=solveProduct(o),hit=null){
  const first=solution.items.filter(i=>i.id===j.a&&rectangular(i.node))
  const second=solution.items.filter(i=>(!j.b||i.id===j.b)&&i.id!==j.a&&rectangular(i.node))
  requireValue(first.length*second.length<=200000,'a','Vyberte protikus pro tuto rozsáhlou sestavu.')
  const matches=[]
  for(const a of first)for(const b of second){
    const pair=contact(a,b,j.type)
    if(!pair)continue
    const faceA=pair.a===a?pair.faceA:pair.faceB,faceB=pair.b===b?pair.faceB:pair.faceA
    const rank=hit?.key===a.key?(hit.face===faceA?0:hit.edge===faceA?1:2):3
    const distance=hit?.point&&rank!==3?Math.abs(hit.point[2]+a.z-b.z-b.h/2):0
    const slot=[slot32(o,solution,j.a,a.i),slot32(o,solution,b.id,b.i)]
    matches.push({a,b,ai:a.i,bi:b.i,faceA,faceB,rank,distance,slot,overlay:pair.overlay,inset:pair.inset,
      run:pair.run,span:pair.span,name:describe32(o,solution,a)+' × '+describe32(o,solution,b)})
  }
  return matches.sort((p,q)=>p.rank-q.rank||p.distance-q.distance)
}
function numbers(j,b){
  const values={layout:j.layout||'centre',distances:j.distances,fromEnd:!!j.fromEnd}
  for(const key of jointFields){
    if(key==='spacing'?j.layout!=='fixed':!['count','start','end'].includes(key)&&!Object.hasOwn(defaults[j.type],key))continue
    const value=j[key],label=labels[key]
    requireValue(value!=null&&String(value).trim(),key,'Chybí '+label+'.')
    let n
    try{n=b.calc(value)}
    catch(e){throw fieldError(key,'Zkontrolujte '+label+' – '+e.message)}
    const zero=['start','end','clearance','base','offset'].includes(key)
    requireValue(Number.isFinite(n)&&n<=100000&&(key==='base'?n>=-1000:zero?n>=0:n>0),key,'Zkontrolujte '+label+' ('+(zero?'0':'více než 0')+' až 100 000).')
    values[key]=n
  }
  requireValue(Number.isInteger(values.count)&&values.count<=256,'count','Počet spojů na jedné dvojici musí být celé číslo od 1 do 256.')
  return values
}
function validateSku(j,values){
  const code=j.code?.trim()
  const known=Object.hasOwn(hingeCodes,code)
  const c=components.get(code)
  if(!known&&!c){
    const paired=components31.some(c=>c.code===j.secondaryCode&&['plate','bolt'].includes(c.type))
    requireValue(!paired,'secondaryCode','Ke katalogovému protikusu přiřaďte jeho spoj. U vlastního spoje odpojte oba kódy.')
    return
  }
  const expected=known?hinge32(code,j.secondaryCode):c.jointDefaults
  requireValue((known?'hinge':c.joint)===j.type,'code','Kód '+code+' nepatří tomuto typu spoje.')
  requireValue(j.manufacturer?.trim()===(known?expected.manufacturer:c.brand),'manufacturer','Výrobce neodpovídá kódu '+code+'.')
  if(expected.secondaryCode)requireValue(j.secondaryCode===expected.secondaryCode,'secondaryCode','Použijte odpovídající protikus '+expected.secondaryCode+'.')
  for(const [key,want] of Object.entries(expected)){
    if(typeof want!=='number')continue
    if(key==='pilotDepth'&&!(known&&expected.pilot===8)||key==='plateDepth'&&code!=='9073605'||
       key==='depth'&&j.type==='shelf'||key==='pilot'&&j.type==='screw')continue
    if(j.type==='cam'&&code.startsWith('262.26.')&&key==='depth'&&values[key]>=want&&values[key]<=want+.5)continue
    requireValue(Math.abs(values[key]-want)<tolerance,key,code+' · '+labels[key]+' musí být '+dim32(want)+' mm. Zvolte jinou součást nebo vlastní předpis bez kódu.')
  }
}
function checkStock(j,thick){
  const c=components.get(j.code)||(Object.hasOwn(hingeCodes,j.code)?components.get('71B3590'):null)
  if(c?.joint!==j.type||c.brand!==j.manufacturer)return
  const {minThickness:min,maxThickness:max}=c
  if(thick<min-tolerance||thick>max+tolerance){
    const range=max===min?min:max?min+' až '+max:'alespoň '+min
    throw fieldError('b',c.brand+' '+c.code+' vyžaduje desku '+range+' mm. Dílci odpovídá tloušťka '+round(thick)+' mm.')
  }
}

function hingePattern(pair,j,v,writeA,writeB){
  const {b,edge,left,overlay,rel,span}=pair
  const tb=round(overlay-v.base)
  pair.tb=tb
  requireValue(tb>=3&&tb<=7,'base','Naložení '+dim32(overlay)+' mm dává odstup misky '+dim32(tb)+' mm. Potřeba je 3 až 7 mm. Změňte podložku nebo rameno.')
  const min=requiredGap(j.code,b.d,tb)
  pair.minGap=min
  if(pair.inset&&min)requireValue(-overlay>=min,'b','Spára '+dim32(-overlay)+' mm nestačí ani pro R1. Pro toto čelo je potřeba alespoň '+dim32(min)+' mm.')
  checkStock(j,b.d)
  const xPos=distance=>left?distance:b.w-distance,cup=tb+v.diameter/2
  const line=Math.max(v.diameter,v.pitch+v.pilot,v.platePitch+v.plate)
  pair.points=stations(span,v,line)
  for(const z of pair.points){
    writeB(pair.faceB,{x:xPos(cup),y:0,z},v.diameter,v.depth,'depth')
    for(const sign of [-1,1]){
      writeB(pair.faceB,{x:xPos(cup+v.offset),y:0,z:z+sign*v.pitch/2},v.pilot,v.pilotDepth,'pilotDepth')
      writeA(pair.faceA,rel.point({x:edge,y:rel.hi.y-v.seat-(pair.inset?b.d+1.5:0),z:z+sign*v.platePitch/2}),v.plate,v.plateDepth,'plateDepth')
    }
  }
}
function edgePattern(pair,j,v,writeA,writeB){
  const {a,faceA,faceB,span,run,from,normal,narrow,positive,rel}=pair
  const {lo,hi}=rel,stock=size(a,normal),edge=positive?lo[normal]:hi[normal]
  const thick=hi[narrow]-lo[narrow]
  let mid=(lo[narrow]+hi[narrow])/2
  if(j.type==='screw'&&j.contactCentre===true)mid=(Math.max(0,lo[narrow])+Math.min(size(a,narrow),hi[narrow]))/2
  if(j.type==='shelf')mid=lo.z-v.offset
  if(j.type==='cam'){
    checkStock(j,thick)
    mid=j.reverse?hi[narrow]-v.offset:lo[narrow]+v.offset
    requireValue(v.offset>v.shaft/2&&v.offset+v.shaft/2<thick,'offset','Otvor pro čep protíná povrch dílce. Zkontrolujte odsazení osy.')
    requireValue(v.depth>=v.offset+v.shaft/2,'depth','Otvor excentru musí zasáhnout celý průměr otvoru čepu.')
  }
  if(j.type==='dowel')requireValue(v.depth<v.length,'depth','Hloubka v prvním dílci musí být menší než délka kolíku.')
  if(j.type==='screw'||j.type==='confirmat'){
    requireValue(v.length>stock,'length','Délka musí přesáhnout tloušťku prvního dílce ('+stock+' mm).')
    requireValue(v.pilot<v.diameter,'pilot','Průměr předvrtání musí být menší než průměr dříku.')
  }
  pair.points=stations(span,v,Math.max(v.diameter,v.pilot||0))
  for(const distance of pair.points){
    const p={[run]:from+distance,[narrow]:mid,[normal]:edge}
    if(j.type==='dowel'){
      writeA(faceA,p,v.diameter,v.depth,'depth')
      writeB(faceB,rel.point(p),v.diameter,v.length-v.depth+v.clearance,'length')
    }else if(j.type==='shelf'){
      writeA(faceA,p,v.diameter,v.depth,'depth')
    }else if(j.type==='cam'){
      writeA(faceA,p,v.pilot,v.pilotDepth,'pilotDepth')
      writeB(faceB,rel.point(p),v.shaft,v.seat,'seat')
      const seat=rel.point({...p,[normal]:edge+(positive?1:-1)*v.seat})
      writeB(rel.face(narrow,!!j.reverse),seat,v.diameter,v.depth,'depth')
    }else{
      writeA(face(normal,!positive),p,v.diameter,stock,'diameter',true)
      writeB(faceB,rel.point(p),v.pilot,v.length-stock+v.clearance,'length')
    }
  }
}

// Small drills are indexed by their 32 mm grid cell on busy panels. A
// one-cell margin captures every overlapping centre within a 32 mm radius.
// Oversize tools remain in a short linear overflow list.
const cell=(u,v)=>Math.floor(u/32)*65536+Math.floor(v/32)
function indexDrill(index,op){
  if(op.diameter>64)index.large.push(op)
  else{
    const key=cell(op.u,op.v)
    if(!index.cells.has(key))index.cells.set(key,[])
    index.cells.get(key).push(op)
  }
}
function remember(index,op){
  index.rows.push(op)
  if(index.cells)indexDrill(index,op)
  else if(index.rows.length===32){
    index.cells=new Map()
    index.large=[]
    for(const row of index.rows)indexDrill(index,row)
  }
}
function conflict(index,op,stock){
  const {face,u,v,depth,diameter}=op
  const overlap=old=>{
    if(old.face!==face&&old.depth+depth<stock-tolerance)return false
    const dist=(old.diameter+diameter)/2-tolerance
    return (old.u-u)**2+(old.v-v)**2<dist*dist
  }
  if(!index.cells||diameter>64)return index.rows.some(overlap)
  if(index.large.some(overlap))return true
  const reach=diameter/2+32
  const x0=Math.floor((u-reach)/32),x1=Math.floor((u+reach)/32)
  const y0=Math.floor((v-reach)/32),y1=Math.floor((v+reach)/32)
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)
    if(index.cells.get(x*65536+y)?.some(overlap))return true
  return false
}

// Keep billing independent of the number of bores. A pin, barrel, hinge or
// plate is charged by exactly one physical board. The other end can still
// identify its joint and mate without a dangling local fitting index.
function writer(ctx,j,board,mate,charge,count){
  const f=ctx.features[board.key]
  const ref={jointId:j.id,mate:mate.key}
  const prefix='j:'+j.id+':'+mate.key+':'
  if(charge){
    const secondary=charge==='secondary'
    ref.fitting=f.hardware.length
    const type=!secondary?j.type:j.type==='cam'?'bolt':'plate'
    f.hardware.push({id:prefix+board.key,jointId:j.id,mate:mate.key,
      name:(secondary?j.secondaryName:j.name).trim(),code:(secondary?j.secondaryCode:j.code)?.trim()||'',
      manufacturer:j.manufacturer?.trim()||'',type,category:['hinge','shelf'].includes(j.type)?'hardware':'fastener',count,unit:'ks'})
  }
  let slot=0
  return (face,p,diameter,depth,key,through=false)=>{
    const frame=faceFrame(board,face),u=round(p[frame.u]),v=round(p[frame.v]),r=diameter/2
    const label=board.node.name+(board.n>1?' '+(board.i+1):'')+' · '
    requireValue(through||depth<frame.depth-tolerance,key,label+'hloubka '+round(depth)+' mm provrtá dílec ('+frame.depth+' mm).')
    const outside=u-r< -tolerance||v-r< -tolerance||u+r>frame.width+tolerance||v+r>frame.height+tolerance
    if(outside){
      const field=j.type==='hinge'&&v-r<0?'start':j.type==='hinge'&&v+r>frame.height?'end':
        j.type==='shelf'?'offset':key==='seat'||key==='plateDepth'?'seat':'diameter'
      throw fieldError(field,label+'otvor Ø '+diameter+' mm na ploše '+face+' přesahuje okraj (U '+u+', V '+v+' mm).')
    }
    requireValue(f.operations.length<1024,'count',label+'jeden dílec může mít nejvýše 1 024 operací.')
    requireValue(++ctx.total<=30000,'count','Ve výrobku může být nejvýše 30 000 obráběcích operací.')
    // Same-axis overlaps cannot be intentional for two independent fasteners.
    // Cross-drilling (notably a cam and its bolt) is allowed.
    const index=ctx.drills.get(board.key)??{x:{rows:[]},y:{rows:[]},z:{rows:[]}}
    if(!ctx.drills.has(board.key)){
      for(const op of f.operations)if(op.kind==='drill')remember(index[op.face[0]],op)
      ctx.drills.set(board.key,index)
    }
    const stride=j.type==='cam'&&charge==='main'?2:j.type==='hinge'?(charge==='main'?3:2):1
    const station=Math.floor(slot/stride)
    const op={...ref,station,id:prefix+slot++,kind:'drill',face,u,v,diameter,depth:round(depth),through}
    if(conflict(index[frame.t],op,frame.depth))
      throw fieldError('start',label+'otvor na ploše '+face+' (U '+u+', V '+v+' mm) se překrývá s jiným vrtáním. Změňte odstup nebo počet spojů.')
    remember(index[frame.t],op)
    f.operations.push(op)
  }
}
function context(o,solution,features,total=0){
  const nodes=new Map(o.nodes.map(n=>[n.id,{node:n,items:[]}]))
  for(const item of solution.items)nodes.get(item.id).items.push(item)
  return {o,solution,nodes,features,total,drills:new Map(),ids:new Set(),checks:0}
}
function members(ctx,j,field){
  const group=ctx.nodes.get(j[field]),index=index32(ctx.solution,j[field+'Slot']??j[field+'i']??-1)
  requireValue(rectangular(group?.node),field,'Vyberte obdélníkový dílec '+field.toUpperCase()+'.')
  requireValue(Number.isInteger(index)&&index>=-1&&index<group.items.length,field+'i',
    group.node.name+' · vybrané opakování neexistuje. Zvolte jiný dílec nebo všechna opakování.')
  return index===-1?group.items:[group.items[index]]
}
function resolveJoint(ctx,j){
  requireValue(j&&typeof j.type==='string'&&Object.hasOwn(jointTypes,j.type),'type','Vyberte platný typ spoje.')
  requireValue(typeof j.id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(j.id)&&!ctx.ids.has(j.id),'id','Chybí jednoznačný identifikátor spoje.')
  ctx.ids.add(j.id)
  requireValue(j.a!==j.b,'b','Vyberte dva různé dílce.')
  for(const key of plainText)
    requireValue(j[key]==null||typeof j[key]==='string'&&j[key].length<=128,key,'Text může mít nejvýše 128 znaků.')
  requireValue(j.name?.trim(),'name','Doplňte název spoje do kusovníku.')
  requireValue(j.reverse==null||typeof j.reverse==='boolean','reverse','Vyberte stranu pro excentr.')
  const secondary=j.type==='cam'||j.type==='hinge'
  if(secondary)requireValue(j.secondaryName?.trim(),'secondaryName','Doplňte název čepu nebo montážní podložky.')
  const pending=missingTarget32(j,ctx.solution)
  if(ctx.production&&(pending||j.pending32)){
    const item=ctx.solution.items.find(i=>i.id===j.a||i.id===j.b)||ctx.solution.items[0]
    const f=item&&ctx.features[item.key]||Object.values(ctx.features)[0]
    const label='Spoj '+j.name+' ('+j.a+' × '+j.b+') · '
    const message=label+(pending?'Vybrané opakování již neexistuje. Upravte nebo odeberte spoj.':j.pending32==='contact'?
      'Změnou rozměrů zanikl styk. Upravte vůli, vyberte jiný spoj nebo předpis odeberte. Vrtání i nákup jsou pozastavené.':'Potvrďte opětovné použití spoje na obnoveném dílci.')
    requireValue(f,pending||j.pending32,message)
    ;(f.issues??=[]).push({message,jointId:j.id,field:pending||j.pending32,blocking:true})
    f.warnings.push(message)
    return
  }
  const groupA=members(ctx,j,'a'),groupB=members(ctx,j,'b')
  const result={pairs:0,count:0,pieces:0,holes:0,details:[],skipped:0}
  const {include,exclude}=selectedPairs32(j,ctx.o,ctx.solution)
  // A parametric group with zero instances is dormant, not deleted.
  if(!groupA.length||!groupB.length)return result
  ctx.checks+=groupA.length*groupB.length
  requireValue(ctx.checks<=200000,'count','Příliš mnoho dvojic. Vyberte konkrétní opakování.')
  const previous=ctx.total
  for(const first of groupA)for(const second of groupB){
    const pair=contact(first,second,j.type)
    if(!pair)continue
    const {a,b,faceA,faceB,span}=pair
    const index=first.i+':'+second.i
    if(exclude?.has(index)||include&&!include.has(index)){result.skipped++;continue}
    const name=describe32(ctx.o,ctx.solution,first)+' × '+describe32(ctx.o,ctx.solution,second)
    const detail={a:a.key,b:b.key,ai:first.i,bi:second.i,faceA,faceB,span,name,run:pair.run,from:pair.from,
      overlay:pair.overlay,inset:pair.inset,left:pair.left,type:j.type,jointId:j.id}
    try{
      const values=numbers(j,b)
      try{validateSku(j,values)}
      catch(e){
        if(!ctx.production)throw e
        const f=ctx.features[a.key],message=name+' · '+e.message
        ;(f.issues??=[]).push({message,blocking:true,jointId:j.id,field:e.field})
        f.warnings.push(message)
        // Keep the pairing diagnosable but never bill an incompatible SKU
        // or output machining for it, even in an unapproved order preview.
        result.pairs++
        continue
      }
      const writeA=writer(ctx,j,a,b,secondary?'secondary':'main',values.count)
      const writeB=writer(ctx,j,b,a,secondary?'main':null,values.count)
      if(j.type==='hinge')hingePattern(pair,j,values,writeA,writeB)
      else edgePattern(pair,j,values,writeA,writeB)
      if(j.type==='hinge'){
        const review=assemblyReview32(pair,j,ctx.solution)
        detail.review=review
        if(ctx.production)for(const message of review.slice(1)){
          if(!message.startsWith('Orientačně'))ctx.features[b.key].warnings.push(name+' · '+message)
        }
      }
      result.count+=values.count
      result.pieces+=values.count*(secondary?2:1)+(j.type==='hinge'?fixings(ctx,j,pair,values.count):0)
      result.pairs++
      result.details.push({...detail,count:values.count,points:pair.points,tb:pair.tb,minGap:pair.minGap,values})
    }catch(error){error.pair=detail;error.message=name+' · '+error.message;throw error}
  }
  if(include)requireValue(include.size===result.pairs,'b','Některý vybraný styk již neexistuje. Upravte výběr dvojic.')
  if(!result.pairs&&result.skipped&&exclude?.size)return result
  requireValue(result.pairs,'b',j.type==='hinge'?
    'Vyberte bok a odpovídající naložená dvířka. Zkontrolujte stranu otevírání a mezeru před korpusem do 5 mm.':
    'Dílce nemají společnou dosedací plochu. Zkontrolujte polohu, natočení a vybrané opakování.')
  result.holes=ctx.total-previous
  return result
}
export function jointPreview(o,j,current){
  const solution=solveProduct(o)
  const features=Object.create(null)
  let total=0
  for(const b of solution.items){
    if(!rectangular(b.node))continue
    let operations=[]
    if(b.id===j.a||b.id===j.b){
      // Reuse the already validated manual and paired holes on each board.
      // Exclude the old recipe when editing; never mutate the live preview.
      if(current?.[b.key])operations=current[b.key].operations.filter(op=>op.jointId!==j.id)
      else if(b.node.operations?.length||b.node.hardware?.length)operations=resolveFeatures(o,b,b).operations
    }
    features[b.key]={hardware:[],operations}
    total+=operations.length
  }
  const ctx=context(o,solution,features,total)
  if(!current)for(const other of o.joints||[]){
    if(!other.pending32&&other.id!==j.id&&[other.a,other.b].some(id=>id===j.a||id===j.b))resolveJoint(ctx,other)
  }
  const result=resolveJoint(ctx,j)
  const pair=result.details[0]
  result.layers=[]
  const types=new Map(o.joints?.map(r=>[r.id,r.type]))
  types.set(j.id,j.type)
  for(const b of solution.items){
    const f=features[b.key]
    if(!f)continue
    const operations=f.operations.filter(op=>op.jointId===j.id)
    if(!operations.length)continue
    if(f.operations.length){
      const issues=remainingMaterial(b,{...current?.[b.key],...f,hardware:current?.[b.key]?.hardware||f.hardware,bands:current?.[b.key]?.bands||[]},types)
      const issue=issues.find(i=>i.blocking)
      if(issue)throw fieldError('start',describe32(o,solution,b)+' · '+issue.message)
    }
    result.layers.push({key:b.key,operations})
  }
  result.preview=pair?[pair.a,pair.b].map(key=>{
    const {w,d,h,node}=solution.items.find(i=>i.key===key)
    return {key,w,d,h,name:node.name,operations:features[key].operations.filter(op=>op.jointId===j.id&&op.mate===(key===pair.a?pair.b:pair.a))}
  }):[]
  return result
}
export function applyJoints(o,solution,features,total){
  if(o.joints==null)return
  check(Array.isArray(o.joints)&&o.joints.length<=256,'Výrobek může mít nejvýše 256 předpisů spojů.')
  if(!o.joints.length)return
  const ctx=context(o,solution,features,total)
  ctx.production=true
  for(const [index,j] of o.joints.entries()){
    try{resolveJoint(ctx,j)}
    catch(e){
      e.message='Spoj '+(index+1)+(typeof j?.name==='string'?' · '+j.name:'')+' – '+e.message
      e.jointId=j?.id
      throw e
    }
  }
}
