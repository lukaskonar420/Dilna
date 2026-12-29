// Input drawing in millimetres. This fixture intentionally contains no
// expected output, transformations, calculated net sizes or tool offsets.
export function coupon32(project,{mirror=false,pair=false,flat=false,vertical=false}={}){
  const q=structuredClone(project),o=q.objects[0],n=o.nodes[0]
  q.title=pair?'Zkušební dvojice':'Šest stran'
  q.objects=[o]
  Object.assign(o,{name:q.title,pattern:'blank',w:pair?618:600,d:400,h:pair?96:18,nodes:[n],params:[],joints:[],mirror,angle:0})
  Object.assign(n,{id:'Deska',name:'Zkušební deska',x:pair?18:0,y:0,z:0,w:600,d:400,h:18,grain:vertical?'vertical':'horizontal',thicknessAxis:'z'})
  n.bands=[['x-',2,3],['x+',1,5],['y-',0.8,4],['y+',2,6]].map(([edge,thickness,trim],i)=>({
    ...n.bands[0],edge,thickness,trim,material:'Zkušební páska',code:'000'+(i+1),name:'Vzorek ABS '+thickness
  }))
  const holes=[['z+',37,64,5,11],['z-',511,273,7,9],['x-',109,9,8,22],['x+',214,9,6,16],['y-',141,9,5,21],['y+',384,9,8,25]]
  n.operations=holes.slice(0,flat?2:6).map(([face,u,v,diameter,depth])=>({kind:'drill',face,u,v,diameter,depth}))
  if(pair){
    // Position the short upright 69 mm from the rear edge. The mating
    // opening lies 40 mm further in. The 22+10 trial bores allow 2 mm spare.
    const j=project.objects[0].joints[0]
    o.nodes.push({...n,id:'Protikus',name:'Levý protikus',x:0,y:69,z:0,w:18,d:80,h:96,bands:[],thicknessAxis:'x',operations:[]})
    n.operations.splice(2,1)
    o.joints.push({...j,a:'Protikus',b:'Deska',ai:0,bi:0,count:1,start:40,end:40,depth:10})
  }
  return q
}
export function bad32(project,which){
  const q=structuredClone(project),o=q.objects[0],n=o.nodes[0]
  o.mirror=false
  if(which==='slot')n.operations=[{kind:'slot',face:'x+',u:47,v:4,width:60,height:10,depth:14}]
  if(which==='opposite')n.operations=['x+','x-'].map(face=>({kind:'drill',face,u:151,v:155,diameter:8,depth:12}))
  if(which==='sku')o.joints[0].diameter=6
  if(which==='mat')o.t=19
  return q
}
export const examples32=['koliky','konfirmaty','minifix','panty','komoda','podperky','linka']
export const profile32={name:'Zkouška v mm',mode:'workshop',basis:'rough',workBasis:'finished',origin:'min',units:'mm',delimiter:';',decimal:',',alongGrain:false}
