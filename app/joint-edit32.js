import {solveProduct} from './builder-model.js'
import {check,copy,uid} from './project.js'
import {jointContacts,jointPreview} from './joints31.js'
import {identify32,index32,selectedPairs32,slot32} from './joint-layout32.js'

const matches=(solution,j,c)=>{
  const ai=index32(solution,j.aSlot??j.ai??-1),bi=index32(solution,j.bSlot??j.bi??-1)
  if(j.a!==c.a.id||j.b!==c.b.id||ai!==-1&&c.ai!==ai||bi!==-1&&c.bi!==bi)return false
  const {include,exclude}=selectedPairs32(j,null,solution)
  const key=c.ai+':'+c.bi
  return (!include||include.has(key))&&!exclude?.has(key)
}
export function activeContacts(o,solution,j,contacts){
  return (contacts||jointContacts(o,j,solution)).filter(c=>matches(solution,j,c))
}
// A dimensional edit may remove a previously fitted contact. Never move
// the fitting to another occurrence or silently drop its machining rule.
export function suspendSeparated(before,solved,candidate,id){
  const affected=before.joints?.filter(j=>!j.pending32&&(j.a===id||j.b===id))
  if(!solved||!affected?.length)return candidate.joints
  const next=solveProduct(candidate)
  const lost=new Set()
  for(const j of affected){
    if(!next.items.some(b=>b.id===j.a)||!next.items.some(b=>b.id===j.b))continue
    const keys=new Set(activeContacts(candidate,next,j).map(c=>c.a.key+'/'+c.b.key))
    if(activeContacts(before,solved,j).some(c=>!keys.has(c.a.key+'/'+c.b.key)))lost.add(j.id)
  }
  return lost.size?before.joints.map(j=>lost.has(j.id)?{...j,pending32:'contact'}:j):candidate.joints
}
export function assignContact(o,solution,d,c){
  d.a=c.a.id;d.b=c.b.id
  identify32(o,solution,d,'a',c.ai)
  identify32(o,solution,d,'b',c.bi)
  delete d.include;delete d.exclude
  return d
}
export function initialMate(o,solution,j,hit){
  const ai=index32(solution,j.aSlot??j.ai??0)
  const options=jointContacts(o,{...j,b:''},solution,hit).filter(c=>ai<0||c.ai===ai)
  const c=options.find(q=>q.b.id===j.b)||options.find(q=>q.rank===0)||options.find(q=>q.b.node.kind==='shelf')||options[0]
  if(c)assignContact(o,solution,j,c)
  else if(!j.b)j.bi=0
  return j
}
function pairTarget(o,solution,d,p){
  const t=assignContact(o,solution,{id:uid()},p)
  if(d.a===t.a&&d.b===t.b&&d.ai===t.ai&&d.bi===t.bi){
    if(d.targetA)t.targetA=d.targetA
    if(d.targetB)t.targetB=d.targetB
  }
  return t
}
const reverse=c=>({...c,a:c.b,b:c.a,ai:c.bi,bi:c.ai,faceA:c.faceB,faceB:c.faceA,slot:[c.slot[1],c.slot[0]]})
// Splitting an existing recipe is non-destructive. The parent stays as a
// rule for future repeats. Commit all exclusions + new links in one edit.
export function pairPlan(o,solution,d,chosen,scope,locked=new Set(),kind=d.type){
  check(chosen,'Vyberte konkrétní styk.')
  const shelf=chosen.a.node.kind==='shelf'?chosen.a:chosen.b.node.kind==='shelf'?chosen.b:null
  const swap=shelf===chosen.b
  const contacts=[chosen]
  if(scope==='both'){
    check(shelf,'Vyberte nejprve polici.')
    const options=jointContacts(o,{type:d.type,a:shelf.id},solution)
    const previous=swap?reverse(chosen):chosen
    const others=options.filter(c=>c.a.key===shelf.key&&c.faceA[0]===previous.faceA[0]&&c.faceA!==previous.faceA)
    check(others.length===1,'Druhý konec nemá jednoznačný protikus. Vyberte jednotlivé styky.')
    contacts.push(swap?reverse(others[0]):others[0])
  }
  let fit
  if(scope==='both'&&kind!==d.type&&['dowel','shelf'].includes(kind)){
    const sides=contacts.map(c=>swap?c.a:c.b).sort((a,b)=>a.x-b.x)
    const [left,right]=sides
    if([left,shelf,right].every(p=>p.angle%360===0)&&contacts.every(c=>(swap?c.faceB:c.faceA)[0]==='x')){
      const gap=kind==='dowel'?0:1
      const x=left.x+left.w+gap-shelf.x,w=right.x-gap-(shelf.x+x)-shelf.w
      check(Math.abs(x)<=3.00001&&Math.abs(w)<=6.00001,'Příliš velká vůle. Upravte rozměr police.')
      if(Math.abs(x)>.00001||Math.abs(w)>.00001){
        const fits=copy(shelf.node.fits32||[])
        const target=fits.find(f=>index32(solution,f.slot)===shelf.i)
        if(target){target.x+=x;target.w+=w}
        else fits.push({slot:slot32(o,solution,shelf.id,shelf.i),x,w})
        fit={id:shelf.id,before:shelf.w,after:shelf.w+w,gap,fits:fits.filter(f=>Math.abs(f.x)>.00001||Math.abs(f.w)>.00001)}
      }
    }
  }
  const old=copy(o.joints||[])
  const wasSaved=old.some(j=>j.id===d.id)
  const replaced=[]
  for(const c of contacts){
    check(!locked.has(c.a.id)&&!locked.has(c.b.id),'Nejprve odemkněte oba dílce.')
    const rules=old.filter(j=>j.id===d.id||j.type===d.type&&scope==='both')
    // An unsaved, new joint must not silently replace another fastener.
    if(!wasSaved)continue
    const active=rules.map(j=>({j,p:c.a.id===j.a?c:reverse(c)})).filter(({j,p})=>matches(solution,j,p))
    if(active.length>1){
      const same=active.find(({j})=>j.id===d.id)
      check(same,'Na protějším konci je více stejných spojů. Zvolte výjimky jednotlivě.')
      active.splice(0,active.length,same)
    }
    for(const {j,p} of active){
      const key=p.ai+':'+p.bi
      if(j.include)j.include=j.include.filter(entry=>entry.map(t=>index32(solution,t)).join(':')!==key)
      if(!j.include?.length&&(j.include||j.ai>=0&&j.bi>=0)){
        old.splice(old.indexOf(j),1)
      }else if(!j.include)(j.exclude??=[]).push(p.slot)
      replaced.push(j.id)
    }
  }
  const targets=contacts.map(c=>pairTarget(o,solution,d,c))
  return {old,replaced,targets,scope,fit}
}
export function editedNodes(o,plan){
  const fit=plan?.fit
  return fit?o.nodes.map(n=>n.id===fit.id?{...n,fits32:fit.fits}:n):o.nodes

}
export function editedJoints(o,d,plan){
  if(plan){
    const {id,a,b,ai,bi,aSlot,bSlot,targetA,targetB,include,exclude,...recipe}=d
    return [...plan.old,...plan.targets.map(t=>({...copy(recipe),...t}))]
  }
  const records=o.joints||[]
  return records.some(r=>r.id===d.id)?records.map(r=>r.id===d.id?copy(d):r):[...records,copy(d)]
}
export function previewEdits(o,d,features,plan){
  if(!plan)return jointPreview(o,d,features)
  const next={...o,nodes:editedNodes(o,plan),joints:editedJoints(o,d,plan)}
  check(next.joints.length<=256,'Výrobek může mít nejvýše 256 předpisů spojů.')
  const rows=next.joints.slice(plan.old.length).map(j=>jointPreview(next,j))
  const result=rows[0]
  for(const p of rows.slice(1)){
    for(const k of ['holes','count','pieces','pairs','skipped'])result[k]+=p[k]
    result.details.push(...p.details)
    result.layers.push(...p.layers)
  }
  return result
}
export function movedPoints(detail,index,delta,{row,step=1,snap=true}={}){
  const {span,points}=detail
  const near=points[index]+delta
  let position=Math.round(near/step)*step
  if(snap){
    const candidates=[span/2,37,span-37]
    if(points.length>=2){
      const pitch=(points.at(-1)-points[0])/(points.length-1)
      candidates.push(points[0]+pitch*index)
    }
    const match=candidates.find(x=>Math.abs(x-near)<3)
    if(match!=null)position=match
  }
  const move=position-points[index]
  return points.map((p,i)=>Math.round((p+(row||i===index?move:0))*100)/100)
}
