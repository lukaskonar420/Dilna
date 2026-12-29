import {check,round,rectangle,copy} from './project.js'
import {edges,bounds,sub,add,mul,dot,simple,area} from './geometry.js'
import {num,toggle,btn,small,section,select,row,note,form} from './ui.js'

const kinds={radius:'Poloměr',center:'Pevný střed',concentric:'Soustřednost',tangent:'Vnější tečnost',internal:'Vnitřní tečnost',edge:'Tečnost k přímce hrany',equalRadius:'Stejný poloměr',spacing:'Vzdálenost středů',row:'Středy vodorovně',column:'Středy svisle'}
export function advanced(s,result){
  const c=s.circles||[],r=s.relations||[],guides=s.guides||[]
  let html=section('Kružnice a otvory · '+c.length,'circle',
    note('Pro extruzi vypněte konstrukční režim kružnice a vznikne průchozí otvor.')+
    c.map((o,i)=>{
      const k='s.circles.'+i+'.'
      return section('K'+(i+1)+' · R '+round(o.r),'circle',
        row(num(k+'x','Střed X',o.x,''),num(k+'y','Střed Y',o.y,''))+
        num(k+'r','Poloměr',o.r)+toggle(k+'guide','Konstrukční',o.guide)+
        row(btn('dropCircle:'+i,'trash-2','Odebrat','','danger')),i===c.length-1)
    }).join('')+
    r.map((v,i)=>row('<span>'+(kinds[v.kind]||'Vazba')+' · K'+(v.i+1)+(['radius','center'].includes(v.kind)?'':' / '+(v.kind==='edge'?'H':'K')+(v.j+1))+'</span>',
      ['radius','spacing'].includes(v.kind)?num('s.relations.'+i+'.value','mm',v.value,''):'',btn('dropRelation:'+i,'x','','Odebrat vazbu'))).join('')+
    row(small('addCircle','plus','Kružnice'),c.length?small('relation','link','Vazba'):'')+
    (c.length?row(small('repeatCircle','copy','Pole kružnic')):'')+
    (result?.status&&c.length?note('Stupně volnosti '+result.status.free+' · nadbytečné vazby '+result.status.extra):''),c.length>0)
  html+=section('Konstrukční přímky','ruler',
    guides.map((g,i)=>{
      const key='s.guides.'+i+'.'
      return row(select(key+'axis','Osa',g.axis,{x:'X',y:'Y'}),num(key+'pos','Poloha',g.pos,''),btn('dropGuide:'+i,'minus','','Odebrat'))
    }).join('')+
    row(small('guide','plus','Přímka'),s.shape==='poly'&&guides.length?small('trim','scissors','Oříznout'):'')+
    note('Body skici se při přichytávání zarovnají k blízké přímce.'),guides.length>0)
  html+=section('Body a úsečky','waypoints',(s.lines||[]).map((l,i)=>{
    const prefix='s.lines.'+i+'.',end=l.end
    return section((end?'Úsečka ':'Bod ')+(i+1)+(end?' · '+round(Math.hypot(end[0]-l.start[0],end[1]-l.start[1]))+' mm':''),'pencil',
      row(num(prefix+'start.0','X',l.start[0],''),num(prefix+'start.1','Y',l.start[1],''))+
      (end?row(num(prefix+'end.0','X2',end[0],''),num(prefix+'end.1','Y2',end[1],'')):'')+
      row(btn('dropLine:'+i,'trash-2','Odebrat','','danger')),false)
  }).join('')+row(small('pin','plus','Bod'),small('segment','pencil','Úsečka'))+note('Pomocnou geometrii vložíte kliknutím ve skice. Přichytává se k ní obrys.'),false)
  return html
}

export function repeatCircle(s,c){
  const base=s.circles[c.index-1]
  check(base&&Number.isInteger(c.count)&&c.count>=2&&s.circles.length+c.count-1<=64,'Zkontrolujte číslo kružnice a počet. Skica podporuje nejvýše 64 kružnic.')
  for(let i=1;i<c.count;i++){
    const angle=c.angle*Math.PI*i/180,u=base.x-c.x,v=base.y-c.y
    const x=c.kind==='linear'?base.x+c.x*i:c.x+u*Math.cos(angle)-v*Math.sin(angle)
    const y=c.kind==='linear'?base.y+c.y*i:c.y+v*Math.cos(angle)+u*Math.sin(angle)
    check(!s.circles.some(p=>Math.hypot(p.x-x,p.y-y)<.001&&p.r===base.r),'Zvětšete krok nebo změňte úhel. Kružnice se opakuje na stejném místě.')
    s.circles.push({...base,x:round(x),y:round(y)})
  }
}
export function pathControls(s){
  if(s.mode==='loft'){
    const top=s.upper||{shape:'same',w:s.w,d:s.d}
    return select('s.upper.shape','Horní profil',top.shape,{same:'Podobný profil',rect:'Obdélník',circle:'Kružnice',ellipse:'Elipsa'})+
      (top.shape==='same'?num('s.scale','Poměr profilů',s.scale,''):row(num('s.upper.w','Šířka',top.w),top.shape==='circle'?'':num('s.upper.d','Hloubka',top.d)))
  }
  if(s.mode==='sweep')return section('Mezibody tažení','waypoints',(s.path||[]).map((point,i)=>
    row(...point.map((v,j)=>num('s.path.'+i+'.'+j,'XYZ'[j],v,'')),btn('dropPath:'+i,'x','','Odebrat'))).join('')+
    row(small('addPath','plus','Vložit mezibod'))+note('Bez mezibodů vede dráha přes polovinu výšky nad počátkem.'))
  return ''
}
export function guidesSVG(s,preview,b,k){
  let a=''
  for(const {start,end} of s.lines||[]){
    if(end)a+='<path d="M'+start.join(' ')+'L'+end.join(' ')+'" stroke="#abcfb1" stroke-dasharray="'+k*6+' '+k*3+'" stroke-width="'+k*1.6+'"/>'
    for(const [x,y] of [start,end].filter(Boolean))a+='<circle cx="'+x+'" cy="'+y+'" r="'+k*4+'" fill="#abcfb1"/>'
  }
  for(const g of s.guides||[]){
    const line=g.axis==='x'?[g.pos,b.t-80*k,g.pos,b.b+80*k]:[b.l-80*k,g.pos,b.r+80*k,g.pos]
    a+='<path d="M'+line.slice(0,2).join(' ')+'L'+line.slice(2).join(' ')+'" stroke="#98b9df" stroke-dasharray="'+k*9+' '+k*5+'" stroke-width="'+k+'"/>'
  }
  for(const [i,c] of (preview?.circles||s.circles||[]).entries()){
    const color=c.guide?'#9eb1c5':'#84d7dc'
    a+='<circle cx="'+c.x+'" cy="'+c.y+'" r="'+c.r+'" fill="'+(c.guide?'none':'#1c2026')+'" stroke="'+color+'" stroke-width="'+k*1.6+'" stroke-dasharray="'+(c.guide?k*5+' '+k*4:'none')+'"/>'+
      '<circle data-center="'+i+'" cx="'+c.x+'" cy="'+c.y+'" r="'+5*k+'" fill="'+color+'"/>'+
      '<text x="'+(c.x+10*k)+'" y="'+(c.y-9*k)+'" fill="'+color+'">K'+(i+1)+' · R '+round(c.r)+'</text>'
  }
  return a
}
export function trim(points,axis,pos,positive){
  const k=axis==='x'?0:1,inside=p=>positive?p[k]>=pos:p[k]<=pos
  const out=[]
  for(const {a,b} of edges(points)){
    if(inside(a))out.push(a)
    if((a[k]-pos)*(b[k]-pos)<0)out.push(add(a,mul(sub(b,a),(pos-a[k])/(b[k]-a[k]))))
  }
  check(out.length>=3&&simple(out)&&Math.abs(area(out))>1.e-5,'Řez nevytvoří jediný uzavřený profil.')
  return out
}
export const actions=['repeatCircle','dropLine','guide','dropGuide','trim','addCircle','dropCircle','dropRelation','relation','addPath','dropPath','upOp','downOp','cloneOp','roundPoint']
export async function apply(a,i,s,draft){
  if(a==='dropLine')return draft(s=>s.lines.splice(i,1))
  if(a==='repeatCircle'){
    const c=await form('Pole kružnic',select('kind','Typ','linear',{linear:'Lineární',radial:'Kruhové'})+
      row(num('index','Kružnice',1,''),num('count','Počet včetně vzoru',3,''))+
      row(num('x','Krok / střed X',100),num('y','Krok / střed Y',0))+num('angle','Krok úhlu',45,'°')+
      note('U lineárního pole zadejte posun. U kruhového střed otáčení a úhel mezi kopiemi. Kopie lze poté upravovat samostatně.'),'Vložit')
    if(c)draft(s=>repeatCircle(s,c))
    return
  }
  if(a==='guide')return draft(s=>(s.guides??=[]).push({axis:'x',pos:s.w/2}))
  if(a==='dropGuide')return draft(s=>s.guides.splice(i,1))
  if(a==='trim'){
    const settings=await form('Ořez profilu',select('idx','Přímka',0,Object.fromEntries(s.guides.map((g,i)=>[i,g.axis.toUpperCase()+' = '+g.pos])))+
      select('side','Ponechat','low',{low:'Menší souřadnice',high:'Větší souřadnice'})+note('Změní se číslování vrcholů. Vazby tohoto obrysu a zaoblení se zruší.'),'Oříznout')
    if(settings)draft(s=>{
      const g=s.guides[Number(settings.idx)]
      s.points=trim(s.points,g.axis,g.pos,settings.side==='high')
      topology(s)
    })
    return
  }
  if(a==='roundPoint'){
    const data=await form('Tečné zaoblení',row(num('n','Číslo vrcholu',1,''),num('r','Poloměr',20))+note('Poloměr 0 vrátí ostrý roh.'))
    if(data)draft(s=>{
      check(s.points[data.n-1]&&data.r>=0,'Zkontrolujte bod a poloměr.')
      s.rounds??={}
      s.rounds[data.n-1]=data.r
    })
    return
  }
  if(a==='addCircle')return draft(s=>{
    const n=s.circles?.length||0
    const b=bounds(s.shape==='poly'||s.shape==='spline'?s.points:rectangle(s.w,s.shape==='circle'?s.w:s.d))
    const r=round(Math.min(b.w,b.d)*.09)
    ;(s.circles??=[]).push({x:round(b.cx+Math.min(n,3)*2.5*r),y:round(b.cy),r,guide:s.mode!=='extrude'})
  })
  if(a==='dropCircle')return draft(s=>{
    s.circles.splice(i,1)
    const single=c=>['edge','center','radius'].includes(c.kind)
    s.relations=(s.relations||[]).filter(c=>c.i!==i&&(single(c)||c.j!==i))
    for(const c of s.relations){if(c.i>i)c.i--;if(!single(c)&&c.j>i)c.j--}
  })
  if(a==='dropRelation')return draft(s=>s.relations.splice(i,1))
  if(a==='relation'){
    const c=await form('Vazba kružnic',select('kind','Typ','radius',kinds)+row(num('i','Kružnice A',1,''),num('j','Kružnice B / hrana',2,''))+
      num('value','Rozměr',s.circles[0].r)+note('Rozměr se používá pro poloměr a vzdálenost. Tečnost k přímce používá hranu polygonu nebo obdélníku.'))
    if(c)draft(s=>{
      c.i--;c.j--
      const v=s.circles[c.i]
      check(v,'Neplatná kružnice A.')
      if(c.kind==='edge')check(['rect','poly'].includes(s.shape)&&c.j>=0&&c.j<(s.shape==='rect'?4:s.points.length),'Zvolte hranu polygonu nebo obdélníku.')
      else if(!['radius','center'].includes(c.kind))check(s.circles[c.j]&&c.i!==c.j,'Zvolte dvě různé kružnice.')
      c.at=[v.x,v.y];(s.relations??=[]).push(c)
    })
    return
  }
  if(a==='addPath')return draft(s=>{
    const last=s.path?.at(-1)||[0,0,0]
    ;(s.path??=[]).push(last.map((u,j)=>(u+[s.dx,s.dy,s.h][j])/2))
  })
  if(a==='dropPath')return draft(s=>s.path.splice(i,1))
  if(a==='cloneOp')return draft(s=>s.ops.splice(i+1,0,copy(s.ops[i])))
  if(['upOp','downOp'].includes(a))return draft(s=>s.ops.splice(i+(a==='upOp'?-1:1),0,s.ops.splice(i,1)[0]))
}
export function topology(s){
  s.constraints=[];delete s.rounds
  if(s.relations)s.relations=s.relations.filter(c=>c.kind!=='edge')
}
