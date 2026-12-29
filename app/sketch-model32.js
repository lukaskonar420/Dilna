import {check} from './project.js'
import {customProduct,node,parameter,solveProduct} from './builder-model.js'
import {pieces} from './furniture.js'
import {builderFeatures} from './features31.js'
import {attach32,edges32,frontEdges32} from './cabinet32.js'
import {findComponent31} from './components31.js'

const bay=width=>({width,shelves:[],hand:'',drawers:0})
export const newSketch32=()=>({w:1200,h:1000,d:480,t:18,back:6,gap:3,plinth:0,top:0,
  body:'w1000-tm9',front:'h3311-tm28',bays:[bay(1164)]})
export function splitBay32(s,i,left){
  const b=s.bays[i],usable=b.width-s.t
  check(s.bays.length<8&&usable>=240,'Pole musí mít po rozdělení alespoň 120 mm. Náčrt pojme osm polí.')
  const width=left??usable/2
  check(width>=120&&usable-width>=120,'Na obou stranách příčky ponechte alespoň 120 mm.')
  b.width=width
  s.bays.splice(i+1,0,bay(usable-width))
}
export function resizeBay32(s,i,width){
  const b=s.bays[i],neighbour=s.bays[i+1]||s.bays[i-1]
  check(width>=120&&(!neighbour||neighbour.width+b.width-width>=120),'Nechte v obou polích alespoň 120 mm světlosti.')
  if(neighbour)neighbour.width+=b.width-width
  else s.w=width+2*s.t
  b.width=width
}
export function setDimension32(s,key,value){
  const ranges={w:[300,6000],h:[250,3500],d:[160,1300],t:[15,30],gap:[1,8],back:[0,20],top:[0,80],plinth:[0,320]}
  const [min,max]=ranges[key]
  check(Number.isFinite(value)&&value>=min&&value<=max,'Rozměr musí být od '+min+' do '+max+' mm.')
  if(key==='t'||key==='w'){
    const last=s.bays.at(-1),delta=key==='w'?value-s.w:(s.t-value)*(s.bays.length+1)
    check(last.width+delta>=120,'Zmenšete předchozí pole nebo zvětšete skříň.')
    last.width+=delta
  }
  s[key]=value
}
export function addShelf32(b,kind){
  check(b.shelves.length<12,'V jednom poli lze načrtnout až dvanáct polic. Další lze doplnit počtem v konstrukci.')
  b.shelves.push({kind,front:44,rear:44,shift:0})
}
export function bays32(s){
  const lower=s.plinth+s.t,upper=s.h-s.top-s.t
  let x=s.t
  return s.bays.map((b,i)=>{
    const start=lower+b.drawers*166
    const n=b.shelves.length,gap=(upper-start-n*s.t)/(n+1)
    const shelves=b.shelves.map((shelf,k)=>({...shelf,bottom:start+gap+k*(gap+s.t)+shelf.shift}))
    const clear=[...shelves.map(v=>v.bottom),upper].map((z,j)=>z-(j?shelves[j-1].bottom+s.t:start))
    const result={i,x,width:b.width,start,upper,shelves,clear}
    x+=b.width+s.t
    return result
  })
}

// Generate ordinary editable construction nodes. No post-load regeneration.
// The right-most bay absorbs a change in overall width. Other widths and
// individual shelf offsets remain in mm. Repetition counts are separate per
// shelf rule and the layout recomputes when a count becomes zero.
export function sketchProduct32(s){
  const N=s.bays.length
  const substrate=id=>s.t===18?'mat_egger-'+id:'chalk'
  const trim=(edges=['y+'],id=s.body)=>edges32(edges,'egger-abs-'+id+'-'+(s.t<=21?23:43))
  const o=customProduct('blank',{name:'Skříňka · '+N+(N===1?' pole':N<5?' pole':' polí'),
    w:s.w,h:s.h,d:s.d,t:s.t,gap:s.gap,back:s.back,mat:substrate(s.body),front:substrate(s.front)})
  const p=(id,name,value)=>{o.params.push(parameter(id,name,value));return id}
  const add=(...args)=>{const n=node(...args);o.nodes.push(n);return n}
  const {join,hinge,back,drawer,handle,fit}=attach32(o)
  const bays=bays32(s)
  check(bays.every(r=>r.clear.every(z=>z>=12)),'Police nebo zásuvky se nevejdou. Přesuňte polici nebo zvětšete výšku.')
  check(Math.abs(bays.at(-1).x+bays.at(-1).width+s.t-s.w)<.01,'Šířky polí nesouhlasí s rozměrem korpusu.')
  p('sokl','Výška soklu',s.plinth)
  p('deska','Pracovní deska',s.top)
  p('celo','Rezerva pro čela',s.bays.some(b=>b.drawers||b.hand)?'T':0)
  const body={assembly:'Korpus',y:'B',d:'D-B-celo',bands:trim()}
  for(const [id,title,x] of [['Levy','Levý bok',0],['Pravy','Pravý bok','W-T']])
    add('board',id,title,{...body,bands:trim(),x,w:'T',z:'sokl',h:'H-sokl-deska'})
  for(const [id,title,z] of [['Dno','Dno','sokl'],['Horni','Půda','H-deska-T']]){
    add('board',id,title,{...body,bands:trim(),x:'T',w:'W-2*T',z})
    for(const side of ['Levy','Pravy'])join('dowel',side,id,{start:48,end:48})
  }
  {
    const material='hdf-'+String(s.back).replace('.','-')
    add('back','Zada','Záda',{assembly:'Korpus',z:'sokl',d:'B',h:'Levy.h',count:'min(1;ceil(B))',
      mat:findComponent31(material)?'mat_'+material:'chalk'})
    back(['Levy','Pravy'],['Dno','Horni'])
  }
  {
    add('board','Sokl','Soklová lišta',{assembly:'Korpus/Sokl',count:'2*min(1;ceil(sokl))',d:'T',h:'sokl',y:'B+24+i*(Levy.d-74-T)'})
    join('dowel','Dno','Sokl',{start:80,end:80,count:3})
  }
  {
    add('board','Pracovni','Pracovní deska',{assembly:'Korpus',count:'min(1;ceil(deska))',z:'H-deska',h:'deska',mat:'oak_veneer_03'})
    fit('Pracovni',{type:'custom',name:'Příchytka pracovní desky · doplnit vruty',count:4,code:'',holes:[]})
  }
  for(const [i,b] of s.bays.entries()){
    const num=i+1,left=i===0?'Levy':'Pricka'+i,right=num===N?'Pravy':'Pricka'+num
    const assembly='Pole '+num,anchor=left+'.x+T'
    const width=p('pole'+num,'Světlost '+num,num===N?'W-T-('+anchor+')':b.width)
    if(num!==N){
      add('divider',right,'Příčka '+num,{...body,bands:trim(),x:anchor+'+'+width,z:'Dno.z+T',w:'T',h:'Horni.z-z'})
      for(const id of ['Dno','Horni'])join('dowel',id,right,{start:62,end:62})
    }
    const label='Pole '+num+' · '
    let base='Dno.z+T'
    if(b.drawers){
      const drawers=p('zasuvky'+num,label+'zásuvky',b.drawers)
      const id='Box'+num
      add('drawer',id,'Zásuvka '+num,{assembly,count:drawers,x:anchor+'+G/2',y:'B+8',z:'Dno.z+T+i*166+G/2',
        w:width+'-G',d:'D-B-8',h:'166-G',face:'T',mat:'@front'})
      drawer(id)
      base+='+'+drawers+'*166'
    }
    const rules=b.shelves.map((_,k)=>p('pocet'+num+'_'+(k+1),label+'počet polic '+(k+1),1))
    if(rules.length){
      const pitch=p('krok'+num,label+'rozteč','(Horni.z-('+base+')+T)/(1+'+rules.join('+')+')')
      b.shelves.forEach((shelf,k)=>{
        const id='Police'+num+'_'+(k+1),loose=shelf.kind==='adjustable'
        const adjust=p('posun'+num+'_'+(k+1),label+'posun police '+(k+1),shelf.shift)
        const offset=rules.slice(0,k).join('+')||'0'
        add('shelf',id,label+(loose?'volná':'pevná')+' police '+(k+1),{assembly,count:rules[k],y:'B',d:'Dno.d-12',
          x:anchor+(loose?'+1':''),w:width+(loose?'-2':''),z:base+'+('+offset+'+i+1)*'+pitch+'-T+'+adjust,bands:trim()})
        // Two separate rules let one support move on just one side.
        // On a common divider the other face uses a staggered row.
        join(loose?'shelf':'dowel',left,id,{start:shelf.rear,end:shelf.front})
        join(loose?'shelf':'dowel',right,id,{start:68,end:68})
      })
    }
    if(!b.hand)continue
    const id='Dvere'+num,isRight=b.hand==='right',inner=isRight?num<N:i>0
    const z=(b.drawers?base:'sokl')+'+G/2'
    add('door',id,label+(isRight?'pravá':'levá')+' dvířka',{assembly,x:anchor+(i?'-T/2':'-T')+'+G/2',z,y:'D-T',
      w:width+(i?'+T/2':'+T')+(num===N?'+T':'+T/2')+'-G',d:'T',h:'H-deska-z-G/2',mat:'@front',hand:b.hand,swing:95,
      bands:trim(frontEdges32,s.front)})
    const stagger=isRight&&s.bays[i+1]?.hand==='left'
    const count=Math.max(2,Math.min(6,Math.ceil((s.h-s.top-s.plinth)/540)))
    hinge(isRight?right:left,id,{count,...(stagger?{start:164,end:52}:{})},inner?'71B3690':'71B3590')
    handle(id,b.hand)
  }
  const solution=solveProduct(o)
  const list=pieces(o,{solution})
  const resolved=builderFeatures(o,list,solution),features=Object.values(resolved)
  const issue=features.flatMap(f=>f.issues||[]).find(e=>e.blocking)
  if(issue)throw Error(issue.message)
  const doors=solution.items.filter(p=>p.node.kind==='door').map(p=>({
    i:Number(p.id.slice(5))-1,x:p.x,w:p.w,h:p.h,z:p.z,holes:resolved[p.key].operations.filter(op=>op.kind==='drill')
  }))
  return {o,doors,parts:list.length,holes:features.reduce((n,f)=>n+f.operations.filter(op=>op.kind==='drill').length,0)}
}
