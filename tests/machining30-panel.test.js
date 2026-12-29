import test from 'node:test'
import assert from 'node:assert/strict'
import {customProduct,node,solveProduct} from '../app/builder-model.js'
import {pieces} from '../app/furniture.js'
import {builderFeatures} from '../app/production30.js'
import {mountMachining,faceLabels} from '../app/machining30.js'

// Exercise the real panel callbacks, including disposal and a complete
// remount on each successful transaction. The host has no layout or camera.
function editor(t,props={},tab='machining'){
  const o=customProduct('blank',{nodes:[node('board','Part','Dílec',{w:600,d:400,h:18,...props})]})
  const undo=[],statuses=[]
  const pending=new Map()
  let serial=0,dispose,active,root,featureMap,lastKey
  const request=globalThis.requestAnimationFrame,cancel=globalThis.cancelAnimationFrame
  globalThis.requestAnimationFrame=run=>{pending.set(++serial,run);return serial}
  globalThis.cancelAnimationFrame=key=>pending.delete(key)
  t.after(()=>{
    dispose?.()
    if(request)globalThis.requestAnimationFrame=request
    else delete globalThis.requestAnimationFrame
    if(cancel)globalThis.cancelAnimationFrame=cancel
    else delete globalThis.cancelAnimationFrame
  })
  const status=(msg,err)=>statuses.push({msg,err})
  function render(hit){
    dispose?.()
    const callbacks=new Map(),outputs=new Map()
    root={
      querySelectorAll(){return []},
      querySelector(key){
        if(key==='[data-mkey]:disabled')return null
        if(!outputs.has(key))outputs.set(key,{})
        return outputs.get(key)
      },
      addEventListener(name,fn,{signal}){
        callbacks.set(name,fn)
        signal.addEventListener('abort',()=>callbacks.delete(name))
      },
      fire(name,target){
        callbacks.get(name)?.({target,stopPropagation(){},preventDefault(){}})
        for(const [id,fn] of pending){pending.delete(id);fn()}
      }
    }
    const solution=solveProduct(o)
    const list=pieces(o,{solution})
    featureMap=builderFeatures(o,list,solution)
    active=list.find(b=>b.key===(hit?.key||lastKey))||list[0]
    lastKey=active.key
    const item=solution.items.find(i=>i.i===active.instance)
    const change=fn=>{
      const before=structuredClone(o)
      fn()
      try{
        const next=solveProduct(o)
        builderFeatures(o,pieces(o,{solution:next}),next)
      }catch(error){Object.assign(o,before);render();throw error}
      undo.push(before)
      render()
    }
    const changePiece=key=>render({key})
    const changeTab=(next,operation)=>{tab=next;render({key:lastKey,operation})}
    dispose=mountMachining({firstElementChild:root},{o,item,node:item.node,piece:active,pieces:list,tab,hit,
      features:featureMap[active.key],change,changePiece,changeTab,status})
  }
  render()
  const trigger=(name,value)=>root.fire('click',{closest:selector=>selector==='['+name+']'?{dataset:{[name.slice(5)]:value}}:name!=='data-mact'&&selector==='svg'?{}:null})
  return {
    o,undo,statuses,render,
    text:(mkey,value)=>root.fire('input',{dataset:{mkey},value:String(value),tagName:'INPUT',type:'text'}),
    select:(mkey,value)=>root.fire('change',{dataset:{mkey},value,tagName:'SELECT'}),
    tick:(mkey,checked)=>root.fire('change',{dataset:{mkey},checked,tagName:'INPUT',type:'checkbox'}),
    command:cmd=>trigger('data-mact',cmd),
    edge:id=>trigger('data-medge',id),
    op:index=>trigger('data-mop',String(index)),
    pick:(face,u,v,extra={})=>render({key:lastKey,face,u,v,...extra}),
    tab:next=>{tab=next;render()},
    get root(){return root},
    get markup(){return root.innerHTML},
    get output(){return root.querySelector('.mcMessage').textContent},
    get features(){return featureMap[lastKey]}
  }
}

test('all six picked 3D points survive the mirrored form and commit to the correct setup',t=>{
  const view=editor(t,{flip:true})
  for(const [i,face] of Object.keys(faceLabels).entries()){
    if(i)view.command('new')
    view.pick(face,30+i,9)
    view.text('diameter','4,5')
    view.text('depth','min(8;T/2)')
    const old=view.root
    view.command('save')
    assert.equal(view.undo.length,i+1,view.output)
    const op=view.features.operations[i]
    assert.deepEqual([op.face,op.u,op.v,op.depth,op.diameter],[face,30+i,9,8,4.5])
    assert.equal(view.undo[i].nodes[0].operations?.length||0,i)
    old.fire('input',{dataset:{mkey:'depth'},value:'100'})
    assert.equal(view.features.operations[i].depth,8)
  }
  assert.equal(view.statuses.length,0)
  view.pick('z+',0,0,{operation:view.features.operations[0].id})
  view.tick('through',true)
  view.command('save')
  assert.equal(view.features.operations[0].depth,600)
  assert.equal(view.features.operations.length,6)
})

test('draft edits remain local, including invalid input, duplication and repeated rollbacks',t=>{
  const view=editor(t)
  view.text('diameter','8')
  view.text('depth','99')
  assert.match(view.output,/Slepá/)
  view.command('save')
  assert.equal(view.undo.length,0)
  assert.equal(view.o.nodes[0].operations,undefined)
  view.text('depth','6')
  view.command('save')
  view.command('duplicate')
  view.command('save')
  assert.equal(view.undo.length,1)
  assert.equal(view.features.operations.length,1)
  view.text('u','80')
  view.command('save')
  assert.equal(view.features.operations.length,2)
  assert.notEqual(view.features.operations[0].id,view.features.operations[1].id)
  view.op(0)
  view.command('delete')
  assert.equal(view.features.operations.length,1)
  assert.equal(view.features.operations[0].u,80)
  const repeated=editor(t,{w:'600-200*i',count:3})
  repeated.text('u','420')
  repeated.command('save')
  assert.equal(repeated.undo.length,0)
  assert.equal(repeated.features.operations.length,0)
  assert.match(repeated.statuses.at(-1).msg,/přesahuje/)
})

test('edge picks, supplier code, independent allowances and unbanding survive remounts',t=>{
  const view=editor(t,{flip:true},'bands')
  view.edge('x+')
  view.tick('enabled',true)
  view.text('code','0182')
  view.text('decor','Dub')
  view.text('width','h+5')
  view.text('trim','1,5')
  view.text('allowance','15')
  view.command('save')
  assert.equal(view.features.bands.length,1,view.output)
  assert.equal(view.features.bands[0].edge,'x+')
  assert.equal(view.o.nodes[0].bands[0].edge,'x-')
  assert.equal(view.features.bands[0].code,'0182')
  assert.equal(view.features.bands[0].length,415)
  assert.equal(view.features.rough.w,600.5)
  view.command('all')
  assert.equal(view.features.bands.length,4)
  assert.equal(view.features.rough.d,401)
  view.pick('z+',10,12,{edge:'y-'})
  view.tick('enabled',false)
  view.command('save')
  assert.equal(view.features.bands.length,3)
  assert.equal(view.features.rough.d,402)
  view.command('delete')
  assert.equal(view.features.rough.d,400.5)
})

test('drawer hardware template copies keep independent holes, target and relative formulas',t=>{
  const view=editor(t,{kind:'drawer',h:150,d:450,face:18},'hardware')
  view.select('$piece','Part_0_front')
  view.select('type','handle')
  view.pick('y+',100,50)
  view.text('holes.0.stepU','W/10')
  view.text('holes.0.diameter',5)
  view.command('template')
  assert.equal(view.o.drillTemplates.length,1)
  view.command('save')
  assert.equal(view.features.hardware.length,1,view.output)
  assert.deepEqual(view.features.operations.map(op=>[op.u,op.v]),[[100,50],[190,50]])
  view.command('loadTemplate')
  view.pick('y+',100,120)
  view.text('holes.0.diameter',4)
  view.command('save')
  assert.equal(view.features.hardware.length,2)
  assert.equal(view.o.drillTemplates[0].holes[0].diameter,5)
  assert.equal(view.features.operations[3].diameter,4)
  assert.equal(view.features.operations[3].v,120)
  view.tab('machining')
  view.op(0)
  assert.match(view.markup,/data-mkey="holes.0.diameter"/)
  view.select('$piece','Part_0_s1')
  assert.equal(view.features.hardware.length,0)
  view.select('type','dowel')
  view.text('holes.0.diameter',5)
  view.text('holes.0.depth',6)
  view.command('save')
  assert.equal(view.features.hardware.length,1)
  assert.equal(view.features.operations[0].fitting,0)
  view.command('new')
  view.op(0)
  view.command('noHoles')
  view.command('save')
  assert.equal(view.features.operations.length,0)
  assert.equal(view.o.nodes[0].hardware.at(-1).target,'s1')
})

test('polygon drawing collects 3D picks once and preserves user values when the view is repainted',t=>{
  const view=editor(t)
  view.select('kind','contour')
  view.command('draw')
  for(const [u,v] of [[10,10],[200,10],[240,120],[20,110]])view.pick('z-',u,v)
  view.command('draw')
  view.select('side','outer')
  view.command('save')
  const op=view.features.operations[0]
  assert.equal(op.side,'outer')
  assert.equal(op.face,'z-')
  assert.deepEqual(op.points,[[10,10],[200,10],[240,120],[20,110]])
  view.command('midpoint:1')
  view.command('save')
  assert.deepEqual(view.features.operations[0].points[2],[220,65])
  assert.equal(view.features.operations.length,1)
  view.command('new')
  view.select('kind','round')
  view.pick('z-',50,0,{edge:'y-'})
  view.text('radius','3')
  view.command('save')
  assert.equal(view.features.operations[1].edge,'y-')
  assert.equal(view.features.operations[1].radius,3)
})

test('a drill-only template inserts a parametric System 32 row without purchasing fictitious hardware',t=>{
  const view=editor(t,{},'hardware')
  view.select('type','system32')
  view.text('u','w/2')
  view.text('v',37)
  view.text('holes.0.u','-20')
  view.text('holes.0.diameter',5)
  view.text('holes.0.depth',8)
  view.command('template')
  view.command('drillsOnly')
  assert.equal(view.features.hardware.length,0)
  assert.deepEqual(view.features.operations.map(op=>op.v),[37,69,101,133])
  assert.equal(view.features.operations[0].u,280)
  view.o.nodes[0].w=800
  view.render()
  assert.equal(view.features.operations[0].u,380)
  view.command('dropTemplate')
  assert.deepEqual(view.o.drillTemplates,[])
  assert.equal(view.features.operations.length,4)
})

test('changing setup manually recalculates untouched defaults on a narrow edge',t=>{
  const view=editor(t)
  view.select('face','x+')
  view.command('save')
  assert.equal(view.features.operations.length,1,view.output)
  assert.equal(view.features.operations[0].u,200)
  assert.equal(view.features.operations[0].v,9)
})
