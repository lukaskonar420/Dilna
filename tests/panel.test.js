import test from 'node:test'
import assert from 'node:assert/strict'
import {poseOnly,patchPose} from '../app/dom.js'
import {bindCardDrag} from '../app/panelDrag.js'
import {create} from '../app/furniture.js'

test('position-only refresh updates live and default values without replacing controls',()=>{
  const base=create('sink')
  const controls=Object.fromEntries(['x','y','z','angle'].map(k=>[k,{value:String(base[k]),defaultValue:String(base[k])}]))
  const host={querySelector(q){return controls[q.match(/o\.(\w+)/)[1]]}}
  const moved={...structuredClone(base),x:144.20374,y:-14,z:90,angle:180}
  assert(patchPose(host,base,moved))
  assert.deepEqual(Object.values(controls).map(c=>c.value),['144.204','-14','90','180'])
  assert(Object.values(controls).every(c=>c.value===c.defaultValue))
  assert(patchPose(host,moved,base))
  for(const key of Object.keys(controls))assert.equal(controls[key].value,String(base[key]))
  for(const patch of [{front:'black'},{id:'other'},{wall:{i:1}},{link:{id:'b'}},{parts:{left:{mat:'oak'}}},{name:'Nové jméno'},{d:401}]){
    assert(!poseOnly({...base,...patch},moved))
    assert(!patchPose(host,base,{...moved,...patch}))
  }
})

function dragFixture(){
  const cards=new EventTarget(),win=new EventTarget(),doc=new EventTarget()
  const ghosts=new Set(),drops=[]
  const card={title:'Vysoká skříň',dataset:{key:'2'},isConnected:true,
    setPointerCapture(id){this.id=id},releasePointerCapture(){delete this.id},hasPointerCapture(id){return id===this.id}}
  cards.closest=()=>card
  cards.ownerDocument=doc
  doc.defaultView=win
  win.innerWidth=1320;win.innerHeight=880
  doc.body={append(node){ghosts.add(node)}}
  doc.createElement=()=>({setAttribute(){},style:{},remove(){ghosts.delete(this)}})
  doc.elementFromPoint=x=>({closest:s=>s==='#workspace'&&x>=230})
  bindCardDrag(cards,(key,e)=>drops.push([key,e.clientX,e.clientY,e.shiftKey]))
  function send(type,x=30,options={}){
    const target=['pointerdown','click'].includes(type)?cards:type==='blur'?win:doc
    const event=Object.assign(new Event(type,{cancelable:true}),
      {button:0,buttons:1,detail:1,isPrimary:true,pointerId:10,clientX:x,clientY:100,shiftKey:false,...options})
    return target.dispatchEvent(event)
  }
  return {send,ghosts,drops,card}
}

test('library pointer capture keeps ordinary click and keyboard activation, prevents double insertion',()=>{
  const {send,ghosts,drops,card}=dragFixture()
  send('pointerdown');send('pointermove',34);send('pointerup',34)
  assert(send('click'))
  assert(!drops.length&&!ghosts.size)
  send('pointerdown');send('pointermove',441);send('pointermove',450)
  assert.equal(ghosts.size,1)
  assert.equal([...ghosts][0].textContent,card.title)
  send('pointerup',458,{shiftKey:true})
  assert.equal(ghosts.size,0)
  assert(!card.hasPointerCapture(10))
  assert.deepEqual(drops,[[2,458,100,true]])
  assert(!send('click'))
  assert(send('click',30,{detail:0}))
  send('pointerdown');send('pointerup')
  assert(send('click'))
  send('pointerdown');send('keydown',30,{key:'Escape'});send('pointerup')
  assert(!send('click'))
})

test('interrupted library drags release the pointer, discard the preview and never insert',()=>{
  for(const cancel of ['pointercancel','lostpointercapture','blur','visibilitychange','keydown','pointerup']){
    const {send,ghosts,drops,card}=dragFixture()
    send('pointerdown');send('pointermove',461)
    send('pointerup',461,{pointerId:45})
    assert.equal(ghosts.size,1)
    send(cancel,50,{key:'Escape'})
    assert(!ghosts.size&&!card.hasPointerCapture(10))
    send('pointerup',460)
    assert.equal(drops.length,0,cancel)
    assert(!send('click'))
  }
})
