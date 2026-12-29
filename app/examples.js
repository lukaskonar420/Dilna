import {$,icons,ico,toast,problem} from './ui.js'
import {call} from './native.js'

const rooms=[
  ['kitchen','Kuchyně L','Ostrůvek, spotřebiče a dřez'],
  ['workshop','Truhlářská dílna','Hoblice a montážní stůl'],
  ['bedroom','Ložnice s knihovnou','Dvoulůžko a zavěšené stolky'],
  ['hall','Předsíň s botníkem','Skříně a věšáková stěna']
]
const plans=[
  ['dvojice','component','Zkušební dvojice','Montážní vzorek s protikusem · všechny míry v mm'],
  ['seststran','layers','Šest stran','Kontrola upnutí, pásek a přídavků · 600 × 400 × 18 mm'],
  ['koliky','layers','Korpus na kolíky','Kolíky 8 × 30 ve dvou deskách'],
  ['konfirmaty','box','Skříňka na konfirmáty','Průchozí otvory a předvrtání 7 × 50'],
  ['minifix','component','Rozebíratelná skříň','Minifix 15 a čepy B34'],
  ['panty','door-open','Skříň s panty Blum','CLIP top BLUMOTION a podložky'],
  ['komoda','archive','Komoda MOVENTO','Boční vrtání pro pojezdy 760H'],
  ['podperky','library','Knihovna s podpěrkami','Opakované police a podpěrky Hettich'],
  ['linka','chef-hat','Kuchyňská linka','Dřez, horní a spodní skříňky, hrany a vrtání'],

  ['pro','layers-3','Komoda a knihovna','Kování, hrany, parametrická šikmina a dělení'],
  ['panel','component','Obrábění ze šesti stran','Vrtání do hran, frézování, výřezy a zrcadlení'],
  ['studio','component','Vlastní sestava','Dílce, výřezy a vazby mezi výrobky'],
  ['u','chef-hat','Kuchyň do U','Tři řady s propojenými deskami'],
  ['attic','house','Šatna pod lomenou střechou','Pět sekcí a tři části půdy'],
  ['study','lamp-desk','Pracovna pro dva','Stoly, kontejnery a křesla'],
  ['slant','door-open','Skříň pod šikminou','Dělení a proměnlivá výška'],
  ['plate','pen-tool','Deska s otvorem','Skica, objem a výřez'],
  ['step','box','Úprava STEP','Vložený originál a nové operace']
]

export async function examples(lib,load){
  const dlg=$('examples')
  // Scene replacement precedes the native confirmation of the open file.
  // Wait for that confirmation before allowing a second gallery selection.
  if(dlg.loadingProject)await dlg.loadingProject
  if(dlg.open)return
  const card=(id,art,name,caption)=>'<button data-demo="'+id+'">'+art+'<span><b>'+name+'</b><small>'+caption+'</small></span></button>'
  dlg.innerHTML='<div class="catalogTop">'+ico('layout-grid')+'<h2>Ukázkové projekty</h2><span class="count">'+(rooms.length+plans.length)+'</span><span class="spacer"></span><button class="dismiss" title="Zavřít · Esc">'+ico('x')+'</button></div>'+
    '<div class="demoBody"><p>Vyberte návrh k úpravě. Otevře se jako samostatná kopie.</p><div class="demoRooms">'+
    rooms.map(([id,name,caption])=>card(id,'<img alt="" src="thumbs/demo-'+id+'.jpg">',name,caption)).join('')+
    '</div><div class="demoPack proPack31">'+ico('layers-3')+'<span><b>Výrobní šablony</b><small>Sedm konstrukcí včetně spojů, kování a operací</small></span><button class="soft" data-shop31>'+ico('plus')+'Přidat 7 šablon do knihovny</button></div>'+
    '<div class="demoPlans">'+plans.map(([id,icon,name,caption])=>card(id,ico(icon),name,caption)).join('')+
    '</div><div class="demoPack">'+ico('package-plus')+'<span><b>Nábytek z ukázek</b><small>21 variant z dílny, ložnice a předsíně a 3 kombinace dekorů</small></span><button class="primary">'+ico('plus')+'Přidat do knihovny</button></div></div>'
  icons(dlg)
  dlg.querySelector('.dismiss').onclick=()=>dlg.close()
  for(const button of dlg.querySelectorAll('[data-demo]')){
    button.onclick=()=>{
      dlg.close()
      dlg.loadingProject=load('example',button.dataset.demo).catch(problem)
        .finally(()=>{delete dlg.loadingProject})
    }
  }
  const production=dlg.querySelector('[data-shop31]')
  production.onclick=async()=>{
    production.disabled=true
    try{
      const data=await call('presets','shop31')
      await lib.merge(data)
      lib.change('furn',data.templates[0].category)
      dlg.close()
      toast('Sedm šablon najdete v kategorii Výroba 3.1.')
    }catch(error){dlg.close();problem(error)}
  }
  const add=dlg.querySelector('.primary')
  add.onclick=async()=>{
    add.disabled=true
    try{
      const data=await call('presets')
      await lib.merge(data)
      lib.change('furn',data.templates[0].category)
      dlg.close()
      toast('Nábytek najdete v kategoriích Ukázky · Dílna, Ložnice a Předsíň.')
    }catch(error){dlg.close();problem(error)}
  }
  dlg.showModal()
  dlg.scrollTop=0
}
