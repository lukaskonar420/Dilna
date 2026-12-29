import {check,round,clamp} from './project.js'
import {axes,names,makeLink} from './docking.js'
import {envelope} from './templates.js'
import {$,form,num,row,note,select,toggle,section} from './ui.js'

export function pattern({nx,ny,nz,dx,dy,dz},size){
  const count=nx*ny*nz
  check([nx,ny,nz].every(n=>Number.isSafeInteger(n)&&n>=1)&&count>1,'Počet v každém směru musí být celé číslo od 1. Přidejte alespoň jednu kopii.')
  check((count-1)*size<=500,'Rozdělte opakování na menší celky do 500 nových objektů.')
  check([dx,dy,dz].every(Number.isFinite)&&!(nx>1&&!dx||ny>1&&!dy||nz>1&&!dz),'Zadejte nenulovou rozteč pro každý opakovaný směr.')
  const list=[]
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)
    if(i||j||k)list.push({x:round(i*dx),y:round(j*dy),z:round(k*dz)})
  return list
}

export async function repeatForm(objects){
  const box=envelope(objects)
  const data=await form('Opakovat výběr',note('Počty zahrnují originál. Rozteč je vzdálenost mezi stejnými body kopií. Pro opačný směr použijte zápornou hodnotu.')+
    ['x','y','z'].map((a,i)=>row(num('n'+a,'Počet · '+a.toUpperCase(),i?1:2,''),num('d'+a,'Rozteč · '+a.toUpperCase(),box[axes[i]]))).join('')+
    note('Každá kopie si ponechá vlastní vazby mezi vybranými výrobky.'),'Vytvořit kopie')
  return data&&pattern(data,objects.length)
}

const local=[{0:'Vlevo',0.5:'Střed',1:'Vpravo'},{0:'Vzadu',0.5:'Střed',1:'Vpředu'},{0:'Dole',0.5:'Střed',1:'Nahoře'}]
export async function dockForm(p,objects){
  check(objects.length===1||objects.length===2,'Zvolte vzor a poté s Ctrl přidejte jeden navazující výrobek.')
  const target=objects.at(-1),options=p.objects.filter(o=>o!==target)
  check(options.length,'Přidejte ještě jeden výrobek, ke kterému chcete objekt připojit.')
  check(!target.support,'Nejprve odpojte společnou desku.')
  const base=(objects.length===2?objects[0]:options.find(b=>b.id===target.link?.id))||options[0]
  const link=target.link?.mode==='dock'&&target.link.id===base.id?target.link:makeLink(base)
  const positions=(k,t)=>row(...local.map((values,i)=>select(k+'.'+i,t+' · '+'XYZ'[i],link[k][i],values)))
  const fit=axes.map(k=>{
    const f=link.fit?.[k]
    return row(select('fit.'+k+'.key',names[k]+' podle',f?.key||'',{'':'Bez vazby',...names}),
      num('fit.'+k+'.factor','Násobek',f?.factor??1,''),num('fit.'+k+'.add','Přidat',f?.add??0))
  }).join('')
  const presets={custom:'Vlastní body',right:'Vpravo',left:'Vlevo',top:'Nahoře',bottom:'Dole',front:'Vpředu',back:'Vzadu',center:'Stejný střed'}
  const result=form('Vazba · '+target.name,'<div class="dockForm">'+
    select('base','Vzor',base.id,Object.fromEntries(options.map((o,i)=>[o.id,(i+1)+' · '+o.name+' ('+o.w+' × '+o.h+')'])))+
    select('side','Připojit',link===target.link?'custom':'right',presets)+positions('anchor','Vzor')+positions('pivot','Výrobek')+
    row(...link.offset.map((v,i)=>num('offset.'+i,'Posun '+'XYZ'[i],v)),num('angle','Úhel',link.angle,'°'))+
    (target.type==='cad'?'':section('Rozměry řízené vzorem','ruler',note('Rozměr vzoru × násobek + přídavek v mm. Záporný přídavek rozměr zmenší.')+fit))+
    note('Vazba nahradí dosavadní ukotvení. Přímým posunutím výrobku se odpojí.')+'</div>','Propojit')
  const root=$('dialog').querySelector('.dockForm')
  const field=k=>root.querySelector('[data-field="'+k+'"]')
  root.onchange=e=>{
    if(e.target!==field('side')){if(/^(anchor|pivot)\./.test(e.target.dataset.field))field('side').value='custom';return}
    if(e.target.value==='custom')return
    const preset=makeLink(base,e.target.value)
    for(const k of ['anchor','pivot'])preset[k].forEach((v,i)=>field(k+'.'+i).value=v)
  }
  const data=await result
  if(!data)return
  const next={mode:'dock',id:data.base,angle:data.angle,fit:{}}
  for(const name of ['anchor','pivot','offset'])next[name]=axes.map((_,i)=>Number(data[name][i]))
  for(const k of axes)if(data.fit?.[k].key)next.fit[k]=data.fit[k]
  return {id:target.id,link:next}
}

const qualities={auto:'Automatická',high:'Vysoká',balanced:'Vyvážená',eco:'Úsporná'}
export async function settings(view,prefs){
  const root=document.body
  const result=form('Pracovní prostředí','<div class="workspaceForm">'+
    select('quality','Grafická kvalita',view.quality,qualities)+note('Nyní · '+qualities[view.effectiveQuality]+'. Automatika přizpůsobí stíny a rozlišení složitosti scény.')+
    section('Pracovní plocha','panels-top-left',
    select('density','Hustota panelů',prefs.density||'normal',{normal:'Běžná',compact:'Kompaktní'})+
    select('mini','Výška výkresů',prefs.mini||26,{20:'20 %',26:'26 %',34:'34 %',42:'42 %'})+
    row(toggle('left','Knihovna',!root.classList.contains('noLeft')),toggle('right','Vlastnosti',!root.classList.contains('noRight')))+
    row(toggle('grid','Mřížka',view.grid.visible),toggle('dim','Kóty',view.dim)))+
    note('Šířku panelu upravíte tažením za okraj. Klávesou Tab přepnete na celou plochu.')+'</div>','Uložit', '<button type="button" class="soft" id="resetWorkspace">Výchozí</button>')
  $('resetWorkspace').onclick=()=>{
    for(const [k,v] of Object.entries({quality:'auto',density:'normal',mini:26,dim:true,grid:true,left:true,right:true})){
      const e=$('dialog').querySelector('[data-field="'+k+'"]')
      if(e.type==='checkbox')e.checked=v
      else e.value=v
    }
    $('resetWorkspace').dataset.reset='yes'
  }
  const state=await result
  if(!state)return
  return {...($('resetWorkspace')?.dataset.reset?{}:prefs),...state}
}
export function applyPreferences(view,data){
  const body=document.body
  for(const k of ['left','right']){
    body.classList.toggle(k==='left'?'noLeft':'noRight',data[k]===false)
    const n=data[k+'Width']
    if(Number.isFinite(n))body.style.setProperty('--'+k,clamp(n,205,450)+'px')
    else body.style.removeProperty('--'+k)
  }
  body.classList.toggle('compact',data.density==='compact')
  body.style.setProperty('--mini',([20,26,34,42].includes(+data.mini)?data.mini:26)+'%')
  if(typeof data.grid==='boolean')view.grid.visible=data.grid
  if(typeof data.dim==='boolean')view.dim=data.dim
  view.setQuality(Object.hasOwn(qualities,data.quality)?data.quality:'auto')
}
