import {round,check} from './project.js'
import {partTargets,detailTargets,snapPoint,snapHandles} from './builder-snap.js'
import {profileVertices,adjusted,shiftCut,cutFromStroke} from './builder-precision.js'

const offset=k=>'offset'+k.toUpperCase()
export function sketchTargets(item,part,side,points){
  return detailTargets(item,part,side,-1,profileVertices(item,points))
}

// All calculations use a frozen start position. The caller may receive a
// final pointerup after any number of preview events, even after cancellation.
export function beginGesture({o,items,list,side,inside,selected,item,draw,detail,vertex,cut,xy,limit,depth}){
  let cache,source
  const dirs=['x',side?'z':'y']
  const work=detail?item:o
  const max=[work.w,side?work.h:work.d]
  const mode=draw||(vertex!=null?'vertex':cut!=null?'cutMove':'move')
  if(detail){
    check(item,'Vyberte dílec s nenulovým počtem.')
    const part=list.find(b=>b.nodeId===selected)
    const points=mode==='vertex'?profileVertices(item).filter((_,j)=>j!==vertex):[]
    cache=detailTargets(item,part,side,cut,points)
    if(mode==='vertex')source=profileVertices(item)[vertex]
  }else{
    cache=partTargets(o,list,draw?null:item,side,inside)
  }
  const start=draw?snapPoint(cache,xy,limit,max).values:xy
  return {start,mode,dirs,max,cache,source,item,vertex,cut,side,depth}
}

export function previewGesture(g,xy,limit,original){
  const {start,mode,dirs,max,cache,item,vertex,cut,side,source,depth}=g
  const delta=xy.map((v,i)=>v-start[i])
  let snapped,patch,extent,stroke,label,position
  if(mode==='board'||mode==='cut'||mode==='slot'||mode==='circle'){
    snapped=snapPoint(cache,xy,limit,max)
    const end=snapped.values
    if(mode==='circle'){
      const radius=round(Math.hypot(end[0]-start[0],end[1]-start[1]))
      stroke={cx:start[0],cy:side?-start[1]:start[1],r:radius}
      label='Kruh · Ø '+round(2*radius)+' mm'
    }else{
      const X=Math.min(start[0],end[0]),Y=Math.min(start[1],end[1])
      const W=round(Math.abs(end[0]-start[0])),H=round(Math.abs(end[1]-start[1]))
      extent={X,Y,W,H}
      stroke={x:X,y:side?-Y-H:Y,width:W,height:H}
      label=(mode==='board'?'Deska':mode==='slot'?'Drážka':'Výřez')+' · '+W+' × '+H+' mm'
    }
    const addCut=()=>cutFromStroke(item,start,end,mode,depth)
    return {extent,stroke,label,position:end,snapped,addCut}
  }
  if(mode==='vertex'){
    const raw=source.map((v,i)=>v+delta[i])
    snapped=snapPoint(cache,raw,limit,max)
    position=snapped.values
    const points=original.points.slice()
    points[vertex]=points[vertex].map((expr,i)=>adjusted(expr,(position[i]-source[i])*(i===0&&original.flip?-1:1)))
    patch={points}
    label='Vrchol '+(vertex+1)
  }else{
    snapped=snapHandles(cache,delta,limit)
    const [dx,dv]=snapped.values
    if(mode==='cutMove'){
      const cuts=original.cuts.slice()
      const current=cuts[cut]
      cuts[cut]=shiftCut(item,current,dx,dv)
      patch={cuts}
      label='Posun V'+(cut+1)
      position=[dx,dv]
    }else{
      patch={}
      for(const [i,dir] of dirs.entries()){
        const key=offset(dir)
        patch[key]=round((original[key]||0)+snapped.values[i])
      }
      position=[item.x+dx,item[dirs[1]]+dv]
      label=original.name
    }
  }
  return {position,patch,label,snapped}
}

export function showStroke(svg,stroke){
  let mark=svg.querySelector('.bcMark')
  if(!mark){
    mark=document.createElementNS('http://www.w3.org/2000/svg',stroke.r!=null?'circle':'rect')
    mark.setAttribute('class','bcMark')
    svg.append(mark)
  }
  for(const [key,value] of Object.entries(stroke))mark.setAttribute(key,value)
}

export function drawLocation(output,side,point,labels=[]){
  const [x,y]=point.map(round)
  const guides=[...new Set(labels.filter(Boolean))]
  const text='X '+x+'   '+(side?'Z ':'Y ')+y+' mm'+(guides.length?'   /   '+guides.join('   /   '):'')
  if(output.textContent!==text)output.textContent=text
  if(output.hidden)output.hidden=false
  output.classList.toggle('locked',!!guides.length)
}
