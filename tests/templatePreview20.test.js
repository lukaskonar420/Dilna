import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {create} from '../app/furniture.js'

// Use the real mesh factory and Three.js transforms. Only the GPU and browser
// image encoder are stubs. The desktop templates check compares real images.
const three=new URL('../app/three/build/three.module.js',import.meta.url).href
const preview=new URL('../app/templatePreview.js',import.meta.url).href
const mock='data:text/javascript,'+encodeURIComponent(
  'export * from '+JSON.stringify(three)+';export const WebGLRenderer=globalThis.FakeRenderer'
)
registerHooks({resolve(name,context,next){
  if(name==='three')return {url:context.parentURL===preview?mock:three,shortCircuit:true}
  if(name.startsWith('three/addons/'))return {url:new URL('../app/three/examples/jsm/'+name.slice(13),import.meta.url).href,shortCircuit:true}
  return next(name,context)
}})

test('thumbnail batches recover from a reset during shader compilation and preserve WebP quality',async t=>{
  let contexts=0,released=0,rendered=0,cleared=0,scheduled,roomMesh
  let roomDisposals=0,previewDisposals=0
  const setTimer=setTimeout
  t.mock.method(globalThis,'setTimeout',(fn,ms)=>ms===15000?(scheduled=fn):setTimer(fn,ms))
  const result='data:image/webp;base64,QQ=='
  globalThis.FileReader=class{
    readAsDataURL(blob){this.result=blob;queueMicrotask(()=>this.onload())}
  }
  globalThis.FakeRenderer=class{
    constructor(options){
      assert.deepEqual(options,{alpha:true,antialias:true,preserveDrawingBuffer:false})
      contexts++
      this.renderLists={dispose:()=>cleared++}
      this.domElement=Object.assign(new EventTarget(),{toBlob:(done,type,quality)=>{
        assert.equal(type,'image/webp')
        assert.equal(quality,.9)
        queueMicrotask(()=>done(result))
      }})
    }
    setSize(w,h){assert.deepEqual([w,h],[384,256])}
    getContext(){return {isContextLost:()=>!!this.lost}}
    async compileAsync(scene){
      assert.ok(scene.children[0].children.length)
      if(contexts===1){
        this.lost=true
        this.domElement.dispatchEvent(new Event('webglcontextlost'))
        await new Promise(()=>{})
      }
      this.ready=true
    }
    render(scene){
      assert.ok(this.ready)
      rendered++
      if(roomMesh){
        const mesh=scene.getObjectByProperty('isMesh',true)
        assert.notEqual(mesh.geometry,roomMesh.geometry)
        assert.equal(mesh.geometry.attributes.position.array,roomMesh.geometry.attributes.position.array)
        assert.notEqual(mesh.material,roomMesh.material)
        assert.notEqual(mesh.material.map,roomMesh.material.map)
        assert.equal(mesh.material.map.image,roomMesh.material.map.image)
        for(const resource of [mesh.geometry,mesh.material,mesh.material.map])
          resource.addEventListener('dispose',()=>previewDisposals++)
      }
    }
    dispose(){released++}
    forceContextLoss(){assert.ok(!this.lost)}
  }
  t.after(()=>{delete globalThis.FakeRenderer;delete globalThis.FileReader})
  const {thumbnail}=await import(preview)
  const cat={chalk:{name:'Bílá'}},entry={item:create('drawers')}
  const first=thumbnail(entry,cat)
  assert.equal(first,thumbnail(entry,cat))
  await assert.rejects(first,/přerušeno/)
  assert.equal(await thumbnail(entry,cat),result)
  assert.equal(await thumbnail(entry,cat),result)
  assert.equal(await thumbnail(entry,cat,()=>false),null)
  const {Factory,dispose}=await import('../app/meshes.js')
  const {Texture}=await import('three')
  const drawing='v 0 0 0\nv 1 1 0\nv 1 0 1\nf 1 2 3\n'
  const asset={ext:'obj',data:'data:text/plain;base64,'+btoa(drawing)}
  const item={type:'model',asset:'m',x:0,y:0,z:0,w:100,d:100,h:100,angle:0}
  const room=new Factory(cat,()=>{})
  room.p={assets:{m:asset},materials:{}}
  const model=room.object(item)
  await model.promise
  roomMesh=model.getObjectByProperty('isMesh',true)
  roomMesh.material.map=new Texture({width:1,height:1})
  for(const resource of [roomMesh.geometry,roomMesh.material,roomMesh.material.map])
    resource.addEventListener('dispose',()=>roomDisposals++)
  assert.equal(await thumbnail({item,assets:room.p.assets},cat),result)
  scheduled()
  assert.deepEqual([contexts,released,rendered,cleared],[2,2,3,4])
  assert.deepEqual([roomDisposals,previewDisposals],[0,3])
  dispose(model)
  room.dispose()
  await Promise.resolve()
  assert.equal(roomDisposals,3)
})
