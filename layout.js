(()=>{
  const main=document.querySelector('main'),nav=document.querySelector('header nav');
  const ids=['sample','bench','paintRail'],defaults={sample:100,bench:105,paintRail:48},key='watercolor-panel-layout-v1';
  const ratios={kent:[545,394],portrait:[394,545],square:[1,1],wide:[16,9]};
  let order=[...ids],width={...defaults},editing=false,ratio='kent';
  try{
    const data=JSON.parse(localStorage.getItem(key));
    if(Object.hasOwn(ratios,data?.ratio))ratio=data.ratio;
    if(data&&Array.isArray(data.order)&&!data.order.includes("paintRail")){data.order=data.order.filter(id=>id==="sample"||id==="bench").concat("paintRail");data.width.paintRail=48}
    if(data&&Array.isArray(data.order)&&[2,3].includes(data.order.length)&&ids.every(id=>data.order.includes(id)&&Number.isInteger(data.width?.[id])&&data.width[id]>=35&&data.width[id]<=155)){
      order=data.order.filter(id=>ids.includes(id));width=data.width;
    }
  }catch{}
  function persist(){try{localStorage.setItem(key,JSON.stringify({order,width,ratio}))}catch{say('배치는 적용했지만 이 브라우저에 저장하지 못했습니다.')}}
  function applyRatio(){
    const [w,h]=ratios[ratio];$('sample').style.setProperty('--frame-ratio',w/h);
    $('frameRatio').value=ratio;
  }
  const host=document.createElement('div');host.className='workspace';
  main.before(host);host.append(main);
  const handles=[0,1].map(i=>{
    const h=document.createElement('div');h.className='divider';h.tabIndex=0;
    h.setAttribute('role','separator');h.setAttribute('aria-orientation','vertical');
    h.title='드래그하여 패널 너비 조절';host.append(h);
    let drag;
    function move(value){
      const a=order[i],b=order[i+1],sum=width[a]+width[b];
      width[a]=Math.max(35,sum-155,Math.min(155,sum-35,Math.round(value)));
      width[b]=sum-width[a];resize();position();
    }
    h.onpointerdown=e=>{
      if(e.button!==0||drag)return;
      const a=order[i],b=order[i+1];
      drag={id:e.pointerId,x:e.clientX,start:width[a],ratio:(width[a]+width[b])/($(a).offsetWidth+$(b).offsetWidth)};
      h.setPointerCapture(e.pointerId);h.classList.add('dragging');e.preventDefault();
    };
    window.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId)move(drag.start+(e.clientX-drag.x)*drag.ratio)});
    function finish(e){if(drag?.id===e.pointerId){drag=null;h.classList.remove('dragging');persist()}}
    h.onlostpointercapture=finish;window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',finish);
    h.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();move(width[order[i]]+(e.key==='ArrowLeft'?-2:2));persist()}};
    return h;
  });
  function position(){
    const box=host.getBoundingClientRect();
    handles.forEach((h,i)=>{
      const a=$(order[i]),b=$(order[i+1]),left=a.getBoundingClientRect(),right=b.getBoundingClientRect();
      h.hidden=!editing||Math.abs(left.top-right.top)>1||right.left<=left.left;
      if(h.hidden)return;
      h.style.left=(right.left-box.left)+'px';h.style.top=(left.top-box.top)+'px';h.style.height=Math.min(left.height,right.height)+'px';
      const sum=width[a.id]+width[b.id];
      h.setAttribute('aria-label',a.querySelector('h2').textContent+' / '+b.querySelector('h2').textContent+' 너비');
      h.setAttribute('aria-controls',a.id);h.setAttribute('aria-valuemin',Math.max(35,sum-155));h.setAttribute('aria-valuemax',Math.min(155,sum-35));h.setAttribute('aria-valuenow',width[a.id]);
    });
  }
  const observer=new ResizeObserver(position);ids.forEach(id=>observer.observe($(id)));
  function resize(){
    const tracks=order.map(id=>'minmax(0,'+width[id]+'fr)');
    main.style.setProperty('--columns',tracks.join(' '));main.style.setProperty('--pair',tracks.slice(0,2).join(' '));
  }
  function arrange(){
    order.forEach((id,i)=>{
      const panel=$(id),bar=panel.querySelector('.panel-controls');main.append(panel);
      nav.insertBefore(nav.querySelector('[href="#'+id+'"]'),nav.lastElementChild);
      panel.querySelector('.heading>span').textContent='0'+(i+1);
      const buttons=bar.querySelectorAll('button');buttons[0].disabled=i===0;buttons[1].disabled=i===order.length-1;
    });resize();position();
  }
  for(const id of ids){
    const panel=$(id),name=panel.querySelector('h2').textContent,bar=document.createElement('div');
    bar.className='panel-controls';bar.hidden=true;bar.setAttribute('role','group');bar.setAttribute('aria-label',name+' 배치');
    for(const [step,label] of [[-1,'앞으로'],[1,'뒤로']]){
      const b=document.createElement('button');b.textContent=label;b.setAttribute('aria-label',name+' '+label);
      b.onclick=()=>{const i=order.indexOf(id),j=i+step;if(j<0||j>=order.length)return;[order[i],order[j]]=[order[j],order[i]];arrange();persist();(b.disabled?bar.querySelector('button:not(:disabled)'):b).focus()};
      bar.append(b);
    }
    if(id==='sample'){
      const label=document.createElement('label'),select=document.createElement('select');
      label.textContent='작품사진 창 비율 ';select.id='frameRatio';
      for(const [i,text] of Object.entries({kent:'켄트지 가로 (545:394)',portrait:'켄트지 세로 (394:545)',square:'정사각형 (1:1)',wide:'와이드 (16:9)'}))select.add(new Option(text,i));
      select.onchange=()=>{ratio=select.value;applyRatio();persist()};label.append(select);bar.append(label);
    }
    panel.querySelector('.heading').after(bar);
  }
  $('layoutToggle').onclick=()=>{editing=!editing;$('creditName').hidden=!editing;$('layoutToggle').setAttribute('aria-pressed',String(editing));$('layoutToggle').textContent=editing?'설정 완료':'설정';
    $('layoutReset').hidden=!editing;document.querySelectorAll('.panel-controls').forEach(bar=>bar.hidden=!editing);position()};
  $('layoutReset').onclick=()=>{order=[...ids];width={...defaults};ratio='kent';applyRatio();arrange();persist()};
  applyRatio();arrange();
})();
