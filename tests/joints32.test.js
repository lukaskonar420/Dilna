import test from 'node:test'
import assert from 'node:assert/strict'
import {customProduct,solveProduct,node} from '../app/builder-model.js'
import {pieces} from '../app/furniture.js'
import {builderFeatures} from '../app/features31.js'
import {preset32} from '../app/cabinet32.js'
import {newJoint,jointPreview,jointContacts,hinge32} from '../app/joints31.js'
import {hingeOptions,requiredGap} from '../app/hinge32.js'
import {identify32,index32,flagMissing32} from '../app/joint-layout32.js'
import {activeContacts,assignContact,initialMate,pairPlan,previewEdits,editedJoints,editedNodes,movedPoints} from '../app/joint-edit32.js'

const view=o=>{
  const solution=solveProduct(o),list=pieces(o,{solution})
  const features=builderFeatures(o,list,solution)
  return {o,list,solution,features}
}
const boards=o=>Object.values(view(o).features)
const hardware=(o,code)=>boards(o).flatMap(f=>f.hardware).filter(h=>h.code===code).reduce((sum,h)=>sum+h.count,0)
const issues=o=>boards(o).flatMap(f=>f.issues||[])
const roundTrip=o=>JSON.parse(JSON.stringify(o))

test('fresh joint uses exact face and instance; explicitly selected contacts are not a rule',()=>{
  const o=customProduct(),s=solveProduct(o)
  const d=initialMate(o,s,newJoint('dowel','Police','',{ai:2}),{key:'Police_2',face:'x+'})
  assert.deepEqual([d.a,d.ai,d.b,d.bi],['Police',2,'Pravy',0])
  assert.equal(jointPreview(o,d).pairs,1)
  const c=jointContacts(o,d,s)
  const selection={...d,ai:-1,include:[c[0].slot,c[2].slot]}
  assert.equal(jointPreview(o,selection).pairs,2)
  o.params[0].value=5
  assert.equal(jointPreview(o,selection).pairs,2)
  assert.equal(jointPreview(o,{...d,ai:-1}).pairs,5)
  assert.equal(jointPreview(o,{...d,ai:-1,exclude:[c[1].slot]}).pairs,4)
  assert.throws(()=>jointPreview(o,{...selection,include:[[-1,0]]}),/neexistuje/)
})

test('row options, per-station edit and snapping maintain coaxial pairs and do not write to the saved recipe',()=>{
  const o=customProduct(),d=newJoint('dowel','Levy','Police',{bi:0,count:1,start:65,end:51})
  const points=options=>jointPreview(o,{...d,...options}).details[0].points
  const p=jointPreview(o,d).details[0]
  assert.deepEqual(points({layout:'start'}),[65])
  assert.deepEqual(points({layout:'end'}),[p.span-51])
  assert.deepEqual(points({layout:'fixed',spacing:31.5,count:4}),[65,96.5,128,159.5])
  assert.deepEqual(points({layout:'system32',count:3,fromEnd:true}),[p.span-129,p.span-97,p.span-65])
  const custom={layout:'custom',distances:'20,75; 102; 150',count:3}
  assert.deepEqual(points(custom),[20.75,102,150])
  const detail=jointPreview(o,{...d,...custom}).details[0]
  assert.deepEqual(movedPoints(detail,1,13),[20.75,115,150])
  assert.deepEqual(movedPoints(detail,1,26,{row:true,step:32}),[46.75,128,176])
  assert.deepEqual(movedPoints(detail,0,17),[37,102,150])
  assert.deepEqual(movedPoints(detail,2,p.span/2-151),[20.75,102,p.span/2])
  assert.equal(d.count,1)
  assert.throws(()=>points({...custom,distances:'20; 21; 90'}),e=>e.field==='distances')
  assert.throws(()=>points({...custom,distances:'20; ; 90'}),e=>e.field==='distances')
  assert.throws(()=>points({...custom,distances:'20; 90; 9999'}),e=>e.field==='distances')
  assert.throws(()=>points({layout:'fixed',count:6,spacing:440}),e=>e.field==='spacing')
})

test('purchase code cannot silently diverge from the drilling size, length, plate or mounting system',()=>{
  for(const [type,conflict,field] of [
    ['dowel',{diameter:6},'diameter'],['dowel',{length:25},'length'],['dowel',{manufacturer:''},'manufacturer'],
    ['confirmat',{length:50.1},'length'],['cam',{secondaryCode:'20058'},'secondaryCode'],
    ['hinge',{secondaryCode:'9075080'},'secondaryCode'],['hinge',{offset:7},'offset'],['hinge',{pilotDepth:10},'pilotDepth']
  ]){
    const j=newJoint(type,'Levy',type==='hinge'?'Dvere':'Police',{bi:0,...conflict})
    assert.throws(()=>jointPreview(customProduct(),j),e=>e.field===field,JSON.stringify(conflict))
  }
  const j=newJoint('dowel','Levy','Police',{diameter:6})
  const o=customProduct('cabinet',{joints:[j]})
  assert.ok(issues(o).some(e=>e.blocking&&e.jointId===j.id&&e.field==='diameter'))
  assert.equal(hardware(o,'267.83.230'),0)
  assert.equal(boards(o).flatMap(f=>f.operations).length,0)
  j.code='';j.manufacturer='';j.name='Kolík podle vzorku'
  assert.equal(issues(o).length,0)
  assert.equal(hardware(o,'267.83.230'),0)
  assert.equal(jointPreview(o,j).preview[0].operations[0].diameter,6)
})

test('the 11.1667 mm wardrobe overlay is not clamped; the next leaf needs a cranked arm',()=>{
  const o=customProduct('wardrobe')
  const j=newJoint('hinge','Steny','Dvere',{ai:2,bi:1})
  assert.throws(()=>jointPreview(o,j),e=>{
    assert.match(e.message,/Stojina 3 × Dvířka 2/)
    assert.match(e.message,/11,17 mm.*0,17 mm/)
    assert.equal(e.pair.overlay,11.16666667)
    assert.equal(hingeOptions(e.pair.overlay,e.pair.inset)[0].recipe.secondaryCode,'173H7130')
    return true
  })
  const corrected={...j,...hinge32('71B3590','173H7130')}
  const p=jointPreview(o,corrected)
  assert.equal(p.details[0].tb,3.16666667)
  assert.equal(p.pieces,8)
  const right={...newJoint('hinge','Steny','Dvere',{ai:2,bi:2}),...hinge32('71B3650'),start:164,end:164}
  assert.equal(jointPreview(o,right).details[0].tb,3.33333333)
  assert.equal(jointPreview(o,right).pieces,12)
  const assembly={...o,joints:[corrected,right]}
  assert.equal(issues(assembly).length,0)
  assert.equal(hardware(assembly,'173H7130'),2)
  assert.equal(hardware(assembly,'173H7100'),2)
  const extras=boards(assembly).flatMap(f=>f.hardware).filter(h=>h.accessoryFor)
  assert.equal(extras.reduce((n,h)=>n+h.count,0),12)
  assert.ok(extras.every(h=>!h.jointId&&h.type==='screw'))
})

test('inset Blum plate moves back by door thickness plus 1.5, right hand mirrored and unsafe gap rejected',()=>{
  for(const right of [false,true])for(const code of ['71B3750','71B3790']){
    const a=node('board','S','Bok',{w:18,d:500,h:1000,x:right?518:0})
    const b=node('door','D','Čelo',{w:496,d:18,h:996,x:20,y:482,z:2,hand:right?'right':'left'})
    const o=customProduct('blank',{nodes:[a,b]})
    const j=newJoint('hinge','S','D',hinge32(code))
    const p=jointPreview(o,j),cup=p.preview[1].operations[0]
    assert.equal(p.details[0].tb,5)
    assert.equal(cup.u,right?473.5:22.5)
    assert.equal(p.preview[0].operations[0].u,443.5)
    b.x=right?21.5:18.5
    assert.throws(()=>jointPreview(o,j),/Spára/)
    assert.throws(()=>hinge32(code,'173H7130'),/podložku/)
  }
  assert.equal(requiredGap('71B3590',19,3.16),1)
})

test('both ends of a loose shelf convert together, keep manual operations and leave other repeats alone',()=>{
  const o=preset32('shelves')
  o.nodes.find(n=>n.id==='Police').operations=[{kind:'drill',face:'z-',u:240,v:205,diameter:5,depth:9,id:'manual'}]
  const before=roundTrip(o),d=o.joints.find(j=>j.type==='shelf'),s=solveProduct(o)
  const chosen=activeContacts(o,s,d)[1]
  assert.throws(()=>pairPlan(o,s,d,chosen,'both',new Set(['Pravy']),'dowel'),/odemkněte/)
  const plan=pairPlan(o,s,d,chosen,'both',new Set(),'dowel')
  const draft={...newJoint('dowel'),...plan.targets[0]}
  const p=previewEdits(o,draft,null,plan)
  assert.equal(p.pairs,2);assert.equal(p.count,4);assert.equal(p.holes,8)
  assert.deepEqual(roundTrip(o),before)
  assert.equal(plan.fit.after-plan.fit.before,2)
  const changed=roundTrip({...o,nodes:editedNodes(o,plan),joints:editedJoints(o,draft,plan)})
  const rows=view(changed).features
  assert.equal(rows.Police_0.operations.length,1);assert.equal(rows.Police_1.operations.length,5)
  assert.equal(rows.Police_2.operations.length,1)
  assert.equal(hardware(o,'16181')-hardware(changed,'16181'),4)
  assert.equal(hardware(changed,'267.83.230')-hardware(o,'267.83.230'),4)
  assert.equal(issues(changed).length,0)
  const selected=changed.joints.at(-1),solved=solveProduct(changed)
  const revert=pairPlan(changed,solved,selected,activeContacts(changed,solved,selected)[0],'both',new Set(),'shelf')
  const second={...newJoint('shelf'),...revert.targets[0]}
  assert.equal(previewEdits(changed,second,null,revert).holes,4)
  const back={...changed,nodes:editedNodes(changed,revert),joints:editedJoints(changed,second,revert)}
  assert.equal(hardware(back,'16181'),hardware(o,'16181'))
  assert.equal(hardware(back,'267.83.230'),hardware(o,'267.83.230'))
})

test('wardrobe grid targets survive a changing stride; a removed target stays suspended after reappearance',()=>{
  const o=customProduct('wardrobe'),s=solveProduct(o)
  const j=newJoint('dowel','Steny','Patra')
  const c=jointContacts(o,j,s).find(c=>c.bi===6)
  assignContact(o,s,j,c)
  assert.deepEqual(j.bSlot,{bay:1,shelf:2})
  o.joints=[j]
  o.params.find(p=>p.id==='patra').value=5
  const increased=solveProduct(o)
  assert.equal(index32(increased,j.bSlot),7)
  assert.equal(jointPreview(o,j).details[0].b,'Patra_7')
  o.params.find(p=>p.id==='patra').value=2
  flagMissing32(o,solveProduct(o))
  assert.equal(j.pending32,'bi')
  assert.ok(issues(o).some(e=>e.jointId===j.id))
  assert.equal(hardware(o,j.code),0)
  o.params.find(p=>p.id==='patra').value=5
  assert.ok(issues(o).some(e=>e.message.includes('obnoveném')))
  assert.equal(hardware(o,j.code),0)
  delete j.pending32
  assert.equal(hardware(o,j.code),2)
  identify32(o,solveProduct(o),j,'b',-1)
  assert.equal(j.bSlot,undefined)
})

test('advisory checks cover measured front mass, clearance, plate space and sampled opening, without a false kinematic guarantee',()=>{
  const j=newJoint('hinge','Levy','Dvere',{frontWeight:'10,2',bi:0})
  const o=customProduct('cabinet')
  const review=jointPreview(o,j).details[0].review.join(' ')
  assert.match(review,/10,2 kg/)
  assert.match(review,/Orientačně 3/)
  assert.match(review,/Prověřit počet/)
  assert.throws(()=>jointPreview(o,{...j,frontWeight:'-4'}),e=>e.field==='frontWeight')
  const door=solveProduct(o).items.find(p=>p.key==='Dvere_0')
  o.nodes.push(node('board','Sloup','Překážka',{x:door.x+18,y:door.y+door.d+35,z:door.z,w:90,d:150,h:1000}))
  const result=jointPreview(o,j).details[0].review
  assert.ok(result.some(t=>t.includes('Překážka')&&t.includes('dráha')))
  assert.equal(requiredGap('9073605',22,4.5),1.7)
  assert.equal(requiredGap('9073605',24,7),2.4)
  assert.equal(requiredGap('9073605',25,4),undefined)
  const wide=customProduct('wardrobe')
  const guide=jointPreview(wide,{...j,a:'Steny',ai:0}).details[0].review
  assert.ok(guide.some(t=>t.includes('mimo tabulku')))
})

test('centre of a shared rear upright is computed from each actual half contact',()=>{
  const back=node('back','Zada','Záda',{w:300,d:6,h:700})
  const upright=node('board','Bok','Bok',{x:291,y:6,w:18,d:400,h:700})
  const o=customProduct('blank',{nodes:[back,upright]})
  const d=newJoint('screw','Zada','Bok',{contactCentre:true})
  const preview=jointPreview(o,d)
  assert.equal(preview.preview[0].operations[0].u,295.5)
  assert.equal(preview.preview[1].operations[0].u,4.5)
  assert.throws(()=>jointPreview(o,{...d,contactCentre:false}),/přesahuje/)
})
