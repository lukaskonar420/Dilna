import {attachIssues} from './solid32.js'
import {check} from './project.js'
import {resolveFeatures} from './machining30-model.js'
import {boxProfile} from './renderShape.js'
import {applyJoints} from './joints31.js'

export function productionFeatures(o,b,item){
  // The factory shape generator emits rectangular XZ profiles on cabinets,
  // even when a board's actual thickness is along X or Z.
  const plain=!item&&boxProfile(b)
  const f=resolveFeatures(o,plain?{...b,profile:undefined}:b,item)
  if(o.type==='cabinet'&&b.profile&&!plain){
    if(['left','right'].includes(b.key)||b.key.endsWith('partition'))f.thicknessAxis='x'
    if(/^cap[0-9]*$/.test(b.key)){
      const [a,c]=b.profile
      const angle=Math.atan2(c[1]-a[1],c[0]-a[0])
      const u=b.profile.map(([x,z])=>x*Math.cos(angle)+z*Math.sin(angle))
      const size={w:Math.max(...u)-Math.min(...u),d:b.d,h:o.t}
      Object.assign(f,{tilted:true,thicknessAxis:'z',final:size,core:{...size},rough:{...size}})
      f.warnings.push('Šikmá půda · nářez počítá obálku v rovině desky včetně úkosu. Konce upravte podle profilu DXF.')
    }
  }
  for(const [i,c] of (b.holesXZ||b.holes||[]).entries()){
    const depth=b.holesXZ?b.d:b.h
    f.operations.push({id:'old-'+i,legacy:true,face:b.holesXZ?'y+':'z+',through:!c.depth||c.depth>=depth,
      depth:c.depth||depth,...(c.circle?{kind:'drill',u:c.x+c.w/2,v:c.y+c.w/2,diameter:c.w}:
        {kind:c.depth?'pocket':'cutout',u:c.x,v:c.y,width:c.w,height:c.d})})
  }
  return f
}
export function builderFeatures(o,list,solution){
  const lookup=new Map(solution.items.map(i=>[i.key,i]))
  const map=Object.create(null)
  let operations=0
  for(const b of list){
    try{
      const f=productionFeatures(o,b,lookup.get(b.nodeId+'_'+b.instance))
      operations+=f.operations.length
      check(operations<=30000,'Rozdělte více než 30 000 operací do několika výrobků.')
      map[b.key]=f
    }catch(error){error.message=b.name+' · '+error.message;throw error}
  }
  applyJoints(o,solution,map,operations)
  const kinds=new Map(o.joints?.map(j=>[j.id,j.type]))
  for(const b of list)attachIssues(b,map[b.key],kinds)
  return map
}
