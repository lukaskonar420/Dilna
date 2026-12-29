// Grammar restricted to arithmetic, numeric references and a few pure functions.
// Parsed trees contain no property access or callable expressions from the project.
import {check} from './project.js'

export const identifier=/^[A-Za-z][A-Za-z0-9_]{0,31}$/
const ops=new Map([
  ['+', (a,b)=>a+b],['-', (a,b)=>a-b],['*', (a,b)=>a*b],
  ['/',(a,b)=>{check(b!==0,'Dělení nulou.');return a/b}]
])
const functions=new Map([['min',Math.min],['max',Math.max],['abs',Math.abs],['round',Math.round],['floor',Math.floor],['ceil',Math.ceil]])
const cache=new Map()

function parse(source){
  check(source&&source.length<=180,'Zadejte hodnotu nebo výraz do 180 znaků.')
  let pos=0,token
  const lexer=/\s*(\d+(?:[.,]\d+)?|[.,]\d+|[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z]+)?|[-+*/();])/y
  const next=()=>{
    const old=token
    if(pos===source.length){token='';return old}
    lexer.lastIndex=pos
    const match=lexer.exec(source)
    check(match,'Neplatný znak na pozici '+(pos+1)+'.')
    pos=lexer.lastIndex
    token=match[1]
    return old
  }
  const close=()=>check(next()===')','Chybí závorka nebo středník mezi argumenty.')
  const atom=()=>{
    const t=next()
    if(t==='('){
      const tree=sum()
      close()
      return tree
    }
    if(t==='+'||t==='-')return {op:t,args:[0,atom()]}
    if(/^[.,0-9]/.test(t))return Number(t.replace(',','.'))
    check(/^[A-Za-z]/.test(t),'Chybí číslo nebo jméno parametru.')
    if(token!=='(')return t
    check(functions.has(t),'Neznámá funkce „'+t+'“.')
    next()
    const args=[sum()]
    while(token===';'){next();args.push(sum())}
    close()
    check(args.length===1||t==='min'||t==='max','Funkce '+t+' přijímá jeden argument.')
    return {op:t,args}
  }
  const binary=(child,allowed)=>()=>{
    let tree=child()
    while(token&&allowed.includes(token))tree={op:next(),args:[tree,child()]}
    return tree
  }
  const sum=binary(binary(atom,'*/'),'+-')
  next()
  const tree=sum()
  check(!token,'Neočekávaný výraz „'+token+'“.')
  return tree
}

export function evaluate(expr,lookup){
  if(typeof expr==='number'&&Number.isFinite(expr))return expr
  check(typeof expr==='string','Očekává se číslo nebo vzorec.')
  const code=expr.trim()
  if(!cache.has(code)){
    if(cache.size>=1024)cache.delete(cache.keys().next().value)
    cache.set(code,parse(code))
  }
  function visit(term){
    if(typeof term==='number')return term
    if(typeof term==='string')return lookup(term)
    const result=(ops.get(term.op)||functions.get(term.op))(...term.args.map(visit))
    check(Number.isFinite(result),'Výsledek výrazu je mimo rozsah.')
    return result
  }
  return visit(cache.get(code))
}
