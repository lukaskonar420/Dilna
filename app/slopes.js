import {heightOn,crown} from './geometry.js'
import {check,eps} from './project.js'

// The underside is the intersection of consecutive parallel offset lines.
// The mitre is shared between both boards. Dimensions are in local X/Z.
export function ceilingBoards(o){
  const p=crown(o),t=o.t
  const lines=p.slice(1).map(([x,z],i)=>{
    const [a,y]=p[i],k=(z-y)/(x-a)
    return {k,base:y-a*k-t*Math.hypot(1,k)}
  })
  const bottom=p.map(([x],i)=>{
    const cur=lines[i]||lines.at(-1),prev=lines[i-1]
    if(prev&&i<lines.length&&Math.abs(cur.k-prev.k)>1e-8)x=(prev.base-cur.base)/(cur.k-prev.k)
    return [x,cur.base+x*cur.k]
  })
  check(bottom.every(([x],i)=>!i||x>bottom[i-1][0]+eps),'Zlom střechy je příliš blízko hrany skříně. Změňte šířku, polohu nebo tloušťku.')
  const roof=x=>heightOn(p,x),under=x=>heightOn(bottom,x)
  const profile=(x,w,z,pts=bottom)=>{
    const chain=[[x,heightOn(pts,x)],...pts.filter(([a])=>a>x+eps&&a<x+w-eps),[x+w,heightOn(pts,x+w)]]
    const heights=chain.map(([a,v])=>v-z)
    return {profile:[[0,0],[w,0],...chain.reverse().map(([a,v])=>[a-x,v-z])],h:Math.max(...heights),min:Math.min(...heights)}
  }
  const cap=box=>{
    for(let i=0;i<lines.length;i++){
      const poly=[bottom[i],bottom[i+1],p[i+1],p[i]]
      const x=Math.min(...poly.map(a=>a[0])),z=Math.min(...poly.map(a=>a[1]))
      const w=Math.max(...poly.map(a=>a[0]))-x,h=Math.max(...poly.map(a=>a[1]))-z
      box(i?'cap'+i:'cap',x,z,w,h,poly.map(([a,b])=>[a-x,b-z]))
    }
  }
  return {roof,under,bottom,p,cap,profile}
}
