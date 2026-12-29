import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {project} from '../app/project.js'
import {catalog,kitchen,opening} from '../app/catalog.js'
import {create,bare,linkedCounter,validate} from '../app/furniture.js'
import {inspectScene} from '../app/spatial.js'
import {report} from '../app/report.js'
import {auditProject,auditMarkup,auditPanel,showAudit} from '../app/audit20.js'

const cat=catalog(JSON.parse(readFileSync(new URL('../app/catalog.json',import.meta.url),'utf8')))
const doc=(...objects)=>({...project(),objects})
const records=(audit,kind)=>audit.findings.filter(f=>f.category===kind)

test('default kitchen audit reuses the scene, respects bill-of-material counts and preserves project',()=>{
  const p=kitchen(cat)
  validate(p)
  const copy=structuredClone(p)
  const audit=auditProject(p,cat,inspectScene(p))
  const bom=report(p.objects,cat)
  assert.deepEqual(audit,auditProject(p,cat))
  assert.equal(audit.stats.parts+audit.stats.external,bom.count)
  assert.equal(audit.stats.edges,bom.length)
  assert.equal(audit.stats.objects,p.objects.length)
  assert.equal(audit.stats.panels,audit.sheets.reduce((n,s)=>n+s.parts,0))
  assert.equal(audit.stats.templates,new Set(p.objects.map(o=>o.template).filter(Boolean)).size)
  assert(audit.stats.cuts>0)
  assert.deepEqual(audit.findings,[])
  assert.deepEqual(p,copy)
})

test('sheet dimensions and tape correspond to the drawing, with hidden items counted but not targeted',()=>{
  const a=create('slab',{w:600,d:18,h:800,parts:{body:{band:{0:1,1:1,2:2,3:2}}}})
  const b=create('slab',{x:1200,w:600,d:18,h:800,hidden:true})
  const c=create('slab',{x:2200,w:600,d:21,h:800,mat:'custom'})
  const p=doc(a,b,c)
  p.materials.custom={id:'custom',kind:'materials',name:cat[a.mat].name}
  const {sheets,stats,items}=auditProject(p,cat)
  assert.equal(stats.hidden,1)
  assert.equal(stats.materials,2)
  assert.equal(sheets.length,2)
  assert.equal(sheets[0].thickness,18)
  assert.equal(sheets[0].area,.96)
  assert.equal(sheets[0].edges,2800)
  assert.equal(stats.edges,2800)
  assert.deepEqual(sheets[0].ids,[a.id])
  assert.deepEqual(items[1].ids,[])
  assert.equal(sheets[1].thickness,21)
})

test('collision and opening rows focus the correct one or two objects',()=>{
  const a=create('base',{x:400}),b=create('drawers',{x:490}),c=create('table',{z:-10,y:2150})
  const p=doc(a,b,c)
  p.room.openings=[opening(0,true)]
  const result=auditProject(p,cat)
  assert.deepEqual(records(result,'collision')[0].ids,[a.id,b.id])
  assert(records(result,'placement').some(f=>f.title.includes('pod podlahu')&&f.ids[0]===c.id))
  assert(records(result,'placement').some(f=>f.title.includes('dveří')&&f.ids[0]===a.id))
  const html=auditMarkup(result)
  assert.match(html,/Kolize výrobků/)
  assert.match(html,/data-jump="0"/)
  assert.match(html,/Místnost a poloha/)
})

test('counter support mismatch yields one targeted finding, incomplete external links are separated',()=>{
  const a=create('base'),b=create('base',{x:600}),top=linkedCounter([a,b])
  b.y+=50
  const p=doc(a,b,top)
  validate(p)
  const result=auditProject(p,cat)
  assert.equal(result.stats.bound,1)
  assert.equal(records(result,'bindings').length,1)
  assert.equal(records(result,'placement').length,0)
  assert.deepEqual(records(result,'bindings')[0].ids,[top.id,a.id,b.id])
  const missing=create('base',{link:{id:'gone',mode:'after'}})
  assert.equal(records(auditProject(doc(missing),cat),'bindings').length,1)
})

test('STEP scale and source checks match the editor restrictions',()=>{
  const mesh={dimensions:[100,200,300],data:'A'.repeat(48)}
  const step=bare('step','Díl ze STEP',101,300,200,{asset:'step',mesh})
  const p=doc(step)
  let result=auditProject(p,cat)
  assert.equal(result.stats.parts,0)
  assert.equal(result.stats.external,1)
  assert.equal(result.stats.cad,1)
  assert.equal(records(result,'cad').length,2)
  assert.match(result.findings[0].action,/100 × 200 × 300 mm/)
  step.w=100
  p.assets.step={data:'source'}
  assert.deepEqual(auditProject(p,cat).findings,[])
  step.type='cad'
  step.spec={mode:'step',stepAsset:'another',ops:[]}
  assert.equal(records(auditProject(p,cat),'cad').length,1)
})

test('missing effective materials, omitted tape on machined profiles and dimensions are actionable',()=>{
  const bad=create('base',{w:-60})
  const top=create('counter',{mat:'lost',parts:{body:{band:{0:2},faces:{1:'other'}}},
    holes:[{kind:'hole',x:200,y:200,w:100,d:200}]})
  const result=auditProject(doc(bad,top),cat)
  assert.equal(records(result,'dimensions').length,1)
  assert.equal(records(result,'finishes').length,2)
  const mats=records(result,'finishes')[0]
  assert(mats.title.includes('lost')&&mats.title.includes('other'))
  assert.equal(result.stats.edges,0)
  assert.equal(result.stats.cuts,1)
  assert.equal(result.stats.parts,1)
})

test('project labels are escaped, search ignores accents, and pagination retains original indices',()=>{
  const p=doc(...Array.from({length:85},(_,i)=>create('shelf',{name:i===65?'Skříň <img src=x>':'Police'})))
  const result=auditProject(p,cat,[])
  const first=auditPanel(result,'items')
  assert.equal((first.match(/data-jump=/g)||[]).length,40)
  assert.match(first,/data-page="40"/)
  const second=auditPanel(result,'items','',40)
  assert.match(second,/data-jump="65"/)
  const selected=auditPanel(result,'items','skrin')
  assert.match(selected,/data-jump="65"/)
  assert.doesNotMatch(selected,/<img|Police/)
  assert.match(selected,/&lt;img/)
  assert.match(auditMarkup(auditProject(project(),cat)),/Vložte do projektu/)
})

test('derived drawing depth and rotated band orientation are checked against actual stock',()=>{
  const top=create('counter',{h:24,holes:[{x:100,y:100,w:80,d:40,depth:25}]})
  const door=create('slab',{x:2200,d:18,parts:{body:{band:{5:1}}}})
  const p=doc(top,door)
  let audit=auditProject(p,cat)
  assert.equal(records(audit,'dimensions').length,1)
  assert.equal(records(audit,'finishes').length,1)
  top.holes[0].depth=24
  door.parts.body.band={0:1}
  audit=auditProject(p,cat)
  assert.equal(audit.findings.length,0)
})

test('dialog dispatches original visible targets after filtering and releases handlers on close',async()=>{
  const original=globalThis.document
  const p=doc(create('base'),create('wall',{name:'Polička',x:2000}))
  const input={value:''},results={querySelectorAll:()=>[]}
  const root={querySelector:key=>key==='input'?input:key==='.auditResults'?results:{},querySelectorAll:()=>[]}
  const dialog={
    querySelector:key=>key==='.audit20'?root:{},querySelectorAll:()=>[],
    addEventListener(name,fn){this[name+'Handler']=fn},
    removeEventListener(name){delete this[name+'Handler']},
    showModal(){this.open=true},
    close(){this.open=false;this.closeHandler?.()}
  }
  globalThis.document={getElementById:()=>dialog}
  const click=dataset=>root.onclick({target:{closest:()=>({dataset,hasAttribute:k=>k==='data-bom'&&'bom' in dataset})}})
  try{
    const first=showAudit(p,cat)
    click({tab:'items'})
    input.value='policka'
    input.oninput()
    assert.match(results.innerHTML,/data-jump="1"/)
    click({jump:'1'})
    assert.deepEqual(await first,{action:'focus',ids:[p.objects[1].id]})
    assert.equal(root.onclick,null)
    const second=showAudit(p,cat)
    click({bom:''})
    assert.deepEqual(await second,{action:'report'})
    const third=showAudit(p,cat)
    dialog.close()
    assert.equal(await third,null)
  }finally{
    if(original===undefined)delete globalThis.document
    else globalThis.document=original
  }
})
