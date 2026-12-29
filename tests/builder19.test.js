import test from 'node:test'
import assert from 'node:assert/strict'
import {project,copy,round} from '../app/project.js'
import {pieces,validate} from '../app/furniture.js'
import {blueprint} from '../app/drawing.js'
import {customProduct,addNode,cloneNode,solveProduct,spanBetween} from '../app/builder-model.js'
import {profilePreset,profileVertices,insertMidpoint,adjusted,localVertex,drillingRow,cutFromStroke,checkFeatures,zoomAt} from '../app/builder-precision.js'
import {previewProduct,checkFit} from '../app/builder-view.js'
import {partTargets,snapPoint,snapHandles} from '../app/builder-snap.js'
import {beginGesture,previewGesture} from '../app/builder-gestures.js'
import {nodePanel,productPanel} from '../app/builder-panel.js'
import {evaluate} from '../app/builder-expr.js'

const approx=(a,b)=>assert(Math.abs(a-b)<.001,a+' vs '+b)
function work(kind='board',args={}){
  const o=customProduct('blank')
  const n=Object.assign(addNode(o,kind),args)
  const {items}=solveProduct(o)
  const item=items[0],list=pieces(o)
  return {o,n,items,item,list,selected:n.id,detail:true,inside:false,side:n.plane==='xz'||kind==='profile',limit:5}
}

for(const [key,count] of [['sinkUnit',9],['wardrobe',24],['cornerDesk',25]]){
  test(key+' adapts to two sets of dimensions, projects and roundtrips',()=>{
    for(const scale of [1,.85,1.3]){
      const o=customProduct(key)
      for(const field of ['w','h','d'])o[field]=round(o[field]*scale)
      const doc=project()
      doc.objects=[o]
      validate(doc)
      const list=pieces(o)
      assert.equal(list.length,count)
      assert.equal(checkFit(o,list),'')
      assert.equal(new Set(list.map(b=>b.key)).size,count)
      for(const [index,b] of list.entries()){
        for(const [axis,dim] of [['x','w'],['y','d'],['z','h']]){
          assert(b[axis]>=-.001&&b[axis]+b[dim]<o[dim]+.001,b.key+' outside '+axis)
        }
        for(const a of list.slice(0,index)){
          assert(![['x','w'],['y','d'],['z','h']].every(([p,d])=>a[p]+a[d]>b[p]+.001&&b[p]+b[d]>a[p]+.001),a.key+' vs '+b.key)
        }
      }
      for(const mode of ['iso','plan','front']){
        const {svg}=previewProduct({o,pieces:list,materials:{},mode,selected:o.nodes[0].id})
        assert.doesNotMatch(svg,/NaN|undefined|Infinity/)
        if(mode!=='iso')assert.doesNotMatch(blueprint(doc,mode),/NaN|undefined|Infinity/)
      }
      assert.deepEqual(pieces(JSON.parse(JSON.stringify(o))),list)
    }
  })
}
test('kitchen cut, rail width and drawer count respond to local parameters',()=>{
  const kitchen=customProduct('sinkUnit')
  kitchen.params.find(p=>p.id==='posun').value=45
  assert.equal(pieces(kitchen)[0].holes[0].x,145)
  const closet=customProduct('wardrobe')
  closet.params[0].value=5
  const p=pieces(closet)
  assert.equal(p.filter(x=>x.nodeId==='Patra').length,16)
  approx(p.find(x=>x.nodeId==='Tyc').w,(closet.w-6*closet.t)/5)
  closet.params[0].value=1
  assert.equal(pieces(closet).filter(x=>x.nodeId==='Patra').length,0)
  const desk=customProduct('cornerDesk')
  desk.params.find(p=>p.id==='pocet').value=4
  assert.equal(pieces(desk).filter(x=>x.nodeId==='Suplik').length,24)
})
test('span binds both faces, two-sided gap and changed material thickness',()=>{
  const o=customProduct()
  const shelf=addNode(o,'shelf')
  shelf.offsetX=19
  Object.assign(shelf,spanBetween(shelf,'x','Levy','Pravy','G/2'))
  const check=()=>{
    const [left,right]=pieces(o)
    const p=pieces(o).find(b=>b.nodeId===shelf.id)
    approx(p.x,left.x+left.w+o.gap/2)
    approx(p.x+p.w,right.x-o.gap/2)
  }
  check()
  o.w=1340;o.nodes[0].w=27;o.gap=7.6
  check()
  assert.throws(()=>spanBetween(shelf,'x',shelf.id,'Pravy',0))
  assert.throws(()=>spanBetween(shelf,'x','Levy','Levy',0))
})
test('single and alternating hinges mirror along with their machining and repeat offsets',()=>{
  const {o,n}=work('door',{count:2,hand:'alternate',w:210,x:'30+220*i',offsetX:4,angle:'5*i',plane:'xz',cuts:[{x:12,y:350,w:9,circle:true}]})
  const m=cloneNode(o,n,true)
  const list=pieces(o)
  assert.equal(m.hand,'reverse')
  for(let i=0;i<2;i++){
    const a=list[i],b=list[i+2]
    approx(b.x,o.w-a.w-a.x)
    approx(b.holesXZ[0].x,a.w-21)
  }
  o.open=true
  assert.deepEqual(pieces(o).map(b=>b.hinge[2]),[95,-90,-95,90])
})
test('repeated adjustments keep live formulas short and respect brackets',()=>{
  let v='W-(T+G)'
  for(let i=0;i<1000;i++)v=adjusted(v,.1)
  assert.equal(v,'(W-(T+G))+100')
  assert.equal(adjusted(v,-100),'W-(T+G)')
  for(const expr of ['(W)+(T)+5','W/2','-(T+G)','((T+G)*2)+.55','(W-G)-4']){
    const get=code=>evaluate(code,k=>({W:305,T:19,G:3}[k]))
    approx(get(adjusted(expr,-7.45)),get(expr)-7.45)
  }
})
test('rotated and inclined edges, two perpendicular faces, centers and Shift bypass',()=>{
  const {o,list}=work('board',{x:120,y:90,w:200,d:80,angle:90})
  const cache=partTargets(o,list,null,false,true)
  const end=snapPoint(cache,[262,228],4,[o.w,o.d])
  assert.deepEqual(end.values,[260,230])
  assert.deepEqual(end.guide,[260,230])
  assert.deepEqual(snapPoint(cache,[222,129],4,[o.w,o.d]).values,[220,130])
  assert.deepEqual(snapPoint(cache,[222,129],0,[o.w,o.d]).values,[222,129])
  const plan=work('plan',{points:[[0,0],[300,0],[100,200],[0,200]]})
  const edge=snapPoint(partTargets(plan.o,plan.list,null,false,false),[191,111],4,[900,480])
  assert.deepEqual(edge.values,[190,110])
  assert.match(edge.labels[0],/hrana/)
})
test('snapping a rotated source uses projected dimensions and respects hidden doors',()=>{
  const {o,n}=work('board',{x:120,y:90,w:200,d:80,angle:90})
  Object.assign(addNode(o,'door'),{x:310,w:90,y:100,d:30})
  const item=solveProduct(o).items[0]
  const all=partTargets(o,pieces(o),item,false,false)
  const hidden=partTargets(o,pieces(o),item,false,true)
  approx(snapHandles(all,[49,0],4).values[0],50)
  approx(snapHandles(hidden,[49,0],4).values[0],49)
  assert.equal(n.angle,90)
})
test('parametric profile presets preserve winding, handle positions and insertable edges',()=>{
  for(const kind of ['plan','profile'])for(const shape of ['rect','bevel','notch','cable']){
    const ctx=work(kind,{flip:true,points:profilePreset(shape,kind)})
    const {item,n,o}=ctx
    const raw=profileVertices(item)
    assert.equal(raw[0][0],item.w)
    assert.deepEqual(localVertex(item,raw[0]),[0,0])
    const points=n.points.slice()
    points.splice(1,0,insertMidpoint(points,0))
    checkFeatures(ctx.items,n,{points})
    const {svg}=previewProduct({o,pieces:ctx.list,materials:{},selected:n.id,detail:true,item})
    assert.equal((svg.match(/data-vertex=/g)||[]).length,raw.length)
    assert.match(svg,/data-vertex="0"/)
  }
})
test('vertex drag changes the correct mirrored coordinate without losing its formula',()=>{
  const ctx=work('profile',{flip:true,points:profilePreset('rect','profile')})
  const g=beginGesture({...ctx,vertex:2,xy:[0,1700]})
  const {patch}=previewGesture(g,[60,1640],0,ctx.n)
  checkFeatures(ctx.items,ctx.n,patch)
  Object.assign(ctx.n,patch)
  assert.deepEqual(profileVertices(solveProduct(ctx.o).items[0])[2],[60,1640])
  ctx.o.w+=400;ctx.o.h+=200
  assert.deepEqual(profileVertices(solveProduct(ctx.o).items[0])[2],[60,1840])
})
test('interval validation checks each member of a repeated group before insertion',()=>{
  const ctx=work('board',{count:3,w:'W-i*180'})
  const invalid=drillingRow({axis:'x',count:3,x:500,y:60,pitch:32,diameter:5,depth:8})
  assert.throws(()=>checkFeatures(ctx.items,ctx.n,{cuts:invalid}),/Výřez/)
  assert.equal(ctx.n.cuts,undefined)
  const valid=drillingRow({axis:'y',count:4,x:'w-37',y:37,pitch:'T+14',diameter:5,depth:8})
  Object.assign(ctx.n,checkFeatures(ctx.items,ctx.n,{cuts:valid}))
  for(const b of pieces(ctx.o)){
    const c=b.holes.at(-1)
    approx(c.x,b.w-39.5);approx(c.y,130.5);approx(c.depth,8)
    assert(c.circle)
  }
})
test('drawn cuts accept reversed drags, precise circle centers and mirrored XZ geometry',()=>{
  const ctx=work('board',{plane:'xz',flip:true,d:19,h:600,z:0})
  const hole=cutFromStroke(ctx.item,[60,100],[63,104],'circle',8)
  const slot=cutFromStroke(ctx.item,[330,82.5],[210,70.5],'slot',4)
  Object.assign(ctx.n,checkFeatures(ctx.items,ctx.n,{cuts:[hole,slot]}))
  const b=pieces(ctx.o)[0]
  assert.deepEqual(b.holesXZ.map(c=>[c.x,c.y,c.w,c.d,c.depth]),[[55,95,10,10,8],[210,70.5,120,12,4]])
  const drag=beginGesture({...ctx,list:[b],cut:1,xy:[270,75]})
  const {patch}=previewGesture(drag,[288,79.7],0,ctx.n)
  Object.assign(ctx.n,checkFeatures(ctx.items,ctx.n,patch))
  const moved=pieces(ctx.o)[0].holesXZ[1]
  approx(moved.x,228);approx(moved.y,75.2)
})
test('sub-mm board drawing and pointer movement use start coordinates without accumulation',()=>{
  const ctx=work('board')
  const g=beginGesture({...ctx,detail:false,draw:'board',xy:[12.75,82.5],limit:0})
  const a=previewGesture(g,[65.25,141],0,ctx.n)
  assert.deepEqual(a.extent,{X:12.75,Y:82.5,W:52.5,H:58.5})
  const p=beginGesture({...ctx,detail:false,xy:[50,50]})
  const original=copy(ctx.n)
  for(let i=0;i<30;i++){
    const {patch}=previewGesture(p,[50.15,61.2],0,original)
    assert.equal(patch.offsetX,.15)
    assert.equal(patch.offsetY,11.2)
  }
})
test('zoom remains anchored by the pointer when the scale reaches its limits',()=>{
  let state={zoom:1,pan:[8,-10]}
  const p=[178,-222],at=()=>p.map((v,i)=>(v-state.pan[i])/state.zoom)
  const first=at()
  for(const factor of [2,.45,10,3,.0001,2.3]){
    state=zoomAt(state.zoom,state.pan,p,factor)
    assert(state.zoom<=12&&state.zoom>=.35)
    at().forEach((v,i)=>approx(v,first[i]))
  }
})
test('builder exposes column search, precise editing controls and state-safe escaped text',()=>{
  const o=customProduct()
  o.nodes[0].name='Bok <test>'
  assert.match(productPanel(o,o.nodes[0].id),/searchNodes/)
  for(const [tab,commands] of [['cuts',['bores','stroke:slot']],['links',['span','bind']],['part',['right','mirror','zero']]]){
    const html=nodePanel(o,o.nodes[0],{},tab,'')
    for(const cmd of commands)assert(html.includes('data-b="'+cmd+'"'))
    assert(!html.includes('<test>'))
  }
})
