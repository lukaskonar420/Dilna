import {call} from './native.js'
import {project,check} from './project.js'
import {pieces} from './furniture.js'
import {presets} from './builder-presets.js'

// Exercise the real editor, including re-rendering and history. Synthetic
// events have no Windows capture token, so skip capture only for the test id.
async function precisionCheck({dialog,get,click,field,delay}){
  const read=k=>get('[data-k="'+k+'"]').value
  const verify=()=>check(!get('[data-b="save"]').disabled,get('.bcStatus').textContent)
  const count=sel=>dialog().querySelectorAll(sel).length
  const press=(key,opts={})=>get('.bcCanvas').dispatchEvent(new KeyboardEvent('keydown',{key,...opts,bubbles:true,cancelable:true}))
  const stroke=(target,a,b,aborted=false)=>{
    const canvas=get('.bcCanvas'),svg=get('.bcCanvas svg')
    const matrix=svg.getScreenCTM(),id=16724
    const capture=canvas.setPointerCapture
    canvas.setPointerCapture=token=>{if(token!==id)capture.call(canvas,token)}
    const send=(host,type,[x,y])=>{
      const p=new DOMPoint(x,y).matrixTransform(matrix)
      host.dispatchEvent(new PointerEvent('pointer'+type,{clientX:p.x,clientY:p.y,pointerId:id,
        buttons:type==='up'?0:1,button:0,pointerType:'mouse',shiftKey:true,isPrimary:true,bubbles:true}))
    }
    try{
      send(get(target),'down',a)
      send(canvas,'move',b)
      send(canvas,aborted?'cancel':'up',b)
    }finally{delete canvas.setPointerCapture}
  }
  click('shape')
  check(count('[data-vertex]')===6,'Rohový výřez')
  click('mid:0')
  check(count('[data-vertex]')===7,'Střed hrany')
  click('sketch')
  for(const [x,v] of [[0,0],['w',0],['w','h/2'],[0,'h']]){
    field('vertexX',x);field('vertexV',v);click('exact')
  }
  click('finish')
  verify()
  check(read('pt.2.1')==='h/2','Přesné zadání vrcholu')
  stroke('[data-vertex="2"]',[900,-850],[850,-840])
  check(read('pt.2.1').includes('h/2')&&read('pt.2.1')!=='h/2','Přesun vrcholu se vzorcem')
  verify()
  await delay(65)
  await call('inspect','builder-profile')
  click('undo')
  click('tab:cuts')
  check(read('pt.2.1')==='h/2','Vrácení tahu za vrchol')
  field('preset','blank');click('reset')
  click('add:board')
  click('tab:cuts')
  get('.bcBore').open=true
  field('boreX',50);field('borePitch','T+14')
  click('bores')
  check(count('[data-cut]')===4,'Řada otvorů')
  click('stroke:slot')
  field('strokeDepth',6)
  stroke('.bcCanvas svg',[250,220],[750,241])
  check(count('[data-cut]')===5&&read('cut.4.depth')==='6','Tažená drážka')
  const x=Number(read('cut.4.x'))
  stroke('[data-cut="4"]',[400,230],[440,249],true)
  check(Number(read('cut.4.x'))===x,'Zrušení přesunu drážky')
  stroke('[data-cut="4"]',[400,230],[440,249])
  check(Math.abs(Number(read('cut.4.x'))-x-40)<3,'Posun drážky')
  verify()
  await delay(65)
  await call('inspect','builder-drill')
  click('view:plan')
  press('ArrowRight',{shiftKey:true})
  check(read('n.offsetX')==='10','Posun šipkou')
  press('r')
  check(read('n.angle')==='90','Otočení dílce')
  press('d',{ctrlKey:true})
  press('m',{ctrlKey:true})
  check(count('.bcTree button')===3,'Kopie a zrcadlení ve výkresu')
  verify()
  field('preset','cabinet');click('reset')
  field('searchNodes','police')
  check(count('.bcTree button:not([hidden])')===1,'Filtr dílců')
  click('select:Police')
  click('tab:links')
  click('between')
  field('spanFrom','Levy');field('spanTo','Pravy');field('clearance','G/2')
  click('span')
  click('tab:part')
  check(Number(get('[data-value="w"]').textContent)===861,'Vazba mezi bočnicemi')
  verify()
  check(get('.bcStatus').textContent.includes('zanikl styk'),'Zaniklý styk nesmí dál vrtat')
  click('undo');click('tab:part')
  check(Number(get('[data-value="w"]').textContent)===864,'Vrácení police do původního styku')
  click('redo');click('tab:part')
  check(Number(get('[data-value="w"]').textContent)===861,'Obnova police s vůlí')
  return {profile:true,drillCount:4,slot:true,span:true,keyboard:true}
}

export async function checkBuilder({action,state,start,delay,view,pick}){
  const one=()=>state().p.objects[0]
  const dialog=()=>document.getElementById('builder')
  const get=sel=>{
    const found=dialog()?.querySelector(sel)
    check(found,'Chybí ovládací prvek '+sel)
    return found
  }
  const click=key=>get('[data-b="'+key+'"]').click()
  const field=(k,v)=>{
    const target=get('[data-k="'+k+'"]')
    target.value=String(v)
    target.dispatchEvent(new Event(target.tagName==='SELECT'?'change':'input',{bubbles:true}))
  }
  const wait=async()=>{
    for(let i=0;i<80&&!dialog()?.open;i++)await delay(60)
    check(dialog()?.open,'Konstrukce se neotevřela.')
  }
  const save=async()=>{
    await delay(120)
    check(!get('[data-b="save"]').disabled,get('.bcStatus').textContent)
    click('save')
  }
  start(project())
  const add=action('builder')
  await wait()
  await delay(150)
  check(get('.v3model').getBoundingClientRect().width>200,'3D pracovní plocha')
  await call('inspect','builder3d')
  click('view:iso')
  check(get('.bcCanvas svg').getBoundingClientRect().width>200,'Náhled výrobku')
  await call('inspect','builder')
  field('o.w',1050)
  field('p.0.value',4)
  click('select:Police')
  field('n.w','Police.w')
  await delay(100)
  check(get('[data-b="save"]').disabled&&get('.bcStatus').textContent.includes('Kruhová'),'Neodmítnutá smyčka')
  field('n.w','W-Levy.w-Pravy.w')
  check(get('.bcFormula').textContent.includes('Levy.w-Pravy.w'),'Dlouhý vzorec')
  field('n.mat','night')
  click('paramAdd')
  field('newId','vule')
  field('newValue',17)
  click('paramConfirm')
  field('n.d','Dno.d-vule')
  click('paramEdit:6')
  field('newId','odstup')
  field('newValue','T-1')
  click('paramConfirm')
  check(get('[data-k="n.d"]').value==='Dno.d-odstup','Přejmenování parametru ve vzorci')
  check(get('[data-result="6"]').textContent.includes('17'),'Výsledek výrazu parametru')
  click('paramDrop:6')
  check(get('.bcStatus').textContent.includes('Police'),'Ochrana použitého parametru')
  click('select:Horni')
  click('tab:cuts')
  click('cut:slot')
  field('cut.0.depth',5)
  await delay(150)
  await call('inspect','builder-cut')
  await save()
  await add
  check(one()?.type==='builder'&&one().w===1050,'Vložení výrobku')
  const list=pieces(one())
  const shelf=()=>pieces(one()).filter(b=>b.nodeId==='Police')
  check(shelf().length===4&&shelf()[0].w===1014&&shelf()[0].d===438,'Parametrické police')
  check(list.find(b=>b.nodeId==='Horni').holes[0].depth===5,'Drážka')
  check(shelf().every(b=>b.mat==='night'),'Materiál všech polic')
  const edit=action('editBuilder')
  await wait()
  field('o.w',1250)
  click('select:Levy')
  field('n.w',25)
  await save()
  await edit
  check(shelf()[0].w===1207,'Vazba tloušťky bočnice')
  await action('undo')
  check(shelf()[0].w===1014,'Zpět po změně výrobku')
  await action('redo')
  check(shelf()[0].w===1207,'Znovu po změně výrobku')
  const cancel=action('editBuilder')
  await wait()
  for(const key of Object.keys(presets)){
    field('preset',key)
    click('reset')
    check(get('[data-k="preset"]').value===key,'Volba předlohy '+key)
    check(get('.bcLeft').scrollTop===0,'Pozice panelu po načtení předlohy '+key)
    if(key!=='blank'){
      check(get('.v3model').getBoundingClientRect().width>200,'3D předloha '+key)
      click('view:iso')
      check(!get('[data-b="save"]').disabled&&get('.bcCanvas svg [data-node]'),'Předloha '+key)
      if(key==='media'||key==='steps'){
        await delay(110)
        await call('inspect','builder-'+key)
      }
    }
  }
  field('preset','blank')
  click('reset')
  click('menu')
  click('add:profile')
  check(get('.bcCanvas svg').querySelector('path'),'Vlastní obrys')
  click('sketch')
  for(const [x,z] of [[100,50],[800,50],[200,1400]]){
    const svg=get('.bcCanvas svg')
    const p=new DOMPoint(x,-z).matrixTransform(svg.getScreenCTM())
    svg.dispatchEvent(new PointerEvent('pointerdown',{clientX:p.x,clientY:p.y,bubbles:true}))
  }
  click('finish')
  check(!get('[data-b="save"]').disabled&&dialog().querySelectorAll('[data-k^="pt."]').length===6,'Kreslení trojúhelníku')
  click('undo')
  click('tab:cuts')
  check(dialog().querySelectorAll('[data-k^="pt."]').length===8,'Vrácení obrysu')
  const precision=await precisionCheck({dialog,get,click,field,delay})
  click('cancel')
  await cancel
  check(shelf()[0].w===1207,'Zrušení změn')
  await action('3d')
  await view.ready()
  pick(one().id)
  await action('focus')
  await delay(550)
  await call('inspect','builder-scene')
  return call('finish',{ok:true,pieces:list.length,width:one().w,shelf:shelf()[0].w,precision,presets:Object.keys(presets).length-1})
}
