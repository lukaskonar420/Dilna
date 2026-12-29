import {check} from './project.js'

const both=[0,1]
const times=(n,fn)=>{
  check(Number.isInteger(n)&&n>=0&&n<=100,'Počet musí být celé číslo od 0 do 100.')
  for(let i=0;i<n;i++)fn(i)
}
const members=(len,n,t)=>{check(n>0&&len>t*(n+1),'Příčky se nevejdou. Snižte počet nebo tloušťku.');return (len-t)/n}
const cuts=(len,n,gap)=>{check(n&&len>gap*(n-1),'Pro lamely chybí místo.');return (len-gap*(n-1))/n}

export function joinery(o,box,drawer,subcab){
  const {w,d,h,t,leg:l,apron:a,overhang:e,mat,back}=o
  check(t>=4&&t<=160&&Math.min(w,h,d)>t,'Zkontrolujte rozměry a tloušťku materiálu.')
  for(const name of ['draw','storage','pad','seatBars','shelf','topBars','slats','pegs','trays','headBars','ties','arm','chaise'])if(name in o)check(o[name]>=0,'Záporný rozměr není přípustný.')
  if(o.type==='frame'&&o.storage)check(Number.isInteger(o.drawers)&&o.drawers>0,'Zadejte alespoň jednu zásuvku.')
  const base=h-t
  if(o.type==='frame'){
    check(l>0&&e>=0&&a>=0&&(o.baseStyle==='pedestal'||w>2*(l+e)&&d>2*e+2*l)&&base>a,'Zmenšete průřez podnože, přesah nebo výšku lubu.')
    const u=w-2*e, v=d-2*e, s=o.baseStyle
    if(s==='return'){
      const b=o.arm
      check(b>e*2+l*2&&b<Math.min(w,d)-l,'Zkontrolujte šířku obou ramen stolu.')
      box('top','Deska L',0,0,base,w,d,t,mat,{plan:[[0,0],[w,0],[w,b],[b,b],[b,d],[0,d]]})
      const f=e+l
      for(const [i,[x,y]] of [[e,e],[w-f,e],[w-f,b-f],[b-f,b-f],[b-f,d-f],[e,d-f]].entries())box('leg'+i,'Noha '+(i+1),x,y,0,l,l,base)
      box('long','Dlouhý lub',f,e,base-a,w-f*2,t,a)
      box('short','Boční lub',e,f,base-a,t,d-f*2,a)
      return
    }
    if(o.topBars){
      const size=cuts(d,o.topBars,6)
      times(o.topBars,i=>box('top'+i,'Prkno desky '+(i+1),0,i*(size+6),base,w,size,t))
    }else box('top','Stolová deska',0,0,base,w,d,t,mat,o.rounded?{axis:'z'}:{})
    if(s==='pedestal'){
      const foot=Math.min(w,d)*.63
      check(l<foot,'Zmenšete průměr středové nohy.')
      box('foot','Kruhová základna',(w-foot)/2,(d-foot)/2,0,foot,foot,t,'ink',{axis:'z'})
      box('leg','Sloupek',(w-l)/2,(d-l)/2,t,l,l,base-2*t,mat,{axis:'z'})
      box('plate','Nosný disk',(w-foot)/2,(d-foot)/2,base-t,foot,foot,t,mat,{axis:'z'})
    }else if(s==='trestle'){
      for(const i of both){
        const x=i?w-e-l:e
        box('foot'+i,'Patka',x,e,0,l,v,l*.6)
        box('leg'+i,'Stojina',x,(d-l)/2,l*.6,l,l,base-l*1.2)
        box('beam'+i,'Příčník',x,e,base-l*.6,l,v,l*.6)
      }
      box('tie','Rozpěra',e+l,(d-t)/2,base*.35,u-2*l,t,l)
    }else if(s==='storage'||s==='double'){
      const b=o.storage,n=s==='double'?2:1,span=u-b*n-(n===1?t:0)
      check(b>150&&span>=280,'Mezi podpěrami chybí místo. Snižte šířku kontejneru.')
      times(n,i=>subcab('case'+i,i?w-e-b:e,e,0,b,base,v))
      if(n===1)box('side','Bočnice',w-e-t,e,0,t,v,base)
      box('rail','Zadní clona',e+b,e,base*.53,span,t,base*.47)
    }else{
      const k=s==='slab'?t:l,span=u-2*k,front=d-e,dx=e+k
      const apron=o.apronT??t,face=o.drawerFrontT??t,shelf=o.shelfT??t
      if(a)check(apron>=4&&apron<=160&&apron*2<v&&(s==='slab'||apron<=l),'Zmenšete tloušťku lubu. Na nohách nesmí být širší než jejich průřez.')
      for(const i of both){
        const x=i?w-e-k:e
        if(s==='slab')box('side'+i,'Bočnice '+(i+1),x,e,0,t,v,base)
        else{
          for(const j of both)box('leg'+i+j,'Noha '+(i*2+j+1),x,j?front-l:e,0,l,l,base)
          if(a)box('end'+i,'Krátký lub',x+(l-apron)/2,e+l,base-a,apron,v-2*l,a)
        }
      }
      if(a)box('rear','Zadní lub',dx,e,base-a,span,apron,a)
      if(o.draw){
        const step=span/o.draw,b=base-a,D=v-apron-face
        check(a>=45&&step>50&&face>=4&&face<=160&&D>48,'Na zásuvku chybí místo. Zvětšete výšku lubu, zmenšete tloušťku čela nebo snižte počet zásuvek.')
        times(o.draw,i=>{
          const x=dx+i*step
          drawer('tray'+i,x+12,e+apron,b+10,step-24,D-8,a-20,o.open?D*.65:0)
          box('tray'+i+'front','Čelo zásuvky '+(i+1),x+2,front-face+(o.open?D*.65:0),b+2,step-4,face,a-4,o.front||mat)
        })
      }else if(a&&s!=='slab')box('frontApron','Přední lub',dx,front-apron,base-a,span,apron,a)
      const n=o.shelf||0
      if(n){
        const step=(base-a-85)/n
        check(shelf>=4&&shelf<=160&&step>shelf,'Police se nevejdou pod lub. Upravte jejich počet nebo tloušťku.')
        times(n,i=>box('shelf'+i,'Police '+(i+1),dx,e,85+i*step,span,v,shelf))
      }
    }
  }else if(o.type==='seat'){
    const z=o.seat-t-(o.pad||0),n=o.rails,b=h-o.seat
    check(z>a&&l>0&&l*2<Math.min(w,d)&&b>3*t&&n>=1,'Zkontrolujte sedák, průřez nohy a výšku opěradla.')
    const X=w-2*l,D=d-2*l
    for(const i of both){
      const x=i?w-l:0
      box('rear'+i,'Zadní noha',x,0,0,l,l,h)
      box('leg'+i,'Přední noha',x,d-l,0,l,l,z)
      box('rail'+i,'Boční lub',x+(l-t)/2,l,z-a,t,D,a)
      box('apron'+i,'Příčný lub',l,i?d-t:0,z-a,X,t,a)
      if(o.arms){
        const top=o.seat+b*.48
        box('support'+i,'Podpěra',x,d-l,o.seat,l,l,top-o.seat)
        box('arm'+i,'Područka',x,l,top,l,d-l,t)
      }
      if(o.ties){
        check(o.ties+l<z-a,'Snižte podpěru nohou.')
        box('tie'+i,'Trnož',x,l,o.ties,t,D,l)
      }
    }
    if(o.ties)box('step','Opěrka nohou',l,d-l,o.ties,X,l,l)
    const boards=o.seatBars||1,bar=cuts(d-l,boards,6)
    times(boards,i=>box('seat'+i,'Sedák '+(i+1),0,l+i*(bar+6),z,w,bar,t))
    if(o.pad)box('pad','Čalounění',0,l,z+t,w,d-l,o.pad,'rough_linen',{radius:20})
    const rail=Math.min(b*.15,70)
    if(o.cross){
      check(n*rail<b,'Příčky se překrývají, snižte jejich počet.')
      times(n,i=>box('cross'+i,'Příčka '+(i+1),l,0,h-rail-i*b/n,X,t,rail))
    }else{
      box('crest','Horní vlys',l,0,h-rail,X,t,rail)
      box('low','Dolní vlys',l,0,o.seat+rail*.5,X,t,rail)
      const size=X/(2*n+1)
      times(n,i=>box('slat'+i,'Opěradlo '+(i+1),l+size*(2*i+1),0,o.seat+rail*1.5,size,t,b-rail*2.5))
    }
  }else if(o.type==='grid'){
    const {cols:n,tiers:m}=o
    const sx=members(w,n,t),sz=members(h,m,t)
    check(n*m<=300&&back>=0&&back<d,'Zmenšete počet polí nebo tloušťku zad.')
    if(o.stair){
      check(n===m&&!back,'Schodový regál vyžaduje stejný počet sloupců a pater bez zad.')
      times(n+1,i=>box('side'+i,'Stojina '+(i+1),i*sx,0,0,t,d,Math.min(n,n-i+1)*sz+t))
      times(n,i=>times(n-i+1,j=>box('shelf'+i+'-'+j,'Police '+(i+1)+' / '+(j+1),i*sx+t,0,j*sz,sx-t,d,t)))
    }else{
      if(back)box('back','Záda',0,0,0,w,back,h)
      times(m+1,i=>box('shelf'+i,'Vodorovná deska '+(i+1),0,back,i*sz,w,d-back,t))
      times(m,i=>{
        const count=o.stagger&&i%2?n-1:n
        const step=members(w,count,t)
        times(count+1,j=>box('partition'+i+'-'+j,'Příčka '+(i+1)+' / '+(j+1),j*step,back,t+i*sz,t,d-back,sz-t))
      })
    }
  }else if(o.type==='organizer'){
    const {slats:n,pegs:m,trays:q}=o
    if(n){
      const width=w/(1.45*n-.45)
      times(n,i=>box('slat'+i,'Lamela '+(i+1),width*1.45*i,0,0,width,t,h))
      for(const j of both)box('tie'+j,'Příčný vlys',0,t,j?h-2*t:0,w,t,2*t)
    }else box('back','Nosná deska',0,0,0,w,t,h)
    const offset=n?2*t:t
    const step=h/(q+1),r=Math.min(24,h*.09,w/(m+1)*.52)
    check(!q||step>t*2,'Zmenšete počet polic.')
    times(q,i=>box('shelf'+i,'Police '+(i+1),0,offset,h-t-i*step,w,d-offset,t))
    const z=q?step*.84:h*.46
    if(n&&m)box('rail','Lišta háčků',0,t,z-r,w,t,3*r)
    times(m,i=>box('peg'+i,'Kolík '+(i+1),w*(i+1)/(m+1)-r/2,offset,z,r,Math.min(88,d-offset),r,'brass',{axis:'y'}))
  }else if(o.type==='platform'){
    const {count:n,rail,deck,mattress}=o,X=w-2*t,D=d-2*t
    const upper=h-430,first=o.loft?upper:deck
    const slat=20,foot=o.bunk||o.loft?h:first+25
    check(n>=3&&X>200&&D>250&&first>=rail&&rail>=80&&mattress>=0&&first+mattress<=h&&(!o.bunk||upper-rail>first+mattress+350),'Zkontrolujte výšku roštu, matraci, příčky a čela.')
    if(o.headBars){
      const size=X/(2*o.headBars+1)
      for(const j of both)box('post'+j,'Sloupek čela',j?w-t:0,0,0,t,t,h)
      for(const j of both)box('cross'+j,'Vlys čela',t,0,j?h-t:first-t,X,t,t)
      times(o.headBars,j=>box('slatHead'+j,'Výplň čela '+(j+1),t+(2*j+1)*size,0,first,size,t,h-first-t))
    }else box('head','Čelo',0,0,0,w,t,h)
    box('foot','Čelo u nohou',0,d-t,0,w,t,foot)
    if(o.sideBack)box('rest','Zadní opěra',0,t,first+25,t,D,h-first-25)
    for(const [i,z] of (o.bunk?[first,upper]:[first]).entries()){
      const prefix='bed'+i+'-',L=z+25-rail
      for(const j of both){
        box(prefix+'side'+j,'Bočnice',j?w-t:0,t,L,t,D,rail)
        box(prefix+'strip'+j,'Nosná lišta',j?w-2*t:t,t,z-slat-35,t,D,35)
      }
      if(o.double)box(prefix+'spine','Středový nosník',(w-t)/2,t,L,t,D,z-slat-L)
      const u=o.double?2:1,bar=Math.min(84,D/n*.69)
      times(u,k=>{
        times(n,j=>box(prefix+'bar'+k+'-'+j,'Lať roštu '+(j+1),t+k*X/u,t+(j+.5)*D/n-bar/2,z-slat,X/u,bar,slat,'beech'))
        if(mattress)box(prefix+'mattress'+k,'Matrace',t+k*X/u,t,z,X/u,D,mattress,'rough_linen',{radius:27})
      })
    }
    if(o.storage){
      const span=D/o.storage,height=first+25-rail-16
      times(o.storage,j=>{
        const y=t+j*span
        box('pull'+j+'front','Čelo úložného boxu '+(j+1),0,y+3,8,t,span-6,height)
        box('pull'+j+'base','Dno boxu',t,y+6,10,X,span-12,t)
        for(const i of both)box('pull'+j+'side'+i,'Bok boxu',t,y+6+i*(span-12-t),10+t,X,t,height-t-4)
        box('pull'+j+'rear','Záda boxu',w-2*t,y+6+t,10+t,t,span-12-2*t,height-t-4)
      })
    }
    if(o.bunk||o.loft){
      for(const j of both)box('guard'+j,'Horní zábrana',j?w-t:0,t,h-130,t,D-(j?0:450),130)
      const x=0,steps=Math.floor((upper-rail)/260)
      for(const j of both)box('ladder'+j,'Žebřík · stojina',x,d-450+j*(410-t),0,t,36,o.bunk?first+25-rail:upper+25-rail)
      times(steps,j=>{
        const z=150+j*255
        if(!o.bunk||z+28<first+25-rail||z>first+25)box('rung'+j,'Příčka žebříku',x,d-414,z,t,374-t,28)
      })
      if(o.bunk)for(const j of both)box('ladderUp'+j,'Žebřík · stojina',x,d-450+j*(410-t),first+25,t,36,upper-first-rail)
    }
  }else if(o.type==='lounge'){
    const {arm,cloth,seats:n,seat}=o
    const H=o.ottoman?h:seat,z=l+t,d1=d-(o.chaise||0),B=o.ottoman?0:Math.min(d1*.24,190),step=(w-2*arm)/n
    check(n>0&&step>100&&d1>250&&z+2*t<H&&arm>=0&&l>0&&h>=H,'Zkontrolujte sedáky, područky a podnož.')
    for(const i of both)for(const j of both)box('leg'+i+j,'Noha',i?w-95:35,j?d1-95:35,0,60,60,l,'ink')
    box('base','Nosná deska',0,0,l,w,d1,t)
    if(o.chaise){
      box('return','Podnož lenošky',arm,d1,l,step,o.chaise,t)
      for(const i of both)box('outLeg'+i,'Noha lenošky',arm+25+i*(step-110),d-90,0,60,60,l,'ink')
    }
    const pad=(key,name,x,y,z,w,d,h)=>box(key,name,x,y,z,w,d,h,cloth,{radius:Math.min(42,w/4,d/4,h/4)})
    if(arm)for(const j of both)pad('arm'+j,'Područka',j?w-arm:0,0,z,arm,d1,H-z+(h-H)*.45)
    times(n,i=>{
      const x=arm+i*step
      pad('seat'+i,'Sedák '+(i+1),x+3,B,z,step-6,(i?d1:d)-B,H-z)
      if(B)pad('back'+i,'Opěradlo '+(i+1),x+2,0,z,step-4,B,h-z)
    })
  }
}
