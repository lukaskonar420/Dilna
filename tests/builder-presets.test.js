import test from 'node:test'
import assert from 'node:assert/strict'
import {project} from '../app/project.js'
import {pieces,validate} from '../app/furniture.js'
import {blueprint} from '../app/drawing.js'
import {customProduct,solveProduct} from '../app/builder-model.js'
import {presets} from '../app/builder-presets.js'
import {previewProduct,checkFit} from '../app/builder-view.js'

const variants={
  shoe:{count:19,params:{patra:4,tyce:4,prumer:21},group:'Tyce',expected:16},
  media:{count:15,params:{okraj:325,police:2,prumer:64},group:'Police',expected:2},
  nightstand:{count:22,params:{zasuvky:3,nika:99},group:'Suplik',expected:18},
  slats:{count:18,params:{pocet:12,sirka:40},group:'Lamely',expected:12},
  wall:{count:17,params:{patra:4,koliky:3},group:'Konzoly',expected:8},
  bench:{count:15,params:{prkna:6,boxy:5,mezera:10},group:'Patky',expected:6},
  steps:{count:13,params:{patra:5},group:'Stupne',expected:5}
}

function adjust(o,values){
  for(const [key,value] of Object.entries(values)){
    const entry=o.params.find(p=>p.id===key)
    assert(entry,key)
    entry.value=value
  }
}

// Test every enclosing box, including rods and machined parts which are
// intentionally excluded from the fast collision hint in the preview.
function inspect(o){
  const doc=project()
  doc.objects=[o]
  validate(doc)
  const list=pieces(o)
  assert.equal(checkFit(o,list),'')
  assert.equal(new Set(list.map(x=>x.key)).size,list.length)
  const axes=[['x','w'],['y','d'],['z','h']]
  for(const [index,b] of list.entries()){
    for(const [axis,dim] of axes){
      assert(b[axis]>=-1e-5&&b[axis]+b[dim]<o[dim]+1e-5,b.key+' outside '+axis)
    }
    for(const a of list.slice(0,index)){
      const intersects=axes.every(([axis,dim])=>a[axis]+a[dim]>b[axis]+1e-5&&b[axis]+b[dim]>a[axis]+1e-5)
      assert(!intersects,a.key+' × '+b.key)
    }
  }
  for(const mode of ['iso','front','plan']){
    const {svg}=previewProduct({o,pieces:list,materials:{},mode,selected:o.nodes[0].id})
    assert.doesNotMatch(svg,/undefined|NaN|Infinity/)
    assert.equal((svg.match(/data-node=/g)||[]).length,list.length)
    if(mode!=='iso')assert.doesNotMatch(blueprint(doc,mode),/undefined|NaN|Infinity/)
  }
  assert.deepEqual(pieces(JSON.parse(JSON.stringify(o))),list)
  return list
}

for(const [kind,v] of Object.entries(variants)){
  test('builder preset '+presets[kind]+' fits in its envelope and responds to resizing',()=>{
    assert(Object.hasOwn(presets,kind))
    const o=customProduct(kind)
    assert.equal(o.pattern,kind)
    assert.equal(inspect(o).length,v.count)
    const original=JSON.stringify(o)
    for(const scale of [.8,1.3,1.05]){
      const edited=JSON.parse(original)
      edited.w=Math.round(o.w*scale)
      edited.d=Math.round(o.d*scale)
      edited.h=Math.round(o.h*scale)
      edited.t=o.t+2
      edited.back=8
      edited.gap=4
      adjust(edited,v.params)
      const list=inspect(edited)
      assert.equal(list.filter(x=>x.nodeId===v.group).length,v.expected)
      assert.notDeepEqual(solveProduct(o).params,solveProduct(edited).params)
    }
    assert.equal(JSON.stringify(customProduct(kind,{id:o.id})),original)
  })
}

test('media cabinet and nightstand cable holes track size and opening hardware',()=>{
  const tv=customProduct('media')
  tv.w=1928
  const rear=pieces(tv).find(x=>x.nodeId==='Zada')
  const cut=rear.holesXZ[0]
  assert.equal(cut.x+cut.w/2,tv.w/2)
  assert.equal(cut.circle,true)
  tv.open=true
  assert.deepEqual(pieces(tv).filter(b=>b.nodeId==='Dvere').map(x=>x.hinge.at(-1)),[95,-95])
  const o=customProduct('nightstand')
  o.w=682
  const surface=pieces(o).find(x=>x.nodeId==='Vrsek')
  assert.equal(surface.holes[0].x+surface.holes[0].w,o.w-45)
  const front=()=>pieces(o).find(b=>b.key==='Suplik_0_front')
  const closed=front().y
  o.open=true
  assert(front().y>closed)
})

test('single lamella, one shoe rail, one stair and omitted hooks stay editable',()=>{
  const o=customProduct('slats')
  adjust(o,{pocet:1,natoceni:24})
  const slat=pieces(o).find(x=>x.nodeId==='Lamely')
  assert.equal(slat.x+slat.w/2,o.w/2)
  assert.equal(slat.hinge[2],24)
  for(const [kind,params] of [['shoe',{patra:1,tyce:1}],['steps',{patra:1}],['wall',{koliky:0}],['media',{police:0}],['bench',{boxy:1,prkna:1}]]){
    const specimen=customProduct(kind)
    adjust(specimen,params)
    inspect(specimen)
  }
})
