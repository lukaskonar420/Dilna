import {rectangle,round,check} from './project.js'
import {bounds} from './geometry.js'
import {localOutline} from './spatial.js'
import {esc} from './drawing.js'
import {boxProfile,cutDepth} from './renderShape.js'

const cutList=b=>b.holesXZ?.length?b.holesXZ:b.holes||[]
const pageSize=8
const pageCount=b=>Math.max(1,Math.ceil((cutList(b).length||b.plan?.length||b.profile?.length||0)/pageSize))
export function sheets(o,b,cat){
  return Array.from({length:pageCount(b)},(_,page)=>sheet(o,b,cat,page))
}

export const faceNames=['Pravá','Levá','Horní','Spodní','Přední','Zadní']
export function orientation(b){
  const axes=[{n:b.w,label:'X',faces:[1,0]},{n:b.d,label:'Y',faces:[5,4]},{n:b.h,label:'Z',faces:[3,2]}]
  const slant=b.profile&&!boxProfile(b)
  const plan=b.plan||b.holes?.length||b.axis==='z'
  const index=plan?2:slant||b.holesXZ?.length||b.axis==='y'?1:b.axis==='x'?0:[0,1,2].sort((a,c)=>axes[a].n-axes[c].n)[0]
  const [u,v]=axes.filter((_,i)=>i!==index),t=axes[index]
  const simple=!b.axis&&!b.radius&&!slant&&!b.plan&&!cutList(b).length
  const path=plan?localOutline(b):slant?b.profile:rectangle(u.n,v.n)
  const frame=bounds(path)
  return {u,v,t,simple,slant,path,frame,edges:[...u.faces,...v.faces]}
}
export function bands(b){
  const {u,v,simple,edges}=orientation(b)
  if(!simple)return null
  const tape=edges.map(i=>b.style?.band?.[i]??0)
  const length=tape.reduce((a,t,i)=>a+(t?(i<2?v.n:u.n):0),0)
  const w=u.n-tape[0]-tape[1],h=v.n-tape[2]-tape[3]
  check(tape.every(n=>n>=0&&n<=6)&&Math.min(w,h)>0,'Zkontrolujte tloušťky hran 0 až 6 mm. Musí zůstat místo na jádro desky.')
  return {tape,length,w,h,edges}
}
export function sheet(o,b,cat,page=0){
  const cuts=cutList(b),first=page*pageSize,count=pageCount(b)
  const suffix=count>1?'    '+(page+1)+' / '+count:''
  const {u,v,t,slant,path,frame,edges}=orientation(b)
  const band=bands(b),scale=Math.min(638/frame.w,398/frame.d)
  const x=385-frame.w*scale/2,z=346-frame.d*scale/2
  const tx=a=>x+(a-frame.l)*scale,ty=a=>z+(v.label==='Z'?frame.b-a:a-frame.t)*scale
  const fmt=n=>round(n).toLocaleString('cs-CZ',{maximumFractionDigits:3})
  const label=(x,y,text,size=16,align='start',color='#192e42',weight=400)=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" text-anchor="'+align+'" fill="'+color+'" font-weight="'+weight+'">'+esc(text)+'</text>'
  const line=(x,y,u,v,c='#a7b3bb',s=1)=>'<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" stroke="'+c+'" stroke-width="'+s+'"/>'
  const tex=cat[b.mat]?.name||b.mat
  let body='<rect width="1120" height="770" fill="white"/><rect x="26" y="26" width="1068" height="718" fill="none" stroke="#667b8b"/>'
  body+=label(52,68,o.name.slice(0,40)+'   /   '+b.name.slice(0,35),23,'start','#192e42',600)+label(1068,68,'Dílna   /   Detail dílce'+suffix,18,'end')
  body+=line(26,94,1094,94)+line(755,94,755,668)+line(26,668,1094,668)
  body+='<polygon points="'+path.map(([a,c])=>[tx(a),ty(c)].join(',')).join(' ')+'" fill="#f3f5f6" stroke="#233f54" stroke-width="2"/>'
  const right=x+frame.w*scale,bottom=z+frame.d*scale
  for(const a of [x,right])body+=line(a,bottom+4,a,bottom+44)+line(a-5,bottom+38,a+5,bottom+28,'#38516a')
  for(const a of [z,bottom])body+=line(right+4,a,right+47,a)+line(right+28,a+5,right+38,a-5,'#38516a')
  body+=line(x,bottom+33,right,bottom+33,'#38516a')+line(right+33,z,right+33,bottom,'#38516a')
  body+=label(385,bottom+57,u.label+'   '+fmt(frame.w),18,'middle')+
    '<g transform="translate('+(right+59)+' 346) rotate(-90)">'+label(0,0,v.label+'   '+fmt(frame.d),18,'middle')+'</g>'
  const tags=[]
  for(const [i,c] of cuts.entries()){
    const X=tx(c.x+c.w/2),Y=ty(c.y+c.d/2),w=c.w*scale,h=c.d*scale
    const active=i>=first&&i<first+pageSize
    const blind=cutDepth(c,t.n)<t.n
    const stroke=active?'#195b6c':'#afbdc5'
    const shape=c.circle?'<circle cx="'+X+'" cy="'+Y+'" r="'+w/2+'"':
      '<rect x="'+(X-w/2)+'" y="'+(Y-h/2)+'" width="'+w+'" height="'+h+'"'
    body+=shape+' fill="'+(blind?'#d4e5e9':'white')+'" stroke="'+stroke+'" stroke-width="1.7"/>'
    if(!active)continue
    let a=X,b=Y
    if(Math.min(w,h)<32){
      // Keep callouts legible even for a vertical series of 5 mm drillings.
      for(let j=0;j<20;j++){
        const angle=j*Math.PI/4,distance=28+Math.floor(j/8)*23
        a=X+distance*Math.cos(angle);b=Y+distance*Math.sin(angle)
        if(a>50&&a<715&&b>115&&b<575&&tags.every(t=>Math.abs(a-t.a)>34||Math.abs(b-t.b)>17))break
      }
    }
    tags.push({a,b,X,Y,i})
  }
  for(const {a,b,X,Y,i} of tags){
    if(a!==X||b!==Y){
      body+=line(X,Y,a,b,'#195b6c')
      body+='<rect x="'+(a-15)+'" y="'+(b-8)+'" width="30" height="16" fill="white"/>'
    }
    body+=label(a,b+4,'V'+(i+1),13,'middle','#195b6c',600)
  }
  if(band){
    const lines=[[x,z,x,bottom],[right,z,right,bottom],[x,ty(0),right,ty(0)],[x,ty(v.n),right,ty(v.n)]]
    for(const [i,n] of band.tape.entries())if(n)body+=line(...lines[i],'#bd6621',4)
  }
  let y=134
  const row=(text,value)=>{body+=label(778,y,text,15,'start','#556d7d')+label(1070,y,String(value).slice(0,26),15,'end');y+=28}
  const sub=text=>{body+=label(778,y,text,17,'start','#1a3b50',600);y+=32}
  sub('Rozměry v mm')
  row('Šířka X',fmt(b.w));row('Hloubka Y',fmt(b.d));row('Výška Z',fmt(slant?frame.d:b.h))
  row('Materiál',tex)
  row('Kresba',b.style?.grain==='vertical'?'Svisle':b.style?.grain==='horizontal'?'Vodorovně':'Podle délky')
  row('Natočení',fmt(b.style?.rotation||0)+'°')
  y+=15
  if(band){
    sub('Opracování hran')
    for(const [j,n] of band.tape.entries())row(faceNames[edges[j]],n?fmt(n)+' mm  /  '+fmt(j<2?v.n:u.n):'—')
    row('Délka hran',fmt(band.length))
    row('Jádro v rovině '+u.label+v.label,fmt(band.w)+' × '+fmt(band.h))
  }else if(cuts.length){
    sub('Obrábění '+(v.label==='Z'?'zepředu':'shora')+'  /  '+u.label+v.label)
    body+=label(778,y,'Kruh má souřadnice středu. Obdélník začíná',13)
    body+=label(778,y+16,'v bodě s nejnižšími souřadnicemi.',13)
    y+=39
    for(const [j,c] of cuts.slice(first,first+pageSize).entries()){
      const a=fmt(c.circle?c.x+c.w/2:c.x),b=fmt(c.circle?c.y+c.d/2:c.y)
      const depth=cutDepth(c,t.n)
      const dims=c.circle?'Ø '+fmt(c.w):fmt(c.w)+' × '+fmt(c.d)
      body+=label(778,y,'V'+(first+j+1),14,'start','#195b6c',600)
      body+=label(820,y,u.label+' '+a+'     '+v.label+' '+b,13)
      body+=label(820,y+14,dims+'    ·    '+(depth<t.n?'hloubka '+fmt(depth):'skrz'),13,'start','#556d7d')
      y+=30
    }
  }else if(slant||b.plan){
    sub('Vrcholy v rovině '+u.label+v.label)
    for(const [i,[a,c]] of path.slice(first,first+pageSize).entries()){
      row('Bod '+(first+i+1),fmt(a)+'  /  '+fmt(c))
      body+=label(tx(a),ty(c)-7,first+i+1,13,'middle','#195b6c',600)
    }
  }else if(b.axis)row('Osa válce',b.axis.toUpperCase())
  body+=label(50,705,'Lokální rovina '+u.label+v.label+'    ·    Rozměr '+t.label+'   '+fmt(t.n)+' mm    ·    Bez měřítka',16)
  body+=label(50,730,'Orientační detail návrhu. Před výrobou ověřte rozměry, spoje, tolerance a technologické přídavky.',14,'start','#556d7d')
  return '<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="770" viewBox="0 0 1120 770" font-family="Segoe UI">'+body+'</svg>'
}
