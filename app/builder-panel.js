import {references} from './builder-groups30.js'
import {ico} from './ui.js'
import {esc} from './drawing.js'
import {kinds,groupStyles} from './builder-model.js'
import {presets} from './builder-presets.js'

const glyph={board:'panel-top',beam:'box',rod:'minus',shelf:'align-vertical-justify-center',divider:'columns-2',back:'square',door:'door-open',drawer:'archive',plan:'pentagon',profile:'chart-no-axes-gantt'}
const axisNames={x:'X · šířka',y:'Y · hloubka',z:'Z · výška'}
const dimNames={w:'Šířka',h:'Výška',d:'Hloubka',x:'X',y:'Y',z:'Z',angle:'Úhel °',count:'Počet'}
export const button=(cmd,icon,text='',title='',cls='')=>'<button type="button" class="'+cls+'" data-b="'+esc(cmd)+'" title="'+esc(title||text)+'" aria-label="'+esc(title||text)+'">'+ico(icon)+text+'</button>'
const pick=(id,select,choices,label='')=>'<select aria-label="'+esc(label||id)+'" data-k="'+id+'">'+Object.entries(choices).map(([v,name])=>'<option value="'+esc(v)+'"'+(String(select)===v?' selected':'')+'>'+esc(name)+'</option>').join('')+'</select>'
const input=(id,value,title='',number=false,extra='')=>'<input type="'+(number?'number" step="any':'text')+'" autocomplete="off" spellcheck="false" aria-label="'+esc(title||id)+'" data-k="'+id+'" value="'+esc(value??'')+'" '+extra+'>'
const field=(key,title,val,number=false)=>'<label><span>'+esc(title)+'</span>'+input(key,val,title,number)+'</label>'
const row=(...contents)=>'<div class="bcRow">'+contents.join('')+'</div>'
const note=text=>'<div class="bcNote">'+esc(text)+'</div>'
const tab=(id,current,text)=>button('tab:'+id,'',text,'',id===current?'active':'')
const axes=['x','y','z']

export function header(o,editing){
  return '<div class="bcTitle">'+ico('component')+'<h2>Konstrukce</h2>'+input('o.name',o.name,'Název výrobku',false,'maxlength="80"')+'<span class="spacer"></span>'+
    button('produce','layers-3','Výroba','Výrobní data a nářez','soft')+button('undo','undo-2','','Zpět · Ctrl+Z')+button('redo','redo-2','','Znovu · Ctrl+Y')+
    button('cancel','x','Zavřít','Zahodit úpravy konstrukce')+button('save','check',editing?'Použít změny':'Vložit výrobek','','primary')+'</div>'
}
export function productPanel(o,selected){
  const dims=(k,title)=>field('o.'+k,title,o[k],true)
  return '<div class="bcSide bcLeft scroll">'+
    '<div class="bcSection"><div class="bcHeading">Předloha</div>'+
    row(pick('preset',o.pattern,presets,'Předloha'),button('reset','refresh-cw','Načíst','Nahradit obsah návrhu vybranou předlohou','soft'))+
    row(button('sketch32','columns-2','Navrhnout v nárysu','Načrtnout nový výrobek a rozdělit ho na pole','soft'))+
    '<details class="bcGuide32"><summary>Jak začít</summary>Od začátku otevře prázdný návrh. Ostatní předlohy jsou upravitelné příklady. Před výrobou ověřte konkrétní kování, rozměry, spoje a obrábění. Schválenou variantu si uložte do vlastních šablon.</details>'+
    '<div class="bcHeading">Rozměry <small>mm</small></div>'+
    row(dims('w','Šířka W'),dims('h','Výška H'),dims('d','Hloubka D'))+
    row(dims('t','Deska T'),dims('back','Záda B'),dims('gap','Spára G'))+
    '</div><div class="bcSection"><div class="bcHeading">Parametry '+button('paramAdd','plus','','Přidat parametr')+'</div>'+
    (o.params.length?o.params.map((p,i)=>'<div class="bcP">'+button('paramEdit:'+i,'','<span>'+esc(p.label||p.id)+'</span><small>'+esc(p.id)+'<output data-result="'+i+'"></output></small>','Upravit parametr · '+(p.label||p.id),'bcParamEdit')+
      input('p.'+i+'.value',p.value,p.label||p.id)+button('paramDrop:'+i,'x','','Odstranit parametr','danger')+'</div>').join(''):note('Přidejte vlastní rozměr nebo počet.'))+
    '<div class="bcNew" hidden>'+field('newId','Značka bez diakritiky','')+
      field('newLabel','Popis parametru','')+row(field('newValue','Hodnota nebo vzorec',100),button('paramConfirm','check','Přidat','','soft'))+
      note('Změnou značky přepíšete i odkazy ve vzorcích.')+'</div>'+
    '</div><div class="bcSection"><div class="bcHeading">Dílce <small>'+o.nodes.length+'</small></div><div class="bcTree">'+
    (o.nodes.length>6?'<div class="bcFind">'+ico('search')+input('searchNodes','','Hledat dílec',false,'placeholder="Název nebo značka"')+'</div>':'')+
    productTree(o,selected)+
    (o.nodes.length?'':note('Začněte tlačítkem Přidat dílec.'))+'</div></div></div>'
}

function productTree(o,selected){
  const root={sub:new Map(),nodes:[]}
  for(const n of o.nodes){
    let branch=root
    for(const k of (n.assembly||'').split('/').filter(Boolean)){
      if(!branch.sub.has(k))branch.sub.set(k,{sub:new Map(),nodes:[]})
      branch=branch.sub.get(k)
    }
    branch.nodes.push(n)
  }
  const render=b=>b.nodes.map(n=>button('select:'+n.id,glyph[n.kind],'<span>'+esc(n.name)+'</span><small>'+esc(n.id)+'</small>',n.id+' · '+n.name,n.id===selected?'active':'')).join('')+
    Array.from(b.sub,([title,branch])=>'<details open><summary>'+ico('boxes')+esc(title)+'</summary>'+render(branch)+'</details>').join('')
  return render(root)
}
export function previewPanel({mode,snap,inside,detail,draw}){
  return '<div class="bcCentre"><div class="bcTools">'+
    '<div class="bcAdd">'+button('menu','plus','Přidat dílec','','soft')+'<div class="bcChoices" hidden>'+
    Object.entries(kinds).map(([id,name])=>button('add:'+id,glyph[id],name)).join('')+'</div></div>'+
    '<span class="spacer"></span><div class="segment">'+
    Object.entries({spatial:'3D',split:'Dělený',iso:'Prostor',front:'Nárys',plan:'Půdorys'}).map(([key,title])=>button('view:'+key,'',title,'',mode===key&&!detail?'active':'')).join('')+
    '</div></div><div class="bcView"><div class="bcCanvas" tabindex="0" aria-label="Náhled výrobku"></div><output class="bcCoords" hidden></output><output class="bcFormula" hidden></output><div class="bcBottom">'+
    button('inside','panels-top-left','','Skrýt křídla v náhledu',inside?'active':'')+
    button('snap','magnet','','Přichytit hrany, rohy a středy · S',snap?'active':'')+
    button('zoomOut','zoom-out','','Oddálit')+button('fit','scan','','Celý výkres · F')+button('zoomIn','zoom-in','','Přiblížit')+
    (!detail?button('draw','pencil-ruler','Deska','Nakreslit desku ve výkresu',draw?'active':''):'')+
    '</div></div><div class="bcHint"></div></div>'
}
function prop(node,k){
  return '<label class="bcFx"><span>'+dimNames[k]+' <output data-value="'+k+'"></output></span>'+input('n.'+k,node[k],dimNames[k])+'</label>'
}
function motion(o,n,materials){
  const styles=groupStyles(o,n)
  const overrides=styles.filter(([,style])=>style.mat).length
  const faces=styles.some(([,style])=>style.faces&&Object.keys(style.faces).length)
  const mat={'':'Základní dekor','@front':'Dekor čel'}
  for(const entry of Object.values(materials))if(entry.kind==='materials')mat[entry.id]=entry.name
  return '<div class="bcHeading">Rozměry <small>mm</small></div>'+
    row(...['w','h','d'].map(k=>prop(n,k)))+
    '<div class="bcHeading">Počátek dílce <small>mm</small></div>'+
    row(...axes.map(k=>prop(n,k)))+
    row(prop(n,'angle'),prop(n,'count'))+
    (n.kind==='door'?row(pick('n.hand',n.hand,{left:'Pant vlevo',right:'Pant vpravo',alternate:'Střídavě odleva',reverse:'Střídavě zprava'},'Pant'),field('n.swing','Otevření °',n.swing??95)):'')+
    (n.kind==='drawer'?row(field('n.face','Tloušťka čela',n.face),field('n.extension','Vysunutí %',n.extension??72)):'')+
    (n.kind==='drawer'?'<div class="bcHeading">Vnitřek zásuvky</div>'+pick('n.boxMat',n.boxMat||'',Object.fromEntries(Object.entries(mat).filter(([id])=>id!=='@front')),'Materiál vnitřku'):'')+
    (n.kind==='rod'?pick('n.axis',n.axis,axisNames,'Osa tyče'):'')+
    '<div class="bcHeading">Posun navíc <small>mm</small><span class="spacer"></span>'+button('zero','refresh-ccw','','Vynulovat posun ve všech osách')+'</div>'+
    row(...axes.map(k=>field('n.offset'+k.toUpperCase(),k.toUpperCase(),n['offset'+k.toUpperCase()]||0,true)))+
    '<div class="bcHeading">'+(n.kind==='drawer'?'Materiál čela':'Materiál skupiny')+'</div>'+pick('n.mat',n.mat,mat,'Materiál dílce')+button('stock31','layers','Vybrat desku z knihovny')+
    row(pick('n.grain',n.grain||'',{'':'Směr dle dílce',horizontal:'Vlákna po U',vertical:'Vlákna po V',free:'Bez směru'},'Směr vláken'),field('n.materialCode','Kód desky',n.materialCode||''))+
    (n.grain==='free'?pick('n.turn',n.turn||'yes',{yes:'Otočení při nářezu povoleno',no:'Zachovat orientaci U'},'Otočení při nářezu'):'')+
    (overrides?note('Výjimky pro jednotlivé dílce ('+overrides+') mají přednost před materiálem skupiny.')+
      row(button('clearMat','refresh-cw','Zrušit výjimky materiálu','','soft')):'')+
    (faces?note('Dekory jednotlivých ploch upravíte v hlavním editoru.'):'')+
    ((n.kind==='drawer'||n.kind==='door')?row(button('open','door-open','Otevřít / zavřít čela','','soft')):'')+
    note('Do rozměru napište číslo nebo vzorec, například W-2*T. Přepočet zobrazí čísla nad poli. U opakování je i pořadí od 0 a n celkový počet.')
}
function links(o,n){
  const targets=Object.fromEntries(o.nodes.filter(t=>t.id!==n.id).map(t=>[t.id,t.id+' · '+t.name]))
  const places={0:'Začátek',1:'Střed',2:'Konec'}
  const depends=references(n),users=o.nodes.filter(t=>references(t).includes(n.id)).map(t=>t.id)
  const chips=ids=>ids.map(id=>button('select:'+id,'',esc(id),'Přejít na '+id,'soft')).join(' ')||'—'
  return '<div class="bcHeading">Vztahy dílce</div><div class="bcRefs">Čte '+chips(depends)+'<br>Řídí '+chips(users)+'</div>'+
    '<div class="bcHeading">Svázat polohu</div>'+
    note('Vybraná hrana dílce bude sledovat cílovou hranu nebo střed. Záporná mezera posouvá opačně.')+
    row(pick('linkAxis','x',axisNames,'Osa vazby'),pick('linkFrom','0',places,'Původní hrana'))+
    '<label><span>Vázat na</span>'+pick('linkTarget','',{'':'Rozměr výrobku',...targets},'Cíl')+'</label>'+
    row('<label><span>Cílová hrana</span>'+pick('linkTo','0',places,'Cílová hrana')+'</label>',field('linkGap','Mezera v mm',0,true))+
    row(button('bind','link-2','Vytvořit vazbu','','soft'),button('pickBind','mouse-pointer-2','Ve 3D','Zvolte cílovou plochu ve 3D','soft'))+
    row(button('between','align-center-horizontal','Mezi dílce','','soft'))+
    '<div class="bcBetween" hidden>'+note('Vyplní prostor mezi koncem prvního a začátkem druhého dílce na vybrané ose. Stejná vůle zůstane po obou stranách.')+
      '<label><span>První dílec</span>'+pick('spanFrom','',targets,'Od dílce')+'</label>'+
      '<label><span>Druhý dílec</span>'+pick('spanTo',Object.keys(targets)[1],targets,'K dílci')+'</label>'+
      row(field('clearance','Vůle',0),button('span','check','Použít','','soft'))+'</div>'+
    '<div class="bcHeading">Svázat rozměr</div>'+
    row(pick('sizeKey','w',{w:'Šířka w',d:'Hloubka d',h:'Výška h'},'Rozměr'),button('bindSize','equal','Podle cíle','','soft'))+
    '<div class="bcHeading">Opakování</div>'+
    row(pick('repeatAxis','z',axisNames,'Osa opakování'),field('repeatCount','Počet',3,true))+
    row(field('repeatStep','Rozteč v mm',120),button('repeat','layers','Rozmístit','','soft'))+
    note('Vazby se ukládají jako vzorce v záložce Dílec. Zadáním čísla místo vzorce vazbu zrušíte. U opakované skupiny cíl určuje první dílec.')+
    '<div class="bcHeading">Prostorové pole</div>'+
    row(...['x','y','z'].map(a=>field('count'+a,'Počet '+a.toUpperCase(),a==='x'?2:1,true)))+
    row(...['x','y','z'].map(a=>field('step'+a,'Krok '+a.toUpperCase(),a==='x'?'w+G':a==='y'?'d+G':'h+G')))+
    row(button('grid','grid-2x2','Vytvořit pole','','soft'))+
    '<div class="bcHeading">Proměnné a výrazy</div>'+
    note('W, H, D jsou rozměry výrobku. T je deska, B záda, G spára. Malá písmena w, h, d patří právě upravovanému dílci. Odkaz na šířku jiného dílce má tvar Levy.w.')+
    note('Příklad pro střed výrobku je (W-w)/2. Použijte + − * / se znaménkem mínus z klávesnice, min(a;b), max(a;b), abs, floor, ceil nebo round.')
}
function points(n,draw){
  const axis=n.kind==='profile'?'Z':'Y'
  const drawing=draw==='sketch'
  return '<div class="bcHeading">Obrys X'+axis+'</div>'+
    note('Počátek je vlevo '+(n.kind==='profile'?'dole. Výšku určuje h.':'nahoře. Hloubku určuje d.')+' Šířku určuje w.'+(n.flip?' Náhled je zrcadlený.':''))+
    (drawing?row(field('vertexX','X',''),field('vertexV',axis,''),button('exact','plus','','Přidat bod podle souřadnic','soft'))+
      row(button('ptUndo','undo-2','','Vrátit poslední bod'),button('stopDraw','x','Zrušit'),button('finish','check','Uzavřít','','primary'))+
      note('Klikněte do plochy nebo zadejte čísla či vzorce. Enter přidá bod. Kliknutím na první bod obrys uzavřete.')
      :row(button('sketch','pen-tool','Kreslit obrys','','soft'))+
      row(pick('shape','notch',{rect:'Obdélník',notch:'Rohový výřez',bevel:'Zkosený roh',cable:'Výřez na kabel'},'Tvar profilu'),button('shape','shapes','Použít','Nahradit obrys parametrickým tvarem','soft'))+
      '<div class="bcHeading">Vrcholy <small>X / '+axis+' · mm</small></div>'+
      n.points.map(([x,v],j)=>'<div class="bcPoint"><small>'+(j+1)+'</small>'+input('pt.'+j+'.0',x,'X')+input('pt.'+j+'.1',v,axis)+
        button('mid:'+j,'plus','','Vložit střed následující hrany')+button('dropPt:'+j,'trash-2','','Odstranit bod','danger')+'</div>').join('')+
      note('Přesuňte vrchol tažením v obrázku. Tlačítkem + rozdělíte následující hranu na poloviny.'))
}
function machining(n,draw){
  const vertical=n.plane==='xz',axis=vertical?'Z':'Y'
  const stroke=(id,icon,label)=>button('stroke:'+id,icon,label,'Nakreslit · '+label,draw===id?'active':'')
  return '<div class="bcHeading">Pracovní plocha</div>'+
    pick('n.plane',n.plane||'xy',{xy:'XY · shora',xz:'XZ · zepředu'},'Plocha')+
    note('Souřadnice výřezu udávají '+(vertical?'levý dolní roh.':'levý horní roh.')+' U vrtání je to roh obálky kruhu. Nulová hloubka je průchozí.'+(n.flip?' Náhled je zrcadlený.':''))+
    '<div class="bcHeading">Vložit <small>mm</small></div>'+
    '<div class="bcCutBar">'+button('cut:circle','circle','Vrtat','','soft')+button('cut:cut','square','Výřez','','soft')+button('cut:slot','minus','Drážka','','soft')+'</div>'+
    '<div class="bcHeading">Nakreslit tažením</div>'+
    '<div class="bcCutBar">'+stroke('circle','circle-dot','Kruh')+stroke('cut','square-dashed','Výřez')+stroke('slot','minus','Drážka')+'</div>'+
    (draw?row(field('strokeDepth','Hloubka',draw==='slot'?5:0),button('stopDraw','x','Zrušit')):'')+
    '<details class="bcBore"><summary>'+ico('drill')+'Řada otvorů</summary>'+
      row(field('boreX','Střed X',37),field('boreY','Střed '+axis,37))+
      row(field('boreSize','Průměr',5),field('boreDepth','Hloubka',8))+
      row(field('boreCount','Počet',4,true),field('borePitch','Rozteč',32),'<label><span>Směr</span>'+pick('boreAxis','x',{x:'X',y:axis},'Směr řady')+'</label>')+
      row(button('bores','plus','Přidat řadu','','soft'))+'</details>'+
    (n.cuts||[]).map((c,i)=>{
      const key='cut.'+i+'.'
      return '<div class="bcCut" data-feature="'+i+'"><div class="bcHeading">V'+(i+1)+' · '+(c.circle?'Kružnice':c.depth?'Kapsa':'Výřez')+'<span class="spacer"></span>'+button('dropCut:'+i,'trash-2','','Odstranit výřez','danger')+'</div>'+
        row(field(key+'x','X',c.x),field(key+'y',axis,c.y))+
        row(field(key+'w',c.circle?'Průměr':'Šířka',c.w),c.circle?'':field(key+'d',vertical?'Výška':'Délka',c.d),field(key+'depth','Hloubka',c.depth))+'</div>'
    }).join('')
}
function assemblyPanel(o,n){
  const known=new Set(o.nodes.map(n=>n.assembly).filter(Boolean))
  const path=n.assembly||''
  const parts=path.split('/')
  return '<div class="bcHeading">Cesta v sestavě</div>'+note('Podsestavu oddělte lomítkem, například Korpus / Levá část.')+
    input('assembly',path,'Cesta sestavy',false,'list="bcGroupNames" maxlength="160"')+
    '<datalist id="bcGroupNames">'+[...known].map(p=>'<option value="'+esc(p)+'"></option>').join('')+'</datalist>'+
    row(button('assign','check','Přiřadit dílec','','soft'))+
    (path?'<div class="bcHeading">Pracovat se skupinou</div>'+pick('branch',path,Object.fromEntries(parts.map((_,i)=>{const s=parts.slice(0,i+1).join('/');return [s,s]})))+
      row(button('isolateGroup','focus','Izolovat','','soft'),button('copyGroup','copy','Kopie','','soft'))+
      row(...['X','Y','Z'].map(a=>field('shift'+a,'Δ '+a,0,true)))+
      row(button('moveGroup','move-3d','Posunout sestavu','','soft'))+
      row(pick('distributeAxis','z',axisNames),button('distribute','layers','Stejné mezery','','soft')):'')
}
export function nodePanel(o,n,materials,page,draw){
  if(!n)return '<div class="bcSide bcRight"><div class="bcSection">'+note('Vyberte dílec ze seznamu nebo jej vytvořte. Čistou desku nakreslíte také tlačítkem Deska pod výkresem.')+'</div></div>'
  const poly=['plan','profile'].includes(n.kind),features=!['rod','drawer'].includes(n.kind)
  return '<div class="bcSide bcRight scroll"><div class="bcSection">'+
    '<div class="bcHeading">'+esc(kinds[n.kind])+'<small>'+esc(n.id)+'</small><span class="spacer"></span>'+
      button('remove','trash-2','','Odebrat dílec','danger')+'</div>'+
    input('n.name',n.name,'Název dílce',false,'maxlength="60"')+
    '<div class="bcActions">'+button('left','rotate-ccw','','Otočit o −90° · Shift+R')+button('right','rotate-cw','','Otočit o 90° · R')+
      button('clone','copy','Kopie','Kopírovat · Ctrl+D')+button('mirror','flip-horizontal-2','Zrcadlit','Zrcadlit do kopie · Ctrl+M')+'</div>'+
    '<div class="bcActions bcVisibility">'+button('hide','eye-off','Skrýt')+button('isolate','focus','Izolovat')+button('lock','lock','Zámek')+button('resetView','eye','','Zobrazit vše')+'</div>'+
    '<div class="segment bcPages">'+tab('part',page,'Dílec')+tab('links',page,'Vazby')+tab('group',page,'Sestava')+(features?tab('cuts',page,poly?'Obrys':'Skica'):'')+
    (n.kind!=='rod'?tab('machining',page,'Obrábění')+tab('bands',page,'Hrany')+tab('hardware',page,'Kování')+tab('joints',page,'Spoje'):'')+'</div>'+
    (['machining','bands','hardware','joints'].includes(page)?'<div class="bcManufacture"></div>':page==='group'?assemblyPanel(o,n):
    (page==='links'?links(o,n):page==='cuts'?(poly?points(n,draw):machining(n,draw)):motion(o,n,materials)))+
    '</div></div>'
}
