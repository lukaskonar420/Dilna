import {hierarchy,trail} from './groups.js'
import {pieces} from './furniture.js'
import {$,icons,btn,note} from './ui.js'

const fold=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
const descriptions=new WeakMap()
function describe(objects){
  if(!descriptions.has(objects))descriptions.set(objects,JSON.stringify(objects.map(o=>
    [o.id,o.type,o.name,o.hidden,o.link?.id,o.support?.ids,trail(o)])))
  return descriptions.get(objects)
}

export function renderTree(p,collapsed,selection,roomEdit,part){
  const host=$('tree'),q=fold($('treeSearch').value.trim()),sel=new Set(selection)
  const detail=part?pieces(p.objects.find(o=>o.id===selection[0])).find(b=>b.key===part)?.name||'Těleso':''
  const key=JSON.stringify([q,...collapsed,p.groupNames,part&&selection[0],detail])+describe(p.objects)
  if(host.treeKey!==key){
    const rows=[]
    const branch=(ids,id,icon,label,extra='',hide=false)=>{
      rows.push(ids)
      return '<div class="branch '+(hide?'dim':'')+'">'+btn(id,icon,label)+extra+'</div>'
    }
    const matching=p.objects.filter(o=>!q||[o.name,...trail(o).map(id=>p.groupNames?.[id]||'Skupina')].some(s=>fold(s).includes(q)))
    let html=q?'':branch(null,'room','wallpaper','Místnost')
    const groups=hierarchy(matching)
    const members=new Map()
    if(q)for(const o of p.objects)for(const id of trail(o)){
      if(!members.has(id))members.set(id,[])
      members.get(id).push(o.id)
    }
    function branches(nodes,depth=0){
      for(const {id,o,children,ids} of nodes.values()){
        if(children){
          const shut=!q&&collapsed.has(id)
          const all=members.get(id)||ids
          html+=branch(all,'chooseGroup:'+id,'group',(p.groupNames?.[id]||'Skupina')+' · '+all.length,
            btn('nameGroup:'+id,'pencil','','Přejmenovat skupinu')+(q?'':btn('foldGroup:'+id,shut?'chevron-right':'chevron-down','','Rozbalit nebo sbalit')))
          if(!shut){html+='<div class="treeGroup">';branches(children,depth+1);html+='</div>'}
        }else{
          const icon={model:'armchair',cad:'pentagon',builder:'component'}[o.type]||(depth?'corner-down-right':'box')
          html+=branch([o.id],'only:'+o.id,icon,o.name,
            (o.link||o.support?'<i data-icon="move-3d" title="Navázaný objekt"></i>':'')+btn('visible:'+o.id,o.hidden?'eye-off':'eye','','Viditelnost'),o.hidden)
          if(o.id===selection[0]&&detail)html+=branch([o.id],'parts','corner-down-right',detail)
        }
      }
    }
    branches(groups)
    const top=host.scrollTop
    host.innerHTML=html||note('Žádná shoda v projektu.')
    host.treeRows=Array.from(host.querySelectorAll('.branch'),(el,i)=>[el,rows[i]])
    host.scrollTop=top
    host.treeKey=key
    $('objectCount').textContent=(q?matching.length+'/':'')+p.objects.length
    icons(host)
  }
  for(const [row,ids] of host.treeRows){
    const active=ids?ids.every(id=>sel.has(id)):roomEdit
    if(active!==row.active){row.classList.toggle('active',active);row.active=active}
  }
}
