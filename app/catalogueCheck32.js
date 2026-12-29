import {check} from './project.js'
import {call} from './native.js'
import {chooseComponent} from './catalogue31.js'
import {general32} from './general32.js'
import {components31} from './components31.js'

export async function checkCatalogue32({delay}){
  // Test profile with an adversarial (yet valid) label. Never touch the real library.
  const label='Vlastní podpěrka pro atypický korpus '+('X'.repeat(86))
  const library={data:{workshop31:[{id:'qaLong',kind:'hardware',name:label,recipe:{type:'shelf',face:'x+',holes:[]}}]},
    async store(data){this.data=data}}
  const contexts=[],timings=[]
  let count=0,hits=0,mode=''
  const q=s=>document.querySelector('#catalogue31 '+s)
  const click=s=>q(s).click()
  const checkAt=(ok,message)=>check(ok,mode+' · '+message)
  const search=value=>{const el=q('input');el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}))}
  const open=opts=>{
    const start=performance.now(),done=chooseComponent({library,...opts})
    const dialog=document.querySelector('#catalogue31')
    check(dialog.open&&dialog.offsetWidth>0,'Vyvolání knihovny')
    timings.push(performance.now()-start)
    return {dialog,done}
  }
  function fit(el,what){
    if(!el.getBoundingClientRect().width)return
    checkAt(el.scrollWidth<=el.clientWidth+2&&el.scrollHeight<=el.clientHeight+2,
      'Ořez '+what+' · '+el.tagName+' '+el.className+' '+el.textContent.slice(0,40)+' '+[el.scrollWidth,el.clientWidth,el.scrollHeight,el.clientHeight])
  }
  function cards(grid,list){
    const children=[...grid.querySelectorAll('[data-choose]')]
    const expected=general32.length+components31.length+1
    checkAt(children.length===expected,'Plný katalog '+children.length+'/'+expected)
    checkAt(grid.scrollWidth<=grid.clientWidth+2,'Vodorovné přetečení')
    let last=null
    for(const card of children){
      const r=card.getBoundingClientRect(),box=card.dataset.choose
      fit(card,'karty '+box)
      if(last)checkAt(last.right<=r.left+1||last.bottom<=r.top+1,'Překryv karet '+box)
      last=r
      let previous=null
      for(const child of card.children){
        const c=child.getBoundingClientRect()
        checkAt(c.width>0&&c.height>0&&c.left>=r.left-1&&c.right<=r.right+1&&c.top>=r.top-1&&c.bottom<=r.bottom+1,
          'Obsah karty '+box+' · '+child.tagName+' · '+JSON.stringify([r,c]))
        if(child.tagName!=='svg')fit(child,'textu '+box)
        if(previous)checkAt(previous.right<=c.left+1||previous.bottom<=c.top+1,'Překrytí obsahu '+box)
        previous=c
      }
      count++
    }
    const lastCard=children.at(-1),first=children[0]
    for(const card of [first,lastCard]){
      card.scrollIntoView({block:'nearest'})
      const r=card.getBoundingClientRect(),clip=grid.getBoundingClientRect()
      const x=(r.left+r.right)/2,y=(Math.max(clip.top,r.top)+Math.min(clip.bottom,r.bottom))/2
      const hit=document.elementFromPoint(x,y)
      checkAt(hit?.closest('[data-choose]')===card,'Cíl '+card.dataset.choose+' '+[x,y,hit?.tagName])
      hit.click()
      checkAt(card.ariaSelected==='true','Kliknutí na kartu '+card.dataset.choose)
      hits++
    }
    return {cards:children.length,columns:list?1:getComputedStyle(grid).gridTemplateColumns.split(' ').length,scroll:grid.scrollTop}
  }
  for(const size of [[1366,768],[1920,1080],[2560,1440]]){
    await call('resize',size);await delay(160)
    const {dialog,done}=open({browse:true})
    click('[data-clear]')
    for(const zoom of [1,1.25,1.5,2]){
      const sample={requested:size,viewport:[innerWidth,innerHeight],ratio:devicePixelRatio,cssZoom:zoom}
      mode=size.join('×')+' '+zoom
      dialog.style.zoom=String(zoom)
      dialog.style.width=Math.min(1120,innerWidth*.94/zoom)+'px'
      dialog.style.height=Math.min(736,innerHeight*.91/zoom)+'px'
      await delay(38)
      for(const list of [false,true]){
        click(list?'[data-view=list]':'[data-view=grid]')
        await delay(32)
        fit(dialog,'okna')
        for(const el of dialog.querySelectorAll('.c31filters,.c31find,.c31footer,.c31title,button:not([data-choose])'))fit(el,'akce')
        const grid=q('.c31cards')
        sample.logicalDialog=[dialog.clientWidth,dialog.clientHeight]
        sample.pixelDialog=[dialog.getBoundingClientRect().width,dialog.getBoundingClientRect().height]
        sample.gridClient=[grid.clientWidth,grid.clientHeight]
        sample.compactCategories=getComputedStyle(q('.c31categories')).display==='none'
        checkAt(Math.abs(dialog.clientWidth+2-Math.min(1120,innerWidth*.94/zoom))<=2,'Šířka dialogu po přepočtu CSS')
        sample[list?'list':'grid']=cards(grid,list)
        checkAt(q('.c31details').scrollWidth<=q('.c31details').clientWidth+2,'Detail')
        if(size[0]===1366&&(zoom===1||zoom===2)){
          grid.scrollTop=0;click('[data-choose="1"]');await delay(110)
          await call('inspect','catalogue32-'+(list?'list':'grid')+'-'+zoom)
        }
      }
      contexts.push(sample)
    }
    click('[data-close]');await done
  }
  const opts={kind:'hardware'}
  let {done}=open(opts)
  search('nehledatelny999999')
  checkAt(!q('[data-choose]')&&q('[data-apply]').disabled,'Prázdný dotaz')
  search('26783230')
  checkAt(q('[data-choose]')&&!q('[data-choose="1"]'),'Jedinečný kód')
  click('[data-fav]');await delay(30)
  click('[data-clear]');click('[data-mode=fav]')
  checkAt(q('[aria-selected=true]')?.textContent.includes('267.83.230'),'Oblíbené')
  click('[data-apply]');checkAt((await done).code==='267.83.230','Použít')
  done=open(opts).done
  click('[data-mode=recent]')
  checkAt(q('[aria-selected=true]')?.textContent.includes('267.83.230'),'Poslední')
  click('[data-clear]');search('kolik')
  const last=q('.c31cards').lastElementChild
  last.scrollIntoView({block:'end'});last.click()
  const top=q('.c31cards').scrollTop
  click('[data-close]');await done
  done=open(opts).done
  checkAt(q('input').value==='kolik'&&Math.abs(q('.c31cards').scrollTop-top)<2&&
    q('[aria-selected=true]')?.textContent===last.textContent&&top>0,'Návrat k filtru, výběru a poloze')
  click('[data-close]');await done
  return call('finish',{ok:true,contexts,count,hits,timings})
}
