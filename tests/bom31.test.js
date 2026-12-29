import test from 'node:test'
import assert from 'node:assert/strict'
import {customProduct} from '../app/builder-model.js'
import {orderData} from '../app/production30.js'
import {categoryOf,isRod,purchases} from '../app/purchases31.js'
import {indexOrder,tableRows,selectRows,preferredPart,tabNames} from '../app/bom31.js'
import {diagram} from '../app/machining30-preview.js'
import {create,templates} from '../app/furniture.js'

const cabinet=()=>customProduct('linenPress')
const panel=()=>customProduct('drillPanel',{mirror:true})
const job=(objects,settings={})=>orderData('Nákup',objects,{},settings)
const total=(list,field='quantity')=>list.reduce((s,v)=>s+v[field],0)

test('shop reconciles raw sheets, tapes with allowance, and fittings on repeated products',()=>{
  const data=job([cabinet(),panel(),cabinet()])
  const group=k=>data.purchases.filter(a=>a.kind===k)
  assert.equal(total(group('sheet')),data.cutting.sheets.length)
  assert.equal(total(group('hardware')),16)
  assert.deepEqual(group('hardware').map(item=>item.quantity),[8,8])
  assert.equal(group('tape').find(r=>r.code==='ABS-DUB-1').quantity,5.576)
  assert.ok(Math.abs(total(group('tape'))*1000-total(data.parts.flatMap(p=>p.bands),'length'))<1e-6)
  assert.equal(group('sheet').filter(r=>r.code==='VZ-36').length,1)
  const index=indexOrder(data)
  for(const tab of Object.keys(tabNames)){
    const {headings,rows}=tableRows(index,tab)
    for(const row of rows){
      assert.equal(row.values.length,headings.length)
      assert.ok(row.ids.length&&row.ids.every(id=>index.byId.has(id)))
    }
  }
  assert.equal(total(tableRows(index,'edges').rows.map(r=>({quantity:r.values[5]}))),data.parts.flatMap(p=>p.bands).length)
})

test('filters, accents, dimensions, numeric sort and grouped selections do not mutate the source order',()=>{
  const data=job([cabinet(),panel()])
  const index=indexOrder(data)
  const grouped=tableRows(index,'parts').rows,all=tableRows(index,'parts',{grouped:false}).rows
  const ids=data.parts.map(p=>p.id)
  assert.ok(grouped.length<all.length)
  assert.deepEqual(all.map(r=>r.ids[0]),ids)
  const matches=selectRows(all,{query:'VZ-36 SESTISTRANNY 740x490x36'})
  assert.equal(matches.length,1)
  assert.equal(index.byId.get(matches[0].ids[0]).operations[0].u,690)
  const group=grouped.find(r=>r.ids.length>1)
  assert.ok(selectRows(grouped,{query:group.ids[1]}).includes(group))
  assert.equal(preferredPart(index,group.ids,group.ids[1]),group.ids[1])
  const sorted=selectRows(grouped,{sort:2,reverse:true})
  assert.equal(sorted[0].values[2],Math.max(...data.bom.map(p=>p.quantity)))
  assert.deepEqual(data.parts.map(p=>p.id),ids)
  const operations=tableRows(index,'ops')
  const holes=selectRows(operations.rows,{facet:'Vrtání',query:'sestistranny',sort:7})
  assert.ok(holes.length>0&&holes.every((r,i)=>!i||r.values[7]>=holes[i-1].values[7]))
  assert.ok(holes.every(r=>index.byId.get(r.ids[0]).operations[r.opIndex].kind==='drill'))
  const shopping=tableRows(index,'shop')
  assert.equal(selectRows(shopping.rows,{query:'2,788 ABS'}).length,1)
  assert.equal(selectRows(shopping.rows,{query:'U-01 uchytka',facet:'Kování'}).length,1)
  assert.equal(data.purchases.find(r=>r.code==='U-01').quantity,4)
})

test('paired bores do not increase stock, manufacturer and package units stay distinct',()=>{
  const order=job([cabinet()]),[a,b]=order.parts
  const h={code:'K8',name:'Kolík 8 × 30',jointId:'j1',manufacturer:'A',type:'dowel',count:3,unit:'ks'}
  a.hardware.push({...h,mate:b.key})
  for(const [p,mate] of [[a,b],[b,a]])for(let i=0;i<3;i++)
    p.operations.push({kind:'drill',mate:mate.key,jointId:h.jointId})
  const paid=()=>purchases(order).filter(r=>r.kind==='fastener')
  assert.equal(total(paid()),3)
  assert.deepEqual(paid()[0].ids,[a.id])
  b.hardware.push({...h,manufacturer:'B',count:2},{...h,unit:'sada',count:1})
  assert.deepEqual(paid().map(r=>[r.quantity,r.manufacturer,r.unit]),[[3,'A','ks'],[2,'B','ks'],[1,'A','sada']])
  assert.equal(categoryOf({type:'connector'}),'fastener')
  assert.equal(categoryOf({type:'custom',category:'fastener'}),'fastener')
  assert.equal(categoryOf({type:'screw',category:'hardware'}),'hardware')
})

test('scope restricts exports and an undersized stock sheet does not silently drop work',()=>{
  const partial=job([cabinet()],{group:'Korpus'})
  assert.ok(partial.parts.every(p=>p.group.startsWith('Korpus')))
  const small=job([panel()],{width:200,height:200})
  assert.equal(small.cutting.sheets.length,0)
  const [outside]=small.purchases
  assert.equal(outside.kind,'unplaced')
  assert.equal(outside.quantity,1)
  assert.deepEqual([outside.width,outside.height,outside.thickness],[740,490,36])
  assert.equal(outside.reason,small.cutting.reasons[small.parts[0].id])
  assert.ok(tableRows(indexOrder(small),'shop').rows[0].warn)
})

test('oval tops and short discs are individual blanks, only elongated circular profiles use metres',()=>{
  const data=job(templates.map(t=>create(t.id)))
  const rods=data.parts.filter(isRod),ovals=data.parts.filter(p=>p.axis&&!isRod(p))
  assert.ok(rods.length>0&&ovals.length>0)
  for(const p of ovals){
    const row=data.purchases.find(r=>r.ids.includes(p.id)&&r.kind==='unplaced')
    assert.ok(row&&row.unit==='ks')
    assert.ok(diagram(p,p,p.axis+'+').includes('<ellipse'))
  }
  const rodPurchases=data.purchases.filter(r=>r.kind==='rod')
  assert.deepEqual(rodPurchases.flatMap(r=>r.ids).sort(),rods.map(p=>p.id).sort())
  assert.ok(Math.abs(total(rodPurchases)*1000-total(data.materials.filter(r=>r.rod),'length'))<1e-4)
})
