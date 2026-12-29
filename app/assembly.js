import {check,round,eps} from './project.js'
import {create,linkedCounter} from './furniture.js'
import {edges,bounds,outline,withinRoom,collision,world,place,resolve,highest} from './geometry.js'

export const layouts={
  straight:'Rovná kuchyň',left:'Kuchyň do L',u:'Kuchyň do U',island:'Linka s ostrůvkem',
  parallel:'Dvě protilehlé linky',dining:'Jídelna se židlemi',closet:'Šatní stěna',study:'Dvojité pracovní místo',
  lounge:'Obývací pokoj',sleep:'Dvoulůžko a stolky',shop:'Pracovní kout v dílně'
}

// For interactive dragging, solve the dependent positions without altering the
// committed model. A stretch or a cut is rebuilt once, on release.
// Dependencies are stable throughout a drag. A shared top moves only once
// all of its bases are moving. It may itself drive another linked product.
export function connectionIndex(objects){
  const children=new Map(),lookup=new Map()
  for(const o of objects){
    lookup.set(o.id,o)
    const parents=o.support?.ids||(o.link?[o.link.id]:[])
    for(const id of parents){
      if(!children.has(id))children.set(id,[])
      children.get(id).push(o)
    }
  }
  return {children,lookup}
}
export function previewLinks(objects,items,index=connectionIndex(objects)){
  const {children,lookup}=index
  if(!children.size)return items
  const queue=items.slice(),moved=new Map(queue.map(o=>[o.id,o]))
  for(const parent of queue){
    for(const o of children.get(parent.id)||[]){
      if(moved.has(o.id))continue
      const next={...o}
      if(o.support){
        if(!o.support.ids.every(id=>moved.has(id)))continue
        const base=lookup.get(parent.id)
        next.x+=parent.x-base.x;next.y+=parent.y-base.y;next.z+=parent.z-base.z
      }else place(next,parent,o.link.mode,o.link.gap)
      moved.set(o.id,next)
      queue.push(next)
    }
  }
  return queue
}

export function additionalHole(o){
  const free=c=>o.holes.every(b=>c.x+c.w+1<=b.x||b.x+b.w+1<=c.x||c.y+c.d+1<=b.y||b.y+b.d+1<=c.y)
  for(const ratio of [.5,.3,.2,.1,.05]){
    const cut={kind:'hole',x:0,y:0,w:round(o.w*ratio),d:round(o.d*ratio)}
    const xs=[(o.w-cut.w)/2,10,o.w-cut.w-10,...o.holes.flatMap(b=>[b.x+b.w+10,b.x-cut.w-10])]
    const ys=[(o.d-cut.d)/2,10,o.d-cut.d-10,...o.holes.flatMap(b=>[b.y+b.d+10,b.y-cut.d-10])]
    for(const x of xs)for(const y of ys){
      if(x>0&&y>0&&x+cut.w<o.w&&y+cut.d<o.d&&free({...cut,x,y}))return {...cut,x,y}
    }
  }
  throw Error('Pro další výřez chybí místo. Upravte rozměry předchozích výřezů.')
}
export const isKitchen=k=>['straight','left','u','island','parallel'].includes(k)
export function assembly(room,c){
  const {kind,w,d,front,mat}=c
  const side=edges(room.points)[Number(c.side)]
  check(side&&w>0&&d>0&&c.offset>=0&&w+c.offset<=side.len+eps,'Zadejte šířku, která se vejde na zvolenou stěnu.')
  const modules=[], origin={x:side.a[0],y:side.a[1],angle:side.angle}
  const add=(id,x,y,args={},angle=0)=>{
    const o=create(id,{x,y,angle,mat,front,...args})
    modules.push(o)
    return o
  }
  const link=(o,b,mode='after',gap=0)=>{
    place(o,b,mode,gap)
    o.link={id:b.id,mode,gap}
    return o
  }
  if(isKitchen(kind)){
    const a=630,both=kind==='u',left=both||kind==='left'
    check(c.upperGap>=0&&c.upperHeight>100&&c.lower>=400&&c.top>=10,'Zkontrolujte výšku skříněk, desky a odstupu.')
    const row=(x,y,angle,len,items,upper=true,depth=600)=>{
      check(len>=(items.length>=3?1530:480),'Rameno je krátké. Pro hlavní řadu ponechte alespoň 1530 mm mimo rohy, pro boční řadu 480 mm.')
      const n=Math.max(items.length,Math.round(len/650)),span=round(len/n)
      check(n<=30,'Rozdělte dlouhou řadu na více sestav.')
      const bases=[]
      for(let j=0;j<n;j++){
        const id=items[j]||(['base','drawers'][j%2])
        const o=add(id,x,y,{w:j===n-1?len-(n-1)*span:span,h:c.lower,d:depth},angle)
        if(j)link(o,bases[j-1])
        bases.push(o)
        if(upper&&c.upper){
          const top=add(id==='hob'?'open':j%4===0?'frost':'wall',x,y,{w:o.w,h:c.upperHeight,mat:front,front,grip:'none'},angle)
          link(top,o,'above',c.upperGap+c.top)
          top.followWidth=true
        }
      }
      const top=linkedCounter(bases,depth+30)
      Object.assign(top,{mat:c.surface,h:c.top})
      modules.push(top)
    }
    const corner=x=>{
      const o=add('base',x,0,{w:a,d:a,h:c.lower,doors:0,shelves:0})
      const top=linkedCounter([o],a)
      Object.assign(top,{mat:c.surface,h:c.top})
      modules.push(top)
    }
    row(left?a:0,0,0,w-(left?a:0)-(both?a:0),['sink','drawers','hob'])
    if(left){corner(0);row(0,d,-90,d-a,['drawers'])}
    if(both){corner(w-a);row(w,a,90,d-a,['base'])}
    if(kind==='parallel'){
      check(d>1850,'Pro protilehlé linky zvětšete hloubku sestavy.')
      row(w,d,180,w,['base','drawers'])
    }
    if(kind==='island'){
      check(d>=2550&&w>=2600,'Ostrůvek vyžaduje minimálně 2600 × 2550 mm.')
      const span=Math.min(w-1000,2250)
      row((w-span)/2,d-900,0,span,['drawers','base'],false,870)
    }
  }else if(kind==='dining'){
    check(w>=1800&&d>=1850,'Zvětšete prostor pro židle.')
    const span=w-720,n=Math.max(2,Math.floor(span/600))
    add('family',360,d/2-435,{w:span,d:870})
    for(let i=0;i<n;i++){
      const x=360+span*(i+.5)/n
      add('diningChair',x-230,d/2-905)
      add('diningChair',x+230,d/2+905,{},180)
    }
  }else if(kind==='closet'){
    const n=Math.max(2,Math.ceil(w/1000))
    check(w/n>370&&c.closetHeight>1650,'Zvětšete šířku nebo výšku šatní sestavy.')
    let last
    for(let j=0;j<n;j++){
      const o=add('wardrobe',0,0,{w:w/n,h:c.closetHeight,doors:w/n>620?2:1,grip:'side',sections:[j%2?{shelves:5,drawers:2}:{rod:true,shelves:1,levels:[c.closetHeight-395]}]})
      if(last)link(o,last)
      last=o
    }
  }else if(kind==='study'){
    check(w>=2250&&d>=1300,'Pro dvě místa zvolte alespoň 2250 × 1300 mm.')
    for(let j=0;j<2;j++){
      add('pedestalDesk',j*w/2,0,{w:w/2,storage:380,mirror:!!j})
      add('armChair',w/4+j*w/2+(j?-180:180)+285,1350,{w:570},180)
      add('monitor',j*w/2,0,{w:w/2,z:1270})
    }
  }else if(kind==='sleep'){
    check(w>=2250&&d>=2100,'Zvětšete prostor pro lůžko a noční stolky.')
    const span=Math.min(1860,w-900)
    add('king',(w-span)/2,0,{w:span})
    for(let j=0;j<2;j++)add('night',j?(w+span)/2+30:(w-span)/2-440,0,{w:410})
  }else if(kind==='lounge'){
    check(w>=2450&&d>=2850,'Zvětšete prostor pro pohovku a TV.')
    add('tvFloat',w/2-1105,0)
    add('cubes',w/2-660,0,{mat:front})
    add('sofa',w/2+1115,d,{cloth:front},180)
    add('coffeeTable',w/2-580,d/2-460)
  }else if(kind==='shop'){
    check(w>=2200,'Ponechte alespoň 2200 mm na ponk a kontejner.')
    add('workbench',0,0,{w:w-810})
    add('tools',0,0,{w:w-810})
    add('toolCab',w-810,0,{w:810})
    add('parts',w-810,0,{w:810})
  }else throw Error('Neznámý typ sestavy.')
  for(const o of modules){
    ;[o.x,o.y]=world(origin,[c.offset+o.x,o.y])
    o.angle+=side.angle
  }
  resolve({room,objects:modules})
  const walls=edges(room.points)
  check(modules.every(o=>withinRoom(outline(o),room.points,walls)),'Sestava přesahuje půdorys. Změňte stěnu, šířku nebo délku ramene.')
  return modules
}

export function searchSpace(p,o){
  const walls=edges(p.room.points)
  const fits=()=>withinRoom(outline(o),p.room.points,walls)
  if(fits()&&!p.objects.some(b=>!b.hidden&&collision(o,b)))return true
  const saved={x:o.x,y:o.y,angle:o.angle,wall:o.wall}
  const {w,d,cx,cy}=bounds(p.room.points)
  const step=Math.max(50,Math.round(Math.max(w,d)/44))
  const x0=Math.round(cx-o.w/2),y0=Math.round(cy-o.d/2)
  o.angle=0;delete o.wall
  // Try exact contacts first, then sample a bounded grid from the cursor out.
  // The candidate is now axis aligned. Keep insertion order for successful
  // placements but reject disjoint neighbours without reconstructing them.
  const boxes=p.objects.filter(x=>!x.hidden).map(x=>({o:x,...bounds(outline(x))}))
  const candidates=boxes.filter(b=>o.z<b.o.z+highest(b.o)-eps&&b.o.z<o.z+highest(o)-eps).sort((a,b)=>a.l-b.l)
  const valid=()=>{
    if(!fits())return false
    for(const b of candidates){
      if(b.l>=o.x+o.w)break
      if(b.r<=o.x||b.b<=o.y||b.t>=o.y+o.d)continue
      if(collision(o,b.o))return false
    }
    return true
  }
  for(const b of boxes)for(const [x,y] of [[b.r,b.t],[b.l-o.w,b.t],[b.l,b.b],[b.l,b.t-o.d]]){
    o.x=x;o.y=y
    if(valid())return true
  }
  for(let n=0;n<27;n++)for(let j=-n;j<=n;j++)for(const [i,k] of [[j,n],[j,-n],[n,j],[-n,j]]){
    o.x=x0+i*step;o.y=y0+k*step
    if(valid())return true
  }
  Object.assign(o,saved)
  return false
}

export function distribute(objects,axis){
  check(objects.length>=3&&['x','y','z'].includes(axis),'Pro rozložení vyberte osu a alespoň tři objekty.')
  const spans=new Map(objects.map(o=>[o,measure(o)]))
  function measure(o){
    if(axis==='z')return [o.z,highest(o)]
    const b=bounds(outline(o))
    return axis==='y'?[b.t,b.d]:[b.l,b.w]
  }
  const get=o=>spans.get(o)
  objects.sort((a,b)=>get(a)[0]-get(b)[0])
  const first=get(objects[0]),last=get(objects.at(-1))
  const gap=(last[0]+last[1]-first[0]-objects.reduce((n,o)=>n+get(o)[1],0))/(objects.length-1)
  let pos=first[0]
  for(const o of objects){
    const [start,len]=get(o)
    delete o.link;delete o.wall;delete o.support
    o[axis]+=pos-start;pos+=len+gap
  }
}
