import {reuseObject,round} from './project.js'

// Position-only commits change four number inputs at most. Check every other
// property as well so detaching a link, a wall or a counter refreshes its UI.
const pose=['x','y','z','angle']
export function poseOnly(previous,next){
  return !!previous&&!!next&&(previous===next||
    reuseObject({...previous,x:next.x,y:next.y,z:next.z,angle:next.angle},next))
}
export function patchPose(host,previous,next){
  if(!poseOnly(previous,next))return false
  for(const k of pose){
    if(previous[k]===next[k])continue
    const input=host.querySelector('[data-field="o.'+k+'"]')
    if(!input)return false
    input.value=input.defaultValue=String(round(next[k]))
  }
  return true
}

// Update an inspector in place. Native controls must survive the change event
// from the preceding input, otherwise focus and the pending click are lost.
function reconcile(a,b){
  if(!a.isEqualNode(b)){
    if(a.nodeType!==1){a.nodeValue=b.nodeValue;return}
    const keep=k=>k==='open'&&a.tagName==='DETAILS'||k==='style'&&a.tagName==='I'
    for(const k of a.getAttributeNames())if(!keep(k)&&!b.hasAttribute(k))a.removeAttribute(k)
    for(const k of b.getAttributeNames())if(!keep(k)&&b.getAttribute(k)!==a.getAttribute(k))a.setAttribute(k,b.getAttribute(k))
    sync(a,b)
  }
  if(a.tagName==='INPUT'){
    if(a.value!==b.value)a.value=b.value
    if(a.checked!==b.checked)a.checked=b.checked
  }
  if(a.tagName==='SELECT'&&a.value!==b.value)a.value=b.value
}
function sync(host,next){
  let a=host.firstChild
  for(const b of Array.from(next.childNodes)){
    if(!a){host.append(b);continue}
    const after=a.nextSibling
    if(a.nodeName!==b.nodeName||a.dataset?.field!==b.dataset?.field||a.dataset?.act!==b.dataset?.act)a.replaceWith(b)
    else reconcile(a,b)
    a=after
  }
  while(a){const after=a.nextSibling;a.remove();a=after}
}
export function inspectorHTML(host,markup,same){
  if(!same){host.innerHTML=markup;return}
  const template=document.createElement('template')
  template.innerHTML=markup
  sync(host,template.content)
}
export function stableHTML(host,markup){
  if(host.lastMarkup===markup)return
  host.lastMarkup=markup
  host.innerHTML=markup
}
