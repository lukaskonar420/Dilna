import {bounds,edges,add,sub,mul,length,rotate} from './geometry.js'
import {round,check,rectangle,copy} from './project.js'
import {advanced,pathControls,guidesSVG} from './cadtools.js'
import {operation} from './catalog.js'
import {block,note,btn,small,row,section,select,num,toggle} from './ui.js'

const shapes={rect:'Obdélník',circle:'Kružnice',ellipse:'Elipsa',arc:'Kruhová úseč',polygon:'Pravidelný polygon',poly:'Lomená čára',spline:'Volná křivka'}
const modes={extrude:'Extruze',revolve:'Rotace kolem Y',sweep:'Tažení po lomené dráze',loft:'Přechod profilů'}
export const ops={cut:'Odečíst',add:'Sjednotit',common:'Průnik',split:'Dělení rovinou',fillet:'Zaoblit',chamfer:'Zkosit',move:'Posunout',rotate:'Otočit',mirror:'Zrcadlit',array:'Lineární pole',polar:'Kruhové pole'}
export const constraints={h:'Vodorovná',v:'Svislá',length:'Délka hrany',distance:'Vzdálenost bodů',angle:'Úhel hrany',parallel:'Rovnoběžnost',normal:'Kolmost',same:'Stejné délky',fixed:'Pevný bod',join:'Shodné body',sym:'Symetrie kolem X = k'}
const poly=s=>['poly','spline'].includes(s.shape)
function dimensions(s,k){
  return (poly(s)?'':row(num(k+'w',s.shape==='circle'?'Průměr':'Šířka',s.w),s.shape!=='circle'?num(k+'d','Hloubka',s.d):''))+
    (s.shape==='polygon'?num(k+'sides','Strany',s.sides,''):'')
}
export function inspector(s,result,pen){
  const v=result?.status
  const pts=poly(s),step=s.mode==='step'
  return block('<h2>Konstrukce tělesa</h2>'+note(result?'Objem '+round(result.volume/1000).toLocaleString('cs-CZ')+' cm³':'Upravte profil a potvrďte přepočet.')+
    row(step?'':small('sketch','pen-tool','Skica'),small('build','box','Přepočítat','','primary'))+
    row(small('newCad','plus','Nové těleso'),small('leaveCad','check','Do návrhu')))+
    (step?block(note('Výchozí geometrie pochází z vloženého STEP. Počátek je v minimu jeho obálky.')):section('Skica','pentagon',select('s.plane','Rovina',s.plane,{XY:'XY · půdorys',XZ:'XZ · čelo',YZ:'YZ · bok'})+
    select('s.shape','Obrys',s.shape,shapes)+dimensions(s,'s.')+
    row(small('drawProfile','pencil','Kreslit body'),small('dxf','file-input','DXF'))+
    (pen?.limit?note('Klikněte do skici.') :pen?'<div class="notice">Klikáním zadejte vrcholy. Enter uzavře, Esc zruší.</div>':'')+
    (pts?section('Vrcholy · '+s.points.length,'waypoints',s.points.map(([x,y],i)=>row(num('s.points.'+i+'.0','X'+(i+1),x,''),num('s.points.'+i+'.1','Y'+(i+1),y,''),btn('dropPt:'+i,'minus','','Odebrat bod'))).join('')+
      row(small('addPt','plus','Bod'),small('editPts','move','Úpravy'))+
      (s.shape==='poly'?row(small('roundPoint','corner-up-right','Zaoblit roh'))+Object.entries(s.rounds||{}).map(([idx,r])=>num('s.rounds.'+idx,'R · bod '+(Number(idx)+1),r)).join(''):''),false):''))+
    (pts?section('Vazby','link',note(v?('Stupně volnosti '+v.free+' · nadbytečné vazby '+v.extra):'Stav po přepočtu')+
      s.constraints.map((c,i)=>row('<span>'+constraints[c.kind]+' '+(c.i+1)+'</span>', ['length','distance','angle','sym'].includes(c.kind)?num('s.constraints.'+i+'.value','Kóta',c.value,''):'',btn('delConstraint:'+i,'x','','Zrušit vazbu'))).join('')+
      row(small('constraint','plus','Přidat vazbu'))):'')+
    advanced(s,result)+
    section('Základní těleso','box',select('s.mode','Operace',s.mode,modes)+
    (s.mode!=='revolve'?num('s.h','Výška',s.h):num('s.angle','Úhel',s.angle,'°'))+
    (s.mode!=='extrude'?num('s.dx',s.mode==='revolve'?'Osa X':'Posun X',s.dx):'')+
    (['loft','sweep'].includes(s.mode)?num('s.dy','Posun Y',s.dy):'')+
    pathControls(s)))+
    section('Historie operací','list-ordered',s.ops.map((o,i)=>{
      const k='s.ops.'+i+'.',bool=['add','cut','common'].includes(o.op),edge=['fillet','chamfer'].includes(o.op)
      return section((i+1)+' · '+ops[o.op]+(o.disabled?' · vypnuto':''),'layers',
      toggle(k+'disabled','Přeskočit operaci',o.disabled)+
      (o.op==='split'?select(k+'axis','Kolmo k ose',o.axis||'x',{x:'X',y:'Y',z:'Z'})+
      select(k+'keep','Zachovat',o.keep||'both',{both:'Obě části',low:'Menší souřadnice',high:'Větší souřadnice'}):'')+
      (bool?select(k+'shape','Profil',o.shape,{rect:'Obdélník',circle:'Kružnice',ellipse:'Elipsa',polygon:'Polygon',arc:'Kruhová úseč',...(o.points?{poly:'Vlastní obrys'}:{})})+dimensions(o,k)+num(k+'h','Hloubka extruze',o.h)+
      row(step?'':small('customProfile:'+i,'pen-tool','Kreslit profil'),small('toolDXF:'+i,'file-input','DXF'))+
      (o.shape==='poly'?section('Vrcholy nástroje','waypoints',o.points.map(([x,y],j)=>row(num(k+'points.'+j+'.0','X'+(j+1),x,''),num(k+'points.'+j+'.1','Y'+(j+1),y,''))).join(''),false):''):'')+
      (edge?num(k+'r','Velikost',o.r)+num(k+'edge','Hrana · 0 vše',o.edge,''):row(num(k+'x',o.op==='split'?'Poloha řezu':'X',o.x,''),['mirror','split'].includes(o.op)?'':num(k+'y','Y',o.y,''),bool||['move','array'].includes(o.op)?num(k+'z','Z',o.z,''):''))+
      (['rotate','polar'].includes(o.op)?num(k+'angle','Úhel',o.angle,'°'):'')+
      (['array','polar'].includes(o.op)?num(k+'count','Počet',o.count,''):'')+
      row(i?btn('upOp:'+i,'arrow-up','','Posunout výš','soft'):'',i<s.ops.length-1?btn('downOp:'+i,'arrow-down','','Posunout níž','soft'):'',
        btn('cloneOp:'+i,'copy','','Kopírovat operaci','soft'),btn('dropOp:'+i,'trash-2','Odebrat','','danger')),i===s.ops.length-1)
    }).join('')+row(small('op','plus','Přidat operaci')))
}
export function sketchSVG(s,preview=null){
  const radius=(s.w*s.w/4+s.d*s.d)/(2*s.d)
  const angle=Math.acos(1-s.d/radius)
  const arc=Array.from({length:61},(_,i)=>[s.w/2+radius*Math.sin(angle*(i/30-1)),s.d-radius+radius*Math.cos(angle*(i/30-1))])
  const ps=s.shape==='arc'?arc:poly(s)?s.points:s.shape==='polygon'?Array.from({length:Math.max(3,Math.min(256,s.sides))},(_,i)=>[s.w/2*(1+Math.cos(i*2*Math.PI/s.sides)),s.d/2*(1+Math.sin(i*2*Math.PI/s.sides))]):rectangle(s.w,s.shape==='circle'?s.w:s.d)
  const b=bounds([...ps,[0,0],[s.w,s.d],...(preview?.curves||[]).flat().map(pt=>pt.slice(0,2))])
  const k=Math.max(100,b.w,b.d)/620
  const ellipse=(o,x=0,y=0)=>'<ellipse cx="'+(x+o.w/2)+'" cy="'+(y+(o.shape==='circle'?o.w:o.d)/2)+'" rx="'+o.w/2+'" ry="'+(o.shape==='circle'?o.w:o.d)/2+'"/>'
  let body='<g fill="#e9b46b16" stroke="#efb16b" stroke-width="'+k*1.6+'">'+(['circle','ellipse'].includes(s.shape)?ellipse(s):'<polygon points="'+ps.map(a=>a.join(',')).join(' ')+'"/>')+'</g>'
  if(preview?.curves?.length&&(s.shape==='spline'||s.rounds))body='<path d="'+preview.curves.filter(c=>c.length>1).map(c=>'M'+c.map(p=>p.slice(0,2).join(',')).join(' ')).join(' ')+'" fill="none" stroke="#efb16b" stroke-width="'+k*1.6+'"/>'
  body+=guidesSVG(s,preview,b,k)
  for(const o of s.ops.filter(o=>!o.disabled&&['cut','add','common'].includes(o.op)))body+='<g fill="#14171b88" stroke="#80c7d7" stroke-width="'+k*1.4+'" stroke-dasharray="'+k*6+' '+k*3+'">'+(['polygon','arc','poly'].includes(o.shape)?'<g transform="translate('+o.x+' '+o.y+')"><polygon points="'+toolOutline(o).map(p=>p.join(',')).join(' ')+'"/></g>':o.shape==='rect'?'<rect x="'+o.x+'" y="'+o.y+'" width="'+o.w+'" height="'+o.d+'"/>':ellipse(o,o.x,o.y))+'</g>'
  for(const e of edges(ps)){
    const c=add(mul(add(e.a,e.b),.5),mul(e.n,-22*k))
    if(!['circle','ellipse','arc'].includes(s.shape))body+='<text x="'+c[0]+'" y="'+c[1]+'" text-anchor="middle" fill="#d9e3ea">'+round(e.len)+'</text>'
    if(poly(s))body+='<circle data-point="'+e.i+'" cx="'+e.a[0]+'" cy="'+e.a[1]+'" r="'+6*k+'" fill="#ffca8d"/><text x="'+(e.a[0]+9*k)+'" y="'+(e.a[1]+16*k)+'" fill="#ffca8d">'+(e.i+1)+'</text>'
  }
  return '<svg viewBox="'+[b.l-100*k,b.t-100*k,b.w+200*k,b.d+200*k].join(' ')+'" width="100%" height="100%" font-family="Segoe UI" font-size="'+14*k+'">'+body+'</svg>'
}
function toolOutline(o){
  if(o.shape==='poly')return o.points
  if(o.shape==='polygon')return Array.from({length:Math.max(3,Math.min(256,o.sides||6))},(_,j)=>[o.w/2*(1+Math.cos(j*2*Math.PI/(o.sides||6))),o.d/2*(1+Math.sin(j*2*Math.PI/(o.sides||6)))])
  const r=(o.w*o.w/4+o.d*o.d)/(2*o.d),theta=Math.acos(1-o.d/r)
  return Array.from({length:61},(_,i)=>[o.w/2+r*Math.sin(theta*(i/30-1)),o.d-r+r*Math.cos(theta*(i/30-1))])
}
export function changePoints(s,mode,index,value){
  check(Number.isFinite(value)&&index>=0&&index<s.points.length,'Zvolte existující hranu nebo bod.')
  const p=copy(s.points),e=edges(p)[index],at=(index+1)%p.length
  if(mode==='mirror')s.points=p.map(([x,y])=>[2*value-x,y])
  if(mode==='move')s.points=p.map(([x,y])=>[x+value,y])
  if(mode==='extend')s.points[at]=add(e.b,mul(e.u,value))
  if(mode==='offset'){
    const lines=edges(p)
    s.points=lines.map((l,i)=>{
      const prev=lines[(i+p.length-1)%p.length]
      const v=add(prev.n,l.n),den=v[0]*l.n[0]+v[1]*l.n[1]
      check(Math.abs(den)>.0001,'Vrcholy mají opačné hrany.')
      return add(l.a,mul(v,-value/den))
    })
  }
}
