import test from 'node:test'
import assert from 'node:assert/strict'
import {customProduct,cloneNode,node,parameter,solveProduct} from '../app/builder-model.js'
import {changeParameter} from '../app/builder-parameters.js'
import {pieces} from '../app/furniture.js'
import {partPoint} from '../app/spatial.js'
import {orderData} from '../app/production30.js'
import {faceFrame,faceLabels,pointOnFace,edgeLine,otherEdges,resolveFeatures,bandTotals,fittingTypes,possibleIntersection} from '../app/machining30.js'
import {newFitting} from '../app/machining30-forms.js'
import {diagram,projection} from '../app/machining30-preview.js'

const plate={w:800,d:400,h:18,key:'A_0'}
const board=(values={})=>customProduct('blank',{nodes:[node('board','A','Deska',{w:800,d:400,h:18,...values})]})
const drill=(face='z+',options={})=>({kind:'drill',face,u:40,v:9,depth:8,diameter:5,...options})
const tape=(edge,options={})=>({edge,color:'#f0f8ff',type:'ABS',material:'Bílá',thickness:2,width:23,allowance:20,trim:1,...options})
function boards(o){
  const solution=solveProduct(o)
  return pieces(o,{solution}).map(b=>{
    const item=solution.items.find(i=>i.id===b.nodeId&&i.i===b.instance)
    return {b,item,...resolveFeatures(o,b,item)}
  })
}
const feature=raw=>boards(board(raw))[0]
const operation=raw=>feature({operations:[raw]}).operations[0]
function near(a,b,tol=1e-8){
  assert.equal(a.length,b.length)
  a.forEach((v,i)=>assert(Math.abs(v-b[i])<tol,JSON.stringify({actual:a,expected:b})))
}

test('all six setup planes have invertible display coordinates and inward drilling axes',()=>{
  const entries={
    'x-':[[0,40,9],[8,40,9]],'x+':[[800,40,9],[792,40,9]],
    'y-':[[40,0,9],[40,8,9]],'y+':[[40,400,9],[40,392,9]],
    'z-':[[40,9,0],[40,9,8]],'z+':[[40,9,18],[40,9,10]]
  }
  for(const [face,[start,end]] of Object.entries(entries)){
    const op=operation(drill(face)),f=faceFrame(plate,face)
    assert.deepEqual(pointOnFace(plate,face,op.u,op.v),start)
    assert.deepEqual(pointOnFace(plate,face,op.u,op.v,op.depth),end)
    const through=operation(drill(face,{through:true,depth:undefined}))
    assert.equal(through.depth,f.depth)
    const reverse=face[0]+(face[1]==='-'?'+':'-')
    assert.deepEqual(pointOnFace(plate,face,op.u,op.v,through.depth),pointOnFace(plate,reverse,op.u,op.v))
    const p=projection(plate,face)
    for(const vertex of [[0,0],[op.u,op.v],[f.width,f.height]])near(p.from(p.to(vertex)),vertex)
    for(const edge of otherEdges(face[0])){
      const [[a,b],c]=edgeLine(f,edge)
      const fillet=operation({kind:'round',face,edge,radius:2})
      assert.deepEqual([fillet.u,fillet.v,fillet.end],[a,b,c])
      assert.equal(fillet.depth,2)
    }
  }
})

test('local X reflection swaps X faces only, reflects polygon vertices and rectangle extents once',()=>{
  const o=board({angle:90,x:50,y:10,operations:[
    ...Object.keys(faceLabels).map(face=>drill(face)),
    {kind:'slot',face:'z-',u:14,v:100,width:300,height:8,depth:5},
    {kind:'contour',face:'z+',side:'outer',through:true,points:[[3,3],[790,3],[760,340],[3,360]]},
    {kind:'round',face:'y+',edge:'x+',radius:3},
    {kind:'chamfer',face:'x-',edge:'z-',width:4,angle:30}
  ]})
  const mirrored=cloneNode(o,o.nodes[0],true)
  cloneNode(o,mirrored,true)
  const [a,b,c]=boards(o)
  assert.deepEqual(c.operations,a.operations)
  assert.equal(b.item.angle,-90)
  for(const [i,op] of a.operations.slice(0,6).entries()){
    const other=b.operations[i]
    for(const depth of [0,op.depth]){
      const [x,y,z]=pointOnFace(a.b,op.face,op.u,op.v,depth)
      const [X,Y,Z]=pointOnFace(b.b,other.face,other.u,other.v,depth)
      near([X,Y,Z],[a.b.w-x,y,z])
      const [wx,wy]=partPoint(o,a.b,x,y)
      near(partPoint(o,b.b,X,Y),[o.w-wx,wy])
    }
  }
  assert.equal(b.operations[6].u,486)
  assert.deepEqual(b.operations[7].points,[[797,3],[10,3],[40,340],[797,360]])
  assert.deepEqual([b.operations[8].edge,b.operations[8].u],['x-',0])
  near([b.operations[9].depth],[4*Math.tan(Math.PI/6)])
  assert.equal(b.operations[9].face,'x+')
})

test('repeated parts and drill arrays keep independent formula contexts and checked limits',()=>{
  const o=board({count:3,w:'W-i*50',operations:[drill('z+',{
    u:'w/2+i',v:'gap32',diameter:'T/3',countU:2,countV:'n',stepU:-32,stepV:'gap32'
  })]})
  o.params.push(parameter('gap32','Rozteč',32))
  const list=boards(o)
  assert.equal(list[2].operations.length,6)
  assert.equal(new Set(list[2].operations.map(op=>op.id)).size,6)
  assert.deepEqual(list[2].operations.map(a=>[a.u,a.v]),[[402,32],[370,32],[402,64],[370,64],[402,96],[370,96]])
  assert.equal(list[0].operations[0].diameter,6)
  const big=drill('z+',{countU:32,countV:32,stepU:7,stepV:7})
  assert.equal(feature({operations:[big]}).operations.length,1024)
  assert.throws(()=>operation({...big,countU:33}),/1024/)
  assert.throws(()=>feature({operations:[big,drill()]}),/1024/)
  assert.throws(()=>operation({...big,countV:2.5}),/celé číslo/)
  assert.throws(()=>operation({...big,stepU:4}),/Rozteč/)
  assert.throws(()=>operation({...big,countU:0}),/Počet/)
  assert.throws(()=>operation({...big,stepU:32}),/přesahuje/)
})

test('pockets, cutouts, contours, fillets and chamfers reject invalid or empty geometry',()=>{
  const points=[[2,2],[60,2],[25,30],[2,25]]
  const outer={kind:'contour',face:'z+',points,side:'outer',depth:5}
  assert.deepEqual(operation(outer).points,points)
  assert.equal(operation({...outer,kind:'cutout'}).depth,18)
  assert.equal(operation({...outer,kind:'pocket'}).through,false)
  assert.equal(operation({...outer,side:'inner'}).side,'inner')
  assert.equal(operation({kind:'slot',face:'z+',u:0,v:25,width:800,height:6,depth:5}).width,800)
  const invalid=[
    {...outer,side:'other'}, {...outer,points:[[0,0],[4,2],[0,2],[4,0]]},
    {...outer,points:[[0,0],[6,0],[2,0],[2,3],[0,3]]}, {...outer,points:[[0,0],[0,0],[2,1]]},
    {...outer,points:[[0,0],[800,0],[800,400],[0,400]]},{...outer,points:Array(129).fill([0,0])},
    {...outer,kind:'slot'},{kind:'cutout',face:'z+',u:0,v:0,width:800,height:400},
    {kind:'chamfer',face:'z+',edge:'x+',width:10,angle:90},
    {kind:'round',face:'z+',edge:'z-',radius:1},{kind:'round',face:'x-',edge:'z+',radius:20},
    drill('x'),drill('z+',{v:'1/0'}),drill('x+',{v:17}),drill('x+',{depth:-1}),
    drill('z+',{depth:18}),drill('y+',{u:1}),drill('z+',{diameter:0}),drill('z+',{through:'false'})
  ]
  for(const raw of invalid)assert.throws(()=>operation(raw),/Operace 1/)
  assert.throws(()=>feature({operations:[drill(),drill()]}),/jednou/)
  assert.throws(()=>feature({operations:[{kind:'round',face:'x+',edge:'z-',radius:1},{kind:'round',face:'z-',edge:'x+',radius:2}]}),/Stejná hrana/)
})

test('profile checks cover the swept footprint including a concave notch',()=>{
  const o=board({kind:'plan',points:[[0,0],[60,0],[60,190],[100,190],[100,0],[800,0],[800,400],[0,400]]})
  const n=o.nodes[0]
  n.operations=[drill('z-',{u:30})]
  assert.equal(boards(o)[0].operations.length,1)
  n.operations[0].u=59
  assert.throws(()=>boards(o),/profil/)
  n.operations=[{kind:'pocket',face:'z+',u:20,v:20,width:200,height:200,depth:8}]
  assert.throws(()=>boards(o),/profilu/)
  n.operations=[drill('x+')]
  assert.throws(()=>boards(o),/Atypický/)
  n.operations=[]
  n.bands=[tape('x-')]
  assert.throws(()=>boards(o),/obdélníkovou/)
  assert.throws(()=>feature({kind:'rod',axis:'x',operations:[drill()]}),/tyč/)
})

test('bands support all panel orientations, separate strip and stock allowances and true material totals',()=>{
  const data=feature({bands:[tape('x-'),tape('x+',{trim:3}),tape('y+',{thickness:0.8,type:'veneer',decor:'Dub'}),{edge:'y-',enabled:false,trim:4}]})
  assert.deepEqual(data.final,{w:800,d:400,h:18})
  assert.deepEqual(data.core,{w:796,d:399.2,h:18})
  assert.deepEqual(data.rough,{w:800,d:404.2,h:18})
  assert.deepEqual(data.trims,{'x-':1,'x+':3,'y+':1,'y-':4})
  assert.deepEqual(bandTotals(data.bands).map(b=>[b.type,b.count,b.netLength,b.length]).sort(),[['ABS',2,800,840],['veneer',1,800,820]])
  const left=feature({w:18,d:500,h:1800,bands:[tape('y+')]})
  assert.equal(left.thicknessAxis,'x')
  assert.equal(left.core.d,498)
  assert.equal(left.bands[0].length,1820)
  const door=feature({w:550,d:18,h:1800,flip:true,bands:[tape('x-')]})
  assert.equal(door.thicknessAxis,'y')
  assert.equal(door.bands[0].edge,'x+')
  assert.equal(door.rough.w,549)
  assert.equal(door.trims['x+'],1)
  for(const bands of [[tape('z+')],[tape('x+'),tape('x+')],[tape('x-',{color:'x'})],[tape('y+',{width:10})],
    [tape('x-',{allowance:-1})],[tape('x-',{trim:-2})],[tape('x-',{thickness:799}),tape('x+')]])
    assert.throws(()=>feature({bands}))
})

test('existing per-piece band styles and empty non-builder panels remain usable',()=>{
  const original=resolveFeatures({},plate)
  assert.deepEqual(original.operations,[])
  assert.deepEqual(original.bands,[])
  assert.deepEqual(original.rough,original.final)
  const style={band:{1:2,4:0.8}}
  const old=resolveFeatures({},{...plate,style})
  assert.deepEqual(old.bands.map(b=>b.edge).sort(),['x-','y+'])
  assert.deepEqual(old.core,{w:798,d:399.2,h:18})
  const replaced=resolveFeatures({},{...plate,style},{node:{bands:[]}})
  assert.equal(replaced.bands.length,0)
})

test('hardware templates preserve a user anchor, independent BOM quantity and optional second setup',()=>{
  for(const type of Object.keys(fittingTypes)){
    const draft=newFitting(plate,'z+',type)
    for(const row of draft.holes){
      assert.equal(row.diameter,'')
      assert.equal(row.depth,'')
    }
    if(type==='system32')assert.equal(draft.holes[0].stepV,32)
  }
  const hardware=[{
    name:'Závěs',type:'hinge',code:'V1',count:1,face:'z-',u:'w-50',v:75,
    holes:[{u:0,v:0,depth:12,diameter:35},{u:-8,v:-22,depth:8,diameter:3,countV:2,stepV:44},
      {face:'x+',u:75,v:9,depth:10,diameter:6}]
  },{name:'Šroub',type:'custom',count:2}]
  const original=structuredClone(hardware)
  const data=feature({flip:true,hardware})
  assert.deepEqual(data.hardware.map(h=>h.count),[1,2])
  assert.deepEqual(data.operations.map(op=>[op.face,op.u,op.v]),[['z-',50,75],['z-',58,53],['z-',58,97],['x-',75,9]])
  assert.deepEqual(hardware,original)
  assert.throws(()=>feature({hardware:[{...hardware[0],count:1.2}]}),/Počet/)
  assert.throws(()=>feature({hardware:[{...hardware[0],holes:[{}]}]}),/Vrtání 1 – chybí průměr otvoru/)
  assert.throws(()=>feature({hardware:[{...hardware[0],holes:Array(65).fill(drill())}]}),/64/)
})

test('drawer targets and formula dimensions are local to the individual boards',()=>{
  const o=board({kind:'drawer',h:150,d:450,face:18,operations:[
    drill('z+',{target:'b',u:'w/2',v:'d/2',through:true}),
    drill('x+',{target:'s0',u:'d/2',v:'h/2',depth:'w/2'})
  ],hardware:[{type:'handle',count:1,name:'Úchytka'}],bands:[tape('x-',{target:'front'})]})
  cloneNode(o,o.nodes[0],true)
  const list=boards(o)
  assert.equal(list.length,12)
  for(const {b,operations,hardware,bands} of list){
    if(b.key.endsWith('_b')){
      assert.deepEqual([operations[0].u,operations[0].v,operations[0].depth],[b.w/2,b.d/2,b.h])
    }else if(b.key==='A_0_s0'||b.key==='P1_0_s1'){
      const op=operations[0]
      assert.equal(op.face,b.key==='A_0_s0'?'x+':'x-')
      assert.deepEqual([op.u,op.v,op.depth],[b.d/2,b.h/2,b.w/2])
    }else assert.equal(operations.length,0)
    assert.equal(hardware.length,b.key.endsWith('_front')?1:0)
    assert.equal(bands.length,hardware.length)
  }
})

test('renaming formula references leaves labels and hardware/band codes untouched',()=>{
  const o=board({
    operations:[drill('z+',{u:'pom+3'}),{kind:'cutout',face:'z+',points:[[20,10],['pom',40],[100,50]]}],
    bands:[tape('x-',{trim:'pom/10',code:'pom'})],
    hardware:[{name:'pom',count:'pom',code:'pom',face:'z+',holes:[{u:'pom',v:25,diameter:6,depth:9}]}]
  })
  o.params=[parameter('pom','Rozměr',40)]
  o.drillTemplates=structuredClone(o.nodes[0].hardware)
  const result=changeParameter(o,0,{id:'nova',value:50,label:'Rozměr'})
  const n=result.nodes[0]
  assert.equal(n.operations[0].u,'nova+3')
  assert.equal(n.operations[1].points[1][0],'nova')
  assert.equal(n.bands[0].trim,'nova/10')
  assert.equal(n.bands[0].code,'pom')
  assert.equal(n.hardware[0].code,'pom')
  assert.equal(n.hardware[0].name,'pom')
  assert.equal(n.hardware[0].count,'nova')
  assert.equal(result.drillTemplates[0].holes[0].u,'nova')
  assert.throws(()=>changeParameter(o,0,null),/používají/)
  assert.equal(o.nodes[0].operations[0].u,'pom+3')
})

test('production aggregation keeps local mirrors separate from a mirrored assembly',()=>{
  const o=board({count:2,flip:true,bands:[tape('x-')],hardware:[{type:'dowel',name:'Kolík',code:'K',count:3}],
    operations:[drill('z+'),drill('x-')]})
  o.mirror=true
  const order=orderData('Výroba',[o],{})
  assert.equal(order.hardware[0].count,6)
  assert.equal(order.edges[0].length,840)
  for(const p of order.parts){
    assert.equal(p.bands[0].edge,'x-')
    assert.equal(p.operations[0].u,40)
    assert.equal(p.operations[1].face,'x-')
  }
})

test('2D production diagram prints band targets and escapes material names',()=>{
  const data=feature({bands:[tape('x-',{material:'<text onload="bad">A&B</text>'})],operations:[drill()]})
  const svg=diagram(plate,data,'z+',{tab:'bands',focusEdge:'x-'})
  assert.equal(svg.match(/data-medge=/g).length,4)
  assert(svg.includes('mcChosen'))
  assert(svg.includes('&lt;text onload=&quot;bad&quot;&gt;A&amp;B'))
  assert(!svg.includes('<text onload='))
  assert.match(diagram(plate,data,'z+',{tab:'machining'}),/data-mop="0"/)
})

test('envelope advisory distinguishes opposite blind holes, a counterbore and an intersecting edge drilling',()=>{
  const first=operation(drill('z+',{u:10,v:40}))
  const second=operation(drill('z-',{u:10,v:40}))
  assert.equal(possibleIntersection(plate,[first,second]),undefined)
  const through=operation(drill('z-',{u:10,v:40,through:true}))
  assert.deepEqual(possibleIntersection(plate,[first,through]),[0,1])
  const fromEdge=operation(drill('x-',{u:40,v:11,depth:20}))
  assert.deepEqual(possibleIntersection(plate,[fromEdge,first]),[0,1])
  const diagonal=operation(drill('z+',{u:14,v:44}))
  assert.equal(possibleIntersection(plate,[first,diagonal]),undefined)
})

test('three production presets resolve, resize and export matching hardware and bands',()=>{
  const sample=customProduct('drillPanel')
  const panel=boards(sample)[0]
  assert.equal(panel.operations.length,30)
  assert.deepEqual(new Set(panel.operations.map(op=>op.face)),new Set(Object.keys(faceLabels)))
  assert.equal(possibleIntersection(panel.b,panel.operations),undefined)
  sample.params.find(p=>p.id==='krok').value=37
  assert.equal(boards(sample)[0].operations[9].u,383)
  const cabinet=customProduct('linenPress')
  const order=orderData('Komoda',[cabinet],{})
  assert.equal(order.parts.length,30)
  assert.equal(order.parts.flatMap(p=>p.operations).length,8)
  assert.deepEqual(order.hardware.map(h=>h.count),[4,4])
  assert.deepEqual(order.edges.map(e=>e.length).sort(),[2788,3040])
  cabinet.params.find(p=>p.id==='roztec').value=160
  cabinet.params.find(p=>p.id==='patra').value=3
  const fronts=boards(cabinet).filter(r=>r.b.key.endsWith('_front'))
  assert.equal(fronts.length,3)
  for(const p of fronts){
    const [a,b]=p.operations
    assert.equal(b.u-a.u,160)
    assert.equal(a.v,p.b.h/2)
    assert.equal(p.hardware[a.fitting].code,'U-01')
  }
  const slope=customProduct('incline')
  const list=boards(slope)
  assert.equal(list.filter(p=>p.irregular).length,2)
  assert.equal(list.flatMap(p=>p.bands).length,4)
  const trim=list.find(b=>b.b.nodeId==='Vrsek')
  assert.equal(trim.thicknessAxis,'y')
  assert.equal(trim.b.d,slope.t)
  assert.equal(trim.irregular,true)
})
