import {check,eps,rad,deg,rectangle,clamp,round} from './project.js'
import {dock} from './docking.js'
export const sub=([x,y],[a,b])=>[x-a,y-b]
export const add=([x,y],[a,b])=>[x+a,y+b]
export const mul=([x,y],k)=>[x*k,y*k]
export const dot=([x,y],[a,b])=>x*a+y*b
export const length=v=>Math.hypot(...v)
export const norm=([x,y])=>[-y,x]
export function rotate([x,y],angle){
  if(angle===0)return [x,y]
  const a=rad(angle),c=Math.cos(a),s=Math.sin(a)
  return [x*c-y*s,y*c+x*s]
}
export function world(o,[x,y]){
  if(o.mirror)x=o.w-x
  if(o.angle===0)return [o.x+x,o.y+y]
  const a=rad(o.angle),c=Math.cos(a),s=Math.sin(a)
  return [o.x+(x*c-y*s),o.y+(y*c+x*s)]
}
export const outline=o=>(o.type==='corner'?[[0,0],[o.w,0],[o.w,o.arm],[o.arm,o.arm],[o.arm,o.d],[0,o.d]]:rectangle(o.w,o.d)).map(p=>world(o,p))
export function bounds(points) {
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
  for(const p of points){
    l=Math.min(l,p[0]);r=Math.max(r,p[0])
    t=Math.min(t,p[1]);b=Math.max(b,p[1])
  }
  return {l,r,t,b,w:r-l,d:b-t,cx:(l+r)/2,cy:(t+b)/2}
}
export function edges(points) {
  return points.map((a,i)=>{
    const b=points[(i+1)%points.length],v=sub(b,a),len=length(v),u=mul(v,1/(len||1))
    return {i,a,b,len,u,n:norm(u),angle:deg(Math.atan2(v[1],v[0]))}
  })
}
export const area=points=>edges(points).reduce((s,{a,b})=>s+a[0]*b[1]-a[1]*b[0],0)/2
export function simple(points) {
  const lines=edges(points)
  return lines.every((e,i)=>lines.every((f,k)=>{
    if(k===i || (k+1)%lines.length===i || (i+1)%lines.length===k) return true
    const cross=(line,p)=>dot(line.n,sub(p,line.a))
    if(cross(e,f.a)*cross(e,f.b)>eps || cross(f,e.a)*cross(f,e.b)>eps) return true
    const a=dot(sub(f.a,e.a),e.u),b=dot(sub(f.b,e.a),e.u)
    return Math.max(a,b)<-eps||Math.min(a,b)>e.len+eps
  }))
}
export function inside(p,points){
  let count=0
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length]
    const x=b[0]-a[0],y=b[1]-a[1],u=p[0]-a[0],v=p[1]-a[1]
    const tol=eps*Math.sqrt(x*x+y*y)
    if(Math.abs(x*v-y*u)<tol&&u*x+v*y>=-tol&&u*x+v*y<=x*x+y*y+tol)return true
    if((a[1]>p[1])!==(b[1]>p[1]) && p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]) count++
  }
  return count%2===1
}
// A cupboard can bridge an alcove even if all four corners are inside.
// In a non-convex room, split every edge at wall intersections (including
// collinear ends) and check one point in each resulting open interval.
export function withinRoom(poly,points,walls=edges(points),convex){
  if(!poly.every(p=>inside(p,points)))return false
  if(convex??walls.every((e,i)=>dot(e.n,walls[(i+1)%walls.length].u)>=-1e-12))return true
  for(const e of edges(poly)){
    const cuts=[0,e.len]
    for(const f of walls){
      const a=sub(f.a,e.a),b=sub(f.b,e.a)
      const v=dot(a,e.n),w=dot(b,e.n)
      const x=dot(a,e.u),y=dot(b,e.u)
      if(Math.abs(v)<=eps&&x>0&&x<e.len)cuts.push(x)
      if(v*w<0){
        const t=x+(y-x)*v/(v-w)
        if(t>0&&t<e.len)cuts.push(t)
      }
    }
    cuts.sort((a,b)=>a-b)
    for(let i=1;i<cuts.length;i++){
      if(cuts[i]-cuts[i-1]<=eps)continue
      if(!inside(add(e.a,mul(e.u,(cuts[i]+cuts[i-1])/2)),points))return false
    }
  }
  return true
}
function separated(a,b){
  for(let i=0;i<a.length;i++){
    const pt=a[i],q=a[(i+1)%a.length],x=q[1]-pt[1],y=pt[0]-q[0]
    const len=Math.hypot(x,y)
    if(!len)continue
    let l=Infinity,r=-Infinity,L=Infinity,R=-Infinity
    for(const v of a){const d=v[0]*x+v[1]*y;l=Math.min(l,d);r=Math.max(r,d)}
    for(const v of b){const d=v[0]*x+v[1]*y;L=Math.min(L,d);R=Math.max(R,d)}
    if(Math.min(r,R)-Math.max(l,L)<=eps*len)return true
  }
  return false
}
export function intersect(a,b){return !separated(a,b)&&!separated(b,a)}
export function collision(a,b){
  if(!a.angle&&!b.angle&&(a.x>=b.x+b.w-eps||a.y>=b.y+b.d-eps||a.x+a.w<=b.x+eps||a.y+a.d<=b.y+eps))return false
  if(Math.min(a.z+highest(a),b.z+highest(b))-Math.max(a.z,b.z)<=eps)return false
  if(!a.angle&&!b.angle&&a.type!=='corner'&&b.type!=='corner')return Math.min(a.w,b.w,a.d,b.d)>eps
  const boxes=o=>o.type==='corner'?[rectangle(o.w,o.arm),rectangle(o.arm,o.d-o.arm).map(p=>add(p,[0,o.arm]))].map(ps=>ps.map(p=>world(o,p))):[outline(o)]
  return boxes(a).some(x=>boxes(b).some(y=>intersect(x,y)))
}
export function heightOn(points,x){
  const i=points.findIndex((p,i)=>i>0&&x<=p[0])
  const next=i<0?points.length-1:i
  const [a,z]=points[next-1],[b,h]=points[next]
  return z+(h-z)*(x-a)/(b-a)
}
export function ridge(r){
  const {w,l,r:end}=bounds(r.points)
  return [[l,r.height],...(r.ridges||[]).map(k=>[l+k.at*w,k.h]),[end,r.height+r.slope]]
}
export const roof=(r,x)=>heightOn(ridge(r),x)
export function roofCuts(r,e,profile){
  if(Math.abs(e.u[0])<eps/100)return []
  return (profile||ridge(r)).slice(1,-1).map(([x])=>(x-e.a[0])/e.u[0]).filter(v=>v>eps&&v<e.len-eps)
}
export function fitRoof(o,room){
  const start=world(o,[0,0])[0],end=world(o,[o.w,0])[0]
  const clearance=o.clearance??25
  check(Math.abs(Math.abs(end-start)-o.w)<eps&&clearance>=0,'Pro vazbu na střechu otočte skříň rovnoběžně s osou X a zadejte nezápornou mezeru.')
  const breaks=ridge(room).slice(1,-1).map(([x])=>(x-start)*o.w/(end-start)).filter(x=>x>eps&&x<o.w-eps).sort((a,b)=>a-b)
  const shape=[0,...breaks,o.w].map(x=>[x,roof(room,start+x*(end-start)/o.w)-o.z-clearance])
  o.h=shape[0][1]
  o.slope=shape.at(-1)[1]-o.h
  if(breaks.length)o.rise=shape
  else delete o.rise
}
export const crown=o=>o.rise||[[0,o.h],[o.w,o.h+(o.slope||0)]]
export function highest(o){
  if(!o.rise)return o.h+Math.max(0,o.slope||0)
  let high=-Infinity
  for(const p of o.rise)high=Math.max(high,p[1])
  return high
}
export function above(o,r,profile=ridge(r)){
  if(!r.slope&&profile.length===2)return o.z+highest(o)>r.height+eps
  const shape=crown(o)
  for(const y of [0,o.d]){
    const points=shape.map(([x,z])=>[world(o,[x,y]),o.z+z])
    for(const [p,z] of points)if(z>heightOn(profile,p[0])+eps)return true
    for(let i=1;i<points.length;i++){
      const [[a],z]=points[i-1],[[b],h]=points[i]
      for(let j=1;j<profile.length-1;j++){
        const [x,H]=profile[j]
        const u=(x-a)/(b-a)
        if(u>0&&u<1&&z+u*(h-z)>H+eps)return true
      }
    }
  }
  for(const [x,z] of shape){
    const edge=edges([world(o,[x,0]),world(o,[x,o.d])])[0]
    for(const cut of roofCuts(r,edge,profile))if(o.z+z>heightOn(profile,edge.a[0]+cut*edge.u[0])+eps)return true
  }
  return false
}
// The room may be modified in place while drafting. Keep this context scoped
// to one inspection rather than caching stale geometry on the room object.
export function roomChecks(room){
  const walls=edges(room.points),profile=ridge(room)
  const convex=walls.every((e,i)=>dot(e.n,walls[(i+1)%walls.length].u)>=-1e-12)
  const contains=poly=>withinRoom(poly,room.points,walls,convex)
  function placement(o,poly=outline(o)){
    const issues=[]
    if(o.support?.misaligned)issues.push(o.name+' · skříňky pod deskou již nejsou v jedné řadě')
    if(!contains(poly))issues.push(o.name+' přesahuje půdorys')
    if(above(o,room,profile))issues.push(o.name+' přesahuje strop')
    return issues
  }
  return {walls,contains,placement}
}
export function warnings(p) {
  const issues=[],list=p.objects.filter(o=>!o.hidden),{placement}=roomChecks(p.room)
  // Sweep in X but keep diagnostics in project order.
  const rows=list.map((o,i)=>{
    const poly=outline(o)
    return {i,o,...bounds(poly),messages:placement(o,poly),hits:[]}
  })
  const sorted=rows.slice().sort((a,b)=>a.l-b.l)
  for(let i=0;i<sorted.length;i++){
    const a=sorted[i]
    for(let j=i+1;j<sorted.length&&sorted[j].l<a.r;j++){
      const b=sorted[j]
      if(a.t>=b.b||a.b<=b.t||!collision(a.o,b.o))continue
      if(a.i<b.i)a.hits.push(b.i)
      else b.hits.push(a.i)
    }
  }
  for(const row of rows){
    issues.push(...row.messages)
    for(const j of row.hits.sort((a,b)=>a-b))issues.push(row.o.name+' × '+list[j].name)
  }
  return issues
}
export function validateRoom(r) {
  check(r&&Array.isArray(r.openings)&&(!r.ridges||Array.isArray(r.ridges)),'Poškozené údaje místnosti.')
  const vs=r.points
  check(Array.isArray(vs)&&vs.length>=3&&vs.length<=200&&vs.every(v=>Array.isArray(v)&&v.length===2&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=100000)),'Zadejte alespoň tři body v mm.')
  check(simple(vs)&&area(vs)>10000&&edges(vs).every(e=>e.len>=50),'Půdorys musí být po směru hodin, bez křížení a s hranami alespoň 50 mm.')
  check([r.height,r.slope,r.thick].every(Number.isFinite)&&r.height>=200&&r.height<=20000&&r.height+r.slope>=200&&r.thick>=10&&r.thick<=2000,'Zkontrolujte výšku obou stran a tloušťku stěn.')
  check(!r.ridges||r.ridges.every(k=>k&&Number.isFinite(k.at)),'Zkontrolujte polohu zlomů střechy.')
  const cuts=ridge(r)
  check(cuts.length<=34&&cuts.every(([x,h],i)=>Number.isFinite(x)&&Number.isFinite(h)&&h>=200&&h<=20000&&(!i||x-cuts[i-1][0]>10)),'Zkontrolujte pořadí zlomů střechy, odstup alespoň 10 mm a výšku 200 až 20 000 mm.')
  const walls=edges(vs)
  check(r.openings.every(a=>a&&Number.isInteger(a.wall)&&[a.offset,a.w,a.h,a.z,a.frame].every(Number.isFinite)),'Zkontrolujte rozměry a polohu otvorů.')
  for(const [i,a] of r.openings.entries()){
    const e=walls[a.wall]
    check(e&&a.offset>=0&&a.w>2*a.frame&&a.h>2*a.frame&&a.z>=0&&a.frame>0&&a.offset+a.w<=e.len+eps&&Number.isInteger(a.leaves)&&a.leaves>=1&&a.leaves<=6,'Otvor '+(i+1)+' se nevejde. Zkraťte šířku, upravte rám nebo vzdálenost od rohu.')
    for(const v of [a.offset,a.offset+a.w,...roofCuts(r,e).filter(x=>x>a.offset&&x<a.offset+a.w)])check(a.z+a.h<=roof(r,e.a[0]+v*e.u[0])+eps,'Nad otvorem chybí místo. Snižte výšku nebo parapet.')
    for(const b of r.openings.slice(i+1))check(a.wall!==b.wall||Math.min(a.offset+a.w,b.offset+b.w)<=Math.max(a.offset,b.offset)||Math.min(a.z+a.h,b.z+b.h)<=Math.max(a.z,b.z),'Otvory ve stejné stěně se překrývají.')
  }
}
export function wallPieces(room,e) {
  const os=room.openings.filter(o=>o.wall===e.i)
  const cuts=[...new Set([0,e.len,...roofCuts(room,e),...os.flatMap(o=>[o.offset,o.offset+o.w])])].sort((a,b)=>a-b)
  const result=[]
  for(let i=1;i<cuts.length;i++){
    const l=cuts[i-1],r=cuts[i],h=x=>roof(room,e.a[0]+x*e.u[0])
    let z=0
    for(const o of os.filter(o=>o.offset<=l&&o.offset+o.w>=r).sort((a,b)=>a.z-b.z)){
      if(z<o.z)result.push([[l,z],[r,z],[r,o.z],[l,o.z]])
      z=o.z+o.h
    }
    if(Math.max(h(r),h(l))>z)result.push([[l,z],[r,z],[r,h(r)],[l,h(l)]])
  }
  return result
}
export function attach(o,edge,offset){
  check(edge&&edge.len>=o.w-eps,'Tato stěna je příliš krátká.')
  offset=clamp(offset,0,edge.len-o.w)
  ;[o.x,o.y]=add(edge.a,mul(edge.u,offset))
  o.angle=edge.angle
  o.wall={i:edge.i,offset}
  delete o.link
}
export function snap(p,o,range=65,dragging=false){
  delete o.wall
  delete o.link
  const c=world(o,[o.w/2,o.d/2])
  const hits=edges(p.room.points).map(e=>{
    const v=sub(c,e.a)
    return {e,s:dot(e.u,v)-o.w/2,d:Math.abs(dot(e.n,v)-o.d/2)}
  }).filter(({e,s,d})=>(!dragging||Math.abs((e.angle-o.angle+540)%360-180)<8)&&e.len>=o.w&&s>=-range&&s+o.w<=e.len+range&&d<range*1.6).sort((a,b)=>a.d-b.d)
  if(hits.length)attach(o,hits[0].e,hits[0].s)
  let dx=range,dy=range
  for(const b of p.objects){
    if(b.id===o.id||b.hidden||Math.abs(((b.angle-o.angle)%360+540)%360-180)>eps)continue
    const [x,y]=rotate([b.x-o.x,b.y-o.y],-o.angle)
    if(y>=o.d+range||y<=-b.d-range||x>=o.w+range||x<=-b.w-range)continue
    for(const v of [x+b.w,x-o.w,x,x+b.w-o.w,x+(b.w-o.w)/2]) if(Math.abs(v)<Math.abs(dx))dx=v
    for(const v of [y,y+b.d-o.d,y+b.d,y-o.d,y+(b.d-o.d)/2]) if(Math.abs(v)<Math.abs(dy))dy=v
  }
  dx=dx===range?0:dx
  if(o.wall)attach(o,hits[0].e,o.wall.offset+dx)
  else [o.x,o.y]=add([o.x,o.y],rotate([dx,dy===range?0:dy],o.angle))
  if(!dragging&&o.z>=0&&o.z<range)o.z=0
}
export function place(o,b,mode,gap=0) {
  if(mode==='dock')return dock(o,b,o.link)
  check(['after','before','left','right','back','front','top','base','above'].includes(mode)&&Number.isFinite(gap),'Neplatný způsob zarovnání nebo mezera.')
  const [x,y]=rotate([o.x-b.x,o.y-b.y],-b.angle)
  let pos=[x,y]
  if(mode==='after')pos=[b.w+gap,0]
  if(mode==='before')pos=[-o.w-gap,0]
  if(mode==='left')pos[0]=0
  if(mode==='right')pos[0]=b.w-o.w
  if(mode==='back')pos[1]=0
  if(mode==='front')pos[1]=b.d-o.d
  if(mode==='top')o.z=b.z+b.h-o.h
  if(mode==='base')o.z=b.z
  if(mode==='above'){pos=[0,0];o.z=b.z+b.h+gap}
  o.angle=b.angle
  ;[o.x,o.y]=add([b.x,b.y],rotate(pos,b.angle))
  delete o.wall
}
export function resolve(p,fitTop) {
  if(!p.objects.some(o=>o.wall||o.link||o.support||o.fitRoof))return
  const index=new Map(p.objects.map(o=>[o.id,o]))
  // Resolve the complete dependency graph first. Cycles must not partially
  // update unrelated objects, and a long chain must not consume the JS stack.
  const children=new Map(),remaining=new Map(),order=[],walls=edges(p.room.points)
  for(const o of p.objects){
    const parents=[]
    if(o.support&&fitTop){
      const ids=o.support.ids
      check(Array.isArray(ids)&&ids.length&&new Set(ids).size===ids.length,'Neplatný seznam skříněk pod deskou.')
      for(const id of ids)if(index.has(id))parents.push(id)
    }
    if(o.link&&!o.wall){
      check(index.has(o.link.id),'Chybí vzor vazby.')
      parents.push(o.link.id)
    }
    if(!parents.length){order.push(o);continue}
    remaining.set(o,parents.length)
    for(const id of parents){
      if(!children.has(id))children.set(id,[])
      children.get(id).push(o)
    }
  }
  for(const parent of order)for(const child of children.get(parent.id)||[]){
    const count=remaining.get(child)-1
    remaining.set(child,count)
    if(!count)order.push(child)
  }
  check(order.length===p.objects.length,'Vazby tvoří kruh. Jednu vazbu odpojte.')
  for(const o of order){
    if(o.support&&fitTop)fitTop(o,p.objects,index)
    if(o.wall)attach(o,walls[o.wall.i],o.wall.offset)
    if(o.link){
      const b=index.get(o.link.id)
      if(o.followWidth&&o.link.mode!=='dock')o.w=b.w
      place(o,b,o.link.mode,o.link.gap)
    }
    if(o.fitRoof)fitRoof(o,p.room)
  }
}
export function rotateSet(list,ang) {
  const {cx,cy}=bounds(list.flatMap(outline))
  const ids=new Set(list.map(o=>o.id))
  for(const o of list){
    ;[o.x,o.y]=add([cx,cy],rotate([o.x-cx,o.y-cy],ang)).map(round)
    o.angle=(o.angle+ang)%360
    if(!ids.has(o.link?.id))delete o.link
    delete o.wall
  }
}
