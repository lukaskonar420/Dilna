// Recipes use the same formulas and editable parts as hand-drawn products.
// After insertion only the product's own nodes and parameters drive geometry.
export const presets={
  cabinet:'Skříň',shelves:'Knihovna',desk:'Stůl',
  shoe:'Botník s tyčemi',media:'TV stolek',nightstand:'Noční stolek',
  slats:'Lamelová příčka',wall:'Police s věšákem',bench:'Lavice s boxy',
  steps:'Schodový regál',sinkUnit:'Dřezová skříňka',wardrobe:'Vestavěná skříň',
  cornerDesk:'Rohový stůl',drillPanel:'Vzorek · šest stran',linenPress:'Komoda s úchytkami',incline:'Skříň pod šikminou',blank:'Od začátku'
}

const band=(edge,thickness=1)=>({edge,type:'ABS',material:'Dub přírodní',code:'ABS-DUB-'+thickness,color:'#ae7642',decor:'Dub',thickness,width:'T+4',trim:2,allowance:40})
const recipes={
  drillPanel(set,add){
    set('Vzorek obrábění',740,36,490,36,[['krok','Osová rozteč',32],['vrtak','Průměr vrtáku',5]])
    add('board','Deska','Šestistranný vzorek',{h:'H',materialCode:'VZ-36',assembly:'Vzorky/První série',operations:[
      {kind:'drill',face:'z+',u:50,v:60,diameter:'vrtak',depth:12,countU:10,stepU:'krok',countV:2,stepV:48},
      {kind:'drill',face:'z-',u:'w-55',v:45,through:true,diameter:24},
      ...['x-','x+','y-','y+'].map((face,i)=>({kind:'drill',face,u:160+i*40,v:'h/2',diameter:8,depth:24})),
      {kind:'slot',face:'z+',u:50,v:172,width:'w-100',height:9,depth:7},
      {kind:'pocket',face:'z+',points:[[70,230],[270,230],[300,290],[240,350],[70,350]],depth:12},
      {kind:'cutout',face:'z+',u:'w-244',v:'d-208',width:170,height:130},
      {kind:'round',face:'z+',edge:'y+',radius:5},
      {kind:'chamfer',face:'z+',edge:'y-',width:3,angle:45}
    ]})
  },
  linenPress(set,add){
    set('Komoda Javor',960,890,480,18,[['patra','Počet zásuvek',4],['roztec','Rozteč úchytky',128],['sokl','Výška soklu',84]],{front:'sage'})
    add('board','Bok','Bok korpusu',{assembly:'Korpus',count:2,w:'T',x:'i*(W-w)',h:'H-T',bands:[band('y+')]})
    add('board','Puda','Horní deska',{assembly:'Korpus',z:'H-h',bands:['x-','x+','y-','y+'].map(e=>band(e,2))})
    add('board','Dno','Dno',{assembly:'Korpus',x:'T',w:'W-2*T',z:'sokl',bands:[band('y+')]})
    add('board','Sokl','Sokl',{assembly:'Korpus/Sokl',x:'T',w:'Dno.w',y:'D-60-T',d:'T',h:'sokl',mat:'ink'})
    add('back','Zada','Záda',{assembly:'Korpus',x:'T',w:'Dno.w',z:'Dno.z+Dno.h',d:'B',h:'Puda.z-z'})
    add('drawer','Box','Zásuvka',{assembly:'Zásuvky',x:'Dno.x+G/2',y:'B+12',count:'patra',z:'Zada.z+G/2+i*Zada.h/n',h:'Zada.h/n-G',w:'Dno.w-G',d:'D-B-12',face:'T',mat:'@front',
      hardware:[{target:'front',type:'handle',name:'Úchytka · ukázková',code:'U-01',count:1,u:'w/2',v:'h/2',face:'y+',holes:[{u:'-roztec/2',v:0,diameter:5,through:true,countU:2,stepU:'roztec'}]},
        {target:'b',type:'slide',name:'Pár pojezdů',code:'P-01',count:1}]})
  },
  incline(set,add){
    set('Knihovna pod šikminou',1350,1960,360,18,[['pokles','Pokles vpravo',680],['polic','Počet polic',4]])
    add('board','Levy','Levý bok',{w:'T',h:'H',assembly:'Korpus'})
    add('board','Pravy','Pravý bok',{x:'W-w',w:'T',h:'H-pokles',assembly:'Korpus'})
    add('board','Dno','Dno',{x:'T',w:'W-2*T',assembly:'Korpus'})
    add('profile','Zada','Zkosená záda',{x:'T',z:'T',w:'Dno.w',d:'B',h:'H-2*T',assembly:'Korpus',points:[[0,0],['w',0],['w','h-pokles'],[0,'h']]})
    add('profile','Vrsek','Šikmá čelní lišta',{x:'T',y:'D-T',d:'T',z:'H-54-pokles',w:'Dno.w',h:'pokles+54',assembly:'Korpus',points:[[0,'pokles'],['w',0],['w',54],[0,'h']]})
    add('shelf','Police','Police',{x:'T',y:'B',w:'Dno.w',d:'D-B-10',count:'polic',z:'T+(i+1)*(Pravy.h-T)/(n+1)-h/2',assembly:'Vnitřek',bands:[band('y+')]})
  },
  sinkUnit(set,add){
    set('Dřezová skříňka s výřezem',850,910,640,18,[
      ['sokl','Výška soklu',130],['presah','Přesah vpředu',25],['plocha','Pracovní deska',38],
      ['otvorW','Šířka výřezu','W-200'],['otvorD','Hloubka výřezu','D-210'],
      ['posun','Posun výřezu X',0],['zlab','Odstup od zad',90]
    ],{front:'night'})
    add('board','Deska','Pracovní deska',{z:'H-h',h:'plocha',cuts:[{x:'(w-otvorW)/2+posun',y:'zlab',w:'otvorW',d:'otvorD'}]})
    add('board','Boky','Bočnice',{count:2,x:'i*(W-w)',z:'sokl',w:'T',h:'Deska.z-z',d:'D-presah-T'})
    add('board','Dno','Dno',{x:'T',z:'sokl',w:'W-2*T',d:'Boky.d'})
    add('beam','Sokl','Soklová lišta',{y:'Boky.d-60-d',h:'sokl',d:'T',mat:'ink'})
    add('beam','Pricky','Horní spojnice',{count:2,x:'T',y:'i*(Boky.d-d)',z:'Deska.z-h',d:'T',h:82,w:'Dno.w'})
    add('door','Dvere','Křídlo',{count:2,x:'i*W/n+G/2',y:'Boky.d',z:'sokl+G/2',d:'T',w:'W/n-G',
      h:'Boky.h-G',hand:'alternate',swing:98,mat:'@front'})
  },
  wardrobe(set,add){
    set('Vestavěná skříň se šatní tyčí',2400,2450,615,19,[
      ['pole','Počet polí',3],['patra','Police v poli',4],['nika','Horní nika',385],
      ['sokl','Výška soklu',78],['odskok','Odstup police',12],
      ['svetlost','Světlost pole','(W-(pole+1)*T)/pole']
    ],{front:'chalk'})
    add('board','Dno','Dno',{z:'sokl',y:'B',d:'D-B-T'})
    add('board','Horni','Půda',{z:'H-T',y:'B',d:'Dno.d'})
    add('back','Zada','Společná záda',{count:'min(1;ceil(B))',z:'sokl',d:'B',h:'H-sokl'})
    add('beam','Sokly','Soklová lišta',{count:2,y:'B+i*(Dno.d-45-d)',d:'T',h:'sokl',mat:'ink'})
    add('divider','Steny','Stojina',{count:'pole+1',x:'i*(svetlost+T)',y:'B',z:'Dno.z+Dno.h',w:'T',d:'Dno.d',h:'Horni.z-z'})
    add('shelf','Police','Police nad šatní tyčí',{count:'pole',x:'T+i*(svetlost+T)',y:'B',z:'Horni.z-nika-h',w:'svetlost',d:'Dno.d-odskok'})
    add('rod','Tyc','Šatní tyč',{x:'T',y:'B+(Dno.d-d)/2',z:'Police.z-h-55',d:26,h:26,w:'svetlost',axis:'x',mat:'metal'})
    add('shelf','Patra','Police',{count:'(pole-1)*patra',x:'T+(1+floor(i/patra))*(svetlost+T)',y:'B',
      z:'Steny.z+(i+1-patra*floor(i/patra))*(Police.z-Steny.z+h)/(patra+1)-h',w:'svetlost',d:'Police.d'})
    add('door','Dvere','Dvířka',{count:'pole',x:'G/2+i*W/n',y:'D-T',z:'sokl+G/2',w:'W/n-G',d:'T',h:'H-sokl-G',hand:'alternate',mat:'@front'})
  },
  cornerDesk(set,add){
    set('Rohový stůl se zásuvkami',1780,755,1340,30,[
      ['rameno','Hloubka hlavní desky',670],['modul','Šířka kontejneru',505],
      ['pocet','Počet zásuvek',3],['sila','Tloušťka korpusu',18],['odsazeni','Odsazení podnože',50]
    ],{front:'night'})
    add('plan','Deska','Rohová deska',{z:'H-h',points:[[0,0],['w',0],['w','rameno'],['modul+40','rameno'],['modul+40','d'],[0,'d']]})
    add('beam','Nohy','Noha',{count:2,x:'W-w-odsazeni',y:'odsazeni+i*(rameno-2*odsazeni-d)',w:55,d:55,h:'Deska.z',mat:'ink'})
    add('beam','Lub','Zadní lub',{x:'modul+20',y:'odsazeni',z:'Deska.z-h',w:'Nohy.x-x',d:'sila',h:110})
    add('board','Boky','Bok kontejneru',{count:2,x:'20+i*(modul-w)',y:'D-rameno',w:'sila',d:'rameno-20-sila',h:'Deska.z'})
    add('board','Dno','Dno kontejneru',{x:'Boky.x+sila',y:'Boky.y',w:'modul-2*sila',d:'Boky.d',h:'sila'})
    add('drawer','Suplik','Zásuvka',{count:'pocet',x:'Dno.x+G/2',y:'Boky.y+10',z:'Dno.h+i*(h+G)+G/2',face:'sila',
      w:'Dno.w-G',d:'Boky.d+sila-10',h:'(Boky.h-Dno.h)/n-G',mat:'@front'})
  },
  shoe(set,add){
    set('Botník s tyčemi',860,710,340,22,[
      ['patra','Počet pater',3],['tyce','Tyčí na patro',5],['prumer','Průměr tyče',18],
      ['okraj','Odsazení tyčí',42],['spodek','Od podlahy',58]
    ])
    add('board','Boky','Bočnice',{count:2,x:'i*(W-w)',w:'T',h:'H-T'})
    add('board','Vrsek','Horní deska',{z:'Boky.h'})
    add('beam','Vyztuha','Zadní výztuha',{x:'T',z:'Boky.h-h',w:'W-2*T',d:'T',h:85,mat:'ink'})
    add('rod','Tyce','Nosná tyč',{count:'patra*tyce',axis:'x',x:'T',w:'Vyztuha.w',d:'prumer',h:'prumer',
      y:'(D-d)/2+(i-tyce*floor(i/tyce)-(tyce-1)/2)*(D-2*okraj-d)/max(1;tyce-1)',
      z:'spodek+floor(i/tyce)*(Boky.h-spodek)/patra',mat:'metal'})
  },
  media(set,add){
    set('TV stolek s průchodkou',1740,510,420,19,[
      ['okraj','Šířka krajní sekce','round(W/4)'],['podnoz','Výška nožek',95],
      ['police','Počet polic',1],['prumer','Průchodka Ø',58],['kanal','Prostor pro kabely',60]
    ],{front:'night'})
    add('board','Deska','Horní deska',{z:'H-h'})
    add('board','Dno','Dno',{z:'podnoz'})
    add('beam','Nohy','Nožka',{count:4,x:'32+(i-2*floor(i/2))*(W-64-w)',y:'32+floor(i/2)*(D-64-d)',w:42,d:42,h:'podnoz',mat:'ink'})
    add('beam','Stred','Středová podpěra',{x:'(W-w)/2',y:'(D-d)/2',w:'Nohy.w',d:'Nohy.d',h:'Nohy.h',mat:'ink'})
    add('board','Boky','Bočnice',{count:2,x:'i*(W-w)',y:'B',z:'Dno.z+Dno.h',w:'T',d:'D-B-T',h:'Deska.z-z'})
    add('divider','Pricky','Příčka',{count:2,x:'okraj+i*(W-2*okraj-w)',y:'B',z:'Boky.z',w:'T',d:'Boky.d',h:'Boky.h'})
    add('back','Zada','Záda s průchodkou',{count:'min(1;ceil(B))',d:'B',z:'Boky.z',h:'Boky.h',plane:'xz',
      cuts:[{x:'(w-prumer)/2',y:'h-prumer-15',w:'prumer',circle:true,depth:0}],mat:'ink'})
    add('shelf','Police','Police pro elektroniku',{count:'police',x:'Pricky.x+Pricky.w',y:'B+kanal',z:'Boky.z+(i+1)*(Boky.h+h)/(n+1)-h',
      w:'W-2*x',d:'Pricky.d-kanal'})
    add('door','Dvere','Krajní dvířka',{count:2,x:'G+i*(W-okraj)',y:'D-d',z:'Boky.z+G',w:'okraj-2*G',d:'T',h:'Boky.h-2*G',hand:'alternate',swing:95,mat:'@front'})
  },
  nightstand(set,add){
    set('Noční stolek s nikou',510,615,410,18,[
      ['nika','Výška niky',124],['zasuvky','Počet zásuvek',2],['sokl','Výška soklu',62],
      ['ustup','Odsazení soklu',28],['prumer','Otvor pro kabel Ø',45]
    ],{front:'sage'})
    add('board','Vrsek','Deska s průchodkou',{z:'H-T',cuts:[{x:'w-prumer-45',y:'T+15',w:'prumer',circle:true,depth:0}]})
    add('beam','Sokl','Podélná část soklu',{count:2,x:'ustup',y:'ustup+i*(D-2*ustup-d)',w:'W-2*ustup',d:'T',h:'sokl',mat:'ink'})
    add('beam','Pricky','Bok soklu',{count:2,x:'ustup+i*(Sokl.w-w)',y:'Sokl.y+Sokl.d',w:'T',d:'D-2*y',h:'sokl',mat:'ink'})
    add('board','Dno','Dno',{z:'sokl'})
    add('board','Boky','Bočnice',{count:2,x:'i*(W-w)',y:'B',z:'Dno.z+Dno.h',w:'T',d:'D-B',h:'Vrsek.z-z'})
    add('back','Zada','Záda',{count:'min(1;ceil(B))',d:'B',z:'Boky.z',h:'Boky.h'})
    add('shelf','Nika','Dno niky',{x:'T',y:'B',z:'Vrsek.z-nika-h',w:'W-2*T',d:'Boky.d'})
    add('drawer','Suplik','Zásuvka',{count:'zasuvky',x:'Boky.w+G/2',y:'B+8',z:'Boky.z+G/2+i*(h+G)',
      w:'Nika.w-G',d:'D-y',h:'(Nika.z-Boky.z)/n-G',face:'T',extension:78,mat:'@front'})
  },
  slats(set,add){
    set('Lamelová příčka',1260,2400,160,32,[
      ['pocet','Počet lamel',16],['sirka','Šířka lamely',38],['hloubka','Hloubka lamely',72],
      ['odstup','Odsazení od kraje',35],['natoceni','Natočení lamel v °',0]
    ])
    add('beam','Prahy','Spodní a horní práh',{count:2,z:'i*(H-h)',mat:'ink'})
    add('beam','Lamely','Lamela',{count:'pocet',x:'(W-w)/2+(i-(n-1)/2)*(W-2*odstup-w)/max(1;n-1)',
      y:'(D-d)/2',z:'Prahy.h',w:'sirka',d:'hloubka',h:'H-2*Prahy.h',angle:'natoceni'})
  },
  wall(set,add){
    set('Nástěnné police s věšákem',920,930,285,22,[
      ['patra','Počet polic',3],['koliky','Počet kolíků',5],['ustup','Odsazení stojin',68],
      ['stojina','Šířka stojiny',58],['konzola','Výška konzoly',34]
    ])
    add('board','Stojiny','Nástěnná stojina',{count:2,x:'ustup+i*(W-2*ustup-w)',w:'stojina',d:'T',h:'H',mat:'ink'})
    add('shelf','Police','Nástěnná police',{count:'patra',y:'T',z:'(i+1)*(H-h)/n',d:'D-T'})
    add('beam','Konzoly','Konzola',{count:'2*Police.n',x:'Stojiny.x+(i-2*floor(i/2))*(W-2*ustup-w)',y:'T',
      z:'(floor(i/2)+1)*(H-Police.h)/Police.n-h',w:'Stojiny.w',d:'Police.d-30',h:'konzola',mat:'ink'})
    add('back','Vesak','Lišta věšáku',{x:'Stojiny.x+Stojiny.w',w:'W-2*x',d:'T',h:102})
    add('rod','Koliky','Věšákový kolík',{count:'koliky',axis:'y',x:'Vesak.x+(i+1)*Vesak.w/(n+1)-w/2',y:'Vesak.d',z:'(Vesak.h-h)/2',w:22,d:72,h:22,mat:'brass'})
  },
  bench(set,add){
    set('Lavice s úložnými boxy',1280,470,425,28,[
      ['boxy','Počet boxů',3],['prkna','Prkna sedáku',5],['mezera','Spára sedáku',7],
      ['sokl','Výška podnoží',55],['odsazeni','Odsazení podnoží',25]
    ],{mat:'chalk',front:'oak_veneer_03'})
    add('board','Sedak','Prkno sedáku',{count:'prkna',y:'i*(d+mezera)',z:'H-T',d:'(D-mezera*(n-1))/n',mat:'@front'})
    add('board','Dno','Dno lavice',{z:'sokl'})
    add('divider','Boky','Stěna boxu',{count:'boxy+1',x:'i*(W-w)/(n-1)',y:'B',z:'Dno.z+Dno.h',w:'T',d:'D-B',h:'Sedak.z-z'})
    add('beam','Patky','Patka příčky',{count:'Boky.n',x:'i*(W-w)/(n-1)',y:'odsazeni',w:'Boky.w',d:'D-2*y',h:'sokl',mat:'ink'})
    add('back','Zada','Záda boxů',{count:'min(1;ceil(B))',z:'Boky.z',h:'Boky.h',d:'B'})
  },
  steps(set,add){
    set('Schodový regál',1360,1430,335,22,[
      ['patra','Počet stupňů',4],['presah','Přesah police vpředu',12],
      ['vule','Odstup zadní hrany',16]
    ],{front:'chalk'})
    add('board','Stena','Vysoká bočnice',{w:'T',h:'H'})
    add('board','Dno','Dno',{x:'Stena.w',w:'W-x'})
    add('shelf','Stupne','Stupňovitá police',{count:'patra',x:'Stena.w',w:'Dno.w*(n-i)/n',z:'(i+1)*(H-Dno.h)/n'})
    add('divider','Boky','Vnější stojina',{count:'Stupne.n',x:'W-w-i*Dno.w/n',y:'vule',z:'Dno.h+i*(H-Dno.h)/n',w:'T',
      d:'D-presah-vule',h:'(H-Dno.h)/n-Stupne.h',mat:'@front'})
    add('divider','Pricky','Vnitřní příčka',{count:'Stupne.n-1',x:'W-w-(i+1)*Dno.w/Stupne.n',y:'Boky.y',
      z:'Boky.z+i*(Boky.h+Stupne.h)',w:'Boky.w',d:'Boky.d',h:'Boky.h',mat:'@front'})
  }
}

export function applyRecipe(o,add,parameter){
  if(!Object.hasOwn(recipes,o.pattern))return false
  recipes[o.pattern]((name,w,h,d,t,fields,overrides)=>{
    Object.assign(o,{name,w,h,d,t,params:fields.map(values=>parameter(...values))},overrides)
  },add)
  return true
}
