// Distances in mm. CLP0001 TD-032/1EN, p. 3 (factory setting), see docs/SPOJE32.md.
// The plate moves the pivot, not the edge of the door. Never clamp TB to the chart.
import {findComponent31} from './components31.js'
import {fieldError} from './form31.js'
export const hingeCodes={
  '71B3590':['Naložený · INSERTA',11], '71B3550':['Naložený · vruty',11],
  '71B3690':['Polonaložený · INSERTA',1.5], '71B3650':['Polonaložený · vruty',1.5],
  '71B3790':['Vložený · INSERTA',-7], '71B3750':['Vložený · vruty',-7],
  '9073605':['Naložený · Sensys TH52',12.5]
}
export const hingePlates={'173H7100':'CLIP 0 mm','173H7130':'CLIP 3 mm','9075080':'Sensys 0 mm'}
export const dim32=x=>String(Math.round(x*100)/100).replace('.',',')
export function hinge32(code,plate){
  if(!Object.hasOwn(hingeCodes,code))throw fieldError('code','Neznámý závěs.')
  const hettich=code==='9073605',inset=hingeCodes[code][1]===-7
  const allowed=hettich?['9075080']:inset?['173H7100']:['173H7100','173H7130']
  plate=plate??allowed[0]
  if(!allowed.includes(plate))throw fieldError('secondaryCode','Pro '+code+' vyberte podložku '+allowed.join(' nebo ')+'.')
  const template=findComponent31(hettich?'hettich-sensys':code.endsWith('90')?'blum-clip':'blum-clip-screw')
  const c=template.code===code?template:findComponent31('blum-clip-'+code)
  return {...template.jointDefaults,manufacturer:c.brand,name:c.name,code,secondaryCode:plate,
    secondaryName:plate==='173H7130'?'Křížová podložka CLIP 3 mm':template.jointDefaults.secondaryName,
    base:hingeCodes[code][1]-(plate==='173H7130'?3:0),fixings:true}
}
export function hingeOptions(overlay,inset){
  const options=[]
  for(const code of Object.keys(hingeCodes)){
    if((hingeCodes[code][1]===-7)!==inset)continue
    for(const plate of code==='9073605'?['9075080']:inset?['173H7100']:['173H7100','173H7130']){
      const recipe=hinge32(code,plate)
      const tb=overlay-recipe.base
      if(tb>=3&&tb<=7)options.push({recipe,tb})
    }
  }
  return options
}
// Upper bound of nearest tabulated gap sizes, never interpolated. Only for R=1.
const minGap=[
  [.5,.8,1,1.2,1.5,1.8,2.2,2.7,3.5,4.3],
  [.5,.8,1,1.2,1.4,1.7,2,2.5,3.1,3.8],
  [.5,.8,.9,1.2,1.4,1.7,2,2.4,2.9,3.4],
  [.5,.8,.9,1.2,1.3,1.6,1.9,2.3,2.7,3.2],
  [.5,.8,.9,1.1,1.3,1.6,1.9,2.2,2.6,3]
]
export function requiredGap(code,d,tb){
  if(code==='9073605'&&d>=15&&d<=24&&tb>=3&&tb<=7)
    return sensysGap[Math.ceil(d)-15][[3,4,4.5,5,6,7].findLastIndex(x=>x<=tb)]
  if(!code?.startsWith('71B')||d<16||d>26||tb<3||tb>7)return
  return minGap[Math.floor(tb)-3][[16,18,19,20,21,22,23,24,25,26].findIndex(x=>x>=d)]
}
export function fixings(ctx,j,pair,count){
  if(!j.fixings||!Object.hasOwn(hingeCodes,j.code))return 0
  const {a,b}=pair
  function add(board,mate,blum){
    const type='screw',length=blum?15:13
    const thick=board===a?board[{x:'w',y:'d'}[pair.faceA[0]]]:board.d
    if(length>=thick)throw fieldError('fixings','Vrut délky '+length+' mm vyžaduje silnější dílec než '+dim32(thick)+' mm.')
    ctx.features[board.key].hardware.push({id:'s:'+j.id+':'+mate.key+':'+board.key,accessoryFor:j.id,mate:mate.key,
      name:blum?'Vrut 3,5 × 15 mm':'Vrut k misce 3,5 × 13 mm · ověřit',code:'',manufacturer:'',
      type,category:'fastener',count:count*2,unit:'ks'})
  }
  // 9075080 has integral euro screws. INSERTA comes with expansion anchors.
  const blum=j.code!=='9073605',screw=!j.code.endsWith('90')
  if(blum)add(a,b,true)
  if(screw)add(b,a,blum)
  return count*2*(Number(blum)+Number(screw))
}

// Sensys 8645i, Hettich Technical information, printed pp. 19 and 58.
// R=1 mm, nominal adjustment. Use the smaller of the neighbouring C values.
const sensysGap=[
  [.2,.2,.2,.2,.2,.2],[.3,.3,.3,.3,.3,.3],[.4,.4,.4,.4,.4,.4],
  [.6,.6,.6,.6,.6,.5],[.8,.8,.8,.8,.7,.7],[1.1,1,1,1,1,.9],
  [1.4,1.3,1.3,1.3,1.2,1.2],[2.2,1.8,1.7,1.6,1.6,1.5],
  [3,2.6,2.4,2.2,2,1.9],[3.9,3.4,3.2,3,2.6,2.4]
]
const tableH=[[1000,7.7],[1700,13.7],[2000,17.1],[2400,22],[2600,22],[2800,22]]
export function loadGuide32(b,code,kg){
  const sensys=code==='9073605'
  if(b.w>(sensys?600:650)||kg>22||b.h>(sensys?2800:2500)||b.w>=b.h)return null
  if(sensys)return 2+tableH.findIndex(([h,m])=>b.h<=h&&kg<=m)
  const extra=b.w>600?1:0
  return 2+extra+[6,12,17,22].findIndex(x=>kg<=x)
}
// SAT on a sampled door swing. This is the editor's simple pivot path, not
// a manufacturer's four-bar linkage or a certification of installation space.
function sweptDoor(b,left,angle,others){
  const sign=left?1:-1,origin=b.x+(left?0:b.w),front=b.y+b.d
  const stop=Math.min(180,angle)
  for(let degree=Math.min(5,stop);degree>0;degree=Math.min(stop,degree+5)){
    const a=sign*degree*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
    const x=origin+sign*c*b.w/2+s*b.d/2,y=front+sign*s*b.w/2-c*b.d/2
    const u=Math.abs(c),v=Math.abs(s)
    for(const q of others){
      const dx=q.x+q.w/2-x,dy=q.y+q.d/2-y
      if(2*Math.abs(dx)>=q.w+u*b.w+v*b.d-.001||2*Math.abs(dy)>=q.d+u*b.d+v*b.w-.001||
        2*Math.abs(dx*c+dy*s)>=b.w+u*q.w+v*q.d-.001||2*Math.abs(dy*c-dx*s)>=b.d+u*q.d+v*q.w-.001)continue
      return {name:q.node.name+(q.n>1?' '+(q.i+1):''),degree}
    }
    if(degree===stop)break
  }
}
export function assemblyReview32(pair,j,solution){
  const {a,b,left,points}=pair
  const messages=[]
  const measured=!!String(j.frontWeight??'').trim()
  const kg=measured?Number(String(j.frontWeight).replace(',','.')):b.w*b.d*b.h*700/1e9
  if(!Number.isFinite(kg)||kg<=0||kg>1000)throw fieldError('frontWeight','Zadejte hmotnost celého čela v kg nebo ponechte pole prázdné.')
  const swing=b.calc(b.node.swing??95)
  const known=Object.hasOwn(hingeCodes,j.code)
  messages.push((measured?'Zadaná hmotnost ':'Odhad bez úchytky při 700 kg/m³ · ')+dim32(kg)+' kg')
  if(known){
    const recommended=loadGuide32(b,j.code,kg)
    if(!recommended)messages.push('Čelo '+dim32(b.w)+' × '+dim32(b.h)+' mm je mimo tabulku rozměrů nebo hmotnosti. Vyžádejte návrh dodavatele.')
    else messages.push((points.length<recommended?'Prověřit počet · ':'')+'Orientačně '+recommended+' závěsů na čelo, v tomto spoji '+points.length+'.')
    if(swing>110)messages.push('Otevření '+dim32(swing)+'° překračuje 110° závěsu. Snižte úhel v nastavení dvířek.')
    if(j.code==='9073605'&&(points.at(-1)-points[0]<280||points[0]<60||points[0]>100||b.h-points.at(-1)<60||b.h-points.at(-1)>100))
      messages.push('Sensys · ověřte krajní závěsy 60–100 mm od konců a rozpětí nejméně 280 mm.')
    if(!j.fixings)messages.push('Vruty nejsou započtené. Ověřte vlastní zásobu.')
  }
  if(b.angle%360!==0){messages.push('Šikmá sestava vyžaduje samostatnou kontrolu dráhy.');return messages}
  const others=solution.items.filter(q=>q!==a&&q!==b&&q.angle%360===0&&q.z<b.z+b.h&&b.z<q.z+q.h)
  const hit=sweptDoor(b,left,swing,others)
  if(hit)messages.push('Modelová dráha při '+dim32(hit.degree)+'° zasahuje do dílce '+hit.name+'. Ověřte na vzorku.')
  // The simplified envelope is deliberately advisory. Never infer a recess,
  // shorten a shelf or move a hinge from this test alone.
  const x=b.x+pair.edge,y=a.y+a.d-(pair.inset?b.d+1.5:0)
  const near=others.find(q=>q.x<x+(left?18:0)&&q.x+q.w>x-(left?0:18)&&q.y<y&&q.y+q.d>y-68&&
    points.some(z=>q.z<b.z+z+24&&q.z+q.h>b.z+z-24))
  if(near)messages.push('U podložky ověřte montážní prostor pro '+near.node.name+(near.n>1?' '+(near.i+1):'')+'.')
  const gaps=others.filter(q=>q.node.kind==='door'&&Math.abs(q.y-b.y)<.01)
    .map(q=>left?b.x-q.x-q.w:q.x-b.x-b.w).filter(x=>x>=0)
  const gap=Math.min(...gaps)
  if(gap<2*pair.minGap)messages.push('Mezi sousedními čely je jen '+dim32(gap)+' mm. Zkontrolujte společnou spáru při současném otevření.')
  return messages
}
