import {motionModels} from './motion.js';
import {exportModel} from './export.js';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {makeChip, layers} from './chip.js';
const el=id=>document.getElementById(id);
const canvas=el('viewer'), gap=el('gap'), labels=el('labels'), guides=el('guides');
const mobile=matchMedia('(max-width:850px),(max-aspect-ratio:6/5)');
const low=matchMedia('(max-height:580px) and (orientation:landscape)');
const descriptions=[
  '硅基底上的栅极与源漏接触点组成重复单元，通过密集触点连接上方线路。',
  '短距离走线把相邻器件连接成电路，再经垂直通孔接入更高的布线层。',
  '两组相互垂直的金属线跨越多个分区，承担较长距离的信号和供电连接。',
  '成组的金属焊盘与粗导线分布在顶层，将下方互连引向芯片外部。'
];

function fileMenu(){
  const tab=el('save'),files=el('files');
  function close(){files.hidden=true;tab.setAttribute('aria-expanded','false')}
  tab.onclick=()=>{files.hidden=!files.hidden;tab.setAttribute('aria-expanded',String(!files.hidden))};
  window.addEventListener('click',e=>{if(!tab.contains(e.target))close()});
  window.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
  if(!['http:','https:'].includes(location.protocol)){
    el('offline').hidden=true;
    const archive='/*ARCHIVE*/';
    if(archive.startsWith('UEs')) el('source').href=URL.createObjectURL(new Blob([Uint8Array.from(atob(archive),s=>s.charCodeAt(0))],{type:'application/zip'}));
    else el('source').hidden=true;
  }
  const full=el('full');
  if(!document.fullscreenEnabled)full.hidden=true;
  full.onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{full.hidden=true;}
  };
  document.onfullscreenchange=()=>{
    const active=!!document.fullscreenElement;
    full.title=active?'退出全屏':'全屏';
    full.setAttribute('aria-label',full.title);
    el('fullPath').setAttribute('d',active?'M4 8h4V4m12 4h-4V4M4 16h4v4m12-4h-4v4':'M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4');
  };
}
fileMenu();

function settings(focus=-1){
  const w=innerWidth,h=innerHeight;
  const flat=low.matches,narrow=mobile.matches&&!flat;
  const width=narrow?w*.94:flat?w*.62:focus>=0?w*.673:Math.min(w*.731,w-320);
  const height=narrow?(h-236)*.95:flat?h*.7:h-Math.max(134,h*.19);
  const tall=focus<0?13.0+Math.max(0,gap.value-75)*.046:13.15;
  const span=Math.max(tall*h/Math.max(height,150),17.52*h/width);
  const cx=focus>=0&&!narrow?.406:flat?.45:narrow?.491:.456;
  const cy=narrow?.5-50/h:flat?.45:.448;
  return {w,h,span,cx,cy};
}

function placePoster(){
  const poster=el('poster');
  if(!poster.dataset.src.startsWith('data:')){poster.hidden=true;return}
  if(!poster.src)poster.src=poster.dataset.src;
  const {w,h,span,cx,cy}=settings();
  const size=h/span;
  Object.assign(poster.style,{left:(cx*w-9.0*size)+'px',top:(cy*h-(6.5+.90*(16/span-1))*size)+'px',width:18*size+'px',height:13*size+'px'});
}
placePoster();

function viewer(){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.73;
  const gl=renderer.getContext();
  const dbg=gl.getExtension('WEBGL_debug_renderer_info');
  const soft=dbg&&/llvmpipe|swiftshader|software/i.test(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL));
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(24,1,.16,165);
  const model=makeChip(scene);
  const swap=soft?motionModels([...model.sheets,...model.posts]):()=>{};
  function sortScene(){
    const face=camera.position.y>0?-1:1;
    model.sheets.forEach((s,k)=>s.renderOrder=face*(k*2));
    model.posts.forEach((s,k)=>s.renderOrder=face*(k*2+1));
  }
  const controls=new OrbitControls(camera,canvas);
  controls.minDistance=4.6;
  controls.enableDamping=false;controls.rotateSpeed=.75;
  controls.zoomSpeed=.86;
  controls.zoomToCursor=true;
  controls.autoRotateSpeed=.72;
  controls.minPolarAngle=.007;
  controls.maxPolarAngle=Math.PI-.007;
  const unit=new T.Vector3(26.8,14.3,21.6).normalize();
  const isoDir=new T.Vector3(17,29,21).normalize();
  const pivot=new T.Vector3();
  let focus=-1,tags=true,spinning=false,frame=0,rest=0,first=true,drag=false;
  let layout,home,ratio,motionRatio,busy=false,last=0;
  const mainIcon=el('spinIcon').innerHTML;

  const marks=[];
  for(let k=3;k>=0;k--){
    const button=document.createElement('button');
    button.className='tag';
    button.setAttribute('aria-label','单独查看'+layers[k].name);
    button.title='单独查看'+layers[k].name;
    button.innerHTML='<span class="id">'+layers[k].id+'</span><span>'+layers[k].name+'</span>';
    button.onclick=()=>inspect(k);
    labels.append(button);
    const node=document.createElementNS('http://www.w3.org/2000/svg','g');
    node.innerHTML='<path/><circle class="outer" r="6"/><circle r="2.6"/>';
    guides.append(node);
    button.onpointerenter=()=>node.classList.add('hot');
    button.onpointerleave=()=>node.classList.remove('hot');
    marks[k]={button,node};
  }
  const axes=[...el('axes').querySelectorAll('button')];
  const dir=[new T.Vector3(1,0,0),new T.Vector3(0,1,.008).normalize(),new T.Vector3(0,0,1)];
  const colors=['#ed9c7d','#a0ceb5','#8dbffc'];
  for(const [i,button] of axes.entries()){
    button.style.color=colors[i];
    button.onclick=()=>{
      spin(false);
      controls.target.set(0,0,0);
      camera.position.copy(dir[i]).multiplyScalar(home*(i===1?1.1:1));
      const {w,h,cx,cy}=layout;
      camera.setViewOffset(w,h,(.5-cx)*w,(.5-cy)*h,w,h);
      controls.update();schedule();
    };
  }
  function gizmo(){
    if(mobile.matches||low.matches)return;
    const inv=camera.quaternion.clone().invert();
    let markup='';
    dir.forEach((d,i)=>{
      const v=d.clone().applyQuaternion(inv);
      const x=v.x,y=-v.y,t=axes[i].style;
      t.left=(47+x*41)+'px';t.top=(47+y*41)+'px';
      markup+='<path d="M47 47 l'+x*28+' '+y*28+'" stroke="'+colors[i]+'" stroke-width="1.35"/><circle cx="'+(47+x*28)+'" cy="'+(47+y*28)+'" r="2.25" stroke="none" fill="'+colors[i]+'"/>';
    });
    el('arrows').innerHTML=markup+'<circle cx="47" cy="47" r="3" fill="#becede" stroke="none"/>';
  }
  function callouts(){
    if(!tags||focus>=0||mobile.matches||low.matches)return;
    const {w,h}=layout;
    const end=w-Math.max(w*.044,w>1799?71:48)-(w>1799?160:w<=1060?116:138);
    const project=(x,y,z)=>{
      const v=new T.Vector3(x,y,z).project(camera);
      return [(v.x*.5+.5)*w,(.5-.5*v.y)*h,v.z];
    };
    for(let k=0;k<4;k++){
      const {button,node}=marks[k];
      const y=model.sheets[k].position.y-.024;
      const ty=h*(.44+(.5-k/3)*.423);
      button.style.left=(end+7)+'px';
      button.style.top=ty+'px';
      // Follow the visible right perimeter and keep anchors away from corners.
      let best=-1e6,pt;
      const candidates=[[-5.84,-5.84],[-5.84,5.84],[5.84,5.84],[5.84,-5.84]];
      for(let i=0;i<4;i++){
        const p=candidates[i],q=candidates[(i+1)%4];
        if((p[0]+q[0])*camera.position.x+(p[1]+q[1])*camera.position.z<0)continue;
        for(const a of [.135,.865]){
          const here=project(p[0]*a+q[0]*(1-a),y,p[1]*a+q[1]*(1-a));
          const score=here[0]-.28*Math.abs(here[1]-ty);
          if(score>best){best=score;pt=here}
        }
      }
      const [x,py,z]=pt;
      const hide=Math.abs(camera.position.y-controls.target.y)>.91*camera.position.distanceTo(controls.target)||x>end-30||py>h-50||py<20||x<0||z>1||z<0;
      node.style.opacity=hide?'0':'1';
      button.style.background=hide?'#0c121beb':'';
      if(hide)continue;
      const bend=Math.min(end-24,x+Math.max(23,Math.abs(ty-py)*1.2));
      node.children[0].setAttribute('d','M'+x+' '+py+' L'+bend+' '+ty+' H'+end);
      for(const c of [node.children[1],node.children[2]]){c.setAttribute('cx',x);c.setAttribute('cy',py)}
    }
  }
  function spin(value){
    spinning=value;
    controls.autoRotate=spinning;
    el('spin').setAttribute('aria-pressed',String(value));
    el('spin').title=value?'暂停旋转':'自动旋转';
    el('spin').querySelector('span').textContent=el('spin').title;
    el('spinIcon').innerHTML=value?'<path d="M8 5v14m8-14v14" stroke-width="3"/>':mainIcon;
    schedule();
  }
  function controlsUI(){
    const single=focus>=0;
    labels.hidden=!tags||single;
    guides.style.display=labels.hidden?'none':'';
    el('toggle').hidden=single;
    el('toggle').setAttribute('aria-pressed',String(tags));
    el('inspect').hidden=el('info').hidden=!single;
    el('adjust').hidden=single;
    el('glb').firstChild.textContent=single?'当前单层':'三维模型';
    if(single){
      el('single').textContent=el('levelId').textContent=layers[focus].id;
      el('levelName').textContent=layers[focus].name;
      el('description').textContent=descriptions[focus];
    }
    gap.style.setProperty('--pct',gap.value+'%');
    el('gapValue').textContent=gap.value+'%';
    model.setStack(Number(gap.value),focus);
    schedule();
  }
  function inspect(k){
    spin(false);
    focus=k;
    controlsUI();
    resize(true);
  }
  function reset(){
    gap.value=75;
    tags=true;
    inspect(-1);
  }
  function resize(recenter=false){
    const old=home;
    layout=settings(focus);
    const {w,h,span,cx,cy}=layout;
    home=span/(2*Math.tan(camera.fov*Math.PI/360));
    controls.maxDistance=Math.min(141,home*2);
    if(recenter||!old){
      controls.target.set(0,0,0);
      camera.position.copy(focus>=0?isoDir:unit).multiplyScalar(home);
    }else{
      camera.position.sub(controls.target).multiplyScalar(home/old).add(controls.target);
    }
    controls.update();
    camera.aspect=w/h;
    // Correct the vertical shift of the projected bounding box in perspective.
    const dy=((focus<0?.90:1.03)/span)*(16/span);
    camera.setViewOffset(w,h,(.5-cx)*w,(.5-cy+dy)*h,w,h);
    camera.updateProjectionMatrix();
    ratio=Math.min(Math.max(devicePixelRatio,1.5),2.35,Math.sqrt(3450000/(w*h)));
    motionRatio=Math.min(ratio,Math.sqrt((soft?510000:1960000)/(w*h)));
    renderer.setDrawingBufferSize(w,h,ratio);
    el('shadow').style.left=cx*100+'%';
    el('shadow').style.top=(cy+(focus>=0?5.2:5.1)/span)*100+'%';
    el('shadow').style.width=(17*h/span)+'px';
    schedule();
  }
  function schedule(){
    if(!frame&&!busy)frame=requestAnimationFrame(draw);
  }

  function draw(now){
    frame=0;busy=true;
    const dt=Math.min((now-last)/1000,.18);
    last=now;
    if(spinning)controls.update(dt);
    const moving=drag||spinning||!!rest;
    const r=moving?motionRatio:ratio;
    swap(moving);sortScene();
    if(Math.abs(renderer.getPixelRatio()-r)>.001)renderer.setDrawingBufferSize(layout.w,layout.h,r);
    camera.updateMatrixWorld();gizmo();callouts();
    renderer.render(scene,camera);
    if(first){
      first=false;
      requestAnimationFrame(()=>{el('poster').hidden=true});
    }
    busy=false;
    if(spinning){if(soft)setTimeout(schedule,55);else schedule();}
  }
  function settle(){
    clearTimeout(rest);
    rest=setTimeout(()=>{rest=0;schedule()},soft?310:140);
  }

  controls.addEventListener('change',schedule);
  controls.addEventListener('start',()=>{drag=true;if(spinning)spin(false);clearTimeout(rest);rest=0});
  controls.addEventListener('end',()=>{drag=false;settle()});
  gap.oninput=()=>{
    controlsUI();
    if(layout.span!==settings().span)resize();
    settle();
  };
  el('toggle').onclick=()=>{tags=!tags;controlsUI()};
  el('spin').onclick=()=>spin(!spinning);
  el('reset').onclick=reset;
  el('return').onclick=()=>inspect(-1);
  el('prev').onclick=()=>inspect((focus+1)%4);
  el('next').onclick=()=>inspect((focus+3)%4);
  addEventListener('resize',()=>{placePoster();resize()});
  addEventListener('keydown',e=>{
    if(e.key==='Escape'&&focus>=0)inspect(-1);
    if(e.key==='Home'&&e.target!==gap)reset();
    if(e.target===canvas&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
      e.preventDefault();
      spin(false);
      const s=new T.Spherical().setFromVector3(pivot.copy(camera.position).sub(controls.target));
      s.theta+=(e.key==='ArrowLeft'?1:e.key==='ArrowRight'?-1:0)*.15;
      s.phi=T.MathUtils.clamp(s.phi+(e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0)*.12,.01,Math.PI-.01);
      camera.position.setFromSpherical(s).add(controls.target);
      controls.update();settle();
    }
  });
  el('glb').onclick=async()=>{
    const tip=el('status');
    tip.textContent='正在生成 GLB…';tip.hidden=false;
    el('glb').disabled=true;
    try{
      await new Promise(resolve=>setTimeout(resolve,75));
      const bytes=await exportModel(model);
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'}));
      a.download=focus<0?'chip.glb':layers[focus].id+'.glb';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      tip.hidden=true;
    }catch(e){
      console.error(e);
      tip.textContent='导出失败，可尝试单独导出一层。';
      setTimeout(()=>tip.hidden=true,4000);
    }finally{el('glb').disabled=false;}
  };
  el('photo').onclick=()=>{
    swap(false);
    const value=renderer.getPixelRatio();
    renderer.setDrawingBufferSize(layout.w,layout.h,ratio);
    renderer.render(scene,camera);
    canvas.toBlob(blob=>{
      if(!blob)return;
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);a.download='chip-view.png';a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),10000);
    },'image/png');
    if(value!==ratio)schedule();
  };
  controlsUI();
  resize(true);

}

try{
  viewer();
}catch(e){
  console.error(e);
  el('fallback').hidden=false;
  document.querySelector('footer').hidden=el('glb').hidden=el('photo').hidden=el('toggle').hidden=canvas.hidden=true;
  addEventListener('resize',placePoster);
}
