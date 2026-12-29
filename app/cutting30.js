import {check} from './project.js'

const dim={x:'w',y:'d',z:'h'}
export const plane=t=>['x','y','z'].filter(a=>a!==t)
const eps=1e-7
// A guillotine split leaves two disjoint rectangles, accounting for the saw
// only where there is remaining material. Try both orientations for free grain.
export function cutList(parts,{width=2800,height=2070,kerf=3.2,margin=0,stocks={}}={}){
  check(Number.isFinite(margin)&&margin>=0&&margin*2<Math.min(width,height),'Ořez po obvodu je mimo rozměr desky.')
  check([width,height,kerf].every(Number.isFinite)&&Math.min(width,height)>0&&Math.max(width,height)<=100000&&kerf>=0&&kerf<=50,'Zkontrolujte formát desky a šířku řezu.')
  const pool=new Map(),sheets=[],skipped=[],reasons={}
  function skip(id,reason){skipped.push(id);reasons[id]=reason}
  for(const p of parts){
    const t=p.thicknessAxis,[a,b]=plane(t)
    if(p.axis||p.radius||!p.tilted&&p.profile?.some(([x,z])=>z<0||x<0||x>p.w+eps||z>p.h+eps)){
      skip(p.id,'Samostatné opracování profilu nebo tyče');continue
    }
    const w=p.rough[dim[a]],h=p.rough[dim[b]],thickness=p.rough[dim[t]]
    check([w,h,thickness].every(n=>Number.isFinite(n)&&n>0),'Neplatný polotovar '+p.id)
    const spec=Object.hasOwn(stocks,p.code)?stocks[p.code]:p.stock
    const W=spec?.width??width,H=spec?.height??height,m=spec?.margin??margin
    check([W,H,m].every(Number.isFinite)&&m>=0&&Math.min(W,H)>m*2&&Math.max(W,H)<=100000,'Neplatný formát nebo ořez · '+p.code)
    const key=JSON.stringify([p.code,p.material,p.decor,thickness,W,H,m])
    if(!pool.has(key))pool.set(key,[])
    const variants=[]
    if(p.grain!==b&&w<=W-2*m+eps&&h<=H-2*m+eps)variants.push([w,h,false])
    if((p.grain===b||(!p.grain&&p.rotate))&&h<=W-2*m+eps&&w<=H-2*m+eps)variants.push([h,w,true])
    if(!variants.length)skip(p.id,'Přesah formátu nebo nepřípustné otočení')
    else pool.get(key).push({p,variants,thickness,W,H,m,area:w*h,long:Math.max(w,h)})
  }
  for(const jobs of pool.values()){
    if(!jobs.length)continue
    const {W:width,H:height,m}=jobs[0],available=[]
    jobs.sort((a,b)=>b.long-a.long||b.area-a.area)
    for(const {p,variants,thickness} of jobs){
      let best
      for(let i=0;i<available.length;i++){
        const r=available[i]
        for(const [w,h,rotated] of variants){
          const dw=r.w-w,dh=r.h-h
          if(dw< -eps||dh< -eps)continue
          const score=r.w*r.h-w*h
          if(!best||score<best.score||score===best.score&&Math.min(dw,dh)<best.strip)
            best={i,w,h,rotated,score,strip:Math.min(dw,dh)}
        }
      }
      if(!best){
        const sheet={code:p.code,material:p.material,decor:p.decor,thickness,width,height,margin:m,utilization:0,placements:[]}
        sheets.push(sheet)
        const [w,h,rotated]=variants.reduce((a,b)=>Math.min(width-b[0],height-b[1])<Math.min(width-a[0],height-a[1])?b:a)
        best={i:available.length,w,h,rotated}
        available.push({sheet,x:m,y:m,w:width-2*m,h:height-2*m})
      }
      const {i,w,h,rotated}=best,[r]=available.splice(i,1)
      const {x,y,sheet}=r
      const dw=r.w-w-kerf,dh=r.h-h-kerf,vertical=dw*r.h>=dh*r.w
      sheet.placements.push({id:p.id,x,y,w,h,rotated,first:vertical?'x':'y'})
      sheet.utilization+=100*w*h/(width*height)
      if(dw>eps)available.push({sheet,x:x+w+kerf,y,w:dw,h:vertical?r.h:h})
      if(dh>eps)available.push({sheet,x,y:y+h+kerf,w:vertical?w:r.w,h:dh})
    }
  }
  return {kerf,width,height,sheets,skipped,reasons}
}
