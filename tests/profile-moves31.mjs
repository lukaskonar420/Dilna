import assert from 'node:assert/strict'
import {History,project,copy} from '../app/project.js'
import {validate} from '../app/furniture.js'
import {customProduct} from '../app/builder-model.js'
import {newJoint} from '../app/joints31.js'

const doc=project(14000,9600)
for(let i=0;i<60;i++){
  const o=customProduct('shelves',{x:40+i%10*1250,y:100+Math.floor(i/10)*1000,joints:[]})
  o.params[0].value=8
  for(const a of ['Levy','Pravy'])for(const b of ['Dno','Horni','Police'])
    o.joints.push(newJoint(i%3?'dowel':'cam',a,b))
  doc.objects.push(o)
}
const sample=func=>{
  const h=new History(copy(doc),validate),times=[]
  for(let i=0;i<112;i++){
    const item={...h.p.objects[0],x:100+i}
    const start=performance.now()
    func(h,item)
    if(i>11)times.push(performance.now()-start)
  }
  times.sort((a,b)=>a-b)
  return {h,p50:times[49],p95:times[94],max:times.at(-1)}
}
const baseline=sample((h,item)=>h.run('Přesun',doc=>{doc.objects[0].x=item.x}))
const optimized=sample((h,item)=>h.reposition('Přesun',[item]))
assert.deepEqual(optimized.h.p,baseline.h.p)
for(let i=0;i<80;i++){
  baseline.h.move();optimized.h.move()
  assert.deepEqual(optimized.h.p,baseline.h.p)
}
const report=({p50,p95,max})=>({p50,p95,max})
console.log(JSON.stringify({reference:report(baseline),reposition:report(optimized),iterations:100,undo:80}))
