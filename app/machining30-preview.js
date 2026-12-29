import {round,rectangle} from './project.js'
import {edgeLine,faceFrame,faceLabels,kinds30,otherEdges} from './machining30-model.js'

export const esc=x=>String(x??'').replace(/[<>&"']/g,key=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[key]))
export const fmt=n=>String(round(n)).replace('.',',')
const line=(a,b,attrs='')=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" '+attrs+'/>'
const text=(x,y,label,extra='')=>'<text x="'+x+'" y="'+y+'" '+extra+'>'+esc(label)+'</text>'
const poly=points=>points.map(a=>a.map(round).join(',')).join(' ')

// Keep the scale uniform even when the work plane is an 18 mm edge.
// The inverse is shared by the SVG pointer handler and the precision tests.
export function projection(b,face){
  const f=faceFrame(b,face),scale=Math.min(270/f.width,150/f.height)
  const w=f.width*scale,h=f.height*scale,left=169-w/2,top=97-h/2,reverse=f.v==='z'
  function to([u,v]){return [left+scale*u,top+scale*(reverse?f.height-v:v)]}
  function from([x,y]){return [(x-left)/scale,reverse?f.height-(y-top)/scale:(y-top)/scale]}
  return {f,scale,w,h,left,top,to,from}
}

function operation(op,to,scale,attrs=''){
  const [x,y]=to([op.u,op.v])
  let mark
  if(op.kind==='drill'){
    mark='<circle cx="'+x+'" cy="'+y+'" r="'+op.diameter*scale/2+'"/>'+
      '<circle class="mcTarget" cx="'+x+'" cy="'+y+'" r="5"/>'
  }else if(op.edge)mark=line([x,y],to(op.end),'class="mcFinish"')
  else{
    const path=op.points||rectangle(op.width,op.height).map(([a,b])=>[a+op.u,b+op.v])
    mark='<polygon points="'+poly(path.map(to))+'"/>'
  }
  const title=kinds30[op.kind]+' · '+fmt(op.u)+' / '+fmt(op.v)+' · '+
    (op.diameter?'Ø '+fmt(op.diameter)+' · ':'')+(op.through?'skrz':fmt(op.depth)+' mm')
  return '<g class="mcMark '+(op.through?'mcThrough':'')+'" '+attrs+'><title>'+esc(title)+'</title>'+mark+'</g>'
}
function guide(op,to,w,h,top){
  if(!op||op.edge||op.points||w<70||h<44)return ''
  const [ox,oy]=to([0,0]),[x,y]=to([op.u,op.v])
  const u=fmt(op.u),v=fmt(op.v)
  let mark=line([ox,y],[x,y])+line([x,oy],[x,y])
  if(x-ox>u.length*8+23){
    mark+=text((ox+x)/2,y-top>20?y-7:y+15,u)
  }
  if(Math.abs(y-oy)>v.length*8+23){
    const labelX=x-ox>w-20?x-8:x+15
    mark+=text(0,0,v,'transform="translate('+labelX+' '+((oy+y)/2)+') rotate(-90)"')
  }
  if(op.kind==='drill')mark+=line([x-7,y],[x+7,y])+line([x,y-7],[x,y+7])
  return '<g class="mcCoord">'+mark+'</g>'
}
export function diagram(b,features,face,{tab,index,draft,focusEdge,points,anchor}={}){
  const {f,scale,w,h,left,top,to}=projection(b,face)
  const right=left+w,bottom=top+h
  const outline=(f.t==='z'&&b.plan)||(f.t==='y'&&b.profile)||rectangle(f.width,f.height)
  const attrs='viewBox="0 0 360 218" class="mcDiagram" role="img" aria-label="Plocha '+esc(faceLabels[face])+' v milimetrech"'
  let body='<polygon class="mcStock" points="'+poly(outline.map(to))+'"/>'
  if(b.axis===f.t){
    body='<ellipse class="mcStock" cx="169" cy="97" rx="'+w/2+'" ry="'+h/2+'"/>'
  }else if(b.radius){
    const radius=scale*Math.min(b.radius,b.w/2,b.d/2,b.h/2)
    body='<rect class="mcStock" x="'+left+'" y="'+top+'" width="'+w+'" height="'+h+'" rx="'+radius+'"/>'
  }
  body+='<g class="mcDim">'+line([left,bottom+16],[right,bottom+16])+line([right+16,top],[right+16,bottom])
  for(const x of [left,right])body+=line([x,bottom+7],[x,bottom+20])
  for(const y of [top,bottom])body+=line([right+7,y],[right+20,y])
  body+=text(169,bottom+33,f.u.toUpperCase()+'  '+fmt(f.width))+
    text(0,0,f.v.toUpperCase()+'  '+fmt(f.height),'transform="translate('+(right+33)+' 97) rotate(-90)"')+
    text(left-14,to([0,0])[1]+5,'0')+'</g>'
  const edgeTab=tab==='bands'
  const bands=edgeTab&&draft?draft.bands:features.bands
  if(!features.irregular)for(const edge of otherEdges(f.t)){
    const band=bands.find(b=>b.edge===edge)
    if(!band&&!edgeTab)continue
    const [a,c]=edgeLine(f,edge).map(to)
    const active=edge===focusEdge?' mcChosen':''
    const title=faceLabels[edge]+(band?' · '+band.material+' '+fmt(band.thickness)+' mm':' · bez pásky')
    body+='<g class="mcBand'+active+'" '+(edgeTab?'data-medge="'+edge+'"':'')+'><title>'+esc(title)+'</title>'+
      line(a,c,'class="mcRim"')+line(a,c,band?'stroke="'+esc(band.color)+'"':'class="mcPlain"')+
      (edgeTab?line(a,c,'class="mcTarget"'):'')+'</g>'
  }
  for(const [i,op] of features.operations.entries()){
    if(op.face!==face)continue
    const editing=index>=0&&(tab==='machining'&&op.source===index||tab==='hardware'&&op.fitting===index)
    if(!editing||!draft)body+=operation(op,to,scale,edgeTab?'':'data-mop="'+i+'"')
  }
  if(draft&&!edgeTab){
    body+=guide(draft.operations.find(op=>op.face===face),to,w,h,top)+'<g class="mcDraft">'
    for(const op of draft.operations)if(op.face===face)body+=operation(op,to,scale)
    body+='</g>'
  }
  if(anchor){
    const [x,y]=to(anchor)
    body+='<g transform="translate('+x+' '+y+')" fill="none" stroke="#57dcce" stroke-width="1.4" pointer-events="none"><title>Montážní bod</title><circle r="7"/><path d="M-11 0H-4M4 0H11M0 -11V-4M0 4V11"/></g>'
  }
  if(points?.length){
    body+='<polyline class="mcPath" points="'+poly(points.map(to))+'"/>'
    for(const [u,v] of points.map(to))body+='<circle class="mcVertex" cx="'+u+'" cy="'+v+'" r="3"/>'
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" '+attrs+'>'+body+'</svg>'
}
