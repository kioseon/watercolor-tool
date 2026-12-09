// Cluster a weighted histogram in perceptual coordinates; keep light/dark variants
// closer than unrelated hues so small colored regions can earn a swatch.
function photoPalette(data){
  const bins=new Map(),linear=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4;
  for(let i=0;i<data.length;i+=4){
    const r=data[i],g=data[i+1],b=data[i+2],key=(r>>4)*256+(g>>4)*16+(b>>4);
    const p=bins.get(key)||{n:0,rgb:[0,0,0]};p.n++;p.rgb[0]+=r;p.rgb[1]+=g;p.rgb[2]+=b;bins.set(key,p);
  }
  const points=[...bins.values()].sort((a,b)=>b.n-a.n);
  if(!points.length)return [];
  for(const p of points){
    p.rgb=p.rgb.map(x=>x/p.n);const [r,g,b]=p.rgb.map(linear);
    const l=Math.cbrt(.412221*r+.536333*g+.051446*b),m=Math.cbrt(.211903*r+.6807*g+.107397*b),s=Math.cbrt(.088302*r+.281719*g+.629979*b);
    p.xyz=[.65*(.210454*l+.793618*m-.004072*s),1.977998*l-2.428592*m+.450594*s,.025904*l+.782772*m-.808676*s];p.near=Infinity;
  }
  const dist=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
  const centers=[points[0].xyz];while(centers.length<10){
    let next=null,best=0;for(const p of points){p.near=Math.min(p.near,dist(p.xyz,centers.at(-1)));const score=p.near*Math.sqrt(p.n);if(p.near>.0012&&score>best){next=p;best=score}}
    if(!next)break;centers.push(next.xyz);
  }
  let groups;
  for(let pass=0;pass<6;pass++){
    groups=centers.map(()=>({n:0,rgb:[0,0,0],xyz:[0,0,0]}));
    for(const p of points){let k=0,min=Infinity;centers.forEach((c,i)=>{const d=dist(p.xyz,c);if(d<min){min=d;k=i}});const g=groups[k];g.n+=p.n;for(let j=0;j<3;j++){g.xyz[j]+=p.xyz[j]*p.n;g.rgb[j]+=p.rgb[j]*p.n}}
    groups.forEach((g,i)=>{if(g.n)centers[i]=g.xyz.map(x=>x/g.n)});
  }
  const rows=groups.filter(g=>g.n).sort((a,b)=>b.n-a.n).map(g=>{const exact=g.n*1000/(data.length/4);return {rgb:g.rgb.map(x=>Math.round(x/g.n)),units:Math.floor(exact),fraction:exact%1}});
  const left=1000-rows.reduce((sum,r)=>sum+r.units,0);[...rows].sort((a,b)=>b.fraction-a.fraction).slice(0,left).forEach(r=>r.units++);
  return rows;
}
function analyzePhoto(source){
  const sample=document.createElement('canvas'),scale=Math.min(1,192/Math.max(source.width,source.height));
  sample.width=Math.max(1,Math.round(source.width*scale));sample.height=Math.max(1,Math.round(source.height*scale));
  const context=sample.getContext('2d');context.drawImage(source,0,0,sample.width,sample.height);
  const chips=$('photoColors');chips.replaceChildren();$('photoAnalysis').hidden=false;
  for(const [i,row] of photoPalette(context.getImageData(0,0,sample.width,sample.height).data).entries()){
    const b=document.createElement('button'),percent=row.units?(row.units/10)+'%':'<0.1%';
    b.style.setProperty('--swatch',css(row.rgb));b.textContent=percent;b.setAttribute('aria-label','대표색 '+(i+1)+' · '+percent+' 추천 배합');b.setAttribute('aria-pressed','false');
    b.onclick=()=>{chips.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));target=[...row.rgb];point=null;pin();previews()};chips.append(b);
  }
}
