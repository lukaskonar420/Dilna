import {rectangle,round} from './project.js'
import {bounds} from './geometry.js'
import {esc} from './drawing.js'
import {localOutline,partPoint} from './spatial.js'
import {faceFrame,pointOnFace} from './machining30-model.js'
import {profileVertices} from './builder-precision.js'

const ink='#e0e5ef'
const orange='#ffbc74'
const fixed={x:0,y:0,w:0,angle:0}
const tone={ink:'#444952',night:'#35585d',chalk:'#ece7de',metal:'#8996a1',glass:'#a6c2c8',linen:'#c9bba8',beech:'#d6af86'}
function color(materials,mat){
  const hex=materials[mat]?.color
  if(/^#[0-9a-f]{6}$/i.test(hex))return hex
  return tone[mat]||(/walnut|dark/.test(mat)?'#94715c':/maple|ash/.test(mat)?'#dec9a7':'#ceab82')
}
const pts=v=>v.map(p=>p.map(round).join(',')).join(' ')
const poly=(points,attrs='')=>'<polygon points="'+pts(points)+'" '+attrs+'/>'
const path=points=>'M'+pts(points)+'Z'
const line=(x,y,X,Y,attrs='')=>'<line x1="'+x+'" y1="'+y+'" x2="'+X+'" y2="'+Y+'" '+attrs+'/>'
const text=(x,y,label,size,other='')=>'<text x="'+x+'" y="'+y+'" fill="'+ink+'" font-size="'+size+'" text-anchor="middle" stroke="none" '+other+'>'+esc(label)+'</text>'
function ring(c){
  if(!c.circle)return rectangle(c.w,c.d).map(([x,y])=>[x+c.x,y+c.y])
  return Array.from({length:48},(_,i)=>[c.x+c.w*(1+Math.cos(i*Math.PI/24))/2,c.y+c.d*(1+Math.sin(i*Math.PI/24))/2])
}
function drawPanel(b,selected,project,iso,side,materials){
  const local=(x,y,z)=>project(...partPoint(fixed,b,x,y),b.z+z)
  const isFace=!!b.profile,triad=isFace?b.profile:localOutline(b)
  const pair=isFace?(pt,end)=>local(pt[0],end?b.d:0,pt[1]):(pt,end)=>local(pt[0],pt[1],end?b.h:0)
  const a=triad.map(pt=>pair(pt,false)),c=triad.map(pt=>pair(pt,true))
  const holes=b.holes||b.holesXZ||[]
  let art=''
  // Draw only the outward screen edges of the extrusion. A high face is
  // always shown for XY, a forward face for XZ. Front and plan stay orthographic.
  if(iso||side!==isFace){
    for(let i=0;i<triad.length;i++){
      const j=(i+1)%a.length
      const facing=(a[j][0]-a[i][0])*(c[i][1]-a[i][1])-(a[j][1]-a[i][1])*(c[i][0]-a[i][0])
      if((isFace?-1:1)*facing<=0)continue
      const quad=[a[i],a[j],c[j],c[i]]
      art+=poly(quad)+poly(quad,'fill="#111821" stroke="none" opacity="'+(i===1?.36:.18)+'"')
    }
  }
  if(iso||side===isFace)art+=poly(c)
  if(holes.length&&(iso||side===!!b.holesXZ)){
    for(const cut of holes){
      const xy=ring(cut)
      const points=xy.map(([x,v])=>b.holesXZ?local(x,b.d,v):local(x,v,b.h))
      art+=poly(points,'fill="'+(cut.depth?'#946c4c':'#333844')+'"')
    }
  }
  const picked=selected===b.nodeId
  return '<g data-node="'+esc(b.nodeId)+'" data-ix="'+b.instance+'" fill="'+(picked?orange:color(materials,b.mat))+'" stroke="'+(picked?'#ffcd94':'#37363b')+'">'+art+'</g>'
}

function dimensions(frame,font,w,h){
  const {l,r,b,t,cx,cy}=frame,u=font
  let body='<g stroke="#8291a6" pointer-events="none">'
  const X=r+1.65*u,Y=b+1.65*u
  for(const a of [l,r])body+=line(a,b+u*.3,a,Y+.45*u)+line(a-.24*u,Y+.35*u,a+.24*u,Y-.35*u)
  for(const a of [t,b])body+=line(r+u*.3,a,X+.45*u,a)+line(X-.25*u,a+.35*u,X+.25*u,a-.35*u)
  return body+line(l,Y,r,Y)+line(X,t,X,b)+text(cx,Y+1.28*u,round(w)+' mm',u)+
    text(0,0,round(h)+' mm',u,'transform="translate('+(X+u*1.22)+' '+cy+') rotate(-90)"')+'</g>'
}

export function previewProduct({o,pieces,selected,materials,mode,inside,detail,item,points,frame,guide}){
  const iso=mode==='iso'&&!detail
  const side=detail?(item.node.kind==='profile'||item.node.plane==='xz'):mode==='front'
  const project=(x,y,z)=>iso?[x*.87-y*.5,x*.25+y*.433-z*.866]:[x,side?-z:y]
  const width=detail?item.w:o.w,depth=detail?item.d:o.d,height=detail?item.h:o.h
  const box=rectangle(width,depth)
  const product=box.flatMap(([x,y])=>[project(x,y,0),project(x,y,height)])
  const rect=bounds(product)
  const drawing=product.slice()
  if(!detail&&!frame)for(const b of pieces){
    for(const [x,y] of rectangle(b.w,b.d)){
      const [u,v]=partPoint(fixed,b,x,y)
      drawing.push(project(u,v,b.z),project(u,v,b.z+b.h))
    }
  }
  const all=frame||bounds(drawing)
  const unit=Math.max(all.w,all.d)/420,font=12.8*unit,gap=font*3.65
  let art=''
  if(detail){
    const to2=([x,v])=>[x,side?-v:v]
    const b=pieces.find(p=>p.nodeId===selected)
    const shape=b.plan||b.profile||rectangle(width,side?height:depth)
    const cuts=b.holes||b.holesXZ||[]
    art='<path d="'+path(shape.map(to2))+cuts.map(c=>path(ring(c).map(to2))).join('')+'" fill-rule="evenodd" fill="'+color(materials,b.mat)+'" stroke="#f8d3aa"/>'
    const callouts=[]
    for(const [i,c] of cuts.entries()){
      const x=c.x+c.w/2,v=c.y+c.d/2
      const y=side?-v:v
      const spread=Math.min(c.w,c.d)
      const title='V'+(i+1)+' · '+(c.circle?'Ø '+round(c.w):round(c.w)+' × '+round(c.d))+' mm · '+(c.depth?'hloubka '+round(c.depth)+' mm':'průchozí')
      const small=spread<font*1.4
      art+='<g data-cut="'+i+'"><title>'+esc(title)+'</title>'+
        poly(ring(c).map(to2),'stroke="'+(small?'#49321c':'#ffc37b')+'" fill="'+(c.depth?'#775337':'#1f2329')+'"')+
        (small?'<circle cx="'+x+'" cy="'+y+'" r="'+font*.56+'" fill="transparent" stroke="none"/>':
          text(x,y,'V'+(i+1),font,'class="bcTag" pointer-events="none" dominant-baseline="central"'))+'</g>'
      // Never enlarge the visible bore. Keep a transparent pick target and
      // stagger short leader labels only where adjacent holes leave room.
      if(small){
        const wide=c.w>=c.d
        const room=wide?y-rect.t:x-rect.l
        const signs=room>font*1.8+spread/2?[-1,1]:[1,-1]
        for(const sign of signs){
          const tx=wide?x:x+sign*(c.w/2+font*1.1)
          const ty=wide?y+sign*(c.d/2+font*1.1):y
          if(callouts.some(([u,v])=>Math.abs(u-tx)<font*1.04&&Math.abs(v-ty)<font*.85))continue
          if(cuts.some(other=>other!==c&&Math.abs(other.x+other.w/2-tx)<other.w/2+font*.56&&
              Math.abs(other.y+other.d/2-(side?-ty:ty))<other.d/2+font*.4))continue
          callouts.push([tx,ty])
          art+=line(x,y,tx,ty,'pointer-events="none" stroke="#49321c" stroke-width="'+.62*unit+'"')+
            text(tx,ty,'V'+(i+1),font*.66,'class="bcTag" pointer-events="none" dominant-baseline="central"')
          break
        }
      }
    }
    if(points){
      const shape=profileVertices(item,points).map(to2)
      art+='<polyline points="'+pts(shape)+'" fill="none" stroke="'+orange+'" stroke-width="'+2*unit+'"/>'
      for(const [i,[x,y]] of shape.entries())art+='<circle data-sketch="'+i+'" cx="'+x+'" cy="'+y+'" r="'+(i?4:6)*unit+'" fill="'+(i?orange:'#68e4c6')+'"/>'
    }else if(b.plan||b.profile){
      for(const [i,p] of profileVertices(item).entries()){
        const [x,y]=to2(p)
        art+='<g data-vertex="'+i+'"><circle cx="'+x+'" cy="'+y+'" r="'+6*unit+'" fill="#19222b" stroke="'+orange+'" stroke-width="'+1.8*unit+'"/>'+
          text(x+font,y-font*.6,i+1,font,'class="bcTag" pointer-events="none"')+'</g>'
      }
    }
  }else{
    const type=new Map(o.nodes.map(n=>[n.id,n.kind]))
    const depthOf=b=>side?b.y+b.d:b.z+b.h
    const list=pieces.filter(b=>!inside||b.nodeId===selected||type.get(b.nodeId)!=='door').sort((a,b)=>depthOf(a)-depthOf(b))
    if(iso){
      const top=box.map(([x,y])=>project(x,y,height)),bottom=box.map(([x,y])=>project(x,y,0))
      art+='<g fill="none" stroke="#818d99" stroke-dasharray="'+unit*5+'">'+poly(top)+poly(bottom)+top.map(([x,y],i)=>line(x,y,...bottom[i])).join('')+'</g>'
      // Axonometric painter order. Use supporting planes to keep side walls
      // behind shelves and fronts even when one panel spans the whole box.
      list.sort((a,b)=>{
        const separation=(key,dim)=>a[key]+a[dim]<=b[key]? -1:b[key]+b[dim]<=a[key]?1:0
        return separation('y','d')||separation('x','w')||separation('z','h')
      })
    }else art+=poly(rectangle(width,side?-height:depth),'fill="none" stroke="#8995a8" stroke-dasharray="'+5*unit+'"')
    for(const b of list)art+=drawPanel(b,selected,project,iso,side,materials)
  }
  if(!iso&&guide){
    art+='<g class="bcGuides" pointer-events="none" stroke="#69e1c4">'
    if(guide[0]!=null)art+=line(guide[0],rect.t-gap*.5,guide[0],rect.b+gap*.5)
    if(guide[1]!=null)art+=line(rect.l-gap*.5,guide[1],rect.r+gap*.5,guide[1])
    if(guide[0]!=null&&guide[1]!=null)art+='<circle cx="'+guide[0]+'" cy="'+guide[1]+'" r="'+4*unit+'" fill="#19222b"/>'
    art+='</g>'
  }
  if(!iso)art+=dimensions(rect,font,width,side?height:depth)
  else art+=text(rect.cx,rect.b+font*2.35,[o.w,o.h,o.d].map(round).join(' × ')+' mm',font)
  const vb=[all.l-gap,all.t-gap,all.w+2*gap,all.d+2*gap]
  return {svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+vb.join(' ')+'" stroke-width="'+unit*.9+'" stroke-linejoin="round">'+art+'</svg>',frame:all,side,unit}
}

// A drawer bottom sits in a groove. Suppress the box collision only if a
// single, resolved rectangular removal contains the entire overlap volume.
function fitsRecess(a,b,operations){
  if(!operations?.length||a.angle||b.angle)return false
  return operations.some(op=>{
    if(op.points||!['slot','pocket','cutout'].includes(op.kind))return false
    const frame=faceFrame(a,op.face)
    const p=pointOnFace(a,op.face,op.u,op.v)
    const q=pointOnFace(a,op.face,op.u+op.width,op.v+op.height,op.through?frame.depth:op.depth)
    return ['x','y','z'].every((axis,i)=>{
      const size=['w','d','h'][i],start=b[axis]-a[axis]
      return Math.max(0,start)>=Math.min(p[i],q[i])-.001&&
        Math.min(a[size],start+b[size])<=Math.max(p[i],q[i])+.001
    })
  })
}

// Cheap sufficient test for the common orthogonal case. Never guess at
// intersections of nonrectangular elements from their enclosing boxes.
export function checkFit(o,list,features){
  const simple=list.filter(b=>!b.plan&&!b.profile&&!b.holes?.length&&!b.holesXZ?.length&&!b.axis&&!b.hinge).sort((a,b)=>a.x-b.x)
  for(let i=0;i<simple.length;i++){
    const a=simple[i]
    if(!o.open&&(a.x<-.001||a.y<-.001||a.z<-.001||a.x+a.w>o.w+.001||a.y+a.d>o.d+.001||a.z+a.h>o.h+.001))return a.name+' přesahuje rozměry výrobku.'
    for(let j=i+1;j<simple.length&&simple[j].x<a.x+a.w-.001;j++){
      const b=simple[j]
      if(a.y<b.y+b.d-.001&&b.y<a.y+a.d-.001&&a.z<b.z+b.h-.001&&b.z<a.z+a.h-.001){
        if(fitsRecess(a,b,features?.[a.key]?.operations)||fitsRecess(b,a,features?.[b.key]?.operations))continue
        return 'Průnik dílců · '+a.name+' a '+b.name
      }
    }
  }
  if(features)for(const b of list){
    const warning=features[b.key]?.warnings?.[0]
    if(warning)return b.name+' · '+warning
  }
  return ''
}
