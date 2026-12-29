import {call} from './native.js'
import {kitchen,wardrobe,design} from './catalog.js'
import {check} from './project.js'
import {model} from './meshes.js'
import * as T from 'three'
import {$} from './ui.js'

async function thumbs(cat){
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
  renderer.setSize(230,160)
  const camera=new T.OrthographicCamera(-1.44,1.44,1,-1,.01,100)
  camera.position.set(3.2,2.4,5)
  camera.lookAt(0,0,0)
  for(const item of Object.values(cat).filter(i=>i.kind==='models')){
    const scene=new T.Scene()
    const {group,size}=await model(item.id,null,cat)
    const mesh=group.clone(),factor=1.6/Math.max(size.x/1.2,size.y,size.z)
    mesh.scale.setScalar(factor)
    mesh.position.copy(size).multiplyScalar(-factor/2)
    const sun=new T.DirectionalLight(0xffefd8,2.8)
    sun.position.set(3,5,4)
    scene.add(mesh,sun,new T.HemisphereLight(0xffffff,0xe8e5e0,2.1))
    renderer.render(scene,camera)
    await call('thumb',{id:item.id,image:renderer.domElement.toDataURL().split(',')[1]})
  }
  renderer.dispose()
}
export async function run(ctx){
  const {view,cat,lib,load,action,runRender,save,output,build,pick,state,start,insert,delay}=ctx
  const inspect=async name=>{await view.ready();await delay(850);check(await call('inspect',name),'snímek')}
  const checkMode=await call('checkMode')
  if(checkMode==='endurance32')return (await import('./soak20.js')).endurance32(ctx)
  if(checkMode==='catalogue32')return (await import('./catalogueCheck32.js')).checkCatalogue32(ctx)
  if(checkMode==='order32'||checkMode==='references32')return (await import('./orderCheck32.js')).checkOrder32(ctx,checkMode)
  if(checkMode==='professional')return (await import('./professionalCheck31.js')).checkProfessional(ctx)
  if(checkMode==='production')return (await import('./productionCheck30.js')).checkProduction(ctx)
  if(checkMode==='builder')return (await import('./builderCheck.js')).checkBuilder(ctx)
  if(checkMode==='templates')return (await import('./templateCheck.js')).checkTemplates(ctx)
  if(checkMode==='rendering')return (await import('./renderCheck.js')).checkRendering(ctx)
  if(checkMode==='studio')return (await import('./studioCheck.js')).checkStudio(ctx)
  if(checkMode==='soak')return (await import('./soak20.js')).checkSoak(ctx)
  if(checkMode==='workbench')return (await import('./workbenchCheck.js')).checkWorkbench(ctx)
  if(checkMode==='motion')return (await import('./motionCheck.js')).checkMotion(ctx)
  if(checkMode==='benchmark')return (await import('./benchmark.js')).benchmark(ctx)
  if(['kits','verifykits'].includes(checkMode))return (await import('./kitcheck.js')).makeKits(ctx,checkMode==='kits')
  if(checkMode==='stability')return (await import('./stress.js')).stability(ctx)
  if(checkMode==='smooth')return (await import('./smooth.js')).run(ctx)
  if(checkMode==='thumbs'){await thumbs(cat);return call('finish',{ok:true})}
  console.log('READY '+checkMode)
  await inspect('editor')
  check(state().issues.length===0,'Kolize v ukázce')
  if(checkMode==='advanced')return (await import('./advancedcheck.js')).advancedCheck({...ctx,inspect})
  if(checkMode==='tour')return (await import('./scenarios.js')).tour({...ctx,inspect})
  if(checkMode==='examples'){
    await action('examples')
    const dlg=$('examples'),buttons=Array.from(dlg.querySelectorAll('[data-demo]'))
    check(dlg.open&&buttons.length===22&&buttons.some(b=>b.dataset.demo==='dvojice')&&buttons.some(b=>b.dataset.demo==='seststran'),'Výběr projektů')
    await inspect('examples')
    check([...dlg.querySelectorAll('img')].every(x=>x.complete&&x.naturalWidth>700),'Náhledy projektů')
    for(const {dataset:{demo}} of buttons){
      const old=state().p
      if(!dlg.open)await action('examples')
      dlg.querySelector('[data-demo="'+demo+'"]').click()
      await dlg.loadingProject
      await view.ready()
      const doc=state().p
      check(!dlg.open&&doc!==old&&doc.objects.length,'Otevření ukázky '+demo+' · '+$('toast').textContent)
      if(demo==='workshop'){
        const [bench,plate]=doc.objects
        check(bench.h+plate.h===910&&plate.support.ids[0]===bench.id,'Hoblice')
        await inspect('workshop')
      }
    }
    for(let i=0;i<2;i++){
      await action('examples')
      dlg.querySelector('.primary').click()
      for(let j=0;j<90&&dlg.open;j++)await delay(50)
      const imported=lib.data.templates.filter(t=>t.id.startsWith('v1-studio-'))
      check(!dlg.open&&imported.length===21&&lib.data.schemes.length>=3,'Knihovna ukázek')
    }
    for(let i=0;i<2;i++){
      await action('examples')
      dlg.querySelector('[data-shop31]').click()
      for(let j=0;j<90&&dlg.open;j++)await delay(50)
      const imported=lib.data.templates.filter(t=>t.id.startsWith('pro31-'))
      check(!dlg.open&&imported.length===7,'Import výrobních šablon bez duplicit')
    }
    return call('finish',{ok:true,projects:buttons.length,presets:21,shop:7})
  }
  if(checkMode==='gallery'){
    await action('catalogue')
    const dlg=$('catalogue')
    const tiles=()=>dlg.querySelectorAll('.tile')
    check(tiles().length>=195,'Katalog')
    dlg.querySelector('input').value='konferen'
    dlg.querySelector('input').dispatchEvent(new Event('input'))
    check(tiles().length>=2,'Hledání')
    dlg.querySelector('input').value=''
    dlg.querySelector('input').dispatchEvent(new Event('input'))
    const buttons=[...dlg.querySelectorAll('.categories button')]
    buttons.find(b=>b.textContent.includes('Sezení')).click()
    await inspect('catalogue')
    dlg.querySelector('.primary').click()
    check(state().p.objects.at(-1).template==='diningChair','Vložení židle')
    await action('isolate');await inspect('chair')
    return call('finish',{ok:true})
  }
  if(checkMode==='look')return call('finish',{ok:true})
  const p=state().p
  if(checkMode==='render'||checkMode==='final'){
    await action('3d')
    pick(null)
    await action('camera:interior')
    Object.assign(p.render,{ceiling:true,light:190,sun:2.4,ambient:.65,azimuth:18,altitude:26,exposure:-.15})
    await delay(350)
    if(checkMode==='render'){
      Object.assign(p.render,{width:720,height:480,samples:6})
    }else Object.assign(p.render,{width:1600,height:1050,samples:48})
    const end=new Promise((ok,fail)=>window.addEventListener('renderEnd',e=>e.detail.kind==='rendered'?ok():fail(Error(e.detail.msg)),{once:true}))
    console.log('RENDER')
    await runRender('png',checkMode==='render'?'kitchen-test':'Kuchyně L – Cycles')
    if(checkMode==='final')await call('sample',{i:0,project:p})
    await end
    return call('finish',{ok:true})
  }
  await call('resize',[1280,720]);await inspect('notebook')
  await call('resize',[1550,910])
  const field=(k,v)=>{
    const el=document.querySelector('[data-field="'+k+'"]')
    check(el,'Chybí pole '+k)
    el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}))
  }
  field('o.w',600)
  check(state().p.objects[0].w===600,'Nastavení šířky')
  await action('undo');check(state().p.objects[0].w===800,'Zpět')
  await action('redo');check(state().p.objects[0].w===600,'Znovu')
  await action('undo')
  await action('room')
  await inspect('plan')
  await action('simple');await action('3d')
  await inspect('scene')
  await save(true)
  await load('recent','0')
  check(JSON.stringify(p.objects)===JSON.stringify(state().p.objects),'Uložit a otevřít')
  await view.ready()
  for(const ext of ['pdf','glb','stl','obj','png']){
    console.log('EXPORT '+ext)
    await output(ext)
  }
  const dxf=await call('checkDXF')
  check(dxf.length===4&&dxf[1][0]===600,'DXF')
  const projects=[kitchen(cat),wardrobe(),await design(build)]
  for(let i=0;i<projects.length;i++){
    const project=projects[i]
    start(project,[project.objects[0].id])
    await call('sample',{i,project})
    if(i===1){await action('3d');await inspect('wardrobe')}
    if(i===2){
      await action('editCAD');await inspect('sketch')
      await action('build');await inspect('cad')
      await output('step')
    }
  }
  await call('finish',{ok:true,projects:projects.map(x=>x.title),calls:view.renderer.info.render.calls})
}
