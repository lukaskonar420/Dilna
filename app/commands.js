import {$,icons,ico,problem} from './ui.js'
import {esc} from './drawing.js'
import {fold} from './gallery.js'

const commands=[
  ['builder','component','Vlastní nábytek','B','korpus dílce sestava'],
  ['layout19','align-start-vertical','Přesné rozmístění','L','zarovnat mezery úhel otočit kolem bodu zrcadlit'],
  ['catalogue','layout-grid','Katalog nábytku','K','šablony materiály modely'],
  ['wizard','boxes','Průvodce sestavou','','kuchyně skříň šatna'],
  ['room','wallpaper','Upravit místnost','','stěny otvor dveře okno'],
  ['newCad','pen-tool','Nové těleso CAD','','výkres skica'],
  ['template','bookmark-plus','Uložit šablonu','','knihovna'],
  ['copy','copy','Duplikovat výběr','Ctrl+D'],
  ['array','copy','Opakovat výběr','','řada pole kopie'],
  ['dock','move-3d','Vazba na výrobek','','rozměry parametry'],
  ['focus','scan','Přiblížit výběr','F'],
  ['reveal','eye','Zobrazit skryté objekty'],
  ['projection','box','Přepnout projekci','P','perspektiva ortogonální'],
  ['camera:interior','camera','Pohled do interiéru'],
  ['camera:home','box','Výchozí pohled','Home'],
  ['plan','square-dashed','Půdorys','2'],['front','panel-top','Nárys','3'],['split','panels-top-left','Rozdělený pohled','4'],
  ['bookmark','bookmark-plus','Uložit pohled'],
  ['audit','clipboard-check','Kontrola projektu','','výroba chyby dílce materiály'],
  ['issues','triangle-alert','Zkontrolovat kolize','','chyby střety'],
  ['production','layers-3','Výroba · kusovník a nářez','','export CSV XLSX dílce materiál kování spoje objednávka výrobní podklady'],
  ['components','boxes','Výrobní knihovna','','komponenty kování spoje hrany desky vrtání Blum Hettich Häfele'],
  ['out:pdf','file-text','Exportovat výkresy do PDF'],
  ['out:png','image','Uložit snímek 3D do PNG'],
  ['render','camera','Vizualizace','','render Cycles'],
  ['new','file-plus','Nový projekt','Ctrl+N'],['open','folder-open','Otevřít projekt','Ctrl+O'],
  ['save','save','Uložit projekt','Ctrl+S'],['help','circle-help','Nápověda','F1']
]
export function quickResults(doc,query){
  const words=fold(query.trim()).split(/\s+/)
  const rows=commands.map(([id,icon,label,hotkey,terms])=>({id,icon,label,hint:hotkey||'Nástroj',terms}))
  for(const [i,v] of (doc.views||[]).entries())rows.push({id:'recall:'+i,icon:'camera',label:v.name||'Pohled',hint:'Pohled'})
  for(const o of doc.objects)rows.push({id:'only:'+o.id,icon:o.hidden?'eye-off':'box',label:o.name||'Výrobek',
    object:o,hint:[o.w,o.h,o.d].map(Math.round).join(' × ')+' mm',terms:'objekt '+(o.hidden?'skryté':'')})
  return rows.filter(r=>{
    const phrase=fold([r.label,r.terms,r.hint].join(' '))
    return words.every(w=>phrase.includes(w))
  }).sort((a,b)=>Number(fold(b.label).startsWith(words[0]))-Number(fold(a.label).startsWith(words[0])))
}
export function openCommands(doc,action){
  const dialog=$('commands'),input=$('query'),results=$('matches')
  let rows,index=0
  function select(next){
    if(!rows.length)return
    results.children[index]?.setAttribute('aria-selected','false')
    index=(next+rows.length)%rows.length
    const node=results.children[index]
    node.setAttribute('aria-selected','true')
    node.scrollIntoView({block:'nearest'})
    input.setAttribute('aria-activedescendant',node.id)
  }
  function draw(){
    const matches=quickResults(doc,input.value)
    rows=matches.slice(0,100)
    results.innerHTML=rows.map(({label,icon,hint},i)=>'<button role="option" tabindex="-1" id="cmd'+i+'" data-i="'+i+'">'+ico(icon)+'<span>'+esc(label)+'</span><small>'+esc(hint)+'</small></button>').join('')||
      '<p>Nenalezena shoda. Zkuste název výrobku nebo nástroje.</p>'
    $('matchCount').textContent=matches.length>100?'Prvních 100 z '+matches.length:String(matches.length)
    icons(results)
    input.removeAttribute('aria-activedescendant')
    results.scrollTop=0;select(0)
  }
  async function run(i){
    const row=rows[i]
    if(!row)return
    dialog.close()
    if(row.object?.hidden)await action('visible:'+row.object.id)
    await action(row.id,$('commandButton'))
    if(row.object)await action('focus')
  }
  input.value=''
  input.oninput=draw
  dialog.onkeydown=e=>{
    if(!['ArrowDown','ArrowUp','Enter','Escape'].includes(e.key))return
    e.preventDefault();e.stopPropagation()
    if(e.key==='Escape')dialog.close()
    else if(e.key==='Enter')run(index).catch(problem)
    else select(index+(e.key==='ArrowDown'?1:-1))
  }
  results.onclick=e=>{
    const row=e.target.closest('button[data-i]')
    if(row)run(Number(row.dataset.i)).catch(problem)
  }
  dialog.onclose=()=>{
    results.innerHTML=''
    dialog.onkeydown=results.onclick=input.oninput=dialog.onclose=null
  }
  dialog.showModal();draw();input.focus()
}
