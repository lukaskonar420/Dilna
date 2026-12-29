import {newSketch32,splitBay32,resizeBay32,addShelf32,setDimension32,bays32,sketchProduct32} from './sketch-model32.js'
import {components31} from './components31.js'
import {esc} from './machining30-preview.js'
import {copy} from './project.js'

const fmt=v=>String(Math.round(v*100)/100).replace('.',',')
const cmd=(id,name,on=false,description='')=>'<button data-sk="'+id+'" class="'+(on?'active':'')+'" title="'+esc(description||name)+'">'+name+'</button>'
const input=(id,name,value)=>'<label>'+name+'<input autocomplete="off" inputmode="decimal" data-size="'+id+'" value="'+fmt(value)+'"></label>'
const material=(key,value,title)=>'<label>'+title+'<select data-mat="'+key+'">'+components31.filter(c=>c.kind==='board'&&c.id.startsWith('egger-')).map(c=>'<option value="'+c.id.slice(6)+'" '+(c.id.slice(6)===value?'selected':'')+'>'+esc(c.decor+' · '+c.code)+'</option>').join('')+'</select></label>'
const rect=(x,y,w,h,fill,attrs='')=>'<rect x="'+x+'" y="'+y+'" width="'+Math.max(1,w)+'" height="'+Math.max(1,h)+'" fill="'+fill+'" '+attrs+'/>'
const text=(x,y,value,size,extra='')=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" font-size="'+size+'" dominant-baseline="middle" '+extra+'>'+esc(value)+'</text>'
function elevation(s,active,selected,doors=[]){
  let labels=''
  const u=Math.max(s.w/560,s.h/470),m=u*40,base=s.h-s.plinth-s.t,top=s.top+s.t
  const bays=bays32(s)
  const oak='#d5bc98',ink='#192028',green='#88dbcc',accent='#ffc47d'
  const grip=1.3*u
  const edge={x:s.w/2,y:s.h+m*.56}
  let content=rect(0,s.top,s.w,s.h-s.top-s.plinth,oak)
  if(s.top)content+=rect(0,0,s.w,s.top,'#8e7561')
  if(s.plinth)content+=rect(0,s.h-s.plinth,s.w,s.plinth,'#636d79')
  content+=text(edge.x,edge.y,fmt(s.w)+' mm',13*u,'data-edit="w"')+
    text(-m*.6,s.h/2,fmt(s.h)+' mm',13*u,'transform="rotate(-90 '+(-m*.6)+' '+(s.h/2)+')" data-edit="h"')
  for(const {i,x,start,width,shelves,clear} of bays){
    const b=s.bays[i],end=x+width,mid=x+width/2
    content+=rect(x,top,width,base-top,active===i?'#293841':ink,'data-field="'+i+'" stroke="'+(active===i?accent:'#52606b')+'" stroke-width="'+grip+'"')
    content+=text(mid,-m*.54,fmt(width),Math.min(14*u,width/5),'data-width="'+i+'"')
    for(let k=0;k<b.drawers;k++){
      content+=rect(x+3,base-(k+1)*166,width-6,162,'#826a51','pointer-events="none"')
      content+=rect(mid-64,base-k*166-86,128,6,oak,'pointer-events="none"')
    }
    for(const [k,shelf] of shelves.entries()){
      const y=s.h-shelf.bottom-s.t,pins=shelf.kind==='adjustable'
      const hit='data-shelf="'+i+':'+k+'"'
      content+=rect(x,y,width,s.t,active===i&&selected===k?accent:pins?green:oak,hit)
      if(pins)for(const px of [x+8,end-8])content+='<circle cx="'+px+'" cy="'+(y+s.t+4)+'" r="'+(u*3.2)+'" fill="'+green+'"/>'
      content+=rect(x,y-5*u,width,s.t+10*u,'transparent',hit)
    }
    for(const [k,z] of clear.entries()){
      if(z<17*u||width<50*u)continue
      const center=s.h-(k?shelves[k-1].bottom+s.t:start)-z/2
      labels+=text(mid,center,fmt(z),12*u,'style="paint-order:stroke;stroke-width:'+(5*u)+';stroke:'+(active===i?'#293841':ink)+'" '+(k<shelves.length?'data-clearance="'+i+':'+k+'"':'pointer-events="none"'))
    }
    if(b.hand){
      const left=b.hand==='left',y=s.h-start
      const hx=left?x:end,cx=left?end:x
      content+='<path d="M'+cx+' '+top+' L'+hx+' '+((top+y)/2)+' L'+cx+' '+y+'" fill="none" stroke="#fdd09c" stroke-dasharray="'+5*u+'" stroke-width="'+grip+'" pointer-events="none"/>'
      // Use the very same closed-face drilling as the production preview.
      const door=doors.find(d=>d.i===i)
      if(door){
        const holes=door.holes.map(op=>({...op,x:door.x+op.u,y:s.h-door.z-op.v}))
        const grips=holes.filter(op=>!op.jointId)
        if(grips.length===2){
          const [a,c]=grips
          content+=rect(a.x-6,a.y-9,c.x-a.x+12,18,ink,'pointer-events="none"')+
            rect(a.x-4,a.y-6,c.x-a.x+8,12,'#e1e9ed','pointer-events="none"')
        }
        for(const hole of holes){
          const cup=hole.diameter===35
          content+='<circle cx="'+hole.x+'" cy="'+hole.y+'" r="'+(hole.diameter/2)+'" fill="'+(cup?'#97d8d1':ink)+'" stroke="'+(cup?'#15282c':'#d7e5ea')+'" stroke-width="'+u+'" pointer-events="none"/>'
        }
      }
    }
    if(i<s.bays.length-1)content+=rect(end-5*u,top,s.t+10*u,base-top,'transparent','data-divider="'+i+'"')
  }
  return '<svg class="elev32" viewBox="'+[-m,-m,s.w+2*m,s.h+2*m].join(' ')+'" aria-label="Nárys skříňky v milimetrech">'+content+labels+'</svg>'
}

export function sketch32(previous){
  return new Promise(resolve=>{
    let s=newSketch32(),i=0,k=-1,ready=false,accepted=null,drag=null,valid=null
    const history=[],redo=[]
    const dlg=document.createElement('dialog')
    dlg.id='sketch32';dlg.setAttribute('aria-label','Nová skříňka v nárysu')
    const get=sel=>dlg.querySelector(sel)
    dlg.innerHTML='<header><b>Nová skříňka</b><span>Nárys · mm</span>'+cmd('undo','Zpět')+cmd('redo','Znovu')+cmd('cancel','✕',false,'Zrušit návrh')+'</header>'+
      '<main><div class="drawing32"><div class="paper32"></div><small>Tažením v prázdné ploše přidejte příčku. Posouvejte příčky i police. Kliknutím na kótu upravíte rozměr.</small></div><aside class="scroll"></aside></main>'+
      '<footer><output aria-live="polite"></output><button data-sk="apply" class="primary">Vytvořit konstrukci</button></footer>'
    document.body.append(dlg)
    const apply=get('[data-sk=apply]'),out=get('output'),side=get('aside'),paper=get('.paper32')
    const error=e=>{out.className='error';out.textContent=e.message}
    const snapshot=()=>copy({s,i,k})
    function restore(state){s=state.s;i=state.i;k=state.k}
    function focus(key){const el=get('[data-size="'+key+'"]');el?.focus();el?.select()}
    function validate(){
      ready=false;valid=null;apply.textContent='Vytvořit konstrukci'
      out.className=''
      try{
        valid=sketchProduct32(s)
        out.textContent=valid.parts+' dílců · '+valid.o.joints.length+' předpisů spojů · '+valid.holes+' otvorů'
      }catch(e){error(e)}
      apply.disabled=!valid
    }
    function render(){
      const top=side.scrollTop
      const b=s.bays[i],l=b.shelves[k],row=bays32(s)[i]
      const controls=cmd('split','+ Příčka')+cmd('adjustable','+ Volná police')+cmd('fixed','+ Pevná police')+
        cmd('left','Levá dvířka',b.hand==='left')+cmd('right','Pravá dvířka',b.hand==='right')+cmd('drawer','+ Zásuvka')
      side.innerHTML='<h3>Korpus</h3><section>'+input('w','Šířka',s.w)+input('h','Výška',s.h)+input('d','Hloubka',s.d)+
        input('t','Deska',s.t)+input('gap','Spára',s.gap)+input('back','Záda',s.back)+'</section>'+
        '<div class="tools32">'+cmd('back','Záda',!!s.back)+cmd('plinth','Sokl',!!s.plinth)+cmd('top','Pracovní deska',!!s.top)+'</div>'+
        (s.plinth||s.top?'<section>'+(s.plinth?input('plinth','Sokl',s.plinth):'')+(s.top?input('top','Prac. deska',s.top):'')+'</section>':'')+
        '<h3>Vybrané pole</h3><div class="tools32">'+s.bays.map((v,j)=>'<button data-bay="'+j+'" class="'+(j===i?'active':'')+'">Pole '+(j+1)+'</button>').join('')+'</div>'+
        '<section>'+input('width','Světlost',b.width)+'<div class="spans32">Odspodu · '+row.clear.map(fmt).join(' / ')+' mm</div></section>'+
        '<div class="tools32">'+controls+(b.drawers?cmd('dropDrawer','− Zásuvka'):'')+(i>0?cmd('merge','− Pole '+(i+1),'','Odstranit toto pole včetně jeho vybavení'):'')+'</div>'+
        (b.shelves.length?'<h3>Police odspodu</h3><div class="tools32">'+b.shelves.map((v,j)=>'<button data-row="'+j+'" class="'+(k===j?'active':'')+'">'+(j+1)+' · '+(v.kind==='fixed'?'Pevná':'Volná')+'</button>').join('')+'</div>':'')+
        (l?'<section>'+input('clearance','Světlost pod',row.clear[k])+input('front','Zepředu L',l.front)+input('rear','Zezadu L',l.rear)+'</section><div class="tools32">'+cmd('switch',l.kind==='fixed'?'Na podpěrky':'Na kolíky')+cmd('remove','Odebrat polici')+'</div><small>Odstupy os na levém konci od hran police. Pravá strana je odsazená o 68 mm.</small>':'')+
        '<h3>Materiál a hrany</h3>'+(s.t===18?material('body',s.body,'Korpus · 18 mm')+material('front',s.front,'Čela · 18 mm'):'<small>Pro tuto tloušťku vyberte konkrétní desku a hrany ve výrobku.</small>')+
        '<small>Volná police má vůli 1 mm na obou koncích. Pevná je kolíkovaná. V konstrukci můžete změnit počty, rozteče a jednotlivé spoje. Před výrobou ověřte únosnost pantů a montážní materiál.</small>'
      side.scrollTop=top
      validate()
      paper.innerHTML=elevation(s,i,k,valid?.doors)
      get('[data-sk=undo]').disabled=!history.length
      get('[data-sk=redo]').disabled=!redo.length
    }
    function modify(change){
      const before=snapshot()
      try{
        change()
        history.push(before);if(history.length>80)history.shift()
        redo.length=0;render()
      }catch(e){restore(before);render();error(e)}
    }
    function activate(n,row){
      i=n;k=row??s.bays[i].shelves.length-1
      render()
    }
    dlg.onclose=()=>{dlg.remove();resolve(accepted)}
    dlg.onkeydown=e=>{
      e.stopPropagation()
      if(e.key==='Enter'&&e.target.matches('input')){
        e.preventDefault();e.target.blur()
      }
      if(e.ctrlKey&&!e.target.matches('input')&&['z','y'].includes(e.key.toLowerCase())){
        e.preventDefault();get(e.key.toLowerCase()==='y'?'[data-sk=redo]':'[data-sk=undo]').click()
      }
    }
    side.onchange=e=>modify(()=>{
      const {size,mat}=e.target.dataset
      if(mat){s[mat]=e.target.value;return}
      const v=Number(e.target.value.trim().replace(',','.'))
      if(!e.target.value.trim()||!Number.isFinite(v)||v<0)throw Error('Zadejte nezápornou kótu v milimetrech.')
      const b=s.bays[i]
      if(size==='width')resizeBay32(s,i,v)
      else if(size==='front'||size==='rear')b.shelves[k][size]=v
      else if(size==='clearance')b.shelves[k].shift+=v-bays32(s)[i].clear[k]
      else setDimension32(s,size,v)
    })
    dlg.onclick=e=>{
      const target=e.target.closest('button,[data-width],[data-edit],[data-clearance]')
      if(!target)return
      const {sk,bay,row,width,edit,clearance}=target.dataset
      if(edit)return focus(edit)
      if(width!==undefined){activate(+width);return focus('width')}
      if(clearance!==undefined){activate(...clearance.split(':').map(Number));return focus('clearance')}
      if(bay!==undefined)return activate(+bay)
      if(row!==undefined)return activate(i,+row)
      if(sk==='cancel')return dlg.close()
      if(sk==='apply'&&valid){
        if(previous?.nodes?.length&&!ready){
          ready=true;apply.textContent='Nahradit návrh'
          out.textContent='Nová konstrukce nahradí aktuální dílce a spoje. Zpět vrátí původní návrh.'
          return
        }
        accepted=valid.o;dlg.close();return
      }
      if(sk==='undo'||sk==='redo'){
        const [from,to]=sk==='undo'?[history,redo]:[redo,history]
        if(from.length){to.push(snapshot());restore(from.pop());render()}
        return
      }
      if(!sk)return
      modify(()=>{
        const b=s.bays[i]
        switch(sk){
          case 'split':splitBay32(s,i);break
          case 'merge':s.bays[i-1].width+=b.width+s.t;s.bays.splice(i,1);i--;k=-1;break
          case 'fixed':case 'adjustable':addShelf32(b,sk);k=b.shelves.length-1;break
          case 'remove':b.shelves.splice(k,1);k=b.shelves.length-1;break
          case 'switch':b.shelves[k].kind=b.shelves[k].kind==='fixed'?'adjustable':'fixed';break
          case 'left':case 'right':b.hand=b.hand===sk?'':sk;break
          case 'drawer':b.drawers++;break
          case 'dropDrawer':b.drawers--;break
          case 'plinth':case 'top':case 'back':s[sk]=s[sk]?0:{top:38,plinth:80,back:6}[sk];break
        }
      })
    }
    function point(e){
      return new DOMPoint(e.clientX,e.clientY).matrixTransform(paper.querySelector('svg').getScreenCTM().inverse())
    }
    paper.onpointerdown=e=>{
      const {field,divider,shelf}=e.target.dataset
      if(e.button!==0||[field,divider,shelf].every(n=>n===undefined))return
      const [n,row]=shelf?shelf.split(':').map(Number):[Number(field??divider),-1]
      drag={before:snapshot(),start:point(e),divider,field,n,row,moved:false}
      paper.setPointerCapture(e.pointerId)
    }
    paper.onpointermove=e=>{
      if(!drag)return
      const p=point(e),{before,start,field,n,row}=drag
      const [dx,dz]=[Math.round(p.x-start.x),Math.round(start.y-p.y)]
      if(!drag.moved&&Math.hypot(dx,dz)<6)return
      drag.moved=true
      restore(copy(before));i=n;k=row
      try{
        if(row>=0)s.bays[n].shelves[row].shift+=dz
        else if(field!==undefined)splitBay32(s,n,Math.round(p.x-bays32(s)[n].x-s.t/2))
        else resizeBay32(s,n,s.bays[n].width+dx)
        drag.ok=true
        out.className=''
        out.textContent='Pole '+(n+1)+' · '+fmt(s.bays[n].width)+' mm · světlosti '+bays32(s)[n].clear.map(fmt).join(' / ')+' mm'
      }catch(e){drag.ok=false;error(e)}
      paper.innerHTML=elevation(s,i,k)
    }
    paper.onpointerup=e=>{
      if(!drag)return
      const d=drag;drag=null
      if(!d.moved)return activate(d.n,d.row>=0?d.row:undefined)
      if(d.ok){history.push(d.before);redo.length=0}else restore(d.before)
      render()
    }
    paper.onpointercancel=()=>{if(drag){restore(drag.before);drag=null;render()}}
    render();dlg.showModal()
  })
}
