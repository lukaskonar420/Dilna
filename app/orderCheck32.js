import {check} from './project.js'
import {call} from './native.js'
import {orderData} from './production30.js'
import {productionGate} from './review32.js'
import {examples32,coupon32,bad32,profile32} from './reference32.js'

export async function checkOrder32({start,state,view,lib,action,delay},mode){
  const first=await call('example',examples32[0]),tested=[],negative=[]
  const generate=(id,q,profile=profile32)=>orderData(id,q.objects,{...lib.materials,...q.materials},{profile})
  if(mode==='references32'){
    async function run(id,source,profile=profile32){
      const q=await call('reference32',{id,project:source})
      start(q);await view.ready()
      const a=productionGate(generate(id,state().p,profile))
      await call('production:'+id,a)
      tested.push([id,a.revision,a.parts.length,a.parts.reduce((n,p)=>n+p.operations.length,0)])
    }
    for(const id of examples32)await run(id,await call('example',id))
    for(const mirror of [false,true]){
      for(const flat of [false,true]){
        for(const workBasis of flat?['core','rough']:['finished']){
          for(const alongGrain of [false,true]){
            const id=workBasis+(mirror?'-mirror':'')+(alongGrain?'-grain':'')
            await run(id,coupon32(first,{flat,mirror,vertical:alongGrain}),{...profile32,workBasis,alongGrain})
          }
        }
      }
      const q=structuredClone(first)
      q.objects[0].mirror=mirror
      q.objects[0].joints[0].start=41
      await run('asym'+(mirror?'-mirror':''),q)
    }
    await run('dvojice',coupon32(first,{pair:true}))
    const open=await call('example','komoda')
    open.objects[0].params.find(p=>p.id==='vysun').value=125
    await run('vysun',open)
  }else{
    const q=s=>document.querySelector(s)
    const click=s=>{check(q(s),'Chybí '+s);q(s).click()}
    const wait=async(f,name)=>{for(let i=0;i<180;i++){if(f())return;await delay(60)}throw Error(name+' · '+q('#make30 output')?.textContent)}
    for(const [which,token] of Object.entries({opposite:'6 mm',slot:'uložení',sku:'8 mm',mat:'19 mm'})){
      const sample=bad32(first,which)
      const before=generate(which,sample)
      const bad=before.issues.filter(x=>x.blocking)
      check(bad.length&&bad[0].message.includes(token),which+' · '+bad[0]?.message)
      try{await call('production:'+which,before);throw Error('Chybné podklady prošly')}catch(e){
        check(e.message.includes(token),which+' · '+e.message);negative.push(e.message)
      }
      start(sample);await view.ready()
      await action('production')
      click('#make30 [data-make=save]')
      await wait(()=>q('#make30 .review32:not([hidden]) .stop.revIssue'),which)
      check(q('#make30 output').textContent.includes(token),'Chybí důvod '+token)
      if(which==='opposite'){
        await call('inspect','overlap32')
        const mode=q('#make30 [name=mode]')
        mode.value='preview';mode.dispatchEvent(new Event('change',{bubbles:true}))
        click('#make30 [data-make=save]')
        await wait(()=>q('#make30 output')?.textContent.startsWith('Uloženo'),'Náhled')
      }
      click('#make30 .revIssue.stop')
      await wait(()=>q('#builder[open] .bcStatus')?.textContent.includes(token),'Odkaz '+which)
      await delay(120)
      await call('inspect','defect-'+which)
      click('#builder [data-b=cancel]')
      await wait(()=>!q('#builder[open]'),'Zavření konstrukce')
      // Reset preview explicitly for the next order.
      await call('productionSettings',{})
    }
    for(const workBasis of ['rough','core']){
      const a=generate(workBasis,coupon32(first),{...profile32,workBasis})
      try{await call('production:'+workBasis,a);throw Error('Chybí kontrola')}catch(e){
        check(/pásk|olepen/i.test(e.message),e.message);negative.push(e.message)
      }
    }
  }
  return call('finish',{ok:true,tested,negative})
}
