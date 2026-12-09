// Tube swatches approximate reflectance; these are not measured pigment spectra.
const inks=paints.map(([, ,pigments,hex],i)=>({
  ks:hex.slice(1).match(/../g).map(v=>parseInt(v,16)).map(v=>{const r=Math.max(.012,v/255);return (1-r)**2/(2*r)}),
  power:/PB15|PG7|PBk/.test(pigments)?1.45:/PY42|PBr7/.test(pigments)?.85:1,
  cover:i>=44?1:i>=32?.7:.08
}));
let swatches=[];
function ratioKey(parts){
  const entries=Object.entries(parts),first=entries[0]?.[1];
  return entries.map(([i,v])=>i+':'+(v/first).toFixed(4)).join(',');
}
function matching(parts){if(!swatches.length)return [];const key=ratioKey(parts);return swatches.filter(s=>s.key===key)}
function result(base,layer){
  const refs=matching(layer.parts);
  if(!refs.length||!base.every(v=>v===255))return modeled(base,layer);
  const anchors=[{density:0,color:base},...refs];
  if(!refs.some(s=>s.density===1))anchors.push({density:1,color:modeled(base,{...layer,density:1})});
  anchors.sort((a,b)=>a.density-b.density);
  const hi=anchors.findIndex(a=>a.density>=layer.density);
  if(hi<=0)return base;
  const a=anchors[hi-1],b=anchors[hi],t=(layer.density-a.density)/(b.density-a.density);
  return a.color.map((v,c)=>v+(b.color[c]-v)*t);
}
function modeled(base,layer){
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
