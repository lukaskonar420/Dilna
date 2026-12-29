// Standalone CPU benchmark. Optional argument points to an earlier
// builder3d-shape.js in its own checkout with its relative imports intact.
import {pathToFileURL} from 'node:url'
import {registerHooks} from 'node:module'
import {ViewCamera} from '../app/builder3d-model.js'
import {customProduct,solveProduct} from '../app/builder-model.js'
import {pieces} from '../app/furniture.js'
import {builderFeatures} from '../app/features31.js'
import {newJoint,jointPreview} from '../app/joints31.js'
import {machineGeometry} from '../app/builder3d-shape.js'

registerHooks({resolve(name,context,next){
  if(name==='three')return {url:new URL('../app/three/build/three.module.js',import.meta.url).href,shortCircuit:true}
  if(name.startsWith('three/addons/'))return {url:new URL('../app/three/examples/jsm/'+name.slice(13),import.meta.url).href,shortCircuit:true}
  return next(name,context)
}})
const T=await import('three')
const {WorkScene}=await import('../app/builder3d-scene.js')
const previous=process.argv[2]&&await import(pathToFileURL(process.argv[2]))
function sample(fn,iterations=40){
  for(let i=0;i<5;i++)fn()
  const times=[]
  for(let i=0;i<iterations;i++){
    const start=performance.now()
    fn()
    times.push(performance.now()-start)
  }
  times.sort((a,b)=>a-b)
  return {iterations,medianMs:+times[iterations/2].toFixed(3),p95Ms:+times[Math.ceil(iterations*.95)-1].toFixed(3)}
}
function assembly(type,count,police=3){
  const joints=['Levy','Pravy'].map(a=>newJoint(type,a,'Police',{count}))
  const o=customProduct('shelves',{d:800,w:900,h:police>10?5500:1900,joints})
  o.params.find(p=>p.id==='police').value=police
  const solution=solveProduct(o)
  const list=pieces(o,{solution})
  const features=builderFeatures(o,list,solution)
  return {o,list,features}
}
const report={node:process.version,platform:process.platform}
for(const count of [2,4,8,16]){
  const {list,features}=assembly('cam',count)
  const b=list.find(b=>b.key==='Police_0')
  const {operations}=features[b.key]
  function run(geometry){
    let fallback
    const timings=sample(()=>{
      const g=geometry(b,operations)
      fallback=g.fallback
      for(const field of ['targets','geometry','outlines','edges'])g[field]?.dispose()
    })
    return {...timings,fallback}
  }
  report['cam'+operations.length]={operations:operations.length,previous:previous&&run(previous.machineGeometry),current:run(machineGeometry)}
}
const {o,list,features}=assembly('dowel',10,100)
report.repeated={
  parts:list.length,holes:Object.values(features).reduce((sum,f)=>sum+f.operations.length,0),
  solveAndRegenerate:sample(()=>{
    const solution=solveProduct(o)
    builderFeatures(o,pieces(o,{solution}),solution)
  }),
  editPreview:sample(()=>jointPreview(o,o.joints[0],features))
}
const s=Object.assign(Object.create(WorkScene.prototype),{
  rig:new ViewCamera(),scene:new T.Scene(),grid:new T.Group(),renderer:{},
  records:new Map(),ray:new T.Raycaster(),bounds:new T.Box3(),visible:[],mode:'solid',explode:0,fitted:true
})
s.rig.resize(1000,800)
const started=performance.now()
s.update({o,list,features})
report.initialMeshAndIndexMs=+(performance.now()-started).toFixed(2)
const probes=s.raycast.map(m=>m.probe)
for(const dir of ['iso','top','left']){
  s.rig.view(dir);s.fit()
  function run(enabled){
    for(let i=0;i<probes.length;i++)s.raycast[i].probe=enabled?probes[i]:null
    let k=-5,hits=0
    const times=sample(()=>{
      const found=s.hits(470+k%60,100+(k*37)%600)
      if(k++>=0)hits+=found.length
    },100)
    return {...times,hits}
  }
  const linear=run(false),indexed=run(true)
  if(linear.hits!==indexed.hits)throw Error('Neshoda počtu zásahů.')
  report[dir]={linear,indexed}
}
console.log(JSON.stringify(report,null,2))
