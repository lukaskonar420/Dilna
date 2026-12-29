import test from 'node:test'
import assert from 'node:assert/strict'
import {History,project,check} from '../app/project.js'
test('undo, redo, branch and rejected transaction',()=>{
  let h=new History(project(),p=>check(p.room.height>0,'výška'))
  for(let i=1;i<=5;i++) h.run('výška',p=>p.room.height=i*1000)
  h.move(); h.move()
  assert.equal(h.p.room.height,3000)
  h.move(true)
  assert.equal(h.p.room.height,4000)
  assert.throws(()=>h.run('x',p=>p.room.height=-1))
  assert.equal(h.p.room.height,4000)
  h.run('x',p=>p.room.height=2400)
  assert.equal(h.future.length,0)
})
