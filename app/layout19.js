import {$,form,num,row,select,valueOf} from './ui.js'
import {round} from './project.js'
import {bounds,outline,rotate,highest} from './geometry.js'
import {layoutActions,layoutContext,layoutPlan,applyLayout} from './layout19-model.js'

const axes={x:'X · šířka',y:'Y · hloubka',z:'Z · výška'}
const targets={first:'První vybraný celek',selection:'Celý výběr',room:'Místnost',custom:'Vlastní souřadnice'}
const center=([a,b])=>(a+b)/2
const format=n=>round(n).toLocaleString('cs-CZ')

// Project coordinates only. No user text is inserted into the SVG.
export function layoutDiagram(ctx,plan,room){
  const shifts=new Map()
  for(const {unit,delta} of plan.movements||[])for(const o of unit.items)shifts.set(o.id,delta)
  const front=plan.axis==='z'
  const project=o=>{
    const shape=outline(o)
    if(!front)return shape
    const {l,r}=bounds(shape),a=-o.z,b=a-highest(o)
    return [[l,a],[r,a],[r,b],[l,b]]
  }
  const before=ctx.all.map(project)
  const after=before.map((poly,i)=>poly.map(([x,y])=>{
    if(plan.op==='rotate'){
      const [u,v]=rotate([x-plan.x,y-plan.y],plan.angle)
      return [u+plan.x,v+plan.y]
    }
    if(plan.op==='mirror')return plan.axis==='x'?[2*plan.value-x,y]:[x,2*plan.value-y]
    const move=shifts.get(ctx.all[i].id)
    return plan.axis==='x'?[x+move,y]:[x,y+(front?-move:move)]
  }))
  const pivot=plan.op==='rotate'?[plan.x,plan.y]:null
  const walls=front?[[ctx.room.x[0],0],[ctx.room.x[1],0],[ctx.room.x[1],-ctx.room.z[1]],[ctx.room.x[0],-ctx.room.z[1]]]:room.points
  const b=bounds([...before.flat(),...after.flat(),...walls,...(pivot?[pivot]:[])])
  const scale=Math.min(440/b.w,136/b.d)
  const xy=([x,y])=>[round(230+(x-b.cx)*scale),round(78+(y-b.cy)*scale)]
  const draw=ps=>ps.map(points=>'M'+points.map(pt=>xy(pt).join(',')).join('L')+'Z').join('')
  let marker=''
  if(pivot){
    const [x,y]=xy(pivot)
    marker='<g transform="translate('+x+' '+y+')" stroke="#fdd092"><circle r="5" fill="#14171b"/><path d="M-8 0H8 M0 -8V8"/></g>'
  }
  if(plan.op==='mirror'){
    const [x,y]=xy([plan.value,plan.value])
    marker='<path d="'+(plan.axis==='x'?'M'+x+' 2V154':'M2 '+y+'H458')+'" stroke="#fdd092" stroke-dasharray="6 3"/>'
  }
  return '<svg viewBox="0 0 460 156" aria-label="'+(front?'Nárys':'Půdorys')+' po úpravě" role="img" style="width:100%;display:block;background:#191c21;border-radius:6px">'+
    '<path d="'+draw([walls])+'" fill="#252a31" stroke="#59616b"/>'+
    '<path d="'+draw(before)+'" stroke="#b3bfca" stroke-dasharray="3 2" fill="none"/>'+
    '<path d="'+draw(after)+'" stroke="#f5ba73" fill="#f5ba73" fill-opacity=".26"/>'+marker+'</svg>'
}

export async function layoutSelection(p,selection,update){
  const ids=[...selection]
  const whole=layoutContext(p,ids)
  const single=layoutContext(p,ids,'objects')
  const op=whole.units.length===1?'rotate':'align'
  const fixed=whole.extra||whole.units.length!==single.units.length||single.affected.length
  const body='<div class="dockForm" data-layout19>'+
    row(select('op','Operace',op,layoutActions),select('scope','Zacházení s výběrem','whole',{
      whole:'Celé skupiny a vazby',objects:'Výrobky jednotlivě'}))+
    '<div class="subtle" data-count></div>'+
    '<div data-diagram></div><div class="subtle" data-legend></div>'+
    select('axis','Směr','x',axes)+
    select('edge','Zarovnat','low',{low:'Začátek',center:'Střed',high:'Konec'})+
    select('reference','Podle čeho','first',targets)+
    num('coordinate','Souřadnice',0)+num('gap','Světlá mezera',50)+
    num('angle','Úhel otočení',90,'°')+
    select('pivot','Vztažný bod','selection',{...targets,selection:'Střed výběru',first:'Střed prvního celku',room:'Střed místnosti'})+
    row(num('px','Souřadnice X',center(whole.selection.x)),num('py','Souřadnice Y',center(whole.selection.y)))+
    '<div class="subtle" role="status" data-info></div><div class="subtle" data-hint></div></div>'
  const answer=form('Přesné rozmístění',body,'Použít')
  const root=$('dialog').querySelector('[data-layout19]')
  const button=root.closest('form').querySelector('[type=submit]')
  const fields=Object.fromEntries([...root.querySelectorAll('[data-field]')].map(e=>[e.dataset.field,e]))
  const show=(key,on)=>{
    const e=fields[key]
    e.closest('label').hidden=!on
    e.disabled=!on
    if(e.type==='number')e.required=on
  }
  const el=k=>root.querySelector('[data-'+k+']')
  function adapt(){
    const op=fields.op.value,mirror=op==='mirror',rot=op==='rotate',align=op==='align'
    const ctx=fields.scope.value==='whole'?whole:single
    const custom=(mirror||rot)&&fields.pivot.value==='custom'
    fields.axis.options[2].hidden=mirror
    fields.axis.options[2].disabled=mirror
    if(mirror&&fields.axis.value==='z')fields.axis.value='x'
    const axis=fields.axis.value
    show('scope',fixed)
    show('axis',!rot)
    show('edge',align)
    show('reference',align)
    show('coordinate',align&&fields.reference.value==='custom')
    show('gap',op==='gap')
    show('angle',rot)
    show('pivot',rot||mirror)
    show('px',custom&&(rot||axis==='x'))
    show('py',custom&&(rot||axis==='y'))
    fields.px.closest('.row').hidden=!custom
    const edges=axis==='x'?['Levý okraj','Pravý okraj']:axis==='y'?['Zadní okraj','Přední okraj']:['Spodní hrana','Horní hrana']
    fields.edge.options[0].textContent=edges[0]
    fields.edge.options[2].textContent=edges[1]
    const hidden=ctx.all.filter(o=>o.hidden).length
    el('count').textContent='Celky '+ctx.units.length+'   ·   Výrobky '+ctx.all.length+
      (ctx.extra?'   ·   Přidáno vazbou nebo skupinou '+ctx.extra:'')+(hidden?'   ·   Skryté '+hidden:'')
    const hints=[]
    if(ctx.affected.length)hints.push('Vazby přesouvaných výrobků se odpojí včetně společných desek. Skupiny zůstanou zachované.')
    if(ctx.all.some(o=>o.wall)&&(rot||axis!=='z'))hints.push('Přesunuté výrobky se odpojí od stěn.')
    if(ctx.all.some(o=>o.fitRoof))hints.push('Výška pod střechou se po potvrzení přepočítá.')
    if(op==='gap')hints.push('První celek ve směru osy zůstane na místě.')
    if(op==='equal'||op==='centers')hints.push('Krajní celky zůstanou na místě.')
    el('hint').textContent=hints.join(' ')
    const info=el('info')
    try{
      const options=Object.fromEntries(Object.entries(fields).map(([key,e])=>[key,valueOf(e)]))
      const plan=layoutPlan(ctx,options)
      el('diagram').innerHTML=layoutDiagram(ctx,plan,p.room)
      el('legend').textContent=(plan.axis==='z'?'Nárys':'Půdorys')+'   ·   Čárkovaně původní poloha, zlatě nová'
      const offset=plan.movements?.reduce((max,m)=>Math.max(max,Math.abs(m.delta)),0)
      if(offset!==undefined&&offset<1e-9)throw Error('Výrobky už jsou na zadaném místě.')
      info.textContent=plan.info+(offset!==undefined?'   ·   Největší posun '+format(offset)+' mm':'')
      info.style.color='#f5ba73'
      button.disabled=false
    }catch(error){
      el('diagram').replaceChildren()
      el('legend').textContent=''
      info.textContent=error.message
      info.style.color='#f5a188'
      button.disabled=true
    }
  }
  root.oninput=adapt
  root.onchange=adapt
  adapt()
  const options=await answer
  root.oninput=root.onchange=null
  if(options)return update(layoutActions[options.op],doc=>applyLayout(doc,ids,options))
}
