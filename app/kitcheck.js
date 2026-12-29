import * as T from 'three'
import {templates,create,pieces} from './furniture.js'
import {Factory,dispose} from './meshes.js'
import {call} from './native.js'
import {check} from './project.js'
import {blueprint} from './drawing.js'

export async function makeKits({view,cat,state},save){
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
  const canvas=renderer.domElement
  renderer.setSize(252,180)
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.02
  const scene=new T.Scene()
  const light=new T.DirectionalLight(0xfff1de,2.24)
  light.position.set(-2.8,5,4.6)
  const rim=new T.DirectionalLight(0xdcedff,.65)
  rim.position.set(1,2,-3)
  scene.add(light,rim,new T.HemisphereLight(0xfffbf5,0xded3ce,1.12))
  scene.environment=view.scene.environment
  scene.environmentIntensity=.32
  const factory=new Factory(cat,()=>{})
  const p={...state().p,objects:[]}
  factory.p=p
  const camera=new T.OrthographicCamera(-1.4,1.4,1,-1,.01,100)
  camera.position.set(3.2,2.6,5.4)
  camera.lookAt(0,0,0)
  camera.updateMatrixWorld()
  let parts=0
  for(const entry of templates){
    const o=create(entry.id)
    p.objects=[o]
    for(const mode of ['plan','front'])check(!/undefined|NaN|Infinity/.test(blueprint(p,mode)),o.name+' výkres')
    o.z=0
    const model=factory.object(o)
    const list=pieces(o)
    parts+=list.length
    check(model.children[0].children.length>=list.length&&list.length,o.name+' počet dílů')
    for(const b of list)check(cat[b.mat],o.name+' materiál '+b.mat)
    await Promise.all([...factory.materials.values()].map(m=>m.ready))
    const b=new T.Box3().setFromObject(model)
    const center=b.getCenter(new T.Vector3())
    const size=b.applyMatrix4(camera.matrixWorldInverse).getSize(new T.Vector3())
    const s=1.88/Math.max(size.x/1.4,size.y)
    check(s>0&&Number.isFinite(s),o.name+' rozměry')
    model.scale.setScalar(s)
    model.position.copy(center).multiplyScalar(-s)
    scene.add(model)
    renderer.render(scene,camera)
    if(save)await call('thumb',{id:'kit-'+o.template,image:canvas.toDataURL().split(',')[1]})
    scene.remove(model)
    dispose(model)
  }
  renderer.dispose()
  return call('finish',{ok:true,templates:templates.length,parts})
}
