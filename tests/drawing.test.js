import test from 'node:test'
import assert from 'node:assert/strict'
import {project} from '../app/project.js'
import {create} from '../app/furniture.js'
import {renderSheet,sheetObject} from '../app/drawing.js'

// One-object DOM adapter: replacing a row or reparsing a whole sheet is a
// failure for all of the selection, move and cancel operations below.
function sheet(){
  const attributes=()=>({
    attrs:{},setAttribute(k,v){this.attrs[k]=String(v)},
    hasAttribute(k){return k in this.attrs},removeAttribute(k){delete this.attrs[k]}
  })
  const geometry={...attributes(),insertAdjacentHTML(where,label){this.label=label}}
  geometry.lastElementChild={remove(){delete geometry.label}}
  const node={...attributes(),firstElementChild:geometry,nextElementSibling:null}
  const layer={children:[node],firstElementChild:node}
  const dims={}
  const host={
    querySelector(q){return q==='.sheetObjects'?layer:dims},
    set innerHTML(markup){
      assert(!this.firstElementChild,'Unexpected sheet replacement')
      const row=markup.match(/<g data-id="([^"]+)"[^>]*><g>/)
      assert(row,'Geometry wrapper missing')
      node.dataset={id:row[1]}
      this.firstElementChild={querySelector:this.querySelector}
    }
  }
  return {host,node,geometry}
}

for(const mode of ['plan','front'])test('live '+mode+' keeps SVG paths through selection, drag, cancel, move and undo',()=>{
  const {host,node,geometry}=sheet()
  const p=project(),o=create('drawers',{x:40,y:120,z:0})
  p.objects=[o]
  const draw=(doc,ids)=>renderSheet(host,doc,mode,ids,{mini:false,dimensions:true})
  draw(p,[])
  assert.equal(sheetObject(host,o.id),node)
  draw(p,[o.id])
  assert.equal(node.attrs.stroke,'#f3b774')
  if(mode==='plan')assert.match(geometry.label,/ × /)
  node.setAttribute('transform','translate(5 10)')
  draw(p,[o.id])
  assert(!node.hasAttribute('transform'))
  node.setAttribute('transform','translate(10 40)')
  const q={...p,objects:[{...structuredClone(o),x:50,y:160,z:70}]}
  draw(q,[o.id])
  assert(!node.hasAttribute('transform'))
  assert.equal(geometry.attrs.transform,mode==='plan'?'translate(10 40)':'translate(10 -70)')
  const next={...p,objects:[{...q.objects[0],x:65}]}
  draw(next,[])
  assert.equal(geometry.attrs.transform,mode==='plan'?'translate(25 40)':'translate(25 -70)')
  assert.equal(node.attrs.stroke,'#d6dbe0')
  assert(!geometry.label)
  draw(p,[])
  assert(!geometry.hasAttribute('transform'))
  assert.equal(sheetObject(host,o.id),node)
})
