import {round} from './project.js'
import {dims,faceFrame,faceLabels,fittingTypes,kinds30,mirroredFace,otherEdges,tapeTypes} from './machining30-model.js'
import {esc,fmt} from './machining30-preview.js'

export const row=(...values)=>'<div class="mcRow">'+values.join('')+'</div>'
export const note=text=>'<div class="mcNote">'+esc(text)+'</div>'
export const action=(id,label,style='soft',title=label)=>'<button type="button" class="'+style+'" data-mact="'+esc(id)+'" title="'+esc(title)+'" aria-label="'+esc(title)+'">'+esc(label)+'</button>'
const wrap=(title,input)=>'<label><span>'+esc(title)+'</span>'+input+'</label>'
const field=(key,title,value,type='text',hint='')=>wrap(title,'<input type="'+type+'" data-mkey="'+key+'" autocomplete="off" spellcheck="false" maxlength="180" aria-label="'+esc(title)+'" value="'+esc(value)+'" placeholder="'+esc(hint)+'">')
const tick=(key,title,value)=>'<label class="mcToggle"><input type="checkbox" data-mkey="'+key+'"'+(value?' checked':'')+'>'+esc(title)+'</label>'
export const select=(key,title,value,options)=>wrap(title,'<select aria-label="'+esc(title)+'" data-mkey="'+key+'">'+Object.entries(options)
  .map(([k,name])=>'<option value="'+esc(k)+'"'+(String(value)===k?' selected':'')+'>'+esc(name)+'</option>').join('')+'</select>')
const section=(label,content,open=false)=>'<details'+(open?' open':'')+'><summary>'+esc(label)+'</summary>'+content+'</details>'
const faceOptions=(keys,flip)=>Object.fromEntries(keys.map(face=>[mirroredFace(face,flip),faceLabels[face]]))
const through=(d,prefix='')=>row(tick(prefix+'through','Průchozí',d.through),d.through?'':field(prefix+'depth','Hloubka',d.depth))
const pointsOf=({u,v,width,height})=>[[u,v],['('+u+')+('+width+')',v],['('+u+')+('+width+')','('+v+')+('+height+')'],[u,'('+v+')+('+height+')']]

export function newOperation(b,face,kind='drill'){
  const f=faceFrame(b,face),u=dims[f.u]+'/2',v=dims[f.v]+'/2',depth='min(8;'+dims[f.t]+'/2)'
  if(kind==='round'||kind==='chamfer'){
    const raw={kind,face,edge:f.u+'-'}
    const cut=round(Math.min(2,f.depth/4,f.width/4,f.height/4))
    return kind==='round'?{...raw,radius:cut}:{...raw,width:cut,angle:45}
  }
  if(kind==='drill')return {kind,face,u,v,depth,diameter:round(Math.min(5,f.width/2,f.height/2)),through:false,countU:1,countV:1,stepU:32,stepV:32}
  const width=round(Math.min(120,f.width/3)),height=round(Math.min(kind==='slot'?8:60,f.height/3))
  const raw={kind,face,u:u+'-'+width/2,v:v+'-'+height/2,width,height,depth,through:kind==='cutout'}
  return kind==='contour'?{kind,face,side:'inner',depth,points:pointsOf(raw)}:raw
}
export const newHole=(u=0,v=0,through=false)=>({u,v,diameter:'',depth:'',through,countU:1,countV:1,stepU:'',stepV:''})
// Only the pitch associated with the explicitly named System 32 pattern
// is prefilled. Product dimensions have to come from the user's data.
export function newFitting(b,face,type='hinge'){
  const f=faceFrame(b,face)
  const rows={
    hinge:[newHole(),newHole('',''),newHole('','')],
    handle:[{...newHole(0,0,true),countU:2}],
    slide:[{...newHole(),countU:2}],
    hanger:[{...newHole(),countV:2}],
    system32:[{...newHole(),countV:4,stepV:32}],
    custom:[]
  }
  return {type,name:fittingTypes[type],code:'',count:type==='system32'?4:1,face,u:dims[f.u]+'/2',v:dims[f.v]+'/2',holes:rows[type]||[newHole()]}
}
export function newBand(b,t,edge,materials){
  const m=materials?.[b.mat]
  return {edge,type:'ABS',enabled:true,material:m?.name||b.mat||'Páska',decor:m?.name||'',code:'',
    color:/^#[0-9A-Fa-f]{6}$/.test(m?.color)?m.color:'#c6996c',thickness:1,width:dims[t]+'+4',allowance:0,trim:0}
}
function drillChecks(d,prefix=''){
  return section('Hrot, zbytek a stupně vrtání',
    (d.through?'':row(field(prefix+'tip','Výška hrotu',d.tip??''),field(prefix+'web','Zbytková tl.',d.web??'')))+
    field(prefix+'stepGroup','Společné označení stupňů',d.stepGroup||'','text','Např. zápustka 1')+
    note('Rozměry v mm. Stupně jednoho otvoru musí mít totožný střed a užší vrtání musí být hlubší.'),
    !!(d.tip||d.web||d.stepGroup))
}
function arrayFields(d,prefix=''){
  return row(field(prefix+'countU','Počet U',d.countU??1),field(prefix+'stepU','Rozteč U',d.stepU??''))+
    row(field(prefix+'countV','Počet V',d.countV??1),field(prefix+'stepV','Rozteč V',d.stepV??''))
}
function contourFields(d,drawing){
  return row(action('draw',drawing?'Dokončit kresbu':'Nový obrys myší',drawing?'active':'soft'),
    drawing?action('revertDraw','Zrušit',''):action('addPoint','+ Bod'))+
    (drawing?note('Klikáním v náhledu přidejte vrcholy. Poslední bod se spojí s prvním.'):
      note('Vrcholy v souřadnicích U a V. Tlačítko + rozdělí následující úsečku.'))+
    d.points.map(([u,v],i)=>'<div class="mcPoint"><b>'+(i+1)+'</b>'+
      field('points.'+i+'.0','U',u)+field('points.'+i+'.1','V',v)+
      action('midpoint:'+i,'+','','Vložit střed úsečky')+action('dropPoint:'+i,'×','danger','Odebrat vrchol')+'</div>').join('')
}
export function operationForm(state,b,flip,faces){
  const d=state.draft,f=faceFrame(b,d.face)
  const options={...kinds30}
  if(faces.length===2){delete options.round;delete options.chamfer}
  const tools=select('kind','Operace',d.kind,options)
  const face=select('face','Pracovní plocha',d.face,faceOptions(faces,flip))
  let form=''
  if(d.edge){
    form+=select('edge','Podél celé hrany',d.edge,faceOptions(otherEdges(f.t),flip))
    if(d.kind==='round')form+=field('radius','Poloměr',d.radius)
    else form+=row(field('width','Šířka na ploše',d.width),field('angle','Úhel k ploše °',d.angle))
  }else if(d.kind==='drill'){
    form+=row(field('u','Střed U',d.u),field('v','Střed V',d.v),field('diameter','Průměr',d.diameter))+
      through(d)+section('Řada a pole otvorů',arrayFields(d)+note('Záporná rozteč obrátí směr řady.'),
        String(d.countU??1)!=='1'||String(d.countV??1)!=='1')+drillChecks(d)
  }else{
    if(d.kind==='contour')form+=select('side','Odebrat materiál',d.side,{inner:'Uvnitř obrysu',outer:'Vně obrysu'})
    if(d.kind!=='slot'&&d.kind!=='contour')form+=select('$shape','Tvar',d.points?'path':'box',{box:'Obdélník',path:'Vlastní obrys'})
    if(d.kind!=='cutout')form+=through(d)
    if(d.points)form+=contourFields(d,state.drawing)
    else form+=row(field('u','Počátek U',d.u),field('v','Počátek V',d.v))+
      row(field('width','Délka U',d.width),field('height','Rozměr V',d.height))
  }
  return {tools:row(tools,face),form}
}
export function hardwareForm(state,flip,faces,templates){
  const d=state.draft
  const source=Object.fromEntries(templates.map((t,i)=>[i,t.name+' · '+(t.code||fittingTypes[t.type])]))
  const load=templates.length?row(select('$template','Šablona výrobku',state.template??0,source),action('loadTemplate','Načíst'),action('dropTemplate','×','danger','Odstranit vybranou šablonu')):''
  const tools=load+row(select('type','Kování',d.type,fittingTypes),select('face','Pracovní plocha',d.face,faceOptions(faces,flip)))
  let form=row(field('name','Označení',d.name),field('code','Kód',d.code))+
    row(field('manufacturer','Výrobce · volitelně',d.manufacturer||''),field('unit','Jednotka',d.unit||'ks'))+
    row(field('count','Počet na dílec',d.count),field('u','Základ U',d.u??0),field('v','Základ V',d.v??0))+
    note('Počet platí pro kusovník. Nula vypne kování i jeho otvory. Řady se opakují podle polí níže.')
  if(d.code)form+=row(action('personal32','Vlastní varianta bez kódu'))
  if(d.u==='d-37')form+=note(d.face[0]==='x'?'Osa od přední hrany. Zadejte výšku V a ověřte vnitřní stranu boku.':'Pro vrtání od čela zvolte levý nebo pravý bok (X).')
  if(d.manufacturer)form+=note(d.manufacturer+' · před výrobou ověřte konkrétní variantu a upevnění.')
  for(const [i,h] of d.holes.entries()){
    const key='holes.'+i+'.'
    const same=!h.face||h.face===d.face
    const repeated=String(h.countU??1)!=='1'||String(h.countV??1)!=='1'
    form+='<div class="mcHole"><div class="mcHead">Vrtání '+(i+1)+'<span></span>'+
      action('copyHole:'+i,'+','','Zkopírovat řádek')+action('dropHole:'+i,'×','danger','Odebrat řádek')+'</div>'+
      select(key+'face','Plocha otvoru',h.face||'',{'':'Podle základu',...faceOptions(faces,flip)})+
      row(field(key+'u',same?'Posun U':'Střed U',h.u),field(key+'v',same?'Posun V':'Střed V',h.v),field(key+'diameter','Průměr',h.diameter))+
      through(h,key)+(repeated?arrayFields(h,key):section('Opakovat vrtání',arrayFields(h,key)))+drillChecks(h,key)+'</div>'
  }
  form+=row(action('addHole','+ Vrtání'),action('noHoles','Jen kusovník',''))+
    note('Posun se přičte k základu. Na jiné ploše zadejte přímo střed. U šablon můžete použít výrazy s parametry výrobku.')
  if(d.holes.length)form+=section('Vlastní změřená šablona',
    note('Pouze po kontrole skutečného vzorku. Záznam ukládá otvory, tloušťku desky a označení. Typ výrobce a kód jsou volitelné.')+
    field('reference32','Podklad měření',d.reference32||'','text','Vzorek, výkres nebo přípravek')+
    field('revision32','Revize / datum',d.revision32||'')+
    row(action('verified32','Potvrdit měření'),d.verification32?action('forget32','Odebrat záznam','danger'):'')+
    (d.verification32?note('Záznam · '+d.verification32.reference+' · '+d.verification32.revision+' · mm'):''),
    !!d.verification32)
  const library=(state.index<0&&d.holes.length?row(action('drillsOnly','Vložit pouze vrtání','soft','Vytvořit samostatné operace bez položky v kusovníku kování')):'')+
    '<div class="mcHead">Šablony výrobku</div>'+
    row(action('template','Uložit jako šablonu'))+note('Šablona se ukládá s výrobkem. Po načtení upravte základ nebo klikněte na plochu.')
  return {tools,form,library}
}
export function bandForm(state,b,materials,t){
  const d=state.draft
  const axis=select('$axis','Osa tloušťky',t,{x:'X · '+fmt(b.w),y:'Y · '+fmt(b.d),z:'Z · '+fmt(b.h)})
  const tools=row(tick('enabled','Olepit hranu',d.enabled!==false),b.plan||b.profile?'':axis)
  const catalog=Object.fromEntries(Object.values(materials||{}).filter(m=>m.kind==='materials').map(m=>[m.id,m.name]))
  const material=Object.keys(catalog).length?select('$material','Převzít z katalogu','',{'':'Vybrat dekor…',...catalog}):''
  const form=field('trim','Přídavek jádra na vybrané hraně',d.trim??0)+
    (d.enabled===false?'':row(select('type','Typ',d.type,tapeTypes),field('color','Barva',d.color,'color'))+
      material+row(field('material','Materiál',d.material),field('code','Kód',d.code))+
      field('decor','Dekor',d.decor)+row(field('thickness','Tloušťka',d.thickness),field('width','Šířka',d.width))+
      field('allowance','Délkový přídavek na jednu pásku',d.allowance??0))
  return {tools,form}
}
export function rectPoints(d){
  return pointsOf(d)
}
