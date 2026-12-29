import test from 'node:test'
import assert from 'node:assert/strict'
import {project,History,eps} from '../app/project.js'
import {create,linkedCounter,validate} from '../app/furniture.js'
import {world,bounds,outline,rotate} from '../app/geometry.js'
import {assembly,layouts} from '../app/assembly.js'
import {makeLink} from '../app/docking.js'
import {layoutPlan,applyLayout,layoutContext} from '../app/layout19-model.js'
import {layoutDiagram} from '../app/layout19.js'

const same=(a,b)=>assert(Math.abs(a-b)<eps*2,a+' '+b)
const pair=(actual,expected)=>actual.forEach((v,i)=>same(v,expected[i]))
const cabinet=(x,y=50,props={})=>create('base',{x,y,...props})
const history=(...objects)=>new History({...project(6000,6000),objects},validate)
const ids=p=>p.objects.map(o=>o.id)
const run=(h,options,selection=ids(h.p))=>h.run('Rozmístění',p=>applyLayout(p,selection,options))
const sample=o=>[[0,0],[o.w,0],[0,o.d],[o.w*.23,o.d*.76]].map(pt=>world(o,pt))
function checkMirror(before,after,axis,c){
  before.objects.forEach((o,j)=>{
    const points=sample(after.objects[j])
    sample(o).forEach(([x,y],k)=>pair(points[k],axis==='x'?[2*c-x,y]:[x,2*c-y]))
  })
}

test('grouped alignment uses the first selected envelope in world axes',()=>{
  const a=cabinet(700,300,{angle:90,group:'desk'}),b=cabinet(750,300,{group:'desk'}),c=cabinet(2330,1100)
  const h=history(a,b,c)
  run(h,{op:'align',axis:'x',edge:'high',reference:'first'},[c.id,b.id])
  const [x,y,z]=h.p.objects
  same(bounds([...outline(x),...outline(y)]).r,c.x+c.w)
  same(y.x-x.x,b.x-a.x)
  assert.equal(z,c)
  h.move()
  assert.equal(h.p.objects[0],a)
  h.move(true)
  assert.equal(h.p.objects[0],x)
})

test('axis gaps and center spacing work with different widths and rotations',()=>{
  for(const [op,value] of [['equal',1100],['centers',1025],['gap',725]]){
    const h=history(cabinet(100),cabinet(1150,600,{w:900,angle:90}),cabinet(2100,700,{w:300}))
    run(h,{op,axis:'x',gap:25})
    const boxes=h.p.objects.map(o=>bounds(outline(o)))
    same(boxes[1].l,value)
    if(op==='gap')same(boxes[2].l,1350)
    else same(boxes[2].l,2100)
  }
})

test('vertical alignment uses ridge peaks, exact coordinates and gaps',()=>{
  const a=cabinet(200,100,{h:800,rise:[[0,800],[300,1200],[600,800]]})
  const h=history(a,cabinet(1200,100,{z:500}))
  run(h,{op:'gap',axis:'z',gap:42.5})
  same(h.p.objects[1].z,1242.5)
  run(h,{op:'align',axis:'z',edge:'high',reference:'custom',coordinate:2380})
  same(h.p.objects[0].z,1180)
  same(h.p.objects[1].z,1520)
})

test('custom pivot rotates a whole linked cluster and leaves other objects alone',()=>{
  const a=cabinet(800,750,{angle:25}),b=cabinet(300,300,{link:makeLink(a,'right',37)})
  b.link.angle=15
  const c=cabinet(1200,1500,{wall:{i:0,offset:200}})
  const h=history(a,b,c)
  const prior=h.p
  run(h,{op:'rotate',angle:36.5,pivot:'custom',px:400.25,py:1100.75},[a.id])
  for(const j of [0,1]){
    const expected=sample(prior.objects[j]).map(([x,y])=>{
      const [u,v]=rotate([x-400.25,y-1100.75],36.5)
      return [u+400.25,v+1100.75]
    })
    sample(h.p.objects[j]).forEach((pt,i)=>pair(pt,expected[i]))
  }
  assert.equal(h.p.objects[2],c)
  assert.equal(h.p.objects[1].link.id,a.id)
})

test('mirroring both axes retains docking offset, mirrored handedness and dimensional links',()=>{
  for(const axis of ['x','y']){
    const a=cabinet(1100,1250,{angle:33.5,mirror:true})
    const b=cabinet(400,200,{link:makeLink(a,'left',42)})
    b.link.angle=29
    b.link.fit.w={key:'w',factor:1.2,add:40}
    const c=create('wall',{w:703,link:{id:a.id,mode:'above',gap:96}})
    const h=history(a,b,c),p=h.p
    const opt={op:'mirror',axis,pivot:'custom',px:2200,py:2200}
    run(h,opt,[b.id])
    checkMirror(p,h.p,axis,2200)
    run(h,opt,[a.id])
    p.objects.forEach((o,j)=>sample(o).forEach((pt,i)=>pair(pt,sample(h.p.objects[j])[i])))
    h.run('Šířka',q=>q.objects[0].w=800)
    same(h.p.objects[1].w,1000)
  }
})

test('linked kitchen mirrors overhangs, automatic cutouts and upper cabinets',()=>{
  const p=project(6000,6000)
  p.objects=assembly(p.room,{kind:'straight',side:0,offset:500,w:3600,d:3000,mat:'ink',front:'chalk',upper:true,
    lower:860,upperHeight:740,upperGap:580,top:38,surface:'stone'})
  const source=p.objects.find(o=>o.support)
  source.support.left=42
  source.support.right=11
  source.holes[0].offset=8
  const h=new History(p,validate)
  run(h,{op:'mirror',axis:'x',pivot:'room'},[source.id])
  const top=h.p.objects.find(o=>o.support)
  same(top.support.left,11)
  same(top.support.right,42)
  for(const [j,hole] of source.holes.entries()){
    const old=world(source,[hole.x+hole.w/2,hole.y])
    const cut=top.holes[j]
    pair(world(top,[cut.x+cut.w/2,cut.y]),[6000-old[0],old[1]])
  }
  for(const [j,o] of p.objects.entries())if(!o.support){
    const result=sample(h.p.objects[j])
    sample(o).forEach(([x,y],i)=>pair(result[i],[6000-x,y]))
  }
})

test('explicit independent placement detaches affected links, including external tops, and preserves group names',()=>{
  const a=cabinet(500,400,{group:'row'}),b=cabinet(1100,400,{group:'row',link:{id:a.id,mode:'after'}})
  const top=linkedCounter([a,b])
  const h=history(a,b,top)
  run(h,{op:'align',axis:'x',reference:'custom',coordinate:70,scope:'objects'},[a.id])
  assert.equal(h.p.objects[1].x,b.x)
  assert.equal(h.p.objects[1].link,undefined)
  assert.equal(h.p.objects[2].support,undefined)
  assert.equal(h.p.objects[0].group,'row')
  h.move()
  assert.equal(h.p.objects[2].support.ids.length,2)
})

test('all assembly layouts mirror around both coordinate axes from every wall',()=>{
  for(const kind of Object.keys(layouts))for(const side of [0,1,2,3])for(const axis of ['x','y']){
    const p=project(6000,6000)
    p.objects=assembly(p.room,{kind,side,offset:500,w:3600,d:3000,mat:'ink',front:'chalk',upper:true,
      lower:860,upperHeight:740,upperGap:580,top:38,surface:'stone',closetHeight:2370})
    const h=new History(p,validate)
    run(h,{op:'mirror',axis,pivot:'room'})
    for(const [j,o] of p.objects.entries()){
      const actual=h.p.objects[j]
      if(o.support){
        const a=bounds(outline(o)),b=bounds(outline(actual))
        pair([b.cx,b.cy],axis==='x'?[6000-a.cx,a.cy]:[a.cx,6000-a.cy])
        assert(!actual.support.misaligned)
      }else{
        const result=sample(actual)
        sample(o).forEach(([x,y],i)=>pair(result[i],axis==='x'?[6000-x,y]:[x,6000-y]))
      }
    }
  }
})

test('invalid or zero-change layouts cannot create a history item and diagrams stay finite',()=>{
  const h=history(cabinet(700),cabinet(900),cabinet(1100))
  for(const options of [{op:'rotate',angle:360},{op:'equal'},{op:'mirror',axis:'z'},
    {op:'align',reference:'custom',coordinate:Infinity},{op:'gap',gap:-1}]){
    assert.throws(()=>run(h,options))
  }
  assert.equal(h.past.length,0)
  const ctx=layoutContext(h.p,ids(h.p))
  for(const options of [{op:'gap',axis:'y',gap:10},{op:'rotate',angle:15},{op:'mirror',axis:'x'},
    {op:'align',axis:'z',edge:'high',reference:'room'}]){
    const svg=layoutDiagram(ctx,layoutPlan(ctx,options),h.p.room)
    assert.match(svg,/^<svg/)
    assert.doesNotMatch(svg,/NaN|undefined|Infinity/)
  }
})
