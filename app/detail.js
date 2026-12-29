import {round} from './project.js'
import {num,toggle,select,note,row,section,small} from './ui.js'

export function fronts(o,s,i,list){
  const k='o.sections.'+i+'.',doors=s.doors??o.doors,drawers=s.drawers??o.drawers,rows=s.rows||1
  const indices=n=>Array.from({length:n},(_,j)=>j)
  const open=s.open??o.open
  const actual=id=>list.find(t=>t.key==='s'+i+'-'+id)
  const leaf=(j)=>{
    const door=actual('door'+j)
    if(!door)return ''
    return section('Křídlo '+(j+1)+' · '+round(door.w)+' × '+round(door.h),'door-open',
      toggle(k+'openDoors.'+j,'Otevřít',s.openDoors?.[j]??open)+
      (o.slide?'':select(k+'hand.'+j,'Strana pantu',s.hand?.[j]||'auto',{auto:'Střídavě',left:'Levá',right:'Pravá'})),false)
  }
  return (s.rod?num(k+'rodHeight','Výška tyče · 0 auto',s.rodHeight||0):'')+
    ((s.shelves??o.shelves)?num(k+'shelfInset','Odsazení polic',s.shelfInset??12):'')+
    (drawers?section('Zásuvky a pojezdy','layers',
      num(k+'drawerDepth','Hloubka · 0 auto',s.drawerDepth||0)+num(k+'extension','Vysunutí',s.extension??72,'%')+
      note('Uveďte výšky modulů odspodu. Nula dopočítá volné místo.')+
      indices(drawers).map(j=>row(num(k+'heights.'+j,'Zásuvka '+(j+1),s.heights?.[j]||0,''),toggle(k+'openDrawers.'+j,'Vysunout',s.openDrawers?.[j]??open))).join(''),false):'')+
    (doors&&!o.appliance?section('Dělení a otevírání čel','columns-2',
      num(k+'rows','Řady nad sebou',rows,'')+(!o.slide?num(k+'swing','Úhel otevření',s.swing??100,'°'):'')+
      note('Rozteče včetně mezery. Výšky odspodu, šířky zleva. Nula znamená automatický rozměr.')+
      (doors>1?indices(doors).map(j=>num(k+'doorWidths.'+j,'Šířka '+(j+1),s.doorWidths?.[j]||0)).join(''):'')+
      (rows>1?indices(rows).map(j=>num(k+'rowHeights.'+j,'Výška '+(j+1),s.rowHeights?.[j]||0)).join(''):'')+
      indices(doors*rows).map(leaf).join('')+row(small('resetFronts:'+i,'rotate-ccw','Sjednotit dělení')),false):'')
}

export function kitControls(o,cat,material){
  const n=(k,title,unit='mm',value=o[k])=>num('o.'+k,title,value,unit)
  const on=(k,title)=>toggle('o.'+k,title,o[k])
  const base=n('t','Tloušťka desky')
  let fields=''
  if(o.type==='frame'){
    const s=o.baseStyle
    fields=n('overhang','Přesah desky')+
      (['legs','slab'].includes(s)?n('apron','Výška lubu')+n('shelf','Počet polic','',o.shelf||0):'')+
      (s==='legs'?n('topBars','Prkna desky · 0 celistvá','',o.topBars||0)+n('draw','Zásuvky v lubu','',o.draw||0):'')+
      (['legs','slab'].includes(s)&&o.apron?n('apronT','Tloušťka lubu','mm',o.apronT??o.t):'')+
      (['legs','slab'].includes(s)&&o.shelf?n('shelfT','Tloušťka polic','mm',o.shelfT??o.t):'')+
      (s==='legs'&&o.draw?n('drawerFrontT','Tloušťka čel zásuvek','mm',o.drawerFrontT??o.t)+material(cat,'front','Čela',o.front||o.mat):'')+
      (s==='return'?n('arm','Šířka ramene'):'')+
      (o.storage?n('storage','Šířka kontejneru')+n('drawers','Zásuvky','',o.drawers||3)+material(cat,'front','Čela',o.front||o.mat):'')+
      (o.storage||o.draw?on('open','Vysunout zásuvky'):'')
  }else if(o.type==='seat'){
    fields=n('seat','Výška sedáku')+n('apron','Výška lubu')+n('rails','Příčky opěradla','')+
      n('seatBars','Prkna sedáku','',o.seatBars||1)+n('pad','Polstr · 0 bez', 'mm',o.pad||0)+
      n('ties','Trnož · 0 bez','mm',o.ties||0)+on('arms','Přidat područky')+on('cross','Vodorovné příčky')
  }else if(o.type==='platform'){
    fields=(o.loft?'':n('deck','Výška roštu'))+n('rail','Výška bočnice')+
      n('count','Latě na rošt','')+n('mattress','Matrace · 0 bez')+on('double','Dva rošty a středová příčka')+
      (o.bunk||o.loft?note('Orientační návrh. Rozměry zábran, žebříku a spojů musí ověřit konstruktér.'):n('storage','Úložné boxy','',o.storage||0)+n('headBars','Lamely čela · 0 plné','',o.headBars||0))
  }else if(o.type==='grid'){
    fields=(o.stair?n('tiers','Počet stupňů',''):row(n('cols','Sloupce',''),n('tiers','Patra',''))+n('back','Tloušťka zad')+on('stagger','Střídat počet polí'))
  }else if(o.type==='organizer'){
    fields=n('pegs','Počet háčků','')+n('trays','Police','')+n('slats','Lamely · 0 plná záda','',o.slats||0)
  }else if(o.type==='lounge'){
    fields=(o.ottoman?'':n('seat','Výška sedu')+n('arm','Šířka područky')+n('seats','Počet míst','')+(o.chaise?n('chaise','Prodloužení'):''))
      +material(cat,'cloth','Čalounění',o.cloth)
  }else if(o.type!=='table')return ''
  return section('Konstrukce','panels-top-left',base+fields)
}
export function construction(o){
  return num('o.recess','Zapuštění zad',o.recess||0)+
    (o.feet?num('o.footSize','Průměr nožičky',o.footSize??50):'')+
    toggle('o.hardware','Zobrazit pojezdy a závěsy',o.hardware)
}
