import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {isDeepStrictEqual as same} from 'node:util'
import {validate,pieces} from '../app/furniture.js'
import {History} from '../app/project.js'
import {warnings} from '../app/geometry.js'
import {inspectScene} from '../app/spatial.js'
import {blueprint} from '../app/drawing.js'
import {sheets} from '../app/partsheet.js'

const root=new URL('../',import.meta.url)
const old=new URL('dist/Dilna-1.0/',root)
const helper=new URL('tests/compat15.py',root)
const full=process.env.DILNA_COMPAT_FULL==='1'
const output=new URL('checks/compat15.json',root)
const digest=data=>createHash('sha256').update(data).digest('hex')

function storage(mode,docs){
  const venv=new URL('.venv/Scripts/python.exe',root)
  const python=process.env.DILNA_COMPAT_PYTHON||(existsSync(venv)?fileURLToPath(venv):process.platform==='win32'?'python':'python3')
  return JSON.parse(execFileSync(python,['-X','utf8',fileURLToPath(helper),mode],{
    cwd:root,encoding:'utf8',maxBuffer:128*1024*1024,input:docs?JSON.stringify(docs):undefined
  }))
}

function counts(p){
  const sum=f=>p.objects.reduce((acc,o)=>acc+f(o),0)
  return {
    objects:p.objects.length,
    models:sum(o=>Number(o.type==='model')),
    cad:sum(o=>Number(o.type==='cad')),
    links:sum(o=>Number(!!o.link)),
    linkedCounters:sum(o=>Number(!!o.support)),
    supportReferences:sum(o=>o.support?.ids.length||0),
    cutouts:sum(o=>o.holes?.length||0),
    trackedCutouts:sum(o=>o.holes?.filter(h=>h.source).length||0),
    groups:new Set(p.objects.flatMap(o=>o.group?[o.group,...(o.inner||[])]:[])).size,
    roofFits:sum(o=>Number(!!o.fitRoof))
  }
}

function refs(p,catalog){
  const byId=new Map(p.objects.map(o=>[o.id,o]))
  for(const o of p.objects){
    if(o.link)assert(byId.has(o.link.id),'Missing link target')
    if(o.support)for(const id of o.support.ids)assert(byId.has(id),'Missing counter base')
    for(const hole of o.holes||[])if(hole.source)assert(o.support?.ids.includes(hole.source),'Missing cutout source')
    if(o.asset)assert(p.assets[o.asset]||catalog[o.asset]?.kind==='models','Missing model '+o.asset)
    if(o.spec?.stepAsset)assert(p.assets[o.spec.stepAsset]?.data,'Missing STEP source')
  }
}

// Compare an actual change and its full dependency chain, not just stored coordinates.
function edits(p,legacy){
  const ids=new Set(p.objects.flatMap(o=>o.support?[o.support.ids[0]]:o.fitRoof?[o.id]:[]))
  for(const id of ids){
    const edit=doc=>{
      const o=doc.objects.find(v=>v.id===id)
      if(o.fitRoof)o.x+=10
      else o.w+=10
    }
    const before=structuredClone(p)
    edit(before)
    legacy.validate(before)
    const h=new History(structuredClone(p),validate)
    h.run('Zkouška kompatibility',edit)
    assert(same(before,h.p),'Dependency propagation changed')
    assert(same(before.objects.map(o=>legacy.pieces(o)),h.p.objects.map(o=>pieces(o))),'Edited part definitions changed')
    for(const top of h.p.objects.filter(o=>o.support?.ids.includes(id))){
      const oldTop=p.objects.find(o=>o.id===top.id)
      assert(Math.abs(top.w-oldTop.w-10)<1e-6,'Counter width did not follow support')
    }
    const roof=h.p.objects.find(o=>o.id===id&&o.fitRoof)
    if(roof)assert(!same(roof.rise,p.objects.find(o=>o.id===id).rise),'Roof fit did not change')
    h.move()
    assert(same(h.p,p),'Undo failed to restore the original 1.0 project')
    h.move(true)
    assert(same(h.p,before),'Redo diverged from 1.0')
  }
  return ids.size
}

function compare(p,prior,engine,catalog){
  validate(p)
  assert(same(p,prior),'Loading changed object, room, material, asset or camera data')
  refs(p,catalog)
  assert(same(warnings(p),engine.warnings(prior)),'Room warnings changed')
  assert(same(inspectScene(p),engine.inspectScene(prior)),'Collision report changed')
  const stats={...counts(p),parts:0,drawings:0,partSheets:0}
  const hash=createHash('sha256')
  const inspect=svg=>{
    assert(svg.includes('<svg')&&svg.length>300&&!/NaN|undefined|Infinity/.test(svg),'Invalid SVG output')
    hash.update(svg)
  }
  for(const [index,o] of p.objects.entries()){
    const parts=pieces(o)
    assert(same(parts,engine.pieces(prior.objects[index])),'Part definitions changed for '+o.name)
    stats.parts+=parts.length
    for(const part of parts)for(const page of sheets(o,part,catalog)){
      inspect(page)
      stats.partSheets++
    }
  }
  for(const mode of ['plan','front']){
    const svg=blueprint(p,mode,[],{print:true})
    inspect(svg)
    assert(svg===engine.blueprint(prior,mode,[],{print:true}),'1.0 '+mode+' SVG changed')
    stats.drawings++
  }
  return {stats,svgSha256:hash.digest('hex')}
}

async function audit(report){
  assert(existsSync(new URL('samples/',old)),'Missing original 1.0 sample directory')
  const modules=await Promise.all(['furniture','geometry','spatial','drawing'].map(k=>import(new URL('app/'+k+'.js',old))))
  const engine=Object.assign({},...modules)
  const catalog=Object.fromEntries(JSON.parse(readFileSync(new URL('app/catalog.json',root),'utf8')).map(o=>[o.id,o]))
  const originals=storage('--load')
  assert(originals.length>=11,'Incomplete 1.0 reference set')
  const normalized=originals.map(({doc})=>{
    const current=structuredClone(doc)
    validate(current)
    return current
  })
  const saved=storage('--roundtrip',normalized)
  assert.equal(saved.length,originals.length)
  for(const [i,{doc,name,sha256}] of originals.entries()){
    try{
      const prior=structuredClone(doc)
      engine.validate(prior)
      assert(same(doc,prior),'1.0 sample was not already resolved')
      const first=compare(normalized[i],prior,engine,catalog)
      const second=compare(saved[i].doc,prior,engine,catalog)
      assert(same(first,second),'Drawing output changed after save and reopen')
      const dependencyEdits=edits(saved[i].doc,engine)
      const cad=saved[i].cad
      if(full)assert.equal(cad.length,first.stats.cad)
      const stats={...first.stats,dependencyEdits,cadRebuilt:cad.length}
      for(const [key,n] of Object.entries(stats))report.totals[key]=(report.totals[key]||0)+n
      report.projects.push({name,sha256,...stats,svgSha256:first.svgSha256,cadChecks:cad})
      assert.equal(digest(readFileSync(new URL('samples/'+name,old))),sha256,'Original archive changed')
    }catch(error){throw new Error(name+' · '+error.message,{cause:error})}
  }
  report.totals.projects=report.projects.length
  assert(report.totals.links&&report.totals.linkedCounters&&report.totals.trackedCutouts&&report.totals.roofFits)
  report.ok=true
}

const missing=!existsSync(old)||!existsSync(helper)
test('actual 1.0 projects survive 1.5 file storage, construction, drawings, dependencies and history',{
  skip:!full&&missing?'Requires dist/Dilna-1.0 and tests/compat15.py':false
},async()=>{
  const report={ok:false,source:'dist/Dilna-1.0/samples',target:'app',node:process.version,
    compared:['storage 1.0 and 1.5','normalized projects','generated parts','warnings and collisions','plan and front SVG','resize, roof fitting, undo and redo'],
    limitations:['Only the original sample projects are covered.','Per-part sheets are checked for valid SVG and identical output after 1.5 save/reopen, without a 1.0 layout comparison.','No interactive viewport, offline render, or installed executable is exercised here.'],
    totals:{},projects:[]}
  try{
    await audit(report)
    console.log(report.totals)
  }catch(error){
    report.error=error.message
    throw error
  }finally{
    if(full){
      mkdirSync(new URL('checks/',root),{recursive:true})
      writeFileSync(output,JSON.stringify(report,null,2)+'\n','utf8')
    }
  }
})
