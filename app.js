const $=id=>document.getElementById(id), fresh=()=>({parts:{},density:.55}), key='watercolor-note-v1';
let recipe=fresh(),target=null,point=null,notes=[];
let toastTimer;
const say=t=>{clearTimeout(toastTimer);$('msg').textContent=t;toastTimer=setTimeout(()=>$('msg').textContent='',3200)}, rgb=h=>h.slice(1).match(/../g).map(v=>parseInt(v,16)), css=a=>'rgb('+a.map(Math.round).join(',')+')';
function recommend(base,goal,ids,count=0){
  const blank={parts:{},density:.25,color:base};
  if(base.every((v,c)=>Math.abs(v-goal[c])<1)||ids.length<count)return blank;
  // Rank pairs first; extend only the best candidates to keep photo picking responsive.
  let best=[];
  function rank(parts,list){
    const refs=matching(parts),full=modeled(base,{parts,density:1});let pick;
    for(const density of [.25,.55,.85,...refs.map(s=>s.density)]){
      const color=refs.length?result(base,{parts,density}):full.map((v,c)=>base[c]+density*(v-base[c]));
      const score=color.reduce((sum,v,c)=>sum+[2,4,3][c]*(v-goal[c])**2,0);
      if(!pick||score<pick.score)pick={parts,density,color,score};
    }
    if(list.length===16&&list[15].score<=pick.score)return;
    list.push(pick);list.sort((a,b)=>a.score-b.score);if(list.length>16)list.pop();
  }
  for(const i of ids)rank({[i]:1},best);
  if(count===1)return best[0]||blank;
  const options=[best[0]];best=[];
  for(let a=0;a<ids.length;a++)for(let b=a+1;b<ids.length;b++)
    for(const [x,y] of [[1,1],[1,2],[2,1],[1,4],[4,1],[1,8],[8,1]])rank({[ids[a]]:x,[ids[b]]:y},best);
  for(const s of swatches)if(Object.keys(s.parts).every(i=>ids.includes(+i)))rank(s.parts,best);
  options.push(best[0]);
  for(let size=3;size<=(count||4)&&size<=ids.length;size++){
    const next=[],seen=new Set();
    for(const {parts} of best)for(const i of ids)if(!(i in parts))for(const v of [1,2,4,8]){
      const mix={...parts,[i]:v},key=JSON.stringify(mix);
      if(!seen.has(key)){seen.add(key);rank(mix,next)}
    }
    best=next;options.push(best[0]);
  }
  if(count)return best[0]||blank;
  return options.filter(Boolean).reduce((a,b)=>!a||b.score<a.score?b:a,null)||blank;
}
let guideKey='',suggested=[];
function guide(base){
  const panel=$('guide');
  const k=JSON.stringify([base,target,$('mixCount').value,$('tint').checked,$('poster').checked]);if(k===guideKey)return;guideKey=k;
  panel.replaceChildren();suggested=[];if(!target)return;
  const ids=paints.map((_,i)=>i).filter(i=>i<32||(i<44?$('tint'):$('poster')).checked);
  const mix=recommend(base,target,ids,+$('mixCount').value),parts=Object.entries(mix.parts).sort((a,b)=>b[1]-a[1]);
  suggested=parts.map(([i])=>Number(i));
  panel.innerHTML='<small>'+ (parts.length?parts.length+'색 추천'+(matching(mix.parts).length?' · 견본 보정':''):'덧칠 불필요')+'</small><div class="chips"><div><i style="background:'+css(target)+'"></i></div></div>';
  const wells=document.createElement('div');wells.className='wells';panel.append(wells);
  for(const [i,v] of parts){const well=document.createElement('span');well.style.setProperty('--paint',paints[i][3]);well.textContent=paints[i][1]+' '+v+'부';wells.append(well)}
  const actions=document.createElement('div');actions.className='guide-actions';panel.append(actions);
  const p=document.createElement('p');
  if(parts.length){
    const density=Math.round(100*mix.density),label=density<40?'연하게':density>70?'진하게':'중간 농도';
    const settings=document.createElement('strong');
    settings.textContent='물 설정 '+(100-density)+'% · 예상 칠 농도 '+density+'% ('+label+')';
    p.append(settings,document.createElement('br'),'실제 물의 부피 비율이 아닌 모의 설정값입니다. 흰 종이에 시험칠해 맞추세요.');
  }else p.textContent='종이의 흰색을 남기는 편이 가깝습니다.';
  actions.append(p);
  if(parts.length){const b=document.createElement('button');b.className='dark';b.textContent='추천 배합 적용';b.onclick=()=>{recipe={parts:{...mix.parts},density:mix.density};render();$('chips').scrollIntoView({block:'nearest'});say('추천 배합을 시험지에 칠했습니다.')};actions.append(b)}
}
function adjustment(base,l,goal,ids){
  const error=color=>color.reduce((n,v,c)=>n+[2,4,3][c]*(v-goal[c])**2,0);
  let best=error(result(base,l)),choice=null;
  function consider(parts,density,label){
    const e=error(result(base,{parts,density}));
    if(e<best-1){best=e;choice={parts,density,label}}
  }
  for(const i of ids){
    const v=l.parts[i]||0;
    if(v<10&&(v||Object.keys(l.parts).length<4))consider({...l.parts,[i]:v+1},l.density,paints[i][1]+' 1부 더하기');
    if(v>1)consider({...l.parts,[i]:v-1},l.density,paints[i][1]+' 1부 줄이기');
  }
  for(const d of [.25,.55,.85])consider({...l.parts},d,'물의 양을 '+Math.round(100*(1-d))+'%로 변경');
  return choice;
}
function previews(){
  const base=[255,255,255],l=recipe,next=result(base,l);
  $('refSave').disabled=!point||!target||Object.keys(l.parts).length!==2||l.density<=0;
  $('sheetColor').style.background=css(next);
  guide(base);markWells();
      const painted=Object.keys(l.parts).length>0;
      $('comparison').textContent=painted?(target?compareTone(next,target):'직접 섞은 색의 시험칠입니다.'):(target?'추천 배합으로 시험칠하거나 혼합판에서 만든 색을 옮기세요.':'사진에서 목표색을 짚거나, 혼합판에서 직접 색을 섞으세요.');
      const fix=$('adjust');fix.replaceChildren();
      if(target&&painted){
        const ids=paints.map((_,j)=>j).filter(j=>j<32||(j<44?$('tint'):$('poster')).checked);
        const suggestion=adjustment(base,l,target,ids);
        if(suggestion){const b=document.createElement('button');b.textContent=suggestion.label;b.onclick=()=>{recipe={parts:suggestion.parts,density:suggestion.density};render()};fix.append('목표색에 더 가까운 수정: ',b)}
        else fix.textContent='현재 모델에서는 물감 1부나 농도 조절만으로 더 가까워지지 않습니다.';
      }
  $('chips').innerHTML=[...(target?[['사진 목표색',target]]:[]),['내 시험칠 · 예상색',next]].map(([s,v])=>'<div><i style="background:'+(v?css(v):'transparent')+'"></i>'+s+(!v?' 없음':'')+'</div>').join('');
}
function render(){const l=recipe;previews();$('waterValue').textContent=Math.round(100*(1-l.density))+'%';$('waterAmount').value=Math.round(100*(1-l.density));$('palette').replaceChildren();$('ingredients').replaceChildren();
  paints.forEach(([code,name,pigment,hex],i)=>{const selected=i in l.parts;if(i<32||(i<44?$('tint'):$('poster')).checked){const b=document.createElement('button');b.textContent=name;b.title=name;b.dataset.paint=i;b.setAttribute('aria-pressed',selected);b.style.setProperty('--paint',hex);b.onclick=()=>{const [english,traits,uses]=paintDetails[code];$('info').style.setProperty('--paint',hex);$('info').innerHTML='<strong>'+name+' · '+english+'</strong>'+traits+'<br>활용: '+uses+'<small>안료: '+pigment+'</small>';if(!$('infoMode').checked){if(!selected){if(Object.keys(l.parts).length>=4)return say('한 배합에는 물감을 최대 4색까지 선택할 수 있습니다.');l.parts[i]=1;render()}else $('ingredients').querySelector('[data-slider="'+i+'"]')?.focus()}else $('paintDialog').showModal()};$('palette').append(b)}
  if(selected){const row=document.createElement('article');row.className='row';row.innerHTML='<label>'+name+' <input data-slider="'+i+'" type="range" min="1" max="10" value="'+l.parts[i]+'"></label><span>'+l.parts[i]+'부</span><button>제거</button>';row.querySelector('input').oninput=e=>{l.parts[i]=+e.target.value;row.querySelector('span').textContent=l.parts[i]+'부';previews()};row.querySelector('button').onclick=()=>{delete l.parts[i];render()};$('ingredients').append(row)}});markWells()}
$('mixCount').onchange=$('tint').onchange=$('poster').onchange=render;$('waterAmount').oninput=e=>{recipe.density=1-e.target.value/100;$('waterValue').textContent=e.target.value+'%';previews()};
function markWells(){document.querySelectorAll('#palette button').forEach(b=>b.classList.toggle('suggest',suggested.includes(+b.dataset.paint)))}
function compareTone(actual,goal){
  function axes(rgb){const v=rgb.map(c=>c/255),hi=Math.max(...v),lo=Math.min(...v),l=(hi+lo)/2;return [l,hi===lo?0:(hi-lo)/(1-Math.abs(2*l-1))]}
  const [l,s]=axes(actual),[gl,gs]=axes(goal);
  return '목표색 대비 · '+(Math.abs(l-gl)<.035?'명도 유사':l>gl?'더 밝음':'더 어두움')+' · '+(Math.abs(s-gs)<.07?'채도 유사':s>gs?'더 선명함':'더 탁함');
}
function pin(){
  $('pin').hidden=!point||$('photo').hidden;
  if(!point)return;
  $('pin').style.left=(point[0]+.5)/$('photo').width*100+'%';
  $('pin').style.top=(point[1]+.5)/$('photo').height*100+'%';
}
const canvas=$('photo'),ctx=canvas.getContext('2d',{willReadFrequently:true});
$('grayPhoto').onchange=()=>canvas.classList.toggle('grayscale',$('grayPhoto').checked);
async function show(src){const img=new Image();img.src=src;await img.decode();const scale=Math.min(1,1600/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);analyzePhoto(canvas);$('pickSizeLabel').hidden=false;$('grayLabel').hidden=false;canvas.hidden=false;$('zoomLabel').style.display='inline-flex';$('zoomLabel').hidden=false;$('zoom').value=100;canvas.classList.remove('zoomed');dropFrame.style.setProperty('--photo-ratio',canvas.width/canvas.height);$('imageStage').style.setProperty('--zoom',1);canvas.closest('figure').scrollTo(0,0)}
async function load(file){if(!file)return;const url=URL.createObjectURL(file);try{await show(url);point=target=null;pin();previews();say('사진에서 목표색을 짚으세요.')}catch{say('사진을 열 수 없습니다. JPEG 또는 PNG로 시도하세요.')}finally{URL.revokeObjectURL(url)}}
$('emptyPhoto').onclick=()=>$('pic').click();
const dropFrame=canvas.closest('.frame');
dropFrame.ondragover=e=>{e.preventDefault();dropFrame.classList.add('over')};
dropFrame.ondragleave=()=>dropFrame.classList.remove('over');
dropFrame.ondrop=e=>{e.preventDefault();dropFrame.classList.remove('over');const file=e.dataTransfer.files[0];if(file)load(file)};
for(const event of ['pointerover','focusin','click'])$('palette').addEventListener(event,e=>{const b=e.target.closest('[data-paint]');if(b)$('paintName').textContent=paints[b.dataset.paint][1]});
const photoFrame=canvas.closest('figure');
const stage=$('imageStage');
stage.addEventListener('selectstart',e=>e.preventDefault());
stage.addEventListener('contextmenu',e=>{if(e.pointerType==='touch'||(!e.pointerType&&matchMedia('(pointer:coarse)').matches))e.preventDefault()});
let pan=null,wasDragged=false;
canvas.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return;
  wasDragged=false;
  if(+$('zoom').value<=100&&photoFrame.scrollHeight<=photoFrame.clientHeight+1)return;
  pan={id:e.pointerId,x:e.clientX,y:e.clientY,left:photoFrame.scrollLeft,top:photoFrame.scrollTop};
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{
  if(pan?.id!==e.pointerId)return;
  const dx=e.clientX-pan.x,dy=e.clientY-pan.y;
  if(!wasDragged&&Math.hypot(dx,dy)<5)return;
  wasDragged=true;canvas.classList.add('panning');
  photoFrame.scrollLeft=pan.left-dx;photoFrame.scrollTop=pan.top-dy;
});
function endPan(e){if(pan?.id===e.pointerId){pan=null;canvas.classList.remove('panning')}}
for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,endPan);
$('zoom').oninput=e=>{canvas.classList.toggle('zoomed',+e.target.value>100);$('imageStage').style.setProperty('--zoom',e.target.value/100)};
const zoomControl=$('zoom');
for(const [id,direction] of [['zoomIn',1],['zoomOut',-1]])$(id).onclick=()=>{
  const r=photoFrame.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  zoomAt(+zoomControl.value+25*direction,x,y,anchorAt(x,y));
};
function orientPhoto(rotate){
  if(canvas.hidden)return;
  const w=canvas.width,h=canvas.height,copy=document.createElement('canvas');
  copy.width=w;copy.height=h;copy.getContext('2d').drawImage(canvas,0,0);
  canvas.width=rotate?h:w;canvas.height=rotate?w:h;
  ctx.save();if(rotate)ctx.setTransform(0,1,-1,0,h,0);else ctx.setTransform(-1,0,0,1,w,0);
  ctx.drawImage(copy,0,0);ctx.restore();
  if(point)point=rotate?[h-1-point[1],point[0]]:[w-1-point[0],point[1]];
  const selected=$('photoColors').querySelector('[aria-pressed=true]'),oldTarget=target;
  analyzePhoto(canvas);
  if(!point&&selected&&oldTarget){
    const buttons=[...$('photoColors').children],rgbText=css(oldTarget);
    buttons.find(b=>b.style.getPropertyValue('--swatch')===rgbText)?.click();
  }
  dropFrame.style.setProperty('--photo-ratio',canvas.width/canvas.height);
  lens.hidden=true;photoFrame.scrollTo(0,0);pin();
}
$('rotate').onclick=()=>orientPhoto(true);$('mirror').onclick=()=>orientPhoto(false);
function anchorAt(x,y){
  const r=canvas.getBoundingClientRect();
  return [(x-r.left)/r.width,(y-r.top)/r.height];
}
function zoomAt(value,x,y,anchor){
  zoomControl.value=Math.round(value);
  zoomControl.oninput({target:zoomControl});
  const r=canvas.getBoundingClientRect();
  photoFrame.scrollLeft+=r.left+anchor[0]*r.width-x;
  photoFrame.scrollTop+=r.top+anchor[1]*r.height-y;
}
photoFrame.addEventListener('wheel',e=>{
  if(canvas.hidden||!e.deltaY)return;
  e.preventDefault();
  const unit=e.deltaMode===1?16:e.deltaMode===2?photoFrame.clientHeight:1;
  zoomAt(+zoomControl.value*Math.exp(-e.deltaY*unit*.003),e.clientX,e.clientY,anchorAt(e.clientX,e.clientY));
  $('loupe').hidden=true;
},{passive:false});
let pinch=null;
function fingerPair(touches){
  const a=touches[0],b=touches[1];
  return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)};
}
photoFrame.addEventListener('touchstart',e=>{
  if(canvas.hidden||e.touches.length!==2)return;
  e.preventDefault();
  const {x,y,d}=fingerPair(e.touches);
  pinch={anchor:anchorAt(x,y),distance:Math.max(1,d),zoom:+zoomControl.value};
  pan=null;wasDragged=true;canvas.classList.remove('panning');$('loupe').hidden=true;
},{passive:false});
photoFrame.addEventListener('touchmove',e=>{
  if(!pinch||e.touches.length!==2)return;
  e.preventDefault();
  const {x,y,d}=fingerPair(e.touches);
  zoomAt(pinch.zoom*d/pinch.distance,x,y,pinch.anchor);
},{passive:false});
for(const event of ['touchend','touchcancel'])photoFrame.addEventListener(event,e=>{
  if(pinch&&e.touches.length<2){if(e.cancelable)e.preventDefault();pinch=null;wasDragged=true}
},{passive:false});
function readArea(x,y){
  const half=(+$('pickSize').value-1)/2,left=Math.max(0,x-half),top=Math.max(0,y-half);
  const pixels=ctx.getImageData(left,top,Math.min(canvas.width,x+half+1)-left,Math.min(canvas.height,y+half+1)-top).data;
  return half?photoPalette(pixels)[0].rgb:Array.from(pixels.slice(0,3));
}
$('pickSize').onchange=()=>{if(point){target=readArea(...point);previews()}};
const lens=$('loupe'),lg=lens.getContext('2d');
function magnify(e){
  if(wasDragged||!e.isPrimary)return;
  const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*canvas.width/r.width,y=(e.clientY-r.top)*canvas.height/r.height;
  const frame=dropFrame.getBoundingClientRect(),px=e.clientX-frame.left-dropFrame.clientLeft,py=e.clientY-frame.top-dropFrame.clientTop;
  lens.hidden=false;
  const gap=e.pointerType==='touch'?22:12,w=lens.offsetWidth,h=lens.offsetHeight;
  const left=px+gap+w<=dropFrame.clientWidth?px+gap:px-gap-w;
  const top=py>=h+gap?py-gap-h:py+gap;
  lens.style.left=Math.max(0,Math.min(dropFrame.clientWidth-w,left))+'px';
  lens.style.top=Math.max(0,Math.min(dropFrame.clientHeight-h,top))+'px';
  lg.fillStyle='white';lg.fillRect(0,0,96,96);lg.imageSmoothingEnabled=false;
  lg.drawImage(canvas,x-16,y-16,32,32,0,0,96,96);
  const span=3*+$('pickSize').value;
  lg.strokeStyle='#222';lg.lineWidth=3;lg.strokeRect(48-span/2,48-span/2,span,span);
  lg.strokeStyle='white';lg.lineWidth=1;lg.strokeRect(48-span/2,48-span/2,span,span);
}
canvas.addEventListener('pointerdown',magnify);canvas.addEventListener('pointermove',e=>{if(wasDragged)lens.hidden=true;else magnify(e)});
for(const ev of ['pointerleave','pointerup','pointercancel'])canvas.addEventListener(ev,()=>lens.hidden=true);
canvas.onclick=e=>{if(wasDragged){wasDragged=false;return}$('regionMask').hidden=true;const r=canvas.getBoundingClientRect(),x=Math.min(canvas.width-1,Math.floor((e.clientX-r.left)*canvas.width/r.width)),y=Math.min(canvas.height-1,Math.floor((e.clientY-r.top)*canvas.height/r.height));$('photoColors').querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');point=[x,y];pin();target=readArea(x,y);previews()};
$('camera').onclick=()=>$('cam').click();$('gallery').onclick=()=>$('pic').click();$('cam').onchange=$('pic').onchange=e=>load(e.target.files[0]);document.onpaste=e=>load([...e.clipboardData.files].find(f=>f.type.startsWith('image/')));$('paste').onclick=async()=>{try{for(const item of await navigator.clipboard.read()){const t=item.types.find(t=>t.startsWith('image/'));if(t)return load(await item.getType(t))}say('클립보드에 이미지가 없습니다.')}catch{say('붙여넣기에 접근할 수 없습니다. 사진 선택을 이용하세요.')}};
function valid(n){return n&&typeof n.title==='string'&&Array.isArray(n.layers)&&n.layers.length>0&&n.layers.every(l=>l&&Number.isFinite(l.density)&&l.density>=0&&l.density<=1&&l.parts&&Object.entries(l.parts).every(([i,v])=>/^\d+$/.test(i)&&paints[i]&&Number.isInteger(v)&&v>=1&&v<=10))&&(!n.target||Array.isArray(n.target)&&n.target.length===3&&n.target.every(v=>Number.isFinite(v)&&v>=0&&v<=255))&&(!n.photo||/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(n.photo))}
function list(){$('entries').replaceChildren();notes.forEach((n,index)=>{const b=document.createElement('button');b.textContent=n.title;b.onclick=async()=>{try{if(n.photo)await show(n.photo);else{canvas.hidden=true;$('pickSizeLabel').hidden=true;$('grayLabel').hidden=true;$('regionMask').hidden=true;$('photoAnalysis').hidden=true;$('photoColors').replaceChildren();$('zoomLabel').style.display='none'}recipe=structuredClone([...n.layers].reverse().find(l=>Object.keys(l.parts).length)||fresh());if(n.layers.length>1)say('기존 기록에서 마지막 물감 배합을 불러왔습니다.');point=n.point;target=n.target;$('titleInput').value=n.title;pin();render()}catch{say('저장 사진을 열 수 없습니다.')}};const row=document.createElement('div'),del=document.createElement('button');row.className='note-entry';del.textContent='삭제';del.setAttribute('aria-label',n.title+' 기록 삭제');del.onclick=()=>{if(!confirm('「'+n.title+'」 기록을 삭제할까요?'))return;if(store(notes.filter((_,i)=>i!==index)))say('기록을 삭제했습니다.')};row.append(b,del);$('entries').append(row)})}
function store(arr){try{localStorage.setItem(key,JSON.stringify(arr));notes=arr;list();return true}catch{say('저장 공간이 부족하거나 저장이 차단되었습니다.');return false}}
$('save').onclick=()=>{const title=$('titleInput').value.trim();if(!title||!Object.keys(recipe.parts).length)return say('물감과 레시피 이름을 입력하세요.');if(store([...notes,{title,layers:[structuredClone(recipe)],target,point,photo:canvas.hidden?null:canvas.toDataURL('image/jpeg',.75)}]))say('이 기기에 저장했습니다.')};
$('backup').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(notes)],{type:'application/json'}));a.download='watercolor-notes.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};$('restore').onclick=()=>$('json').click();$('json').onchange=async e=>{try{const arr=JSON.parse(await e.target.files[0].text());if(!Array.isArray(arr)||!arr.every(valid))throw Error();if(store([...notes,...arr]))say('기존 기록에 추가했습니다.')}catch{say('올바른 조색 노트 백업이 아닙니다.')}e.target.value=''};
const refKey='watercolor-dry-swatches-v1';
function changeRefs(next){try{localStorage.setItem(refKey,JSON.stringify(next))}catch{return say('견본을 저장하지 못했습니다.')}swatches=next;guideKey='';drawRefs();previews()}
function drawRefs(){
  $('refs').replaceChildren();
  for(const s of swatches){
    const row=document.createElement('div'),del=document.createElement('button'),chip=document.createElement('i');
    chip.style.background=css(s.color);del.textContent='삭제';del.onclick=()=>changeRefs(swatches.filter(x=>x!==s));
    row.append(chip,Object.entries(s.parts).map(([i,v])=>paints[i][1]+' '+v).join(' : ')+' · 물 '+Math.round(100*(1-s.density))+'% ',del);$('refs').append(row);
  }
}
$('refSave').onclick=()=>{
  if(!point||!target||Object.keys(recipe.parts).length!==2||recipe.density<=0)return;
  const s={key:ratioKey(recipe.parts),parts:{...recipe.parts},density:recipe.density,color:[...target]};
  changeRefs([...swatches.filter(x=>x.key!==s.key||Math.abs(x.density-s.density)>.00001),s]);
};
try{const rows=JSON.parse(localStorage.getItem(refKey)||'[]');swatches=rows.filter(s=>s&&s.parts&&Object.keys(s.parts).length===2&&Object.entries(s.parts).every(([i,v])=>paints[i]&&Number.isInteger(v)&&v>=1&&v<=10)&&s.key===ratioKey(s.parts)&&s.density>0&&s.density<=1&&Number.isFinite(s.density)&&Array.isArray(s.color)&&s.color.length===3&&s.color.every(v=>Number.isFinite(v)&&v>=0&&v<=255))}catch{}drawRefs();
try{const arr=JSON.parse(localStorage.getItem(key)||'[]');if(arr.every(valid))notes=arr}catch{say('저장 기록을 읽지 못했습니다.')}list();render();
if(location.protocol!=='file:'&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>say('오프라인 준비에 실패했습니다.'));
const paintDialog=document.getElementById('paintDialog');
paintDialog.addEventListener('click',e=>{
  if(e.target!==paintDialog)return;
  const r=paintDialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom)paintDialog.close();
});
