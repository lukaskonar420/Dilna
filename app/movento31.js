// Blum MOVENTO 760H, NL 500. Planning and assembly on pp. 18, 20, 26 of
// https://d2.blum.com/services/BEC003/me17392873_ep_dok_bau_%24sen_%24aof_%24v2.pdf
// Short-back option on p. 7 of the MOVENTO drawer preparation guide
// https://d2.blum.com/services/BEC003/movento_ep_dok_bus_%24sen-us_%24aof_%24v6.pdf
import {customProduct,node,parameter} from './builder-model.js'
import {findComponent31,band31,fitting31} from './components31.js'
import {newJoint} from './joints31.js'

const fitting=(id,values={})=>({...fitting31(findComponent31(id)),...values})
const band=(edge,id='abs-white-2')=>({...band31(findComponent31(id)),edge,trim:0,allowance:20})
function runner(face){
  const rail=fitting('blum-movento-500',{face,v:'T+osa',count:'pocet'})
  for(const row of rail.holes)Object.assign(row,{countV:'pocet',stepV:'krok'})
  return [rail,fitting('blum-system',{count:rail.holes.length+'*pocet'})]
}
function join(id,a,b,values={}){
  const c=findComponent31(id)
  return newJoint(c.joint,a,b,{name:c.name,manufacturer:c.brand,code:c.code,...c.jointDefaults,...values})
}

export function dresser31(){
  const o=customProduct('blank',{name:'Komoda MOVENTO 760H · 500',w:800,h:760,d:560,t:18,back:6,gap:3,
    mat:'chalk',front:'oak_veneer_03',params:[
      parameter('pocet','Počet zásuvek',3),parameter('krok','Rozteč modulů','(H-2*T)/max(1;pocet)'),
      parameter('osa','Osa výsuvu od dna modulu',45),parameter('bok','Tloušťka bočnic zásuvky',15),
      {...parameter('vysun','Odsunutí zásuvek pro náhled',0),previewOnly:true}
    ]})
  const add=(...args)=>o.nodes.push(node(...args))
  // The runner axis sits 9.5 mm above the drawer bottom underside.
  // Leave 13 mm of side below the bottom. Frame pitch excludes both carcass panels.
  const level='T+i*krok+osa-9.5'
  for(const [id,name,x,face] of [['Levy','Levý bok',0,'x+'],['Pravy','Pravý bok','W-T','x-']]){
    add('board',id,name,{x,y:'B',w:'T',d:'D-B-T',h:'H',bands:[band('y+')],hardware:runner(face)})
  }
  add('board','Desky','Dno a půda',{count:2,x:'T',y:'B',z:'i*(H-T)',w:'W-2*T',d:'Levy.d',bands:[band('y+')]})
  add('back','Zada','Záda korpusu',{d:'B',h:'H'})
  const box={count:'pocet',mat:'beech',assembly:'Zásuvky'}
  // SKL = NL - 10. SKW (clear INSIDE width) = cabinet clear width - 42.
  for(const [id,name,x,face] of [['BokL','Levá bočnice zásuvky','T+21-bok','x+'],['BokP','Pravá bočnice zásuvky','W-T-21','x-']]){
    add('board',id,name,{...box,x,y:'D-T-490+vysun',z:level+'-13',w:'bok',d:490,h:'krok-osa+4.5',
      operations:[{kind:'slot',face,u:0,v:13,width:'d-16',height:6,depth:4}]})
  }
  // The 6 mm bottom extends to the rear and enters a 4 mm groove in each side.
  // A shortened back leaves the full underside unobstructed. Each Ø6 hook hole
  // is 7 mm from the inside of a side and 11 mm above the bottom underside.
  add('board','DnoZ','Dno zásuvky',{...box,x:'T+17',y:'BokL.y',z:level,w:'Desky.w-42+8',d:'BokL.d-16',h:6})
  add('back','Zadni','Zadní stěna zásuvky',{...box,x:'T+21',y:'BokL.y',z:level+'+6',w:'Desky.w-42',d:16,h:'BokL.h-19',
    operations:[{kind:'drill',face:'y-',u:7,v:5,diameter:6,depth:10,countU:2,stepU:'w-14'}]})
  add('board','Predni','Přední stěna zásuvky',{...box,x:'T+21',y:'D-T-16+vysun',z:level,w:'Zadni.w',d:16,h:'BokL.h-13',
    operations:[{kind:'drill',face:'y-',u:'w/2-64',v:'(i+0.5)*H/n-z',diameter:5,through:true,countU:2,stepU:128}],
    hardware:[fitting('blum-lock-left'),fitting('blum-lock-right')]})
  add('board','Celo','Čelo zásuvky',{...box,mat:'@front',x:'G/2',y:'D-T+vysun',z:'i*H/n+G/2',w:'W-G',d:'T',h:'H/n-G',
    bands:['x-','x+','z-','z+'].map(edge=>band(edge,'birch-24')),
    hardware:[fitting('elemental-128',{face:'y+',u:'w/2',v:'h/2'})]})
  o.joints=[
    ...['Levy','Pravy'].flatMap(id=>[
      join('confirmat-7x50',id,'Desky',{count:3,start:60,end:60}),
      join('hospa-675','Zada',id,{count:5,start:50,end:50})
    ]),
    join('hospa-675','Zada','Desky',{count:4,start:75,end:75}),
    ...['BokL','BokP'].flatMap(id=>['Predni','Zadni'].map(rail=>
      join('dowel-6x30',id,rail,{depth:10,start:30,end:25}))),
    join('hospa-862','Predni','Celo',{count:2,start:50,end:50})
  ]
  return o
}
