import {$} from './ui.js'
import {check,project} from './project.js'
import {create} from './furniture.js'
import {sheetObject} from './drawing.js'

// Used by the desktop motion check. Pointer-capture lifecycle is also covered
// separately in tests/panel.test.js. Here we exercise the real drop callback,
// using screen coordinates derived from the live SVG and WebGL cameras.
export async function checkPanel({action,start,pick,state,view,lib,delay}){
  const before=state(),previousTab=lib.tab,previousCategory=lib.category
  const p=project(5000,4000)
  const a=create('drawers',{x:200,y:130}),b=create('sink',{x:1300,y:130})
  p.objects=[a,b]
  const inspector=$('inspector'),dialog=$('catalogue')
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
  const search=(field,q)=>{field.value=q;field.dispatchEvent(new Event('input'))}
  try{
    start(p,[a.id])
    await action('split')
    await frame()
    const plan=sheetObject($('plan'),a.id),front=sheetObject($('front'),a.id)
    check(plan&&front,'Výchozí dílce v rozděleném pohledu')
    pick(b.id);pick(a.id)
    check(plan===sheetObject($('plan'),a.id)&&front===sheetObject($('front'),a.id),'Zachování grafiky při výběru')
    const x=inspector.querySelector('[data-field="o.x"]')
    const details=x.closest('details')
    for(const node of inspector.querySelectorAll('details'))node.open=true
    inspector.scrollTop=70
    await frame()
    const scroll=inspector.scrollTop
    view.ui.drag(a.id,[70,40],true)
    view.ui.drop()
    await frame()
    check(x.isConnected&&Number(x.value)===270&&details.open&&inspector.scrollTop===scroll,'Poloha a zachování panelu po přesunu')
    check(plan.isConnected&&front.isConnected&&!plan.hasAttribute('transform')&&plan.firstElementChild.getAttribute('transform')==='translate(70 40)','Potvrzení přesunu SVG')
    await action('undo')
    check(x.isConnected&&Number(x.value)===200&&!plan.firstElementChild.hasAttribute('transform'),'Zpět v panelu a půdorysu')
    view.ui.drag(a.id,[110,90],true)
    view.ui.cancel()
    check(!plan.hasAttribute('transform')&&Number(x.value)===200,'Zrušení přesunu SVG')

    await action('lib:furn')
    const cards=$('cards'),index=()=>lib.list.findIndex(t=>t.id==='drawers')
    const row=cards.children[index()]
    search($('search'),'zasuvkova')
    check(index()>=0&&cards.children[index()]===row&&row.dataset.act==='add:'+index(),'Uchování karty a jejího pořadí při hledání')
    const verify=(pos,label)=>{
      const objects=state().p.objects
      const o=objects.at(-1)
      check(objects.length===3&&o.template==='drawers'&&Math.abs(o.x+o.w/2-pos[0])<1&&Math.abs(o.y+o.d/2-pos[1])<1,label)
    }
    await action('plan')
    await frame()
    const svg=$('sheet').querySelector('svg')
    const point=new DOMPoint(3460,2700).matrixTransform(svg.getScreenCTM())
    lib.ui.drop(index(),{target:svg,clientX:point.x,clientY:point.y})
    verify([3460,2700],'Vložení karty do půdorysu')
    await action('undo')
    await action('3d')
    await action('camera:top')
    await frame()
    const rect=view.canvas.getBoundingClientRect()
    const event={target:view.canvas,clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2}
    const floor=view.floor(event)
    lib.ui.drop(index(),event)
    verify(floor,'Vložení karty na podlahu ve 3D')
    await action('undo')

    await action('catalogue')
    dialog.querySelector('[data-collection="mat"]').click()
    const samples=[...dialog.querySelectorAll('.tile img.sampleFinish')]
    check(samples.length>5,'Vzorník materiálů')
    samples[0].scrollIntoView({block:'center'})
    for(let i=0;i<100&&!samples[0].naturalWidth;i++)await delay(35)
    check(samples[0].naturalWidth>0,'Načtení viditelného dekoru')
    const deferred=samples.filter(img=>img.dataset.sample).length
    check(deferred>0,'Odložené načítání vzdálených dekorů')
    return {svgPreserved:true,inspectorPreserved:true,scroll,libraryDrops:['plan','3d'],textures:samples.length,deferred}
  }finally{
    if(dialog.open)dialog.close()
    lib.change(previousTab,previousCategory)
    start(before.p,before.selection)
    await frame()
  }
}
