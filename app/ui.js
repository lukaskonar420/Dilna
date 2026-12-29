import {esc} from './drawing.js'
import {round} from './project.js'
export const $=id=>document.getElementById(id)
export function icons(root=document){
  root.querySelectorAll('i[data-icon]:not([style])').forEach(i=>i.style.setProperty('--icon','url("icons/'+i.dataset.icon+'.svg")'))
}
export const ico=id=>id?'<i data-icon="'+id+'"></i>':''
export const btn=(act,icon,label='',title='',cls='',attrs='')=>'<button type="button" data-act="'+esc(act)+'" title="'+esc(title||label)+'" class="'+cls+'" '+attrs+'>'+ico(icon)+(label?'<span>'+esc(label)+'</span>':'')+'</button>'
export const small=(act,icon,label,title='',cls='soft')=>btn(act,icon,label,title,cls)
export const row=(...values)=>'<div class="row">'+values.join('')+'</div>'
export const block=html=>'<div class="block">'+html+'</div>'
export const note=text=>'<div class="subtle">'+esc(text)+'</div>'
export const section=(title,icon,body,open=true)=>'<details '+(open?'open':'')+'><summary>'+ico(icon)+esc(title)+'</summary>'+body+'</details>'
export const field=(title,html,cls='')=>'<label class="field '+cls+'"><span>'+esc(title)+'</span>'+html+'</label>'
export const num=(key,title,val,unit='mm',cls='')=>field(title,'<span class="value"><input type="number" step="any" data-field="'+key+'" value="'+(val==null?'':round(val))+'">'+(unit?'<em>'+unit+'</em>':'')+'</span>',cls)
export const text=(key,title,val,kind='text')=>field(title,'<input type="'+kind+'" data-field="'+key+'" value="'+esc(val)+'">')
export const toggle=(key,title,val)=>field(title,'<input type="checkbox" data-field="'+key+'" '+(val?'checked':'')+'>')
export const options=(values,current)=>Object.entries(values).map(([v,name])=>'<option value="'+esc(v)+'" '+(String(current)===v?'selected':'')+'>'+esc(name)+'</option>').join('')
export const select=(key,title,val,choices)=>field(title,'<select data-field="'+key+'">'+options(choices,val)+'</select>')
export const tab=(a,icon,label,active,title='')=>btn(a,icon,label,title,active?'active':'')
export const valueOf=e=>e.type==='checkbox'?e.checked:e.type==='number'?(e.value===''?0:Number(e.value)):e.value
export function set(obj,key,val){
  const keys=key.split('.')
  for(const k of keys.slice(0,-1)){
    if(['__proto__','constructor','prototype'].includes(k))throw Error('Chybná vlastnost.')
    obj=obj[k]??={}
  }
  obj[keys.at(-1)]=val
}
export function form(title,body,ok='Použít',extra=''){
  const dialog=$('dialog')
  if(dialog.open)dialog.close()
  dialog.cancelForm?.()
  dialog.innerHTML='<form><h2>'+esc(title)+'</h2>'+body+'<div class="actions">'+extra+'<button type="button" class="soft" data-cancel>Zavřít</button>'+(ok?'<button class="primary" type="submit">'+esc(ok)+'</button>':'')+'</div></form>'
  icons(dialog)
  dialog.showModal()
  return new Promise(resolve=>{
    const finish=value=>{
      dialog.removeEventListener('close',onClose)
      delete dialog.cancelForm
      resolve(value)
    }
    function onClose(){if(!dialog.open)finish(null)}
    dialog.cancelForm=()=>finish(null)
    dialog.addEventListener('close',onClose)
    dialog.querySelector('[data-cancel]').onclick=()=>dialog.close()
    dialog.querySelector('form').onsubmit=e=>{
      e.preventDefault()
      const fields={}
      dialog.querySelectorAll('[data-field]').forEach(e=>set(fields,e.dataset.field,valueOf(e)))
      finish(fields)
      dialog.close()
    }
  })
}
export function pop(anchor,list){
  const pane=$('popup')
  pane.innerHTML=list.map(i=>i?'<button data-act="'+esc(i[0])+'">'+ico(i[1])+'<span>'+esc(i[2])+'</span><small>'+esc(i[3])+'</small></button>':'<hr>').join('')
  icons(pane);pane.hidden=false
  const {left,bottom}=anchor.getBoundingClientRect?.()||{left:anchor.clientX,bottom:anchor.clientY}
  pane.style.left=Math.max(4,Math.min(innerWidth-pane.offsetWidth-5,left))+'px'
  pane.style.top=Math.max(4,Math.min(innerHeight-pane.offsetHeight-5,bottom+4))+'px'
}
export function toast(msg,error=false){
  const box=$('toast')
  box.textContent=msg;box.hidden=false;box.classList.toggle('error',error)
  clearTimeout(toast.timer)
  toast.timer=setTimeout(()=>box.hidden=true,error?6500:3000)
}
export const problem=e=>toast(e.message||String(e),true)
