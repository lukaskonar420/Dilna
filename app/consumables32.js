// Report work areas instead of guessing adhesive coverage, stock packs or loss.
// Rows are estimates for review, intentionally excluded from automatic orders.
export function consumables32(parts){
  const totals=new Map()
  function add(name,unit,basis,quantity,id){
    if(!(quantity>0&&Number.isFinite(quantity)))return
    if(!totals.has(name))totals.set(name,{name,unit,basis,quantity:0,estimate:true,ids:new Set()})
    const t=totals.get(name)
    t.quantity+=quantity;t.ids.add(id)
  }
  for(const p of parts){
    const ops=p.operations||[],hardware=p.hardware||[]
    for(const [index,h] of hardware.entries()){
      if(h.type==='dowel'&&h.jointId&&h.manufacturer==='Häfele'&&h.code?.startsWith('267.83.')){
        const match=h.name.match(/(\d+)\s*×\s*(\d+)\s*mm/)
        if(match)add('PVAc · plocha kolíků','m²','Plášť neklížených kolíků π × Ø × délka. Dávku a ztráty určete podle konkrétního lepidla.',
          Math.PI*Number(match[1])*Number(match[2])*h.count/1e6,p.id)
      }
      if(h.type==='handle'){
        const bores=ops.filter(op=>op.kind==='drill'&&op.through&&op.fitting===index).length
        add('Šrouby úchytek','ks','Jeden na průchozí otvor. Ověřte závit, délku přes čelo, případnou druhou stěnu a obsah balení.',bores,p.id)
      }
    }
    for(const b of p.bands||[]){
      const length=b.length/1000
      const thickness=p.final?.[{x:'w',y:'d',z:'h'}[p.thicknessAxis]]
      if(b.type==='ABS'||b.type==='PVC'){
        add('Lepidlo hran · plocha','m²','Délka pásky včetně přídavku × tloušťka desky. Ověřte technologii a měrnou spotřebu.',length*thickness/1000,p.id)
      }
      add('Ochranná páska · volitelně','m','Jeden ochranný pruh na olepenou hranu včetně přídavku. Jen pro citlivé povrchy.',length,p.id)
    }
  }
  return [...totals.values()].map(({ids,quantity,...r})=>({...r,ids:[...ids],quantity:Number(quantity.toFixed(6))}))
}
