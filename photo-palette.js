// Cluster a weighted histogram in perceptual coordinates; keep light/dark variants
// closer than unrelated hues so small colored regions can earn a swatch.
const photoBin=(r,g,b)=>(r>>4)*256+(g>>4)*16+(b>>4);
function photoPalette(data,labels,countLimit=0){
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
    const minDistance=labels&&centers.length<(countLimit||5)?0:.0012;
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
    for(let count=groups.filter(g=>g.n).length;count>(countLimit||5);count--){
      let pair=null,best=count>(countLimit||10)?Infinity:1;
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
let showGlobalEditor=()=>{};
function analyzePhoto(source,pristine){
  const context=source.getContext('2d');
  const chips=$('photoColors');chips.replaceChildren();$('photoAnalysis').open=true;$('photoAnalysis').hidden=false;
  const mask=$('regionMask'),w=source.width,h=source.height,raw=new Uint8Array(w*h);
  const original=context.getImageData(0,0,w,h),edited=context.getImageData(0,0,w,h);
  const editor=$('groupAdjust');editor.hidden=true;editor.replaceChildren();
  pristine??=original;
  const globalOffsets=[0,0,0];
  const rows=photoPalette(original.data,raw,+$('groupCount').value),labels=maskLabels(raw,w);
  mask.hidden=true;mask.width=w;mask.height=h;
  function highlight({group,rgb:[r,g,b]},visible=labels){
    const labels=visible;
    const tone=.2126*r+.7152*g+.0722*b,dark=tone<128;
    const mid=1-Math.min(1,Math.abs(tone-128)/80);
    const veil=dark?246:10,opacity=(dark?192:160)+mid*(dark?36:64);
    const ctx=mask.getContext('2d'),img=ctx.createImageData(w,h),d=img.data;
    for(let j=0;j<labels.length;j++){
      if(labels[j]===group)continue;
      const x=j%w,neighbors=(labels[x?j-1:j]===group)+(labels[x<w-1?j+1:j]===group)
        +(labels[j>=w?j-w:j]===group)+(labels[j+w<labels.length?j+w:j]===group);
      // Put the contour outside the selection so even fine painted lines retain their color.
      const edge=neighbors?mid*.86:0,gray=veil+(255-2*veil)*edge;
      d[j*4]=d[j*4+1]=d[j*4+2]=gray;
      d[j*4+3]=opacity;
    }
    ctx.putImageData(img,0,0);mask.hidden=false;
  }
  function openEditor(row){
    editor.replaceChildren();editor.hidden=false;
    const offsets=row?row.offsets:globalOffsets;
    const title=document.createElement("strong");title.textContent=row?"선택 색군 보정":"사진 전체 보정";editor.append(title);
    function shift(offsets,r,g,b){
      if(!offsets.some(Boolean))return [r,g,b];
      r/=255;g/=255;b/=255;
      const hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo,l=(hi+lo)/2;
      const hue=d?(hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d):0;
      const sat=d?d/(1-Math.abs(2*l-1)):0;
      const clamp=v=>Math.max(0,Math.min(1,v)),L=clamp(l+offsets[2]/100),S=clamp(sat+offsets[1]/100);
      return [0,8,4].map(n=>{const k=((n+2*hue+offsets[0]/30)%12+12)%12;return Math.round(255*(L-S*Math.min(L,1-L)*Math.max(-1,Math.min(k-3,9-k,1))))});
    }
    function update(){
      const data=original.data;
      const shifts=[];
      for(const r of rows)shifts[r.group]=r.offsets.map((v,i)=>v+globalOffsets[i]);
      for(let j=0;j<raw.length;j++)if(!row||row.group===raw[j]){const k=j*4;edited.data.set(shift(shifts[raw[j]],data[k],data[k+1],data[k+2]),k)}
      context.putImageData(edited,0,0);
      rows.forEach(r=>{r.rgb=shift(shifts[r.group],...r.base)});
      if(row)target=[...row.rgb];else if(point)target=readArea(...point);else target=null;
      previews();
    }
    const reset=document.createElement('button');reset.textContent='이 색군 초기화';
    function recount(){
      const next=new Uint8Array(raw.length),updated=photoPalette(edited.data,next,+$('groupCount').value);
      const overlap=[];
      if(row)for(let j=0;j<raw.length;j++)if(raw[j]===row.group)overlap[next[j]]=(overlap[next[j]]||0)+1;
      const active=row?updated.reduce((a,b)=>(overlap[b.group]||0)>(overlap[a.group]||0)?b:a):null;
      chips.replaceChildren();
      updated.forEach((r,i)=>{
        const b=document.createElement('button'),percent=(r.units/10)+'%';
        b.textContent=percent;b.style.setProperty('--swatch',css(r.rgb));
        b.setAttribute('aria-label','대표색 '+(i+1)+' · '+percent+' 추천 배합');b.setAttribute('aria-pressed',String(r===active));
        b.onclick=()=>{analyzePhoto(source,pristine);if(r!==active)chips.children[i].click();else{target=null;point=null;pin();previews()}};
        chips.append(b);
      });
      if(active){highlight(active,maskLabels(next,w));target=[...active.rgb];previews()}
    }
    ['색조','채도','명도'].forEach((name,i)=>{
      const label=document.createElement('label'),input=document.createElement('input'),value=document.createElement('output');
      input.type='range';input.min=i?-100:-180;input.max=i?100:180;input.value=offsets[i];value.value=offsets[i]+(i?'%':'°');
      input.oninput=()=>{offsets[i]=+input.value;value.value=input.value+(i?'%':'°');update()};
      input.onchange=recount;
      label.append(name,input,value);editor.append(label);
    });
    reset.onclick=()=>{offsets.fill(0);update();recount();openEditor(row)};if(row)editor.append(reset);
    const all=document.createElement("button");all.textContent="전체 초기화";all.onclick=()=>{context.putImageData(pristine,0,0);target=null;point=null;pin();analyzePhoto(source,pristine);previews()};editor.append(all);
  }
  for(const [i,row] of rows.entries()){
    row.base=[...row.rgb];row.offsets=[0,0,0];
    const b=document.createElement('button'),percent=(row.units/10)+'%';
    b.style.setProperty('--swatch',css(row.rgb));b.textContent=percent;b.setAttribute('aria-label','대표색 '+(i+1)+' · '+percent+' 추천 배합');b.setAttribute('aria-pressed','false');
    b.onclick=()=>{const on=b.getAttribute('aria-pressed')!=='true';if(on){highlight(row);openEditor(row)}else{mask.hidden=true;openEditor(null)}chips.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(on&&el===b)));target=[...row.rgb];point=null;pin();previews()};chips.append(b);
  }
  const bands=$('toneBands'),view=$('paletteView');
  function switchView(){
    const tonal=view.value==='value';
    $('toneCountLabel').hidden=!tonal;
    bands.hidden=!tonal;chips.hidden=tonal;$('countLabel').hidden=tonal;editor.hidden=tonal;
    mask.hidden=true;chips.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
    if(!tonal){openEditor(null);return}
    bands.replaceChildren();
    const n=+$('toneCount').value,counts=Array(n).fill(0),ids=new Uint8Array(w*h);
    const tones=counts.map((_,i)=>Math.round(255*(n-i-.5)/n));
    for(let i=0;i<ids.length;i++){
      const k=i*4,y=.2126*edited.data[k]+.7152*edited.data[k+1]+.0722*edited.data[k+2];
      ids[i]=n-1-Math.min(n-1,Math.floor((y+1e-9)*n/255));counts[ids[i]]++;
    }
    const exact=counts.map(n=>1000*n/ids.length),units=exact.map(Math.floor);
    [...counts.keys()].sort((a,b)=>(exact[b]-units[b])-(exact[a]-units[a])).slice(0,1000-units.reduce((a,b)=>a+b)).forEach(i=>units[i]++);
    tones.forEach((_,i)=>{
      const name=n===3?['밝음','중간','어두움'][i]:i===0?'1 밝음':i===n-1?n+' 어두움':(i+1)+'단계';
      const b=document.createElement('button');b.textContent=name+' · '+units[i]/10+'%';b.disabled=!counts[i];
      b.style.setProperty('--swatch',css(Array(3).fill(tones[i])));b.setAttribute('aria-pressed','false');
      b.onclick=()=>{const on=b.getAttribute('aria-pressed')!=='true';for(const el of bands.children)el.setAttribute('aria-pressed',String(on&&el===b));
        if(on)highlight({group:i,rgb:Array(3).fill(tones[i])},ids);else mask.hidden=true};
      bands.append(b);
    });
  }
  $('toneCount').onchange=view.onchange=switchView;
  showGlobalEditor=()=>{if(view.value==='value'){bands.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');return}openEditor(null)};
  switchView();
  $('groupCount').onchange=()=>{target=null;point=null;pin();analyzePhoto(source,pristine);previews()};
}
