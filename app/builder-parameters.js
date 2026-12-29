// A parameter may occur inside another formula, a cut or a point. Only
// standalone symbols are parameters. Preserve node references and functions.
import {visitFeatureExpressions} from './machining30-model.js'
import {jointFields} from './joints31.js'
import {identifier} from './builder-expr.js'
import {check,copy} from './project.js'
import {dimensions,parameter} from './builder-model.js'

const standard=new Set(['i','n',...dimensions,'W','H','D','T','B','G'])
const builtIns=new Set(['police','kridla','zasuvky','vyskaZ','sokl','celo'])
export const fixedParameter=(o,id)=>['cabinet','shelves'].includes(o.pattern)&&builtIns.has(id)

export function scalar(value){
  const text=String(value).trim()
  return /^[-+]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(text)?Number(text.replace(',','.')):value
}

function rewrite(o,id,next){
  const users=new Set()
  const visit=(object,fields,label)=>{
    for(const key of fields){
      const value=object[key]
      if(typeof value!=='string')continue
      object[key]=value.replace(/[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z]+)?/g,(word,at)=>{
        if(word!==id||/^\s*\(/.test(value.slice(at+word.length)))return word
        users.add(label)
        return next
      })
    }
  }
  for(const p of o.params)visit(p,['value'],p.id)
  for(const n of o.nodes){
    visit(n,[...dimensions,'count','face','extension','swing'],n.id)
    for(const point of n.points||[])visit(point,[0,1],n.id)
    for(const cut of n.cuts||[])visit(cut,['x','y','w','d','depth'],n.id)
    visitFeatureExpressions(n,visit)
  }
  visitFeatureExpressions(o,visit)
  for(const j of o.joints||[])visit(j,jointFields,'spoj '+j.a+' ↔ '+j.b)
  return [...users]
}

// Work on a private candidate. The builder validates all resulting pieces
// before recording one undo step. Keep invalid drafts out of the product.
export function changeParameter(product,index,fields){
  const o=copy(product)
  const previous=index==null?null:o.params[index]
  check(previous||index==null,'Vyberte parametr.')
  if(fields==null){
    check(previous,'Vyberte parametr.')
    const users=rewrite(o,previous.id,previous.id)
    check(!users.length,'Parametr '+previous.id+' používají další vzorce · '+users.slice(0,5).join(', ')+'.')
    check(!fixedParameter(o,previous.id),'Základní parametr předlohy nelze odebrat.')
    o.params.splice(index,1)
    return o
  }
  const id=fields.id.trim()
  check(identifier.test(id)&&!o.params.some(p=>p!==previous&&p.id===id)&&!standard.has(id),
    'Použijte volnou značku bez mezer a diakritiky. Začněte písmenem.')
  const replacement=parameter(id,fields.label.trim()||id,scalar(fields.value))
  if(previous?.previewOnly||previous?.id==='vysun'&&o.nodes.some(n=>n.hardware?.some(h=>h.code==='760H5000S')))replacement.previewOnly=true
  if(!previous){
    check(o.params.length<64,'V jednom výrobku smí být nejvýše 64 parametrů.')
    o.params.push(replacement)
  }else{
    if(previous.id!==id){
      check(!fixedParameter(o,previous.id),'Značku základního parametru předlohy nelze změnit.')
      rewrite(o,previous.id,id)
    }
    o.params[index]={...previous,...replacement}
  }
  return o
}
