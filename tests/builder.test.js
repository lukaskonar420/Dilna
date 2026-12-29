import test from 'node:test'
import assert from 'node:assert/strict'
import {History,project,copy} from '../app/project.js'
import {pieces,create,duplicate,validate,linkedCounter} from '../app/furniture.js'
import {evaluate} from '../app/builder-expr.js'
import {customProduct,addNode,cloneNode,solveProduct,parameter,constraints,snapAxis,clearGroupMaterials,groupStyles} from '../app/builder-model.js'
import {previewProduct,checkFit} from '../app/builder-view.js'
import {blueprint} from '../app/drawing.js'

const part=(o,id)=>pieces(o).find(p=>p.nodeId===id)
const approx=(a,b)=>assert(Math.abs(a-b)<.001,a+' vs '+b)
test('formula evaluator respects precedence, decimal comma and a restricted grammar',()=>{
 const calc=expr=>evaluate(expr,ref=>{assert.equal(ref,'W');return 500})
 assert.equal(calc('max(2; W - 2*10)/(-2,5)'),-192)
 assert.equal(calc('min(ceil(22.1); 5)+floor(3,9)-abs(-1.5)'),6.5)
 assert.equal(calc('round(0.5) + .25'),1.25)
 for(const bad of ['1/0','1;2','1 2','min(2;)', '3.2.3','__proto__','W.constructor()','eval(1)','(2','sqrt(4)','W=3','1'.repeat(181)]){
   assert.throws(()=>calc(bad),bad)
 }
})
test('presets work in both projections, with distinct keys, without positive-volume overlaps',()=>{
 for(const key of ['cabinet','desk','shelves']){
   const o=customProduct(key),p=project()
   p.objects.push(o)
   validate(p)
   const list=pieces(o)
   assert.equal(new Set(list.map(b=>b.key)).size,list.length)
   assert.equal(checkFit(o,list),'')
   for(const mode of ['front','plan','iso']){
     const {svg}=previewProduct({o,pieces:list,materials:{},mode,selected:o.nodes[0].id})
     assert.doesNotMatch(svg,/NaN|undefined|Infinity/)
     assert.match(svg,/data-node/)
     if(mode!=='iso')assert.doesNotMatch(blueprint(p,mode),/NaN|undefined|Infinity/)
   }
   assert.deepEqual(pieces(JSON.parse(JSON.stringify(o))),list)
   const altered=duplicate(o)
   altered.w+=90
   assert.equal(o.w+90,altered.w)
   assert.equal(checkFit(altered,pieces(altered)),'')
 }
})
test('component references, custom parameters and repeated adjustable shelves remain linked',()=>{
 const o=customProduct()
 o.nodes.reverse()
 o.params.push(parameter('vule','Vůle',17))
 o.params[0].value='max(3;round(H/400))'
 o.nodes.find(n=>n.id==='Levy').w=25
 o.nodes.find(n=>n.id==='Police').d='Dno.d-vule'
 assert.equal(part(o,'Horni').w,857)
 assert.equal(part(o,'Police').d,438)
 const shelves=pieces(o).filter(b=>b.nodeId==='Police')
 assert.equal(shelves.length,4)
 approx(shelves[1].z-shelves[0].z,shelves[2].z-shelves[1].z)
 o.w=1250
 assert.equal(part(o,'Police').w,1207)
 o.params[1].value=3
 assert.equal(pieces(o).filter(b=>b.nodeId==='Dvere').length,3)
 o.open=true
 assert.equal(part(o,'Dvere').hinge[2],95)
 assert(part(o,'Suplik').y>200)
 o.open=false
 o.params[2].value=0
 o.back=0
 assert(!part(o,'Suplik')&&!part(o,'Zada'))
})
test('cycle, missing reference, excessive dimensions and repetition are rejected',()=>{
 const bad=fn=>{const o=customProduct();fn(o);assert.throws(()=>pieces(o))}
 bad(o=>o.nodes[0].w='Pravy.x+1')
 bad(o=>{o.nodes[0].w='Pravy.w';o.nodes[1].w='Levy.w'})
 bad(o=>o.nodes[0].w='Dno.y+unknown')
 bad(o=>o.nodes[0].w='1/0')
 bad(o=>o.nodes[0].count=101)
 bad(o=>o.nodes[0].count=1.5)
 bad(o=>o.nodes[0].d=100001)
 bad(o=>o.nodes[0].x='.__proto__')
 bad(o=>o.params[0].value='zasuvky+police')
 bad(o=>o.params[2].value=20)
 bad(o=>o.nodes.push({...o.nodes[0]}))
 bad(o=>o.params.push(parameter('T','Obsazený název',1)))
 bad(o=>o.nodes[0].angle=Infinity)
})
test('parts support cuts and grooves from both faces with material overrides',()=>{
 const o=customProduct('blank')
 const board=addNode(o,'board')
 board.cuts=[{x:80,y:71,w:50,circle:true,depth:8},{x:'w-115',y:42,w:8,d:'d-84'}]
 const top=part(o,board.id)
 assert.equal(top.holes[1].x,785)
 assert.equal(top.holes[0].depth,8)
 assert.equal(top.holes[0].circle,true)
 o.parts[top.key]={mat:'metal'}
 assert.equal(part(o,board.id).mat,'metal')
 board.cuts.push({x:120,y:91,w:36,d:40})
 assert.throws(()=>pieces(o),/otvoru/)
 board.cuts.pop()
 board.cuts[0].depth=21
 assert.throws(()=>pieces(o),/Výřez/)
 Object.assign(board,{h:'H',d:'T',z:0,plane:'xz',cuts:[{x:50,y:50,w:27,circle:true,depth:12}]})
 assert.equal(part(o,board.id).holesXZ[0].depth,12)
 const mirror=cloneNode(o,board,true)
 assert.equal(part(o,mirror.id).holesXZ[0].x,823)
 assert.equal(part(o,mirror.id).mat,'metal')
})
test('polygon outlines in two planes reject self-intersections and mirror correctly',()=>{
 const o=customProduct('blank')
 const outline=addNode(o,'plan')
 const mirrored=cloneNode(o,outline,true)
 const p=part(o,mirrored.id).plan
 assert(p.some(([x,y])=>Math.abs(x-.3*o.w)<.001&&y===o.d))
 const side=addNode(o,'profile')
 assert.equal(part(o,side.id).profile[2][1],o.h*.5)
 side.points=[[0,0],[10,10],[0,20],[20,5],[0,5]]
 assert.throws(()=>pieces(o))
})
test('snapping and anchored spacing track the parent on change',()=>{
 const o=customProduct('blank')
 const a=addNode(o,'board'),b=addNode(o,'beam')
 a.w=240
 constraints(b,'x',0,a.id,2,6)
 assert.equal(part(o,b.id).x,246)
 a.w=340
 assert.equal(part(o,b.id).x,346)
 const {items}=solveProduct(o)
 const snap=snapAxis(o,items,items[1],'x',-4,9)
 assert.equal(snap.guide,340)
 assert.equal(snap.delta,-6)
 constraints(b,'x',1,'',1,0)
 assert.equal(part(o,b.id).x,(o.w-60)/2)
})
test('unchanged objects are reused after resolving constraints, not before',()=>{
 const p=project(),a=customProduct(),b=create('base',{x:1450})
 const top=linkedCounter([a])
 const ref=create('wall',{link:{id:top.id,mode:'above',gap:50}})
 p.objects=[ref,top,a,b]
 const h=new History(p,validate)
 h.run('resize',q=>q.objects[2].h+=100)
 assert.equal(h.p.objects[0].z,a.h+100+top.h+50)
 assert.equal(h.p.objects[1].z,a.h+100)
 assert.equal(h.p.objects[3],b)
 assert.notEqual(h.p.objects[2],a)
 assert.equal(p.objects[2].h,1700)
 const changed=copy(h.p)
 changed.objects[2].nodes[0].w=-3
 assert.throws(()=>validate(changed,h.p))
})
test('explicit instance finishes survive group material changes until explicitly cleared',()=>{
 const o=customProduct(),n=o.nodes.find(n=>n.id==='Police')
 o.parts.Police_0={mat:'night',faces:{2:'night'},grain:'vertical'}
 o.parts.Police_1={mat:'ink'}
 o.parts.Police_Extra_0={mat:'ink'}
 n.mat='metal'
 assert.equal(part(o,n.id).mat,'night')
 assert.equal(groupStyles(o,n).length,2)
 const copy=cloneNode(o,n)
 clearGroupMaterials(o,n)
 assert.equal(part(o,n.id).mat,'metal')
 assert.equal(part(o,copy.id).mat,'night')
 assert.equal(o.parts.Police_Extra_0.mat,'ink')
 assert.equal(o.parts.Police_0.faces[2],'night')
 assert.equal(o.parts.Police_0.grain,'vertical')
 assert.deepEqual(pieces(o,{solution:solveProduct(o)}),pieces(o))
})
test('door opening constraints are validated before the leaf opens',()=>{
 const o=customProduct()
 const door=o.nodes.find(n=>n.kind==='door')
 door.swing='missing'
 assert.throws(()=>pieces(o),/missing/)
 door.swing=181
 assert.throws(()=>pieces(o),/180/)
})
