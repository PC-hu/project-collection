import { optics } from './optics.mjs'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { makeHull, hullBounds } from './hull.mjs'
import { makeIsland } from './island.mjs'
import { finishShip } from './metal.mjs'
import { makeOrbit } from './orbit.mjs'
import { createFleet } from './fleet.mjs'
import { createFlight } from './flight.mjs'
import { QUALITY, renderQuality } from './quality.mjs'

const $ = selector => document.querySelector(selector)
const canvas = $('canvas')
const buttons = [...document.querySelectorAll('[data-view]')]
const V = (x,y,z) => new THREE.Vector3(x,y,z)
const aspect = 1028 / 576
const views = {
  wide:   {target:V(8.14097,-1.144195,-2.138889), eye:V(39.14237,10.51678,18.45078)},
  top:    {target:V(7.6,.7,1.2), eye:V(7.6,54.5,5.2)},
  bridge: {target:V(0,3.38,0), eye:V(13.6,8.73,8.9)},
  bow:    {target:V(23.55,.22,0), eye:V(32.3,3.1,8.3)}
}

async function main() {
  const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'})
  const orbit=makeOrbit()
  const present=optics(renderer)
  const scene=new THREE.Scene()
  const camera=new THREE.PerspectiveCamera(30.67639228,aspect,.072,900)
  camera.position.copy(views.wide.eye)
  camera.lookAt(views.wide.target)
  camera.updateMatrixWorld()
  const fleet=createFleet(camera)
  const {group,halo,restore}=finishShip(renderer,{hull:makeHull(),island:makeIsland()})
  scene.add(group,halo,fleet,await orbit)

  // A separate navigation camera preserves the user's zoom while orbiting
  // past the tall structures. Only the render camera has to move out of the hull.
  const navigator=camera.clone()
  const controls=new OrbitControls(navigator,canvas)
  controls.target.copy(views.wide.target)
  controls.cursor.set(7,0,0)
  controls.maxTargetRadius=26
  controls.minDistance=2.3
  controls.maxDistance=68
  controls.rotateSpeed=.48
  controls.panSpeed=.81
  controls.zoomSpeed=.88
  controls.autoRotateSpeed=.55
  controls.update()
  const bounds=hullBounds().map(([a,b])=>new THREE.Box3(V(...a),V(...b)))
  const ray=new THREE.Ray(), hit=V()
  const flight=createFlight(), keys=new Set(), pointers=new Map()
  const flightPanel=$('#flightPanel'), flightMode=$('#flightMode')
  const qualitySelect=$('#renderQuality')
  let quality='high'
  try {
    const saved=localStorage.getItem('orbital-fleet-quality')
    if(Object.hasOwn(QUALITY,saved)) quality=saved
  } catch {}
  qualitySelect.value=quality
  let flying=false, bowView=false, lastFlight=0, lastHUD=0
  const cameraOffset=V(), cameraTarget=V(), cameraUp=V()
  const actionForKey={w:'forward',s:'reverse',a:'left',d:'right',
    arrowleft:'left',arrowright:'right',arrowup:'up',arrowdown:'down',
    q:'rollLeft',e:'rollRight',' ':'brake',shift:'boost'}
  const activeActions=()=>new Set([...keys,...pointers.values()])
  function flightCamera(){
    group.position.copy(flight.position);group.quaternion.copy(flight.orientation)
    halo.position.copy(flight.position);halo.quaternion.copy(flight.orientation)
    cameraOffset.set(...(bowView?[29,4.5,0]:[-55,19,26]))
    cameraTarget.set(...(bowView?[85,4.5,0]:[10,1,0]))
    camera.position.copy(cameraOffset.applyQuaternion(flight.orientation).add(flight.position))
    camera.up.copy(cameraUp.set(0,1,0).applyQuaternion(flight.orientation))
    camera.lookAt(cameraTarget.applyQuaternion(flight.orientation).add(flight.position))
  }
  function updateFlightHUD(){
    const values={flightSpeed:flight.speed.toFixed(1),flightThrottle:Math.round(flight.throttle*100)+'%',
      flightDistance:flight.travelled.toFixed(0),flightCamera:bowView?'舰艏视角':'追尾视角'}
    for(const [id,value] of Object.entries(values)){
      const el=document.getElementById(id)
      if(el.textContent!==value) el.textContent=value
    }
    const pressed=String(bowView), cameraButton=$('#flightCamera')
    if(cameraButton.getAttribute('aria-pressed')!==pressed) cameraButton.setAttribute('aria-pressed',pressed)
  }
  // Physics is independent of GPU presentation, including a press/release
  // that happens while a slow frame is still in flight.
  function advanceFlight(now=performance.now()){
    if(!flying) return
    let delta=Math.min(.75,Math.max(0,(now-lastFlight)/1000))
    lastFlight=now
    const actions=activeActions()
    if(document.hidden) return
    while(delta>1e-6){
      const step=Math.min(delta,.05)
      flight.step(step,actions);delta-=step
    }
    if(now-lastHUD>=90){
      updateFlightHUD();lastHUD=now
    }
  }
  function clearInput(){keys.clear();pointers.clear();for(const b of flightPanel.querySelectorAll('[data-action]')) b.classList.remove('held')}
  function setFlight(on){
    if(flying===on) return
    clearInput()
    flying=on
    spin(false);transition=null;dragging=false
    controls.enabled=!on
    document.body.dataset.mode=on?'flight':'observe'
    flightPanel.hidden=!on
    flightMode.setAttribute('aria-pressed',String(on))
    flightMode.textContent=on?'返回观景':'启动驾驶'
    canvas.setAttribute('aria-label',on?'天穹旗舰驾驶模式，W/S 油门，方向键转向，空格刹车':'天穹舰队三维场景。拖动旋转，滚轮缩放')
    if(on){
      flight.reset();bowView=false;camera.up.set(0,1,0)
      last=lastFlight=performance.now()
      updateFlightHUD()
    }else{
      // Returning to observation restores the original fleet formation.
      flight.reset()
      group.position.set(0,0,0);group.quaternion.identity()
      halo.position.set(0,0,0);halo.quaternion.identity()
      camera.up.set(0,1,0)
      navigator.position.copy(views.wide.eye);controls.target.copy(views.wide.target)
      controls.update();select('wide')
    }
    resize();canvas.focus();schedule()
  }
  function resetFlight(){
    clearInput();flight.reset();lastFlight=performance.now();updateFlightHUD();schedule()
  }
  function switchCamera(){
    bowView=!bowView;updateFlightHUD();schedule()
  }
  function draw(){
    const {multisample}=renderQuality(quality,devicePixelRatio,innerWidth,innerHeight)
    if(flying){
      flightCamera()
      present(scene,camera,halo,multisample)
      return
    }
    camera.position.copy(navigator.position)
    camera.quaternion.copy(navigator.quaternion)
    navigator.getWorldDirection(ray.direction)
    ray.origin.copy(controls.target).addScaledVector(ray.direction,-80)
    let distance=controls.getDistance()
    for(const box of bounds){
      if(ray.intersectBox(box,hit)){
        const depth=80-hit.distanceTo(ray.origin)
        if(depth>0) distance=Math.max(distance,depth+1.12)
      }
    }
    camera.position.copy(controls.target).addScaledVector(ray.direction,-distance)
    present(scene,camera,halo,multisample)
  }

  let transition=null, frame=0, last=0, dragging=false
  // Keep at most one uncompleted interactive frame on the GPU. Polling
  // never blocks pointer events, including the command to stop orbiting.
  const gl=renderer.getContext()
  let fence=null, submitted=0
  function busy(){
    if(!fence) return false
    const status=gl.clientWaitSync(fence,0,0)
    const age=performance.now()-submitted
    if(status===gl.TIMEOUT_EXPIRED && age<3000) return true
    gl.deleteSync(fence)
    fence=null
    return false
  }
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
  function schedule(){
    if(!frame) frame=requestAnimationFrame(tick)
  }
  function tick(time){
    if(flying) advanceFlight(time)
    if(busy()){
      frame=requestAnimationFrame(tick)
      return
    }
    const actions=activeActions()
    if(!flying && transition){
      const {start,from,to,target,origin}=transition
      const t=THREE.MathUtils.clamp((time-start)/900,0,1)
      const s=t*t*(3-2*t)
      const spread=Math.sin(s*Math.PI)*Math.min(11,Math.abs(to.theta-from.theta)*6)
      const blend=key=>THREE.MathUtils.lerp(from[key],to[key],s)
      controls.target.lerpVectors(origin,target,s)
      navigator.position.setFromSphericalCoords(blend('radius')+spread,blend('phi'),blend('theta')).add(controls.target)
      controls.update()
      if(t>=1) transition=null
    } else if(!flying && controls.autoRotate) {
      controls.update(Math.min((time-last)/1000,.16))
    }
    last=time
    const moving=flying ? flight.moving || actions.size>0 : !!transition || controls.autoRotate || dragging
    submitted=performance.now()
    draw()
    if(moving) fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
    frame=0
    if(flying ? moving : transition || controls.autoRotate) schedule()
  }
  const select=name=>buttons.forEach(btn=>btn.setAttribute('aria-pressed',String(name===btn.dataset.view)))
  function spin(value){
    controls.autoRotate=value
    $('#orbit').setAttribute('aria-pressed',String(value))
    $('#orbit').dataset.hint=value ? '停止环绕  空格' : '自动环绕  空格'
    if(value){
      last=performance.now()
      select(null)
      schedule()
    }
  }
  const spherical=(eye,target)=>new THREE.Spherical().setFromVector3(eye.clone().sub(target))
  function move({target,eye},name) {
    spin(false)
    select(name)
    const from=spherical(camera.position,controls.target), to=spherical(eye,target)
    to.theta+=Math.round((from.theta-to.theta)/(2*Math.PI))*2*Math.PI
    transition={target,origin:controls.target.clone(),from,to,start:performance.now()-(reducedMotion.matches?1000:0)}
    schedule()
  }
  const go=name=>{if(flying) setFlight(false);move(views[name],name)}
  controls.addEventListener('change',schedule)
  controls.addEventListener('end',()=>{
    dragging=false
    if(fence) schedule()
  })
  controls.addEventListener('start',()=>{
    dragging=true
    transition=null
    spin(false)
    select(null)
  })
  canvas.addEventListener('dblclick',event=>{
    if(flying) return
    const pointer=new THREE.Vector2(2*event.clientX/innerWidth-1,1-2*event.clientY/innerHeight)
    const pick=new THREE.Raycaster()
    pick.setFromCamera(pointer,camera)
    const point=pick.intersectObject(group)[0]?.point
    if(!point) return
    const direction=camera.position.clone().sub(point)
    const size=THREE.MathUtils.clamp(direction.length()*.37,3,11)
    move({target:point,eye:direction.setLength(size).add(point)},null)
  })
  function resize(){
    const {pixelRatio}=renderQuality(quality,devicePixelRatio,innerWidth,innerHeight)
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(innerWidth,innerHeight,false)
    for(const c of [camera,navigator]){
      c.aspect=innerWidth/innerHeight
      c.fov=c===camera&&flying ? (c.aspect<1?68:49) : THREE.MathUtils.radToDeg(2*Math.atan(Math.max(aspect/c.aspect,1)*288/1050))
      c.updateProjectionMatrix()
    }
    schedule()
  }
  qualitySelect.addEventListener('change',()=>{
    if(!Object.hasOwn(QUALITY,qualitySelect.value)) return
    quality=qualitySelect.value
    try {localStorage.setItem('orbital-fleet-quality',quality)} catch {}
    resize()
    canvas.focus()
  })
  window.addEventListener('resize',resize)
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    fence=null
    $('#status').textContent='正在恢复三维场景'
    $('#status').hidden=false
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    restore()
    resize()
    $('#status').hidden=true
  })
  buttons.forEach(btn=>btn.onclick=()=>go(btn.dataset.view))
  $('#reset').onclick=()=>go('wide')
  $('#orbit').onclick=()=>spin(!controls.autoRotate)
  flightMode.onclick=()=>setFlight(!flying)
  $('#flightCamera').onclick=switchCamera
  $('#flightReset').onclick=resetFlight
  function beginInput(){
    if(!frame) last=performance.now()
    schedule()
  }
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||$('dialog').open||e.target===qualitySelect) return
    const key=e.key.toLowerCase()
    if(key==='g'&&!e.repeat){e.preventDefault();setFlight(!flying);return}
    if(!flying) return
    if(key==='c'&&!e.repeat){e.preventDefault();switchCamera();return}
    if((key==='r'||key==='home')&&!e.repeat){e.preventDefault();resetFlight();return}
    const action=actionForKey[key]
    if(!action) return
    e.preventDefault()
    if(!keys.has(action)) advanceFlight()
    keys.add(action);beginInput()
  })
  window.addEventListener('keyup',e=>{
    const action=actionForKey[e.key.toLowerCase()]
    if(action){if(keys.has(action)) advanceFlight();keys.delete(action);if(flying) schedule()}
  })
  window.addEventListener('blur',()=>{advanceFlight();clearInput()})
  document.addEventListener('visibilitychange',()=>{lastFlight=performance.now();if(document.hidden) clearInput()})
  $('dialog').addEventListener('close',clearInput)
  flightPanel.querySelectorAll('[data-action]').forEach(button=>{
    button.addEventListener('pointerdown',event=>{
      if(!flying) return
      event.preventDefault()
      button.setPointerCapture(event.pointerId)
      advanceFlight()
      pointers.set(event.pointerId,button.dataset.action)
      button.classList.add('held');beginInput()
    })
    for(const type of ['pointerup','pointercancel','lostpointercapture']){
      button.addEventListener(type,event=>{
        if(pointers.has(event.pointerId)) advanceFlight()
        pointers.delete(event.pointerId);button.classList.remove('held')
        if(flying) schedule()
      })
    }
  })
  bindInterface(go)
  setFlight(true)
  $('#status').hidden=true
  document.body.dataset.ready='true'
}

function bindInterface(go){
  const hud=$('.hud'), reveal=$('#reveal'), guide=$('dialog'), full=$('#full')
  let hideTimer
  function toggleHud(){
    hud.hidden=!hud.hidden
    reveal.hidden=!hud.hidden
    canvas.focus()
    if(hud.hidden){
      reveal.classList.add('invite')
      clearTimeout(hideTimer)
      hideTimer=setTimeout(()=>reveal.classList.remove('invite'),1600)
    }
  }
  $('#hide').onclick=reveal.onclick=toggleHud
  $('#help').onclick=()=>guide.showModal()
  guide.addEventListener('click',e=>{
    const bounds=guide.getBoundingClientRect()
    if(e.clientX<bounds.left || e.clientX>bounds.right || e.clientY<bounds.top || e.clientY>bounds.bottom) guide.close()
  })
  const supportsFullscreen=document.fullscreenEnabled
  full.hidden=$('#fullscreenLabel').hidden=$('#fullscreenKey').hidden=!supportsFullscreen
  full.onclick=async()=>{
    try {
      if(document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      full.dataset.hint='当前浏览器未允许全屏'
    }
  }
  document.addEventListener('fullscreenchange',()=>{
    const on=!!document.fullscreenElement
    full.setAttribute('aria-label',on?'退出全屏':'全屏')
    full.dataset.hint=full.getAttribute('aria-label')+'  F'
    full.querySelector('path').setAttribute('d',on?
      'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5':'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5')
  })
  window.addEventListener('keydown',e=>{
    if(e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.repeat || guide.open || e.target.closest?.('select')) return
    const key=e.key.toLowerCase()
    if(key==='h'||(hud.hidden && key==='escape')) toggleHud()
    else if(key==='?' ) guide.showModal()
    else if(key==='f' && supportsFullscreen) full.click()
    else if(key==='home' || key==='r') go('wide')
    else if(key===' ' && !e.target.closest('button:focus-visible')) $('#orbit').click()
    else if(/^[1-4]$/.test(key)) go(buttons[Number(key)-1].dataset.view)
    else return
    e.preventDefault()
  })
}

main().catch(error=>{
  console.error(error)
  $('#status').textContent='场景加载失败。请使用支持 WebGL 2 的桌面浏览器，开启硬件加速后刷新。'
})
