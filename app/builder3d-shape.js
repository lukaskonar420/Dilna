// Construction-only geometry, in millimetres. Never writes back to the
// recipe or manufacturing data. One mesh and one outline per finished piece,
// regardless of how many drillings belong to a row.
import * as T from './three/build/three.module.js'
import {xyz,unit,local,axes,faceLabels} from './builder3d-model.js'
import {pointOnFace,faceFrame} from './machining30-model.js'

const eps=.00001
const vec=([u,v])=>new T.Vector2(u,v)
const normal=f=>unit[f[0]].clone().multiplyScalar(f[1]==='+'?1:-1)
const opposite=f=>f[0]+(f[1]==='+'?'-':'+')
const sideOp=op=>op.kind==='round'||op.kind==='chamfer'
const circles=new Map()
const pt=(b,f,p,t=0)=>xyz(...pointOnFace(b,f,p[0],p[1],t))
function flat(f,p){
  const c=local(p)
  c.splice(axes.indexOf(f[0]),1)
  return c
}
function boundary(b,f){
  const {width:w,height:h}=faceFrame(b,f)
  return (f[0]==='z'&&b.plan)||(f[0]==='y'&&b.profile)||[[0,0],[w,0],[w,h],[0,h]]
}
export function operationPath(op){
  if(sideOp(op))return [[op.u,op.v],op.end]
  if(op.kind==='drill'){
    const r=op.diameter/2
    const n=r<7?24:r<25?40:64
    if(!circles.has(n))circles.set(n,Array.from({length:n},(_,i)=>[Math.cos(i*2*Math.PI/n),Math.sin(i*2*Math.PI/n)]))
    return circles.get(n).map(([x,y])=>[op.u+r*x,op.v+r*y])
  }
  if(op.points?.length)return op.points
  const {u,v,width:w,height:h}=op
  return [[u,v],[u+w,v],[u+w,v+h],[u,v+h]]
}
function addLoop(lines,path,closed=true){
  for(let i=closed?0:1;i<path.length;i++){
    const a=path[(i+path.length-1)%path.length],b=path[i]
    lines.push(a.x,a.y,a.z,b.x,b.y,b.z)
  }
}
function output(vertices){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  return g
}
function ccw(start,end,n){
  const axis=new T.Vector3(),cross=new T.Vector3()
  for(let i=0;i<start.length;i++)axis.add(cross.crossVectors(start[i],start[(i+1)%start.length]))
  if(axis.dot(n)>=0)return [start,end]
  return [start.slice().reverse(),end.slice().reverse()]
}
function profileStock(b,axis){
  const face=axis+'+',n=normal(face),path=boundary(b,face)
  const [a,c]=ccw(path.map(p=>pt(b,face,p)),path.map(p=>pt(b,axis+'-',p)),n)
  const result=[]
  const triangles=T.ShapeUtils.triangulateShape(a.map(p=>vec(flat(face,p))),[])
  for(const indices of triangles){
    result.push({poly:indices.map(i=>a[i]),n},{poly:indices.map(i=>c[i]),n:normal(axis+'-')})
  }
  for(let i=0;i<a.length;i++){
    const j=(i+1)%a.length
    result.push({poly:[a[i],a[j],c[j],c[i]],n:a[j].clone().sub(a[i]).cross(n).normalize()})
  }
  return result
}

// Clip convex stock against the bevel plane, or against the planes of the
// circular section. Each new face retains its operation for hit testing.
function shave(faces,plane,op){
  const cut=[],next=[]
  for(const face of faces){
    const poly=face.poly,out=[]
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length]
      const da=plane.distanceToPoint(a),db=plane.distanceToPoint(b)
      if(da<=eps)out.push(a)
      if(Math.abs(da)<=eps)cut.push(a)
      if(da>eps&&db< -eps||db>eps&&da< -eps){
        const p=a.clone().lerp(b,da/(da-db))
        out.push(p);cut.push(p)
      }
    }
    if(out.length>=3)next.push({...face,poly:out})
  }
  const polygon=cut.filter((p,i)=>cut.findIndex(a=>a.distanceToSquared(p)<eps*eps)===i)
  if(polygon.length>=3){
    const center=polygon.reduce((a,p)=>a.add(p),new T.Vector3()).divideScalar(polygon.length)
    const u=polygon[0].clone().sub(center).normalize(),v=plane.normal.clone().cross(u)
    const angle=p=>Math.atan2(p.clone().sub(center).dot(v),p.clone().sub(center).dot(u))
    polygon.sort((a,b)=>angle(a)-angle(b))
    next.push({op,poly:polygon,n:plane.normal})
  }
  return next
}
function bevel(b,faces,op){
  const a=pt(b,op.face,[op.u,op.v]),edge=normal(op.edge),face=normal(op.face)
  const n=op.kind==='chamfer'?1:12
  const arc=i=>{
    const t=i*Math.PI/(2*n)
    return a.clone().addScaledVector(edge,-op.width*(1-Math.sin(t))).addScaledVector(face,-op.depth*(1-Math.cos(t)))
  }
  for(let i=0;i<n;i++){
    const p=arc(i),d=arc(i+1).sub(p)
    const dir=face.clone().multiplyScalar(d.dot(edge)).addScaledVector(edge,-d.dot(face)).normalize()
    faces=shave(faces,new T.Plane().setFromNormalAndCoplanarPoint(dir,p),op)
  }
  return faces
}

// Intersecting cutters and open slots need more than a hole in a planar
// triangulation. Split the surfaces into convex fragments, keeping the parts
// outside all cutter volumes. Restrict this path to bounded workloads. Large
// arrays use the faster cap triangulation above and an outline if necessary.
function partition(poly,plane){
  const inside=[],outside=[]
  const dist=poly.map(p=>plane.distanceToPoint(p))
  if(dist.every(d=>d<=eps))return [poly,[]]
  if(dist.every(d=>d>=-eps))return [[],poly]
  for(let i=0;i<poly.length;i++){
    const j=(i+1)%poly.length,a=poly[i],b=poly[j]
    if(dist[i]<=eps)inside.push(a)
    if(dist[i]>=-eps)outside.push(a)
    if(dist[i]>eps&&dist[j]<-eps||dist[j]>eps&&dist[i]<-eps){
      const p=a.clone().lerp(b,dist[i]/(dist[i]-dist[j]))
      inside.push(p);outside.push(p)
    }
  }
  return [inside,outside]
}
const planeAt=(p,n)=>new T.Plane().setFromNormalAndCoplanarPoint(n,p)
function cavity(b,op){
  const n=normal(op.face),outside=op.side==='outer'
  const path=operationPath(op),rim=outside?boundary(b,op.face):path
  const tris=T.ShapeUtils.triangulateShape(rim.map(vec),outside?[path.map(vec)]:[])
  const planar=outside?rim.concat(path):path
  const polygons=[]
  const wall=(p,q)=>n.clone().cross(q.clone().sub(p)).normalize()
  const top=planar.map(p=>pt(b,op.face,p)),bottom=planar.map(p=>pt(b,op.face,p,op.depth))
  const [a,c]=ccw(top.slice(outside?rim.length:0),bottom.slice(outside?rim.length:0),n)
  let convex=!outside
  for(let i=0;i<a.length;i++){
    const j=(i+1)%a.length,next=(i+2)%a.length
    const dir=wall(a[i],a[j])
    if(dir.dot(a[next].clone().sub(a[j]))< -eps)convex=false
    polygons.push({poly:[a[i],a[j],c[j],c[i]],n:outside?dir.negate():dir,op})
  }
  if(!op.through)for(const indices of tris)polygons.push({poly:indices.map(i=>bottom[i]),n,op})
  function volume(ring){
    const planes=[planeAt(a[0],n),planeAt(c[0],n.clone().negate())]
    for(let i=0;i<ring.length;i++){
      const p=ring[i],q=ring[(i+1)%ring.length]
      planes.push(planeAt(p,wall(p,q).negate()))
    }
    return planes
  }
  const volumes=convex?[volume(a)]:tris.map(indices=>{
    const points=indices.map(i=>top[i])
    return volume(ccw(points,points,n)[0])
  })
  return {polygons,volumes,op,bounds:new T.Box3().setFromPoints(top.concat(bottom))}
}
function fragments(b,stock,operations,profile){
  const cutters=operations.filter(op=>!sideOp(op))
  if(cutters.length>48||cutters.reduce((n,op)=>n+operationPath(op).length,0)>850)return null
  const paths=cutters.map(op=>cavity(b,op))
  const sides=stock.map(s=>planeAt(s.poly[0],s.n))
  const boundsOfSides=profile&&stock.map(s=>new T.Box3().setFromPoints(s.poly).expandByScalar(eps))
  const final=[]
  let budget=180000
  for(const s of stock.concat(...paths.map(c=>c.polygons))){
    const owner=paths.findIndex(c=>c.op===s.op)
    let remaining=s.poly
    if(owner!==-1)for(const [i,plane] of sides.entries()){
      if(profile){
        // The resolver already guarantees that each cutter on a profiled
        // panel is within its actual outline. The outline may be concave:
        // applying the infinite half-spaces of all sides would erase pockets
        // on either arm of an L-shaped panel. Drop only coincident walls.
        if(remaining.every(p=>Math.abs(plane.distanceToPoint(p))<eps&&boundsOfSides[i].containsPoint(p))){
          remaining=[];break
        }
        continue
      }
      if(remaining.every(p=>Math.abs(plane.distanceToPoint(p))<eps)){remaining=[];break}
      ;[remaining]=partition(remaining,plane)
      if(remaining.length<3)break
    }
    if(remaining.length<3)continue
    const bounds=new T.Box3().setFromPoints(remaining)
    let polys=[remaining]
    for(let j=0;j<paths.length;j++){
      if(j===owner||!paths[j].bounds.intersectsBox(bounds))continue
      for(const volume of paths[j].volumes){
        const kept=[]
        for(let polygon of polys){
          if((budget-=volume.length)<0)return null
          // A common floor of two intersecting pockets is kept exactly once.
          const shared=owner>=0&&owner<j&&volume.some(plane=>plane.normal.dot(s.n)<-1+eps&&polygon.every(p=>Math.abs(plane.distanceToPoint(p))<eps))
          if(shared||volume.some(plane=>polygon.every(p=>plane.distanceToPoint(p)>eps))){
            kept.push(polygon);continue
          }
          for(const plane of volume){
            const [inside,outside]=partition(polygon,plane)
            if(outside.length>=3)kept.push(outside)
            polygon=inside
            if(polygon.length<3)break
          }
        }
        polys=kept
      }
    }
    for(const poly of polys)final.push({...s,poly})
  }
  return final
}

// Unlike EdgesGeometry, this handles T-junctions where one clipped polygon
// has a single edge and its neighbours have several collinear sub-edges.
function clippedEdges(faces,paths=[],vertices=[]){
  const lines=new Map()
  // The wall boundary is already known while building disjoint cuts.
  // Emit its exact edges, avoiding a second hash of all drill triangles.
  for(const {op,start,end} of paths){
    if(sideOp(op))continue
    if(!op.through)addLoop(vertices,end)
    if(op.kind!=='drill')for(let i=0;i<end.length;i++){
      vertices.push(start[i].x,start[i].y,start[i].z,end[i].x,end[i].y,end[i].z)
    }
  }
  for(const {poly,n} of faces)for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],axis=b.clone().sub(a)
    if(axis.length()<eps)continue
    axis.normalize()
    if((Math.abs(axis.x)>eps?axis.x:Math.abs(axis.y)>eps?axis.y:axis.z)<0)axis.negate()
    const origin=a.clone().addScaledVector(axis,-axis.dot(a))
    const key=[...axis.toArray(),...origin.toArray()].map(x=>Math.round(x/eps)).join(':')
    if(!lines.has(key))lines.set(key,{axis,origin,spans:[]})
    const {spans}=lines.get(key)
    const start=axis.dot(a),end=axis.dot(b)
    spans.push({n,start:Math.min(start,end),end:Math.max(start,end)})
  }
  for(const {axis,origin,spans} of lines.values()){
    const sorted=spans.flatMap(s=>[s.start,s.end]).sort((a,b)=>a-b)
    for(let i=1;i<sorted.length;i++){
      const a=sorted[i-1],b=sorted[i]
      if(b-a<eps)continue
      const middle=(a+b)/2
      const visible=spans.filter(s=>s.start<=middle&&s.end>=middle)
      if(!visible.length||visible.length>1&&visible.every(s=>s.n.dot(visible[0].n)>.91))continue
      vertices.push(...origin.clone().addScaledVector(axis,a).toArray(),...origin.clone().addScaledVector(axis,b).toArray())
    }
  }
  return output(vertices)
}

// Edge bore + cam housing form an intentional intersecting pair. Clipping a
// whole sheet with dozens of these pairs used to exhaust the boolean budget.
// Triangulate each stock face once and clip only the inner walls of each
// independent pair. Translational repeats reuse the clipped surfaces.
function crossDrills(b,ops,preview){
  if(ops.length<2||ops.some(op=>op.kind!=='drill')||ops.every(op=>op.face[0]===ops[0].face[0]))return
  const rows=[],pairs=[]
  for(const op of ops){
    const r=op.diameter/2,{width,height}=faceFrame(b,op.face)
    if(Math.min(op.u,op.v,width-op.u,height-op.v)<=r+eps)return
    const a=pt(b,op.face,[op.u-r,op.v-r])
    const c=pt(b,op.face,[op.u+r,op.v+r],op.depth)
    const box=new T.Box3().setFromPoints([a,c]).expandByScalar(-eps/2)
    const row={op,box,origin:a}
    for(const other of rows){
      if(!other.box.intersectsBox(box))continue
      const prev=other.op
      if(prev.face[0]===op.face[0]){
        if(Math.hypot(prev.u-op.u,prev.v-op.v)>=(op.diameter+prev.diameter)/2-eps)continue
        return
      }
      if(row.paired||other.paired||op.through||prev.through)return
      row.paired=other.paired=true
      pairs.push([other,row])
    }
    rows.push(row)
  }
  const cuts=new Map(),cache=new Map(),seams=[]
  const keyOf=op=>[op.face,op.diameter,op.depth]
  for(const [a,c] of pairs){
    const offset=c.origin.clone().sub(a.origin)
    const key=JSON.stringify([keyOf(a.op),keyOf(c.op),offset.toArray().map(n=>Math.round(n/eps))])
    if(!cache.has(key)){
      const faces=fragments(b,[],[a.op,c.op])
      if(!faces)return
      const edges=preview?clippedEdges(faces):null
      cache.set(key,{origin:a.origin,first:faces.filter(s=>s.op===a.op),second:faces.filter(s=>s.op===c.op),
        lines:edges?.attributes.position.array})
      edges?.dispose()
    }
    const {origin,first,second,lines}=cache.get(key)
    const delta=a.origin.clone().sub(origin)
    cuts.set(a.op,{faces:first,delta})
    cuts.set(c.op,{faces:second,delta})
    if(preview)for(let k=0;k<lines.length;k+=3)
      seams.push(lines[k]+delta.x,lines[k+1]+delta.y,lines[k+2]+delta.z)
  }
  return {cuts,seams}
}

// Triangulate each cap only once. The drill wall and a blind bottom are
// separate surfaces, avoiding overlapping faces and depth-buffer shimmer.
// Where intersecting tool paths require a boolean solid, display outlines
// instead of allowing an invalid triangulation to erase a panel.
export function machineGeometry(b,operations,{preview=true}={}){
  if(!operations?.length||b.axis)return null
  let profile=b.plan?'z':b.profile?'y':''
  if(profile){
    const f=profile+'+',{width,height}=faceFrame(b,f)
    if(Math.abs(Math.abs(T.ShapeUtils.area(boundary(b,f).map(vec)))-width*height)<1e-7)profile=''
  }
  const verts=[],ranges=[],outlines=[],boxes=[],paths=[],targets=[],targetRanges=[]
  let stock=Object.keys(faceLabels).filter(f=>!profile||f[0]===profile)
    .map(f=>({f,n:normal(f),poly:boundary(b,f).map(p=>pt(b,f,p)),holes:[]}))
  let fallback=false
  function tri(p,q,r,n){
    if(n&&q.clone().sub(p).cross(r.clone().sub(p)).dot(n)<0)[q,r]=[r,q]
    verts.push(p.x,p.y,p.z,q.x,q.y,q.z,r.x,r.y,r.z)
  }
  function cap(f,outline,holes,n,t=0){
    const tris=T.ShapeUtils.triangulateShape(outline.map(vec),holes.map(r=>r.map(vec)))
    const ps=outline.concat(...holes).map(p=>pt(b,f,p,t))
    for(const [a,c,d] of tris)tri(ps[a],ps[c],ps[d],n)
  }
  function walls(start,end,n){
    ;[start,end]=ccw(start,end,n)
    for(let i=0;i<start.length;i++){
      const j=(i+1)%start.length
      tri(start[i],start[j],end[j]);tri(start[i],end[j],end[i])
    }
  }
  for(const op of operations)if(sideOp(op)&&!profile)stock=bevel(b,stock,op)
  const byFace=new Map(stock.filter(a=>a.f).map(a=>[a.f,a]))
  const pairs=!profile&&crossDrills(b,operations,preview)
  for(const op of operations){
    const f=op.face,path=operationPath(op),start=path.map(p=>pt(b,f,p)),end=path.map(p=>pt(b,f,p,op.depth))
    if(sideOp(op)){
      if(!preview)continue
      const rail=start.map(p=>p.clone().addScaledVector(normal(op.edge),-op.width))
      addLoop(outlines,rail,false);addLoop(outlines,end,false)
      paths.push({op,start:rail,end})
      continue
    }
    const box=new T.Box3().setFromPoints(start.concat(end))
    if(preview){
      paths.push({op,start,end,box})
      addLoop(outlines,start)
      if(op.through)addLoop(outlines,end)
    }
    // Keep an unrendered pick surface over an opening: a ray through the
    // centre of a through-drill otherwise selects the next panel behind it.
    if(preview&&op.side!=='outer'){
      const first=targets.length/9
      function target(a,c,d){
        targets.push(a.x,a.y,a.z,c.x,c.y,c.z,d.x,d.y,d.z)
      }
      if(op.kind==='drill'){
        for(let i=2;i<path.length;i++){
          target(start[0],start[i-1],start[i])
          if(op.through)target(end[0],end[i-1],end[i])
        }
      }else for(const [a,c,d] of T.ShapeUtils.triangulateShape(path.map(vec),[])){
        target(start[a],start[c],start[d])
        if(op.through)target(end[a],end[c],end[d])
      }
      targetRanges.push({first,last:targets.length/9,op})
    }
    const front=byFace.get(f),back=byFace.get(opposite(f))
    const inset=box.clone().expandByScalar(-eps)
    const hit=!pairs&&boxes.some(other=>other.intersectsBox(inset))
    const pocket=op.kind==='contour'&&op.side==='outer'
    const {width,height}=faceFrame(b,f)
    const perimeter=path.some(([u,v])=>Math.min(u,v,width-u,height-v)<eps)
    if(hit||!front||!back||pocket||perimeter||stock.some(a=>a.op&&start.concat(end).some(p=>a.n.dot(p.clone().sub(a.poly[0]))>eps))){
      fallback=true
      continue
    }
    if(!pairs)boxes.push(box)
    front.holes.push(path)
    if(op.through)back.holes.push(path)
    const first=verts.length/9
    const pair=pairs&&pairs.cuts.get(op)
    if(pair){
      for(const {poly,n} of pair.faces){
        const shifted=poly.map(p=>p.clone().add(pair.delta))
        for(let i=2;i<shifted.length;i++)tri(shifted[0],shifted[i-1],shifted[i],n)
      }
      if(preview)ranges.push({first,last:verts.length/9,op})
      continue
    }
    walls(start,end,normal(f))
    if(!op.through){
      if(op.kind==='drill'){
        const n=normal(f)
        for(let i=2;i<end.length;i++)tri(end[0],end[i-1],end[i],n)
      }else cap(f,path,[],normal(f),op.depth)
    }
    if(preview)ranges.push({first,last:verts.length/9,op})
  }
  const clipped=fallback&&fragments(b,profile?profileStock(b,profile):stock,operations,profile)
  if(clipped){
    verts.length=0;ranges.length=0
    fallback=false
  }else if(profile){
    const f=profile+'-'
    const ring=boundary(b,f)
    walls(ring.map(p=>pt(b,f,p)),ring.map(p=>pt(b,opposite(f),p)),normal(opposite(f)))
  }
  for(const s of clipped||stock){
    if(s.op||clipped){
      const first=verts.length/9
      for(let i=2;i<s.poly.length;i++)tri(s.poly[0],s.poly[i-1],s.poly[i],s.n)
      if(preview&&s.op)ranges.push({first,last:verts.length/9,op:s.op})
    }else cap(s.f,s.poly.map(p=>flat(s.f,p)),s.holes,s.n)
  }
  const geometry=output(verts)
  geometry.computeVertexNormals()
  if(!preview)return {geometry,fallback}
  const edges=clipped?clippedEdges(clipped):clippedEdges(profile?profileStock(b,profile):stock,
    pairs?.cuts.size?paths.filter(p=>!pairs.cuts.has(p.op)):paths,pairs?.seams)
  return {geometry,ranges,paths,outlines:output(outlines),fallback,edges,
    targets:targets.length?output(targets):null,targetRanges}
}

// A coloured face for each strip, plus a thin contrasting boundary. Keep
// it on the stock plane with polygon offset so 0.4 mm tape is still legible.
export function bandGeometry(b,bands,machined){
  if(!bands?.length)return null
  const verts=[],colors=[],lines=[]
  for(const band of bands){
    if(!(band.thickness>0))continue
    const c=new T.Color(/^#[0-9a-f]{6}$/i.test(band.color)?band.color:'#4eaea6')
    if(machined){
      // Reuse only the triangles left on the finished edge. A solid strip
      // must not cover an edge drilling or protrude past a rounded corner.
      const positions=machined.attributes.position
      const plane=planeAt(pt(b,band.edge,[0,0]),normal(band.edge))
      const tri=[new T.Vector3(),new T.Vector3(),new T.Vector3()]
      for(let i=0;i<positions.count;i+=3){
        if(!tri.every((p,j)=>Math.abs(plane.distanceToPoint(p.fromBufferAttribute(positions,i+j)))<.005))continue
        for(const p of tri){verts.push(p.x,p.y,p.z);colors.push(c.r,c.g,c.b)}
      }
    }else{
      const poly=boundary(b,band.edge).map(p=>pt(b,band.edge,p))
      for(const i of [0,1,2,2,3,0]){
        verts.push(...poly[i].toArray());colors.push(c.r,c.g,c.b)
      }
      addLoop(lines,poly)
    }
  }
  if(!verts.length)return null
  const geometry=output(verts)
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  return {geometry,outline:machined?new T.EdgesGeometry(geometry,25):output(lines)}
}

export function operationNear(shape,index,p,tolerance){
  if(!shape)return
  const range=shape.ranges.find(r=>r.first<=index&&r.last>index)
  if(range)return range.op
  const line=new T.Line3(),nearest=new T.Vector3()
  let distance=tolerance**2,hit
  for(const {start,end,op,box} of shape.paths){
    if(box&&box.distanceToPoint(p)>tolerance)continue
    for(const ring of op.through||sideOp(op)?[start,end]:[start]){
      for(let i=0;i<ring.length;i++){
        line.set(ring[i],ring[(i+1)%ring.length]).closestPointToPoint(p,true,nearest)
        const d=nearest.distanceToSquared(p)
        if(d<distance){distance=d;hit=op}
      }
    }
  }
  return hit
}
