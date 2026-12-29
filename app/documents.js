// A native file dialog and a CAD worker can outlive a JS event. Never accept a
// response for another revision or open two modal document flows at once.
export class DocumentSession{
  constructor(state,notify){
    this.state=state
    this.notify=notify
    this.pending=''
  }
  async run(name,operation){
    if(this.pending){
      this.notify('Probíhá '+this.pending+'. Dokončete tuto operaci.')
      return false
    }
    this.pending=name
    const snapshot=this.state()
    const current=()=>snapshot===this.state()
    try{return await operation(current)}
    finally{this.pending=''}
  }
}

export function flatInteraction(cancel){
  let owner=null
  return {
    begin(host,event){
      if(owner!==null)return false
      owner={host,id:event.pointerId}
      try{host.setPointerCapture(owner.id)}
      catch(err){owner=null;throw err}
      return true
    },
    owns(event){return owner!==null&&owner.id===event.pointerId},
    end(event){
      if(!this.owns(event))return false
      owner=null
      return true
    },
    cancel(event){
      if(!owner||event&&!this.owns(event))return false
      const {host,id}=owner
      owner=null
      if(host.hasPointerCapture(id))host.releasePointerCapture(id)
      cancel()
      return true
    }
  }
}
