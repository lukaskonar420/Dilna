import test from 'node:test'
import assert from 'node:assert/strict'
import {DocumentSession,flatInteraction} from '../app/documents.js'

test('overlapping file dialogs cannot replace edits or block later saves',async()=>{
  let rev=1,warning='',release
  const queue=new DocumentSession(()=>rev,msg=>warning=msg)
  const pending=queue.run('čtení',async current=>{
    await new Promise(resolve=>release=resolve)
    return current()
  })
  assert.equal(await queue.run('uložení',()=>true),false)
  assert.match(warning,/čtení/)
  rev++;release()
  assert.equal(await pending,false)
  await assert.rejects(queue.run('test',async()=>{throw Error('failure')}))
  assert.equal(await queue.run('test',ok=>ok()),true)
})

test('interrupted 2D drag rolls back once and ignores a different pointer',()=>{
  let cancelled=0,capture=null
  const host={setPointerCapture(id){capture=id},hasPointerCapture(id){return id===capture},releasePointerCapture(){capture=null}}
  const state=flatInteraction(()=>cancelled++)
  const e={pointerId:8}
  assert(state.begin(host,e))
  assert(!state.end({pointerId:9}))
  assert(!state.cancel({pointerId:9}))
  state.cancel()
  state.cancel(e)
  assert.equal(cancelled,1)
  assert.equal(capture,null)
  assert(state.begin(host,e))
  assert(state.end(e))
  assert(!state.cancel(e))
})
