import {orderData} from './production30.js'
import {productionGate,unchangedOrder} from './review32.js'
import {dispatchPanel,rememberOrder} from './dispatch32.js'
import {productionBrowser} from './bom31-view.js'
import {esc} from './drawing.js'
import {call} from './native.js'
import {icons,ico,options} from './ui.js'

const cols={id:'ID',product:'Výrobek',group:'Sestava',name:'Dílec',quantity:'Ks',code:'Kód',material:'Materiál',decor:'Dekor',length:'Délka',width:'Šířka',thickness:'Tloušťka',grain:'Vlákna',rotate:'Otočit',axisU:'Osa U',axisV:'Osa V',grainUV:'Směr UV',edgeU0:'Hrana U−',edgeU1:'Hrana U+',edgeV0:'Hrana V−',edgeV1:'Hrana V+'}
const layers={outline:'Obrys',drill:'Vrtání',slot:'Drážka',pocket:'Kapsa',contour:'Kontura',cutout:'Výřez',chamfer:'Úkos',round:'Rádius'}
const initial={name:'Dílna',delimiter:';',decimal:',',basis:'rough',bom:false,columns:Object.keys(cols),headers:cols}
export const profiles={
  dilna:initial,
  divide:{...initial,name:'intelliDivide · import CSV',bom:true,sheetOnly:true,decimal:'.',columns:['id','code','length','width','quantity','grainUV','name','thickness','edgeU0','edgeU1','edgeV0','edgeV1'],headers:{id:'Part ID',code:'Material code',length:'Length',width:'Width',quantity:'Quantity',grainUV:'Grain',name:'Description',thickness:'Thickness'}},
  wop:{...initial,name:'woodWOP · přenos CAD',basis:'finished',decimal:'.',layers:{outline:'OUTLINE',drill:'DRILL',slot:'SLOT',pocket:'POCKET',contour:'CONTOUR',cutout:'CUTOUT',chamfer:'CHAMFER',round:'ROUND'}},
  basic:{...initial,name:'Formátovací pila',bom:true,sheetOnly:true,columns:['code','length','width','quantity','grainUV','id']}
}
const val=(k,v)=>'<input name="'+k+'" value="'+esc(v)+'">'
const sel=(k,opts,v)=>'<select name="'+k+'">'+options(opts,v)+'</select>'
const field=(label,content)=>'<label><span>'+esc(label)+'</span>'+content+'</label>'
const button=(k,label,cls='')=>'<button type="button" class="'+cls+'" data-make="'+k+'">'+label+'</button>'
const stock=(k,name,v)=>field(name,'<input type="number" step="any" name="'+k+'" value="'+Number(v)+'">')
const formats=['csv','xlsx','dxf','step','json','pdf']

export async function openProduction(project,materials,selection=[],{highlight,single=false,legacy}={}){
  const saved=await call('productionSettings')||{}
  const presets=Object.fromEntries(Object.entries(profiles).map(([k,p])=>[k,p.name]))
  const objects=project.objects,groups=new Map(),branches=[],scopes={all:single?'Tento výrobek':'Celý projekt'}
  if(selection.length)scopes.selected='Aktuální výběr · '+selection.length
  for(const [i,o] of objects.entries()){
    if(o.group&&!groups.has(o.group))groups.set(o.group,project.groupNames?.[o.group]||'Sestava '+(groups.size+1))
    if(!single)scopes['o'+i]=(i+1)+' · '+o.name
    const paths=new Set()
    for(const n of o.nodes||[])if(n.assembly){
      const path=n.assembly.split('/')
      for(let j=1;j<=path.length;j++)paths.add(path.slice(0,j).join('/'))
    }
    for(const group of paths){
      scopes['b'+branches.length]='↳ '+o.name+' · '+group
      branches.push({o,group})
    }
  }
  const keys=[...groups.keys()]
  keys.forEach((g,i)=>scopes['g'+i]='Sestava · '+groups.get(g))
  const dlg=document.createElement('dialog')
  dlg.id='make30'
  const q=s=>dlg.querySelector(s),fieldOf=k=>q('[name="'+k+'"]'),get=k=>fieldOf(k).value
  let data,busy=false,review=false,stockCodes=[]
  const stocks=Object.assign(Object.create(null),saved.stocks||{})
  dlg.innerHTML='<div class="mkBar mkHeader">'+ico('layers-3')+'<h2>Výroba</h2>'+sel('scope',scopes,selection.length?'selected':'all')+'<span class="spacer"></span>'+button('review','Předat do výroby')+button('settings',ico('settings-2')+'Nastavení')+button('close',ico('x')+'Zavřít')+'</div>'+
    '<div class="mkBody"><aside class="scroll"><h3>Formát desky · mm</h3><div class="mkFields">'+stock('width','Délka',saved.width??2800)+stock('height','Šířka',saved.height??2070)+stock('kerf','Řez',saved.kerf??3.2)+'</div>'+stock('margin','Ořez na každé straně',saved.margin??0)+'<details class="stock32"><summary>Formáty podle materiálu</summary><div></div></details>'+
    '<h3>Obsah balíčku ZIP</h3><div class="mkFormats">'+formats.map(k=>'<label><input type="checkbox" name="'+k+'" checked>'+k.toUpperCase()+'</label>').join('')+'</div>'+
    '<h3>Profil exportu</h3>'+sel('profile',presets,saved.profile||'dilna')+'<div class="mkProfile"></div>'+
    '<p>CSV vyžaduje přiřazení sloupců v cílovém programu. DXF slouží pro přenos geometrie. Před obráběním ověřte strany, počátek a dráhy nástroje ve svém CAM.</p></aside>'+
    '<section></section><div hidden class="review32 scroll"></div></div>'+
    '<div class="mkFoot"><output role="status"></output><span class="spacer"></span>'+
    (legacy?button('legacy','CSV celé místnosti','soft'):'')+button('save',ico('folder-output')+'Exportovat ZIP','primary')+'</div>'
  const browser=productionBrowser(q('section'),highlight&&((...args)=>{dlg.close();highlight(...args)}))
  q('[name="scope"]').setAttribute('aria-label','Rozsah zakázky')
  q('[name="profile"]').setAttribute('aria-label','Profil exportu')
  const compact=window.matchMedia('(max-width:1180px)')
  function toggleSettings(hide){
    q('aside').hidden=hide
    q('.mkBody').classList.toggle('mkWide',hide)
    const b=q('[data-make="settings"]')
    b.classList.toggle('active',!hide);b.setAttribute('aria-expanded',String(!hide))
  }
  toggleSettings(compact.matches)
  function invalid(k,message){
    toggleSettings(false)
    const input=fieldOf(k)
    const section=input.closest('details')
    if(section)section.open=true
    input.setAttribute('aria-invalid','true')
    input.focus()
    throw Error(message)
  }
  document.body.append(dlg);icons(dlg)
  const status=(msg,err=false)=>{q('output').textContent=msg;q('output').classList.toggle('warn',err)}
  function showProfile(){
    const k=get('profile'),p=saved.profiles?.[k]||profiles[k]
    q('.mkProfile').innerHTML=field('Účel',sel('mode',{workshop:'Podklady pro dílnu',preview:'NÁHLED – NEVYRÁBĚT'},p.mode||'workshop'))+
      field('Příjemce',val('recipient',p.recipient||''))+
      field('Stav pro DXF a upnutí',sel('workBasis',{finished:'Po olepení',core:'Jádro před olepením',rough:'Hrubý formát'},p.workBasis||'finished'))+
      '<label><input type="checkbox" name="alongGrain" '+(p.alongGrain?'checked':'')+'>Délka po létech · CSV a DXF</label>'+
      field('Rozměry pro CSV',sel('basis',{rough:'Hrubý formát',core:'Jádro',finished:'Hotový dílec'},p.basis))+
      '<div class="mkFields">'+field('Oddělovač',sel('delimiter',{';':'Středník',',':'Čárka',tab:'Tabulátor'},p.delimiter==='\t'?'tab':p.delimiter))+field('Desetiny',sel('decimal',{',':'Čárka','.':'Tečka'},p.decimal))+'</div>'+
      '<label><input type="checkbox" name="bom" '+(p.bom?'checked':'')+'>Sloučit shodné kusy v CSV</label>'+
      '<label><input type="checkbox" name="sheetOnly" '+(p.sheetOnly?'checked':'')+'>Profil CSV bez tyčí a čalounění</label>'+
      '<details><summary>Sloupce a hlavičky CSV</summary>'+[...new Set([...p.columns,...Object.keys(cols)])].filter(c=>Object.hasOwn(cols,c)).map(c=>'<div class="mkCol"><label><input type="checkbox" name="c'+c+'" '+(p.columns.includes(c)?'checked':'')+'>'+cols[c]+'</label>'+val('h'+c,p.headers?.[c]||c)+'</div>').join('')+'</details>'+
      '<details><summary>Předpony vrstev DXF</summary>'+Object.entries(layers).map(([k,v])=>field(v,val('l'+k,p.layers?.[k]||''))).join('')+'</details>'
  }
  function settings(){
    const k=get('profile'),columns=[...dlg.querySelectorAll('.mkCol input:checked')].map(e=>e.name.slice(1))
    if(!columns.length&&fieldOf('csv').checked&&get('mode')!=='preview')invalid('cid','Zvolte alespoň jeden sloupec pro profil CSV.')
    const headers=Object.fromEntries(columns.map(c=>[c,get('h'+c).trim()||c]))
    const prefix=Object.fromEntries(Object.keys(layers).map(c=>[c,get('l'+c).trim()]).filter(a=>a[1]))
    const profile={name:profiles[k].name,mode:get('mode'),recipient:get('recipient').trim().slice(0,120),origin:'min',units:'mm',workBasis:get('workBasis'),alongGrain:fieldOf('alongGrain').checked,basis:get('basis'),delimiter:get('delimiter')==='tab'?'\t':get('delimiter'),decimal:get('decimal'),bom:fieldOf('bom').checked,sheetOnly:fieldOf('sheetOnly').checked,columns,headers,layers:prefix}
    return {...stockOptions(),stocks,profile:k,profiles:{...saved.profiles,[k]:profile}}
  }
  function stockOptions(){
    const stock={}
    for(const [k,name] of Object.entries({width:'Délka desky',height:'Šířka desky',kerf:'Šířka řezu'})){
      const n=fieldOf(k).valueAsNumber
      fieldOf(k).removeAttribute('aria-invalid')
      if(!Number.isFinite(n))invalid(k,name+' chybí. Zadejte rozměr v mm.')
      if(k==='kerf'?(n<0||n>50):(n<=0||n>100000))
        invalid(k,name+(k==='kerf'?' musí být mezi 0 a 50 mm.':' musí být kladná a nejvýše 100 000 mm.'))
      stock[k]=n
    }
    const margin=fieldOf('margin').valueAsNumber
    if(!Number.isFinite(margin)||margin<0||2*margin>=Math.min(stock.width,stock.height))invalid('margin','Zkontrolujte ořez po obvodu.')
    return {...stock,margin}
  }
  function stockFields(){
    stockCodes=[...new Set(data.parts.filter(p=>!p.axis&&!p.radius).map(p=>p.code))]
    q('.stock32 div').innerHTML=stockCodes.map((code,i)=>{
      const own=stocks[code],s=own||data.parts.find(p=>p.code===code).stock||stockOptions()
      return '<label><input type="checkbox" name="override'+i+'" '+(own?'checked':'')+'>'+esc(code)+'</label><div class="mkFields">'+
        stock('w'+i,'Délka',s.width)+stock('h'+i,'Šířka',s.height)+stock('m'+i,'Ořez',s.margin??get('margin'))+'</div>'
    }).join('')
  }
  function showReview(on){
    review=on
    q('section').hidden=on
    q('.review32').hidden=!on
    const btn=q('[data-make="review"]')
    btn.classList.toggle('active',on)
    btn.textContent=on?'Zpět na kusovník':'Předat do výroby'
    if(on)dispatchPanel(q('.review32'),data,highlight)
  }
  function calculate(current){
    const k=get('scope'),i=Number(k.slice(1))
    const branch=k.startsWith('b')?branches[i]:null
    const list=branch?[branch.o]:k==='all'?objects:k==='selected'?objects.filter(o=>selection.includes(o.id)):k.startsWith('g')?objects.filter(o=>o.group===keys[i]):[objects[i]]
    const profile=current.profiles[current.profile]
    return orderData(list.length===1?list[0].name:project.title,list,materials,{...current,group:branch?.group,scope:scopes[k],
      partial:!!branch||list.length<objects.length,profile,formats:profile.mode==='preview'?['pdf']:formats.filter(f=>fieldOf(f).checked)})
  }
  function refresh(rebuild=true){
    try{
      data=calculate(settings())
      if(rebuild)stockFields()
      const branch=data.scope.partial
      const warn=[]
      if(data.external.length)warn.push('Mimo výrobu · '+data.external.map(a=>a.name).join(', '))
      if(branch){
        const included=new Set(data.parts.map(p=>p.key))
        if(data.parts.some(p=>p.operations.some(o=>o.mate&&!included.has(o.mate))))
          warn.push('Část spojů pokračuje mimo sestavu. Nákup obsahuje jen součásti přiřazené vybraným dílcům.')
      }
      if(data.cutting.skipped.length)warn.push('Mimo nářez · '+data.cutting.skipped.length+' ks')
      const flags=data.parts.filter(p=>p.warnings?.length)
      if(flags.length)warn.push(flags[0].id+' · '+flags[0].warnings[0])
      const count=data.issues.filter(i=>i.blocking).length
      if(count)warn.unshift('Brání výrobě · '+count+' · otevřete Předat do výroby')
      if(data.profile.mode==='preview')warn.unshift('NÁHLED – NEVYRÁBĚT · pouze PDF')
      if(branch)warn.unshift('Dílčí zakázka')
      status(warn.join('   /   ')||('Revize '+data.revision+' · mm · k ověření v dílně '+data.issues.length),!!warn.length)
    }catch(e){data=null;status(e.message,true)}
    q('[data-make="save"]').disabled=!data
    browser.refresh(data,rebuild)
    if(review)showReview(true)
  }
  async function save(){
    const current=settings(),keys=formats.filter(f=>fieldOf(f).checked)
    if(data.profile.mode!=='preview'&&!keys.length)invalid('csv','Vyberte alespoň jeden formát pro export do ZIP.')
    if(data.profile.mode!=='preview'){
      try{productionGate(data)}catch(error){showReview(true);throw error}
    }
    const before=data
    try{unchangedOrder(before,calculate(current))}catch(e){refresh();showReview(true);throw e}
    busy=true;dlg.classList.add('mkBusy');q('.mkBody').inert=true;q('.mkHeader').inert=true
    status('Připravuji výrobní balíček…')
    try{
      await call('productionSettings',current)
      Object.assign(saved,current)
      unchangedOrder(before,calculate(current))
      const path=await call('production:'+before.name,before)
      if(path)rememberOrder(before)
      if(review)showReview(true)
      status(path?'Uloženo · '+path:'Uložení zrušeno.')
    }finally{busy=false;dlg.classList.remove('mkBusy');q('.mkBody').inert=false;q('.mkHeader').inert=false}
  }
  dlg.addEventListener('change',e=>{
    const k=e.target.name
    if(k==='profile')showProfile()
    if(!e.target.closest('aside')&&k!=='scope')return
    const custom=k.match(/^(override|w|h|m)([0-9]+)$/)
    if(custom){
      const i=custom[2],code=stockCodes[i]
      if(custom[1]!=='override')fieldOf('override'+i).checked=true
      if(fieldOf('override'+i).checked)stocks[code]={width:fieldOf('w'+i).valueAsNumber,height:fieldOf('h'+i).valueAsNumber,margin:fieldOf('m'+i).valueAsNumber}
      else delete stocks[code]
    }
    refresh(!custom||custom[1]==='override')
    if(e.target.type==='checkbox')for(const el of dlg.querySelectorAll('input[type=checkbox][aria-invalid]'))el.removeAttribute('aria-invalid')
  })
  dlg.addEventListener('click',e=>{
    const key=e.target.closest('[data-make]')?.dataset.make
    if(!key||busy)return
    if(key==='close')return dlg.close()
    if(key==='settings')return toggleSettings(!q('aside').hidden)
    if(key==='review')return showReview(!review)
    if(key==='whole'){fieldOf('scope').value='all';refresh();return}
    if(key.startsWith('fix')){
      const x=data.issues[Number(key.slice(3))]
      if(['workBasis','alongGrain'].includes(x.field)){
        toggleSettings(false)
        fieldOf(x.field).focus()
      }else if(x.field==='stock'){
        toggleSettings(false)
        q('.stock32').open=true
        fieldOf('w'+stockCodes.indexOf(data.parts.find(p=>p.id===x.id).code))?.focus()
      }else if(highlight){dlg.close();highlight(x.product,x.part,x)}
      return
    }
    if(key==='legacy'){dlg.close();legacy();return}
    if(key==='save'&&data)return save().catch(e=>status(e.message,true))
  })
  dlg.addEventListener('keydown',e=>{
    e.stopPropagation()
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){
      e.preventDefault()
      if(!busy){showReview(false);browser.search()}
    }
  })
  dlg.addEventListener('cancel',e=>{if(review&&!busy){e.preventDefault();showReview(false)}else if(busy||browser.back())e.preventDefault()})
  dlg.addEventListener('close',()=>{browser.dispose();dlg.remove()},{once:true})
  showProfile();dlg.showModal();refresh()
}
