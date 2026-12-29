import {esc} from './drawing.js'

const history=new Map()
const sign=p=>JSON.stringify([p.code,p.material,p.decor,p.w,p.h,p.d,p.grain,p.bands,p.trims,p.profile,p.operations,p.hardware,p.plan,p.faces])
const signature=data=>new Map(data.parts.map((p,i)=>[data.identity[i].key,sign(p)]))
export function rememberOrder(data){
  if(data.profile.mode!=='workshop')return
  history.delete(data.jobId)
  history.set(data.jobId,{revision:data.revision,parts:signature(data)})
  if(history.size>5)history.delete(history.keys().next().value)
}
function changes(data){
  const previous=history.get(data.jobId)
  if(!previous)return 'V této relaci zatím nebyly uloženy podklady pro tuto zakázku.'
  if(previous.revision===data.revision)return 'Shodné s posledním uloženým výstupem v této relaci.'
  const current=signature(data),changed=[],added=[]
  for(const [i,p] of data.parts.entries()){
    const k=data.identity[i].key
    if(!previous.parts.has(k))added.push(p.id)
    else if(previous.parts.get(k)!==current.get(k))changed.push(p.id)
  }
  const removed=[...previous.parts.keys()].filter(k=>!current.has(k)).length
  return 'Od revize '+previous.revision+' · přidáno '+added.length+' · odebráno '+removed+' · změněno '+changed.length+
    (changed.length?' ('+changed.slice(0,12).join(', ')+(changed.length>12?'…':'')+')':'')+' · předchozí ověření neplatí.'
}
const basis={finished:'hotový dílec',core:'jádro',rough:'hrubý formát'}
export function dispatchPanel(root,data,canFix){
  if(!data){root.textContent='Zkontrolujte formát desky a nastavení zakázky.';return}
  const {profile,scope,parts,identity,issues}=data,preview=profile.mode==='preview'
  const errors=issues.filter(x=>x.blocking).length,ops=parts.reduce((s,p)=>s+p.operations.length,0)
  const detail=(i,x)=>'<button type="button" class="revIssue'+(x.blocking?' stop':'')+'" data-make="fix'+i+'" '+(canFix||['stock','workBasis','alongGrain'].includes(x.field)?'':'disabled')+'><span>'+esc(x.id+' · '+x.name)+'</span><span>'+esc(x.message)+'</span></button>'
  const messages=blocking=>issues.map((x,i)=>x.blocking===blocking?detail(i,x):'').join('')
  root.innerHTML='<div class="revTop"><h2>'+(preview?'NÁHLED – NEVYRÁBĚT':'Předat do výroby')+'</h2><code>'+esc(data.jobId+' / '+data.revision)+'</code></div>'+
    '<p>'+esc(changes(data))+'</p>'+
    '<div class="revTop"><b>'+esc((scope.partial?'Dílčí zakázka · ':'')+scope.label)+'</b>'+
    (scope.partial?'<button data-make="whole" type="button">Doplnit celý projekt</button>':'')+'</div>'+
    (scope.partial?'<p>Nákup zahrnuje jen položky přiřazené zahrnutým dílcům. Mimo výběr pokračuje '+scope.omitted.length+' vazeb. Filtr tabulky rozsah nemění.</p>':'')+
    (data.external.length?'<p>Mimo výrobu · '+esc(data.external.map(x=>x.name).join(', '))+'</p>':'')+
    '<div class="revCounts">'+[['Dílce',parts.length],['Operace',ops],['Z protilehlých stran',identity.filter(x=>x.opposite).length],['Desky',data.cutting.sheets.length],['Mimo nářez',data.cutting.skipped.length]].map(([label,n])=>'<div><strong>'+n+'</strong> '+label+'</div>').join('')+'</div>'+
    '<h3>'+esc(profile.recipient||profile.name)+' · '+esc(profile.name)+'</h3>'+
    '<p>'+(preview?'Pouze kontrolní PDF. Žádné obráběcí soubory.':'CSV pro řezání · '+basis[profile.basis]+' / obrábění DXF · '+basis[profile.workBasis]+' / '+(profile.alongGrain?'délka po létech':'původní osy')+'. Výkres a STEP vždy v hotovém rozměru.')+'</p>'+
    '<p>mm · počátek v minimu obou os · ze strany rubu se mění pohled, souřadnice zůstávají od stejného rohu. Přední strana korpusu je Y+. Převod do CAM a první kus nejsou ověřené.</p>'+
    (errors?'<h3 class="stop">Brání předání · '+errors+'</h3>'+messages(true):'<h3>Kontrola návrhu bez blokujících nálezů</h3>')+
    (issues.length>errors?'<details><summary>K ověření v dílně · '+(issues.length-errors)+'</summary>'+messages(false)+'</details>':'')+
    (data.consumables?.length?'<details><summary>Spotřeba navíc · odhad mimo objednávku</summary>'+data.consumables.map(c=>'<p>'+esc(c.name+' · '+c.quantity+' '+c.unit+' · '+c.basis)+'</p>').join('')+'</details>':'')+
    '<h3>Orientace a upnutí</h3><div class="revTable"><table><thead><tr><th>Dílec</th><th>Plochy vstupu</th><th>Osy U / V</th><th>Léta</th><th>Materiál</th></tr></thead><tbody>'+
    parts.map((p,i)=>'<tr><td>'+esc(p.id+' · '+p.name)+'</td><td>'+(identity[i].opposite?'<b>Oboustranně</b> ':'')+esc([...new Set(p.operations.map(o=>o.face?.toUpperCase()))].join(' · ')||'—')+'</td><td>'+esc((identity[i].u+' / '+identity[i].v).toUpperCase())+'</td><td>'+esc(p.grain?.toUpperCase()||'volně')+'</td><td>'+esc(p.code)+'</td></tr>').join('')+'</tbody></table></div>'
}
