export const copy = x => structuredClone(x)
export const uid = () => crypto.randomUUID()
export const eps = 0.001
export const rad = a => a * Math.PI / 180
export const deg = a => a * 180 / Math.PI
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const round = x => Math.round(x * 1000) / 1000
export function check(ok, text) { if (!ok) throw Error(text) }
export const rectangle = (w, d) => [[0,0],[w,0],[w,d],[0,d]]
export function project(w=4000, d=5000) {
  return {
    version:1, title:'Nový projekt',
    room:{points:rectangle(w,d),height:2700, slope:0, thick:120, walls:[], openings:[],
      floor:'laminate_floor_03', ceiling:'chalk', skirting:70, wall:'plaster'},
    objects:[], materials:{}, assets:{}, camera:null,
    render:{env:'studio_small_03',width:1280,height:800,samples:48,exposure:0,
      sun:1.6,azimuth:140,altitude:35,ambient:0.65,light:300,gpu:true,denoise:true,ceiling:false}
  }
}

// Fast path for unchanged records after constraints have propagated.
// Equality is structural on the plain project data, never based on an object ID alone.
export function reuseObject(a,b){
  if(Object.is(a,b))return true
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false
  if(Array.isArray(a)&&a.length!==b.length)return false
  const keys=Object.keys(a)
  if(keys.length!==Object.keys(b).length)return false
  for(const key of keys)if(!Object.hasOwn(b,key)||!reuseObject(a[key],b[key]))return false
  return true
}

// Binary resources are replaced as a unit. Protect nested metadata too:
// aborting a transaction must not change dimensions or materials on an
// earlier snapshot through a shared reference. Lock each resource once.
const locked=new WeakSet()
function immutable(value){
  if(!value||typeof value!=='object'||locked.has(value))return value
  locked.add(value)
  for(const key of Object.keys(value))immutable(value[key])
  return Object.freeze(value)
}

// Product records come from JSON. Copy their small nested parameter trees
// without serializing every object through a separate structuredClone call.
// Each product owns its own tree. Aliases within a tree remain aliases.
function cloneRecord(value,seen){
  if(seen.has(value))return seen.get(value)
  let result
  if(Array.isArray(value))result=value.slice()
  else if(Object.getPrototypeOf(value)===Object.prototype)result={...value}
  else{
    result=copy(value)
    seen.set(value,result)
    return result
  }
  seen.set(value,result)
  for(const key in result){
    const child=result[key]
    if(child&&typeof child==='object'&&Object.hasOwn(result,key))result[key]=cloneRecord(child,seen)
  }
  return result
}

// Project snapshots share immutable files so moving a model doesn't duplicate the binary data.
function snapshot(p) {
  const {assets,objects,...state}=p
  for(const value of Object.values(assets))immutable(value)
  // CAD rebuilds always replace the display mesh. Reuse its immutable buffers
  // across non-geometric edits and history entries, as with embedded models.
  return {...copy(state),objects:objects.map(o=>{
    if(!o.mesh)return cloneRecord(o,new WeakMap())
    const {mesh,...data}=o
    return {...copy(data),mesh:immutable(mesh)}
  }),assets:{...assets}}
}
export class History {
  constructor(p, validate) {
    this.validate=validate
    this.p=p
    this.past=[]
    this.future=[]
    this.validate(p)
  }
  preview(action) {
    const next=snapshot(this.p)
    action(next)
    this.validate(next,this.p)
    if(reuseObject(next.room,this.p.room))next.room=this.p.room
    if(reuseObject(next.materials,this.p.materials))next.materials=this.p.materials
    return next
  }
  run(label, action) {
    this.commit(label,this.preview(action))
  }
  // A completed drag changes only poses and attachments. Never give a caller
  // a mutable draft sharing its nested values with the previous history entry.
  // Countertops are exceptional: solving a dependency also moves their cutouts.
  reposition(label,items){
    const moving=new Map(items.map(item=>[item.id,item]))
    const objects=this.p.objects.map(previous=>{
      const item=moving.get(previous.id)
      if(!item&&!previous.wall&&!previous.link&&!previous.support&&!previous.fitRoof)return previous
      const o={...previous}
      if(previous.support){
        o.support=copy(previous.support)
        if(previous.holes)o.holes=copy(previous.holes)
        if(item&&!o.support.ids.every(id=>moving.has(id)))delete o.support
      }
      if(item)for(const field of ['x','y','z','angle','link','wall']){
        if(item[field]===undefined)delete o[field]
        else o[field]=typeof item[field]==='object'?copy(item[field]):item[field]
      }
      return o
    })
    const next={...this.p,objects}
    this.validate(next,this.p)
    this.commit(label,next)
  }
  commit(label,next){
    this.past.push({label,p:this.p})
    if(this.past.length>80) this.past.shift()
    this.future=[]
    this.p=next
  }
  move(redo=false) {
    const src=redo?this.future:this.past
    const target=redo?this.past:this.future
    if(!src.length) return
    const {p,label}=src.pop()
    target.push({p:this.p,label})
    this.p=p
    return label
  }
}
