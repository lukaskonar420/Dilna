import {rectangle,eps} from './project.js'
import {add,sub,rotate,world,mul,bounds,roomChecks,intersect,outline,highest} from './geometry.js'
import {pieces} from './furniture.js'

export function partPoint(o,b,x,y){
  let pt=[x+b.x+(b.shift||0),y+b.y]
  if(b.hinge){
    const [a,c,k]=b.hinge
    pt=add([a,c],rotate(sub(pt,[a,c]),k))
  }
  return world(o,pt)
}
export function localOutline(b){
  if(b.plan)return b.plan
  if(b.axis==='z')return Array.from({length:32},(_,i)=>[b.w*(1+Math.cos(i*Math.PI/16))/2,b.d*(1+Math.sin(i*Math.PI/16))/2])
  return rectangle(b.w,b.d)
}
export const footprint=(o,b)=>localOutline(b).map(([x,y])=>partPoint(o,b,x,y))

// Sweep the actual outline and voids into convex strips before applying SAT.
// Partial-depth recesses retain a separate backing block, including on fronts.
function strips(outer,cuts){
  const polygons=[outer,...cuts.map(c=>c.circle?
    Array.from({length:32},(_,i)=>[c.x+c.w*(1+Math.cos(i*Math.PI/16))/2,c.y+c.d*(1+Math.sin(i*Math.PI/16))/2]):
    rectangle(c.w,c.d).map(p=>add(p,[c.x,c.y])))]
  const levels=Array.from(new Set(polygons.flat().map(p=>p[0]))).sort((a,b)=>a-b)
  const segments=polygons.flatMap(ps=>ps.map(([x,y],j)=>{
    const [u,v]=ps[(j+1)%ps.length]
    if(Math.abs(x-u)<eps)return null
    return {start:Math.min(x,u),end:Math.max(x,u),at:t=>y+(t-x)*(v-y)/(u-x)}
  }).filter(Boolean))
  const out=[]
  for(let i=1;i<levels.length;i++){
    const a=levels[i-1],b=levels[i],m=(a+b)/2
    if(b-a<eps)continue
    const hits=segments.filter(s=>s.start<m&&s.end>m).sort((u,v)=>u.at(m)-v.at(m))
    for(let j=1;j<hits.length;j+=2){
      const u=hits[j-1].at,v=hits[j].at
      const poly=[[a,u(a)],[b,u(b)],[b,v(b)],[a,v(a)]]
      out.push(poly.filter(([x,y],k)=>x!==poly[(k+1)%4][0]||Math.abs(y-poly[(k+1)%4][1])>eps))
    }
  }
  return out
}
function regions(b){
  if(!b.plan&&!b.holes?.length)return [localOutline(b)]
  return strips(localOutline(b),b.holes||[])
}
function region(poly,lo,hi,name){
  const {l,r,t,b}=bounds(poly)
  return {poly,lo,hi,name,l,r,t,b}
}
// Most cabinet boards are axis-aligned boxes. Their bounds are exact.
// Materialize vertices only for comparison with a rotated or shaped board.
function rectangleBlock(o,b,z,h){
  const x=b.x+(b.shift||0)
  const l=o.x+(o.mirror?o.w-(x+b.w):x)
  const r=o.x+(o.mirror?o.w-x:x+b.w)
  return {poly:null,lo:o.z+b.z+z,hi:o.z+b.z+h,name:b.name,l,r,t:o.y+b.y,b:o.y+(b.y+b.d)}
}
const polygon=a=>a.poly||[[a.l,a.t],[a.r,a.t],[a.r,a.b],[a.l,a.b]]
function blocks(o){
  const list=pieces(o)
  if(!list.length)return [region(outline(o),o.z,o.z+highest(o),o.name)]
  const result=[]
  for(const b of list){
    const v=b.profile?bounds(b.profile):{t:0,b:b.h}
    if(!o.angle&&!b.plan&&!b.holes?.length&&!b.holesXZ?.length&&b.axis!=='z'&&!b.hinge){
      result.push(rectangleBlock(o,b,v.t,v.b))
      continue
    }
    const emit=(ps,lo,hi)=>region(ps.map(([x,y])=>partPoint(o,b,x,y)),o.z+b.z+lo,o.z+b.z+hi,b.name)
    if(b.holesXZ?.length){
      const holes=b.holesXZ.map(c=>({...c,x:c.y,y:c.x,w:c.d,d:c.w}))
      const solid=strips(rectangle(b.h,b.w),holes).map(ps=>{
        const {l,r,t,d}=bounds(ps)
        return emit(rectangle(d,b.d).map(p=>add(p,[t,0])),l,r)
      })
      for(const c of b.holesXZ)if(c.depth&&c.depth<b.d)
        solid.push(emit(rectangle(c.w,b.d-c.depth).map(([x,y])=>[x+c.x,y]),c.y,c.y+c.d))
      for(const block of solid)result.push(block)
      continue
    }
    const solid=regions(b).map(ps=>emit(ps,v.t,v.b))
    for(const c of b.holes||[])if(c.depth&&c.depth<b.h)
      solid.push(emit(rectangle(c.w,c.d).map(p=>add(p,[c.x,c.y])),0,b.h-c.depth))
    for(const block of solid)result.push(block)
  }
  return result
}
const overlaps=(a,b)=>a.lo<b.hi-eps&&a.hi>b.lo+eps&&a.l<b.r-eps&&a.r>b.l+eps&&a.t<b.b-eps&&a.b>b.t+eps
export function interference(a,b){
  const x=blocks(a),y=blocks(b)
  return compare(x,y)
}
function compare(x,y){
  for(const a of x)for(const b of y){
    if(!overlaps(a,b))continue
    if(!a.poly&&!b.poly||intersect(polygon(a),polygon(b)))return a.name+' / '+b.name
  }
}
function envelope(parts){
  let lo=Infinity,hi=-Infinity,l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
  for(const box of parts){
    lo=Math.min(lo,box.lo);hi=Math.max(hi,box.hi)
    l=Math.min(l,box.l);r=Math.max(r,box.r)
    t=Math.min(t,box.t);b=Math.max(b,box.b)
  }
  return {lo,hi,l,r,t,b}
}
export function inspectScene(p,cache){
  const issues=[],visible=p.objects.filter(o=>!o.hidden)
  let room
  const groups=visible.map(o=>{
    const cached=cache?.get(o)
    if(cached?.room===p.room){issues.push(...cached.messages);return cached.group}
    // History retains object identity only after all dimensional constraints
    // have been applied. Changing the room alone cannot invalidate its parts.
    const start=issues.length,parts=cached?.group.parts||blocks(o)
    room??=roomChecks(p.room)
    const issue=room.placement(o)
    for(const message of issue)issues.push({message,ids:[o.id]})
    if(o.z<0)issues.push({message:o.name+' zasahuje pod podlahu',ids:[o.id]})
    if(!issue.length&&(o.open||o.sections?.some(s=>s.openDoors||s.openDrawers))&&parts.some(b=>!room.contains(polygon(b)))){
      issues.push({message:o.name+' · otevřený dílec přesahuje stěnu',ids:[o.id]})
    }
    const group=cached?.group||{o,parts,...envelope(parts)}
    cache?.set(o,{room:p.room,group,messages:issues.slice(start)})
    return group
  }).sort((a,b)=>a.l-b.l)
  for(const [i,a] of groups.entries()){
    for(let j=i+1;j<groups.length&&groups[j].l<a.r-eps;j++){
      const b=groups[j]
      if(!overlaps(a,b))continue
      const contact=compare(a.parts,b.parts)
      if(contact)issues.push({message:a.o.name+' × '+b.o.name+' · '+contact,ids:[a.o.id,b.o.id]})
    }
  }
  for(const opening of p.room.openings){
    if(!opening.door&&!opening.open)continue
    room??=roomChecks(p.room)
    const e=room.walls[opening.wall],w=opening.w/opening.leaves
    for(let i=0;i<opening.leaves;i++){
      const rev=opening.swing==='right'||i%2===1&&opening.swing!=='slide'
      const x=opening.offset+i*w
      const transform=([u,v])=>add(e.a,add(mul(e.u,u),mul(e.n,v)))
      const pts=opening.open&&opening.swing!=='slide'?rectangle(w,20).map(([a,b])=>transform(add([x+(rev?w:0),0],rotate([rev?-a:a,b],rev?-72:72)))):rectangle(w,55).map(([a,b])=>transform([x+a,b]))
      const obstacle=region(pts,opening.z,opening.z+opening.h,opening.door?'Dveře':'Okno')
      for(const group of groups){
        if(!overlaps(obstacle,group)||!compare([obstacle],group.parts))continue
        issues.push({message:group.o.name+' · překážka u '+(opening.door?'dveří':'okna')+' na stěně '+(e.i+1),ids:[group.o.id]})
      }
    }
  }
  return issues
}
