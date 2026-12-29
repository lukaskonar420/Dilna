import {members,updateDefaults,editableSize,dimensions,replaceConstruction,retitle} from './templates.js'
import {esc} from './drawing.js'
import {form,text,num,row,note,$,set,valueOf,ico,icons} from './ui.js'
import {check,round} from './project.js'
import {openBuilder} from './builder.js'

const fields={w:'Šířka',h:'Výška',d:'Hloubka'}
const measurement=o=>[o.w,o.h,o.d].map(round).join(' × ')+' mm'
export function templateControls(o,i,count){
  if(o.mesh||o.type==='model')return ''
  if(count>12)return '<details class="templateValues" data-object="'+i+'" data-lazy><summary>'+
    esc(o.name)+'<small>'+measurement(o)+'</small></summary></details>'
  const root='values.'+i+'.'
  const inputs=Object.keys(fields).filter(key=>editableSize(o,key)).map(k=>num(root+k,fields[k],o[k],''))
  const extra=[]
  if(o.type==='builder'||o.type==='cabinet'){
    extra.push(row(num(root+'t','Deska T',o.t,''),num(root+'back','Záda B',o.back,''),num(root+'gap','Spára G',o.gap,'')))
  }
  if(o.type==='cabinet'){
    extra.push(num(root+'plinth','Výška soklu',o.plinth))
    const counts=Object.entries({shelves:'Police',doors:'Dvířka',drawers:'Zásuvky'})
      .filter(([key])=>o.sections.some(s=>s[key]==null)&&!(key==='doors'&&o.appliance))
      .map(([key,title])=>num(root+key,title,o[key],''))
    if(counts.length)extra.push(row(...counts))
    if(o.sections.length>1)extra.push(note('Vlastní počty v jednotlivých sekcích zůstanou zachované.'))
  }
  for(const [j,p] of (o.params||[]).entries()){
    extra.push('<label class="tplParam"><span>'+esc(p.label||p.id)+'<small>'+esc(p.id)+'</small></span>'+
      '<input type="text" autocomplete="off" spellcheck="false" maxlength="180" data-field="'+root+'params.'+j+'" value="'+esc(p.value)+'">'+
      '<output data-param="'+j+'"></output></label>')
  }
  if(o.type==='builder')extra.push('<button class="soft" type="button" data-construction="'+i+'">'+ico('component')+'Upravit konstrukci</button>')
  if(!inputs.length&&!extra.length)return ''
  return '<details class="templateValues" data-object="'+i+'"'+(count===1?' open':'')+'><summary>'+esc(o.name)+
    '<small></small></summary>'+(inputs.length?row(...inputs):'')+extra.join('')+'</details>'
}

export async function editDefaults(source,variant,category,options={}){
  const list=members(source)
  let draft=source,timer,candidate
  const body=text('name','Název',options.name??source.name)+category+
    note('Rozměry jsou v mm. Hodnoty řízené vazbou se přepočítají.'+
      (list.some(o=>o.type==='builder')?' U vlastních parametrů lze zadat číslo nebo vzorec, například W-2*T.':''))+
    '<div class="tplObjects">'+list.map((o,i)=>templateControls(o,i,list.length)).join('')+
    '</div><div role="status" class="tplResult"></div>'
  const pending=form(variant?'Nová varianta':'Upravit šablonu',body,variant?'Vytvořit':'Uložit',
    '<button type="button" class="soft" data-restore>Obnovit hodnoty</button>')
  const root=$('dialog').querySelector('form')
  const get=sel=>root.querySelector(sel)
  const status=get('.tplResult')
  function message(text,error=false){
    status.textContent=text
    status.classList.toggle('error',error)
  }
  function preview(){
    clearTimeout(timer)
    candidate=null
    try{
      const data={},report=[]
      for(const field of root.querySelectorAll('[data-field]')){
        check(field.value.trim(),'Vyplňte všechna pole.')
        set(data,field.dataset.field,valueOf(field))
      }
      candidate=updateDefaults(draft,data,false,report)
      const items=members(candidate)
      for(const detail of root.querySelectorAll('[data-object]')){
        const i=Number(detail.dataset.object),o=items[i]
        detail.querySelector('summary small').textContent=measurement(o)
        for(const label of detail.querySelectorAll('[data-param]')){
          const key=o.params[label.dataset.param].id
          label.textContent=round(report[i].params[key])
        }
      }
      check(!items.some(o=>o.support?.misaligned),'Skříňky pod společnou deskou musí mít záda v jedné řadě a stejnou horní výšku.')
      const count=report.reduce((n,r)=>n+r.count,0)
      message(measurement(dimensions(candidate))+(count?'   ·   '+count+' dílců':''))
      return candidate
    }catch(error){
      candidate=null
      message(error.message,true)
      for(const label of root.querySelectorAll('[data-param],summary small'))label.textContent='–'
    }
  }
  root.addEventListener('input',()=>{
    clearTimeout(timer)
    timer=setTimeout(preview,110)
  })
  // Large assemblies only need controls for the products the user opens.
  // Keep the summary dimensions of all other products synchronized.
  root.addEventListener('toggle',e=>{
    const detail=e.target
    if(!detail.open||!detail.hasAttribute('data-lazy'))return
    const i=Number(detail.dataset.object)
    detail.outerHTML=templateControls(members(draft)[i],i,1)
    icons(root)
    preview()
    get('[data-object="'+i+'"] summary')?.focus({preventScroll:true})
  },true)
  root.addEventListener('submit',e=>{
    if(preview())return
    e.preventDefault()
    e.stopImmediatePropagation()
    status.scrollIntoView({block:'nearest'})
  },true)
  get('[data-restore]').onclick=()=>{
    draft=source
    for(const detail of root.querySelectorAll('[data-object]')){
      const i=Number(detail.dataset.object)
      detail.outerHTML=templateControls(list[i],i,list.length)
    }
    icons(root)
    preview()
  }
  root.addEventListener('click',async e=>{
    const button=e.target.closest('[data-construction]')
    if(!button)return
    const base=preview()
    if(!base){status.scrollIntoView({block:'nearest'});return}
    const index=Number(button.dataset.construction)
    try{
      let next
      const object=await openBuilder({object:members(base)[index],library:options.library,materials:{...options.materials,...base.materials},
        beforeSave:product=>{next=replaceConstruction(base,index,product,options.resources)}})
      if(!object||!root.isConnected)return
      draft=next
      if(draft.item)get('[data-field=name]').value=draft.name
      const changed=members(draft)[index]
      button.closest('details').outerHTML=templateControls(changed,index,1)
      icons(root)
      preview()
    }catch(error){
      message(error.message,true)
      status.scrollIntoView({block:'nearest'})
    }
  })
  preview()
  const result=await pending
  clearTimeout(timer)
  if(!$('dialog').open)root.remove()
  if(result)return variant?retitle(candidate,candidate.name,candidate.category,true):candidate
}
