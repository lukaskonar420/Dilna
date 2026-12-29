// Public order references and machining presets. Keep workshop choices visible in note.
// The catalog is read-only. Adapters at the end produce editable project data.
const data=[]
const hafele='Häfele',hettich='Hettich',blum='Blum',lamello='Lamello',egger='EGGER',ostermann='Ostermann'
const hafeleUrl=path=>'https://www.hafele.com/us/en/product/'+path+'/'
const blumUrl=path=>'https://d2.blum.com/services/BEC003/'+path
const mm=value=>String(value).replace('.',',')
const sizeOf=(...dims)=>dims.map(mm).join(' × ')+' mm'
const hole=(diameter,depth,u=0,v=0,extra={})=>({u,v,diameter,depth,through:false,countU:1,countV:1,stepU:'',stepV:'',...extra})
const hardware=(id,brand,category,name,code,size,source,note,details={})=>{
  data.push({id,brand,category,name,code,size,source,note,kind:'hardware',type:'custom',holes:[],...details})
}

const dowels=hafeleUrl('wood-dowel-fluted/P-00861501')
const glued=hafeleUrl('wood-dowel-pre-glued-multi-grooved-fluted/P-00861500')
for(const [diameter,length,sku,glue] of [
  [8,30,'230'],[5,25,'025'],[5,30,'030'],[5,35,'035'],[6,25,'125'],[6,30,'130'],
  [8,25,'225'],[8,32,'232'],[8,35,'235'],[8,40,'240'],[8,50,'250'],[10,30,'330'],[10,50,'350'],
  [6,25,'125',true],[6,30,'130',true],[8,25,'225',true],[8,30,'230',true],[8,32,'232',true],[8,35,'235',true],[8,38,'238',true]
]){
  const size=sizeOf(diameter,length)
  hardware('dowel-'+diameter+'x'+length+(glue?'-glue':''),hafele,'Kolíky',
    (glue?'Dřevěný kolík s lepidlem ':'Dřevěný kolík drážkovaný ')+size,(glue?'267.84.':'267.83.')+sku,size,glue?glued:dowels,
    'Hloubka samostatného otvoru 12 mm je dílenská volba. Pro oba dílce zvolte spoj a zkontrolujte vůli pro lepidlo.',
    {type:'dowel',diameter,length,holes:[hole(diameter,12)],joint:'dowel',jointDefaults:{diameter,length}})
}
const confirmat=hafeleUrl('confirmat-connector-self-countersinking-with-tapered-tip/P-00861444')
for(const [id,code,drive] of [['confirmat-7x50','264.43.160','SW4'],['confirmat-7x50-pz3','264.44.180','PZ3']]){
  hardware(id,hafele,'Konfirmáty','Konfirmát 7 × 50 '+drive,code,'7 × 50 mm · hlava Ø10 mm',confirmat,
    'Samozápustná hlava. Průchod Ø7 a předvrtání v protikusu jsou dílenská volba. Ověřte podle desky a stupňovitého vrtáku.',
    {type:'confirmat',diameter:7,length:50,holes:[hole(7,'',0,0,{through:true})],joint:'confirmat',jointDefaults:{diameter:7,length:50}})
}
const minifix='https://files.hafele.co.uk/catalogfiles/www/14CFC294.pdf'
const bolt=hafeleUrl('haefele-connecting-bolt-minifix-system/P-00861784')
for(const [thickness,offset,depth,sku] of [
  [18,9,13.5,'034'],[15,7.5,12,'032'],[16,8,12.5,'033'],[19,9.5,14,'035'],
  [23,11.5,16.5,'264'],[26,13,18,'270'],[29,14.5,19.5,'291']
]){
  hardware('minifix-15'+(thickness===18?'':'-'+thickness),hafele,'Excentrické spojky',
    'Minifix 15 bez límce · od '+thickness+' mm','262.26.'+sku,'Ø15 × '+mm(depth)+' mm · A '+mm(offset)+' mm',minifix,
    'Hloubka pouzdra má toleranci +0,5 mm. Spoj přidá čep B34, otvor v hraně Ø8 a předvrtání Ø5 s dílenskou hloubkou 10 mm.',
    {type:'cam',diameter:15,minThickness:thickness,holes:[hole(15,depth)],joint:'cam',
      jointDefaults:{diameter:15,depth,offset,seat:34,pilot:5,pilotDepth:10,shaft:8,secondaryCode:'262.28.920',secondaryName:'Čep Minifix B34 L8'}})
}
hardware('minifix-b34',hafele,'Excentrické spojky','Čep Minifix B34 L8','262.28.920','B 34 mm · závit 8 mm',bolt,
  'Předvrtání Ø5 s dílenskou hloubkou 10 mm. V hraně protikusu je potřebný otvor Ø8. Při použití spoje Minifix už čep nevkládejte.',
  {type:'bolt',holes:[hole(5,10)]})

const plates=blumUrl('bro024_ep_dok_bsg_%24sen-my_%24aof_%24v1.pdf#page=17')
const clip=blumUrl('cliptopbmn_fl_dok_bus_%24sen-us_%24aof_%24v1.pdf#page=4')
const pattern=blumUrl('clp0001-td-032_td_dok_bau_%24sen_%24aof_%24v4.pdf#page=3')
const hinges='Panty a podložky'
const cupNote='Samostatně jen miska. Pro otvory křidélek a podložky zvolte spoj. '
// CLP0001 TD 032 v4. The overlay recipe cannot be reused for these cranked arms.
for(const [code,arm,fixing] of [
  ['71B3690','polonaložený','INSERTA'],['71B3650','polonaložený','na vruty'],
  ['71B3790','vložený','INSERTA'],['71B3750','vložený','na vruty']
]){
  hardware('blum-clip-'+code,blum,hinges,'CLIP top BLUMOTION 110° · '+arm+' · '+fixing,code,'Miska Ø35 mm',pattern,
    'Samostatný pant bez podložky a vrtání. Pro kompletní osazení volte přímo v nabídce Spoje odpovídající rameno a upevnění.',
    {type:'hinge',diameter:35})
}
for(const [id,code,inserta] of [['blum-clip','71B3590',true],['blum-clip-screw','71B3550',false]]){
  hardware(id,blum,hinges,'CLIP top BLUMOTION 110° '+(inserta?'INSERTA':'na vruty'),code,'Ø35 × 13 mm · 45 × 9,5 mm',clip,
    cupNote+'Tabulka pro naložená dvířka 16–26 mm, TB 3–7 mm. '+(inserta?'INSERTA 2× Ø8 × 13 mm. ':'Předvrtání křidélek Ø2,5 × 10 mm je dílenská volba. ')+
    'Předvrtání podložky Ø2,5 × 12 mm je dílenská volba.',
    {type:'hinge',diameter:35,minThickness:16,maxThickness:26,holes:[hole(35,13)],drawing:pattern,joint:'hinge',
      jointDefaults:{diameter:35,depth:13,base:11,pitch:45,offset:9.5,pilot:inserta?8:2.5,pilotDepth:inserta?13:10,
        seat:37,platePitch:32,plate:2.5,plateDepth:12,secondaryCode:'173H7100',secondaryName:'Křížová podložka CLIP 0 mm'}})
}
for(const [id,distance,code] of [['blum-plate',0,'173H7100'],['blum-plate-3',3,'173H7130']])
hardware(id,blum,hinges,'Křížová podložka CLIP '+distance+' mm',code,'37 × 32 mm · dist. '+distance+' mm',plates,
  'Vruty Ø3,5 nebo Ø4. Předvrtání Ø2,5 × 12 mm je dílenská volba. Střed na boku 37 mm od přední hrany.',
  {type:'plate',holes:[hole(2.5,12,0,-16,{countV:2,stepV:32})],origin:{u:'d-37'}})
const sensys='https://shop.hettich.com/de_EN/Hinges/Sensys-hinge-series/Hinges/Sensys-110%C2%B0-hinge-with-integrated-silent-system-%28Sensys-8645i%29%2C-nickel-plated%2C-overlay%2C-Opening-angle-110%C2%B0%2C-TH-drilling-pattern-52-x-5-5-mm%2C-for-screwing-on-%28-%29/p/9073605'
const th52='https://www.hettich.com/fileadmin/Media_Center/Catalogue/Sensys_and_Intermat_Hinge_Brochure_WEB.pdf#page=15'
const sensysPlate='https://shop.hettich.com/gb_EN/Hinges/Intermat-hinge-series/Mounting-plates/Mounting-plates-for-Sensys-and-Intermat/Cross-mounting-plate-with-Direct-height-adjustment%2C-nickel-plated%2C-Hole-line-37-x-32-mm%2C-with-euro-screws-%28for-drilling-%C3%B8-5-x-12-mm%29%2C-distance-0-0-mm/p/9075080'
hardware('hettich-sensys',hettich,hinges,'Sensys 8645i 110° TH52 na vruty','9073605','Ø35 × 12,8 mm · 52 × 5,5 mm',sensys,
  cupNote+'Naložená dvířka 15–24 mm. Předvrtání křidélek max. Ø2,5 mm. Hloubka 10 mm je dílenská volba.',
  {type:'hinge',diameter:35,minThickness:15,maxThickness:24,holes:[hole(35,12.8)],drawing:th52,joint:'hinge',
    jointDefaults:{diameter:35,depth:12.8,base:12.5,pitch:52,offset:5.5,pilot:2.5,pilotDepth:10,
      seat:37,platePitch:32,plate:5,plateDepth:12,secondaryCode:'9075080',secondaryName:'Křížová podložka Sensys / Intermat 0 mm'}})
hardware('hettich-plate',hettich,hinges,'Křížová podložka Sensys / Intermat 0 mm','9075080','37 × 32 mm · Ø5 × 12 mm',sensysPlate,
  'Dva eurošrouby. Střed na boku 37 mm od přední hrany a ve výšce osy závěsu.',
  {type:'plate',holes:[hole(5,12,0,-16,{countV:2,stepV:32})],origin:{u:'d-37'}})
const accessories=clip.replace('#page=4','#page=6')
hardware('blum-restrictor',blum,hinges,'Omezovač úhlu CLIP top BLUMOTION','70T3553','86°',accessories,'Příslušenství závěsu, bez vrtání.')
hardware('blum-spacer',blum,hinges,'Distanční vložka pod misku','70T3507.21','1,5 mm',accessories,'Při použití přepočítejte polohu a přesah dvířek.')
hardware('blum-cap',blum,hinges,'Krytka misky CLIP top','70T3504','Ø35 mm',accessories,'Pro šroubovanou variantu. Nelze použít na INSERTA.')

const shelfSource='https://catalog.hettich.com/General/TA_2025/de_DE/catalogs/TA_2025_de_DE/pdf/save/bk_828.pdf'
const shelf='Policové podpěrky'
for(const [id,code,name,length,depth,offset] of [
  ['shelf-5','16181','Podpěrka s osazením',8,9,3.75],['shelf-5x24','25124','Válcová podpěrka',24,12,2.5]
]){
  hardware(id,hettich,shelf,name+' Ø5',code,sizeOf(5,length),shelfSource,
    'Střed otvoru '+mm(offset)+' mm pod spodní plochou police. Hloubka '+depth+' mm je dílenská volba.',
    {type:'shelf',diameter:5,length,holes:[hole(5,depth)],joint:'shelf',jointDefaults:{diameter:5,depth,offset}})
}
hardware('shelf-sekura',hettich,shelf,'Sekura 8 pro sklo','47609','Ø5 × 8 mm',shelfSource,
  'Otvor v bočnici. Hloubka 9 mm je dílenská volba.',{type:'shelf',holes:[hole(5,9)]})
hardware('shelf-alfa',hettich,shelf,'Alfa Glass','9131209','sklo 8–12 mm',shelfSource,'Pro skleněné police, bez šablony vrtání.')
for(const [suffix,finish] of [['711','nikl'],['515','mosaz'],['113','bronz']]){
  hardware('shelf-'+suffix,hafele,shelf,'Podpěrka police · '+finish,'282.04.'+suffix,'Ø5 × 8 mm',
    hafeleUrl('shelf-support-5-mm/P-00861929'),'Otvor v bočnici. Hloubka 9 mm je dílenská volba.',
    {type:'shelf',holes:[hole(5,9)]})
}

const rastex='https://catalog.hettich.com/General/TA_2020/en_DE/catalogs/TA_2020_en_DE/pdf/print/bk_736.pdf#page=1'
const rastexDrawing='https://catalog.hettich.com/Further_Products/CC_HUS_Connecting_technology_2016/en_US/catalogs/CC_HUS_Connecting_technology_2016_en_US/pdf/complete.pdf#page=10'
const twister='https://catalog.hettich.com/General/TA_2025/en_DE/catalogs/TA_2025_en_DE/pdf/save/bk_754.pdf'
for(const [thickness,depth,code] of [
  [15,12.2,'79457'],[16,12.7,'25062'],[18,13.4,'13957'],[18,13.4,'13961'],[19,13.7,'25064'],[22,15.7,'25066'],[29,19.2,'79484']
]){
  hardware('rastex-'+code,hettich,'Excentrické spojky',
    'Rastex 15 bez límce · '+thickness+' mm · '+(code==='13961'?'bez úpravy':'nikl'),
    code,'Ø15 × '+mm(depth)+' mm · A '+mm(thickness/2)+' mm',rastex,
    'Pro desku '+thickness+' mm. Spoj vloží čep DU 232 T, otvor v hraně Ø8 a předvrtání Ø5 s dílenskou hloubkou 13 mm.',
    {type:'cam',diameter:15,minThickness:thickness,maxThickness:thickness,drawing:rastexDrawing,holes:[hole(15,depth)],joint:'cam',
      jointDefaults:{diameter:15,depth,offset:thickness/2,seat:34,pilot:5,pilotDepth:13,shaft:8,secondaryCode:'20058',secondaryName:'Čep Twister DU 232 T'}})
}
for(const [code,model,length] of [['20058','232',30],['20056','243',20]]){
  hardware('twister-'+model,hettich,'Excentrické spojky','Čep Twister DU '+model+' T',code,length+' mm · předvrtání Ø5 mm',twister,
    'Pro Rastex 15, osa pouzdra '+(length+4)+' mm od hrany. Hloubka předvrtání 13 mm je dílenská volba.',
    {type:'bolt',holes:[hole(5,13)],length})
}

const slides='Zásuvkové pojezdy'
const movento=blumUrl('me17392873_ep_dok_bau_%24sen_%24aof_%24v2.pdf#page=18')
const moventoDrawing=blumUrl('me17392873_ep_dok_bau_%24sen_%24aof_%24v2.pdf#page=26')
// Sheet 26, runner 760H, fastener B. The local y axis grows towards the front.
// Do not extrapolate the extra rear fixing of 550 and 600 from the drawing scale.
for(const length of [500,250,270,300,320,350,380,400,420,450,480,520,550,600]){
  const offsets=length>520?[]:[18,0,-32,...(length<=270?[-160]:length<=350?[-224]:[-224,-256])]
  hardware('blum-movento-'+length,blum,slides,'MOVENTO 760H · '+length,'760H'+length+'0S','NL '+length+' mm · 40 kg',movento,
    'Jeden bok. '+(offsets.length?
      'Upevnění B od čela '+offsets.map(u=>37-u).join(', ')+' mm. Zvolte výšku osy. Předvrtání Ø5 × 13 mm je dílenská volba pro 661.1450.HG.':
      'Polohu zadního šroubu ověřte v montážním výkresu. Bez šablony vrtání.'),
    {type:'slide',length,drawing:moventoDrawing,origin:{u:'d-37'},holes:offsets.map(u=>hole(5,13,u))})
}
const screws='Vruty a šrouby'
for(const [side,label] of [['left','levá'],['right','pravá']]){
  hardware('blum-lock-'+side,blum,slides,'Spojka MOVENTO · '+label,'T51.7601','bočnice do 16 mm',movento,
    'Pro každou zásuvku objednejte levou i pravou. Šikmé vrtání proveďte pomocí šablony T65.1000.02.',
    {drawing:movento.replace('#page=18','#page=20')})
}
hardware('spax-4x40','SPAX',screws,'Vrut se zápustnou hlavou PZ2 W 4C MH','1081010400405','4 × 40 mm',
  'https://www.demos-trade.cz/spax-vrut-4x40mm-zapustna-hlava-pz-w-4c-mh/',
  'Kód výrobce dle Démos 360723. Průchod Ø4 a předvrtání Ø2,5 mm jsou dílenská volba podle materiálu.',
  {type:'screw',diameter:4,length:40,joint:'screw',jointDefaults:{diameter:4,length:40,pilot:2.5},holes:[hole(4,'',0,0,{through:true})]})
hardware('blum-system',blum,screws,'Systémový šroub MOVENTO B','661.1450.HG','6 × 14,5 mm',moventoDrawing,
  'Samostatná položka. Vrtání obsahuje šablona pojezdu MOVENTO 760H do NL 520.')
hardware('blum-chipboard',blum,screws,'Vrut MOVENTO A','609.1500','3,5 × 15 mm',moventoDrawing,
  'Pro montáž A. Pro tuto variantu zvolte předvrtání podle desky a montážního výkresu.')
const quadroUrl='https://shop.hettich.com/gb_EN/Runner-systems/Concealed-drawer-runners/Quadro-drawer-runners/Quadro-V6/Quadro-V6-with-Silent-System%2C-500-mm%2C-'
for(const [code,side,description] of [['9236880','left','levý'],['9236881','right','pravý']]){
  hardware('quadro-v6-500-'+side,hettich,slides,'Quadro V6 Silent System · nasazení · '+description,code,'NL 500 mm · b1 288 / b2 224 mm',
    quadroUrl+side+'/p/'+code,'Bočnice zásuvky do 16 mm. Rozměry C 455 mm a D 45 mm. Objednejte také opačnou stranu.',
    {type:'slide',length:500})
}
// EB 20 slide-on runners with catches are a separate family from the plug-on pair above.
const tuI='https://catalog.hettich.com/General/TuI_2025/en_DE/catalogs/TuI_2025_en_DE/pdf/save/'
const quadroDrawing=tuI+'bk_781.pdf'
for(const [length,b1,sl,sr,pl,pr] of [
  [250,142,'9049306','9049307','9111359','9111360'],[300,192,'9047647','9047648','9105123','9105124'],
  [350,192,'9047662','9047666','9105929','9105931'],[400,224,'9047735','9047736','9105121','9105122'],
  [450,256,'9047751','9047752','9105907','9105908'],[500,288,'9047770','9047771','9105118','9105119'],
  [550,288,'9047774','9047775','9111355','9111356'],[600,352,'9047625','9047626']
]){
  for(const [code,side,mode] of [[sl,'levý','Silent System'],[sr,'pravý','Silent System'],[pl,'levý','Push to open'],[pr,'pravý','Push to open']]){
    if(!code)continue
    const offsets=[0,-32,32-b1,-b1]
    hardware('quadro-'+code,hettich,slides,'Quadro V6 '+mode+' · nasunutí · '+side,code,
      'NL '+length+' mm · EB 20 · 30 kg',tuI+'bk_780.pdf',
      'Bočnice zásuvky do 16 mm. Hloubka korpusu min. '+(length+13)+' mm. Upevnění od čela '+offsets.map(u=>37-u).join(', ')+
      ' mm. Ø5 × 13 mm je dílenská volba pro eurošrouby 6,3 × 14 mm. Přidejte příchytku.',
      {type:'slide',length,drawing:quadroDrawing,origin:{u:'d-37'},holes:offsets.map(u=>hole(5,13,u))})
  }
}
for(const [code,label] of [['9144830','levá'],['9144841','pravá'],['9144597','pár']]){
  hardware('quadro-clip-'+code,hettich,slides,'Příchytka Quadro V6 · '+label,code,'nastavení +2 mm',quadroDrawing,
    'Pro nasunutí zásuvky na výsuvy. Výšku lze plynule upravit.',{unit:label==='pár'?'pár':'ks'})
}
hardware('atira-set',hettich,'Zásuvkové systémy','InnoTech Atira · bílé bočnice','9319126','470 × 70 mm',
  'https://shop.hettich.com/au_EN/Drawer-systems/InnoTech-Atira-drawer-system/InnoTech-Atira%2C-all-inclusive-sets/InnoTech-Atira-Drawer-side-profile-set%2C-470-x-70-mm%2C-white%2C-left-and-right/p/9319126',
  'Sada levé a pravé bočnice. Započítejte jednou na zásuvku.',{unit:'sada'})
const atira='https://catalog.hettich.com/Drawer_Systems/InnoTech_Atira_2024/en_NZ/catalogs/InnoTech_Atira_2024_en_NZ/pdf/complete.pdf#page=10'
const sides=['levá stříbrná','pravá stříbrná','levá bílá','pravá bílá']
for(const [length,...codes] of [
  [260,'9194390','9194391','9194404','9194405'],[300,'9194392','9194393','9194406','9194407'],
  [350,'9194394','9194395','9194408','9194409'],[420,'9194396','9194397','9194410','9194411'],
  [470,'9194398','9194399','9194412','9194413'],[520,'9194400','9194401','9194414','9194415'],
  [620,'9194402','9194403','9194416','9194417']
]){
  for(const [index,code] of codes.entries()){
    hardware('atira-'+code,hettich,'Zásuvkové systémy','InnoTech Atira · bočnice '+sides[index],code,sizeOf(length,70),atira,
      'Samostatná bočnice. Vyberte také opačnou stranu, držáky zad a vhodné výsuvy. U kompletní sady bočnice nepřidávejte.',{length})
  }
}
for(const [index,code] of ['1062501','1062502','9194627','9194628'].entries()){
  hardware('atira-'+code,hettich,'Zásuvkové systémy','InnoTech Atira · spojka zad '+sides[index],code,'výška 70 mm',atira,
    'Spojka zadní stěny s bočnicí zásuvky. Zvolte levou i pravou.')
}

const hospa=hafeleUrl('flat-head-screw-hospa-countersunk-head-pz-fully-threaded/P-00900057')
for(const [diameter,length,sku] of [
  [3,13,'522'],[3,16,'543'],[3,17,'540'],[3.5,15,'639'],[3.5,20,'657'],[3.5,25,'675'],[4,30,'862']
]){
  const pair=length>=25,pilot=diameter===4?2.5:2
  hardware('hospa-'+sku,hafele,screws,'Vrut HOSPA PZ'+(diameter===3?1:2)+' · '+sizeOf(diameter,length),'015.31.'+sku,
    sizeOf(diameter,length),hospa,'Zápustná hlava, plný závit. '+(pair?
      'Průchod Ø'+mm(diameter)+' a předvrtání Ø'+mm(pilot)+' mm jsou dílenská volba podle materiálu.':
      'Předvrtání upravte podle materiálu a tloušťky.'),
    {type:'screw',diameter,length,...(pair?{joint:'screw',jointDefaults:{diameter,length,pilot},holes:[hole(diameter,'',0,0,{through:true})]}:{})})
}
hardware('hafele-m4',hafele,screws,'Šroub úchytky M4','022.35.253','M4 × 25 mm',
  hafeleUrl('threaded-screw-modified-truss-head-m4-combination-cross-slot-galvanized/P-01299342'),
  'Průchozí otvor Ø4,5 mm je dílenská volba. Při použití šablony úchytky nevkládejte další otvory.',
  {holes:[hole(4.5,'',0,0,{through:true})]})
hardware('hafele-m6',hafele,'Závitová pouzdra','Rozpěrné pouzdro M6 · nylon','039.35.064','Ø10 × 13 mm',
  hafeleUrl('spreading-dowel-nylon-m6/P-00900390'),'Pro metrický závit M6. Před vrtáním ověřte hloubku podle podkladu.')
for(const [thread,outer,length,code] of [[4,8,8,'030.00.100'],[6,12,15,'030.00.324'],[8,14,15,'030.00.404'],[10,18.5,15,'030.00.502']]){
  hardware('socket-m'+thread,hafele,'Závitová pouzdra','Závrtné pouzdro s drážkou M'+thread,code,
    'vnější Ø'+sizeOf(outer,length),hafeleUrl('screw-in-socket-with-screwdriver-slot/P-00900376'),
    'Uvedený průměr je vnější závit pouzdra. Předvrtání zvolte podle tvrdosti materiálu.')
}
for(const [code,length,pack] of [['012.14.908',8,'Big-Pack'],['013.14.908',8,'Orga-Box'],['013.14.930',16,'Orga-Box']]){
  hardware('varianta-'+code.replaceAll('.',''),hafele,screws,'Eurošroub Varianta PZ2 · '+pack,code,sizeOf(6,length),
    hafeleUrl('euro-screw-haefele-varianta-countersunk-head-pz-steel-fully-threaded-for-5-mm-drill-holes-in-wood/P-00900098'),
    'Zápustná hlava. Otvor Ø5 mm, hloubku zvolte podle tloušťky připevňovaného kování.')
}
for(const [pitch,sku] of [[10,'902'],[20,'904'],[25,'905'],[32,'906'],[46,'908']]){
  hardware('angle-'+pitch,hafele,'Spojovací úhelníky','Úhelník se čtyřmi otvory','260.28.'+sku,'rozteč '+pitch+' mm',
    hafeleUrl('corner-brace-with-4-screw-holes/P-00861603'),'Zvolte vruty a předvrtání podle materiálu. Přiřaďte jednou na spoj.',{pitch})
}
for(const [sku,model,color] of [['704','PZ3','bílá'],['731','šestihran','bílá'],['339','šestihran','černá']]){
  hardware('cap-'+sku,hafele,'Krytky','Krytka konfirmátu · '+model+' · '+color,'045.01.'+sku,sku==='704'?'Ø12 mm':'Ø12,5 mm',
    hafeleUrl('trim-cap-press-fit-in-confirmat-head-for-screws-with-central-hole-3.0-mm/P-00900317'),
    'Pro hlavu se středovým otvorem Ø3 mm. Ověřte provedení hlavy šroubu.')
}
const handles=hafeleUrl('bar-pull-1-2-12-mm-elemental/P-00854355')
for(const [pitch,sku] of [[76,'744'],[96,'751'],[108,'752'],[128,'753'],[192,'754'],[333,'755'],[486,'756'],[562,'757'],[638,'758']]){
  hardware('elemental-'+pitch,hafele,'Úchytky','Úchytka Elemental · '+pitch+' mm','101.20.'+sku,
    'rozteč '+pitch+' mm · tyč Ø12 mm',handles,
    'Kotva leží uprostřed mezi otvory. Průměr průchozích otvorů Ø5 mm je dílenská volba podle šroubu.',
    {type:'handle',pitch,holes:[hole(5,'',-pitch/2,0,{through:true,countU:2,stepU:pitch})]})
}
for(const [height,sku] of [[100,'219'],[120,'228'],[150,'237']]){
  hardware('leveler-'+height,hafele,'Nožičky a sokly','Stavitelná nožička M10 · '+height+' mm','637.19.'+sku,
    height+' mm +20 mm',hafeleUrl('adjustment-foot-2-part/P-00869978'),'Dvoudílná nožička, s nastavením výšky soklu.')
}
hardware('plinth-clip',hafele,'Nožičky a sokly','Soklová příchytka do drážky','637.45.915','hloubka drážky 6,5 mm',
  hafeleUrl('panel-clip-for-base-cabinet-levelers/P-00869982'),'Před frézováním zkontrolujte profil drážky a typ nožičky.')
for(const [code,force] of [['22K2310','420–1610'],['22K2510','930–2800'],['22K2710','1730–5200'],['22K2910','3200–9000']]){
  hardware('aventos-'+code,blum,'Výklopy','AVENTOS HK top · LF '+force,code,'75–107° · LF '+force,
    blumUrl('me6027635_ep_dok_bau_%24sen_%24aof_%24v2.pdf#page=16'),
    'Pár zdvihačů. LF je výška skříňky v mm krát hmotnost čela v kg se započtením dvojnásobné hmotnosti úchytky.',{unit:'pár'})
}
for(const [code,side,description,region] of [['1066278','left','levý','by'],['1066279','right','pravý','uy']]){
  hardware('sah-'+side,hettich,'Závěsné systémy','Závěs skříňky SAH 130 · '+description,code,'odsazení min. 16 mm',
    'https://shop.hettich.com/'+region+'_EN/Further-products/Cabinet-suspension-brackets-and-suspension-rails/SAH-130-cabinet-suspension-brackets%2C-inside-the-cabinet-body/SAH-130-'+side+'/p/'+code,
    'Montáž uvnitř korpusu. Ověřte polohu zad, lištu a kotvení ke stěně.',{type:'hanger'})
}

const biscuits='https://lamello.com/fileadmin/Downloads/Katalog/2025/Catalogue_EN_2025_2026.pdf#page=46'
for(const [model,code,length,width,thickness] of [
  ['20','144020',56,23,4],['10','144010',53,19,4],['0','144000',47,15,4],['H9','144009',38,12,3]
]){
  hardware('biscuit-'+model,lamello,'Lamely','Dřevěná lamela '+model,code,sizeOf(length,width,thickness),biscuits,
    'Fréza '+(model==='H9'?'78 × 3 × 22':'100 × 4 × 22')+' mm. Kód balení 1 000 ks, spotřeba v kusech. Frézujte podle šablony výrobce.')
}
const cabineo='https://lamello.com/fileadmin/Downloads/Broschueren/Produktbroschuere_light/PDF/Product_brochure_EN.pdf#page=14'
for(const [code,name,size] of [
  ['186360','spojka','33,8 × 16,5 × 10,8 mm'],['186365','spojka černá','33,8 × 16,5 × 10,8 mm'],
  ['186380','šroub 12','12 mm'],['186382','šroub 8','8 mm'],['186384','šroub 8 M6','8 mm · M6'],
  ['186386','policová podpěrka 5','Ø5 mm'],['186388','policová podpěrka 3','Ø3 mm']
]){
  hardware('cabineo-'+code,lamello,'Rozebíratelné spoje','Cabineo X · '+name,code,size,cabineo,
    'Kód balení 500 ks, spotřeba v kusech. Tělo a šroub se vybírají zvlášť. Pro kapsu použijte CAM podklady Lamello.',
    {drawing:'https://lamello.com/fileadmin/products/Operating_instructions_Cabineo_X.pdf#page=1'})
}

// The colour chips approximate the decor only. They are not colour measurements.
const boards={chipboard:'Dřevotřískové desky',mdf:'MDF',hdf:'HDF',plywood:'Překližky',solid:'Masivní dřevo'}
function board(id,type,brand,name,code,decor,color,length,width,thickness,source,note){
  data.push({id,kind:'board',category:boards[type],type,brand,name,code,decor,color,length,width,thickness,
    material:brand+' '+name,size:sizeOf(length,width,thickness),source,note})
}
const bands={ABS:'ABS',PVC:'PVC',veneer:'Dýha'}
function band(id,type,brand,name,code,decor,color,width,thickness,source,note){
  data.push({id,kind:'band',category:bands[type]+' · hrany',type,brand,name,code,decor,color,width,thickness,
    material:brand+' '+bands[type],size:sizeOf(width,thickness),source,note})
}
const range='https://downloads.egger.com/static/czech/BR_edc24_perfectsense_portfolio_cz_2024.pdf#page=7'
const eggerNote='Kód uvádí dekor a strukturu kolekce 24+. Odstín náhledu je orientační.'
for(const [decorCode,structure,decor,color] of [
  ['W1000','TM9','Prémiově bílá','#f2f1e9'],['U740','TM9','Taupe tmavá','#918577'],
  ['U960','TM9','Onyxově šedá','#616160'],['U999','TM9','Černá','#242426'],
  ['U999','TM28','Černá','#242426'],['H3311','TM28','Dub Cuneo bělený','#d6ae88'],
  ['H3180','TM37','Dub Halifax hnědý','#8b6951'],['H1204','TM22','Jasan Lugano přírodní světlý','#e5c4a4'],
  ['H1227','TM12','Jasan Abano hnědý','#856244'],['H3041','TM12','Eukalyptus přírodní','#725345'],
  ['W1100','PM','Alpská bílá','#fafaf9'],['U399','PM','Granátově červená','#621d22'],
  ['U599','PM','Indigo modrá','#273136'],['U665','PM','Kamenná zelená','#50615c'],
  ['U702','PM','Kašmírově šedá','#c5bdb4'],['U767','PM','Kubanitově šedá','#887d71'],
  ['U961','PM','Grafitově šedá','#4a494b'],['U999','PM','Černá','#222225'],
  ['W1100','PG','Alpská bílá','#fafaf9'],['U999','PG','Černá','#171718']
]){
  const mdf=structure.startsWith('P'),code=decorCode+' '+structure,id=(decorCode+'-'+structure).toLowerCase()
  board('egger-'+id,mdf?'mdf':'chipboard',egger,'PerfectSense '+(mdf?'MDF':'DTD P2')+' · '+decor,
    code,decor,color,2800,2070,18,range,eggerNote)
  for(const width of [23,43])band('egger-abs-'+id+'-'+width,'ABS',egger,'ABS PerfectSense · '+decor,
    code,decor,color,width,1,range,eggerNote)
}
for(const t of [2.5,3,4,5,6]){
  board('hdf-'+String(t).replace('.','-'),'hdf','Kronospan','HDF '+mm(t)+' mm','','Přírodní','#b69469',2800,2070,t,
    'https://kronospan.com/en_US/products/view/kronobuild/fiberboard/high-density-fiberboard-hdf/high-density-fiberboard-hdf-706/',
    'Formát dle severoamerické nabídky. Objednací kód ověřte u místního dodavatele.')
}
const woodNote='Kód dodavatele BAUHAUS. Při nářezu respektujte směr vláken.'
for(const [thickness,code] of [[6.5,'22390477'],[9,'22390486'],[12,'22390495']]){
  board(thickness===6.5?'multiplex-birch':'multiplex-birch-'+thickness,'plywood','BAUHAUS','Bříza Multiplex BB/CP '+mm(thickness)+' mm',
    code,'Bříza','#dcbc8e',1200,600,thickness,'https://www.bauhaus.cz/preklizka-multiplex-'+code,woodNote)
}
for(const [length,width,code] of [[800,200,'14089216'],[800,400,'14089223'],[2200,500,'14089247'],[2200,600,'14089254']]){
  board(width===200?'solid-oak':'solid-oak-'+width,'solid','Exclusivholz','Dubová spárovka',code,'Dub','#b58a57',length,width,18,
    'https://www.bauhaus.cz/exclusivholz-sparovka-'+code,woodNote)
}
board('solid-beech','solid','BAUHAUS','Buková spárovka','14076418','Buk','#d9af8a',2000,400,18,
  'https://www.bauhaus.cz/sparovka-14076418',woodNote)
board('solid-spruce','solid','BAUHAUS','Smrková spárovka A/B','25864731','Smrk','#e8c99e',1200,600,18,
  'https://www.bauhaus.cz/sparovka-25864731',woodNote)
board('solid-standard','solid','Rettenmeier','Smrková spárovka Standard','20868659','Smrk','#ebd2aa',800,250,18,
  'https://www.bauhaus.cz/rettenmeier-standard-sparovka-20868659',woodNote)

const ostermannNote='Základní kód dekoru Ostermann. Před objednáním ověřte koncovku pro šířku, tloušťku a návin.'
for(const thickness of [2,1,3]){
  band('abs-white-'+thickness,'ABS',ostermann,'ABS hladká bílá','040.0020.','Bílá','#f6f5f3',23,thickness,
    'https://www.ostermann.eu/en/product/040-0020-abs-edging-white-smooth',ostermannNote)
}
band('abs-white-thin','ABS',ostermann,'Tenká ABS hladká bílá','T40.0019.','Bílá','#f6f5f4',23,0.4,
  'https://www.ostermann.eu/en/product/t40-0019-thin-abs-edging-white-smooth',ostermannNote)
band('birch-24','veneer',ostermann,'Dýha Multiplex · bříza broušená','070.0301.','Bříza','#d7b889',24,2,
  'https://www.ostermann.eu/en_GB/product/070-0301-wood-veneer-edging-multiplex-real-birch-sanded',ostermannNote)
band('wenge-24','veneer',ostermann,'Dýha s lepidlem · wenge broušená','071.9900.','Wenge','#493121',24,0.5,
  'https://www.ostermann.eu/en_GB/product/071-9900-wood-veneer-edging-pre-glued-wenge-sanded',ostermannNote)
for(const [id,width,thickness] of [[374,22,0.6],[376,22,1],[377,22,2],[214,42,2]]){
  band('pvc-ap-'+id,'PVC','Thermoplast','PVC AP '+id,'AP '+id,'Bez volby dekoru','#999999',width,thickness,
    'https://thermoplast.eu/wp-content/uploads/2018/10/Thermoplast_katalog_meblowy-eng.pdf#page=36',
    'AP označuje typ profilu. Doplňte dekor a jeho úplný objednací kód. Šedá barva je zástupná.')
}
band('pvc-white-2','PVC','Gepobal','PVC bílá','','Bílá','#f4f3f2',22,2,
  'https://gepobal.sk/pvc-hrana-biela-22mm-x-2mm/','Při objednávce potvrďte kód a odstín u prodejce.')

board('dtdl-w1000-st9','chipboard',egger,'Lamino Eurodekor DTDL · Prémiově bílá','W1000 ST9','Prémiově bílá','#f2f1e9',2800,2070,18,
  'https://www.demos-trade.cz/w1000-st9-premiove-bila-2800-2070-18/','Oboustranně laminovaná dřevotřísková deska. Kód dekoru a struktury.')
for(const [structure,t,page] of [['SM',18,'sm-snow-white-2800-2070-18-2/'],['BS',18,'bs-snow-white-2800-2070-18/'],
  ['BS',8,'bs-snow-white-2800-2070-8/'],['PD',18,'pd-snow-white-2800-2070-18/']]){
  board('dtdl-8685-'+structure.toLowerCase()+'-'+t,'chipboard','Kronospan','Lamino DTDL · Sněhově bílá '+t+' mm',
    '8685 '+structure,'Sněhově bílá','#f8f8f9',2800,2070,t,
    'https://www.demos-trade.cz/dtdl-8685-'+page,'Laminovaná dřevotřísková deska. Kód dekoru a struktury.')
}

const fasteners=new Set(['Kolíky','Konfirmáty','Excentrické spojky',screws,'Závitová pouzdra','Spojovací úhelníky','Lamely','Rozebíratelné spoje'])
function freeze(item){
  for(const value of Object.values(item))if(value&&typeof value==='object')freeze(value)
  return Object.freeze(item)
}
for(const c of data){
  if(c.kind==='hardware'){
    c.purchaseCategory=fasteners.has(c.category)?'fastener':'hardware'
    c.unit??='ks'
  }
}
export const components31=freeze(data)
const byId=new Map(data.map(c=>[c.id,c]))
export const findComponent31=id=>byId.get(id)

const words=s=>String(s).toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
  .replace(/haefele/g,'hafele').replace(/(\d),(?=\d)/g,'$1.').replace(/(\d)\s*mm\b/g,'$1')
  .replace(/(\d)\s*[×x*]\s*(?=\d)/g,'$1x').replace(/[^a-z0-9.]+/g,' ').trim()
const compact=s=>s.replace(/[ .]/g,'')
const aliases={
  dowel:'kolik kolicek tybl tyblik dubl spalik hmozdinka',confirmat:'konfirmat konfirmatovy',
  cam:'excentr excentricka spojka',bolt:'cep trn spojovaci',hinge:'pant zavěs miska panty zavesy',
  shelf:'podperka podpera police policovy nosnik policnik podpěry',plate:'podlozka montazni desticka',
  slide:'vysuv vysuvy pojezd kolejnice suplik supliky zasuvka zasuvky',handle:'uchytka uchytky madlo madla',
  screw:'vrut vruty sroub srouby',system32:'rada otvoru system 32',hanger:'zaves zaveseni zavesy'
}
const diameters=c=>new Set([c.diameter,...(c.holes??[]).map(h=>h.diameter),
  ...Array.from(String(c.size).matchAll(/[Øø⌀]\s*(\d+(?:[.,]\d+)?)/g),m=>m[1].replace(',','.'))]
  .map(Number).filter(n=>Number.isFinite(n)&&n>0))
export const makeIndex31=items=>items.map(c=>{
  const label=words([c.brand,c.category,c.name,c.size,c.decor,c.type,c.joint,aliases[c.type],c.tags].join(' '))
  const code=words(c.code)
  // Match "500" in a dimension or an entire SKU segment. A code like
  // 760H2500S must not appear when looking for a 500 mm runner.
  const numbers=new Set([...Array.from(diameters(c),String),...(label.match(/\d+(?:\.\d+)?/g)||[]),code,...code.split(/[ .]/)])
  return {c,text:label+' '+code,code:compact(code),numbers,diameters:diameters(c)}
})
const index=makeIndex31(data)
export function searchComponents31(query='',kind='',catalogue=index){
  const ds=[]
  const text=String(query).replace(/[Øø⌀]\s*(\d+(?:[.,]\d+)?)/g,(_,s)=>{ds.push(Number(s.replace(',','.')));return s})
  const tokens=words(text).split(/\s+/).filter(Boolean).map(word=>({
    word,dimension:/^\d+(?:\.\d+)?(?:x\d+(?:\.\d+)?)+$/.test(word),shortNumber:!/^0(?:\d|$)/.test(word)&&/^\d{1,4}(?:\.\d+)?$/.test(word),sku:compact(word)
  }))
  const result=[]
  for(const {c,text,code,numbers,diameters} of catalogue){
    if(ds.some(d=>!diameters.has(d)))continue
    if(kind&&(kind==='joint'?!c.joint:c.kind!==kind))continue
    if(tokens.every(({word,shortNumber,sku,dimension})=>{
      if(shortNumber)return numbers.has(word)
      if(!dimension)return text.includes(word)||(sku&&code.includes(sku))
      return text.split(' ').some(label=>label===word||label.startsWith(word+'x')||label.endsWith('x'+word))||code.includes(sku)
    }))result.push(c)
  }
  return result
}

// Never expose catalog-owned arrays to the forms or include the lookup index in .dilna.
export function fitting31(item){
  if(item?.kind!=='hardware')throw new Error('Zvolte kování nebo spojovací materiál.')
  const {name,code,type,brand,unit,purchaseCategory,origin,holes}=item
  return {type,name,code,manufacturer:brand,category:purchaseCategory,unit,count:1,...origin,holes:holes.map(h=>({...h}))}
}
export function band31(item){
  if(item?.kind!=='band')throw new Error('Zvolte olepovací hranu.')
  const {name,code,type,material,decor,color,width,thickness}=item
  return {type,name,code,material,decor,color,width,thickness,enabled:true}
}
export function board31(item){
  if(item?.kind!=='board')throw new Error('Zvolte deskový materiál.')
  const {id,brand,name,code,decor,color,thickness}=item
  return {id:'mat_'+id,kind:'materials',family:'Deskové materiály',name:[brand,name,code].filter(Boolean).join(' · '),
    code,decor,color,thickness,manufacturer:brand,stockWidth:item.length,stockHeight:item.width,stockKind:item.type,reference:item.source,
    rough:code.endsWith(' PG')?0.17:0.6,metal:0,opacity:1}
}
