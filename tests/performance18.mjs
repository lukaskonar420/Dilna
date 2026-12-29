// Run "node --expose-gc tests/performance18.mjs" from the repository root.
// Compare the staged 1.7 modules to the working tree on identical documents.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const root=new URL('../',import.meta.url)
const load=async path=>Object.assign({},...await Promise.all(
  ['project','geometry','spatial','assembly','furniture'].map(name=>import(new URL(path+'/app/'+name+'.js',root)))))
const before=await load('dist/Dilna-1.7')
const after=await load('.')
const docs=[]
const grid=before.project(11300,13200)
for(let i=0;i<144;i++)grid.objects.push(before.create(i%4?'base':'drawers',{w:670,x:i%12*900+80,y:130+Math.floor(i/12)*1060}))
docs.push(grid)
const showroom='checks/live16/large.dilna'
if(existsSync(new URL(showroom,root))){
  const exe=new URL('.venv/Scripts/python.exe',root)
  docs.push(JSON.parse(execFileSync(existsSync(exe)?fileURLToPath(exe):'python',
    ['-X','utf8','-c','import sys,json;from app.storage import read;json.dump(read(sys.argv[1]),sys.stdout)',showroom],
    {cwd:root,encoding:'utf8'})))
}
function scenarios(api,doc){
  const p=structuredClone(doc),cache=new WeakMap()
  const history=new api.History(p,api.validate)
  const move=p.objects.find(o=>!o.support&&!o.link&&!o.group).id
  const resize=[{...p,room:{...p.room,height:p.room.height+150}},{...p,room:{...p.room,height:p.room.height-200}}]
  api.inspectScene(p,cache)
  return {
    cold:()=>api.inspectScene(p),
    unchanged:()=>api.inspectScene(p,cache),
    room:i=>api.inspectScene(resize[i%2],cache),
    move:i=>api.inspectScene(history.preview(d=>{d.objects.find(o=>o.id===move).x+=i*30}),cache),
    envelopes:()=>api.warnings(p)
  }
}
const time=(fn,i)=>{
  const t=performance.now(),value=fn(i)
  return {ms:performance.now()-t,value}
}
const stats=a=>{
  a.sort((x,y)=>x-y)
  return [a[29],a[56]].map(x=>Number(x.toFixed(4)))
}
for(const doc of docs){
  const a=scenarios(before,doc),b=scenarios(after,doc)
  const results={}
  for(const name of Object.keys(a)){
    const times=[[],[]]
    global.gc?.()
    for(let i=0;i<80;i++){
      const reverse=!!(i%2)
      const t=reverse?[time(b[name],i),time(a[name],i)].reverse():[time(a[name],i),time(b[name],i)]
      assert.deepEqual(t[1].value,t[0].value)
      if(i>=20)for(let k=0;k<2;k++)times[k].push(t[k].ms)
    }
    results[name]={oldMs:stats(times[0]),newMs:stats(times[1])}
  }
  console.log(JSON.stringify({objects:doc.objects.length,metrics:['p50','p95'],results}))
}
