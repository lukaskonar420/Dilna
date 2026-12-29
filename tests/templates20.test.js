import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {templateControls} from '../app/templateForm.js'
import {customProduct,parameter,addNode,solveProduct} from '../app/builder-model.js'
import {changeParameter,scalar} from '../app/builder-parameters.js'
import {create,pieces,linkedCounter,validate} from '../app/furniture.js'
import {makeLink} from '../app/docking.js'
import {presets} from '../app/builder-presets.js'
import {makeTemplate,updateDefaults,replaceConstruction,editableSize,instantiateTemplate,nextTemplateName} from '../app/templates.js'
import {project,copy} from '../app/project.js'

const info={name:'Návrh',category:'Knihovna'}
const entry=(...objects)=>makeTemplate(project(),objects,info)

test('gallery locates constructors by formula labels and pasted size captions',async()=>{
  const hooks=registerHooks({resolve(name,context,next){
    if(name==='three')return {url:new URL('../app/three/build/three.module.js',import.meta.url).href,shortCircuit:true}
    if(name.startsWith('three/addons/'))return {url:new URL('../app/three/examples/jsm/'+name.slice(13),import.meta.url).href,shortCircuit:true}
    return next(name,context)
  }})
  try{
    const {matcher,searchEntries}=await import('../app/gallery.js')
    const item=entry(customProduct('sinkUnit'))
    for(const query of ['850×910×640','850 x 910 x 640 mm','otvorW','sirka vyrezu'])assert(matcher(query)(item),query)
    assert(!matcher('850x940x640')(item))
    const named={...item,name:'Šířka výřezu XL'},exact={...item,name:'Šířka výřezu'}
    const entries=[item,named,exact]
    assert.deepEqual(searchEntries(entries,'sirka vyrezu'),[exact,named,item])
    assert.deepEqual(searchEntries(entries,'  '),[item,named,exact])
  }finally{hooks.deregister()}
})

test('variant markup keeps formula strings and avoids hundreds of hidden fields in large sets',()=>{
  const item=customProduct('sinkUnit')
  const markup=templateControls(item,0,1)
  assert.match(markup,/data-field="values.0.params.3" value="W-200"/)
  assert(!markup.includes('NaN'))
  const collapsed=templateControls(item,41,150)
  assert(collapsed.includes('data-lazy'))
  assert(!collapsed.includes('<input'))
  assert.match(templateControls(item,41,1),/values.41.params.4/)
})

test('a rename-only variant has independent nested parameter and machining records',()=>{
  const t=entry(customProduct('sinkUnit'))
  const variant=updateDefaults(t,{...info,name:'Kopie'},true)
  variant.item.params[3].value=500
  variant.item.nodes[0].cuts[0].x=0
  assert.equal(t.item.params[3].value,'W-200')
  assert.equal(t.item.nodes[0].cuts[0].x,'(w-otvorW)/2+posun')
})

test('variant editor preserves every recipe including calculated values',()=>{
  for(const kind of Object.keys(presets)){
    if(kind==='blank')continue
    const o=customProduct(kind),source=entry(o)
    source.thumbnail='old'
    const params=Object.fromEntries(o.params.map((p,i)=>[i,String(p.value)]))
    const report=[]
    const next=updateDefaults(source,{...info,values:{0:{params}}},true,report)
    assert.notEqual(source.id,next.id)
    assert.equal(next.thumbnail,'old')
    assert.deepEqual(next.item.params,o.params,kind)
    assert.deepEqual(report[0].params,solveProduct(o).params)
    assert.equal(report[0].count,pieces(o).length)
  }
})

test('parameter rename is exact, updating repeated parts, points and machining expressions only',()=>{
  const old=customProduct('blank')
  old.params.push(parameter('max','max',35),parameter('max2','max2','max(40;max)'))
  const n=addNode(old,'board')
  n.id='max'
  n.name=n.mat='max'
  n.cuts=[{x:'max + max2',y:20,w:'max',circle:true,depth:5}]
  const p=addNode(old,'profile')
  p.points[1][0]='max.w-max'
  p.count='max/max'
  const updated=changeParameter(old,0,{id:'prumer',label:'Průměr',value:'35'})
  assert.deepEqual(pieces(updated),pieces(old))
  assert.equal(updated.params[1].value,'max(40;prumer)')
  assert.equal(updated.nodes[0].cuts[0].x,'prumer + max2')
  assert.equal(updated.nodes[1].points[1][0],'max.w-prumer')
  assert.equal(updated.nodes[1].count,'prumer/prumer')
  assert.equal(old.nodes[0].cuts[0].x,'max + max2')
  assert.throws(()=>changeParameter(updated,0,null),/používají/)
})

test('preset rules cannot be bypassed by renaming or deleting essential parameters',()=>{
  const o=customProduct('cabinet')
  const add=changeParameter(o,null,{id:'vule',label:'',value:'0,25'})
  assert.equal(add.params.at(-1).value,.25)
  assert.deepEqual(changeParameter(add,add.params.length-1,null),o)
  for(const id of ['vule','W','n','w','4x','židle'])assert.throws(()=>changeParameter(add,null,{id,label:id,value:10}))
  assert.throws(()=>changeParameter(o,0,{id:'policky',label:'Počet',value:3}))
  assert.equal(scalar(' -.5 '),-.5)
  assert.equal(scalar('1+T'),'1+T')
})

test('direct edit recalculates both the assembly and its template-local materials',()=>{
  const a=customProduct('desk')
  const b=create('base',{link:makeLink(a,'right'),x:a.w,h:a.h,d:a.d})
  b.link.fit.w={key:'w',factor:0.5,add:0}
  const p=project()
  p.objects=[a,b,linkedCounter([a,b])]
  validate(p)
  const t=entry(...p.objects)
  t.thumbnail='old'
  const original=copy(t)
  const changed=copy(t.objects[0])
  changed.w=1700
  changed.nodes[0].mat='moje'
  const decor={id:'moje',name:'Moje dřevo',kind:'materials'}
  const draft=replaceConstruction(t,0,changed,{moje:decor,unused:{}})
  assert.equal(draft.objects[1].w,850)
  assert.equal(draft.objects[2].w,2550)
  assert.equal(draft.thumbnail,undefined)
  assert.deepEqual(draft.materials,{moje:decor})
  assert.deepEqual(t,original)
  const inserted=instantiateTemplate(draft,project())
  assert.equal(inserted.objects[1].link.id,inserted.objects[0].id)
  assert.deepEqual(inserted.materials.moje,decor)
  assert(!editableSize(t.objects[1],'w'))
  assert(!editableSize(t.objects[2],'w'))
  assert.throws(()=>updateDefaults(t,{...info,values:{1:{w:600}}}),/vazbou/)
  assert.throws(()=>replaceConstruction(t,1,changed))
})

test('invalid edits cannot corrupt a source template, including dormant expressions',()=>{
  const source=entry(customProduct('wardrobe'))
  const original=copy(source)
  for(const patch of [{params:{5:'svetlost'}},{params:{5:''}},{params:{17:1}},{w:NaN},{type:1}]){
    assert.throws(()=>updateDefaults(source,{...info,values:{0:patch}},true))
  }
  assert.deepEqual(source,original)
})

test('repeated variants get unique names in their own category',()=>{
  const entries=[{...info,name:'Návrh · varianta'},{...info,name:'Návrh · varianta 2'}]
  assert.equal(nextTemplateName(entries,info.name,info.category),'Návrh · varianta 3')
  assert.equal(nextTemplateName(entries,info.name,'Jiná'),'Návrh · varianta')
  assert.equal(nextTemplateName(entries,info.name,info.category,'kopie'),'Návrh · kopie')
})
