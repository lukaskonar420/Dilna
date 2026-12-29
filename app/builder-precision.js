// Editing helpers operate on the builder's recipe. Derived piece meshes and
// machining outputs remain the responsibility of the ordinary product solver.
import {check,round,eps} from './project.js'
import {shapeOf} from './builder-model.js'

// Keep the original constraint, including any references to i, n or other parts.
// Collapse our trailing displacement rather than growing the formula on every move.
export function adjusted(expr,step){
  check(Number.isFinite(step),'Zadejte číselný posun.')
  let add=round(step)
  if(!add)return expr
  if(typeof expr==='number')return round(expr+add)
  let base=String(expr).trim()
  const match=/^\((.*)\)([+-]\d+(?:\.\d+)?)$/.exec(base)
  if(match){
    let depth=0
    for(const c of match[1]){
      if(c==='(')depth++
      if(c===')'&&--depth<0)break
    }
    if(!depth){
      add=round(add+Number(match[2]))
      base=match[1]
    }
  }
  const value=add?'('+base+')'+(add>0?'+':'')+add:base
  check(value.length<=180,'Před posunem zkraťte vzorec dílce.')
  return value
}

export function profilePreset(kind,plane){
  const v=plane==='profile'?'h':'d'
  const inset='min(w;'+v+')/5'
  switch(kind){
    case 'rect':return [[0,0],['w',0],['w',v],[0,v]]
    case 'bevel':return [[0,0],['w',0],['w',v+'-'+inset],['w-'+inset,v],[0,v]]
    case 'notch':return [[0,0],['w',0],['w',v+'/2'],['w*2/3',v+'/2'],['w*2/3',v],[0,v]]
    case 'cable':return [[0,0],['w*0.4',0],['w*0.4',inset],['w*0.6',inset],['w*0.6',0],['w',0],['w',v],[0,v]]
    default:throw Error('Vyberte tvar profilu.')
  }
}

export function insertMidpoint(vertices,i){
  check(vertices.length<64,'Profil může mít nejvýše 64 vrcholů.')
  check(Number.isInteger(i)&&i>=0&&i<vertices.length,'Vyberte hranu.')
  const a=vertices[i],b=vertices[(i+1)%vertices.length]
  return a.map((v,j)=>typeof v==='number'&&typeof b[j]==='number'?(v+b[j])/2:'(('+v+')+('+b[j]+'))/2')
}

// The editable node order stays stable even when shapeOf() has to reverse
// winding for a mirrored polygon. Handle indices follow that editable order.
export function profileVertices(item,points=item.node.points){
  return points.map(([x,v])=>[item.node.flip?item.w-item.calc(x):item.calc(x),item.calc(v)])
}
export function localVertex(item,[x,v]){
  return [round(item.node.flip?item.w-x:x),round(v)]
}

export function drillingRow({axis,count,x,y,pitch,diameter,depth}){
  check(['x','y'].includes(axis),'Zvolte směr řady.')
  check(Number.isInteger(count)&&count>=1&&count<=40,'Zadejte 1 až 40 otvorů.')
  const move=(start,i)=>{
    if(!i)return start
    return typeof start==='number'&&typeof pitch==='number'?round(start+i*pitch):'('+start+')+'+i+'*('+pitch+')'
  }
  const corner=center=>typeof center==='number'&&typeof diameter==='number'?center-diameter/2:'('+center+')-('+diameter+')/2'
  return Array.from({length:count},(_,i)=>({
    x:corner(axis==='x'?move(x,i):x),y:corner(axis==='y'?move(y,i):y),
    w:diameter,circle:true,depth
  }))
}

export function cutFromStroke(item,from,to,type,depth=0){
  const [x,y]=from
  const dx=to[0]-x,dy=to[1]-y
  const circle=type==='circle'
  const radius=circle?round(Math.hypot(dx,dy)):0
  const left=circle?x-radius:Math.min(x,to[0])
  const low=circle?y-radius:Math.min(y,to[1])
  const w=circle?radius*2:Math.abs(dx),d=circle?radius*2:Math.abs(dy)
  check(Math.min(w,d)>eps,'Pro otvor táhněte po pracovní ploše dílce.')
  return {x:round(item.node.flip?item.w-left-w:left),y:round(low),w:round(w),d:round(d),circle,depth}
}

export function shiftCut(item,cut,dx,dy){
  return {...cut,x:adjusted(cut.x,item.node.flip?-dx:dx),y:adjusted(cut.y,dy)}
}

// Validate every repetition before changing a shared recipe. A different
// width or thickness in a later repetition can make a proposed layout invalid.
export function checkFeatures(items,node,patch){
  const updated={...node,...patch}
  let count=0
  for(const item of items)if(item.id===node.id){
    shapeOf({...item,node:updated})
    count++
  }
  check(count,'Nejdříve nastavte nenulový počet dílců.')
  return patch
}

export function zoomAt(zoom,pan,point,factor){
  const scale=Math.min(12,Math.max(.35,zoom*factor))
  return {zoom:scale,pan:point.map((v,i)=>v-(v-pan[i])*scale/zoom)}
}
