import {components31} from './components31.js'

const hardware=components31.filter(c=>c.kind==='hardware')
const byCode=new Map(hardware.map(c=>[c.code,c]))
const close=(a,b)=>Math.abs(a-b)<1e-6
const round=n=>Number(n?.toFixed?.(6)??0)
const fmt=n=>String(round(n)).replace('.',',')
const size={x:'w',y:'d',z:'h'}
const held=(p,i)=>p.operations.filter(op=>op.kind==='drill'&&op.fitting===i&&!op.jointId)
const thickness=p=>p.final?.[size[p.thicknessAxis]]
// Only a rigid placement, repetition in another product and mirroring may
// preserve a recorded measurement. Freeze the bore pattern, not the board ID.
export function measuredPattern32(p,index=0){
  const h=p.hardware[index],ops=held(p,index)
  // Canonicalize only the actual X mirror, not arbitrary reflections of
  // individual holes. Relative signs matter on a non-symmetric template.
  const signature=mirror=>JSON.stringify(ops.map(op=>[
    mirror&&op.face[0]==='x'?(op.face==='x+'?'x-':'x+'):op.face,
    round(op.diameter),round(op.depth),!!op.through,round(op.tip),round(op.web),op.stepGroup||'',
    round((op.u-ops[0].u)*(mirror&&op.face[0]!=='x'?-1:1)),round(op.v-ops[0].v)
  ]))
  const geometry=[signature(false),signature(true)].sort()[0]
  return JSON.stringify([h.type,h.manufacturer||'',h.name,h.code||'',h.unit||'ks',h.count,round(thickness(p)),geometry])
}
export function measured32(draft,p){
  const reference=draft.reference32?.trim(),revision=draft.revision32?.trim()
  if(!reference||!revision)throw Error('Zadejte podklad měření a jeho revizi, např. číslo přípravku a datum.')
  if(!held(p,0).length)throw Error('Není co ověřit. Bez vrtání jde pouze o položku nákupu.')
  return {basis:'measured',reference,revision,unit:'mm',pattern:measuredPattern32(p)}
}
export function reference32(c){
  if(!c||c.kind!=='hardware')return
  const revision=c.source?.match(/%24v(\d+)\.pdf/i)?.[1]
  return {basis:c.joint||c.holes?.length?'catalogue':'purchase',reference:c.source||'',drawing:c.drawing||'',
    revision:revision?'v'+revision:'',unit:'mm',note:c.note}
}
export function inspectFittings32(p,issue){
  for(const [i,h] of p.hardware.entries()){
    const c=byCode.get(h.code)
    // Paired recipes already passed the geometry-specific validator in joints31.
    if(h.jointId)continue
    const warn=(message,blocking=true)=>issue((h.code?h.code+' · ':'')+h.name+' · '+message,'hardware',blocking)
    const holes=held(p,i)
    if(h.verification32){
      const v=h.verification32
      if(v.basis!=='measured'||v.unit!=='mm'||!v.reference||!v.revision||v.pattern!==measuredPattern32(p,i))
        warn('Vlastní měření nesouhlasí s aktuální šablonou. Znovu ověřte rozměry a tloušťku.')
    }
    if(!c)continue
    if(h.type!==c.type||h.manufacturer&&h.manufacturer!==c.brand)warn('Kód patří jiné variantě. Použijte katalog nebo změňte kód.')
    if(!holes.length)continue
    if(!c.holes.length){
      if(!h.verification32)warn('Katalog je pouze pro nákup. Před vrtáním ověřte vlastní změřenou šablonu.')
      continue
    }
    const t=thickness(p)
    if((t<c.minThickness||t>c.maxThickness)&&['hinge','cam'].includes(c.type))
      warn('Tloušťka '+fmt(t)+' mm neodpovídá montážnímu předpisu.')
    const row=c.holes[0]
    const diameter=c.type==='handle'?null:row.diameter
    if(diameter&&holes.some(op=>!close(op.diameter,diameter)))
      warn('Podle předpisu je vrtání Ø'+fmt(diameter)+' mm. Změňte obrábění nebo použijte vlastní variantu bez původního kódu.')
    if(holes.some(op=>!!op.through!==!!row.through))warn('Nesouhlasí průchodnost otvorů.')
    if(c.type==='hinge'&&holes.some(op=>!close(op.depth,row.depth)))warn('Ověřte hloubku misky '+fmt(row.depth)+' mm.')
    if(c.type==='cam'&&holes.some(op=>op.depth<row.depth||op.depth>row.depth+.5))warn('Pouzdro vyžaduje hloubku '+fmt(row.depth)+' až '+fmt(row.depth+.5)+' mm.')
    if(c.type==='dowel'&&holes.some(op=>op.depth>=c.length))warn('Kolík nemá délku pro zasunutí do protikusu.')
    if(c.type==='handle'){
      if(holes.length!==2*h.count)warn('Na úchytku jsou potřeba dva průchozí otvory.')
      else{
        const unused=new Set(holes)
        for(const a of holes){
          if(!unused.delete(a))continue
          const other=[...unused].find(b=>a.face===b.face&&close(Math.hypot(a.u-b.u,a.v-b.v),c.pitch))
          if(!other){warn('Rozteč úchytky má být '+fmt(c.pitch)+' mm.');break}
          unused.delete(other)
        }
      }
    }else if(c.type==='plate'||c.type==='slide'){
      const depth=p.final.d,rows=new Map()
      for(const op of holes){
        const key=op.face+' / '+(c.type==='plate'?'':round(op.v))
        if(!rows.has(key))rows.set(key,[])
        rows.get(key).push(op)
      }
      if(holes.some(op=>op.face[0]!=='x'))warn('Montážní obrazec vyžaduje boční plochu a rozměr od přední hrany.')
      else if(c.type==='plate'){
        if(holes.length!==2*h.count||holes.some(op=>!close(depth-op.u,37)))warn('Podložka má dva otvory v ose 37 mm od čela.')
        for(const group of rows.values()){
          group.sort((a,b)=>a.v-b.v)
          if(group.some((a,i)=>i%2&&!close(a.v-group[i-1].v,32))){warn('Podložka vyžaduje rozteč 32 mm.');break}
        }
      }else{
        const expected=c.holes.map(r=>37-r.u).sort((a,b)=>a-b)
        if(rows.size!==h.count||[...rows.values()].some(group=>{
          const actual=group.map(op=>depth-op.u).sort((a,b)=>a-b)
          return actual.length!==expected.length||actual.some((n,k)=>!close(n,expected[k]))
        }))warn('Osy výsuvu od čela mají být '+expected.map(fmt).join(', ')+' mm.')
        if(holes.some(op=>!close(op.depth,row.depth)))warn('Hloubka předvrtání výsuvu má být '+fmt(row.depth)+' mm.')
      }
    }else if(holes.length!==h.count)
      warn('Počet samostatných otvorů neodpovídá počtu kusů. Ověřte rozsah použití.',false)
  }
}
