import {closedProduct,productionGate} from './review32.js'
import {orderData,productionParts} from './production30.js'
import {plane} from './cutting30.js'
import {kinds30} from './machining30-model.js'
import {pieces} from './furniture.js'
import {orientation,bands} from './partsheet.js'
import {round,check} from './project.js'
import {esc} from './drawing.js'
import {form,select,note,$,toast} from './ui.js'
import {call} from './native.js'

const fmt=n=>String(round(n)).replace('.',',')
const size=a=>a.map(fmt).join(' × ')
const cutText=b=>(b.holesXZ||b.holes||[]).map(c=>
  (b.holesXZ?'XZ ':'XY ')+fmt(c.x)+' / '+fmt(c.y)+' · '+(c.circle?'Ø '+fmt(c.w):size([c.w,c.d]))+
  (c.depth?' do '+fmt(c.depth):' skrz')).join(' | ')
const header=['Výrobek','Dílec','Ks','Materiál','U (mm)','V (mm)','Tloušťka (mm)','Jádro U × V (mm)','Hrany (mm)','Dekor','Provedení','Otvory a kapsy (mm)','Umístění v projektu','Osazení hran U− / U+ / V− / V+ (mm)','Obrys U / V (mm)','Povrchy']

// Include all manufacturing attributes in the key. Two shelves may look alike
// but differ by a hole position, edge band or a single face material.
export function report(objects,materials){
  const groups=new Map()
  let count=0,length=0,external=0
  for(const [index,source] of objects.entries()){
    const o=closedProduct(source)
    const list=pieces(o)
    const advanced=o.type==='builder'&&(o.joints?.length||o.nodes.some(n=>n.operations||n.hardware||n.bands||n.grain||n.materialCode))
    const actual=advanced?new Map(productionParts([o],materials).parts.map(p=>[p.key,p])):null
    const stock=!list.length
    if(stock){list.push({...o,mat:o.override||o.mat,key:'–',name:'Celý objekt'});external++}
    for(const b of list){
      const {frame,t,simple,path}=orientation(b)
      const band=stock?null:bands(b),style=b.style||{}
      const material=id=>materials[id]?.name||id||'–'
      const type=stock?'Obálka modelu':b.axis?'Válec '+b.axis.toUpperCase():b.radius?'Zaoblení R '+fmt(b.radius):simple?'Deska':b.holes||b.holesXZ?'Obrábění':'Atyp'
      const part=actual?.get(b.key)
      const key=JSON.stringify([part&&[part.operations,part.bands,part.trims,part.hardware,part.code,part.grain,part.group],o.name,b.name,b.mat,b.w,b.d,b.h,b.axis,b.radius,b.holes,b.holesXZ,b.plan,b.profile,style,type,o.mirror])
      if(!groups.has(key)){
        groups.set(key,{quantity:0,locations:[],fields:[o.name,b.name,0,material(b.mat),
          fmt(frame.w),fmt(frame.d),fmt(t.n),band?size([band.w,band.h]):'–',fmt(band?.length||0),
          ({vertical:'Svisle',horizontal:'Vodorovně'})[style.grain]||'–',type+(o.mirror?' · zrcadleno':''),cutText(b),'',
          band?.tape.map(fmt).join(' / ')||'',simple||stock?'':path.map(p=>p.map(fmt).join(' / ')).join(' | '),
          Object.entries(style.faces||{}).map(([n,id])=>String(+n+1)+' · '+material(id)).join(' | ')]})
      }
      const line=groups.get(key)
      if(part){
        const [u,v]=plane(part.thicknessAxis),dim={x:'w',y:'d',z:'h'}
        line.fields[3]=part.material
        line.fields[4]=fmt(part.final[dim[u]]);line.fields[5]=fmt(part.final[dim[v]])
        line.fields[6]=fmt(part.final[dim[part.thicknessAxis]])
        line.fields[7]=size([part.core[dim[u]],part.core[dim[v]]])
        line.fields[8]=fmt(part.bands.reduce((a,b)=>a+b.length,0))
        line.fields[9]=part.grain.toUpperCase()||'volně'
        line.fields[11]=part.operations.map(op=>[kinds30[op.kind],op.face,fmt(op.u),fmt(op.v),
          op.diameter?'Ø '+fmt(op.diameter):op.height?size([op.width,op.height]):op.edge,op.through?'skrz':fmt(op.depth)].join(' ')).join(' | ')
        line.fields[13]=[u+'-',u+'+',v+'-',v+'+'].map(edge=>fmt(part.bands.find(b=>b.edge===edge)?.thickness||0)).join(' / ')
      }
      line.quantity++
      line.locations.push((index+1)+' / '+b.key)
      count++
      length+=part?part.bands.reduce((a,b)=>a+b.length,0):band?.length||0
    }
  }
  const lines=Array.from(groups.values(),g=>{
    g.fields[2]=g.quantity
    g.fields[12]=g.locations.join(' | ')
    return g.fields
  })
  return {lines,count,length:round(length),external}
}

function cell(value){
  const s=String(value??'').replace(/[\r\n\t]/g,' ')
  return '"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
}
export function csv(result){
  return [header,...result.lines].map(line=>line.map(cell).join(';')).join('\r\n')+'\r\n'
}
export async function showReport(p,selected,materials){
  check(p.objects.length,'Vložte do projektu první výrobek.')
  const promise=form('Kusovník · '+p.title,'<div class="report">'+select('scope','Rozsah','all',
    {all:'Celý projekt včetně skrytých',visible:'Jen viditelné',...(selected.length?{selected:'Výběr · '+selected.length}:{})})+
    '<div class="reportStats"></div><div class="reportGrid"></div>'+
    note('Rozměry jsou uvedeny v mm. U a V označují osy dílce ve výkresu. CSV obsahuje i polohy otvorů, obrys a hrany. Pro úplná data obrábění, přídavky a nářez použijte sekci Výroba.')+'</div>','Exportovat CSV')
  const root=$('dialog').querySelector('.report')
  let result,objects
  function redraw(){
    const scope=root.querySelector('select').value
    objects=scope==='selected'?selected:scope==='visible'?p.objects.filter(o=>!o.hidden):p.objects
    result=report(objects,materials)
    root.querySelector('.reportStats').textContent=result.count+' ks  ·  '+result.lines.length+' položek  ·  '+fmt(result.length/1000)+' m hran'+
      (result.external?'  ·  '+result.external+' modelů pouze s obálkou':'')
    const cells=(row,tag)=>'<tr>'+row.slice(0,11).map(value=>'<'+tag+'>'+esc(value)+'</'+tag+'>').join('')+'</tr>'
    root.querySelector('.reportGrid').innerHTML='<table><thead>'+cells(header,'th')+'</thead><tbody>'+
      result.lines.map(row=>cells(row,'td')).join('')+'</tbody></table>'
    $('dialog').querySelector('[type=submit]').disabled=!result.count
  }
  root.onchange=redraw
  redraw()
  if(await promise){
    if(result.count>result.external)productionGate(orderData(p.title,objects,materials))
    const path=await call('export',{title:p.title+' – kusovník',ext:'csv',data:csv(result)})
    if(path)toast('Kusovník uložen · '+path)
  }
}
