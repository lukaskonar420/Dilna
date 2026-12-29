import {renderCards,filterEntries,facets,matcher} from './gallery.js'
import {uid,check} from './project.js'
import {templates,create,bare} from './furniture.js'
import {equipment,sketch} from './catalog.js'
import {model} from './meshes.js'
import {esc} from './drawing.js'
import {$,tab,options,form,text,num,row,toast,select,note} from './ui.js'
import {stableHTML} from './dom.js'
import {call} from './native.js'
import {makeTemplate,instantiateTemplate,placeAssembly,mergeLibrary,custom,retitle,members,nextTemplateName} from './templates.js'
import {editDefaults} from './templateForm.js'
import {thumbnail} from './templatePreview.js'
import {bindCardDrag} from './panelDrag.js'

const categoryInput=(category,entries)=>{
  const choices=new Set([...entries.map(t=>t.category),'Moje šablony','Moje sestavy'])
  return '<label class="field"><span>Kategorie</span><input data-field="category" value="'+esc(category)+'" list="tplCategories" autocomplete="off"></label>'+
    '<datalist id="tplCategories">'+[...choices].map(name=>'<option value="'+esc(name)+'"></option>').join('')+'</datalist>'
}

export class Library{
  constructor(initial,cat,ui){
    this.data={templates:[],materials:{},...initial}
    this.tab='furn'
    this.category='Kuchyně'
    this.cat=cat;this.ui=ui
    $('search').oninput=()=>{$('cards').scrollTop=0;this.draw()}
    $('category').onchange=e=>this.change(this.tab,e.target.value)
    bindCardDrag($('cards'),ui.drop)
  }
  get materials(){
    const project=this.ui.project().materials,library=this.data.materials
    // History and store replace each changed material dictionary.
    if(!this.cache||this.cache.project!==project||this.cache.library!==library)
      this.cache={project,library,items:{...this.cat,...library,...project}}
    return this.cache.items
  }
  entries(tab){
    return tab==='furn'?[...templates,...this.data.templates]:Object.values(this.materials).filter(o=>o.kind===(tab==='mat'?'materials':'models'))
  }
  change(tab,category){
    this.tab=tab
    this.category=category??(tab==='furn'?'Kuchyně':'Vše')
    $('search').value=''
    $('cards').scrollTop=0
    this.draw()
  }
  draw(){
    const t=this.tab,filter=$('search').value.trim(),data=this.entries(t)
    stableHTML($('libraryTabs'),tab('lib:furn','','Nábytek',t==='furn')+tab('lib:mat','','Materiály',t==='mat')+tab('lib:models','','Modely',t==='models'))
    const favorites=new Set(this.data.favorites)
    const cats=facets(data,favorites)
    if(!cats.has(this.category))this.category='Vše'
    const choices=Object.fromEntries([...cats].map(([key,{name,count}])=>[key,name+'  ·  '+count]))
    stableHTML($('category'),'<select aria-label="Kategorie">'+options(choices,this.category)+'</select>')
    this.list=filter?data.filter(matcher(filter)):filterEntries(data,this.category,favorites)
    renderCards($('cards'),this.list,t,true,favorites,this.cat,'<div style="grid-column:1/-1">'+note('Žádná položka neodpovídá filtru.')+'</div>')
  }
  async store(next=this.data){
    const previous=this.data
    this.data=next
    try{await call('library',next)}
    catch(e){if(this.data===next)this.data=previous;throw e}
    this.draw()
  }
  instantiate(t){
    check(t,'Vyberte položku v knihovně.')
    if(t.kind==='materials')return {material:t}
    if(t.kind==='models')return {o:equipment(t)}
    return instantiateTemplate(t,this.ui.project(),this.cat)
  }
  item(index){return this.instantiate(this.list[index])}
  placeAssembly(doc,item,where,snapOn){
    if(!placeAssembly(doc,item,where,snapOn))toast('Pro celou sestavu nebylo nalezeno volné místo. Upravte polohu.',true)
  }
  async saveEntry(entry,newPreview=true){
    if(newPreview){
      try{entry.thumbnail=await thumbnail(entry,this.cat)}
      catch{delete entry.thumbnail}
    }
    const items=[...this.data.templates]
    const i=items.findIndex(v=>v.id===entry.id)
    if(i===-1)items.push(entry)
    else items[i]=entry
    await this.store({...this.data,templates:items})
    this.change('furn',entry.category)
    if(newPreview&&!entry.thumbnail)toast('Šablona byla uložena. Náhled se nepodařilo vytvořit.',true)
    else toast('Uloženo do kategorie '+entry.category)
    return entry
  }
  async template(input,p){
    const list=Array.isArray(input)?input:input?[input]:[]
    check(list.length,'Vyberte nábytek nebo sestavu.')
    const multi=list.length>1
    // Saving one member of a template must not offer to replace the entire set.
    const base=this.data.templates.find(t=>t.id===list[0].libraryId&&list.length===members(t).length&&list.every(o=>o.libraryId===t.id))
    const group=list[0].group
    const groupName=group&&list.every(o=>o.group===group)&&p.groupNames?.[group]
    const name=multi?base?.name||groupName||'Vlastní sestava':list[0].name
    const category=base?.category||(multi?'Moje sestavy':'Moje šablony')
    const mode=base?select('mode','Uložení','new',{new:'Nová varianta',replace:'Aktualizovat původní'}):''
    const proposed=base&&name===base.name?nextTemplateName(this.data.templates,name,category):name
    const pending=form(multi?'Uložit sestavu jako šablonu':'Uložit šablonu',
      text('name','Název',proposed)+categoryInput(category,this.data.templates)+mode+
      note(multi?'Objekty ve výběru · '+list.length+'. Zůstanou propojené mezi sebou. Vazby mimo výběr se odpojí.':'Uloží se konstrukce, parametry, materiály i připojená data.'),'Uložit')
    if(base){
      const input=$('dialog').querySelector('[data-field=name]')
      $('dialog').querySelector('[data-field=mode]').onchange=e=>{
        if(input.value===proposed||input.value===name)input.value=e.target.value==='new'?proposed:name
      }
    }
    const fields=await pending
    if(!fields)return
    if(base&&fields.mode==='replace'){
      if(!await form('Aktualizovat šablonu',note('Nahradit obsah šablony „'+base.name+'“ aktuálním výběrem? Dosavadní projekty zůstanou stejné.'),'Nahradit'))return
      fields.id=base.id
    }
    return this.saveEntry(makeTemplate(p,list,fields,this.data.materials))
  }
  async edit(entry,variant){
    const source=custom(entry)?entry:makeTemplate(this.ui.project(),[create(entry.id)],{name:entry.name,category:'Moje šablony'})
    const name=variant?nextTemplateName(this.data.templates,source.name,source.category):source.name
    const result=await editDefaults(source,variant,categoryInput(source.category,this.data.templates),{
      name,library:this,materials:this.materials,resources:{...this.data.materials,...this.ui.project().materials}
    })
    if(result)return this.saveEntry(result,!result.thumbnail)
  }
  duplicate(entry){
    const name=nextTemplateName(this.data.templates,entry.name,entry.category,'kopie')
    const result=retitle(entry,name,entry.category,true)
    return this.saveEntry(result,!result.thumbnail)
  }
  async exportEntry(entry){
    const path=await call('export',{title:entry.name,data:{templates:[entry],materials:{}},ext:'json'})
    if(path)toast('Šablona uložena · '+path)
  }
  async remove(entry=null){
    check(this.data.templates.length,'V knihovně nejsou vlastní šablony.')
    const body=entry?note('Odebrat „'+entry.name+'“ z kategorie '+entry.category+'?'):
      select('id','Šablona','',Object.fromEntries(this.data.templates.map(t=>[t.id,t.category+' · '+t.name])))
    const fields=await form('Odebrat šablonu',body+note('Vložené objekty v projektech zůstanou zachované.'),'Odebrat')
    if(!fields)return false
    const id=entry?.id||fields.id
    await this.store({...this.data,templates:this.data.templates.filter(t=>t.id!==id),favorites:(this.data.favorites||[]).filter(v=>v!==id)})
    return true
  }
  async custom(){
    const src=await call('import','texture')
    if(!src)return
    const cfg=await form('Nový PBR materiál',text('name','Název',src.name)+text('family','Kategorie','Moje materiály')+
      row(num('width','Šířka vzoru',1000),num('height','Výška vzoru',1000))+
      row(num('rough','Drsnost',.65,''),num('metal','Kovovost',0,''))+
      row(num('opacity','Krytí',1,''),num('ior','Index lomu',1.5,''))+
      select('add','Další mapy','none',{none:'Bez dalších map',arm:'Normal GL a ARM',separate:'Normála, drsnost, kov, AO'})+note('U každé doplňkové mapy lze dialog zavřít a pokračovat bez ní.'),'Vytvořit')
    if(!cfg)return
    const {width,height,add,...rest}=cfg
    check(width>0&&height>0&&cfg.ior>=1&&[cfg.rough,cfg.metal,cfg.opacity].every(x=>x>=0&&x<=1),'Zkontrolujte rozsahy 0–1, IOR a rozměry.')
    const item={id:uid(),...rest,kind:'materials',maps:{baseColor:src.data},dimensions_mm:[width,height]}
    for(const k of add==='none'?[]:add==='arm'?['normalGL','arm']:['normalGL','roughness','metal','ao']){
      if(!await form('Mapa '+k,note('Zvolte příslušnou mapu PNG nebo JPEG.'),'Vybrat'))continue
      const image=await call('import','texture')
      if(image)item.maps[k]=image.data
    }
    await this.store({...this.data,materials:{...this.data.materials,[item.id]:item}})
    this.change('mat',item.family)
  }
  async import(){
    const src=await call('import','model')
    if(!src)return
    if(src.profiles){
      let index=0
      if(src.profiles.length>1){
        const answer=await form('Obrysy DXF',select('idx','Vrstva a profil',0,Object.fromEntries(src.profiles.map((v,i)=>[i,(i+1)+' · '+v.layer+' · '+v.kind+' · '+v.points.length+' bodů']))),'Otevřít skicu')
        if(!answer)return
        index=Number(answer.idx)
      }
      return {sketch:{...sketch(),shape:'poly',points:src.profiles[index].points}}
    }
    const asset=uid()
    let o
    if(src.mesh){
      const [w,d,h]=src.mesh.dimensions
      o=bare('step',src.name,w,h,d,{mesh:src.mesh,asset})
      delete src.mesh
    }else{
      const {size}=await model(asset,src,this.cat)
      const scale=['glb','gltf'].includes(src.ext)?1000:1
      o=bare('model',src.name,size.x*scale,size.y*scale,size.z*scale,{asset})
    }
    return {o,assets:{[asset]:src}}
  }
  async merge(initial=null){
    const data=initial??await call('import','json')
    if(!data)return
    const next=mergeLibrary(this.data,data,this.cat)
    const added=next.templates.length-this.data.templates.length
    const mats=Object.keys(next.materials).length-Object.keys(this.data.materials).length
    const recipes=(next.workshop31?.length||0)-(this.data.workshop31?.length||0)
    await this.store(next)
    this.change('furn',added?next.templates.at(-1).category:'Vše')
    if(!initial)toast('Přidáno šablon · '+added+'   Materiálů · '+mats+'   Výrobních předloh · '+recipes+'. Stejné identifikátory se nepřepisují.')
  }
}
