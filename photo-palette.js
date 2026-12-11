// Cluster a weighted histogram in perceptual coordinates; keep light/dark variants
// closer than unrelated hues so small colored regions can earn a swatch.
const photoBin=(r,g,b)=>(r>>4)*256+(g>>4)*16+(b>>4);
function photoPalette(data,labels){
  const bins=new Map(),linear=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4;
  for(let i=0;i<data.length;i+=4){
    const r=data[i],g=data[i+1],b=data[i+2],key=photoBin(r,g,b);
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
  const centers=[points[0].xyz];while(centers.length<(labels?18:10)){
    const minDistance=labels&&centers.length<5?0:.0012;
    let next=null,best=0;for(const p of points){p.near=Math.min(p.near,dist(p.xyz,centers.at(-1)));const score=p.near*Math.sqrt(p.n);if(p.near>minDistance&&score>best){next=p;best=score}}
    if(!next)break;centers.push(next.xyz);
  }
  let groups;
  for(let pass=0;pass<6;pass++){
    groups=centers.map(()=>({n:0,rgb:[0,0,0],xyz:[0,0,0]}));
    for(const p of points){let k=0,min=Infinity;centers.forEach((c,i)=>{const d=dist(p.xyz,c);if(d<min){min=d;k=i}});p.group=k;const g=groups[k];g.n+=p.n;for(let j=0;j<3;j++){g.xyz[j]+=p.xyz[j]*p.n;g.rgb[j]+=p.rgb[j]*p.n}}
    groups.forEach((g,i)=>{if(g.n)centers[i]=g.xyz.map(x=>x/g.n)});
  }
  // Merge converged clusters, not just nearby seeds. Never force a tenth swatch.
  if(labels){
    for(let count=groups.filter(g=>g.n).length;count>5;count--){
      let pair=null,best=count>10?Infinity:1;
      for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
        if(!groups[i].n||!groups[j].n)continue;
        const a=centers[i],b=centers[j],ca=Math.hypot(a[1],a[2]),cb=Math.hypot(b[1],b[2]);
        const hue=ca*cb?(a[1]*b[1]+a[2]*b[2])/(ca*cb):0;
        const related=hue>.84&&Math.min(ca,cb)>.025;
        const light=Math.abs(a[0]-b[0])/(related?.14:.08);
        const chroma=Math.hypot(a[1]-b[1],a[2]-b[2])/(related?.095:.052);
        const score=Math.max(light,chroma);
        if(score<best){best=score;pair=[i,j]}
      }
      if(!pair)break;
      const [i,j]=pair,a=groups[i],b=groups[j];a.n+=b.n;b.n=0;
      for(let c=0;c<3;c++){a.rgb[c]+=b.rgb[c];a.xyz[c]+=b.xyz[c];centers[i][c]=a.xyz[c]/a.n}
      for(const p of points)if(p.group===j)p.group=i;
    }
  }
  const rows=groups.filter(g=>g.n).sort((a,b)=>b.n-a.n).map(g=>{const exact=g.n*1000/(data.length/4);return {group:groups.indexOf(g),rgb:g.rgb.map(x=>Math.round(x/g.n)),units:Math.floor(exact),fraction:exact%1}});
  const left=1000-rows.reduce((sum,r)=>sum+r.units,0);[...rows].sort((a,b)=>b.fraction-a.fraction).slice(0,left).forEach(r=>r.units++);
  if(labels){
    const lookup=new Uint8Array(4096);
    for(const [key,p] of bins)lookup[key]=p.group;
    for(let i=0;i<labels.length;i++)labels[i]=lookup[photoBin(data[4*i],data[4*i+1],data[4*i+2])];
  }
  return rows;
}
function maskLabels(labels,w){
  const visible=labels.slice();
  for(let i=0;i<labels.length;i++){
    const x=i%w;
    let connected=false;
    for(let dy=-1;dy<=1&&!connected;dy++)for(let dx=-1;dx<=1;dx++){
      if((dx||dy)&&x+dx>=0&&x+dx<w&&labels[i+dy*w+dx]===labels[i]){connected=true;break}
    }
    if(!connected)visible[i]=255;
  }
  return visible;
}
function analyzePhoto(source){
  const context=source.getContext('2d');
  const chips=$('photoColors');chips.replaceChildren();$('photoAnalysis').open=true;$('photoAnalysis').hidden=false;
  const mask=$('regionMask'),w=source.width,h=source.height,raw=new Uint8Array(w*h);
  const rows=photoPalette(context.getImageData(0,0,w,h).data,raw),labels=maskLabels(raw,w);
  mask.hidden=true;mask.width=w;mask.height=h;
  function highlight({group,rgb:[r,g,b]}){
    const dark=.2126*r+.7152*g+.0722*b<128;
    const ctx=mask.getContext('2d'),img=ctx.createImageData(w,h),d=img.data;
    for(let j=0;j<labels.length;j++){
      const x=j%w,coverage=4*(labels[j]===group)
        +(labels[x?j-1:j]===group)+(labels[x<w-1?j+1:j]===group)
        +(labels[j>=w?j-w:j]===group)+(labels[j+w<labels.length?j+w:j]===group);
      if(dark)d[j*4]=d[j*4+1]=d[j*4+2]=242;
      d[j*4+3]=(dark?24:17)*(8-coverage);
    }
    ctx.putImageData(img,0,0);mask.hidden=false;
  }
  for(const [i,row] of rows.entries()){
    const b=document.createElement('button'),percent=row.units?(row.units/10)+'%':'<0.1%';
    b.style.setProperty('--swatch',css(row.rgb));b.textContent=percent;b.setAttribute('aria-label','대표색 '+(i+1)+' · '+percent+' 추천 배합');b.setAttribute('aria-pressed','false');
    b.onclick=()=>{const on=b.getAttribute('aria-pressed')!=='true';if(on)highlight(row);else mask.hidden=true;chips.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(on&&el===b)));target=[...row.rgb];point=null;pin();previews()};chips.append(b);
  }
}
