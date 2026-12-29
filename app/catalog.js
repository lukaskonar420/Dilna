import {components31,board31} from './components31.js'
import {bare,create,counter,oak} from './furniture.js'
import {project,uid} from './project.js'

const colors=[
 ['ink','Grafit','#282929',.55],['chalk','Hedvábná bílá','#f2efe6',.55],
 ['linen','Kašmír','#c9baa5',.7],['sage','Šalvěj','#7c8b7e',.6],
 ['clay','Pálená hlína','#b56448',.65],['night','Petrolej','#25454b',.5],
 ['plaster','Teplá omítka','#dedbd1',.9],['stone','Světlý kompozit','#ece6d9',.32],
 ['metal','Broušená ocel','#acadae',.24,.85],['brass','Mosaz','#c59655',.3,.73],
 ['blackGlass','Černé sklo','#121617',.11,.45],['glass','Čiré sklo','#bcdae2',.11,.08,.23],
 ['mirror','Zrcadlo','#fffdfa',.03,1],['lit','Teplé světlo','#ffe5b4',.5],
 ['mdf','MDF přírodní','#b7976b',.82],['lacquer','Bílý lak','#fdfbf9',.17],
 ['beech','Buk · odstín','#d3ac83',.62],['lamino','Lamino · písek','#d6cbbd',.5]]
export const finishes=colors.map(([id,name,color,rough,metal=0,opacity=1])=>({id,name,color,rough,metal,opacity,kind:'materials',family:'Barvy a laky'}))
const labels={oak_veneer_03:'Dub přírodní',oak_veneer_01:'Dub karamel',oak_veneer_02:'Dub medový',american_walnut_veneer:'Ořech americký',
  european_walnut_veneer_04:'Ořech evropský',ash_veneer:'Jasan',white_maple_veneer:'Javor bílý',stained_pine:'Mořená borovice',cherry_veneer:'Třešeň',marble_01:'Bílý mramor',
  laminate_floor_03:'Laminátová podlaha',bar_chair_round_01:'Barová židle',potted_plant_01:'Pokojová rostlina',wooden_bowl_01:'Dřevěná mísa',modern_ceiling_lamp_01:'Stropní svítidlo'}
export function catalog(items){
  const vertical=new Set('oak_veneer_01 rosewood_veneer1 sapele_veneer walnut_veneer white_oak_veneer fine_grained_wood kitchen_wood laminate_floor_03 wood_floor synthetic_wood plank_flooring_02'.split(' '))
  return Object.fromEntries([...finishes,...items.map(i=>({...i,uv:{nativeVertical:vertical.has(i.id)},name:labels[i.id]||i.name})),...components31.filter(c=>c.kind==='board').map(board31)].map(i=>[i.id,i]))
}
export function equipment(item,options={}){
  const [w,d,h]=item.dimensions_mm.map(Math.round)
  return bare('model',item.name,w,h,d,{asset:item.id,...options})
}
export function opening(wall=0,door=false){
  return {wall,door,offset:300,w:door?900:1400,h:door?2100:1250,z:door?0:970,frame:55,leaves:door?1:2,mat:'chalk',swing:'left'}
}
export function kitchen(cat){
  const p=project(4400,3300)
  p.title='Kuchyně L'
  p.room.openings=[{...opening(3),offset:530,w:1860,h:1330,z:980},{...opening(1,true),offset:1980}]
  p.room.floor='laminate_floor_02'
  p.room.walls=['plaster','plaster','plaster','plaster']
  const add=(id,x,y,args={})=>{const o=create(id,{x,y,...args});p.objects.push(o);return o}
  const place=(id,x,y,z,args)=>p.objects.push(equipment(cat[id],{x,y,z,...args}))
  const lower='oak_veneer_01',high='chalk'
  const basics={front:lower,mat:lower,grip:'top',gap:4}
  const row=[
    add('drawers',600,0,{...basics,w:800}),
    add('hob',1400,0,{...basics,w:800}),
    add('base',2200,0,{...basics,w:500}),
    add('drawers',2700,0,{...basics,w:500})]
  const side=[add('base',0,2700,{...basics,w:600,angle:-90}),add('sink',0,2100,{...basics,w:900,angle:-90}),add('dish',0,1200,{...basics,angle:-90})]
  add('base',0,0,{...basics,doors:0})
  add('counter',0,0,{w:625,d:600,mat:'marble_01'})
  const top=counter(row)
  top.holes[0].x-=25
  p.objects.push({...top,x:625,w:top.w-25,mat:'marble_01',d:625},{...counter(side),mat:'marble_01',d:625})
  add('oven',3200,0,{...basics,h:2380})
  add('fridge',3800,0,{...basics,h:2380,d:600})
  add('tiles',0,0,{w:3200,d:18,h:590,mat:'marble_01'})
  for(let i=0;i<5;i++)add('wall',i*640,0,{front:high,w:640,h:890,z:1490,gap:5,mat:'linen'})
  add('led',100,270,{z:1471,w:2990})
  add('socket',2480,18,{z:1070})
  add('socket',1010,18,{z:1070})
  place('wooden_bowl_01',2470,200,900)
  place('vintage_electric_kettle',770,75,900)
  place('ceramic_vase_01',380,180,900)
  place('potted_plant_01',220,2130,900,{w:320,d:330,h:690})
  place('wooden_cutting_board',2850,210,900,{w:295,d:170,h:29})
  const island=add('island',1510,1810,{w:1710,d:740,mat:lower,front:lower,grip:'none'})
  add('counter',1470,1780,{w:1790,d:945,mat:'marble_01'})
  add('decor',1510,2550,{w:island.w,h:860,d:28,count:46,mat:lower})
  for(const x of [1800,2510]){
    place('bar_chair_round_01',x,2640,0,{w:424,d:425,h:750})
    place('modern_ceiling_lamp_01',x+55,2010,1840,{w:310,h:860,d:310})
  }
  place('wooden_bowl_01',1770,1980,900)
  return p
}
export function wardrobe(){
  const p=project(3500,2800)
  p.title='Skříň pod šikminou'
  p.room.height=2870;p.room.slope=-1150
  p.objects.push(create('attic',{x:260,y:0,w:2850,h:2750,slope:-940,front:'linen',mat:'oak_veneer_01',open:true,
    sections:[{fixed:760,shelves:4},{fixed:1050,rod:true,drawers:2,drawerHeight:210,shelves:1,levels:[1910]},{shelves:5}]}))
  return p
}
export const sketch=()=>({shape:'rect',mode:'extrude',plane:'XY',w:1200,d:600,h:38,sides:6,dx:-120,dy:80,scale:.72,angle:360,
  points:[[0,0],[1200,0],[1200,380],[950,600],[0,600]],constraints:[],ops:[]})
export const operation=op=>({op,shape:'circle',w:120,d:120,x:240,y:180,z:-5,h:60,r:5,edge:0,count:3,angle:60})
export function cadObject(spec,result,props={}){
  const [w,d,h]=result.dimensions
  return bare('cad','Vlastní těleso',w,h,d,{x:800,y:650,z:850,spec,mesh:result,...props})
}
export async function design(build){
  const p=project(3000,2450)
  p.title='Deska s otvorem'
  const s={...sketch(),shape:'poly',h:55,ops:[operation('cut'),{...operation('fillet'),r:10}]}
  p.objects.push(cadObject(s,await build(s),{name:'Zaoblená deska',mat:'oak_veneer_01'}))
  return p
}
