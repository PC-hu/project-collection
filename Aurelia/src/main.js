import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { cameraFor, compose, home, loadModel, modelURL } from './scene.js'
import { createAtmosphere } from './background.js'

const $ = id => document.getElementById(id)
const status = $('status')
const canvas = document.createElement('canvas')
canvas.setAttribute('aria-label', '左键拖动旋转，右键拖动平移，滚轮缩放，双击聚焦')
const pressed = id => $(id).getAttribute('aria-pressed') === 'true'
const select = (id, on) => $(id).setAttribute('aria-pressed', String(on))
const progress = status.querySelector('progress')
const loaderText = status.querySelector('span')
const V = THREE.Vector3
const shots = {
  eye:   [[0, 1.32, .27], [ .68, .44, 2.88]],
  gears: [[1.38, .82, .31], [ 1.56, 1.22, 4.82]],
  scale: [[-3.93, 1.64, .30], [ 1.04, -1.64, 2.46]],
  jewel: [[2.23, -1.58, .09], [-.92, -1.08, 4.12]],
  back:  [[0, .11, -.22], [ 1.71, -2.5, -8.85]],
}

function showError(message) {
  status.hidden = false
  status.classList.add('failure')
  status.replaceChildren(message)
  const link = document.createElement('a')
  link.href = modelURL
  link.download = 'Aurelia-meshopt.glb'
  link.textContent = '下载压缩 GLB'
  status.append(link)
}

function menu(open) {
  $('views').hidden = !open
  $('detail').setAttribute('aria-expanded', String(open))
}

function isSoftwareRenderer(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  return info && /swiftshader|llvmpipe|software|softpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
}

async function start() {
  const gl = canvas.getContext('webgl2', {alpha:true, antialias:true, powerPreference:'high-performance'})
  if (!gl) {
    showError('交互查看需要 WebGL 2，请开启浏览器硬件加速。')
    return
  }
  const software = isSoftwareRenderer(gl)
  const renderer = new THREE.WebGLRenderer({canvas, context:gl, alpha:true, antialias:true})
  $('stage').append(canvas)
  const camera = cameraFor(innerWidth, innerHeight)
  const controls = new OrbitControls(camera, canvas)
  controls.minDistance = 1.25
  controls.maxDistance = 58
  controls.rotateSpeed = .64
  controls.zoomSpeed = 1.16
  controls.zoomToCursor = true
  controls.maxTargetRadius = 8.5
  controls.enabled = false

  const scene = new THREE.Scene()
  const full = await loadModel(false, ({lengthComputable, loaded, total}) => {
    if (lengthComputable && total) {
      progress.value = loaded / total
      if (loaded === total) loaderText.textContent = '正在展开网格'
    }
  })
  const fmt = new Intl.NumberFormat('en-US')
  $('triangles').textContent = fmt.format(full.triangles)
  $('vertices').textContent = fmt.format(full.vertices)
  scene.add(full.root)
  let proxy
  if (software) {
    loadModel(true).then(model => {
      proxy = model
      proxy.root.visible = false
      scene.add(proxy.root)
    }).catch(() => console.warn('轻量模型不可用，将持续显示完整模型。'))
  }

  const atmosphere = createAtmosphere($('atmosphere'), $('glasshouse'), software)
  const dark = new THREE.MeshBasicMaterial({
    color:0x08131e, polygonOffset:true, polygonOffsetFactor:1, polygonOffsetUnits:1
  })
  const line = color => new THREE.MeshBasicMaterial({
    color, wireframe:true, transparent:true, opacity:.57, depthWrite:false
  })
  const alloy = line(0xebc382), silk = line(0x60bbdc)
  // Render only on changes, or while the visitor has requested motion.
  let phase = 0, lift = 0, frame = 0, last = 0
  let flight, dragging = false, settling = 0, atHome = true
  function draw(moving) {
    const inspecting = controls.getDistance() < home(innerWidth,innerHeight).length()*.82
    atmosphere?.setPaused(inspecting)
    document.body.classList.toggle('inspecting', inspecting)
    document.body.classList.toggle('orbiting', !atHome || lift > 0)
    // Keep clearance between the raised wingtips and the toolbar.
    const zoom = 1 - .135 * lift
    if (camera.zoom !== zoom) {
      camera.zoom = zoom
      camera.updateProjectionMatrix()
    }
    const model = moving && proxy ? proxy : full
    full.root.visible = model === full
    if (proxy) proxy.root.visible = model === proxy
    model.pose(phase,lift)
    const ratio = moving && software ? .77 : software ? 1 : Math.max(devicePixelRatio, moving ? 1 : 1.58)
    const scale = Math.min(ratio, 2, Math.sqrt(5_400_000/(innerWidth*innerHeight)))
    const w = Math.round(innerWidth*scale), h = Math.round(innerHeight*scale)
    if (canvas.width !== w || canvas.height !== h) renderer.setSize(w,h,false)
    if (pressed('wire')) {
      // A solid depth pass masks triangles on the other side of each shell.
      scene.overrideMaterial = dark
      renderer.render(scene,camera)
      scene.overrideMaterial = null
      for (const item of model.meshes) item.mesh.material = item.metal ? alloy : silk
      renderer.autoClear = false
      renderer.render(scene,camera)
      renderer.autoClear = true
      for (const item of model.meshes) item.mesh.material = item.solid
    } else {
      renderer.render(scene,camera)
    }
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update)
  }
  function update(now) {
    frame = 0
    const dt = last ? Math.min((now-last)/1000,.12) : 0
    last = now
    if (flight) {
      const {start, duration, a, b, from, to} = flight
      const p = Math.min(1, Math.max(0,(now-start)/duration))
      const t = p*p*(3-2*p)
      const direction = new THREE.Spherical(
        Math.exp(THREE.MathUtils.lerp(Math.log(a.radius),Math.log(b.radius),t)),
        THREE.MathUtils.lerp(a.phi,b.phi,t),
        a.theta + Math.atan2(Math.sin(b.theta-a.theta),Math.cos(b.theta-a.theta))*t,
      )
      controls.target.lerpVectors(from,to,t)
      camera.position.setFromSpherical(direction).add(controls.target)
      controls.update()
      if (p===1) flight = undefined
    }
    if (pressed('spin')) {
      camera.position.sub(controls.target).applyAxisAngle(camera.up, -.33*dt).add(controls.target)
      controls.update()
      atHome = false
    }
    if (pressed('flap')) {
      phase += dt*2.55
      lift = Math.min(1,lift+dt*2.6)
    } else {
      lift = Math.max(0,lift-3.6*dt)
      if (!lift) phase = 0
    }
    const animating = flight || lift>0 || pressed('flap') || pressed('spin')
    draw(Boolean(animating || dragging || settling))
    if (animating) schedule()
    else last = 0
  }
  function settle() {
    clearTimeout(settling)
    settling = setTimeout(() => {
      settling = 0
      schedule()
    }, software ? 290 : 115)
  }
  function fly(target, offset, reset = false) {
    menu(false)
    select('spin',false)
    select('flap',false)
    atHome = reset
    flight = {
      from:controls.target.clone(), to:target,
      a:new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)),
      b:new THREE.Spherical().setFromVector3(offset),
      start:performance.now(), duration:matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 740,
    }
    schedule()
  }
  function reset() {
    select('wire',false)
    fly(new V(),home(innerWidth,innerHeight),true)
  }
  controls.addEventListener('start', () => {
    dragging = true
    flight = undefined
    select('spin',false)
    menu(false)
  })
  controls.addEventListener('change', () => {
    if (!dragging) return
    atHome = false
    schedule()
  })
  controls.addEventListener('end', () => {
    dragging = false
    settle()
  })
  canvas.addEventListener('dblclick', event => {
    const point = new THREE.Vector2(event.clientX/innerWidth*2-1, 1-event.clientY/innerHeight*2)
    const ray = new THREE.Raycaster()
    ray.setFromCamera(point,camera)
    full.pose(phase,lift)
    full.root.updateMatrixWorld(true)
    const hit = ray.intersectObject(full.root,true)[0]
    if (!hit) return
    const offset = camera.position.clone().sub(controls.target)
    // Convert the hit to the open-wing pose used after the flight.
    const local = hit.object.worldToLocal(hit.point.clone())
    full.pose(0,0)
    fly(hit.object.localToWorld(local), offset.setLength(Math.max(1.55,Math.min(5.2,offset.length()*.41))))
  })
  for (const id of ['spin','flap','wire']) {
    $(id).onclick = () => {
      if (id==='flap' && !pressed(id) && controls.getDistance() < 19) {
        fly(new V(),home(innerWidth,innerHeight),true)
      }
      select(id, !pressed(id))
      if (id==='spin') flight = undefined
      schedule()
    }
  }
  $('reset').onclick = reset
  $('detail').onclick = () => menu($('views').hidden)
  $('views').addEventListener('click', e => {
    const item = e.target.closest('[data-view]')
    if (!item) return
    const [target, offset] = shots[item.dataset.view]
    fly(new V(...target), new V(...offset))
  })
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('#detail,#views')) menu(false)
  })
  document.addEventListener('keydown',e => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.code === 'Escape') menu(false)
    if (e.code === 'Space' && e.target.matches('button:focus-visible')) return
    const id = {KeyR:'reset',KeyB:'flap',KeyF:'fullscreen',KeyW:'wire',Space:'spin'}[e.code]
    if (id) {
      e.preventDefault()
      $(id).click()
    }
  })
  window.addEventListener('resize',() => {
    compose(camera,innerWidth,innerHeight)
    if (atHome) {
      flight = undefined
      camera.position.copy(home(innerWidth,innerHeight))
      controls.target.set(0,0,0)
      controls.update()
    }
    schedule()
    settle()
  })
  document.addEventListener('visibilitychange', () => { last = 0 })
  canvas.addEventListener('webglcontextrestored',schedule)
  $('download').onclick = async () => {
    const button = $('download')
    button.disabled = true
    const text = button.querySelector('span')
    text.textContent = '正在导出…'
    try {
      const {saveModel} = await import('./download.js')
      await saveModel(full.original)
    } catch (err) {
      console.error(err)
      showError('完整模型导出失败。')
    } finally {
      button.disabled = false
      text.textContent = '下载模型'
    }
  }
  controls.enabled = true
  document.querySelectorAll('button').forEach(b => b.disabled=false)
  loaderText.textContent = '正在绘制细节'
  draw(false)
  requestAnimationFrame(() => {
    $('cover').hidden = true
    status.hidden = true
    document.body.dataset.ready = 'yes'
  })
}

$('fullscreen').hidden = !document.fullscreenEnabled
$('fullscreen').onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen()
  else document.documentElement.requestFullscreen()
}
document.addEventListener('fullscreenchange', () => {
  const label = document.fullscreenElement ? '退出全屏' : '全屏'
  $('fullscreen').title = label + ' (F)'
  $('fullscreen').setAttribute('aria-label',label)
})
start().catch(err => {
  console.error(err)
  showError('三维模型加载失败，请刷新重试。')
})
