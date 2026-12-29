import {check,eps,round} from './project.js'
import {bounds,highest,outline,rotate} from './geometry.js'

export const layoutActions={
  align:'Zarovnat',gap:'Pevné mezery',equal:'Stejné mezery',centers:'Rozložit středy',
  rotate:'Otočit kolem bodu',mirror:'Zrcadlit sestavu'
}

function box(items){
  const b=bounds(items.flatMap(outline))
  let low=Infinity,high=-Infinity
  for(const o of items){
    low=Math.min(low,o.z)
    high=Math.max(high,o.z+highest(o))
  }
  return {x:[b.l,b.r],y:[b.t,b.b],z:[low,high]}
}
const mid=([a,b])=>(a+b)/2
const width=([a,b])=>b-a
const point=(span,edge)=>edge==='low'?span[0]:edge==='high'?span[1]:mid(span)
const finite=x=>{check(Number.isFinite(x),'Vyplňte číselnou hodnotu.');return x}

// Connected components, including composite worktops and nested groups.
// Preserve the click order so that the first selection is a stable reference.
export function layoutContext(p,selection,scope='whole'){
  check(scope==='whole'||scope==='objects','Zvolte způsob práce s vazbami.')
  const lookup=new Map(p.objects.map(o=>[o.id,o]))
  const selected=new Set(selection)
  check(selected.size,'Nejprve vyberte výrobek v projektu.')
  const links=new Map(),groups=new Map()
  function connect(a,b){
    check(lookup.has(b),'V sestavě chybí výrobek.')
    if(!links.has(a))links.set(a,[])
    if(!links.has(b))links.set(b,[])
    links.get(a).push(b)
    links.get(b).push(a)
  }
  if(scope==='whole')for(const o of p.objects){
    if(o.group){
      if(groups.has(o.group))connect(o.id,groups.get(o.group))
      else groups.set(o.group,o.id)
    }
    if(o.link)connect(o.id,o.link.id)
    for(const id of o.support?.ids||[])connect(o.id,id)
  }
  const used=new Set(),units=[],all=[]
  for(const id of selected){
    if(used.has(id))continue
    const items=[],queue=[id]
    used.add(id)
    for(const key of queue){
      const o=lookup.get(key)
      check(o,'Vybraný výrobek již není v projektu.')
      items.push(o)
      all.push(o)
      for(const next of links.get(key)||[])if(!used.has(next)){
        queue.push(next)
        used.add(next)
      }
    }
    units.push({items,box:box(items)})
  }
  const floor=bounds(p.room.points)
  const top=(p.room.ridges||[]).reduce((h,r)=>Math.max(h,r.h),p.room.height+Math.max(0,p.room.slope))
  const room={x:[floor.l,floor.r],y:[floor.t,floor.b],z:[0,top]}
  const affected=scope==='objects'?p.objects.filter(o=>
    o.link&&(used.has(o.id)||used.has(o.link.id))||
    o.support&&(used.has(o.id)||o.support.ids.some(id=>used.has(id)))):[]
  return {units,used,all,scope,affected,extra:used.size-selected.size,
    selection:box(all),room,first:units[0].box}
}

export function layoutPlan(context,options){
  const {units}=context
  const {op,axis='x',edge='low',reference='first',pivot='selection'}=options
  check(Object.hasOwn(layoutActions,op),'Zvolte druh úpravy.')
  check(['x','y','z'].includes(axis),'Zvolte osu X, Y nebo Z.')
  const fixed=['first','room','selection','custom']
  if(op==='rotate'||op==='mirror'){
    check(fixed.includes(pivot),'Zvolte vztažný bod.')
    const coord=k=>pivot==='custom'?finite(options['p'+k]):mid(context[pivot][k])
    if(op==='mirror'){
      check(axis!=='z','Zrcadlit lze v půdorysu podle souřadnice X nebo Y.')
      const value=coord(axis)
      return {op,axis,value,info:'Přímka '+axis.toUpperCase()+' = '+round(value)+' mm'}
    }
    const x=coord('x'),y=coord('y'),angle=finite(options.angle)%360
    check(Math.abs(angle)>1e-10,'Zadejte úhel jiný než násobek 360°.')
    return {op,x,y,angle,info:'Bod otočení ['+round(x)+', '+round(y)+'] mm'}
  }
  const span=u=>u.box[axis]
  const movements=[]
  const step=(u,delta)=>movements.push({unit:u,delta:finite(delta)})
  if(op==='align'){
    check(fixed.includes(reference)&&['low','center','high'].includes(edge),'Zvolte hranu a cíl zarovnání.')
    check(reference!=='first'||units.length>1,'Pro jeden celek zvolte místnost nebo vlastní souřadnici.')
    const target=reference==='custom'?finite(options.coordinate):point(context[reference][axis],edge)
    for(const u of units)step(u,target-point(span(u),edge))
    return {op,axis,movements,info:'Cíl '+axis.toUpperCase()+' = '+round(target)+' mm'}
  }
  const n=units.length
  check(n>=(op==='gap'?2:3),op==='gap'?'Pro mezery vyberte alespoň dva celky.':'Pro rozložení vyberte alespoň tři celky.')
  const center=op==='centers'
  const start=u=>center?mid(span(u)):span(u)[0]
  const ordered=units.slice().sort((a,b)=>start(a)-start(b))
  let pos=start(ordered[0])
  const end=ordered.at(-1)
  const free=center?start(end)-pos:span(end)[1]-pos-ordered.reduce((total,u)=>total+width(span(u)),0)
  const gap=op==='gap'?finite(options.gap):Math.max(0,free)/(n-1)
  check(gap>=0,'Zadejte nezápornou mezeru.')
  check(center||op==='gap'||free>=-eps,'Mezi krajními výrobky není dost místa. Zvolte pevné mezery.')
  for(const u of ordered){
    step(u,pos-start(u))
    pos+=gap+(center?0:width(span(u)))
  }
  return {op,axis,movements,info:(center?'Rozteč středů ':'Světlá mezera ')+round(gap)+' mm'}
}

function separateLinks(affected){
  for(const o of affected){
    if(o.support){
      delete o.support
      for(const hole of o.holes||[]){delete hole.source;delete hole.offset}
    }
    delete o.link
    delete o.followWidth
  }
}

// Reflection reverses local X. The hinge, hole coordinates and every anchor
// must still meet the reflected parent after the project resolves its links.
function reflectLink(o){
  const link=o.link
  if(!link)return
  if(link.mode==='dock'){
    link.anchor[0]=1-link.anchor[0]
    link.pivot[0]=1-link.pivot[0]
    link.offset[0]=-link.offset[0]
    link.angle=-(link.angle||0)
  }else if(link.mode==='above'&&!o.followWidth){
    o.link={id:link.id,mode:'dock',anchor:[1,0,1],pivot:[1,0,0],offset:[0,0,link.gap??0],angle:0,fit:{}}
  }else{
    const modes={after:'before',before:'after',left:'right',right:'left'}
    if(Object.hasOwn(modes,link.mode))link.mode=modes[link.mode]
  }
}
function reflect(o,axis,value){
  const [dx,dy]=rotate([o.w,0],o.angle)
  const x=o.x+dx,y=o.y+dy
  o.x=axis==='x'?2*value-x:x
  o.y=axis==='y'?2*value-y:y
  o.angle=((axis==='x'?0:180)-o.angle)%360
  if(o.support){
    // Worktop cutouts are recalculated in the frame of the supporting row.
    // Reflect the local cuts and overhangs instead of mirroring them twice.
    const s=o.support
    ;[s.left,s.right]=[s.right??0,s.left??0]
    for(const cut of o.holes||[]){
      cut.x=o.w-cut.x-cut.w
      if(cut.offset!=null)cut.offset=-cut.offset
    }
  }else o.mirror=!o.mirror
  reflectLink(o)
}

// Intended for a single History.run transaction. Keep wall anchors on
// untouched references. All in-selection dependency resolution runs after it.
export function applyLayout(doc,selection,options){
  const ctx=layoutContext(doc,selection,options.scope)
  const plan=layoutPlan(ctx,options)
  const changed=new Set()
  if(plan.movements){
    for(const {unit,delta} of plan.movements)if(Math.abs(delta)>1e-9){
      for(const o of unit.items){
        changed.add(o.id)
        o[plan.axis]+=delta
        if(plan.axis!=='z')delete o.wall
      }
    }
  }else for(const o of ctx.all){
    changed.add(o.id)
    delete o.wall
    if(plan.op==='mirror')reflect(o,plan.axis,plan.value)
    else{
      const [x,y]=rotate([o.x-plan.x,o.y-plan.y],plan.angle)
      o.x=plan.x+x
      o.y=plan.y+y
      o.angle=(o.angle+plan.angle)%360
    }
  }
  check(changed.size,'Výrobky už jsou na zadaném místě.')
  if(ctx.scope==='objects'){
    separateLinks(ctx.affected.filter(o=>changed.has(o.id)||changed.has(o.link?.id)||o.support?.ids.some(id=>changed.has(id))))
  }
  return plan.info
}
