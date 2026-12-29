import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {makeTemplate,retitle,instantiateTemplate,placeAssembly,cloneSelection,mergeLibrary,envelope,updateDefaults} from '../app/templates.js'
import {project,History} from '../app/project.js'
import {create,linkedCounter,validate,pieces,bare} from '../app/furniture.js'
import {customProduct} from '../app/builder-model.js'
import {layouts,assembly} from '../app/assembly.js'
import {organize,trail} from '../app/groups.js'
import {rotateSet} from '../app/geometry.js'

const empty={templates:[],materials:{}}
const info={name:'Dílna',category:'Zakázky'}
const roundtrip=t=>mergeLibrary(empty,JSON.parse(JSON.stringify({templates:[t],materials:{}}))).templates[0]
function kitchen(){
  const p=project(5000,3500)
  const a=create('sink',{x:0,y:0,w:800})
  const b=create('drawers',{x:800,y:0,w:600,link:{id:a.id,mode:'after',gap:0}})
  p.objects=[a,b,linkedCounter([a,b])]
  validate(p)
  return p
}

test('library assembly keeps nested groups, links and cutouts through two inserts, resize and undo',()=>{
  const p=kitchen()
  const inner=organize(p,p.objects.slice(0,2).map(o=>o.id))
  p.groupNames={[inner]:'Skříňky'}
  const original=structuredClone(p)
  const t=roundtrip(makeTemplate(p,p.objects,info))
  assert.deepEqual(p,original)
  const h=new History(project(6000,4000),validate)
  for(const x of [1400,4000]){
    const item=instantiateTemplate(t,h.p)
    h.run('Přidat',p=>placeAssembly(p,item,[x,1500],true))
  }
  const [a,b,c,x,y,z]=h.p.objects
  assert.equal(new Set([...p.objects,...t.objects,...h.p.objects].map(o=>o.id)).size,12)
  assert.equal(h.p.groupNames[a.group],info.name)
  assert.equal(h.p.groupNames[trail(a)[1]],'Skříňky')
  assert.notEqual(a.group,x.group)
  assert.notEqual(trail(a)[1],trail(x)[1])
  assert.deepEqual(trail(a),trail(b))
  assert.equal(a.group,c.group)
  assert.equal(a.libraryId,t.id)
  assert.equal(y.link.id,x.id)
  assert.equal(z.holes[0].source,x.id)
  assert.deepEqual(c.support.ids,[a.id,b.id])
  h.run('Změnit rozměr',p=>{p.objects[0].w=950})
  assert.equal(h.p.objects[1].x,h.p.objects[0].x+950)
  assert.equal(h.p.objects[2].w,1550)
  assert.equal(h.p.objects[5].w,1400)
  assert.equal(t.objects[0].w,800)
  h.move();h.move()
  assert.equal(h.p.objects.length,3)
  h.move(true)
  assert.equal(h.p.objects.length,6)
})

test('incomplete selections detach room anchors and external references',()=>{
  const p=kitchen()
  const [,b,c]=p.objects
  b.wall={i:0,offset:0}
  b.followWidth=true
  const {objects:[cabinet,top]}=cloneSelection(p,[b,c])
  assert(!cabinet.wall&&!cabinet.link&&!cabinet.followWidth)
  assert(!top.support&&!top.holes[0].source)
  assert.equal(top.holes.length,1)
  assert.ok(c.support&&b.link)
  const t=makeTemplate(p,[b],info)
  assert(!t.item.wall&&!t.item.group)
  assert.equal(t.item.name,info.name)
  const other=retitle(t,'B','Skříně',true)
  assert.notEqual(other.id,t.id)
  assert.equal(other.item.name,'B')
  assert.equal(t.item.name,info.name)
})

test('all assembly layouts roundtrip on four wall orientations',()=>{
  const cfg={w:4000,d:3000,offset:0,upper:true,lower:860,upperHeight:740,upperGap:580,top:38,mat:'oak_veneer_01',front:'chalk',surface:'stone',closetHeight:2370}
  for(const kind of Object.keys(layouts))for(const side of [0,1,2,3]){
    const p=project(4000,4000)
    p.objects=assembly(p.room,{...cfg,side,kind})
    validate(p)
    const t=roundtrip(makeTemplate(p,p.objects,info))
    const q=project(7000,7000)
    const item=instantiateTemplate(t,q)
    if(item.o)q.objects=[item.o]
    else assert(placeAssembly(q,item,null,false))
    validate(q)
    assert.equal(q.objects.length,p.objects.length)
    for(const k of ['w','d','h'])assert(Math.abs(envelope(q.objects)[k]-envelope(p.objects)[k])<.1,kind+' '+side+' '+k)
    rotateSet(q.objects,90)
    validate(q)
  }
})

test('nested materials, source STEP and builder stay local and survive ID collisions',()=>{
  const p=project()
  const mat={id:'decor',name:'Dekor',kind:'materials',maps:{baseColor:'data:image/png;base64,AAAA'}}
  const step={name:'Díl',ext:'step',data:'data:application/octet-stream;base64,AAAA'}
  p.materials={decor:mat,unrelated:{}}
  p.assets={step,unrelated:{}}
  const builder=customProduct('desk')
  builder.nodes[0].mat='decor'
  builder.parts.custom={mat:'decor',faces:{2:'decor'}}
  const mesh={dimensions:[100,100,100],data:'A'.repeat(48)}
  const solid=bare('cad','CAD',100,100,100,{mesh,spec:{ops:[],stepAsset:'step'}})
  const model=bare('step','STEP',100,100,100,{mesh,asset:'step'})
  p.objects=[builder,solid,model]
  const t=roundtrip(makeTemplate(p,p.objects,info))
  assert.deepEqual(Object.keys(t.assets),['step'])
  assert.deepEqual(Object.keys(t.materials),['decor'])
  const q=project()
  q.materials.decor={...mat,name:'Jiný dekor'}
  q.assets.step={...step,name:'Jiný soubor'}
  placeAssembly(q,instantiateTemplate(t,q),[1600,1300],false)
  validate(q)
  const [b,s,m]=q.objects
  assert.notEqual(b.nodes[0].mat,'decor')
  assert.equal(b.parts.custom.faces[2],b.nodes[0].mat)
  assert.equal(b.parts.custom.mat,b.nodes[0].mat)
  assert.equal(q.materials[b.nodes[0].mat].name,'Dekor')
  assert.equal(q.materials.decor.name,'Jiný dekor')
  assert.notEqual(s.spec.stepAsset,'step')
  assert.equal(s.spec.stepAsset,m.asset)
  assert.deepEqual(q.assets[s.spec.stepAsset],step)
  assert.deepEqual(b.params,builder.params)
  assert.deepEqual(b.nodes.slice(1),builder.nodes.slice(1))
  assert.equal(pieces(b).length,pieces(builder).length)
  b.params[0].value=46
  assert.notEqual(t.objects[0].params[0].value,46)
})

test('imports 1.0 sample library, never duplicates saved IDs',()=>{
  const data=JSON.parse(readFileSync(new URL('../samples/Pokoje/Nábytek a dekory.json',import.meta.url),'utf8'))
  const saved=mergeLibrary(empty,data)
  assert(saved.templates.length>0)
  assert.deepEqual(mergeLibrary(saved,data),saved)
  for(const t of saved.templates)assert(pieces(instantiateTemplate(t,project()).o).length>0)
})

test('parameter and assembly variants are validated, recomputed and independent',()=>{
  const p=kitchen()
  const t=makeTemplate(p,p.objects,info)
  t.thumbnail='old'
  const resized=updateDefaults(t,{...info,values:{0:{w:950}}},true)
  assert.notEqual(resized.id,t.id)
  assert.equal(resized.objects[1].x,950)
  assert.equal(resized.objects[2].w,1550)
  assert.equal(t.objects[2].w,1400)
  assert.equal(resized.thumbnail,undefined)
  assert.equal(updateDefaults(t,{...info,values:{0:{w:800}}}).thumbnail,'old')
  assert.throws(()=>updateDefaults(t,{...info,values:{0:{w:5}}}))
  const product=makeTemplate(p,[customProduct('desk')],info)
  const update=updateDefaults(product,{...info,values:{0:{params:{0:45}}}})
  assert.equal(update.item.params[0].value,45)
  assert.notEqual(product.item.params[0].value,45)
  assert.notDeepEqual(pieces(update.item),pieces(product.item))
})

test('renaming and resizing a template preserve expressions and numeric parameter types',()=>{
  const product=customProduct('sinkUnit')
  const t=makeTemplate(project(),[product],info)
  const params=Object.fromEntries(product.params.map((p,i)=>[i,String(p.value)]))
  const renamed=updateDefaults(t,{...info,name:'Kopie',values:{0:{params}}},true)
  assert.deepEqual(renamed.item.params,product.params)
  const larger=updateDefaults(renamed,{...info,values:{0:{w:1000,params:{...params,0:'125,5'}}}})
  assert.equal(larger.item.params[0].value,125.5)
  assert.equal(larger.item.params[3].value,'W-200')
  assert.equal(pieces(larger.item)[0].holes[0].w,800)
  assert.equal(pieces(t.item)[0].holes[0].w,650)
  assert.throws(()=>updateDefaults(t,{...info,values:{0:{params:{3:''}}}}))
})

test('single export after legacy library import carries top-level textures',()=>{
  const t=makeTemplate(project(),[create('sink',{mat:'decor'})],info)
  const mat={id:'decor',name:'Dekor',kind:'materials',maps:{baseColor:'data:image/png;base64,AAAA'}}
  const data={materials:{decor:mat},templates:[t]}
  const saved=mergeLibrary(empty,data)
  const inserted=instantiateTemplate(roundtrip(saved.templates[0]),project())
  assert.deepEqual(t.materials,{})
  assert.deepEqual(inserted.materials.decor,mat)
})

test('broken exports are rejected before mutating the library',()=>{
  const p=kitchen()
  const t=makeTemplate(p,p.objects,info)
  for(const edit of [
    t=>t.objects[1].id=t.objects[0].id,
    t=>t.objects[0].link={id:t.objects[1].id,mode:'after'},
    t=>t.objects[0].link={id:t.objects[2].id,mode:'after'},
    t=>t.objects[2].support.ids.push('external'),
    t=>t.name=' ',
    t=>t.id='__proto__',
    t=>t.materials.decor={id:'decor',kind:'materials',name:'Dekor',maps:{normal:'http://example.org/normal.jpg'}}
  ]){
    const bad=structuredClone(t)
    edit(bad)
    assert.throws(()=>roundtrip(bad))
  }
  assert.deepEqual(empty,{templates:[],materials:{}})
})
