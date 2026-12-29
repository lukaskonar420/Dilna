// Optional, explicitly requested workshop recipes. Opening an existing product
// always uses its saved nodes / joints without running this constructor.
import {customProduct} from './builder-model.js'
import {newJoint,hinge32} from './joints31.js'
import {findComponent31,band31,fitting31} from './components31.js'

export const frontEdges32=['x-','x+','z-','z+']
export function edges32(edges=['y+'],id='abs-white-1',target=''){
  return edges.map(edge=>({...band31(findComponent31(id)),edge,trim:0,allowance:20,...(target?{target}:{})}))
}
export function attach32(o){
  o.joints??=[]
  const part=id=>o.nodes.find(n=>n.id===id)
  function join(type,a,b,opts={}){
    const j=newJoint(type,a,b,{ai:-1,bi:-1,...opts})
    o.joints.push(j)
    return j
  }
  function screw(a,b,opts={}){
    const c=findComponent31('hospa-675')
    return join('screw',a,b,{name:c.name,manufacturer:c.brand,code:c.code,...c.jointDefaults,...opts})
  }
  function hinge(a,b,options={},code='71B3590',plate){
    return join('hinge',a,b,{...hinge32(code,plate),...options})
  }
  function fit(id,fitting){
    const n=part(id)
    ;(n.hardware??=[]).push(fitting)
  }
  function handle(id,hand='alternate',target=''){
    const u=hand==='right'?108:hand==='left'?'w-108':hand==='centre'?'w/2':'w-108-(i-2*floor(i/2))*(w-216)'
    fit(id,{...fitting31(findComponent31('elemental-128')),face:'y+',u,v:'h/2',...(target?{target}:{})})
  }
  function back(vertical,horizontal){
    for(const id of vertical)screw('Zada',id,{count:5,start:64,end:64})
    for(const id of horizontal)screw('Zada',id,{count:4,start:64,end:64})
  }
  function sides(ids,boards,opts={}){
    for(const a of ids)for(const b of boards)join('dowel',a,b,opts)
  }
  function drawer(id){
    const n=part(id)
    n.hardware=[]
    n.boxMat='mat_multiplex-birch-12'
    handle(id,'centre','front')
    fit(id,{target:'b',type:'slide',name:'Pár výsuvů · vybrat podle montážní vůle',unit:'pár',count:1,code:'',holes:[]})
    n.bands=edges32(frontEdges32,'abs-white-2','front')
  }
  return {part,join,screw,hinge,fit,handle,back,sides,drawer}
}
export function preset32(kind){
  const o=customProduct(kind)
  if(kind==='blank')return o
  const {part,join,screw,hinge,fit,handle,back,sides,drawer}=attach32(o)
  const set=(id,value)=>{o.params.find(p=>p.id===id).value=value}
  const trim=(...ids)=>{for(const id of ids)part(id).bands=edges32()}
  for(const n of o.nodes){
    if(n.kind==='door')n.bands=edges32(frontEdges32,'abs-white-2')
    if(n.kind==='drawer')drawer(n.id)
    if(n.kind==='back'&&n.d==='B'&&o.back===6)n.mat='mat_hdf-6'
  }
  if(kind==='shelves'||kind==='cabinet'){
    const open=kind==='shelves'
    o.name=open?'Knihovna · přestavitelné police':'Korpus · pevné police'
    const vertical=['Levy','Pravy'],horizontal=['Dno','Horni']
    set('zasuvky',0)
    if(open){
      part('Levy').d='D-B-min(1;kridla+zasuvky)*celo'
      // The shelf sits on four pins, with 1 mm clearance at either end.
      Object.assign(part('Police'),{x:'Dno.x+1',w:'Dno.w-2'})
    }
    const plinth=part('Sokl')
    plinth.count='2*min(1;ceil(sokl))'
    plinth.y='B+25+i*(Levy.d-75-T)'
    trim(...vertical,...horizontal,'Police')
    sides(vertical,horizontal)
    for(const id of vertical)join(open?'shelf':'dowel',id,'Police',{start:48,end:48})
    back(vertical,horizontal)
    join('dowel','Dno','Sokl',{count:3,start:76,end:76})
    if(!open){
      hinge('Levy','Dvere',{count:4})
      hinge('Pravy','Dvere',{count:4})
      handle('Dvere')
    }
  }else if(kind==='wardrobe'){
    trim('Dno','Horni','Steny','Police','Patra')
    sides(['Dno','Horni'],['Steny'],{start:64,end:64})
    join('dowel','Dno','Sokly',{count:5,start:110,end:110})
    // A single 2400 × 2372 panel will not fit the 2800 × 2070 HDF.
    // Split on the centre of each shared upright. Each panel receives its
    // own line of screws centred on the remaining half-contact.
    Object.assign(part('Zada'),{name:'Záda pole',count:'pole*min(1;ceil(B))',
      x:'i*(svetlost+T)+min(1;i)*T/2',w:'svetlost+T+(2-min(1;i)-min(1;n-i-1))*T/2',grain:'vertical'})
    screw('Zada','Steny',{count:5,start:64,end:64,contactCentre:true})
    back([],['Dno','Horni'])
    for(const id of ['Police','Patra']){
      const n=part(id)
      n.x+=' + 1';n.w='svetlost-2'
      join('shelf','Steny',id,{start:56,end:56})
    }
    // Three different overlays for the three hinged fronts. Keep each physical
    // pair explicit, with centres staggered on the two faces of upright 3.
    hinge('Steny','Dvere',{ai:0,bi:0,count:5})
    hinge('Steny','Dvere',{ai:2,bi:1,count:5},'71B3590','173H7130')
    hinge('Steny','Dvere',{ai:2,bi:2,count:5,start:164,end:52},'71B3690')
    handle('Dvere')
    fit('Horni',{type:'custom',name:'Držák šatní tyče Ø26 mm · doplnit upevnění',count:2,code:'',holes:[]})
  }else if(kind==='sinkUnit'){
    trim('Dno','Boky')
    join('dowel','Boky','Dno')
    join('dowel','Boky','Pricky',{start:20,end:20})
    hinge('Boky','Dvere')
    handle('Dvere')
    join('dowel','Dno','Sokl',{count:3,start:86,end:86})
    part('Sokl').count=2;part('Sokl').y='24+i*(Boky.d-84-d)'
    fit('Deska',{type:'custom',name:'Úhelník pracovní desky · doplnit vruty',count:4,code:'',holes:[]})
  }else if(kind==='linenPress'){
    trim('Bok','Dno')
    part('Puda').bands=edges32(['x-','x+','y-','y+'],'abs-white-2')
    join('dowel','Bok','Dno')
    join('dowel','Puda','Bok')
    join('dowel','Dno','Sokl',{start:84,end:84})
    // Leave the user pitch editable with no fixed SKU tied to its value.
    const handle=part('Box').hardware[0]
    Object.assign(handle,{name:'Úchytka · rozteč podle parametru',code:'',manufacturer:''})
    handle.holes[0].u='-roztec/2';handle.holes[0].stepU='roztec'
  }else if(kind==='incline'){
    trim('Levy','Pravy','Dno','Police')
    sides(['Levy','Pravy'],['Dno','Police'])
  }else if(kind==='media'||kind==='nightstand'){
    const top=kind==='media'?'Deska':'Vrsek'
    trim(top,'Dno','Boky')
    sides([top,'Dno'],['Boky'])
    if(kind==='media'){
      trim('Pricky','Police')
      sides([top,'Dno'],['Pricky'])
      join('shelf','Pricky','Police')
      hinge('Boky','Dvere')
      handle('Dvere')
    }else{
      trim('Nika')
      join('dowel','Boky','Nika')
    }
  }else if(kind==='cornerDesk'){
    // Keep the front flush but leave cable clearance behind a drawer whose
    // bottom must fit 600 mm wide birch plywood with its grain preserved.
    Object.assign(part('Suplik'),{y:'D-d',d:'min(580;Boky.d-14)+sila+4'})
    trim('Boky','Dno')
    join('dowel','Boky','Dno')
  }else if(kind==='shoe'){
    sides(['Vrsek'],['Boky'])
    join('dowel','Boky','Vyztuha',{start:20,end:20})
  }else if(kind==='steps'){
    sides(['Stena'],['Dno','Stupne'])
    sides(['Dno'],['Boky','Pricky'])
  }else if(kind==='bench'){
    join('dowel','Dno','Boky')
    join('dowel','Sedak','Boky',{count:1,start:0,end:0})
  }else if(kind==='slats'){
    join('dowel','Prahy','Lamely',{start:18,end:18})
  }else if(kind==='desk'){
    join('dowel','Deska','Nohy',{count:1,start:0,end:0})
  }else if(kind==='wall'){
    join('dowel','Stojiny','Police',{start:15,end:15})
  }
  return o
}
