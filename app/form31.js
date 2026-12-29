// Preserve the input path even when a failed recipe evaluation is wrapped
// with the product or board name. A live preview must never steal the caret.
const names={u:'poloha U',v:'poloha V',count:'počet kusů',width:'šířka',height:'výška',
  diameter:'průměr otvoru',depth:'hloubka',countU:'počet U',countV:'počet V',
  stepU:'rozteč U',stepV:'rozteč V',thickness:'tloušťka pásky',trim:'přídavek jádra',
  allowance:'přídavek pásky',radius:'poloměr',angle:'úhel',material:'materiál hrany'}
export function fieldError(field,message){
  return Object.assign(new Error(message),{field})
}
export function readField(obj,key,calc,def){
  const value=obj[key]??def,label=names[key]||key
  if(value==null||String(value).trim()==='')throw fieldError(key,'chybí '+label+'.')
  try{return calc(value)}
  catch(e){throw fieldError(key,label+' – '+e.message)}
}
export function locate(error,prefix='',path=''){
  return fieldError(path+(error.field||''),prefix+error.message)
}
export function indicate(root,error,focus=false,attribute='data-mkey'){
  for(const old of root.querySelectorAll('[aria-invalid="true"]'))old.removeAttribute('aria-invalid')
  if(!error)return
  const key=error.field
  const field=key&&Array.from(root.querySelectorAll('['+attribute+']')).find(el=>el.getAttribute(attribute)===key)
  if(!field)return
  field.setAttribute('aria-invalid','true')
  if(!focus)return
  for(let parent=field.parentElement;parent&&parent!==root;parent=parent.parentElement)
    if(parent.tagName==='DETAILS')parent.open=true
  field.focus({preventScroll:true})
  field.scrollIntoView({block:'nearest'})
}
