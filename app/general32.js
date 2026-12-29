// Dimensional shopping choices are deliberately separate from drilling recipes.
// A size in this list is a workshop request, not a supplier's machining drawing.
import {makeIndex31,searchComponents31} from './components31.js'

const items=[]
const note='Dílenská volba do nákupu bez vrtání. Rozměr upravte podle měření. Před obráběním ověřte konkrétní variantu a upevnění.'
function add(category,name,type,sizes,tags='',fastener=false,unit='ks'){
  for(const size of sizes){
    const id='shop-'+category+'-'+name+'-'+size
    items.push(Object.freeze({id,brand:'',code:'',category,name:name+' · '+size,size,kind:'hardware',type,tags,unit,
      purchaseCategory:fastener?'fastener':'hardware',general:true,note,holes:Object.freeze([])}))
  }
}
const screws=(a,b)=>a.flatMap(d=>b.map(l=>'Ø'+d+' × '+l+' mm'))
add('Kolíky','Dřevěný kolík','dowel',['Ø8 × 30 mm','Ø6 × 30 mm','Ø8 × 35 mm','Ø8 × 40 mm','Ø10 × 40 mm'],'buk spojovaci koliky drazkovany',true)
add('Policové podpěrky','Podpěrka police','shelf',['Ø5 mm','Ø6 mm','Ø8 mm'],'podperky polic',false)
add('Panty a podložky','Skrytý pant','hinge',['Naložený · Ø35 mm','Polonaložený · Ø35 mm','Vložený · Ø35 mm'],'nabytkovy miskovy')
add('Panty a podložky','Podložka pantu','plate',['0 mm','3 mm'],'krizova podlozky')
add('Lamely','Spojovací lamela','custom',['č. 0','č. 10','č. 20'],'lamelka plochy kolik lamelovaci',true)
add('Konfirmáty','Konfirmát','confirmat',screws([7],[50,70]),'spojovaci',true)
add('Vruty a šrouby','Vrut do dřeva','screw',[...screws(['3,5'],[16,25,30]),...screws([4],[16,30,40,50,60])],'zapustny',true)
add('Vruty a šrouby','Eurošroub','screw',screws(['6,3'],[11,13,16]),'eurovrut euro sroub',true)
add('Excentrické spojky','Excentr s čepem','cam',['Ø15 mm','Ø20 mm'],'excentry cepem rozebiratelny',true,'sada')
add('Závitová pouzdra','Závitová vložka','custom',['M4','M6','M8'],'zavitove vlozky mufna zavrtna matice',true)
add('Spojovací šrouby','Spojovací šroub s pouzdrem','bolt',['M4','M6'],'spojovaci srouby pouzdro',true,'sada')
add('Spojovací úhelníky','Úhelník','custom',['20 × 20 mm','30 × 30 mm','40 × 40 mm'],'uhel roh rohac',true)
add('Řady otvorů','Lišta pro podpěrky','system32',['Rozteč 32 mm · Ø5 mm'],'policova rady otvoru lišta rastrová')
add('Úchytky','Úchytka','handle',[96,128,160,192,320].map(d=>'Rozteč '+d+' mm'),'roztec')
add('Úchytky','Knopka','handle',['Jeden šroub'],'knoflik kulate madlo')
add('Zásuvkové pojezdy','Pár výsuvů','slide',[300,350,400,450,500,550].map(d=>d+' mm'),'plnovysuv',false, 'pár')
add('Zásuvkové systémy','Sada zásuvky','slide',['400 mm','450 mm','500 mm'],'zasuvkove systemy bocnice suplik kovove',false,'sada')
add('Výklopy','Výklop čela','custom',['Horní','Sklopný'],'vyklop mechanismus vzpera sklopka',false,'sada')
add('Závěsy skříněk','Závěs skříňky','hanger',['Levý','Pravý'],'zaves skrin zavěšení kuchyň stavitelný')
add('Šatní tyče','Šatní tyč','custom',['Ø25 mm','Ovál 30 × 15 mm'],'satni tyce garderoba vesak')
add('Šatní tyče','Držák šatní tyče','custom',['Ø25 mm','Ovál 30 × 15 mm'],'drzaky satni tyc ulozeni objimka')
add('Nožičky a sokly','Stavitelná nožka','custom',['80 mm','100 mm','120 mm','150 mm'],'noha nozicky soklova')
add('Nožičky a sokly','Soklový klip','custom',['K nožce'],'prichytka soklove klipy spona')
add('Krytky a dorazy','Samolepicí krytka','custom',['Ø12 mm','Ø14 mm','Ø20 mm'],'krytky zaslepky')
add('Krytky a dorazy','Magnet na dvířka','custom',['S protiplechem'],'magnety magneticka zapadka',false,'sada')
add('Krytky a dorazy','Doraz čela','custom',['Čirý · Ø8 mm','Čirý · Ø10 mm'],'tlumic dorazy bumpon')
add('Upevnění zad','Hřebíček na záda','custom',screws(['1,2'],[20,25]),'upevneni zad pripevneni zada hrebik',true)
add('Upevnění zad','Příchytka zad','custom',['S vrutem'],'upevneni pripevneni zad zada',true,'sada')
export const general32=Object.freeze(items)

export function makeSearch32(items){
  const index=makeIndex31(items)
  return query=>searchComponents31(query,'',index)
}
