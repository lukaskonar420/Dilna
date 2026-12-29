import {rectangle} from './project.js'

// Keep instance ids, purchase associations and formula row numbers out of
// buffer keys. Picking resolves against the active record in WorkScene.
export const machiningKey=ops=>ops?.map(op=>op.kind==='drill'?
  [op.kind,op.face,op.u,op.v,op.diameter,op.depth,op.through]:op)

// Keep rectangular factory profiles on the fast path without replacing
// arbitrary four-vertex trapezoids or profiles with an inset bounding box.
export function boxProfile({profile:p,w,h}){
  return p?.length===4&&p[0][0]===0&&p[0][1]===0&&p[1][0]===w&&p[1][1]===0&&
    p[2][0]===w&&p[2][1]===h&&p[3][0]===0&&p[3][1]===h
}

export function cutContour(c){
  if(!c.circle)return rectangle(c.w,c.d).reverse().map(([x,y])=>[c.x+x,c.y+y])
  return Array.from({length:48},(_,i)=>{
    const angle=-i*Math.PI/24
    return [c.x+c.w*(1+Math.cos(angle))*.5,c.y+c.d*(1+Math.sin(angle))*.5]
  })
}

export const cutDepth=(cut,thickness)=>cut.depth>0?Math.min(cut.depth,thickness):thickness
