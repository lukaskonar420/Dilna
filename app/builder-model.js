import {fieldError} from './form31.js'
import {check,eps,uid,copy} from './project.js'
import {simple,area,edges} from './geometry.js'
import {evaluate,identifier} from './builder-expr.js'
import {applyRecipe} from './builder-presets.js'

export const kinds={board:'Deska',beam:'Hranol',shelf:'Police',divider:'Příčka',back:'Záda',door:'Dvířka',drawer:'Zásuvka',rod:'Tyč',plan:'Profil XY',profile:'Profil XZ'}
export const dimensions=['x','y','z','w','d','h','angle']
export const axes=['x','y','z']
export const sizeOf={x:'w',y:'d',z:'h'}
const basic={W:'w',D:'d',H:'h',T:'t',B:'back',G:'gap'}
const sizeLimits=v=>Number.isFinite(v)&&Math.abs(v)<=100000

// Node identifiers are internal to one product. Styles for a given instance
// remain keyed by identifier and repetition index, even after reordering.
export function node(kind,id,name,values={}){
  return {id,name:name||kinds[kind],kind,x:0,y:0,z:0,w:'W',d:'D',h:'T',angle:0,count:1,mat:'',...values}
}
export const parameter=(id,label,value)=>({id,label,value})
export function customProduct(kind='cabinet',args={}){
  const o={id:uid(),type:'builder',name:'Vlastní skříň',x:0,y:0,z:0,w:900,d:480,h:1700,
    angle:0,mat:'oak_veneer_03',front:'chalk',parts:{},sections:[],open:false,
    pattern:kind,t:18,back:6,gap:3,params:[],nodes:[]}
  const add=(...args)=>o.nodes.push(node(...args))
  if(applyRecipe(o,add,parameter))return {...o,...args}
  if(kind==='blank')o.name='Vlastní výrobek'
  else if(kind==='desk'){
    Object.assign(o,{name:'Pracovní stůl',w:1500,h:750,d:730,t:36})
    o.params=[parameter('noha','Průřez nohy',60),parameter('presah','Přesah desky',35),parameter('lub','Výška lubu',90)]
    add('board','Deska','Pracovní deska',{z:'H-T'})
    add('beam','Nohy','Noha',{count:4,x:'presah+(i-2*floor(i/2))*(W-2*presah-noha)',y:'presah+floor(i/2)*(D-2*presah-noha)',w:'noha',d:'noha',h:'Deska.z',mat:'night'})
    add('beam','Luby','Podélný lub',{count:2,x:'Nohy.x+noha',y:'Nohy.y+(noha-T)/2+i*(D-2*presah-noha)',z:'Nohy.h-lub',w:'W-2*(presah+noha)',d:'T',h:'lub'})
    add('beam','Kratke','Příčný lub',{count:2,x:'Luby.y+i*(W-2*presah-noha)',y:'Nohy.y+noha',z:'Luby.z',w:'T',d:'D-2*(presah+noha)',h:'lub'})
  }else{
    const open=kind==='shelves'
    if(open)Object.assign(o,{name:'Otevřená knihovna',w:1100,h:1900,d:340})
    o.params=[
      parameter('police','Počet polic',open?5:3),
      parameter('kridla','Počet křídel',open?0:2),
      parameter('zasuvky','Počet zásuvek',open?0:2),
      parameter('vyskaZ','Výška modulu zásuvky',190),
      parameter('sokl','Výška soklu',80),
      parameter('celo','Tloušťka čel',19)
    ]
    add('board','Levy','Levý bok',{y:'B',z:'sokl',w:'T',d:'D-B-celo',h:'H-sokl'})
    add('board','Pravy','Pravý bok',{x:'W-w',y:'B',z:'sokl',w:'T',d:'Levy.d',h:'Levy.h'})
    add('board','Dno','Dno',{x:'Levy.w',y:'B',z:'sokl',w:'W-Levy.w-Pravy.w',d:'Levy.d'})
    add('board','Horni','Půda',{x:'Dno.x',y:'B',z:'H-h',w:'Dno.w',d:'Dno.d'})
    add('board','Sokl','Sokl',{count:'min(1;ceil(sokl))',y:'D-celo-50-T',d:'T',h:'sokl',mat:'ink'})
    add('back','Zada','Záda',{count:'min(1;ceil(B))',z:'sokl',h:'H-sokl',d:'B'})
    add('shelf','Police','Police',{count:'police',x:'Dno.x',y:'B',w:'Dno.w',d:'Dno.d-12',
      z:'Dno.z+Dno.h+zasuvky*vyskaZ+(i+1)*(Horni.z-Dno.z-Dno.h-zasuvky*vyskaZ+h)/(n+1)-h'})
    add('drawer','Suplik','Zásuvka',{count:'zasuvky',x:'Dno.x+G/2',y:'B+8',z:'Dno.z+Dno.h+i*vyskaZ+G/2',
      w:'Dno.w-G',d:'D-B-8',h:'vyskaZ-G',face:'celo',mat:'@front'})
    add('door','Dvere','Křídlo',{count:'kridla',x:'G/2+i*W/n',y:'D-d',z:'sokl+zasuvky*vyskaZ+min(1;zasuvky)*Dno.h+G/2',
      w:'W/n-G',d:'celo',h:'H-z-G/2',mat:'@front',hand:'alternate',swing:95})
  }
  return {...o,...args}
}

export function nextId(o,kind='P'){
  let i=1
  const prefix=kind==='P'?'P':'D'
  while(o.nodes.some(a=>a.id===prefix+i))i++
  return prefix+i
}
export function addNode(o,kind){
  const span={x:'T',y:'B',w:'W-2*T',d:'D-B-T-6'}
  const values={
    board:{z:'H-T'},beam:{w:60,d:60,h:'H'},
    shelf:{...span,z:'(H-h)/2'},divider:{y:'B',x:'(W-w)/2',z:'T',w:'T',d:'D-B-T-6',h:'H-2*T'},
    back:{d:'max(1;B)',h:'H'},rod:{x:'T',y:'(D-d)/2',z:'H-T-90',w:'W-2*T',d:26,h:26,axis:'x',mat:'metal'},
    door:{x:'G/2',z:'G/2',y:'D-d',w:'W-G',d:'T',h:'H-G',hand:'left',swing:95,mat:'@front'},
    drawer:{x:'T+G/2',z:'T+G/2',y:'B+8',w:'W-2*T-G',d:'D-B-8',h:150,face:'T',mat:'@front'},
    plan:{z:'H-h',points:[[0,0],['w',0],['w','d*0.65'],['w*0.7','d'],[0,'d']]},
    profile:{h:'H',d:'T',points:[[0,0],['w',0],['w','h*0.5'],[0,'h']]}
  }[kind]
  check(values,'Neznámý typ dílce.')
  const item=node(kind,nextId(o),kinds[kind],values)
  o.nodes.push(item)
  return item
}
export function groupStyles(o,node){
  const prefix=node.id+'_'
  return Object.entries(o.parts).filter(([id])=>id.startsWith(prefix)&&/^\d+(?:_(?:front|b|s[01]|f[01]))?$/.test(id.slice(prefix.length)))
}
export function clearGroupMaterials(o,node){
  for(const [,style] of groupStyles(o,node))delete style.mat
}
export function cloneNode(o,src,mirror=false){
  const item={...copy(src),id:nextId(o),name:src.name+(mirror?' · zrcadlo':' · kopie')}
  if(mirror){
    const repeated=Number(src.count)!==1
    item.x=repeated?'W-('+src.x+')-w':'W-'+src.id+'.x-'+src.id+'.w'
    if(!repeated)item.w=src.id+'.w'
    item.angle=repeated?'-('+src.angle+')':'-'+src.id+'.angle'
    item.offsetX=repeated?-(src.offsetX||0):0
    item.flip=!src.flip
    if(item.kind==='door'){
      const hand={left:'right',right:'left',alternate:'reverse',reverse:'alternate'}
      item.hand=hand[item.hand]||'right'
    }
  }
  for(const [key,style] of groupStyles(o,src))o.parts[item.id+key.slice(src.id.length)]=copy(style)
  o.nodes.push(item)
  return item
}

// Resolve constraints on demand, so a part may refer to a later part. For
// references to an array, Node.w etc. refer to its first instance. Within
// an instance, i is zero-based, n is the total, and w/d/h are local dimensions.
export function solveProduct(o){
  check(Array.isArray(o.nodes)&&o.nodes.length<=160&&Array.isArray(o.params)&&o.params.length<=64,'Použijte nejvýše 160 skupin dílců a 64 parametrů.')
  for(const [k,name] of Object.entries({w:'Šířka výrobku',d:'Hloubka výrobku',h:'Výška výrobku',t:'Tloušťka desky',gap:'Spára',back:'Tloušťka zad'})){
    const zero=k==='gap'||k==='back'
    if(!sizeLimits(o[k])||(zero?o[k]<0:o[k]<=eps))throw fieldError('o.'+k,name+' – zadejte '+(zero?'nezápornou':'kladnou')+' hodnotu do 100 000 mm.')
  }
  const inputs=new Map(Object.entries(basic).map(([k,v])=>[k,o[v]]))
  const nodes=new Map(),values=new Map(),active=new Set()
  for(const p of o.params){
    check(typeof p.id==='string'&&identifier.test(p.id)&&!inputs.has(p.id)&&!['i','n',...dimensions].includes(p.id),
      'Neplatný nebo již obsazený název parametru „'+p.id+'“. Použijte písmena bez diakritiky a číslice.')
    inputs.set(p.id,p.value)
  }
  for(const n of o.nodes){
    if(typeof n.name!=='string'||!n.name.trim())throw Object.assign(fieldError('n.name','Doplňte název dílce '+n.id+'.'),{nodeId:n.id})
    check(typeof n.id==='string'&&identifier.test(n.id)&&!nodes.has(n.id)&&typeof n.name==='string'&&n.name.trim()&&Object.hasOwn(kinds,n.kind),'Dílec má neplatnou značku, název nebo typ.')
    check(n.assembly==null||typeof n.assembly==='string'&&n.assembly.length<=350&&n.assembly.split('/').length<=8,'Neplatná cesta sestavy.')
    check(n.grain==null||['','free','horizontal','vertical'].includes(n.grain),'Neplatný směr vláken.')
    nodes.set(n.id,n)
  }
  function lazy(key,label,fn){
    if(values.has(key))return values.get(key)
    check(!active.has(key),'Kruhová vazba u '+label+'.')
    check(active.size<64,'Zjednodušte řetězec vazeb.')
    active.add(key)
    const result=fn()
    active.delete(key)
    check(sizeLimits(result),'Velikost '+label+' je mimo rozsah ±100 000.')
    values.set(key,result)
    return result
  }
  const lookup=(key,node,index)=>{
    const [target,field]=key.split('.')
    if(field){
      const linked=nodes.get(target)
      check(linked&&[...dimensions,'n'].includes(field),'Neznámý odkaz „'+key+'“.')
      if(field!=='n')check(metric(linked,0,'n')>0,'Dílec '+target+' má nulový počet.')
      return metric(linked,0,field)
    }
    if(node){
      if(key==='i')return index
      if(key==='n'||dimensions.includes(key))return metric(node,index,key)
    }
    check(inputs.has(key),'Neznámý parametr „'+key+'“.')
    return lazy(key,key,()=>evaluate(inputs.get(key),name=>lookup(name)))
  }
  function fitDelta(node,i,k){
    if(node.fits32==null||k!=='x'&&k!=='w')return 0
    check(node.kind==='shelf'&&Array.isArray(node.fits32)&&node.fits32.length<=100,'Neplatný seznam úprav vůle police.')
    let adjustment=0
    for(const {slot,x,w} of node.fits32){
      check([x,w].every(v=>Number.isFinite(v)&&Math.abs(v)<=6),'Neplatné přizpůsobení vůle police.')
      let target=slot
      if(!Number.isInteger(slot)){
        check(Number.isInteger(slot?.bay)&&Number.isInteger(slot?.shelf)&&slot.bay>=0&&slot.shelf>=0,'Neplatná poloha police v poli.')
        const stride=lookup('patra')
        if(stride<=slot.shelf)continue
        target=stride*slot.bay+slot.shelf
      }
      if(i===target)adjustment+=k==='x'?x:w
    }
    return adjustment
  }
  function metric(node,i,k){
    if(k==='n')i=0
    const label=node.id+'.'+k
    return lazy(label+'#'+i,label,()=>{
      const expr=k==='n'?node.count:node[k]
      const field=k==='n'?'count':k
      const title={w:'šířka',h:'výška',d:'hloubka',angle:'úhel',count:'počet'}[field]||'poloha '+k.toUpperCase()
      let v
      try{
        if(expr==null||!String(expr).trim())throw Error('Chybí hodnota.')
        v=evaluate(expr,name=>lookup(name,node,i))
      }catch(error){
        if(error.field)throw error
        throw Object.assign(fieldError('n.'+field,title+' – '+error.message),{nodeId:node.id})
      }
      const add=axes.includes(k)?node['offset'+k.toUpperCase()]??0:0
      check(sizeLimits(add),'Neplatný posun '+label+'.')
      return v+add+fitDelta(node,i,k)
    })
  }
  const params=Object.fromEntries(o.params.map((p,i)=>{
    try{
      if(p.value==null||!String(p.value).trim())throw Error('Chybí hodnota.')
      return [p.id,lookup(p.id)]
    }catch(error){throw fieldError('p.'+i+'.value',(p.label||p.id)+' – '+error.message)}
  }))
  if(o.pattern==='cabinet'||o.pattern==='shelves'){
    const {police,kridla,zasuvky,vyskaZ,sokl,celo}=params
    if([police,kridla,zasuvky,vyskaZ,sokl,celo].every(Number.isFinite)){
      check(sokl>=0&&celo>0&&[police,kridla,zasuvky].every(x=>Number.isInteger(x)&&x>=0),'Opravte sokl, čela a počty dílců.')
      check((!zasuvky||vyskaZ>=50)&&o.h-sokl-(2+police)*o.t-vyskaZ*zasuvky>0,'Nad zásuvkami chybí místo. Uberte police nebo zásuvky.')
    }
  }
  const items=[]
  let total=0
  for(const node of o.nodes){
    try{
      const n=metric(node,0,'n')
      if(!Number.isInteger(n)||n<0||n>100)throw fieldError('n.count','Počet musí být celé číslo od 0 do 100.')
      total+=n*(node.kind==='drawer'?6:1)
      check(total<=600,'V jednom výrobku smí být nejvýše 600 dílců.')
      for(let i=0;i<n;i++){
        const item=Object.fromEntries(dimensions.map(k=>[k,metric(node,i,k)]))
        for(const [k,name] of [['w','šířka'],['d','hloubka'],['h','výška']])
          if(item[k]<=eps)throw fieldError('n.'+k,'Pro dílec nezbývá místo. Výsledná '+name+' musí být kladná.')
        const calc=expr=>evaluate(expr,key=>lookup(key,node,i))
        items.push({...item,id:node.id,node,i,n,key:node.id+'_'+i,calc})
      }
    }catch(error){
      error.message=node.name+' ('+node.id+') · '+error.message
      error.nodeId??=node.id
      throw error
    }
  }
  return {items,params}
}

function cutouts(item){
  const {w,d,h,node,calc}=item
  const vertical=node.plane==='xz',rise=vertical?h:d,length=vertical?d:h
  const cuts=node.cuts||[]
  check(Array.isArray(cuts)&&cuts.length<=40,'Použijte nejvýše 40 otvorů na dílec.')
  check(!cuts.length||!['plan','profile','drawer','rod'].includes(node.kind),'Obrábění patří na obdélníkovou desku.')
  const resolved=[]
  for(const [i,c] of cuts.entries()){
    const width=calc(c.w),depth=c.depth==null?0:calc(c.depth),height=c.circle?width:calc(c.d)
    const x=calc(c.x),y=calc(c.y)
    check([x,y,width,height,depth].every(sizeLimits)&&Math.min(x,y,width,height,w-x-width,rise-y-height)>eps&&depth>=0&&depth<=length,
      'Výřez '+(i+1)+' musí ležet uvnitř desky. Zkontrolujte i hloubku frézování.')
    const a={x:node.flip?w-x-width:x,y,w:width,d:height,kind:'hole'}
    if(depth>0&&depth<length-eps)a.depth=depth
    if(c.circle)a.circle=true
    for(const b of resolved){
      check(a.x+a.w+eps<b.x||b.x+b.w+eps<a.x||a.y+a.d+eps<b.y||b.y+b.d+eps<a.y,'Výřez '+(i+1)+' se dotýká obálky jiného otvoru.')
    }
    resolved.push(a)
  }
  return resolved.length?{[vertical?'holesXZ':'holes']:resolved}:{}
}
export function shapeOf(item){
  const {w,d,h,node,calc}=item
  if(node.kind==='plan'||node.kind==='profile'){
    const limit=node.kind==='plan'?d:h
    check(Array.isArray(node.points)&&node.points.length>=3&&node.points.length<=64,'Profil potřebuje 3 až 64 vrcholů.')
    const pts=node.points.map(([x,v])=>[node.flip?w-calc(x):calc(x),calc(v)])
    check(pts.every(([x,y])=>x>=0&&x<=w&&y>=0&&y<=limit)&&edges(pts).every(e=>e.len>eps)&&Math.abs(area(pts))>eps&&simple(pts),
      'Profil se kříží, má shodné body nebo leží mimo rozměry dílce.')
    if(area(pts)<0)pts.reverse()

    return {[node.kind]:pts}
  }
  if(node.kind==='rod'){
    check(['x','y','z'].includes(node.axis),'Zvolte směr tyče.')
    return {axis:node.axis}
  }
  return cutouts(item)
}

export function buildProduct(o,box,drawer,solution){
  const {items}=solution||solveProduct(o)
  check(items.length,'Přidejte alespoň jeden dílec s nenulovým počtem.')
  for(const item of items){
    const {w,h,d,x,y,z,node,i,key,n,angle,calc}=item
    try{
      const face=node.mat==='@front'?o.front||o.mat:node.mat||o.mat
      const suffix=suffixLabel(i,n)
      const common={nodeId:node.id,instance:i}
      if(angle)common.hinge=[x+w/2,y+d/2,angle]
      if(node.kind==='drawer'){
        const t=calc(node.face),run=d-t-4
        check(t>eps&&run>30&&h>30&&w>52,'Zvětšete zásuvku nebo snižte tloušťku čela.')
        const extent=calc(node.extension??72)
        check(extent>=0&&extent<=100,'Vysunutí zásuvky je v rozmezí 0–100 %.')
        const off=o.open?extent*run/100:0
        drawer(key+'_',x+10,y,z+6,w-20,run,h-12,off,
          (k,title,a,b,c,u,v,r)=>box(k,node.name+suffix+' · '+title,a,b,c,u,v,r,node.boxMat||o.mat,common))
        box(key+'_front',node.name+suffix+' · Čelo',x,y+d-t+off,z,w,t,h,face,common)
      }else{
        const swing=node.kind==='door'?calc(node.swing??95):0
        check(swing>=0&&swing<=180,'Nastavte úhel otevření mezi 0 a 180°.')
        if(node.kind==='door'&&o.open){
          const right=node.hand==='right'||node.hand==='alternate'&&!!(i%2)||node.hand==='reverse'&&!(i%2)
          const a=right?x+w:x,b=y+d
          if(angle){
            // Combine the leaf motion with in-plane orientation around the panel centre.
            const rad=angle*Math.PI/180,u=right?w/2:-w/2,v=d/2
            const dx=Math.cos(rad)*u-Math.sin(rad)*v-u,dy=Math.sin(rad)*u+Math.cos(rad)*v-v
            common.hinge=[a+dx,b+dy,angle+(right?-swing:swing)]
            box(key,node.name+suffix,x+dx,y+dy,z,w,d,h,face,{...common,...shapeOf(item)})
            continue
          }
          common.hinge=[a,b,right?-swing:swing]
        }
        box(key,node.name+suffix,x,y,z,w,d,h,face,{...common,...shapeOf(item)})
      }
    }catch(error){throw Error(node.name+suffixLabel(i,n)+' · '+error.message)}
  }
}
const suffixLabel=(i,n)=>n>1?' '+(i+1):''

export function constraints(node,axis,at,target,side,gap=0){
  const k=sizeOf[axis],factor=['0','/2',''][side]
  check(k&&[0,1,2].includes(at)&&[0,1,2].includes(side)&&Number.isFinite(gap),'Zvolte směr a mezeru vazby.')
  check(!target||target!==node.id&&identifier.test(target),'Vyberte jiný dílec.')
  const base=target?target+'.'+axis:'0'
  const span=target?target+'.'+k:k.toUpperCase()
  node[axis]=base+(side?'+'+span+factor:'')+(at?'-'+k+(at===1?'/2':''):'')+(gap>0?'+'+gap:gap<0?String(gap):'')
  node['offset'+axis.toUpperCase()]=0
}

// Constrain the two ends of a part in the product's local coordinates.
// The clearance itself may refer to a parameter, e.g. G or (T/4).
export function spanBetween(node,axis,from,to,clearance){
  check(axes.includes(axis)&&identifier.test(from)&&identifier.test(to)&&from&&to&&
    from!==to&&from!==node.id&&to!==node.id,'Vyberte dva různé krajní dílce.')
  check(String(clearance).trim(),'Zadejte vůli na obou koncích.')
  const dim=sizeOf[axis],start=from+'.'+axis+'+'+from+'.'+dim
  return {[axis]:start+'+('+clearance+')',[dim]:to+'.'+axis+'-('+start+')-2*('+clearance+')',
    ['offset'+axis.toUpperCase()]:0}
}

// Snap using all three handles (start, centre, end) independently on each axis.
export function snapAxis(o,items,item,key,delta,limit){
  const dim=sizeOf[key]
  let best=limit,next=delta,guide=null
  const compare=(start,len)=>{
    for(const a of [0,1,.5])for(const b of [0,1,.5]){
      const target=start+len*b
      const pos=target-item[key]-item[dim]*a,distance=Math.abs(pos-delta)
      if(distance<best){best=distance;next=pos;guide=target}
    }
  }
  compare(0,o[dim])
  for(const other of items)if(other.id!==item.id&&!other.angle)compare(other[key],other[dim])
  return {delta:next,guide}
}
