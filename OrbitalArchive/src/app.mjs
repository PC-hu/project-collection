import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

const el=id=>document.getElementById(id)
const stage=el('stage'), canvas=el('viewport'), poster=el('poster'), loading=el('loading')
const presetButtons=[...document.querySelectorAll('.preset')]
const viewInfo={
  exterior:{label:'全舰视图',en:'PERSPECTIVE',center:[-1,0,0],direction:[.84,.36,1],focus:'all'},
  ring:{label:'主环特写',en:'RING ARRAY',center:[-1.2,0,0],direction:[1.6,.33,.67],focus:'ring'},
  bridge:{label:'舰艏特写',en:'COMMAND POD',center:[7.35,.09,0],direction:[.62,.42,1.3],focus:'bridge'},
}
let renderer, controls, model, transition, wire=false, showLabels=true, dirty=true, raf=0
let chosen='exterior', ready=false, fallback=false, lastFrame=0
let width=1,height=1
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(29,1,.03,400)
const annotations=[
  {name:'ring',point:new THREE.Vector3(-1.01,3.48,.60),elem:document.querySelector('[data-feature=ring]')},
  {name:'bridge',point:new THREE.Vector3(7.42,-.53,.47),elem:document.querySelector('[data-feature=bridge]')},
]
const geometryBounds={all:[],ring:[],bridge:[]}
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches

function setPresetState(view) {
  chosen=view
  for(const b of presetButtons){
    const active=b.dataset.view===view
    b.classList.toggle('active',active)
    b.setAttribute('aria-pressed',String(active))
  }
  el('viewName').textContent=viewInfo[view].label
  el('viewEn').textContent=viewInfo[view].en
}
function updateLabels() {
  for(const a of annotations) {
    const p=a.point.clone().project(camera)
    const x=(p.x+1)*width/2, y=(1-p.y)*height/2
    const offset=width<=720 ? 28 : 55
    const lift=a.name==='ring' ? -28 : 28
    const inside=x+offset+82<width-22 && x>20 && y+lift>45 && y+lift<height-45
    a.elem.style.display=ready && showLabels && !wire && p.z<1 && p.z>-1 && inside && (chosen==='exterior'||chosen===a.name) ? 'block' : 'none'
    a.elem.style.left=(x+offset)+'px'
    a.elem.style.top=(y+lift-13)+'px'
  }
}
function queueRender() {
  dirty=true
  if(!raf && !document.hidden && ready && !fallback) raf=requestAnimationFrame(frame)
}
function frame(now) {
  raf=0
  const dt=Math.min((now-lastFrame)/1000,.06)
  lastFrame=now
  let moving=false
  if(transition) {
    const t=Math.min(1,(now-transition.start)/transition.duration), w=t*t*(3-2*t)
    camera.position.lerpVectors(transition.eye0,transition.eye1,w)
    controls.target.lerpVectors(transition.at0,transition.at1,w)
    if(t===1) transition=null
    moving=true
  }
  const changed=controls.update(dt)
  if(dirty||moving||changed||controls.autoRotate) {
    renderer.render(scene,camera)
    updateLabels()
    dirty=false
  }
  if((transition||changed||controls.autoRotate) && !raf && !document.hidden) raf=requestAnimationFrame(frame)
}
function recordBounds() {
  // Small samples around each real section's extrema keep the fit stable even at portrait aspect ratios.
  model.updateMatrixWorld(true)
  model.traverse(mesh=>{
    if(!mesh.isMesh)return
    const p=mesh.geometry.attributes.position
    const v=new THREE.Vector3()
    for(let i=0;i<p.count;i+=Math.max(1,Math.floor(p.count/100))){
      const pt=v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).clone()
      geometryBounds.all.push(pt)
      if(Math.abs(pt.x+1.2)<.55 && Math.hypot(pt.y,pt.z)>2) geometryBounds.ring.push(pt)
      if(pt.x>6.1) geometryBounds.bridge.push(pt)
    }
    mesh.castShadow=true;mesh.receiveShadow=true
    mesh.userData.solid=mesh.material
  })
}
function fitFor(view) {
  const def=viewInfo[view],target=new THREE.Vector3(...def.center)
  const portrait=width/height<.95
  const direction=new THREE.Vector3(...def.direction)
  if(portrait && view==='exterior') direction.set(1.32,1.25,.88)
  direction.normalize()
  const sample=geometryBounds[def.focus]
  const probe=camera.clone()
  probe.clearViewOffset()
  probe.aspect=width/height
  probe.updateProjectionMatrix()
  const project=distance=>{
    probe.position.copy(target).addScaledVector(direction,distance)
    probe.lookAt(target); probe.updateMatrixWorld()
    const v=new THREE.Vector3()
    let x0=1e4,x1=-1e4,y0=1e4,y1=-1e4
    for(const point of sample){
      v.copy(point).project(probe)
      x0=Math.min(x0,v.x); x1=Math.max(x1,v.x); y0=Math.min(y0,v.y); y1=Math.max(y1,v.y)
    }
    return {w:x1-x0,h:y1-y0,cx:(x1+x0)/2,cy:(y1+y0)/2}
  }
  const maxW=portrait?1.73:1.64, maxH=portrait?1.18:(view==='exterior'?1.43:1.38)
  let lo=view==='bridge'?2.6:9.8,hi=175
  for(let i=0;i<17;i++){
    const mid=(lo+hi)/2,range=project(mid)
    if(range.w>maxW||range.h>maxH)lo=mid
    else hi=mid
  }
  const r=project(hi)
  const halfHeight=hi*Math.tan(THREE.MathUtils.degToRad(probe.fov*.5))
  const side=new THREE.Vector3().setFromMatrixColumn(probe.matrixWorld,0)
  const up=new THREE.Vector3().setFromMatrixColumn(probe.matrixWorld,1)
  const horizontalCenter=portrait?-.045:-.01, verticalCenter=portrait?-.08:-.065
  target.addScaledVector(side,(r.cx-horizontalCenter)*halfHeight*probe.aspect)
  target.addScaledVector(up,(r.cy-verticalCenter)*halfHeight)
  return {eye:target.clone().addScaledVector(direction,hi),target}
}
function cancelInertia(){
  const smoothing=controls.enableDamping, auto=controls.autoRotate
  controls.autoRotate=false
  controls.enableDamping=false
  controls.update()
  controls.enableDamping=smoothing
  controls.autoRotate=auto
}
function selectView(view,animate=true) {
  setPresetState(view)
  if(fallback){
    poster.src=view==='exterior'?'assets/poster.webp':'assets/mini-'+view+'.webp'
    return
  }
  if(!ready)return
  cancelInertia()
  const goal=fitFor(view)
  if(!animate||reduced){
    transition=null
    camera.position.copy(goal.eye);controls.target.copy(goal.target)
    controls.update()
  } else transition={eye0:camera.position.clone(),eye1:goal.eye,at0:controls.target.clone(),at1:goal.target,start:performance.now(),duration:600}
  queueRender()
}
function zoom(factor){
  if(!ready||fallback)return
  transition=null
  const offset=camera.position.clone().sub(controls.target)
  const distance=THREE.MathUtils.clamp(offset.length()*factor,controls.minDistance,controls.maxDistance)
  camera.position.copy(controls.target).add(offset.setLength(distance))
  queueRender()
}
function setWire(value){
  if(!ready||fallback)return
  wire=value
  el('wireMode').setAttribute('aria-pressed',String(wire));el('solidMode').setAttribute('aria-pressed',String(!wire))
  model.traverse(mesh=>{if(mesh.isMesh)mesh.material=wire?wireMaterial:mesh.userData.solid})
  queueRender()
}
const wireMaterial=new THREE.MeshBasicMaterial({color:0x88c6de,wireframe:true})
function resize(){
  const w=stage.clientWidth,h=stage.clientHeight
  if(w===width&&h===height)return
  width=w;height=h;camera.aspect=w/h;camera.updateProjectionMatrix()
  renderer?.setSize(w,h,false)
  if(ready && !fallback)selectView(chosen,false)
}
const dialog=el('details')
el('detailsOpen').onclick=()=>dialog.showModal()
el('detailsClose').onclick=()=>dialog.close()
dialog.addEventListener('click', e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}})
for(const b of presetButtons)b.onclick=()=>selectView(b.dataset.view)
el('solidMode').onclick=()=>setWire(false)
el('wireMode').onclick=()=>setWire(true)
el('zoomIn').onclick=()=>zoom(.8);el('zoomOut').onclick=()=>zoom(1.25)
el('fit').onclick=()=>selectView('exterior')
el('tagToggle').onclick=()=>{showLabels=!showLabels;el('tagToggle').setAttribute('aria-pressed',String(showLabels));updateLabels();queueRender()}
el('spin').onclick=()=>{
  if(!ready||fallback)return
  controls.autoRotate=!controls.autoRotate
  el('spin').setAttribute('aria-checked',String(controls.autoRotate))
  queueRender()
}
if(!document.fullscreenEnabled)el('full').hidden=true
el('full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{el('full').title='此浏览器未允许全屏'}
}
document.addEventListener('fullscreenchange',()=>{el('full').setAttribute('aria-label',document.fullscreenElement?'退出全屏':'全屏');el('full').title=el('full').getAttribute('aria-label')})
canvas.addEventListener('keydown',e=>{
  if(!ready||fallback)return
  if(e.key==='+'||e.key==='=')zoom(.85)
  else if(e.key==='-')zoom(1.18)
  else if(['ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.key)) {
    transition=null
    const orb=new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
    if(e.key==='ArrowUp')orb.phi-=.1
    if(e.key==='ArrowDown')orb.phi+=.1
    if(e.key==='ArrowLeft')orb.theta-=.1
    if(e.key==='ArrowRight')orb.theta+=.1
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(orb.makeSafe()));queueRender()
  }else return
  e.preventDefault()
})
new ResizeObserver(resize).observe(stage)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)queueRender()})
async function loadModel(){
  let bytes
  if('DecompressionStream' in window){
    try {
      const response=await fetch('assets/orbital-r07.glb.gz')
      if(!response.ok)throw new Error('Compressed model unavailable')
      const blob=await response.blob()
      const signature=new Uint8Array(await blob.slice(0,2).arrayBuffer())
      bytes=signature[0]===31 && signature[1]===139 ? await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : await blob.arrayBuffer()
    }catch{bytes=null}
  }
  if(!bytes){
    const res=await fetch('assets/orbital-r07.glb');if(!res.ok)throw new Error('Model unavailable')
    bytes=await res.arrayBuffer()
  }
  return (await new GLTFLoader().parseAsync(bytes,'')).scene
}
fetch('assets/model.json').then(r=>r.json()).then(stats=>{
  el('statTriangles').textContent=stats.triangles.toLocaleString('en-US')
  el('statSections').textContent=stats.sections
  el('statSize').textContent=(stats.bytes/1048576).toFixed(1)+' MiB'
}).catch(()=>{})
async function start(){
  renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.8))
  renderer.setClearColor(0x000000,0)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=THREE.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate=false
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12
  renderer.outputColorSpace=THREE.SRGBColorSpace
  const room=new RoomEnvironment(),pmrem=new THREE.PMREMGenerator(renderer)
  scene.environment=pmrem.fromScene(room,.035,.1,100,{size:64}).texture
  scene.environmentIntensity=.56
  room.dispose();pmrem.dispose()
  scene.add(new THREE.HemisphereLight(0xdceafc,0x475878,1.08))
  for(const [color,intensity,at] of [[0xffecda,3.3,[5,13,7]],[0x96c9ff,3.1,[-5,5,-9]],[0x779bcc,1.05,[-3,-4,6]]]){
    const light=new THREE.DirectionalLight(color,intensity)
    if(at[0]===5) {
      light.castShadow=true
      light.shadow.mapSize.set(2048,2048)
      Object.assign(light.shadow.camera,{left:-12,right:12,top:8,bottom:-8,near:.1,far:40})
      light.shadow.camera.updateProjectionMatrix()
      light.shadow.normalBias=.015;light.shadow.bias=-.00015
    }
    light.position.set(...at);scene.add(light)
  }
  camera.up.set(-.045,1,0).normalize()
  camera.position.set(17,8,24)
  controls=new OrbitControls(camera,canvas)
  controls.enableDamping=true;controls.dampingFactor=.12
  controls.minDistance=1.1;controls.maxDistance=125;controls.rotateSpeed=.75;controls.zoomSpeed=.85
  controls.autoRotateSpeed=.65
  controls.addEventListener('start',()=>{transition=null})
  controls.addEventListener('change',queueRender)
  resize()
  renderer.setSize(width,height,false)
  model=await loadModel()
  scene.add(model);recordBounds()
  renderer.shadowMap.needsUpdate=true
  ready=true;selectView(chosen,false)
  renderer.render(scene,camera)
  poster.hidden=true;loading.hidden=true;stage.dataset.state='ready'
}
function showFallback(){
  fallback=true;ready=false
  canvas.hidden=true;el('labels').hidden=true;poster.hidden=false;stage.dataset.state='poster'
  for(const id of ['wireMode','solidMode','tagToggle','spin','zoomIn','zoomOut'])el(id).disabled=true
  loading.replaceChildren(document.createTextNode('当前显示模型渲染图，可切换视角或下载 GLB'))
  document.querySelector('.gestures').hidden=true
  selectView(chosen,false)
}
start().catch(err=>{console.error('Viewer initialization failed',err);showFallback()})
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();showFallback()})
canvas.addEventListener('webglcontextrestored',()=>location.reload())
