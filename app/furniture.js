import {check,eps,rectangle,uid,copy,reuseObject} from './project.js'
import {builderFeatures} from './features31.js'
import {buildProduct,solveProduct} from './builder-model.js'
import {validateRoom,resolve,bounds,outline,rotate,sub,add} from './geometry.js'

import {hierarchy} from './groups.js'
import {bands} from './partsheet.js'
import {ceilingBoards} from './slopes.js'
import {register} from './kits.js'
import {joinery} from './joinery.js'

export const oak='oak_veneer_03'
export const templates=[]
const preset=(category,id,name,w,h,d,props={})=>templates.push({category,id,name,w,d,h,...props})
const kitchen=(...args)=>preset('Kuchyně',...args)
const living=(...args)=>preset('Nábytek',...args)
const part=(id,name,w,h,d,props={})=>preset('Dílce',id,name,w,h,d,{type:'panel',...props})
const built=(...args)=>preset('Interiér',...args)
kitchen('base','Spodní skříňka',600,860,600)
kitchen('drawers','Zásuvková skříňka',800,860,600,{doors:0,drawers:3,shelves:0})
kitchen('wall','Horní skříňka',600,720,350,{z:1450,plinth:0,shelves:2,front:'chalk',grip:'none'})
kitchen('tall','Vysoká skříň',600,2170,600,{shelves:5})
kitchen('sink','Dřezová skříňka',800,860,600,{doors:2,shelves:0,back:0})
kitchen('hob','Varná deska',800,860,600,{drawers:3,doors:0,shelves:0})
kitchen('corner','Roh do L',900,860,900,{type:'corner',arm:600})
kitchen('blind','Slepý roh',1100,860,600,{sections:[{fixed:600,doors:1,grip:'none'},{doors:1}]})
kitchen('fridge','Skříň pro lednici',600,2170,620,{shelves:0,back:0,appliance:'fridge'})
kitchen('oven','Skříň pro troubu',600,2170,600,{shelves:0,appliance:'oven'})
kitchen('appliance','Nika na spotřebič',600,860,600,{shelves:0,back:0,doors:0})
kitchen('dish','Vestavná myčka',600,860,600,{shelves:0,back:0,grip:'top'})
kitchen('open','Otevřená police',600,720,350,{z:1450,plinth:0,doors:0,shelves:2})
kitchen('island','Ostrůvek',1800,860,900,{sections:[{doors:1},{drawers:3,shelves:0,doors:0},{doors:1}]})
kitchen('counter','Pracovní deska',1800,40,630,{type:'panel',mat:'stone',z:860,holes:[]})
living('wardrobe','Šatní skříň',1600,2300,600,{sections:[{doors:1,rod:true,shelves:1,levels:[1800]},{doors:1,shelves:5}]})
living('slide','Posuvná skříň',2000,2350,650,{doors:2,slide:true,shelves:4})
living('built','Vestavěná skříň',2400,2600,620,{sections:[{},{},{}],shelves:5})
living('attic','Podkrovní skříň',2100,2500,580,{sections:[{fixed:650,shelves:4},{fixed:800,rod:true,shelves:0},{shelves:3}],slope:-850})
living('dresser','Komoda',1200,850,450,{shelves:0,doors:0,drawers:4})
living('books','Knihovna',1500,2100,340,{doors:0,shelves:5,sections:[{},{},{}]})
living('rack','Regál',800,1800,300,{doors:0,shelves:4,back:0})
living('media','Obývací stěna',2100,1700,400,{sections:[{shelves:4},{fixed:1000,doors:0,shelves:1},{shelves:4}]})
living('tv','Televizní stolek',1800,420,420,{sections:[{},{doors:0},{}],plinth:60})
living('shoe','Botník',900,1000,360,{doors:2,shelves:5})
living('glass','Vitrína',850,1950,400,{doors:2,shelves:4,front:'glass'})
living('desk','Psací stůl',1400,750,650,{type:'table',t:28,leg:48})
living('table','Jídelní stůl',1800,750,900,{type:'table',t:38,leg:75})
living('night','Noční stolek',480,480,400,{shelves:0,doors:0,drawers:2,plinth:50})
living('bed','Postel',1800,850,2080,{type:'bed',t:30})
living('bath','Koupelnová skříňka',900,520,490,{shelves:0,doors:0,drawers:2,z:310,plinth:0})
part('slab','Deska',600,800,18)
part('shelf','Police',1000,28,300,{z:1300})
part('door','Dvířka',596,716,19)
part('drawer','Zásuvka',500,180,480,{type:'drawer'})
part('handle','Úchytka',160,16,30,{mat:'metal'})
part('leg','Nožička',50,110,50,{mat:'metal',round:true})
part('toe','Sokl',1500,100,18,{mat:'ink'})
part('hinge','Pant',90,35,20,{mat:'metal',type:'hinge'})
part('rod','Šatní tyč',740,25,25,{mat:'metal',axis:'x'})
part('decor','Dekorativní lamely',480,2400,36,{type:'slats',count:10})
built('column','Sloup',350,2700,350,{type:'panel',mat:'plaster'})
built('shaft','Šachta',610,2700,480,{type:'panel',mat:'plaster'})
built('tiles','Obklad',2000,550,10,{type:'panel',mat:'long_white_tiles',z:900})
built('radiator','Radiátor',1000,600,100,{type:'slats',count:22,mat:'chalk',z:150})
built('socket','Zásuvka 230 V',80,80,20,{type:'socket',z:1100,mat:'chalk'})
built('pipe','Přípojka',60,60,55,{type:'panel',mat:'metal',axis:'y',z:440})
built('led','LED pás',1600,12,16,{type:'light',mat:'lit',z:1440,light:'AREA',watts:18})
built('lamp','Bodové světlo',95,40,95,{type:'light',mat:'lit',round:true,z:2500,light:'SPOT',watts:65})
built('area','Plošné světlo',700,25,260,{type:'light',mat:'lit',z:2600,light:'AREA',watts:150})
built('point','Bodový zdroj',70,70,70,{type:'light',mat:'lit',round:true,z:2100,light:'POINT',watts:45})

register(preset)

export function create(id,props={}) {
  const tpl=templates.find(t=>t.id===id)
  check(tpl,'Šablona neexistuje.')
  return {type:'cabinet',template:id,x:0,y:0,z:0,angle:0,t:18,back:6,plinth:100,inset:55,
    gap:3,grip:'top',handle:160,doors:1,drawers:0,shelves:1,sections:[{}],
    slope:0,mat:oak,front:'',parts:{},...copy(tpl),id:uid(),...props}
}
export const bare=(type,name,w,h,d,props={})=>({id:uid(),name,w,h,d,type,x:0,y:0,z:0,angle:0,mat:oak,parts:{},...props})
export function duplicate(o){
  const n=copy(o)
  n.id=uid()
  delete n.wall;delete n.group;delete n.inner;delete n.link;delete n.support;delete n.followWidth
  if(n.holes)for(const cut of n.holes)delete cut.source
  return n
}
export function widths(o){
  const free=o.w-(o.sections.length+1)*o.t
  const rest=free-o.sections.reduce((v,s)=>v+(s.fixed||0),0)
  const weights=o.sections.reduce((v,s)=>v+(s.fixed?0:(s.ratio||1)),0)
  check(Math.abs(rest)<eps||weights>0,'Ponechte jednu sekci automatickou, aby vyplnila zbytek šířky.')
  return o.sections.map(s=>{
    const w=s.fixed||rest*(s.ratio||1)/weights
    check(w>=50,'Sekce je užší než 50 mm. Zvětšete šířku nebo uberte příčku.')
    return w
  })
}
// Positive values reserve fixed clearances. Zero or missing entries share the rest.
export function divide(total,n,custom=[],minimum=1,label='Díly'){
  if(!n)return []
  check(Number.isInteger(n)&&n>0&&n<=80,'Zadejte celý počet od 1 do 80.')
  const sizes=Array.from({length:n},(_,i)=>custom?.[i]||0)
  const auto=sizes.filter(v=>!v).length
  const rest=total-sizes.reduce((a,b)=>a+b,0)
  check(auto||Math.abs(rest)<eps,label+' nevyplňují prostor. Ponechte jeden rozměr 0 pro dopočet.')
  const result=sizes.map(v=>v||rest/auto)
  check(result.every(v=>Number.isFinite(v)&&v>=minimum),label+' se nevejdou. Snižte pevné rozměry nebo počet.')
  return result
}
export function pieces(o,options=null) {
  const {w,d,h,t,plinth:p,gap,back,mat,parts,angle}=o
  check([w,d,h,o.x,o.y,o.z,angle].every(v=>Number.isFinite(v)&&Math.abs(v)<=100000)&&Math.min(w,h,d)>0,'Zadejte kladné rozměry a platnou polohu do 100 m.')
  const list=[]
  function box(key,name,x,y,z,w,d,h,material=mat,extra={}){
    check([x,y,z,w,d,h].every(Number.isFinite)&&Math.min(w,d,h)>eps,'Pro dílec „'+name+'“ chybí místo. Upravte rozměry nebo počty.')
    const vertical=o.type==='builder'?h>Math.max(w,d):['left','right','back','head'].includes(key)||/door|partition|slat/.test(key)||['slab','door','column','shaft'].includes(o.template)
    const style={grain:vertical?'vertical':'horizontal',...parts[key]}
    const item={key,name,x,y,z,w,d,h,mat:parts[key]?.mat||material,...extra,style}
    if(style.band)bands(item)
    list.push(item)
  }
  function drawer(key,x,y,z,W,D,H,offset=0,emit=box){
    const u=Math.min(t,12,H/5)
    emit(key+'b','Dno zásuvky',x,y+offset,z,W,D,u)
    for(const i of [0,1]){
      emit(key+'s'+i,'Bok zásuvky',x+i*(W-u),y+offset,z+u,u,D,H-u)
      emit(key+'f'+i,i?'Předek zásuvky':'Záda zásuvky',x+u,y+offset+i*(D-u),z+u,W-2*u,u,H-u)
    }
  }
  function subcab(prefix,x,y,z,w,h,d){
    const cabinet=create('drawers',{w,h,d,t:18,plinth:55,mat,front:o.front,open:o.open,drawers:o.drawers||3})
    for(const b of pieces(cabinet)){
      const {key,name,w,d,h,mat,style,x:X,y:Y,z:Z,...extra}=b
      box(prefix+'-'+key,name+' · '+(prefix.endsWith('0')?'L':'P'),x+X,y+Y,z+Z,w,d,h,mat,extra)
    }
  }
  if(o.type==='builder')buildProduct(o,box,drawer,options?.solution)
  else if(['frame','seat','grid','organizer','platform','lounge'].includes(o.type))joinery(o,box,drawer,subcab)
  else if(['panel','light'].includes(o.type)){
    for(const [i,cut] of (o.holes||[]).entries()){
      check(cut.x>0&&cut.y>0&&cut.w>0&&cut.d>0&&cut.x+cut.w<w&&cut.y+cut.d<d,'Výřez musí ležet uvnitř desky. Upravte jeho polohu a rozměry.')
      for(const b of o.holes.slice(i+1))check(cut.x+cut.w<=b.x||b.x+b.w<=cut.x||cut.y+cut.d<=b.y||b.y+b.d<=cut.y,'Výřezy se překrývají.')
    }
    box('body',o.name,0,0,0,w,d,h,mat,{axis:o.round?'z':o.axis,holes:o.holes})
  } else if(o.type==='slats'){
    check(Number.isInteger(o.count)&&o.count>0&&o.count<=200,'Použijte 1 až 200 lamel.')
    for(let i=0;i<o.count;i++)box('slat'+i,'Lamela '+(i+1),i*w/o.count,0,0,w/o.count*.68,d,h)
  } else if(o.type==='socket'||o.type==='hinge'){
    box('plate','Základna',0,0,0,w,d/2,h)
    for(let i of [0,1])box('hole'+i,'Vložka',w*(.25+i*.4),d/2,h*.45,w*.1,d/2,h*.1,'ink',{axis:'y'})
  } else if(o.type==='drawer') drawer('box',0,0,0,w,d,h)
  else if(o.type==='table'){
    box('top','Deska',0,0,h-t,w,d,t)
    check(Math.min(w,d)>o.leg*4,'Zmenšete průřez nohy.')
    for(let i of [0,1])for(let j of [0,1])box('leg'+i+j,'Noha',i?w-1.6*o.leg:.6*o.leg,j?d-1.6*o.leg:.6*o.leg,0,o.leg,o.leg,h-t)
  } else if(o.type==='bed'){
    box('head','Čelo',0,0,0,w,t,h)
    box('frame','Rám',0,t,0,w,d-t,.36*h)
    box('mattress','Matrace',t,t,h*.36,w-t*2,d-2*t,h*.26,'rough_linen')
  } else if(o.type==='corner'){
    const a=o.arm
    check(a>2*t&&a<Math.min(w,d)-t,'Hloubka ramene musí být menší než obě strany rohu.')
    for(const [i,z] of [[0,p],[1,h-t]])box('board'+i,i?'Půda L':'Dno L',0,0,z,w,d,t,mat,{plan:[[0,0],[w,0],[w,a],[a,a],[a,d],[0,d]]})
    box('left','Levý bok',0,0,p+t,t,d,h-p-2*t)
    box('back','Záda',t,0,p+t,w-t,t,h-p-2*t)
    box('right','Pravý bok',w-t,t,p+t,t,a-2*t,h-p-2*t)
    box('end','Konec ramene',t,d-t,p+t,a-2*t,t,h-p-2*t)
    box('f1','Čelo A',a,a-t,p+gap,w-a-gap,t,h-p-2*gap,o.front||mat)
    box('f2','Čelo B',a-t,a,p+gap,t,d-a-gap,h-p-2*gap,o.front||mat)
    if(p){box('foot','Sokl',0,0,0,w,a-50,p,'ink');box('foot2','Sokl B',0,a-50,0,a-50,d-a+50,p,'ink')}
  } else if(o.type==='cabinet'){
    check(t>=3&&t<=100&&back>=0&&p>=0&&gap>=0&&gap<=30&&o.sections.length>=1&&o.sections.length<=40,'Zkontrolujte tloušťku desky (3–100), mezery, sokl a počet sekcí.')
    const boards=ceilingBoards(o),top=boards.roof
    const tv=t*Math.hypot(1,o.slope/w)
    const frontY=d-(o.slide?2:1)*t
    const floor=p+t
    const recess=back?o.recess||0:0
    const rear=recess+back
    const workD=frontY-rear
    check(recess>=0&&o.inset>=0&&(!p||o.inset<frontY-t),'Zmenšete odsazení zad nebo soklu.')
    const face=o.front||mat
    const profile=(W,L,R)=>({profile:[[0,0],[W,0],[W,R],[0,L]]})
    check(boards.bottom.every(([,height])=>height>floor+50)&&workD>40,'Zvětšete výšku nebo hloubku. Zohledněte sklon, sokl a záda.')
    if(p>0){
      if(o.feet){
        const f=o.footSize??50
        check(f>=10&&f*2+70<=Math.min(w,frontY),'Zmenšete průměr nožiček.')
        for(let i of [0,1])for(let j of [0,1])box('leg'+i+j,'Nožička',i?w-35-f:35,j?frontY-35-f:35,0,f,f,p,'metal',{axis:'z'})
      } else {
        const run=frontY-o.inset
        box('plinth','Sokl · přední',0,run-t,0,w,t,p,'ink')
        box('plinthBack','Sokl · zadní',0,0,0,w,t,p,'ink')
        for(const i of [0,1])box('plinthSide'+i,'Sokl · bok '+(i+1),i?w-t:0,t,0,t,run-2*t,p,'ink')
      }
    }
    const inset=back&&recess>0?t:0,backW=w-2*inset
    if(back){
      const shape=boards.profile(inset,backW,p,boards.p)
      box('back','Záda',inset,recess,p,backW,back,shape.h,mat,shape)
    }
    box('base','Dno',t,rear,p,w-2*t,workD,t)
    if(['sink','hob'].includes(o.template)&&!o.slope&&!o.rise){
      const cross=Math.min(65,workD/4)
      for(const i of [0,1])box(i?'brace':'cap',i?'Přední vlys':'Zadní vlys',0,i?frontY-cross:rear,h-t,w,cross,t)
    }else if(o.rise)boards.cap((key,x,z,w,h,profile)=>box(key,'Půda · '+(key==='cap'?1:Number(key.slice(3))+1),x,rear,z,w,workD,h,mat,{profile}))
    else box('cap','Půda',0,rear,h-tv,w,workD,tv,mat,{profile:[[0,0],[w,o.slope],[w,o.slope+tv],[0,tv]]})
    const side=(id,name,x,z,off=inset?0:rear)=>{
      const shape=boards.profile(x,t,z)
      box(id,name,x,off,z,t,frontY-off,shape.h,mat,shape)
    }
    side('left','Levý bok',0,p);side('right','Pravý bok',w-t,p)
    let x=t
    for(const [i,W] of widths(o).entries()){
      const s={...o,...o.sections[i]}, key='s'+i+'-',label=' · '+(i+1)
      const H=boards.profile(x,W,floor).min
      const L=x-(i?t/2:t)+gap/2, R=x+W+(i===o.sections.length-1?t:t/2)-gap/2
      if(i)side(key+'partition','Příčka'+label,x-t,floor,rear)
      for(const n of [s.shelves,s.drawers,s.doors])check(Number.isInteger(n)&&n>=0&&n<=80,'Zadejte celý počet od 0 do 80.')
      check((s.rows||1)*s.doors<=80,'Zmenšete počet řad nebo počet křídel.')
      const drawerSpace=s.drawers?(s.drawerHeight?s.drawers*s.drawerHeight:(s.doors||s.shelves)?Math.min(190*s.drawers,H*s.drawers/(s.drawers+1)):H):0
      const occupied=Array.from({length:s.drawers},(_,j)=>s.heights?.[j]||0)
      const fixed=occupied.reduce((v,n)=>v+n,0)
      const total=(s.doors||s.shelves)&&occupied.every(Boolean)?fixed:drawerSpace
      const drawers=divide(total,s.drawers,occupied,51,'Zásuvky')
      const used=drawers.reduce((v,n)=>v+n,0)
      check(used<=H+eps&&(!s.doors||H-used>45),'Snižte počet nebo výšku zásuvek.')
      const space=(H-used-t*s.shelves)/(s.shelves+1)
      check(!s.shelves||space>=5,'Police se nevejdou. Snižte jejich počet.')
      let prev=used
      for(let j=0;j<s.shelves;j++){
        const z=s.levels?.[j]??used+space*(j+1)+t*j
        check(z>=prev-eps&&z+t<=H+eps,'Police '+(j+1)+label+' se překrývá nebo je mimo korpus. Použijte rovnoměrné rozložení.')
        box(key+'shelf'+j,'Police '+(j+1)+label,x,rear,floor+z,W,workD-(s.shelfInset??12),t)
        prev=z+t
      }
      if(s.rod){
        const ceiling=s.levels?.[s.shelves-1]??H
        const height=s.rodHeight||Math.min(ceiling,H)-82
        check(height>used&&height+26<=H&&list.filter(b=>b.key.startsWith(key+'shelf')).every(b=>floor+height>=b.z+b.h||floor+height+26<=b.z),'Upravte výšku tyče, překáží polici nebo zásuvkám.')
        box(key+'rod','Šatní tyč'+label,x,rear+workD/2-13,floor+height,W,26,26,'metal',{axis:'x'})
      }
      const grip=(id,x0,y0,z0,W,H,motion,upper=false,right=false)=>{
        if(s.grip==='none')return
        const vert=s.grip==='side', len=Math.min(s.handle,(vert?H:W)-20)
        const offset=s.gripOffset??26
        check(offset>=0&&offset+12<=(vert?W:H),'Zmenšete odsazení úchytky.')
        const low=s.grip==='bottom'||upper&&s.grip==='top'
        box(id+'grip','Úchytka'+label,x0+(vert?(right?offset:W-offset-12):(W-len)/2),y0,z0+(vert?(H-len)/2:low?offset:H-offset-12),vert?12:len,28,vert?len:12,'ink',motion)
      }
      let z0=floor
      for(let j=0;j<s.drawers;j++){
        const drawerHeight=drawers[j],z=z0
        z0+=drawerHeight
        const ext=s.extension??72,D=s.drawerDepth||workD-28
        check(ext>=0&&ext<=100&&D<=workD-4&&D>40,'Zkontrolujte hloubku a výsuv zásuvek (0 až 100 %).')
        const offset=(s.openDrawers?.[j]??s.open)?D*ext/100:0
        const low=j?z:p, high=j===s.drawers-1&&!s.doors&&!s.shelves&&Math.abs(used-H)<eps?Math.min(top(L),top(R)):z0
        const fH=high-low-gap,id=key+'drawer'+j,run=frontY-D-4
        drawer(id,x+10,run,z+10,W-20,D,drawerHeight-30,offset)
        if(s.hardware)for(const right of [0,1]){
          const X=right?x+W-10:x
          box(id+'runner'+right,'Pojezd · pevný',X,run,z+12,10,D,10,'metal')
          box(id+'runnerOut'+right,'Pojezd · výsuv',X,run+offset,z+22,10,D,10,'ink')
        }
        box(id+'front','Čelo zásuvky '+(j+1)+label,L,frontY+offset,low+gap/2,R-L,t,fH,face)
        grip(id,L,frontY+t+offset,low+gap/2,R-L,fH,{})
      }
      const door=(j,X,W,Z,A,B,color=face,handle=true,shaped=false)=>{
        const id=key+'door'+j, reverse=s.hand?.[j]||'auto'
        const right=reverse==='auto'?!!s.reverse!==((j%(s.doors||2))%2===1):reverse==='right'
        const y=frontY+(s.slide&&j%2?t:0)
        const pivot=right?X+W:X,angle=s.swing??100
        check(Math.min(A,B)>10&&angle>=0&&angle<=180,'Upravte výšku dvířek a úhel otevření (0–180°).')
        const open=s.openDoors?.[j]??s.open
        const motion=open?(s.slide?{shift:j%2?-W*.8:0}:{hinge:[pivot,y+t,right?-angle:angle]}):{}
        const outline=shaped?boards.profile(X,W,Z+gap/2,boards.p):profile(W,A,B)
        box(id,'Dvířka '+(j+1)+label,X,y,Z,W,t,outline.h??Math.max(A,B),color,{...outline,...motion})
        if(s.hardware&&!s.slide&&handle){
          const n=Math.max(2,Math.ceil(Math.min(A,B)/750))
          for(let a=0;a<n;a++){
            const dz=Math.min(A,B)*(.1+.8*a/(n-1))
            box(id+'knuckle'+a,'Závěs '+(a+1),Math.max(x,Math.min(x+W-16,pivot+(right?-16:0))),y-13,Z+dz-10,16,13,20,'metal',motion)
          }
        }
        if(handle)grip(id,X,y+t,Z,W,Math.min(A,B),motion,!!o.appliance&&j>0,right)
      }
      if(o.appliance==='oven'){
        const z=p+720
        door(0,L,R-L,p+gap,715,715)
        door(1,L,R-L,z,590,590,'blackGlass',false)
        box('control','Ovládání trouby',L,d,z+485,R-L,6,96,'ink')
        box('bar','Madlo trouby',L+35,d,z+445,R-L-70,35,18,'metal')
        box('display','Displej',w/2-40,d+6,z+522,80,2,22,'metal')
        door(2,L,R-L,z+595,h-z-598,h-z-598)
      } else if(o.appliance==='fridge'){
        const v=(h-p)*.36
        door(0,L,R-L,p+gap/2,v-gap,v-gap)
        door(1,L,R-L,p+v+gap/2,h-p-v-gap,h-p-v-gap)
      } else if(s.doors){
        const split=divide(R-L+gap,s.doors,s.doorWidths,30+gap,'Křídla')
        const Z=(s.drawers?floor+used:p)+gap/2
        const rows=divide(boards.profile(L,R-L,Z,boards.p).min+gap/2,s.rows||1,s.rowHeights,30+gap,'Řady čel')
        let bottom=Z
        for(const [row,height] of rows.entries()){
          let X=L
          for(const [j,span] of split.entries()){
            const dw=span-gap
            const high=x=>row===rows.length-1?top(x)-bottom-gap/2:height-gap
            door(row*s.doors+j,X,dw,bottom,high(X),high(X+dw),face,true,row===rows.length-1)
            X+=span
          }
          bottom+=height
        }
      }
      x+=W+t
    }
  }
  return list
}
export function counter(list,depth=630){
  check(list.length,'Vyberte skříňky jedné řady.')
  const a=list[0],local=p=>rotate(sub(p,[a.x,a.y]),-a.angle)
  check(list.every(o=>Math.abs(o.angle-a.angle)<eps&&Math.abs(o.z+o.h-a.z-a.h)<eps&&Math.abs(local([o.x,o.y])[1])<eps),'Vyberte jednu řadu stejné výšky se zarovnanými zády.')
  const b=bounds(list.flatMap(o=>outline(o).map(local)))
  const [x,y]=add([a.x,a.y],rotate([b.l,0],a.angle))
  const holes=list.filter(o=>['sink','hob'].includes(o.template)).map(o=>({
    kind:o.template,x:local([o.x,o.y])[0]-b.l+(o.w-Math.min(560,o.w-80))/2,
    y:110,w:Math.min(560,o.w-80),d:425}))
  return create('counter',{x,y,z:a.z+a.h,w:b.w,d:Math.max(b.d,depth),angle:a.angle,holes})
}
export function linkedCounter(list,depth=630){
  check(list.every(t=>['cabinet','corner','frame','builder'].includes(t.type)),'Pro propojenou desku zvolte spodní skříňky, vlastní výrobky nebo stoly.')
  const top=counter(list,depth)
  top.support={ids:list.map(o=>o.id),left:0,right:0}
  const targets=list.filter(o=>['sink','hob'].includes(o.template))
  top.holes.forEach((c,i)=>{c.source=targets[i].id;c.offset=0})
  return top
}
export function fitCounter(top,objects,index){
  const {ids,left=0,right=0}=top.support
  const bases=ids.map(id=>index?index.get(id):objects.find(o=>o.id===id))
  if(!bases.every(Boolean)){delete top.support;return}
  const a=bases[0],local=p=>rotate(sub(p,[a.x,a.y]),-a.angle)
  const aligned=bases.every(o=>Math.abs((o.angle-a.angle)%360)<eps&&Math.abs(local([o.x,o.y])[1])<eps&&Math.abs(a.z+a.h-o.z-o.h)<eps&&!o.slope)
  if(!aligned){top.support.misaligned=true;return}
  delete top.support.misaligned
  const b=bounds(bases.flatMap(o=>outline(o).map(local)))
  top.w=b.w+left+right
  ;[top.x,top.y]=add([a.x,a.y],rotate([b.l-left,0],a.angle))
  top.angle=a.angle;top.z=a.z+a.h
  for(const cut of top.holes){
    const support=bases.find(o=>o.id===cut.source)
    if(!support)continue
    cut.x=local([support.x,support.y])[0]-b.l+left+(support.w-cut.w)/2+(cut.offset||0)
    check(cut.x>=0&&Math.abs(cut.offset||0)+cut.w/2<support.w/2,'Výřez se nevejde nad skříňku. Zmenšete jej nebo odpojte desku.')
  }
}
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const vec3=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)
function validateCamera(c){
  check(c&&vec3(c.eye)&&vec3(c.target)&&c.eye.some((x,i)=>x!==c.target[i])&&
    Number.isFinite(c.zoom)&&c.zoom>0&&(c.fov==null||Number.isFinite(c.fov)&&c.fov>0&&c.fov<180),'Neplatné nastavení kamery.')
}
const positionFields=new Set(['x','y','z','angle','wall','link','followWidth'])
function sameConstruction(o,last){
  if(!last||o.type!=='builder'||o.nodes!==last.nodes)return false
  for(const key in o)if(!positionFields.has(key)&&o[key]!==last[key])return false
  for(const key in last)if(!positionFields.has(key)&&!Object.hasOwn(o,key))return false
  return true
}
export function validate(p,previous=null) {
  check(p?.version===1&&typeof p.title==='string'&&Array.isArray(p.objects)&&
    record(p.assets)&&record(p.materials)&&record(p.render),'Neplatný formát projektu.')
  if(p.camera!=null)validateCamera(p.camera)
  if(p.views!=null){
    check(Array.isArray(p.views),'Neplatný seznam uložených pohledů.')
    for(const view of p.views)validateCamera(view?.camera)
  }
  validateRoom(p.room)
  check(p.objects.every(o=>o&&typeof o.id==='string'&&o.id.length&&typeof o.name==='string'&&record(o.parts)),'Poškozené údaje nábytku.')
  check(new Set(p.objects.map(o=>o.id)).size===p.objects.length,'Duplicitní identifikátor objektu.')
  hierarchy(p.objects)
  resolve(p,fitCounter)
  const known=previous?new Map(previous.objects.map(o=>[o.id,o])):null
  for(const [index,o] of p.objects.entries()){
    const last=known?.get(o.id)
    if(last&&reuseObject(o,last)){
      p.objects[index]=last
      continue
    }
    if(sameConstruction(o,last)){
      check([o.x,o.y,o.z,o.angle].every(v=>Number.isFinite(v)&&Math.abs(v)<=100000),'Zadejte platnou polohu do 100 m.')
      continue
    }
    if(o.type==='builder'&&(o.joints!=null||o.nodes?.some(n=>n.operations||n.hardware||n.bands))){
      const solution=solveProduct(o)
      builderFeatures(o,pieces(o,{solution}),solution)
    }else check(pieces(o).length||['model','cad','step'].includes(o.type),'Neznámý typ objektu.')
    if(o.type==='model')check(typeof o.asset==='string'&&o.asset.length,'Chybí model.')
    if(o.type==='cad'||o.type==='step'){
      const m=o.mesh
      check(m&&typeof m.data==='string'&&m.data.length>0&&m.data.length%48===0&&
        !/[^0-9A-Za-z+/]/.test(m.data)&&vec3(m.dimensions)&&m.dimensions.every(n=>n>0),'Poškozená zobrazovací síť tělesa.')
      if(m.faces!=null||o.parts.body?.faces){
        check(Array.isArray(m.faces)&&m.faces.at(-1)===m.data.length/48&&
          m.faces.every((n,i)=>Number.isInteger(n)&&n>=(m.faces[i-1]??0)),'Poškozený seznam ploch tělesa.')
      }
      if(o.type==='cad')check(o.spec&&Array.isArray(o.spec.ops),'Chybí historie operací.')
    }
  }
}
