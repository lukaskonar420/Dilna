import {bands,faceNames} from './partsheet.js'
import {fronts,construction,kitControls} from './detail.js'
import {pieces,widths} from './furniture.js'
import {edges,bounds,area} from './geometry.js'
import {round} from './project.js'
import {esc} from './drawing.js'
import {texturePath,surfaceNames} from './meshes.js'
import {btn,small,field,num,text,toggle,select,block,row,section,note,ico,options} from './ui.js'

export const swatch=item=>{
  const src=item&&texturePath(item)
  return 'background:'+(src?'center/cover url(&quot;'+esc(src)+'&quot;)':/^#[0-9a-f]{6}$/i.test(item?.color)?item.color:'#a9977f')
}
export const material=(cat,key,name,id)=>'<div class="material"><label>'+esc(name)+'</label><button data-act="material:'+esc(key)+'"><span class="chip" style="'+swatch(cat[id])+'"></span><span class="clip">'+esc(cat[id]?.name||'Výchozí')+'</span><span class="spacer"></span>'+ico('chevron-down')+'</button></div>'
export const vector=(k,o)=>row(...['x','y','z'].map((a,i)=>num(k+a,a.toUpperCase(),o[a],'','axis'+i)))
export const size=(k,o)=>row(num(k+'w','Šířka',o.w,''),num(k+'h','Výška',o.h,''),num(k+'d','Hloubka',o.d,''))
export const title=(k,o)=>'<input class="name" aria-label="Název" data-field="'+k+'name" value="'+esc(o.name)+'">'
const summary=o=>({builder:'Vlastní výrobek',cabinet:'Parametrický korpus',panel:'Samostatný dílec',cad:'Těleso Open CASCADE',step:'STEP · importovaná síť',model:'Pevný 3D model'}[o.type]||o.category||'Objekt')
const gripLabels={none:'Bez úchytky',top:'Vodorovná',bottom:'Dole',side:'Svislá'}
export function furniture(p,selected,part,cat,face){
  const items=selected.map(id=>p.objects.find(o=>o.id===id)).filter(Boolean)
  const o=items[0]
  if(!o)return ''
  if(items.length>1){
    const labels={after:'Vedle vpravo',before:'Vedle vlevo',above:'Nad sebe',left:'Levé hrany',right:'Pravé hrany',front:'Čela',back:'Záda',top:'Horní hrany',base:'Dolní hrany'}
    return block('<h2>'+items.length+' vybraných objektů</h2>'+note('První objekt určuje zarovnání. '+o.name)+row(small('group','group','Seskupit'),small('ungroup','ungroup','Rozdělit'))+
      row(small('copy','copy','Kopie'),small('rotate','rotate-cw','Otočit 90°'),btn('remove','trash-2','','Smazat','danger tight')))+
      block(row(small('layout19','align-start-vertical','Přesné rozmístění','Mezery, otočení a zrcadlení · L','primary')))+
      section('Zarovnání a vazby','align-start-vertical',select('align.mode','Způsob','after',labels)+num('align.gap','Mezera',0)+toggle('align.link','Zachovat vazbu',true)+
      select('align.axis','Osa rozložení','x',{x:'Šířka X',y:'Hloubka Y',z:'Výška Z'})+
      row(small('align','align-horizontal-justify-start','Zarovnat'),small('distribute','stretch-horizontal','Rozložit'))+
      row(small('array','copy','Opakovat'),small('template','bookmark-plus','Šablona'))+
      (items.length===2?row(small('dock','move-3d','Propojit rozměry a polohu')):'')+
      row(small('counter','layers-2','Společná pracovní deska')))+
      section('Společný přesun','move-3d',vector('delta.',{x:0,y:0,z:0})+row(small('delta','move','Posunout o zadané mm')))+
      section('Materiál','palette',material(cat,'all','Vše',o.mat)+row(small('scheme','palette','Kombinace materiálů')))+
      block(note('Výběr rozšíříte se stisknutým Ctrl.')+items.map(x=>btn('only:'+x.id,'box',x.name)).join(''))
  }
  const cabinet=o.type==='cabinet',list=pieces(o)
  const move=section('Poloha a natočení','move-3d',vector('o.',o)+num('o.angle','Úhel',o.angle,'°')+
    select('attach','Vazba ke stěně',o.wall?.i??'',{'':'Volně',...Object.fromEntries(edges(p.room.points).map(e=>[e.i,'Stěna '+(e.i+1)]))})+
    (o.wall?num('o.wall.offset','Od rohu',o.wall.offset):'')+
    (!o.support?row(small('dock','move-3d','Vazba na výrobek'),small('array','copy','Opakovat')):'')+
    (o.link?note('Navázáno na '+p.objects.find(b=>b.id===o.link.id)?.name)+row(small('unlink','unlink','Odpojit vazbu')):'')+
    row(small('floor','arrow-down-to-line','Na podlahu'),small('mirror','flip-horizontal-2','Zrcadlit')),false)
  let info=block(title('o.',o)+note(summary(o)+(list.length?' · '+list.length+' dílců':''))+
    row(btn('copy','copy','','Duplikovat · Ctrl+D','soft'),btn('rotate','rotate-cw','','Otočit o 90° · R','soft'),btn('hide','eye-off','','Skrýt · H','soft'),btn('isolate','scan','','Izolovat výběr · I','soft'),btn('remove','trash-2','','Smazat · Delete','danger soft')))
  if(o.type==='builder')info+=block(row(small('editBuilder','component','Upravit konstrukci','Dílce, vazby a výřezy','primary'))+
    toggle('o.open','Otevřít čela v náhledu',o.open))
  if(o.link?.mode==='dock')info+=block(note('Vazba · '+p.objects.find(v=>v.id===o.link.id)?.name)+row(small('dock','move-3d','Upravit vazbu'),small('unlink','unlink','Odpojit')))
  info+=section('Rozměry','ruler',o.type==='cad'?size('readonly.',o)+row(small('editCAD','pen-tool','Upravit konstrukci')):size('o.',o)+
    (o.link?.mode==='dock'&&Object.keys(o.link.fit||{}).length?note('Z vazby · '+Object.keys(o.link.fit).map(k=>({w:'šířka',d:'hloubka',h:'výška'})[k]).join(', ')):'')+
    (o.type==='builder'?row(num('o.t','Deska',o.t,''),num('o.back','Záda',o.back,''),num('o.gap','Spára',o.gap,''))+
      o.params.map((v,i)=>Number.isFinite(Number(v.value))?num('o.params.'+i+'.value',v.label||v.id,+v.value,''):'').join(''):'')+
    (cabinet?num('o.t','Tloušťka desky',o.t)+num('o.back','Záda · 0 bez zad',o.back):'')+
    (o.leg&&!['slab','storage','double'].includes(o.baseStyle)?num('o.leg',o.type==='lounge'?'Výška nohy':o.baseStyle==='pedestal'?'Průměr nohy':'Šířka nohy',o.leg):'')+(o.type==='slats'?num('o.count','Počet lamel',o.count,''):'')+
    (o.type==='corner'?num('o.arm','Hloubka ramene',o.arm):'')+(o.light?num('o.watts','Výkon',o.watts,'W'):'')+
    (o.type==='step'?row(small('editCAD','pen-tool','Obrábět původní STEP')):'')+
    (['model','step'].includes(o.type)?row(small('scale','scaling','Změnit měřítko')):''))
  info+=section('Materiály','swatch-book',material(cat,'mat',cabinet?'Korpus':'Povrch',o.override||o.mat)+
    (cabinet||o.type==='builder'?material(cat,'front','Čela',o.front||o.mat):'')+row(small('whole','paint-bucket','Celý objekt'),small('replace','replace','Nahradit'))+row(small('scheme','palette','Kombinace materiálů')))
  info+=kitControls(o,cat,material)
  if(cabinet){
    const W=widths(o)
    info+=section('Konstrukce','panels-top-left',
      row(num('o.shelves','Police',o.shelves,''),num('o.doors','Dvířka',o.doors,''),num('o.drawers','Zásuvky',o.drawers,''))+
      num('o.plinth','Výška soklu',o.plinth)+num('o.gap','Mezera čel',o.gap)+
      toggle('o.open','Otevřít čela v náhledu',o.open)+
      row(small('shelf','plus','Police'),small('section','columns-2','Sekce'))+
      section('Další parametry','settings-2',num('o.inset','Odsazení soklu',o.inset)+toggle('o.feet','Nožičky místo soklu',o.feet)+
      construction(o)+toggle('o.fitRoof','Přizpůsobit tvaru střechy',o.fitRoof)+(o.fitRoof?num('o.clearance','Mezera u stropu',o.clearance??25):num('o.slope','Převýšení vpravo',o.slope))+select('o.grip','Úchytka',o.grip,gripLabels)+num('o.handle','Délka úchytky',o.handle)+num('o.gripOffset','Odsazení úchytky',o.gripOffset??26)+
      toggle('o.reverse','Opačný závěs',o.reverse)+toggle('o.slide','Posuvná dvířka',o.slide),false))
    info+=section('Sekce a police · '+W.length,'columns-3',o.sections.map((s,i)=>{
      const base='o.sections.'+i+'.',n=s.shelves??o.shelves
      const levels=list.filter(b=>b.key.startsWith('s'+i+'-shelf')).map(b=>b.z-o.plinth-o.t)
      return section('Sekce '+(i+1)+' · '+round(W[i])+' mm','panel-top',
        num(base+'fixed','Šířka · 0 auto',s.fixed||0)+num(base+'ratio','Váha auto',s.ratio||1,'')+
        row(num(base+'shelves','Police',n,''),num(base+'doors','Dvířka',s.doors??o.doors,''),num(base+'drawers','Zásuvky',s.drawers??o.drawers,''))+
        num(base+'drawerHeight','Zásuvka · 0 auto',s.drawerHeight||0)+toggle(base+'rod','Šatní tyč',s.rod)+toggle(base+'reverse','Opačný závěs',s.reverse??o.reverse)+
        fronts(o,s,i,list)+note('Výšky od horní plochy dna')+levels.map((z,j)=>num(base+'levels.'+j,'Police '+(j+1),z)).join('')+
        row(small('even:'+i,'align-vertical-space-around','Rovnoměrně'),W.length>1?btn('delSection:'+i,'trash-2','','Odstranit sekci','danger'):'')
      ,W.length===1)
    }).join(''),false)
  }
  if(o.support)info+=section('Vazba pracovní desky','layers-2',note('Počet podporujících skříněk · '+o.support.ids.length)+
    row(num('o.support.left','Přesah vlevo',o.support.left),num('o.support.right','Vpravo',o.support.right))+
    row(small('detachTop','unlink','Odpojit od skříněk')))
  if(o.holes)info+=section('Výřezy','square-dashed',o.holes.map((c,i)=>{
    const k='o.holes.'+i+'.'
    return select(k+'kind','Výřez '+(i+1),c.kind,{hole:'Prázdný',sink:'Dřez',hob:'Varná deska'})+
      row(c.source&&o.support?num(k+'offset','Od středu',c.offset||0,''):num(k+'x','X',c.x,''),num(k+'y','Y',c.y,''))+row(num(k+'w','Šířka',c.w,''),num(k+'d','Hloubka',c.d,''))+
      row(btn('delHole:'+i,'trash-2','Odebrat výřez','','danger'))
  }).join('')+row(small('hole','plus','Nový výřez')))
  info+=move
  if(list.length||o.mesh){
    const k=part||list[0]?.key||'body',b=list.find(b=>b.key===k),style=o.parts[k]||{},base='o.parts.'+k+'.'
    const mat=b?.mat||style.mat||o.mat
    const band=b&&bands(b)
    const box=!!band
    info+=section('Jednotlivé dílce','component',
      '<select data-field="part">'+options(Object.fromEntries((list.length?list:[{key:'body',name:'Těleso'}]).map(b=>[b.key,b.name])),k)+'</select>'+
      (b?note([b.w,b.h,b.d].map(round).join(' × ')+' mm'):'')+
      (b?row(small('partSheet:'+k,'file-text','Detail dílce a PDF')):'')+
      (band?section('Hranění · '+round(band.length)+' mm','ruler',note('Tloušťky hran v konečném rozměru desky. Nula znamená bez hrany.')+
        band.edges.map((idx,i)=>num(base+'band.'+idx,faceNames[idx],band.tape[i])).join('')+
        note('Jádro '+round(band.w)+' × '+round(band.h)+' mm před přídavky.'),false):'')+
      material(cat,'piece.'+k,'Dekor',mat)+select(base+'grain','Kresba',style.grain||b?.style?.grain||'auto',{auto:'Podle délky',horizontal:'Vodorovná',vertical:'Svislá'})+
      num(base+'rotation','Natočení',style.rotation||0,'°')+row(num(base+'u','Posun U',style.u||0,''),num(base+'v','Posun V',style.v||0,''))+
      row(num(base+'width','Šířka mapy',style.width||cat[mat]?.dimensions_mm?.[0]||1000,''),num(base+'height','Výška mapy',style.height||cat[mat]?.dimensions_mm?.[1]||1000,''))+
      num(base+'rough','Drsnost 0–1',style.rough??cat[mat]?.rough??1,'')+
      (o.mesh?.faces?.length?section('Plochy tělesa · '+o.mesh.faces.length,'component',
        num('faceIndex','Číslo plochy',(face??0)+1,'')+
        material(cat,'face.body.'+(face??0),'Plocha',style.faces?.[face??0]||mat)+
        note('Alt + klik vybere plochu. Po změně konstrukce zkontrolujte číslování.'),true):'')+
      (box?section('Plochy a hrany','box',surfaceNames.map((name,i)=>material(cat,'face.'+k+'.'+i,name,style.faces?.[i]||mat)).join(''),false):'')+
      row(small('resetPart:'+k,'rotate-ccw','Obnovit výchozí dekor')),!!part)
  }
  return info+block(row(small('template','bookmark-plus','Uložit jako šablonu'))+row(small('ungroup','ungroup','Zrušit skupinu'),small('more','ellipsis','Další')))
}
export function roomPanel(p,cat){
  const r=p.room,b=bounds(r.points)
  return block('<h2>Místnost</h2>'+note(round(area(r.points)/1e6)+' m² · '+r.points.length+' stěn')+
    row(num('roomW','Šířka',b.w,''),num('roomD','Délka',b.d,''))+num('room.height','Výška vlevo',r.height)+num('room.slope','Převýšení vpravo',r.slope)+
    num('room.thick','Tloušťka stěn',r.thick)+num('room.skirting','Soklové lišty',r.skirting)+row(small('drawRoom','pen-line','Kreslit půdorys'),small('rect','square','Obdélník')))+
    section('Zalomení střechy','house',note('Výšky podél osy X. Polohu zadávejte od levého okraje místnosti.')+
      (r.ridges||[]).map((k,i)=>row(num('ridgeAt.'+i,'Poloha',k.at*b.w,''),num('room.ridges.'+i+'.h','Výška',k.h,''),btn('dropRidge:'+i,'trash-2','','Odebrat zlom','danger'))).join('')+
      row(small('addRidge','plus','Přidat zlom')),!!r.ridges?.length)+
    section('Okna a dveře','door-open',row(small('window','plus','Okno'),small('door','plus','Dveře'))+
    r.openings.map((a,i)=>{
      const k='room.openings.'+i+'.'
      return section((a.door?'Dveře':'Okno')+' · stěna '+(a.wall+1),a.door?'door-open':'grid-2x2',
        select(k+'wall','Stěna',a.wall,Object.fromEntries(edges(r.points).map(e=>[e.i,(e.i+1)+' · '+Math.round(e.len)+' mm'])))+
        row(num(k+'w','Šířka',a.w,''),num(k+'h','Výška',a.h,''))+num(k+'offset','Od rohu',a.offset)+num(k+'z','Parapet / práh',a.z)+
        num(k+'frame','Rám',a.frame)+num(k+'leaves','Počet křídel',a.leaves,'')+
        select(k+'swing','Otevírání',a.swing,{left:'Levé',right:'Pravé',slide:'Posuvné'})+toggle(k+'open','Otevřít',a.open)+material(cat,k+'mat','Rám',a.mat)+
        row(btn('delOpening:'+i,'trash-2','Odebrat','','danger')),false)
    }).join(''))+
    section('Povrchy','paintbrush',material(cat,'room.floor','Podlaha',r.floor)+material(cat,'room.ceiling','Strop',r.ceiling)+material(cat,'room.wall','Stěny',r.wall)+row(small('ceiling','panel-top','Zobrazit / skrýt strop')))+
    section('Stěny a vrcholy','pentagon',note('Souřadnice počátku a směr od osy X. Body lze přetahovat v půdorysu.')+
      edges(r.points).map(e=>section('Stěna '+(e.i+1)+' · '+round(e.len)+' mm','waypoints',
        row(num('room.points.'+e.i+'.0','X',e.a[0],''),num('room.points.'+e.i+'.1','Y',e.a[1],''))+
        num('len.'+e.i,'Délka',e.len)+num('angle.'+e.i,'Úhel',e.angle,'°')+material(cat,'room.walls.'+e.i,'Stěna',r.walls[e.i]||r.wall)+
        row(small('splitWall:'+e.i,'plus','Vložit bod'),btn('delWall:'+e.i,'trash-2','','Odebrat bod','danger')),false)).join(''),false)
}
