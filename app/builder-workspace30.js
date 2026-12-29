import {button} from './builder-panel.js'
import {icons} from './ui.js'

export function resizePanels(dlg,signal){
  let active
  function resize(e){
    if(!active)return
    const box=dlg.getBoundingClientRect(),left=active==='left'
    const opposite=dlg.querySelector(left?'.bcRight':'.bcLeft').offsetWidth
    const px=left?e.clientX-box.left:box.right-e.clientX
    dlg.style.setProperty('--bc-'+active,Math.min(box.width-opposite-326,520,Math.max(left?210:256,px))+'px')
  }
  dlg.addEventListener('pointerdown',e=>{
    if(!e.target.dataset.resize)return
    e.preventDefault()
    active=e.target.dataset.resize
    e.target.setPointerCapture(e.pointerId)
  },{signal})
  dlg.addEventListener('pointermove',resize,{signal})
  dlg.addEventListener('lostpointercapture',()=>active=null,{signal})
  dlg.addEventListener('dblclick',e=>{
    if(e.target.dataset.resize)dlg.style.removeProperty('--bc-'+e.target.dataset.resize)
  },{signal})
}

export function popup(dlg,x,y,n,locked,hidden,isolated){
  if(!n)return
  dlg.querySelector('.bcContext')?.remove()
  const menu=document.createElement('div')
  menu.className='bcContext'
  menu.innerHTML=button('focusPart','focus','Zaměřit')+button('hide','eye-off',hidden?'Zobrazit dílec':'Skrýt dílec')+
    button('isolate','scan',isolated?'Zrušit izolaci':'Izolovat')+button('lock','lock',locked?'Odemknout':'Uzamknout')+
    (locked?'':button('clone','copy','Kopie')+button('mirror','flip-horizontal-2','Zrcadlit')+
      (n.kind!=='rod'?button('tab:machining','circle','Obrábění')+button('tab:bands','layers','Hrany')+button('tab:joints','link','Spoje'):'')+button('remove','trash-2','Odebrat','','danger'))+
    button('resetView','eye','Obnovit zobrazení')
  dlg.append(menu);icons(menu)
  const rect=dlg.getBoundingClientRect()
  menu.style.left=Math.max(0,Math.min(x-rect.left,rect.width-menu.offsetWidth-5))+'px'
  menu.style.top=Math.max(0,Math.min(y-rect.top,rect.height-menu.offsetHeight-5))+'px'
}

export function annotate(dlg,selected,hidden,isolated,locked){
  for(const row of dlg.querySelectorAll('.bcTree button')){
    const id=row.dataset.b.slice(7)
    row.classList.toggle('bcGhost',hidden.has(id)||!!isolated.size&&!isolated.has(id))
    row.classList.toggle('bcLocked',locked.has(id))
    row.classList.toggle('bcSolo',isolated.has(id))
  }
  for(const [key,active,label] of [['lock',locked.has(selected),'Odemknout'],['hide',hidden.has(selected),'Zobrazit'],['isolate',isolated.has(selected),'Vše']]){
    const b=dlg.querySelector('.bcVisibility [data-b="'+key+'"]')
    if(b&&active){b.classList.add('active');b.lastChild.textContent=label}
  }
  if(locked.has(selected))for(const e of dlg.querySelectorAll('.bcRight :is(input,select,button)'))
    if(!e.closest('.bcVisibility,.bcPages'))e.disabled=true
}
