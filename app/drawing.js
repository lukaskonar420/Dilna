import {outline,bounds,edges,add,mul,world,ridge,highest} from './geometry.js'
import {partPoint,footprint} from './spatial.js'
import {pieces} from './furniture.js'
import {round,rectangle} from './project.js'
import {poseOnly} from './dom.js'

export const esc=x=>String(x??'').replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[x]))
const points=ps=>ps.map(v=>v.map(round).join(',')).join(' ')
const poly=(ps,attr='')=>'<polygon points="'+points(ps)+'" '+attr+'/>'
const line=([x,y],[a,b],attr='')=>'<line x1="'+x+'" y1="'+y+'" x2="'+a+'" y2="'+b+'" '+attr+'/>'
const txt=(x,y,t,ext='')=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" stroke="none" '+ext+'>'+esc(t)+'</text>'
export function preview(o){
  const front=['#bf9169','#a37855','#c69b76','#cea47d'],items=pieces(o)
  const project=(x,y,z)=>[x*.86-y*.58,x*.26+y*.39-z]
  const all=rectangle(o.w,o.d).flatMap(([x,y])=>[project(x,y,0),project(x,y,o.h)])
  const b=bounds(all),s=Math.max(b.w,b.d)*.009
  let body=''
  for(const [i,p] of items.sort((a,b)=>(a.x+a.y+a.z)-(b.x+b.y+b.z)).entries()){
    const {x,y,z,w,d,h}=p
    const to=(X,Y,Z)=>project(x+X,y+Y,z+Z)
    const shape=p.profile||rectangle(w,h),top=p.plan||rectangle(w,d)
    const pale=['chalk','stone','glass','plaster'].includes(p.mat),dark=['ink','blackGlass','metal'].includes(p.mat)
    const fill=dark?'#42464a':pale?'#e1ddd2':front[i%front.length]
    body+=poly([to(w,0,0),to(w,d,0),to(w,d,h),to(w,0,h)],'fill="'+(dark?'#363434':pale?'#9c9b95':'#856045')+'"')
    body+=poly(top.map(([X,Y])=>to(X,Y,h+(o.slope&&p.key==='cap'?o.slope*X/w:0))),'fill="'+(dark?'#6c6862':pale?'#f8f6ec':'#e0bf98')+'"')
    body+=poly(shape.map(([X,Z])=>to(X,d,Z)),'fill="'+fill+'"')
  }
  return '<svg viewBox="'+[b.l-5*s,b.t-5*s,b.w+10*s,b.d+10*s].join(' ')+'" stroke="#43372d" stroke-width="'+s+'" stroke-linejoin="round">'+body+'</svg>'
}

// A validated document shares all untouched object records with the previous
// revision. Keep their live SVG nodes, including when another part changes depth.
const sheets=new WeakMap()
export const sheetObject=(host,id)=>sheets.get(host)?.rows.get(id)?.node
const sizeText=(o,accent)=>txt(...world(o,[o.w/2,o.d/2]),Math.round(o.w)+' × '+Math.round(o.d),'fill="'+accent+'"')

// Keep the geometry in an inner group. The outer group is owned by the drag
// preview, so a new preview or a cancelled drag cannot erase a committed move.
function highlight(row,chosen,style){
  if(row.chosen===chosen)return
  const {node,origin}=row
  const {ink,accent,k,active,fill,side,mini}=style
  node.setAttribute('stroke',chosen?accent:ink)
  node.setAttribute('stroke-width',(chosen?2:1)*k)
  node.setAttribute('fill',chosen?active:fill)
  const geometry=node.firstElementChild
  if(origin.mesh?.curves?.length&&geometry.firstElementChild.tagName==='path')geometry.firstElementChild.setAttribute('stroke-width',(chosen?1.7:1.05)*k)
  else if(!side&&!mini){
    if(chosen)geometry.insertAdjacentHTML('beforeend',sizeText(origin,accent))
    else geometry.lastElementChild.remove()
  }
  row.chosen=chosen
}
function translate(row,o,side){
  if(row.o===o)return true
  if(row.o.angle!==o.angle||!poseOnly(row.o,o))return false
  // Tall objects use a dashed plan outline.
  if(!side&&(row.o.z>1000)!==(o.z>1000))return false
  const dx=o.x-row.origin.x,dy=side?row.origin.z-o.z:o.y-row.origin.y
  const geometry=row.node.firstElementChild
  if(!dx&&!dy)geometry.removeAttribute('transform')
  else geometry.setAttribute('transform','translate('+dx+' '+dy+')')
  row.o=o
  return true
}

// Separate moving rows from the costly static drawing. Use the same SVG
// coordinate system, and return the original nodes to their exact Z order.
export function previewRow(host,id){
  const live=sheets.get(host)
  const node=live?.rows.get(id)?.node
  if(!node||live.rows.size<40||live.svg!==host.firstElementChild)return node
  if(!live.preview){
    const wrapper=document.createElement('div')
    const layer=live.svg.cloneNode(false)
    wrapper.className='movingRows'
    wrapper.append(layer)
    host.append(wrapper)
    live.preview={wrapper,layer,slots:new Map()}
  }
  const {slots,layer}=live.preview
  if(!slots.has(node)){
    const slot=document.createComment('')
    node.replaceWith(slot)
    slots.set(node,slot)
    layer.append(node)
  }
  return node
}

export function settlePreview(host){
  const live=sheets.get(host)
  if(!live?.preview)return
  const {slots,wrapper}=live.preview
  for(const [node,slot] of slots){
    node.removeAttribute('transform')
    slot.replaceWith(node)
  }
  wrapper.remove()
  live.preview=null
}

export function renderSheet(host,p,mode,selection,options){
  settlePreview(host)
  // On crowded overview sheets many panels are thinner than a pixel.
  // Show the object's footprint/envelope. Full sheets and exports stay detailed.
  const overview=!!options.mini&&p.objects.length>=80
  const key=[mode,!!options.mini,!!options.edit,options.dimensions,overview].join('/')
  const old=sheets.get(host)
  const previous=old?.key===key&&old.room===p.room&&old.svg===host.firstElementChild?old.rows:null
  if(previous&&old.objects===p.objects){
    // Nothing was committed. Reuse all paths, text and dimensions, including
    // the hundreds of individual polygons in a detailed front elevation.
    const chosen=new Set(selection)
    for(const [id,row] of previous){
      highlight(row,chosen.has(id),old.style)
      if(row.node.hasAttribute('transform'))row.node.removeAttribute('transform')
    }
    return
  }
  const live={key,room:p.room,objects:p.objects,previous,rows:new Map(),overview}
  const svg=blueprint(p,mode,selection,{...options,live})
  if(!previous){
    host.innerHTML=svg
    const layer=host.querySelector('.sheetObjects')
    for(const node of layer.children)live.rows.get(node.dataset.id).node=node
  }else{
    const layer=old.svg.querySelector('.sheetObjects')
    for(const [id,rec] of previous)if(!live.rows.has(id))rec.node.remove()
    let cursor=layer.firstElementChild
    for(const rec of live.rows.values()){
      if(!rec.node){
        if(cursor){cursor.insertAdjacentHTML('beforebegin',rec.markup);rec.node=cursor.previousElementSibling}
        else {layer.insertAdjacentHTML('beforeend',rec.markup);rec.node=layer.lastElementChild}
        delete rec.markup
      }else{
        if(rec.node!==cursor)layer.insertBefore(rec.node,cursor)
        else cursor=cursor.nextElementSibling
        if(rec.node.hasAttribute('transform'))rec.node.removeAttribute('transform')
      }
    }
    if(live.dims!==old.dims)old.svg.querySelector('.sheetDims').innerHTML=live.dims
  }
  live.svg=host.firstElementChild
  delete live.previous
  sheets.set(host,live)
}

function cutOutline(cut,project){
  const ring=cut.circle?Array.from({length:36},(_,i)=>[cut.w*(1+Math.cos(i*Math.PI/18))/2,cut.d*(1+Math.sin(i*Math.PI/18))/2]):rectangle(cut.w,cut.d)
  return poly(ring.map(([x,y])=>project(x+cut.x,y+cut.y)),cut.depth?'fill="none" stroke-dasharray="14 8"':'fill="none"')
}

export function blueprint(p,mode,selected=[],options={}){
  const {print=false,mini=false,edit=false,dimensions=true}=options
  const side=mode==='front',r=p.room
  const frame=bounds(r.points)
  const h=Math.max(...ridge(r).map(v=>v[1]))
  const b=side?{l:frame.l,r:frame.r,t:0,b:h,w:frame.w,d:h}:frame
  const k=Math.max(b.w,b.d)/(print?950:mini?290:645)
  const font=(mini?16:15)*k
  const ink=print?'#252b33':'#d6dbe0',dim=print?'#3f5765':'#adb9c6',accent=print?'#8f5822':'#f3b774'
  const fill=print?'#ffffff':'#242931',active=print?'#f6eadb':'#614b37'
  // Allow for the outside dimension (1.6 em), baseline and cap height.
  const margin=mini?3.05*font:4.7*font
  let body='',dims=''
  function dimension(a,z,offset,text){
    const dx=z[0]-a[0],dy=z[1]-a[1]
    const len=Math.hypot(dx,dy)
    if(len<.01)return
    const ang=Math.atan2(dy,dx)*180/Math.PI
    const s=ang>90||ang<=-90?-1:1
    dims+='<g transform="translate('+a.join(' ')+') rotate('+ang+')" stroke="'+dim+'" stroke-width="'+(.82*k)+'">'
    for(const x of [0,len]){
      dims+=line([x,0],[x,offset+Math.sign(offset)*k*5])+line([x-k*3,offset+k*4],[x+k*3,offset-k*4])
    }
    dims+=line([0,offset],[len,offset])
    if(len>font*1.9)dims+=txt(0,-font*.36,text??Math.round(len),'transform="translate('+[len/2,offset].join(' ')+') rotate('+(s===1?0:180)+')" fill="'+dim+'"')
    dims+='</g>'
  }
  const visible=p.objects.filter(o=>!o.hidden)
  if(side){
    body+=poly([[b.l,h],[b.r,h],...ridge(r).reverse().map(([x,z])=>[x,h-z])],'fill="none"')
    for(const o of r.openings.filter(o=>o.wall===0))body+=poly(rectangle(o.w,o.h).map(([x,y])=>[x+b.l+o.offset,h-o.z-y]),'fill="none"')
  }else{
    body+=poly(r.points,'stroke-width="'+(mini?2.7*k:r.thick)+'" stroke="'+dim+'" stroke-opacity=".55" fill="none"')
    for(const o of r.openings){
      const e=edges(r.points)[o.wall]
      const a=add(e.a,mul(e.u,o.offset)),c=add(a,mul(e.u,o.w))
      body+=line(a,c,'stroke="'+(print?'white':'#1c2026')+'" stroke-width="'+(r.thick+3)+'"')
      body+=line(a,c,'stroke="'+dim+'" stroke-width="'+(1.5*k)+'"')
      if(o.door){
        const end=add(a,mul(e.n,o.w))
        body+=line(a,end)+'<path d="M'+c.join(' ')+' A'+o.w+' '+o.w+' 0 0 1 '+end.join(' ')+'" fill="none" stroke-dasharray="'+6*k+' '+4*k+'"/>'
      }else body+=line(add(a,mul(e.n,36)),add(c,mul(e.n,36)))
    }
  }
  const {live}=options,selection=new Set(selected)
  if(live)live.style={ink,accent,k,active,fill,side,mini}
  const sorted=visible.map(o=>({o,depth:side?bounds(outline(o)).b:o.z})).sort((a,b)=>a.depth-b.depth)
  const room=body
  if(live)body=''
  for(const {o} of sorted){
    const chosen=selection.has(o.id),color=chosen?accent:ink
    const prior=live?.previous?.get(o.id)
    if(prior&&translate(prior,o,side)){
      highlight(prior,chosen,live.style)
      live.rows.set(o.id,prior)
      continue
    }
    const f=chosen?active:fill
    body+='<g data-id="'+esc(o.id)+'" stroke="'+color+'" stroke-width="'+(chosen?2:1)*k+'" fill="'+f+'">'
    if(live)body+='<g>'
    if(live?.overview){
      const shape=outline(o)
      if(side){
        const z=bounds(shape)
        body+=poly(rectangle(z.w,highest(o)).map(([x,y])=>[x+z.l,h-y-o.z]))
      }else body+=poly(shape,'fill-opacity="'+(o.z>1000?.4:.85)+'"')
    }else if(o.mesh?.curves?.length){
      const [w,d,H]=o.mesh.dimensions
      const project=([x,y,z])=>{
        const pt=world(o,[x*o.w/w,y*o.d/d])
        return side?[pt[0],h-o.z-z*o.h/H]:pt
      }
      body+='<path d="'+o.mesh.curves.filter(c=>c.length>1).map(c=>'M'+points(c.map(project))).join(' ')+'" fill="none" stroke-width="'+(chosen?1.7:1.05)*k+'"/>'
    }else if(!side){
      const detail=['seat','frame','platform','lounge','organizer','table','bed','slats','builder'].includes(o.type)||o.axis||o.round||o.open||o.sections?.some(s=>s.openDoors||s.openDrawers)
      if(detail){
        for(const piece of pieces(o).sort((a,b)=>a.z+a.h-b.z-b.h)){
          body+=poly(footprint(o,piece),'fill-opacity=".95"')
          for(const c of piece.holes||[])body+=cutOutline(c,(x,y)=>partPoint(o,piece,x,y))
        }
      }else body+=poly(outline(o),'fill-opacity="'+(o.z>1000?.4:.85)+'" '+(o.z>1000?'stroke-dasharray="'+(5*k)+' '+(3*k)+'"':''))
      for(const cut of o.holes||[]){
        body+=poly(rectangle(cut.w,cut.d).map(([x,y])=>world(o,[x+cut.x,y+cut.y])),'fill="none"')
        if(cut.kind==='hob')for(const i of [1,3])for(const j of [1,3]){
          const [x,y]=world(o,[cut.x+i*cut.w/4,cut.y+j*cut.d/4])
          body+='<circle cx="'+x+'" cy="'+y+'" r="72" fill="none"/>'
        }
      }
      if(chosen&&!mini)body+=sizeText(o,accent)
    }else{
      const parts=pieces(o)
      if(!parts.length){
        const z=bounds(outline(o))
        body+=poly(rectangle(z.w,o.h).map(([x,y])=>[x+z.l,h-y-o.z]))
      } else {
        const projected=parts.map(t=>{
          const plan=footprint(o,t)
          return {t,plan,depth:bounds(plan).cy}
        }).sort((a,b)=>a.depth-b.depth)
        for(const {t,plan} of projected){
          const local=(x,y,z)=>[partPoint(o,t,x,y)[0],h-z-t.z-o.z]
          if(!t.profile){
            const ext=bounds(plan)
            body+=poly(rectangle(ext.w,t.h).map(([x,z])=>[ext.l+x,h-z-t.z-o.z]))
          }else{
            const shape=t.profile
            const front=partPoint(o,t,0,t.d)[1]>partPoint(o,t,0,0)[1]
            const right=partPoint(o,t,t.w,0)[1]>partPoint(o,t,0,0)[1]
            const x=right?t.w:0
            const side=shape.filter(pt=>Math.abs(pt[0]-x)<.01)
            if(side.length===2){
              const [[a,z],[b,Z]]=side
              body+=poly([local(a,0,z),local(a,t.d,z),local(b,t.d,Z),local(b,0,Z)])
            }
            body+=poly(shape.map(([x,z])=>local(x,front?t.d:0,z)))
          }
          for(const c of t.holesXZ||[])body+=cutOutline(c,(x,z)=>local(x,t.d,z))
        }
      }
    }
    body+=live?'</g></g>':'</g>'
    if(live){
      prior?.node.remove()
      live.rows.set(o.id,{o,origin:o,chosen,markup:body})
      body=''
    }
  }
  if(live&&!live.previous){
    body=room+'<g class="sheetObjects">'+Array.from(live.rows.values(),rec=>{
      const markup=rec.markup
      delete rec.markup
      return markup
    }).join('')+'</g>'
  }
  if(edit&&!side)for(const [i,[x,y]] of r.points.entries())body+='<circle data-vertex="'+i+'" cx="'+x+'" cy="'+y+'" r="'+k*7+'" fill="'+accent+'"/>'
  if(dimensions){
    if(side){
      dimension([b.l,0],[b.r,0],-1.6*font)
      dimension([b.l,h],[b.l,0],-1.6*font)
    }else for(const e of edges(r.points))dimension(e.a,e.b,-Math.max(font*1.35,mini?0:font+r.thick/2))
    const row=visible.filter(o=>['cabinet','builder'].includes(o.type)&&o.angle===0&&o.z===0&&o.y<100).flatMap(o=>[o.x,o.x+o.w])
    const marks=[...new Set(row)].sort((a,b)=>a-b)
    if(side||!mini)for(let i=1;i<marks.length;i++)dimension([marks[i-1],b.b],[marks[i],b.b],font*(side?1.8:3.85))
    if(print){
      dims+=txt(b.l+b.w/2,b.t-margin+font, p.title+'   /   '+(side?'Nárys':'Půdorys')+'   ·   mm','fill="'+ink+'" font-size="'+font*1.2+'"')
    }
  }
  if(live){
    live.dims=dims
    if(live.previous)return
    dims='<g class="sheetDims">'+dims+'</g>'
  }
  const vb=[b.l-margin,b.t-margin,b.w+2*margin,b.d+2*margin]
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+vb.join(' ')+'" width="'+(print?1120:'100%')+'" height="'+(print?770:'100%')+'" font-family="Segoe UI, sans-serif" font-size="'+font+'" fill="none" stroke="'+ink+'" stroke-width="'+k+'" stroke-linejoin="round">'+(print?'<rect x="'+vb[0]+'" y="'+vb[1]+'" width="'+vb[2]+'" height="'+vb[3]+'" stroke="none" fill="white"/>':'')+body+dims+'</svg>'
}
