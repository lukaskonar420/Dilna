import {check,rad,round} from './project.js'

export const axes=['w','d','h']
export const names={w:'Šířka',d:'Hloubka',h:'Výška'}

// Local, geometric face anchors. Mirroring the contents does not swap the envelope.
function rotate(x,y,a){
  const c=Math.cos(rad(a)),s=Math.sin(rad(a))
  return [x*c-y*s,y*c+x*s]
}
function anchor(o,f){
  check(Array.isArray(f)&&f.length===3&&f.every(n=>[0,.5,1].includes(n)),'Vyberte platné body napojení.')
  return [...rotate(o.w*f[0],o.d*f[1],o.angle),o.h*f[2]]
}
export function dock(o,base,link){
  check(!o.support,'Nejprve odpojte společnou desku.')
  const {offset,angle=0,fit={}}=link
  check(Array.isArray(offset)&&offset.length===3&&offset.every(Number.isFinite)&&Number.isFinite(angle),'Neplatné odsazení vazby.')
  for(const [key,f] of Object.entries(fit)){
    check(axes.includes(key)&&axes.includes(f.key)&&Number.isFinite(f.factor)&&Number.isFinite(f.add),'Opravte rozměrovou vazbu.')
    check(o.type!=='cad'&&!(key==='h'&&o.fitRoof),'Tento rozměr určuje konstrukce nebo střecha.')
    const value=round(base[f.key]*f.factor+f.add)
    check(value>0&&value<=100000,'Vazba · '+names[key]+' musí být v rozsahu nad 0 do 100 000 mm.')
    o[key]=value
  }
  o.angle=(base.angle+angle)%360
  const p=anchor(base,link.anchor),q=anchor(o,link.pivot)
  const delta=[...rotate(offset[0],offset[1],base.angle),offset[2]]
  ;['x','y','z'].forEach((key,i)=>o[key]=round(base[key]+p[i]-q[i]+delta[i]))
  delete o.wall
  delete o.followWidth
}
export function makeLink(base,side='right',gap=0){
  const presets={
    right:[[1,0,0],[0,0,0],[gap,0,0]],left:[[0,0,0],[1,0,0],[-gap,0,0]],
    top:[[0,0,1],[0,0,0],[0,0,gap]],bottom:[[0,0,0],[0,0,1],[0,0,-gap]],
    front:[[0,1,0],[0,0,0],[0,gap,0]],back:[[0,0,0],[0,1,0],[0,-gap,0]],
    center:[[.5,.5,.5],[.5,.5,.5],[0,0,0]]
  }
  const [anchor,pivot,offset]=presets[side]
  return {id:base.id,mode:'dock',angle:0,anchor,pivot,offset,fit:{}}
}
