import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateRawSync} from 'node:zlib'
import {orderData,reflectPart} from '../app/production30.js'
import {productionGate,unchangedOrder} from '../app/review32.js'
import {coupon32,bad32,profile32} from '../app/reference32.js'
import {catalog} from '../app/catalog.js'
import {changeParameter} from '../app/builder-parameters.js'
import {validate} from '../app/furniture.js'

const materials=catalog(JSON.parse(readFileSync('app/catalog.json')))
function load(title){
  // The committed test designs are ordinary ZIP files with one deflated member.
  const bytes=readFileSync('samples/3.1/'+title+'.dilna')
  const start=30+bytes.readUInt16LE(26)+bytes.readUInt16LE(28)
  assert.equal(bytes.subarray(30,42).toString(),'projekt.json')
  const q=JSON.parse(inflateRawSync(bytes.subarray(start)))
  q.objects[0].mirror=false
  return q
}
const base=load('Korpus na kolíky')
const run=(q,opts={})=>orderData(q.title,q.objects,materials,{profile:profile32,...opts})
const close=(x,y)=>assert(Math.abs(x-y)<1e-6,`${x} ≠ ${y}`)
const count=(rows,code)=>rows.filter(p=>p.code===code).reduce((a,p)=>a+p.count,0)
const bores=p=>p.operations.map(o=>[o.face,o.u,o.v,o.diameter,o.depth])
const surface=(p,o)=>[p.x+(o.face==='x+'?p.w:0),p.y+o.u,p.z+o.v]
function pairs(job,expected){
  const found=new Map()
  for(const p of job.parts)for(const h of p.operations){
    assert.equal(h.kind,'drill')
    assert(h.face==='x+'||h.face==='x-')
    assert.equal(h.diameter,8)
    const [x,y,z]=surface(p,h)
    const key=[x,y,z].map(v=>v.toFixed(5)).join('/')
    if(!found.has(key))found.set(key,[])
    found.get(key).push([h.face,h.depth,h.mate,p.key])
  }
  assert.equal(found.size,expected)
  for(const entries of found.values()){
    const [a,b]=entries
    assert.equal(entries.length,2)
    assert.notEqual(a[0],b[0]);assert.equal(a[2],b[3]);assert.equal(a[3],b[2])
    assert.deepEqual([a[1],b[1]].sort((x,y)=>x-y),[12,20])
  }
  assert.equal(count(job.hardware,'267.83.230'),expected)
  return found
}
test('600 × 400 · šest ručně kótovaných vstupů a dva odrazy',()=>{
  const q=coupon32(base)
  validate(q)
  const p=run(q).parts[0]
  assert.deepEqual(p.core,{w:597,d:397.2,h:18})
  assert.deepEqual(p.rough,{w:605,d:407.2,h:18})
  assert.deepEqual(bores(p),[['z+',37,64,5,11],['z-',511,273,7,9],['x-',109,9,8,22],['x+',214,9,6,16],['y-',141,9,5,21],['y+',384,9,8,25]])
  const s=run(coupon32(base,{mirror:true})).parts[0]
  assert.deepEqual(bores(s),[['z+',563,64,5,11],['z-',89,273,7,9],['x+',109,9,8,22],['x-',214,9,6,16],['y-',459,9,5,21],['y+',216,9,8,25]])
  assert.equal(s.trims['x+'],3);assert.equal(s.trims['x-'],5)
  assert.equal(s.bands.find(b=>b.edge==='x+').thickness,2)
  assert.deepEqual(bores(reflectPart(s,600)),bores(p))
  const trial=productionGate(run(coupon32(base,{pair:true})))
  assert.equal(trial.parts[1].y,69)
  assert.deepEqual(bores(trial.parts[1]),[['x+',40,9,8,10]])
  assert.equal(trial.hardware[0].count,1)
})
test('Korpus 780 · každá z protilehlých os je na souřadnicích z výkresu',()=>{
  for(const mirror of [false,true]){
    const q=structuredClone(base)
    q.objects[0].mirror=mirror
    const a=productionGate(run(q)),found=pairs(a,16)
    assert.equal(a.parts.length,8);assert.equal(a.parts[2].w,744)
    for(const x of [18,762])for(const z of [89,363,637,911])for(const y of [89,911].includes(z)?[68,400]:[62,394])
      assert(found.has([x,y,z].map(v=>v.toFixed(5)).join('/')))
    q.objects[0].joints[0].start=41
    assert(pairs(run(q),16).has((mirror?'762':'18')+'.00000/47.00000/89.00000'))
  }
})
test('Obě křídla · misky, dvojice upevnění, podložky a stranovost',()=>{
  const q=load('Skříň s panty Blum')
  for(const mirror of [false,true]){
    q.objects[0].mirror=mirror
    const d=productionGate(run(q))
    for(const code of ['71B3590','173H7100'])assert.equal(count(d.hardware,code),6)
    for(const [i,p] of d.parts.filter(p=>p.key.startsWith('Dvere_')).entries()){
      assert.equal(p.w,447);assert.equal(p.h,1697)
      const left=(i===0)!==mirror,u=left?23:424,v=left?32.5:414.5
      assert.deepEqual(bores(p),[120,848.5,1577].flatMap(h=>[['y-',u,h,35,13],['y-',v,h-22.5,8,13],['y-',v,h+22.5,8,13]]))
    }
    assert.equal(d.parts.filter(p=>p.key.startsWith('Dvere_')).length,2)
  }
})
test('Vysunutí 125, přejmenování náhledu, kamera a přesun nemění místní výrobu',()=>{
  const q=load('Komoda MOVENTO'),o=q.objects[0],before=run(q)
  const i=o.params.findIndex(p=>p.id==='vysun')
  o.params[i].value=125;o.open=true;o.x+=125;o.angle=33
  assert.deepEqual(run(q).parts,before.parts)
  assert.equal(run(q).revision,before.revision)
  q.objects[0]=changeParameter(o,i,{id:'pozice',label:'Otevření',value:'125'})
  assert.deepEqual(run(q).parts,before.parts)
  assert.equal(Math.max(...before.parts.map(p=>p.y+p.d)),560)
})
for(const [kind,cause] of Object.entries({opposite:/6 mm/,slot:/uložení/,sku:/8 mm/,mat:/19 mm/})){
  test('Zablokováno před odesláním · '+kind,()=>{
    const q=bad32(base,kind)
    const denied=run(q)
    assert.throws(()=>productionGate(denied),cause)
    const o=q.objects[0]
    if(kind==='opposite')o.nodes[0].operations[1].u+=14
    if(kind==='slot')o.nodes[0].operations[0].v+=26
    if(kind==='sku')o.joints[0].diameter=8
    if(kind==='mat')o.t=18
    productionGate(run(q))
    assert.throws(()=>unchangedOrder(denied,run(q)),/změnila/)
  })
}
test('Přídavky, okraj, formát a dosah hrotu mají oddělené meze',()=>{
  const q=coupon32(base),code=run(q).parts[0].code
  const panel=(width,margin=5)=>run(q,{stocks:{[code]:{width,height:420,margin}}})
  productionGate(panel(615));productionGate(panel(615.001))
  assert.throws(()=>productionGate(panel(614.999)),/Přesah/)
  const h=q.objects[0].nodes[0].operations[0]
  h.tip=2;h.web=5
  productionGate(run(q))
  h.web=5.001
  assert.throws(()=>productionGate(run(q)),/hrotu/)
})
test('Opakovatelných 1024 různých zakázek · seed 0x32019',()=>{
  let seed=0x32019
  const next=limit=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed*limit/4294967296)}
  const cases=new Set()
  for(let i=0;i<1024;i++){
    const q=structuredClone(base),o=q.objects[0],n=next(8),band=[0.8,1,1.5,2][next(4)],trim=next(7)
    o.w=600+next(850);o.h=1000+next(960);o.d=365+next(320)
    o.angle=[0,90,-90,180,270,27.5,-39,70][next(8)];o.mirror=!!next(2)
    o.params[0].value=n
    const copies=2+next(3)
    for(const j of o.joints){j.start=40+next(49);j.end=40+next(49);j.count=copies}
    for(const node of o.nodes)if(node.bands)for(const b of node.bands){b.thickness=band;b.trim=trim;b.code='T'+band}
    cases.add([n,o.w,o.h,o.d,o.angle,o.mirror,copies,band,trim].join('/'))
    try{
      const data=productionGate(run(q))
      pairs(data,(n+2)*2*copies)
      assert.equal(data.parts.length,6+n)
      const shelves=data.parts.filter(p=>p.key.startsWith('Police_'))
      assert.equal(shelves.length,n)
      for(const p of shelves){
        close(p.w,o.w-36);close(p.core.d,o.d-36-band);close(p.rough.d,o.d-36-band+trim)
      }
      assert.deepEqual(data.bom.flatMap(p=>p.ids).sort(),data.parts.map(p=>p.id).sort())
      assert.equal(data.cutting.skipped.length,0)
    }catch(error){error.message+=' · pořadí '+i+' stav '+seed;throw error}
  }
  assert.equal(cases.size,1024)
})

test('Změna vůle ponechá pravidlo k opravě a vyřadí šest dotčených styků',async()=>{
  const {suspendSeparated}=await import('../app/joint-edit32.js')
  const {solveProduct}=await import('../app/builder-model.js')
  const {preset32}=await import('../app/cabinet32.js')
  const before=preset32('cabinet'),after=structuredClone(before)
  const n=after.nodes.find(n=>n.id==='Police')
  n.w='W-2*T-G';n.x='T+G/2'
  after.joints=suspendSeparated(before,solveProduct(before),after,'Police')
  const result=orderData('Mezera',[after],materials)
  assert.equal(after.joints.filter(j=>j.pending32==='contact').length,2)
  assert.equal(before.joints.filter(j=>j.pending32).length,0)
  assert.throws(()=>productionGate(result),/zanikl styk/)
  for(const p of result.parts.filter(p=>p.key.startsWith('Police_'))){
    assert.equal(p.w,861)
    assert.equal(p.operations.length,0)
  }
  assert.equal(count(orderData('Původní',[before],materials).hardware,'267.83.230')-count(result.hardware,'267.83.230'),12)
})
