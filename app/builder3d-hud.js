import {axes,unit,xyz,dimensions,mm,faceLabels} from './builder3d-model.js'
import {faceFrame,pointOnFace,kinds30} from './machining30-model.js'

const colors={x:'#ff8d7e',y:'#74d7a4',z:'#81bbff'}
const axisName=k=>k.toUpperCase()
export const num=n=>String(mm(n)).replace('.',',')
export const dimText=b=>[b.w,b.h,b.d].map(num).join(' × ')+' mm'
const accent='#ffca85',aqua='#75e6de'
function paint(ctx,points,color,width=1,fill=''){
  if(!points.length||points.some(p=>!Number.isFinite(p.x+p.y)||p.z>1||p.z< -1))return
  ctx.beginPath()
  for(const p of points)ctx.lineTo(p.x,p.y)
  if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
}
function dot(ctx,p,r,fill,stroke='#191e26'){
  ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2)
  ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke()
}
function label(ctx,p,text,color){
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='600 11px "Segoe UI", sans-serif'
  ctx.fillStyle=color;ctx.fillText(text,p.x,p.y)
}
const offset=(p,d,k)=>({x:p.x+d.x*k,y:p.y+d.y*k})
function axesWidget(ctx,rig){
  const center={x:rig.w-45,y:rig.w<440?128:91}
  const directions=axes.map(key=>({key,x:rig.right.dot(unit[key]),y:-rig.up.dot(unit[key]),depth:rig.out.dot(unit[key])}))
  for(const d of directions.sort((a,b)=>a.depth-b.depth)){
    const color=colors[d.key]
    paint(ctx,[offset(center,d,-15),center],color+'55',1)
    paint(ctx,[center,offset(center,d,22)],color,1.8)
    const pos=offset(center,d,28)
    dot(ctx,pos,8,'#202732',color)
    label(ctx,pos,axisName(d.key),color)
  }
}
export function hitDescription(hit,count){
  const detail=hit.operation?kinds30[hit.kind]:hit.corner?'Roh':hit.adjacent?'Hrana':''
  const face=faceLabels[hit.face]+' '+axisName(hit.face)
  const tail=count>1?' · Alt '+(hit.index+1)+'/'+count:''
  return [detail,face,'U '+num(hit.u)+'  V '+num(hit.v)+' mm'].filter(Boolean).join(' · ')+tail
}
function highlight(ctx,rig,record,hit,picking){
  const {group,b}=record
  const project=p=>rig.screen(p.clone().applyMatrix4(group.matrixWorld))
  const point=project(xyz(...hit.point))
  if(hit.operation){
    const path=record.shape?.paths[hit.opIndex]||record.shape?.paths.find(path=>path.op.id===hit.operation)
    if(path){
      for(const pathPoints of [path.start,path.end]){
        paint(ctx,pathPoints.map(project),aqua,2.1,pathPoints.length>2?'#64eee433':'')
      }
      return
    }
  }
  if(hit.corner&&!picking){
    dot(ctx,project(xyz(...hit.corner)),5,accent)
    return
  }
  const edge=picking==='edge'?hit.edge:hit.adjacent
  const face=picking==='edge'?hit.edge:hit.face
  const {u,width:w,height:h}=faceFrame(b,face)
  const screen=([x,y])=>project(xyz(...pointOnFace(b,face,x,y)))
  if(edge&&picking!=='op'&&face!==edge&&!b.plan&&!b.profile&&!b.axis){
    const high=edge[1]==='+',x=high?w:0,y=high?h:0
    const line=edge[0]===u?[[x,0],[x,h]]:[[0,y],[w,y]]
    paint(ctx,line.map(screen),accent,3)
  }else if(!b.axis&&(picking==='edge'||picking==='op'||!record.shape)){
    const ring=face[0]==='z'&&b.plan||face[0]==='y'&&b.profile||[[0,0],[w,0],[w,h],[0,h]]
    if(!b.profile&&!b.plan||ring===b.profile||ring===b.plan){
      paint(ctx,ring.map(screen),picking==='edge'?aqua:accent,picking==='edge'?2:1,picking==='edge'?'#65e2d844':'#ffce821a')
    }
  }
  if(picking==='op'){
    paint(ctx,[{x:point.x-9,y:point.y},{x:point.x+9,y:point.y}],aqua,1.4)
    paint(ctx,[{x:point.x,y:point.y-9},{x:point.x,y:point.y+9}],aqua,1.4)
    dot(ctx,point,3,aqua)
  }
}
function dimension(ctx,a,b,text,distance){
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)
  if(len<65||a.z< -1||b.z< -1||a.z>1||b.z>1)return
  const d={x:-dy/len,y:dx/len}
  const p=offset(a,d,distance),q=offset(b,d,distance)
  const center={x:(p.x+q.x)/2,y:(p.y+q.y)/2}
  const color='#d7e5f4'
  paint(ctx,[offset(a,d,Math.sign(distance)*4),offset(p,d,Math.sign(distance)*4)],color+'a0')
  paint(ctx,[offset(b,d,Math.sign(distance)*4),offset(q,d,Math.sign(distance)*4)],color+'a0')
  paint(ctx,[p,q],color+'c0')
  for(const {x,y} of [p,q])paint(ctx,[{x:x-3,y:y+3},{x:x+3,y:y-3}],color,1.4)
  ctx.fillStyle='#1b2129'
  ctx.beginPath();ctx.roundRect(center.x-text.length*3.3-4,center.y-9,text.length*6.6+8,18,4);ctx.fill()
  label(ctx,center,text,color)
}
function dimensionsOf(ctx,rig,record){
  const {group,b}=record
  const p=(x,y,z)=>rig.screen(xyz(x,y,z).applyMatrix4(group.matrixWorld))
  const center=p(b.w/2,b.d/2,b.h/2)
  const pairs=[[[b.w,0,0],b.w],[[0,b.d,0],b.d],[[0,0,b.h],b.h]]
  for(const [i,[delta,len]] of pairs.entries()){
    // Choose the visible silhouette on the outside of the part for each
    // dimension. Prefer the lower width/depth and right-hand height.
    const candidates=[]
    for(const x of [0,b.w])for(const y of [0,b.d])for(const z of [0,b.h]){
      if([x,y,z][i]!==0)continue
      const a=p(x,y,z),c=p(x+delta[0],y+delta[1],z+delta[2])
      const dx=c.x-a.x,dy=c.y-a.y
      const dist=((a.y-center.y)*dx-(a.x-center.x)*dy)/(Math.hypot(dx,dy)||1)
      const score=Math.abs(dist)+.2*(i===2?a.x-center.x:a.y-center.y)
      candidates.push({a,c,dist,score})
    }
    const {a,c,dist}=candidates.sort((a,b)=>b.score-a.score)[0]
    dimension(ctx,a,c,num(len),dist<0?-20:20)
  }
}
export function paintHud(ctx,rig,{active,tool,axis,hit,hover,picking,locked,measure,drag}){
  ctx.clearRect(0,0,rig.w,rig.h)
  const handles=[]
  ctx.lineCap=ctx.lineJoin='round'
  if(rig.w>230&&rig.h>240)axesWidget(ctx,rig)
  if(hover&&hit&&!drag)highlight(ctx,rig,hover,hit,picking)
  if(!active)return handles
  if(measure&&!drag)dimensionsOf(ctx,rig,active)
  if(locked||tool==='select'||picking)return handles
  const center=dimensions(active.b).multiplyScalar(.5).applyMatrix4(active.group.matrixWorld)
  const p=rig.screen(center)
  if(p.z< -1||p.z>1)return handles
  if(tool==='turn'){
    ctx.beginPath();ctx.arc(p.x,p.y,51,0,Math.PI*2)
    ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.stroke()
    dot(ctx,{x:p.x+51,y:p.y},6,accent)
    handles.push({key:'z',ring:true,p})
  }else{
    for(const key of axes){
      const dir=unit[key].clone()
      if(tool==='size')dir.applyQuaternion(active.group.quaternion)
      const d=rig.axis(center,dir)
      if(d.axial)continue
      const color=colors[key]
      const end=offset(p,d,54),tip=offset(p,d,72)
      paint(ctx,[p,end],'#17202b',5)
      paint(ctx,[p,end],color,axis===key?3.5:2)
      if(tool==='size'){
        ctx.fillStyle=color;ctx.fillRect(end.x-5,end.y-5,10,10)
      }else{
        const orth={x:-d.y,y:d.x},back=offset(end,d,-11)
        paint(ctx,[offset(back,orth,4),end,offset(back,orth,-4)],color,1,color)
      }
      dot(ctx,tip,10,key===axis?color:'#202732',color)
      label(ctx,tip,axisName(key),key===axis?'#1a2027':color)
      handles.push({key,d,p})
    }
  }
  dot(ctx,p,5,'#fff')
  return handles
}
export function handleAt(handles,x,y){
  return handles.find(({d,p,ring})=>{
    const u=x-p.x,v=y-p.y
    if(ring)return Math.abs(Math.hypot(u,v)-51)<10
    const pos=u*d.x+v*d.y
    return pos>12&&pos<83&&Math.abs(u*d.y-v*d.x)<9
  })
}
