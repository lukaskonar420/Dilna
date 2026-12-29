import {check,copy,uid} from './project.js'
import {jointTypes,newJoint,jointContacts} from './joints31.js'
import {diagram,esc,fmt} from './machining30-preview.js'
import {row,note} from './machining30-forms.js'
import {faceLabels} from './machining30-model.js'
import {chooseComponent,symbol31,saveRecipe} from './catalogue31.js'
import {hingeCodes,hingePlates,hinge32,hingeOptions,dim32} from './hinge32.js'
import {activeContacts,assignContact,initialMate,pairPlan,previewEdits,editedJoints,editedNodes,movedPoints} from './joint-edit32.js'
import {layouts32,index32,identify32,describe32} from './joint-layout32.js'
import {indicate} from './form31.js'

const labels={frontWeight:'Hmotnost čela včetně úchytky (kg)',spacing:'Rozteč',distances:'Od začátku v mm · oddělte středníkem',name:'Název v kusovníku',code:'Kód',manufacturer:'Výrobce',secondaryName:'Čep / podložka',secondaryCode:'Kód',
  count:'Počet',start:'Od začátku',end:'Od konce',diameter:'Průměr',length:'Délka',depth:'Hloubka',pilot:'Předvrtání Ø',
  pilotDepth:'Hl. předvrtání',clearance:'Rezerva',offset:'Odsazení osy',seat:'Od hrany',shaft:'Čep Ø',base:'Konstanta naložení',
  pitch:'Rozteč misky',platePitch:'Rozteč podložky',plate:'Podložka Ø',plateDepth:'Hl. podložky'}
const button=(key,text,cls='soft')=>'<button type="button" class="'+cls+'" data-jact="'+key+'">'+esc(text)+'</button>'
const select=(key,label,value,options)=>'<label><span>'+label+'</span><select data-jkey="'+key+'" aria-label="'+label+'">'+
  options.map(([k,v])=>'<option value="'+esc(k)+'"'+(String(k)===String(value)?' selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>'
const descriptive=['name','code','manufacturer','secondaryName','secondaryCode']
export function componentJoint(c,a,b=''){
  if(c.own)return newJoint(c.type,a,b,copy(c.own.recipe))
  return newJoint(c.joint,a,b,{ai:0,bi:0,...c.jointDefaults,...(c.joint==='hinge'?{fixings:true}:{}),manufacturer:c.brand,name:c.name,code:c.code})
}
function preview(p){
  if(!p.pairs)return note(p.skipped?'Všechny styky mají výjimku. Pravidlo zůstává pro nová opakování.':'Spoj čeká na nenulový počet dílců.')
  const data=p.details[0]
  const holeLine=q=>q.points.map(dim32).join(' · ')+' mm'
  const details=p.details.map(q=>'<div class="mcNote"><b>'+esc(q.name)+'</b><br>'+esc(faceLabels[q.faceA])+' × '+esc(faceLabels[q.faceB])+' · '+dim32(q.span)+' mm<br>'+holeLine(q)+
    (q.tb==null?'':'<br>'+(q.left?'Levý':'Pravý')+' · naložení '+dim32(q.overlay)+' mm · TB '+dim32(q.tb)+' mm'+(q.minGap?' · spára pro R1 min. '+dim32(q.minGap)+' mm':''))+'</div>'+(q.review||[]).map(note).join('')).join('')
  return '<div class="mc31Hint"><b>'+p.count+' ks · '+p.holes+' otvorů</b><br>Počet dvojic dílců '+p.pairs+' · styk '+fmt(data.span)+' mm</div>'+
    (p.pairs>1?'<details><summary>Všechny styky a osy</summary>'+details+'</details>'+note('Výkres první dvojice. V prostoru jsou zobrazeny všechny.') :details)+
    p.preview.map(b=>{
      const faces=[...new Set(b.operations.map(op=>op.face))]
      return '<div class="pairInfo31"><b>'+esc(b.name)+'</b>'+(!faces.length?' · bez vrtání':'')+'</div>'+
        faces.map(f=>{
          const os=b.operations.filter(op=>op.face===f)
          return '<div class="pairPreview31">'+esc(faceLabels[f])+' · '+os.length+'×'+
            diagram(b,{operations:[],bands:[]},f,{draft:{operations:os}})+
            '<details><summary>Souřadnice otvorů v mm</summary>'+os.map(op=>'U '+fmt(op.u)+' · V '+fmt(op.v)+' · Ø '+fmt(op.diameter)+' · '+(op.through?'skrz':'hl. '+fmt(op.depth))).join('<br>')+'</details></div>'
        }).join('')
    }).join('')
}

const checkBox=(key,title,on)=>'<label class="mcToggle"><input type="checkbox" data-jkey="'+key+'"'+(on?' checked':'')+'>'+esc(title)+'</label>'
const countText=(n,a,b,c)=>n+' '+(n===1?a:n>=2&&n<=4?b:c)
const modes={both:'Obojí',hardware:'Kování',drill:'Vrtání'}
const directions={x:['Zleva','Zprava'],y:['Zezadu','Zepředu'],z:['Zdola','Shora']}
const unsupported=['rod','drawer','plan','profile']

export function mountJoints31(root,{o,node,solution,hit,features,locked,library,status,change,state,select:open,highlight,overlay}){
  const valid=o.nodes.filter(n=>!unsupported.includes(n.kind)&&solution.items.some(p=>p.id===n.id))
  const names=new Map(valid.map(n=>[n.id,n.name]))
  const records=o.joints||[]
  function fresh(type,a,ai){
    const j=newJoint(type,a,'',{ai:ai??0,bi:0,...(type==='hinge'?{fixings:true}:{})})
    identify32(o,solution,j,'a',j.ai)
    if(hit?.id===a&&hit.face)j.targetA={face:hit.face,point:hit.point,edge:hit.edge}
    return initialMate(o,solution,j,hit)
  }
  if(!state.draft||state.draft.a!==node.id){
    state.plan=null;state.anchor=null;state.pickOne=false
    const ai=solution.items.find(i=>i.key===hit?.key)?.i??0
    state.draft=fresh(node.kind==='door'?'hinge':'dowel',node.id,ai)
    const linked=records.filter(r=>r.a===node.id&&!r.pending32)
    const candidate=linked.find(r=>r.type==='shelf')||
      (linked.length>1&&linked.find(r=>r.b===state.draft.b&&r.type===state.draft.type))
    if(candidate){
      const exact=activeContacts(o,solution,candidate).find(c=>c.ai===ai)
      if(exact){
        state.draft=copy(candidate)
        state.anchor={key:exact.a.key,mate:exact.b.key}
        state.pickOne=true
      }
    }
  }
  let d=state.draft,raf=0,contacts=[],chosen,variants=[],lastDrag
  delete d.pending32
  const get=sel=>root.querySelector(sel)
  const listeners=new AbortController()
  const listen=(type,fn)=>root.addEventListener(type,fn,{signal:listeners.signal})
  const saved=()=>records.find(r=>r.id===d.id)
  const subset=()=>activeContacts(o,solution,d,contacts)
  const isRule=()=>d.ai===-1||d.bi===-1||d.include
  const index=k=>index32(solution,d[k+'Slot']??d[k+'i']??-1)
  function error(e,focus=true){
    const out=get('.mcMessage')
    if(out){out.className='mcMessage mcError';out.textContent=e.message}
    indicate(root,e,focus,'data-jkey')
    if(focus)status(e.message,true)
  }
  function evaluate(){
    check(!locked.has(d.a)&&!locked.has(d.b),'Před úpravou spoje odemkněte oba dílce.')
    if(!saved())check(records.length<256||state.plan,'Výrobek může mít nejvýše 256 předpisů spojů.')
    const result=previewEdits(o,d,features,state.plan)
    check(result.pairs||saved(),'Není vybrán žádný platný styk.')
    return result
  }
  function alternatives(e){
    if(d.type!=='hinge'||e.pair?.overlay==null)return ''
    variants=hingeOptions(e.pair.overlay,e.pair.inset).filter(({recipe})=>{
      try{previewEdits(o,{...d,...recipe},features,state.plan);return true}catch{return false}
    })
    if(!variants.length)return note('Žádná z ověřených kombinací zde nevychází. Změňte konstrukci nebo vyberte jednotlivé styky.')
    return note('Vrtání vychází bez změny spáry a dílců. Vyberte sestavu závěsu a podložky.')+
      variants.map(({recipe:r,tb},i)=>row(button('variant-'+i,r.code+' + '+r.secondaryCode+' · TB '+dim32(tb)+' · Ø '+dim32(r.pilot)))).join('')
  }
  function update(sync=false){
    cancelAnimationFrame(raf);raf=0
    const box=get('.pair31'),stats=get('.stats32'),apply=get('[data-jact="apply"]')
    try{
      const data=evaluate()
      indicate(root,null,false,'data-jkey')
      state.preview=data
      get('.mcMessage').textContent=''
      stats.textContent=countText(data.pairs,'styk','styky','styků')+' · '+countText(data.pieces,'kus','kusy','kusů')+' · '+countText(data.holes,'otvor','otvory','otvorů')+
        (data.skipped?' · vynecháno '+data.skipped:'')+(d.exclude?.length?' · výjimky '+d.exclude.length:'')
      get('.solutions32').innerHTML=''
      box.innerHTML=preview(data)
      apply.removeAttribute('aria-disabled');apply.className='primary'
    }catch(e){
      stats.textContent=''
      apply.setAttribute('aria-disabled','true');apply.className='soft'
      state.preview={invalid:true,details:e.pair?[e.pair]:[],layers:[]}
      box.innerHTML='';get('.solutions32').innerHTML=alternatives(e);error(e,false)
    }
    const keys=new Set(state.preview.details.flatMap(p=>[p.a,p.b]))
    if(!keys.size&&chosen){keys.add(chosen.a.key);keys.add(chosen.b.key)}
    state.keys=keys
    if(sync)highlight()
    else overlay?.()
  }
  function replace(next,{plan=null,local=false}={}){
    state.plan=plan;state.draft=d=next;render(local)
  }
  function changeType(template){
    const {a,b,id,ai,bi,aSlot,bSlot,targetA,targetB,include,exclude}=d
    const keep=jointContacts(o,{a,b,type:template.type},solution).some(p=>p.b.id===b)
    if(!keep){
      const next=initialMate(o,solution,{...template,a,ai:Math.max(0,index('a')),id,b:'',targetA},hit)
      return replace(next)
    }
    replace({...template,id,a,b,ai,bi,aSlot,bSlot,targetA,targetB,include,exclude},{plan:state.plan})
  }
  function split(scope,kind){
    const source=state.plan?.source||d
    const plan=pairPlan(o,solution,source,chosen,scope,locked,kind||d.type)
    plan.source=copy(source);plan.info=chosen.name
    const template=kind&&d.type!==kind?newJoint(kind):copy(d)
    if(kind&&kind!==d.type){
      for(const key of ['start','end','count','layout','spacing','distances','fromEnd'])if(d[key]!=null)template[key]=copy(d[key])
    }
    for(const k of ['include','exclude','targetA','targetB','aSlot','bSlot'])delete template[k]
    replace({...template,...plan.targets[0]},{plan})
  }
  function render(local=false){
    const wasOpen=get('details.pairOptions32')?.open
    const old=saved(),plan=state.plan
    if(!d.b&&!old)initialMate(o,solution,d,hit)
    contacts=names.has(d.a)?jointContacts(o,d,solution,hit):[]
    let active=[]
    try{active=subset()}catch{}
    const anchor=state.anchor
    chosen=active.find(c=>[c.a.key,c.b.key].includes(anchor?.key)&&(!anchor?.mate||[c.a.key,c.b.key].includes(anchor.mate)))||active[0]
    if(state.pickOne){
      state.pickOne=false
      if(old&&isRule()&&chosen&&!locked.has(d.a)&&!locked.has(d.b))return split('one')
    }
    const hasShelf=chosen&&(chosen.a.node.kind==='shelf'||chosen.b.node.kind==='shelf')
    const choices=new Set(jointContacts(o,{...d,b:''},solution,hit).filter(c=>index('a')<0||index('a')===c.ai).map(q=>q.b.id))
    const points=valid.filter(n=>n.id!==d.a).sort((a,b)=>Number(choices.has(b.id))-Number(choices.has(a.id)))
    const field=(k,label=labels[k])=>'<label><span>'+esc(label)+'</span><input autocomplete="off" data-jkey="'+k+'" aria-label="'+esc(label)+'" maxlength="'+
      (descriptive.includes(k)?128:k==='distances'?4096:180)+'" value="'+esc(d[k]??'')+'"></label>'
    const repeat=k=>{
      const items=solution.items.filter(i=>i.id===d[k])
      if(items.length<=1&&index(k)>=-1&&index(k)<items.length)return ''
      const current=index(k),missing=current< -1||current>=items.length
      return select(k+'i','Opakování '+k.toUpperCase(),current,
        [...(missing?[[current,'Cíl chybí']]:[]),[-1,'Vše ve styku'],...items.map(p=>[p.i,describe32(o,solution,p)])])
    }
    const details=Object.keys(labels).filter(k=>!descriptive.includes(k)&&!['count','start','end','spacing','distances','frontWeight'].includes(k)&&d[k]!=null)
    const layout=d.layout||'centre'
    const [start,end]=directions[chosen?.run||'y']
    const second=plan?.targets?.[1]
    const info=plan?.info||(chosen?chosen.name+' · '+faceLabels[chosen.faceA]+' / '+faceLabels[chosen.faceB]:'Bez odpovídajícího styku')
    const hitNote=d.targetA?.point?faceLabels[d.targetA.face]+' · '+d.targetA.point.map(dim32).join(' / ')+' mm':''
    const list=records.map((r,i)=>[r.id,(i+1)+' · '+(names.get(r.a)||r.a)+' / '+(names.get(r.b)||r.b)+' · '+r.name])
    const anchorI=active.indexOf(chosen)
    const plateList=d.code==='9073605'?['9075080']:hingeCodes[d.code]?.[1]===-7?['173H7100']:['173H7100','173H7130']
    root.innerHTML='<div class="mcPanel">'+
      (old?.pending32?note(old.pending32==='contact'?'Změnou rozměrů zanikl styk. Opravte vůli a potvrďte spoj nebo předpis odeberte.':'Původní cíl byl odstraněn. Vyberte nový styk a potvrďte jeho použití, nebo předpis odeberte.'):'')+
      (records.length?row(select('existing','Spoje výrobku',old?.id||'',[['',plan?'Výjimka / úprava':'+ Nový spoj'],...list]),button('add','+')):'')+
      '<button class="entry31" type="button" data-jact="library">'+symbol31(d)+'<span><b>'+esc(d.name)+'</b><small>'+esc([d.manufacturer,d.code].filter(Boolean).join(' · '))+' · Vybrat v knihovně</small></span></button>'+
      row(select('type','Typ spoje',d.type,Object.entries(jointTypes)),select('display','Zobrazit',state.display||'both',Object.entries(modes)))+
      '<div class="mcMessage" role="status"></div><div class="solutions32"></div>'+
      (d.type==='hinge'&&Object.hasOwn(hingeCodes,d.code)?row(
        select('arm','Závěs',d.code,Object.entries(hingeCodes).map(([k,[v]])=>[k,v+' · '+k])),
        select('plateCode','Podložka',d.secondaryCode,plateList.map(k=>[k,hingePlates[k]])))+
        checkBox('fixings','Zahrnout vruty do nákupu · dílenská volba',d.fixings):'')+
      (plan?note((second?'Oba konce · ':'Jen tento styk · ')+info+(plan.replaced.length?' · nahrazeno '+plan.replaced.length:''))
        :row(select('a','První dílec A',d.a,names.has(d.a)?[...names]:[['','Vyberte desku'],...names]),
          select('b','Druhý dílec B',d.b,[['','Vyberte dílec'],...points.map(n=>[n.id,(choices.has(n.id)?'Styk · ':'')+n.name])]))+
        row(repeat('a'),repeat('b'))+
        note(info+(hitNote?' · zásah '+hitNote:''))+
        (active.length>1?row(select('contact','Zaměřit styk',anchorI,active.map((c,i)=>[i,c.name]))):'')+
        row(button('isolate',state.pairOnly?'Celý výrobek':'Izolovat',state.pairOnly?'active':'soft'),
          isRule()?button('one','Jen tento styk'):button('all','Vše ve styku'),
          hasShelf?button('both','Oba konce'):'')+
        (contacts.length>1?'<details><summary>Rozsah a výjimky · '+active.length+' / '+contacts.length+'</summary>'+
          note(isRule()&&!d.include?'Pravidlo platí i pro budoucí styky.':'Po výběru řádků platí jen označené styky.')+
          row(button('all','Vše ve styku'),button('bay','Jedno pole'))+
          contacts.map((c,i)=>'<label class="mcToggle"><input type="checkbox" data-contact="'+i+'"'+(active.includes(c)?' checked':'')+'>'+esc(c.name)+'</label>').join('')+'</details>':'')+
        (hasShelf?row(button('fixedShelf','Pevná police'),button('freeShelf','Přestavitelná')):''))+
      (plan?.scope==='one'?row(button('rule','Celé pravidlo'),button('isolate',state.pairOnly?'Celý výrobek':'Izolovat'),
        hasShelf?button('both','Oba konce'):'')+(hasShelf?row(button('fixedShelf','Pevná police'),button('freeShelf','Přestavitelná')):''):'')+
      (plan?.fit?note('Potvrzením se změní šířka jediné police z '+dim32(plan.fit.before)+' na '+dim32(plan.fit.after)+' mm. Vůle na každém konci '+plan.fit.gap+' mm.'):'')+
      row(select('layout','Rozmístění',layout,Object.entries({...layouts32,start,end})),field('count'))+
      (layout==='custom'?row(field('distances','Pozice v mm · '+start.toLowerCase()+' · oddělte středníkem')):row(field('start',d.fromEnd?end:start),field('end',d.fromEnd?start:end),layout==='fixed'?field('spacing'):''))+
      (layout==='fixed'||layout==='system32'?checkBox('fromEnd','Měřit '+end.toLowerCase(),d.fromEnd):'')+
      note(layout==='centre'?'Jeden kus je uprostřed mezi odstupy. Pro posun zvolte „'+start+'“ nebo táhněte osu v modelu.':'Kóty v mm. Táhněte osu v modelu, se Shift celou řadu.')+
      '<div class="stats32 mcMessage" aria-live="polite"></div>'+
      row(button('apply',old?.pending32?'Potvrdit obnovený cíl':old?'Uložit spoj':plan?'Potvrdit úpravu':'Vytvořit spoj','primary'),old?button('remove','Odebrat','danger'):plan?button('cancel','Zrušit'):'')+
      (d.type==='hinge'?note('Tvar ramene a otevření jsou orientační. Před výrobou ověřte hmotnost, počet závěsů, pohyb a seřízení na vzorku.'):'')+
      '<details class="pairOptions32"'+(wasOpen?' open':'')+'><summary>Montážní rozměry a kódy</summary><div class="mc31Grid">'+details.map(k=>field(k)).join('')+'</div>'+
      (d.type==='cam'?checkBox('reverse','Excentr z protější plochy',d.reverse):'')+
      row(field('name'),field('code'))+row(field('manufacturer'))+(d.secondaryName!=null?row(field('secondaryName'),field('secondaryCode')):'')+
      row(button('custom','Vlastní předpis bez kódů'))+
      note('U vlastního předpisu ověřte rozměry na vzorku. Vzorce používají rozměry připojovaného dílce.')+'</details>'+
      (d.type==='hinge'?row(field('frontWeight')):'')+
      '<div class="pair31"></div>'+row(old?button('copy','Připravit kopii'):'',library?button('keep','Uložit do knihovny'):'')+'</div>'
    update(!local)
  }

  state.drag=(detail,station,delta,{row,step,cancel=false,begin=false,snap}={})=>{
    if(begin){lastDrag=copy(d);return}
    if(cancel){if(lastDrag)replace(lastDrag,{plan:state.plan,local:true});lastDrag=null;return}
    const points=movedPoints(detail,station,delta,{row,step,snap})
    d.layout='custom';d.fromEnd=false;d.count=points.length;d.distances=points.map(dim32).join('; ')
    delete d.spacing
    if(!get('[data-jkey="distances"]'))render(true)
    else{get('[data-jkey="distances"]').value=d.distances;update()}
  }
  function cancelEdit(){
    const original=records.find(r=>r.id===state.plan?.replaced[0])||saved()
    if(original)return open(original)
    replace(fresh(d.type,d.a,Math.max(0,index('a'))))
  }
  state.key=k=>k==='enter'?get('[data-jact="apply"]').click():cancelEdit()
  listen('keydown',e=>{
    if(e.key==='Escape'){
      e.stopPropagation();e.preventDefault()
      cancelEdit()
    }else if(e.key==='Enter'&&e.target.tagName==='INPUT'){
      e.stopPropagation();e.preventDefault()
      get('[data-jact="apply"]').click()
    }
  })
  listen('input',e=>{
    const k=e.target.dataset.jkey
    if(!k||e.target.tagName!=='INPUT')return
    const v=e.target.value
    d[k]=e.target.type==='checkbox'?e.target.checked:descriptive.includes(k)||k==='distances'?v:v.replace(/(\d),(\d)/g,'$1.$2').trim()
    if(k==='fromEnd')return render()
    if(!raf)raf=requestAnimationFrame(()=>update())
  })
  function selectedScope(rows){
    check(rows.length,'Vyberte alespoň jeden styk.')
    identify32(o,solution,d,'a',-1)
    identify32(o,solution,d,'b',-1)
    d.include=rows.map(c=>c.slot)
    delete d.exclude
    render()
    const details=get('[data-contact]')?.closest('details')
    if(details)details.open=true
  }
  listen('change',e=>{
    const k=e.target.dataset.jkey,v=e.target.value
    try{
      if(e.target.dataset.contact!=null){
        const rows=Array.from(root.querySelectorAll('[data-contact]:checked')).map(el=>contacts[Number(el.dataset.contact)])
        if(!rows.length)e.target.checked=true
        return selectedScope(rows)
      }
      if(!k||e.target.tagName!=='SELECT')return
      if(k==='existing')return open(records.find(r=>r.id===v)||fresh(d.type,d.a,Math.max(0,index('a'))))
      if(k==='a'){
        const next={...d,a:v,b:'',ai:0,bi:0}
        for(const key of ['targetA','targetB','aSlot','bSlot','include','exclude'])delete next[key]
        return open(initialMate(o,solution,next))
      }
      if(k==='contact'){
        const c=subset()[Number(v)]
        state.anchor={key:c.a.key,mate:c.b.key}
        return render()
      }
      if(k==='display'){state.display=v;return overlay?.()}
      if(k==='arm'||k==='plateCode'){
        const recipe=k==='arm'?hinge32(v):hinge32(d.code,v)
        return replace({...d,...recipe,fixings:d.fixings},{plan:state.plan})
      }
      if(k==='layout'){
        d.layout=v;d.fromEnd=false
        if(v==='custom'&&state.preview?.details[0]?.points)d.distances=state.preview.details[0].points.map(dim32).join('; ')
        if(v==='fixed')d.spacing??=32
        if(v!=='custom')delete d.distances
        if(v!=='fixed')delete d.spacing
        return render()
      }
      if(k==='type')return changeType(newJoint(v,d.a,'',v==='hinge'?{fixings:true}:{}))
      if(k==='b'){
        d.b=v;delete d.targetB
        identify32(o,solution,d,'b',jointContacts(o,d,solution).find(q=>d.ai<0||q.ai===index('a'))?.bi??0)
      }else if(k==='ai'||k==='bi'){
        identify32(o,solution,d,k[0],Number(v))
        delete d['target'+k[0].toUpperCase()]
      }else return
      delete d.include;delete d.exclude
      render()
    }catch(e){error(e)}
  })
  listen('click',async e=>{
    const k=e.target.closest('[data-jact]')?.dataset.jact
    if(!k)return
    try{
      if(k==='isolate'){state.pairOnly=!state.pairOnly;render();return}
      if(k==='cancel')return cancelEdit()
      if(k==='rule')return open(state.plan.source)
      if(k==='add')return replace(fresh(d.type,d.a,Math.max(0,index('a'))))
      if(k==='copy')return replace(newJoint(d.type,d.a,d.b,{...copy(d),id:uid()}))
      if(k==='custom'){
        d.name='Vlastní · '+jointTypes[d.type];d.code='';d.manufacturer='';d.fixings=false
        if(d.secondaryName!=null){d.secondaryCode='';d.secondaryName=d.type==='hinge'?'Vlastní podložka':'Vlastní čep'}
        return render()
      }
      if(k.startsWith('variant-'))return replace({...d,...variants[Number(k.slice(8))].recipe},{plan:state.plan})
      if(k==='all'){
        identify32(o,solution,d,'a',-1);identify32(o,solution,d,'b',-1)
        delete d.include;delete d.exclude
        return render()
      }
      if(k==='bay'){
        check(chosen,'Vyberte nejprve styk v poli.')
        const key=c=>[c.a,c.b].find(p=>p.node.kind==='shelf')||c.b
        const base=key(chosen)
        return selectedScope(contacts.filter(c=>Math.abs(key(c).x-base.x)<1e-5&&Math.abs(key(c).w-base.w)<1e-5))
      }
      if(k==='one'){
        if(saved())return split('one')
        return replace(assignContact(o,solution,d,chosen))
      }
      if(k==='both'||k==='fixedShelf'||k==='freeShelf')return split('both',k==='freeShelf'?'shelf':k==='fixedShelf'?'dowel':null)
      if(k==='library'){
        const c=await chooseComponent({kind:'joint',library})
        if(!c||!root.isConnected)return
        return changeType(componentJoint(c,d.a))
      }
      const old=saved()
      if(old)check(!locked.has(old.a)&&!locked.has(old.b),'Nejprve odemkněte původní dílce spoje.')
      if(k==='remove')return change(()=>{o.joints=records.filter(r=>r.id!==d.id);state.draft=null;state.plan=null})
      const p=evaluate()
      if(k==='keep'){
        if(await saveRecipe(library,'joint',d,[],d.name))status('Spoj uložen ve vlastní knihovně.')
        return
      }
      if(k==='apply'){
        delete d.pending32
        const next=editedJoints(o,d,state.plan)
        change(()=>{o.nodes=editedNodes(o,state.plan);o.joints=next;state.plan=null})
        status('Spoj uložen · '+p.count+' ks · '+p.holes+' otvorů')
      }
    }catch(e){error(e)}
  })
  render()
  return ()=>{listeners.abort();cancelAnimationFrame(raf);state.key=null;state.drag=null}
}
