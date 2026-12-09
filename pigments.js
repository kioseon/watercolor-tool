// Tube swatches approximate reflectance; these are not measured pigment spectra.
const inks=paints.map(([, ,pigments,hex],i)=>({
  ks:hex.slice(1).match(/../g).map(v=>parseInt(v,16)).map(v=>{const r=Math.max(.012,v/255);return (1-r)**2/(2*r)}),
  power:/PB15|PG7|PBk/.test(pigments)?1.45:/PY42|PBr7/.test(pigments)?.85:1,
  cover:i>=44?1:i>=32?.7:.08
}));
function result(base,layer){
  const sums=[0,0,0];let total=0,cover=0;
  for(const [i,amount] of Object.entries(layer.parts)){
    const ink=inks[i],w=amount*ink.power;total+=w;cover+=w*ink.cover;
    for(let c=0;c<3;c++)sums[c]+=ink.ks[c]*w;
  }
  if(!total)return base;
  return sums.map((v,c)=>{const k=v/total,r=1/(1+k+Math.sqrt(k*(k+2)));
    return base[c]+layer.density*(r*(base[c]+(255-base[c])*cover/total)-base[c]);
  });
}
