// The volume here is the material removed on the finished, local part. No
// screen, room, nesting or clamping transform belongs in this test.
import {dims,pointOnFace} from './machining30-model.js'
import {components31} from './components31.js'
import {edges,inside} from './geometry.js'

const axes=['x','y','z']
const tol=1e-8 // numeric noise in mm, not an allowance for the drill or a fit
const fix=x=>Number(x.toFixed(5)).toString().replace('.',',')
const stock=new Map()
for(const item of components31)if(item.kind==='hardware'&&item.code){
  if(!stock.has(item.code))stock.set(item.code,[])
  stock.get(item.code).push(item)
}

function removal(b,op){
  const {face,depth,u,v}=op
  const k=axes.indexOf(face[0])
  const p=pointOnFace(b,face,u,v)
  const lo=p.slice(),hi=p.slice()
  const r=op.kind==='drill'?op.diameter/2:0
  for(let i=0;i<3;i++){
    if(i===k){
      // Conservative cylindrical envelope including the point and the required web.
      const reach=depth+(op.through?0:(op.tip||0))
      if(face[1]==='+')lo[i]-=reach
      else hi[i]+=reach
    }else if(r){lo[i]-=r;hi[i]+=r}
    else if(op.edge){
      const size=b[dims[axes[i]]]
      lo[i]=0;hi[i]=size
      if(axes[i]===op.edge[0]){
        if(op.edge[1]==='+')lo[i]=size-op.width
        else hi[i]=op.width
      }
    }else if(op.side==='outer'){
      lo[i]=0;hi[i]=b[dims[axes[i]]]
    }else hi[i]+=i===(k===0?1:0)?op.width:op.height
  }
  return {op,k,p,r,lo,hi}
}
const distance=(x,a,b)=>Math.max(0,a-x,x-b)
function circleMeetsProfile(hole,area){
  const q=hole.p.filter((_,i)=>i!==area.k)
  const poly=area.op.points
  const removed=inside(q,poly)!==(area.op.side==='outer')
  return removed||edges(poly).some(({a,u,len})=>{
    const x=q[0]-a[0],y=q[1]-a[1]
    const t=Math.max(0,Math.min(len,x*u[0]+y*u[1]))
    return Math.hypot(x-u[0]*t,y-u[1]*t)<hole.r-tol
  })
}
function touches(a,b){
  // Axial overlap and transverse overlap are different. Two blind drills
  // meeting exactly at their flat ends also leave no separating material.
  for(let i=0;i<3;i++){
    const d=Math.min(a.hi[i],b.hi[i])-Math.max(a.lo[i],b.lo[i])
    if(d<=tol&&!(a.k===i&&b.k===i&&a.op.face!==b.op.face&&d>=-tol))return false
  }
  if(a.r&&b.r){
    if(a.k===b.k){
      let rr=0
      for(let i=0;i<3;i++)if(i!==a.k)rr+=(a.p[i]-b.p[i])**2
      return rr<(a.r+b.r-tol)**2
    }
    // Perpendicular cylinders. Project each circular cross-section onto
    // the shared transverse axis within the other cylinder's depth range.
    const z=3-a.k-b.k
    const reach=(c,g)=>Math.sqrt(Math.max(0,c.r**2-distance(c.p[g.k],g.lo[g.k],g.hi[g.k])**2))
    return Math.abs(a.p[z]-b.p[z])<reach(a,b)+reach(b,a)-tol
  }
  if(b.r)return touches(b,a)
  if(a.r){
    if(b.op.points&&a.k===b.k)return circleMeetsProfile(a,b)
    let rr=0
    for(let i=0;i<3;i++)if(i!==a.k)rr+=distance(a.p[i],b.lo[i],b.hi[i])**2
    return rr<(a.r-tol)**2
  }
  return true
}

function intendedCam(a,b,types){
  if(!a.jointId||a.jointId!==b.jointId||a.mate!==b.mate||types.get(a.jointId)!=='cam')return false
  return a.face[0]!==b.face[0]&&a.station===b.station&&a.kind==='drill'&&b.kind==='drill'&&a.diameter!==b.diameter
}

export function remainingMaterial(b,features,types=new Map()){
  const ops=features.operations
  if(!ops.length)return []
  const issues=[]
  function notify(op,message,field='depth'){
    issues.push({message,field,source:op.source,operation:op.id,jointId:op.jointId,fitting:op.fitting,hole:op.hole,blocking:true})
  }
  let web=0
  const cutters=[]
  for(const op of ops){
    if(op.fitting!=null&&!op.jointId){
      const h=features.hardware[op.fitting],known=stock.get(h?.code)
      const variants=known?.filter(c=>!h.manufacturer||c.brand===h.manufacturer)
      if(variants?.length&&variants.every(c=>c.holes.length&&!c.holes.some(q=>Number(q.diameter)===op.diameter))){
        notify(op,'Kód '+h.code+' neodpovídá vrtání Ø'+fix(op.diameter)+' mm. Zvolte jinou součást nebo vlastní předpis.','diameter')
      }
    }
    if(!op.through&&op.kind==='drill'){
      if(op.web>web)web=op.web
      const d=b[dims[op.face[0]]]-op.depth-(op.tip||0)
      if(d<(op.web||0)-tol)notify(op,'Po vrtání včetně hrotu zbývá '+fix(d)+' mm. Zkraťte vrtání nebo změňte nástroj.')
    }
    cutters.push(removal(b,op))
  }
  if(cutters.length<2)return issues
  // Sweep along the longest dimension of a panel, so repeated rows of
  // thousands of shelf bores need no quadratic all-to-all distance check.
  const axis=b.w>=b.d&&b.w>=b.h?0:b.d>=b.h?1:2
  cutters.sort((a,b)=>a.lo[axis]-b.lo[axis])
  for(let i=0;i<cutters.length;i++){
    const a=cutters[i]
    for(let j=i+1;j<cutters.length;j++){
      const c=cutters[j]
      if(c.lo[axis]>a.hi[axis]+web+tol)break
      if(web&&a.k===c.k&&a.r&&c.r&&a.op.face!==c.op.face){
        const left=b[dims[a.op.face[0]]]-a.op.depth-c.op.depth-(a.op.tip||0)-(c.op.tip||0)
        if(left>tol&&left+tol<Math.max(a.op.web||0,c.op.web||0)&&
          Math.hypot(a.op.u-c.op.u,a.op.v-c.op.v)<a.r+c.r-tol){
          notify(a.op,'Mezi protilehlými vrty zbývá jen '+fix(left)+' mm. Zkraťte vrtání nebo posuňte jednu řadu.')
        }
      }
      if(!touches(a,c)||intendedCam(a.op,c.op,types))continue
      const x=a.op,y=c.op
      const context=x.face.toUpperCase()+' × '+y.face.toUpperCase()+' · '
      const ref=x.jointId?y:x
      if(a.r&&c.r&&a.k===c.k&&x.face!==y.face&&!x.through&&!y.through){
        const excess=x.depth+y.depth+(x.tip||0)+(y.tip||0)-b[dims[x.face[0]]]
        notify(ref,context+'vrtání z obou stran se potká o '+fix(Math.max(0,excess))+' mm. Změňte hloubku nebo přesuňte jednu řadu.')
      }else if((x.jointId||y.jointId)&&(!a.r||!c.r)){
        notify(ref,context+'vybrání zasahuje do uložení spoje. Posuňte drážku nebo změňte polohu spoje.')
      }else if(a.r&&c.r&&a.k===c.k&&x.face===y.face&&
        x.stepGroup&&x.stepGroup===y.stepGroup&&x.u===y.u&&x.v===y.v&&
        (x.depth-y.depth)*(x.diameter-y.diameter)<0){
        continue
      }else{
        const uncertain=x.edge||y.edge||x.points||y.points
        notify(ref,context+(uncertain?'nelze vyloučit průnik s profilem. Ověřte obrys a upravte operace.':
          'obrábění se překrývá. Ověřte polohu a hloubku obou operací.'))
      }
      if(issues.length>=32)return issues
    }
  }
  return issues
}
export function attachIssues(b,f,types){
  const defects=remainingMaterial(b,f,types)
  for(const message of f.warnings)if(message.startsWith('MOVENTO '))defects.push({message,blocking:true,field:'d'})
  if(defects.length){
    f.issues=[...(f.issues||[]),...defects]
    f.warnings=[...new Set([...f.warnings,...defects.map(x=>x.message)])]
  }
}
