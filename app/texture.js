// Compute the orientation, rotation and material dimensions once per mesh.
// A CAD import may have hundreds of thousands of vertices.
export function grainProjector(w,h,d,style={},size=[1000,1000]){
  const turn=(a,b)=>style.grain==='vertical'||(style.grain!=='horizontal'&&a<b&&style.grain!=='fixed')
  const xTurn=turn(d,h),yTurn=turn(w,d),zTurn=turn(w,h)
  const angle=((style.rotation||0)+(style.nativeVertical?90:0))*Math.PI/180
  const co=Math.cos(angle),si=Math.sin(angle)
  const width=style.width||size[0]||1000,height=style.height||size[1]||1000
  const du=style.u||0,dv=style.v||0
  return (x,y,z,nx,ny,a,i)=>{
    const side=Math.abs(nx)>.71,top=!side&&Math.abs(ny)>.71
    let u=side?z:x,v=top?z:y
    if(side?xTurn:top?yTurn:zTurn){
      const temp=u
      u=v;v=-temp
    }
    a[i]=(u*co-v*si+du)/width
    a[i+1]=(v*co+u*si+dv)/height
  }
}

export function grainUV(x,y,z,n,w,h,d,style,size){
  const out=[]
  grainProjector(w,h,d,style,size)(x,y,z,n[0],n[1],out,0)
  return out
}
